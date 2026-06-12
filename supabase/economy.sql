-- Economy MVP: business catalog + player ownership + passive income

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'business_scale'
  ) then
    create type public.business_scale as enum ('small', 'medium', 'large');
  end if;
end $$;

create table if not exists public.business_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  alignment public.alignment_side not null default 'neutral',
  scale public.business_scale not null default 'small',
  setup_cost numeric(12,2) not null default 0 check (setup_cost >= 0),
  hourly_profit numeric(12,2) not null default 0 check (hourly_profit >= 0),
  risk_pct smallint not null default 0 check (risk_pct between 0 and 40),
  min_city_level smallint not null default 1 check (min_city_level between 1 and 6),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists business_types_alignment_idx on public.business_types (alignment);
create index if not exists business_types_scale_idx on public.business_types (scale);

create table if not exists public.player_businesses (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  business_type_id uuid not null references public.business_types (id),
  city_id uuid not null references public.cities (id),
  acquired_at timestamptz not null default timezone('utc', now()),
  last_collected_at timestamptz not null default timezone('utc', now()),
  status text not null default 'active' check (status in ('active', 'seized')),
  created_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists player_businesses_active_player_idx
  on public.player_businesses (player_id)
  where status = 'active';

create index if not exists player_businesses_city_idx on public.player_businesses (city_id);

create or replace view public.city_events_active as
select
  e.id,
  e.city_id,
  e.scope,
  e.title,
  e.description,
  e.morality_impact,
  e.economy_impact,
  e.starts_at,
  e.ends_at
from public.events e
where e.starts_at <= timezone('utc', now())
  and (e.ends_at is null or e.ends_at >= timezone('utc', now()));

alter table public.business_types enable row level security;

drop policy if exists business_types_read_all on public.business_types;
create policy business_types_read_all on public.business_types
  for select
  using (true);
