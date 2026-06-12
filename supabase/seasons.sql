-- Temporadas e épocas temáticas (ronda = 21 dias: 6 épocas × 3 dias + 3 dias countdown)

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'season_phase'
  ) then
    create type public.season_phase as enum ('active', 'countdown', 'ended');
  end if;
end $$;

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  tagline text not null,
  duration_days smallint not null default 21 check (duration_days between 7 and 42),
  epoch_length_days smallint not null default 3 check (epoch_length_days between 1 and 7),
  countdown_days smallint not null default 3 check (countdown_days between 1 and 7),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists seasons_active_idx on public.seasons (is_active, starts_at desc);

create table if not exists public.epochs (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  ordinal smallint not null check (ordinal between 1 and 12),
  code text not null,
  name text not null,
  theme_title text not null,
  theme_subtitle text not null,
  narrator_intro text not null,
  teaches text not null,
  dilemma_teaser text not null,
  day_offset smallint not null default 0 check (day_offset >= 0),
  duration_days smallint not null default 3 check (duration_days between 1 and 14),
  unique (season_id, ordinal),
  unique (season_id, code)
);

create index if not exists epochs_season_idx on public.epochs (season_id, ordinal);

alter table public.seasons enable row level security;
alter table public.epochs enable row level security;

drop policy if exists seasons_read_all on public.seasons;
create policy seasons_read_all on public.seasons
  for select
  using (true);

drop policy if exists epochs_read_all on public.epochs;
create policy epochs_read_all on public.epochs
  for select
  using (true);
