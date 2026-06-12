-- Duality bootstrap: schema + onboarding + seeds
-- Generated with: npm run db:bootstrap-file

-- ========== schema.sql ==========
-- Duality: Cidade de Influência — Esquema inicial
-- Executar no editor SQL do Supabase antes de ligar a app.

-- Extensões úteis
create extension if not exists "uuid-ossp";
create extension if not exists pgcrypto;

-- Função genérica para atualizar o campo updated_at
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$ language plpgsql;

-- Enumeradores básicos
do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'alignment_side'
  ) then
    create type public.alignment_side as enum ('law', 'underworld', 'neutral');
  end if;

  if not exists (
    select 1 from pg_type where typname = 'archetype_profile'
  ) then
    create type public.archetype_profile as enum ('monster', 'sub_monster', 'dual', 'chameleon');
  end if;

  if not exists (
    select 1 from pg_type where typname = 'event_scope'
  ) then
    create type public.event_scope as enum ('city', 'district', 'national', 'european');
  end if;
end $$;

-- Cidades
create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level smallint not null default 1 check (level between 1 and 6),
  morality numeric(5,2) not null default 50 check (morality between 0 and 100),
  population_active integer not null default 0 check (population_active >= 0),
  economy_index numeric(7,2) not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists cities_updated_at on public.cities;
create trigger cities_updated_at
before update on public.cities
for each row execute procedure public.handle_updated_at();

create index if not exists cities_level_idx on public.cities (level);

-- Jogadores
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete cascade,
  city_id uuid references public.cities (id),
  display_name text not null,
  archetype public.archetype_profile not null,
  intelligence smallint not null default 0 check (intelligence between 0 and 10),
  strength smallint not null default 0 check (strength between 0 and 10),
  charisma smallint not null default 0 check (charisma between 0 and 10),
  energy smallint not null default 100 check (energy between 0 and 100),
  pressure numeric(5,2) not null default 0 check (pressure between 0 and 100),
  addiction numeric(5,2) not null default 0 check (addiction between 0 and 100),
  legal_reputation integer not null default 0 check (legal_reputation between 0 and 10000),
  criminal_reputation integer not null default 0 check (criminal_reputation between 0 and 10000),
  wealth numeric(14,2) not null default 0,
  nationality text,
  is_initialized boolean not null default false,
  energy_updated_at timestamptz not null default timezone('utc', now()),
  pressure_updated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists players_updated_at on public.players;
create trigger players_updated_at
before update on public.players
for each row execute procedure public.handle_updated_at();

create index if not exists players_city_idx on public.players (city_id);
create index if not exists players_archetype_idx on public.players (archetype);

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'nationality'
  ) then
    alter table public.players add column nationality text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'is_initialized'
  ) then
    alter table public.players add column is_initialized boolean not null default false;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'energy_updated_at'
  ) then
    alter table public.players add column energy_updated_at timestamptz not null default timezone('utc', now());
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'pressure_updated_at'
  ) then
    alter table public.players add column pressure_updated_at timestamptz not null default timezone('utc', now());
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'rest_locked_until'
  ) then
    alter table public.players add column rest_locked_until timestamptz;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'rest_cooldown_until'
  ) then
    alter table public.players add column rest_cooldown_until timestamptz;
  end if;
end $$;

-- Catálogo de ações (missões/atividades configuráveis)
create table if not exists public.action_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  alignment public.alignment_side not null default 'neutral',
  risk_level smallint not null default 1 check (risk_level between 1 and 5),
  energy_cost smallint not null default 5 check (energy_cost between 1 and 50),
  pressure_delta numeric(5,2) not null default 0,
  legal_rep_delta integer not null default 0,
  criminal_rep_delta integer not null default 0,
  duration_minutes integer not null default 5,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists action_types_alignment_idx on public.action_types (alignment);

-- Registo de ações executadas
create table if not exists public.action_logs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  action_type_id uuid not null references public.action_types (id),
  city_id uuid references public.cities (id),
  status text not null check (status in ('queued', 'running', 'success', 'failed')),
  success boolean,
  reward_credits numeric(12,2) not null default 0,
  pressure_after numeric(5,2),
  energy_after smallint,
  executed_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

create index if not exists action_logs_player_idx on public.action_logs (player_id);
create index if not exists action_logs_city_idx on public.action_logs (city_id);
create index if not exists action_logs_status_idx on public.action_logs (status);

-- Eventos globais / dilemas coletivos
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  city_id uuid references public.cities (id),
  scope public.event_scope not null default 'city',
  title text not null,
  description text,
  morality_impact numeric(5,2) not null default 0,
  economy_impact numeric(7,2) not null default 0,
  starts_at timestamptz not null,
  ends_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists events_city_idx on public.events (city_id);
create index if not exists events_scope_idx on public.events (scope);

-- Histórico de moralidade por cidade (para gráficos e resets)
create table if not exists public.city_morality_history (
  id bigserial primary key,
  city_id uuid not null references public.cities (id) on delete cascade,
  morality numeric(5,2) not null check (morality between 0 and 100),
  recorded_at timestamptz not null default timezone('utc', now())
);

create index if not exists city_morality_history_city_idx on public.city_morality_history (city_id, recorded_at desc);

-- Row Level Security (após criar todas as tabelas)
alter table public.players enable row level security;
alter table public.cities enable row level security;
alter table public.action_types enable row level security;

drop policy if exists players_select_self on public.players;
create policy players_select_self on public.players
  for select
  using (auth.uid() = auth_user_id);

