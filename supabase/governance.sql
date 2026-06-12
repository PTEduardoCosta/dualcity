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

-- Atribui jogador ao cluster com menos habitantes (máx. 8 por cluster).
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
