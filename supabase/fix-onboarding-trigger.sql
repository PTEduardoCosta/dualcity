-- Corrige o nome default UTF-8 na trigger de novos utilizadores.
-- Executa no SQL Editor do Supabase se ainda aparecer "CidadÃ£o Sem Nome".

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.players (auth_user_id, display_name, archetype, nationality, is_initialized)
  values (new.id, U&'Cidad\00e3o Sem Nome', 'chameleon', null, false);

  return new;
end;
$$ language plpgsql security definer;

update public.players
set display_name = U&'Cidad\00e3o Sem Nome'
where display_name in ('CidadÃ£o Sem Nome', 'Cidadao Sem Nome');
