-- Moderação de contas e poderes do admin.
--
-- - profiles ganha account_status: active, suspended (até uma data) ou
--   banned. A suspensão vence sozinha quando suspended_until passa.
-- - Conta suspensa ou banida não cria nem altera nada (políticas
--   RESTRICTIVE, que somam às que já existem) e as salas dela somem do
--   público; o dono e o admin continuam vendo.
-- - O admin apaga qualquer sala (e os arquivos dela) e suspende, bane ou
--   reativa contas por admin_set_account_status, que também bloqueia o
--   login no Supabase Auth (auth.users.banned_until) e encerra as sessões.

-- ---------------------------------------------------------------------
-- 1. Estado da conta
-- ---------------------------------------------------------------------

do $$
begin
  create type public.account_status as enum ('active', 'suspended', 'banned');
exception when duplicate_object then null;
end $$;

alter table public.profiles
  add column if not exists account_status  public.account_status not null default 'active',
  add column if not exists suspended_until timestamptz,
  add column if not exists moderation_note text,
  add column if not exists moderated_at    timestamptz,
  add column if not exists moderated_by    uuid references public.profiles (id) on delete set null;

alter table public.profiles drop constraint if exists profiles_suspension_check;
alter table public.profiles add constraint profiles_suspension_check
  check ((account_status = 'suspended') = (suspended_until is not null));

-- O motivo da moderação é só do admin: o público lê as outras colunas.
revoke select on public.profiles from anon, authenticated;
grant select (id, username, display_name, bio, avatar_path, role, created_at,
              account_status, suspended_until)
  on public.profiles to anon, authenticated;

-- true se a conta pode agir e aparecer. Usada nas políticas, inclusive
-- para visitantes anônimos; só revela o que account_status já mostra.
create or replace function public.account_is_active(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.account_status = 'active'
            or (p.account_status = 'suspended' and p.suspended_until <= now())
       from public.profiles p
      where p.id = p_user),
    false
  );
$$;

-- ---------------------------------------------------------------------
-- 2. Conta suspensa ou banida não escreve
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['rooms', 'artworks', 'room_music', 'likes', 'reports'] loop
    execute format('drop policy if exists "Conta ativa para criar" on public.%I', t);
    execute format(
      'create policy "Conta ativa para criar" on public.%I as restrictive for insert to authenticated
         with check ((select public.account_is_active((select auth.uid()))))', t);
  end loop;

  foreach t in array array['rooms', 'artworks', 'room_music'] loop
    execute format('drop policy if exists "Conta ativa para alterar" on public.%I', t);
    execute format(
      'create policy "Conta ativa para alterar" on public.%I as restrictive for update to authenticated
         using ((select public.account_is_active((select auth.uid()))))
         with check ((select public.account_is_active((select auth.uid()))))', t);
  end loop;
end $$;

drop policy if exists "Conta ativa para enviar arquivos" on storage.objects;
create policy "Conta ativa para enviar arquivos"
  on storage.objects as restrictive for insert
  to authenticated
  with check (
    bucket_id not in ('artworks', 'music')
    or (select public.account_is_active((select auth.uid())))
  );

-- ---------------------------------------------------------------------
-- 3. Salas de conta suspensa ou banida saem do público
-- ---------------------------------------------------------------------

drop policy if exists "Salas de contas ativas" on public.rooms;
create policy "Salas de contas ativas"
  on public.rooms as restrictive for select
  to anon, authenticated
  using (
    public.account_is_active(artist_id)
    or artist_id = (select auth.uid())
    or (select public.is_admin())
  );

-- ---------------------------------------------------------------------
-- 4. Admin apaga qualquer sala e os arquivos dela
-- ---------------------------------------------------------------------

drop policy if exists "Admin apaga qualquer sala" on public.rooms;
create policy "Admin apaga qualquer sala"
  on public.rooms for delete
  to authenticated
  using ((select public.is_admin()));

-- O Storage confere a leitura antes de apagar, por isso as duas.
drop policy if exists "Admin lê arquivos" on storage.objects;
create policy "Admin lê arquivos"
  on storage.objects for select
  to authenticated
  using (bucket_id in ('artworks', 'music') and (select public.is_admin()));

drop policy if exists "Admin apaga arquivos" on storage.objects;
create policy "Admin apaga arquivos"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('artworks', 'music') and (select public.is_admin()));

-- ---------------------------------------------------------------------
-- 5. Funções do painel admin
-- ---------------------------------------------------------------------

-- Lista de contas com e-mail (que só existe em auth.users).
create or replace function public.admin_list_users()
returns table (
  id               uuid,
  username         text,
  display_name     text,
  email            text,
  role             public.app_role,
  account_status   public.account_status,
  suspended_until  timestamptz,
  moderation_note  text,
  created_at       timestamptz,
  last_sign_in_at  timestamptz,
  rooms            bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito a administradores' using errcode = '42501';
  end if;

  return query
    select p.id, p.username, p.display_name, u.email::text, p.role,
           p.account_status, p.suspended_until, p.moderation_note,
           p.created_at, u.last_sign_in_at,
           (select count(*) from public.rooms r where r.artist_id = p.id)
      from public.profiles p
      join auth.users u on u.id = p.id
     order by p.created_at desc;
end;
$$;

-- Suspende (até p_until), bane ou reativa uma conta.
create or replace function public.admin_set_account_status(
  p_user   uuid,
  p_status public.account_status,
  p_until  timestamptz default null,
  p_note   text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target_role public.app_role;
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito a administradores' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'Você não pode moderar a própria conta' using errcode = '42501';
  end if;

  select role into target_role from public.profiles where id = p_user;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;
  if target_role = 'admin' then
    raise exception 'Não é possível moderar outro administrador' using errcode = '42501';
  end if;
  if p_status = 'suspended' and (p_until is null or p_until <= now()) then
    raise exception 'A suspensão precisa terminar no futuro' using errcode = '22023';
  end if;

  update public.profiles
     set account_status  = p_status,
         suspended_until = case when p_status = 'suspended' then p_until end,
         moderation_note = case when p_status = 'active' then null else nullif(trim(p_note), '') end,
         moderated_at    = now(),
         moderated_by    = (select auth.uid())
   where id = p_user;

  -- O Supabase Auth recusa login e renovação de token até banned_until.
  update auth.users
     set banned_until = case p_status
                          when 'banned' then 'infinity'::timestamptz
                          when 'suspended' then p_until
                        end
   where id = p_user;

  -- Derruba as sessões abertas (os refresh tokens caem em cascata).
  if p_status <> 'active' then
    delete from auth.sessions where user_id = p_user;
  end if;
end;
$$;

revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
revoke execute on function public.admin_set_account_status(uuid, public.account_status, timestamptz, text) from public, anon;
grant execute on function public.admin_set_account_status(uuid, public.account_status, timestamptz, text) to authenticated;
