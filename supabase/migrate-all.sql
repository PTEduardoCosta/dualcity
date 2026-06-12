-- Governance MVP-A: clusters, juntas, cargos e eventos de desbloqueio

do $$
begin
  if not exists (select 1 from pg_type where typname = 'cluster_status') then
    create type public.cluster_status as enum (
      'forming',
      'active',
      'merge_pending',
      'merged'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'junta_status') then
    create type public.junta_status as enum ('forming', 'active');
  end if;

  if not exists (select 1 from pg_type where typname = 'governance_scope') then
    create type public.governance_scope as enum (
      'cluster',
      'junta',
      'city',
      'metro',
      'legacy'
    );
  end if;
end $$;

create table if not exists public.juntas (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete cascade,
  code text not null,
  name text not null,
  status public.junta_status not null default 'forming',
  active_players smallint not null default 0 check (active_players >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (city_id, code)
);

create index if not exists juntas_city_idx on public.juntas (city_id, status);

create table if not exists public.clusters (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete cascade,
  code text not null,
  name text not null,
  status public.cluster_status not null default 'forming',
  active_players smallint not null default 0 check (active_players >= 0),
  merged_into_junta_id uuid references public.juntas (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (city_id, code)
);

create index if not exists clusters_city_idx on public.clusters (city_id, status);

create table if not exists public.office_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  min_city_level smallint not null default 1 check (min_city_level between 1 and 6),
  min_epoch_ordinal smallint not null default 1 check (min_epoch_ordinal between 1 and 6),
  scope public.governance_scope not null default 'junta',
  max_holders smallint not null default 1 check (max_holders between 1 and 12),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.city_unlock_events (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete cascade,
  trigger_code text not null,
  fired_at timestamptz not null default timezone('utc', now()),
  metadata jsonb not null default '{}'::jsonb,
  unique (city_id, trigger_code)
);

create index if not exists city_unlock_events_city_idx
  on public.city_unlock_events (city_id, fired_at desc);

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'cluster_id'
  ) then
    alter table public.players
      add column cluster_id uuid references public.clusters (id) on delete set null;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'junta_id'
  ) then
    alter table public.players
      add column junta_id uuid references public.juntas (id) on delete set null;
  end if;
end $$;

create index if not exists players_cluster_idx on public.players (cluster_id);
create index if not exists players_junta_idx on public.players (junta_id);

create or replace view public.cluster_overview as
select
  c.id,
  c.city_id,
  c.code,
  c.name,
  c.status,
  c.active_players,
  c.merged_into_junta_id,
  c.created_at,
  coalesce(count(p.id), 0)::integer as player_count
from public.clusters c
left join public.players p
  on p.cluster_id = c.id
  and p.is_initialized = true
group by c.id;

create or replace view public.junta_overview as
select
  j.id,
  j.city_id,
  j.code,
  j.name,
  j.status,
  j.active_players,
  j.created_at,
  coalesce(count(p.id), 0)::integer as player_count
from public.juntas j
left join public.players p
  on p.junta_id = j.id
  and p.is_initialized = true
group by j.id;

alter table public.clusters enable row level security;
alter table public.juntas enable row level security;
alter table public.office_types enable row level security;
alter table public.city_unlock_events enable row level security;

drop policy if exists clusters_read_all on public.clusters;
create policy clusters_read_all on public.clusters
  for select
  using (true);

drop policy if exists juntas_read_all on public.juntas;
create policy juntas_read_all on public.juntas
  for select
  using (true);

drop policy if exists office_types_read_all on public.office_types;
create policy office_types_read_all on public.office_types
  for select
  using (true);

drop policy if exists city_unlock_events_read_all on public.city_unlock_events;
create policy city_unlock_events_read_all on public.city_unlock_events
  for select
  using (true);

