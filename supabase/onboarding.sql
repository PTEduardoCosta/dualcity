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

