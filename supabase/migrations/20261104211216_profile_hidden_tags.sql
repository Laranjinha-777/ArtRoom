-- Cada pessoa pode esconder as próprias tags do perfil. Isso só muda o que
-- aparece: as permissões vêm de role e tags, que só admins e devs alteram pela
-- função admin_set_profile_access.

alter table public.profiles
  add column if not exists hidden_tags text[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_hidden_tags_check;
alter table public.profiles add constraint profiles_hidden_tags_check
  check (hidden_tags <@ array['admin', 'beta_tester', 'dev']::text[]);

-- O RLS de profiles já restringe o update à própria linha.
grant select (hidden_tags) on public.profiles to anon, authenticated;
grant update (hidden_tags) on public.profiles to authenticated;

-- Tag recebida de um admin ou dev volta a aparecer, mesmo se antes estava escondida.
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
         tags = new_tags,
         hidden_tags = array(
           select h from unnest(target.hidden_tags) as h
            where not (h = any (new_tags) and not h = any (old_tags))
              and not (h = 'admin' and want_admin and not was_admin)
         )
   where id = p_user;
end;
$$;

-- Destaques respeita as tags escondidas.
drop function if exists public.get_top_rooms(integer, integer);

create function public.get_top_rooms(p_days integer default 7, p_limit integer default 10)
returns table (
  room_id            uuid,
  slug               text,
  title              text,
  artist_username    text,
  likes              bigint,
  cover_path         text,
  artist_avatar_path text,
  artist_role        text,
  artist_tags        text[],
  artist_hidden_tags text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, count(*) as likes,
         (select a.file_path from public.artworks a where a.room_id = r.id order by a.slot limit 1),
         p.avatar_path, p.role::text, p.tags, p.hidden_tags
  from public.likes l
  join public.rooms r on r.id = l.room_id
  join public.profiles p on p.id = r.artist_id
  where l.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
    and r.publication_status = 'published'
    and r.moderation_status = 'active'
    and public.account_is_active(r.artist_id)
  group by r.id, r.slug, r.title, p.username, p.avatar_path, p.role, p.tags, p.hidden_tags, r.published_at
  order by count(*) desc, r.published_at desc, r.id
  limit least(greatest(p_limit, 1), 50);
$$;

revoke execute on function public.get_top_rooms(integer, integer) from public;
grant execute on function public.get_top_rooms(integer, integer) to anon, authenticated;