drop policy if exists players_insert_self on public.players;
create policy players_insert_self on public.players
  for insert
  with check (auth.uid() = auth_user_id);

drop policy if exists players_update_self on public.players;
create policy players_update_self on public.players
  for update
  using (auth.uid() = auth_user_id)
  with check (auth.uid() = auth_user_id);

drop policy if exists cities_read_all on public.cities;
create policy cities_read_all on public.cities
  for select
  using (true);

drop policy if exists action_types_read_all on public.action_types;
create policy action_types_read_all on public.action_types
  for select
  using (true);

-- Vistas de apoio
create or replace view public.city_overview as
select
  c.id,
  c.name,
  c.level,
  c.morality,
  c.population_active,
  c.economy_index,
  coalesce(count(p.id), 0) as player_count
from public.cities c
left join public.players p on p.city_id = c.id
group by c.id;

comment on view public.city_overview is 'Resumo de cidades com contagem de jogadores.';

-- ========== onboarding.sql ==========
-- Função e trigger para criar perfil player após confirmação de e-mail.

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.players (auth_user_id, display_name, archetype, nationality, is_initialized)
  values (new.id, U&'Cidad\00e3o Sem Nome', 'chameleon', null, false);

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- ========== seeds.sql ==========
-- Duality Seeds
-- Executa no editor SQL do Supabase depois dos scripts schema.sql e onboarding.sql.

-- Cidades base (ids fixos para permitir reaplicação)
insert into public.cities (id, name, level, morality, population_active, economy_index)
values
  ('6b8a1e7d-0320-4d2e-94e4-9e62b1af650a', 'Lisboa — Cidade Piloto', 2, 58, 320, 1450.75),
  ('f3b64a26-5e44-4b28-9f1f-3164a83428d7', 'Porto — Linha Costeira', 1, 47, 210, 980.40),
  ('3c4f2ea1-90c1-4c0d-bfcb-0d34b5c9a9a2', 'Madrid — Centro Ibérico', 3, 62, 410, 2104.20)
on conflict (id) do update
set
  name = excluded.name,
  level = excluded.level,
  morality = excluded.morality,
  population_active = excluded.population_active,
  economy_index = excluded.economy_index;

-- Ações legais e ilegais (códigos únicos)
insert into public.action_types
  (id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes)
values
  ('9a1b1201-d53f-4d06-8d83-ff6b0cc5550e', 'civic_outreach_lvl1', 'Campanha Cívica Local', 'Organiza eventos comunitários para elevar a moralidade do bairro.', 'law', 2, 6, -3, 25, 0, 15),
  ('c3b0c0f7-2a62-4d4e-af41-4ecb4c446a19', 'public_tender_lvl2', 'Concorrer a Contrato Público', 'Entregar proposta para serviços municipais de média escala.', 'law', 3, 8, 4, 45, -5, 30),
  ('f7c31c9c-ec63-4dfd-aea0-71c5b0728984', 'street_racket_lvl1', 'Cobrança de Proteção', 'Recolher taxas em bairros com pouca vigilância.', 'underworld', 2, 7, 6, -10, 35, 20),
  ('4a2f2d0b-7a35-4c6b-a9de-b3c5f5dbe1d2', 'cyber_heist_lvl3', 'Roubo Cibernético Regional', 'Infiltrar sistemas financeiros para desviar fundos discretamente.', 'underworld', 4, 9, 12, -20, 65, 45),
  ('dc4bd942-6fa4-4d05-8963-932e7f6f21a0', 'dual_smuggling_lvl2', 'Operação de Contrabando Mista', 'Coordena rede híbrida que envolve contactos legais e ilegais.', 'neutral', 3, 8, 5, 10, 20, 30),
  ('a8e4f901-2b3c-4d5e-8f7a-1b2c3d4e5f60', 'quick_intel_lvl1', 'Passeio de Reconhecimento', 'Recolhe informação local sem expor a rede. Conclusão imediata.', 'neutral', 1, 3, -1, 5, 5, 0)
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  alignment = excluded.alignment,
  risk_level = excluded.risk_level,
  energy_cost = excluded.energy_cost,
  pressure_delta = excluded.pressure_delta,
  legal_rep_delta = excluded.legal_rep_delta,
  criminal_rep_delta = excluded.criminal_rep_delta,
  duration_minutes = excluded.duration_minutes;

-- Eventos globais de teste
insert into public.events
  (id, city_id, scope, title, description, morality_impact, economy_impact, starts_at, ends_at)
values
  (
    'f6a3a4a5-68a2-4a17-86ce-2cd5e0b69b11',
    '6b8a1e7d-0320-4d2e-94e4-9e62b1af650a',
    'city',
    'Festival de Ética Urbana',
    'Uma semana de debates e iniciativas legais aumenta a moralidade e incentiva negócios honestos.',
    8,
    120.5,
    timezone('utc', now()),
    timezone('utc', now()) + interval '7 days'
  ),
  (
    '5126c9db-9a87-4d5c-a55f-ef65a0d7f897',
    'f3b64a26-5e44-4b28-9f1f-3164a83428d7',
    'district',
    'Bloqueio Portuário',
    'Uma operação criminosa interrompe o porto e redistribui riqueza para o mercado negro.',
    -12,
    -180.25,
    timezone('utc', now()),
    timezone('utc', now()) + interval '3 days'
  )
on conflict (id) do update
set
  city_id = excluded.city_id,
  scope = excluded.scope,
  title = excluded.title,
  description = excluded.description,
  morality_impact = excluded.morality_impact,
  economy_impact = excluded.economy_impact,
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at;

