-- Elections MVP-B: Voto + Influência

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
