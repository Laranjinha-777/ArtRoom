-- Instagram e Pinterest no perfil, para aparecerem nas publicações da TV.
--
-- Guardamos só o nome de usuário de cada rede (não a URL): o site monta o
-- link, então ninguém consegue apontar para outro endereço.

alter table public.profiles
  add column if not exists instagram_username text,
  add column if not exists pinterest_username text;

alter table public.profiles drop constraint if exists profiles_instagram_username_check;
alter table public.profiles add constraint profiles_instagram_username_check
  check (instagram_username ~ '^[A-Za-z0-9._]{1,30}$');

alter table public.profiles drop constraint if exists profiles_pinterest_username_check;
alter table public.profiles add constraint profiles_pinterest_username_check
  check (pinterest_username ~ '^[A-Za-z0-9_]{3,30}$');

-- Públicas como o resto do perfil; o dono edita as próprias (o RLS de
-- profiles já restringe o update à própria linha).
grant select (instagram_username, pinterest_username) on public.profiles to anon, authenticated;
grant update (instagram_username, pinterest_username) on public.profiles to authenticated;
