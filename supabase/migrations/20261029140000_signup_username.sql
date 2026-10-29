-- =====================================================================
-- ArtRoom: nome de usuário escolhido no cadastro
--
-- A tela de cadastro manda username e display_name em
-- options.data do supabase.auth.signUp, que chegam aqui em
-- raw_user_meta_data. Como o e-mail precisa ser confirmado, o usuário
-- ainda não tem sessão para gravar o próprio perfil; por isso o perfil
-- já nasce com o nome certo, aqui no trigger.
--
-- Idempotente: CREATE OR REPLACE na mesma função do schema inicial; o
-- trigger on_auth_user_created continua apontando para ela.
-- =====================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fallback  text := 'user_' || right(replace(new.id::text, '-', ''), 24);
  wanted    text := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));
  display   text := nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), '');
begin
  -- Nome inválido ou já usado: cai no provisório, que o usuário pode
  -- trocar depois. O cliente já confere disponibilidade antes de enviar.
  if wanted is null or wanted !~ '^[a-z0-9_]{3,30}$' then
    wanted := fallback;
  end if;

  begin
    insert into public.profiles (id, username, display_name)
    values (new.id, wanted, display);
  exception when unique_violation then
    -- Dois cadastros com o mesmo nome ao mesmo tempo: não derruba o
    -- cadastro, só usa o nome provisório.
    insert into public.profiles (id, username, display_name)
    values (new.id, fallback, display);
  end;

  return new;
end;
$$;
