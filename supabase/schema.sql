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

