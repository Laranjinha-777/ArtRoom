-- Cargos pelas tags e exclusão de contas.
-- Admin: promove outra conta a admin e exclui contas que não são admin.
-- Dev (conta mestre, sempre também admin): tira admin e muda Dev e Beta tester.
-- Ninguém tira o próprio Dev ou Admin, então sempre sobra pelo menos um Dev.

alter table public.profiles drop constraint if exists profiles_dev_is_admin_check;
alter table public.profiles add constraint profiles_dev_is_admin_check
  check (not ('dev' = any (tags)) or role = 'admin');

drop function if exists public.admin_set_profile_tags(uuid, text[]);

create or replace function public.admin_set_profile_access(p_user uuid, p_admin boolean, p_tags text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller        uuid := (select auth.uid());
  caller_is_dev boolean;
  target        public.profiles%rowtype;
  new_tags      text[] := coalesce((select array_agg(distinct t order by t) from unnest(p_tags) as t), '{}');
  old_tags      text[];
  want_admin    boolean := p_admin or 'dev' = any (new_tags);
  was_admin     boolean;
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito a administradores' using errcode = '42501';
  end if;

  select 'dev' = any (p.tags) into caller_is_dev from public.profiles p where p.id = caller;

  select * into target from public.profiles p where p.id = p_user for update;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;

  old_tags  := coalesce((select array_agg(distinct t order by t) from unnest(target.tags) as t), '{}');
  was_admin := target.role = 'admin';

  if not caller_is_dev and (new_tags <> old_tags or (was_admin and not want_admin)) then
    raise exception 'Só uma conta Dev pode tirar Admin ou mudar as tags Dev e Beta tester' using errcode = '42501';
  end if;

  if p_user = caller and (not want_admin or not ('dev' = any (new_tags))) and caller_is_dev then
    raise exception 'Você não pode tirar o próprio Dev ou Admin' using errcode = '42501';
  end if;

  -- Conta suspensa ou banida não vira admin: admin não pode ser moderado, e ela
  -- nunca mais poderia ser reativada.
  if want_admin and not was_admin and not public.account_is_active(p_user) then
    raise exception 'Reative a conta antes de torná-la admin' using errcode = '22023';
  end if;

  update public.profiles
     set role = case when want_admin then 'admin'::public.app_role else 'artist'::public.app_role end,
         tags = new_tags
   where id = p_user;
end;
$$;

revoke execute on function public.admin_set_profile_access(uuid, boolean, text[]) from public, anon;
grant execute on function public.admin_set_profile_access(uuid, boolean, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- Excluir conta. O banco não pode apagar arquivos do Storage direto: o site
-- pede a lista, apaga pela API e só então chama a exclusão, que recusa se
-- ainda sobrar algum arquivo.
-- ---------------------------------------------------------------------

create or replace function public.admin_check_can_delete(p_user uuid)
returns void
language plpgsql
stable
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
    raise exception 'Você não pode excluir a própria conta' using errcode = '42501';
  end if;
  select role into target_role from public.profiles where id = p_user;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;
  if target_role = 'admin' then
    raise exception 'Não é possível excluir um administrador. Tire o Admin dele antes.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.admin_check_can_delete(uuid) from public, anon, authenticated;

create or replace function public.admin_list_account_files(p_user uuid)
returns table (bucket text, path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_check_can_delete(p_user);
  return query
    select o.bucket_id::text, o.name::text
      from storage.objects o
     where o.bucket_id in ('artworks', 'music', 'avatars')
       and (storage.foldername(o.name))[1] = p_user::text;
end;
$$;

revoke execute on function public.admin_list_account_files(uuid) from public, anon;
grant execute on function public.admin_list_account_files(uuid) to authenticated;

create or replace function public.admin_delete_account(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.admin_check_can_delete(p_user);

  if exists (
    select 1 from storage.objects o
     where o.bucket_id in ('artworks', 'music', 'avatars')
       and (storage.foldername(o.name))[1] = p_user::text
  ) then
    raise exception 'Ainda há arquivos desta conta. Tente excluir de novo.' using errcode = '55000';
  end if;

  -- Perfil, salas, artes, músicas, curtidas e denúncias caem em cascata.
  delete from auth.users where id = p_user;
end;
$$;

revoke execute on function public.admin_delete_account(uuid) from public, anon;
grant execute on function public.admin_delete_account(uuid) to authenticated;

-- Admin também lê e apaga as fotos de perfil, para poder excluir a conta.
drop policy if exists "Admin lê arquivos" on storage.objects;
create policy "Admin lê arquivos"
  on storage.objects for select
  to authenticated
  using (bucket_id in ('artworks', 'music', 'avatars') and (select public.is_admin()));

drop policy if exists "Admin apaga arquivos" on storage.objects;
create policy "Admin apaga arquivos"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('artworks', 'music', 'avatars') and (select public.is_admin()));
