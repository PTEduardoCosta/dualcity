-- Campos de descanso ativo (custo, bloqueio e cooldown)
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'rest_locked_until'
  ) then
    alter table public.players
      add column rest_locked_until timestamptz;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'players'
      and column_name = 'rest_cooldown_until'
  ) then
    alter table public.players
      add column rest_cooldown_until timestamptz;
  end if;
end $$;

-- Créditos iniciais para jogadores sem riqueza
update public.players
set wealth = 500
where wealth = 0 and is_initialized = true;
