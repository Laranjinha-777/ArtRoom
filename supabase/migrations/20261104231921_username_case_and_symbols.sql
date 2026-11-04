-- Nome de usuário com maiúsculas, acentos e símbolos. Precisa ter ao menos uma
-- letra ou número (um nome só com pontos, como "..", quebraria o link do perfil).
-- Ficam de fora espaço, @, barras, aspas e < >. Espelhado em src/lib/username.js.
--
-- Maiúsculas e minúsculas contam como o mesmo nome: username_key guarda a versão
-- em minúsculas e é ela que não pode repetir, para ninguém se passar por outra
-- conta só trocando uma letra de tamanho.

alter table public.profiles
  add column if not exists username_key text generated always as (lower(username)) stored;

alter table public.profiles drop constraint if exists profiles_username_key;
alter table public.profiles drop constraint if exists profiles_username_key_unique;
alter table public.profiles add constraint profiles_username_key_unique unique (username_key);

alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check
  check (
    username ~ '^[]A-Za-z0-9À-ÖØ-öø-ÿ_.!#$%&*+=~^()[{}|:;,?-]{3,30}$'
    and username ~ '[A-Za-z0-9À-ÖØ-öø-ÿ]'
  );

grant select (username_key) on public.profiles to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  fallback  text := 'user_' || right(replace(new.id::text, '-', ''), 24);
  wanted    text := nullif(trim(new.raw_user_meta_data ->> 'username'), '');
  display   text := nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), '');
begin
  -- Nome inválido ou já usado: cai no provisório, que o usuário pode
  -- trocar depois. O cliente já confere disponibilidade antes de enviar.
  if wanted is null
     or wanted !~ '^[]A-Za-z0-9À-ÖØ-öø-ÿ_.!#$%&*+=~^()[{}|:;,?-]{3,30}$'
     or wanted !~ '[A-Za-z0-9À-ÖØ-öø-ÿ]' then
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
$fn$;