-- Atribui jogador ao cluster com menos habitantes (mÃ¡x. 8 por cluster).
create or replace function public.assign_player_to_cluster(
  p_player_id uuid,
  p_city_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cluster_id uuid;
  v_next_num integer;
  v_code text;
  v_name text;
begin
  if not exists (
    select 1 from public.players
    where id = p_player_id and city_id = p_city_id
  ) then
    raise exception 'Player does not belong to city';
  end if;

  select c.id
  into v_cluster_id
  from public.clusters c
  left join lateral (
    select count(*)::integer as player_count
    from public.players p
    where p.cluster_id = c.id and p.is_initialized = true
  ) counts on true
  where c.city_id = p_city_id
    and c.status in ('forming', 'active')
    and coalesce(counts.player_count, 0) < 8
  order by coalesce(counts.player_count, 0) asc, c.created_at asc
  limit 1;

  if v_cluster_id is null then
    select coalesce(max((regexp_match(code, '[0-9]+$'))[1]::integer), 0) + 1
    into v_next_num
    from public.clusters
    where city_id = p_city_id;

    v_code := 'bairro_' || v_next_num;
    v_name := 'Bairro ' || v_next_num;

    insert into public.clusters (city_id, code, name, status)
    values (p_city_id, v_code, v_name, 'forming')
    returning id into v_cluster_id;
  end if;

  update public.players
  set cluster_id = v_cluster_id
  where id = p_player_id;

  update public.clusters c
  set
    status = case
      when sub.player_count >= 3 then 'active'::public.cluster_status
      else 'forming'::public.cluster_status
    end,
    active_players = sub.player_count
  from (
    select count(*)::integer as player_count
    from public.players
    where cluster_id = v_cluster_id and is_initialized = true
  ) sub
  where c.id = v_cluster_id;

  return v_cluster_id;
end;
$$;

grant execute on function public.assign_player_to_cluster(uuid, uuid) to authenticated;
grant execute on function public.assign_player_to_cluster(uuid, uuid) to service_role;
-- Cargos nÃ­vel 2 (junta) â€” eleiÃ§Ãµes chegam no MVP-B

insert into public.office_types
  (id, code, name, description, min_city_level, min_epoch_ordinal, scope, max_holders)
values
  (
    '01000001-0000-4000-8000-000000000001',
    'presidente_junta',
    'Presidente da Junta',
    'Lidera a junta local. Inicia aÃ§Ãµes coletivas e reduz pressÃ£o no bairro.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000002-0000-4000-8000-000000000002',
    'vice_junta',
    'Vice-Presidente da Junta',
    'Substitui o presidente se inativo. Gere mensagens oficiais da junta.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000003-0000-4000-8000-000000000003',
    'tesoureiro_bairro',
    'Tesoureiro de Bairro',
    'Ajusta taxas locais e aprova despesas de operaÃ§Ãµes da junta.',
    2,
    2,
    'junta',
    1
  ),
  (
    'o1000004-0000-4000-8000-000000000004',
    'secretario_junta',
    'SecretÃ¡rio de Junta',
    'Gere mensagens e favores com prazo dentro da junta.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000005-0000-4000-8000-000000000005',
    'guarda_bairro',
    'Guarda-Chefe do Bairro',
    'Reduz risco de descanso em casa e desbloqueia patrulhas reforÃ§adas.',
    2,
    2,
    'junta',
    1
  )
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  min_city_level = excluded.min_city_level,
  min_epoch_ordinal = excluded.min_epoch_ordinal,
  scope = excluded.scope,
  max_holders = excluded.max_holders;
-- Elections MVP-B: Voto + InfluÃªncia

do $$
begin
  if not exists (select 1 from pg_type where typname = 'election_status') then
    create type public.election_status as enum ('open', 'closed');
  end if;

  if not exists (select 1 from pg_type where typname = 'election_scope_type') then
    create type public.election_scope_type as enum ('junta', 'city', 'metro');
  end if;
end $$;

create table if not exists public.player_influence (
  player_id uuid primary key references public.players (id) on delete cascade,
  balance smallint not null default 3 check (balance between 0 and 10),
  cap smallint not null default 10 check (cap between 5 and 20),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.elections (
  id uuid primary key default gen_random_uuid(),
  office_type_code text not null references public.office_types (code),
  scope_type public.election_scope_type not null default 'junta',
  scope_id uuid not null,
  city_id uuid not null references public.cities (id) on delete cascade,
  status public.election_status not null default 'open',
  opens_at timestamptz not null default timezone('utc', now()),
  locks_at timestamptz not null default timezone('utc', now()) + interval '22 hours',
  closes_at timestamptz not null default timezone('utc', now()) + interval '24 hours',
  winner_player_id uuid references public.players (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists elections_scope_idx
  on public.elections (scope_type, scope_id, status);

create table if not exists public.election_candidates (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.elections (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  display_name text not null,
  is_outsider boolean not null default true,
  vote_points integer not null default 0,
  influence_points integer not null default 0,
  investment_points integer not null default 0,
  investment_pool numeric(12,2) not null default 0,
  unique (election_id, player_id)
);

create index if not exists election_candidates_election_idx
  on public.election_candidates (election_id);

create table if not exists public.election_ballots (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.elections (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  candidate_id uuid not null references public.election_candidates (id) on delete cascade,
  vote_weight smallint not null default 1 check (vote_weight between 1 and 2),
  influence_spent smallint not null default 0 check (influence_spent between 0 and 5),
  is_late_swing boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (election_id, player_id)
);

create table if not exists public.election_investments (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.elections (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  candidate_id uuid not null references public.election_candidates (id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  payout_multiplier numeric(4,2) not null default 2.0,
  locked_at timestamptz not null default timezone('utc', now()),
  paid_out boolean not null default false,
  unique (election_id, player_id)
);

create table if not exists public.office_holders (
  id uuid primary key default gen_random_uuid(),
  office_type_code text not null references public.office_types (code),
  scope_type public.election_scope_type not null,
  scope_id uuid not null,
  player_id uuid not null references public.players (id) on delete cascade,
  election_id uuid references public.elections (id) on delete set null,
  term_starts_at timestamptz not null default timezone('utc', now()),
  term_ends_at timestamptz not null default timezone('utc', now()) + interval '3 days',
  status text not null default 'active' check (status in ('active', 'expired'))
);

create unique index if not exists office_holders_active_unique
  on public.office_holders (office_type_code, scope_type, scope_id)
  where status = 'active';

alter table public.player_influence enable row level security;
alter table public.elections enable row level security;
alter table public.election_candidates enable row level security;
alter table public.election_ballots enable row level security;
alter table public.election_investments enable row level security;
alter table public.office_holders enable row level security;

drop policy if exists player_influence_read_self on public.player_influence;
create policy player_influence_read_self on public.player_influence
  for select
  using (
    player_id in (
      select id from public.players where auth_user_id = auth.uid()
    )
  );

drop policy if exists elections_read_all on public.elections;
create policy elections_read_all on public.elections
  for select
  using (true);

drop policy if exists election_candidates_read_all on public.election_candidates;
create policy election_candidates_read_all on public.election_candidates
  for select
  using (true);

drop policy if exists election_ballots_read_self on public.election_ballots;
create policy election_ballots_read_self on public.election_ballots
  for select
  using (
    player_id in (
      select id from public.players where auth_user_id = auth.uid()
    )
  );

drop policy if exists election_investments_read_self on public.election_investments;
create policy election_investments_read_self on public.election_investments
  for select
  using (
    player_id in (
      select id from public.players where auth_user_id = auth.uid()
    )
  );

drop policy if exists office_holders_read_all on public.office_holders;
create policy office_holders_read_all on public.office_holders
  for select
  using (true);

create or replace view public.election_overview as
select
  e.id,
  e.office_type_code,
  e.scope_type,
  e.scope_id,
  e.city_id,
  e.status,
  e.opens_at,
  e.locks_at,
  e.closes_at,
  e.winner_player_id,
  ot.name as office_name,
  count(distinct ec.id) as candidate_count
from public.elections e
join public.office_types ot on ot.code = e.office_type_code
left join public.election_candidates ec on ec.election_id = e.id
group by e.id, ot.name;
