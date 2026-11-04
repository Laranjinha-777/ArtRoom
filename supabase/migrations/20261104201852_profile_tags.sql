-- Etiquetas dos perfis. Beta tester e Dev ficam nesta coluna; a de Admin vem do
-- cargo (role), para uma etiqueta nunca dar nem tirar permissão. Qualquer pessoa
-- vê as etiquetas, mas só um admin muda, pela função abaixo: a coluna não tem
-- permissão de update para os usuários.

alter table public.profiles
  add column if not exists tags text[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_tags_check;
alter table public.profiles add constraint profiles_tags_check
  check (tags <@ array['beta_tester', 'dev']::text[]);

grant select (tags) on public.profiles to anon, authenticated;

create or replace function public.admin_set_profile_tags(p_user uuid, p_tags text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito a administradores' using errcode = '42501';
  end if;

  update public.profiles
     set tags = coalesce((select array_agg(distinct t order by t) from unnest(p_tags) as t), '{}')
   where id = p_user;

  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_set_profile_tags(uuid, text[]) from public, anon;
grant execute on function public.admin_set_profile_tags(uuid, text[]) to authenticated;

-- Destaques também mostra as etiquetas.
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
  artist_tags        text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, count(*) as likes,
         (select a.file_path from public.artworks a where a.room_id = r.id order by a.slot limit 1),
         p.avatar_path, p.role::text, p.tags
  from public.likes l
  join public.rooms r on r.id = l.room_id
  join public.profiles p on p.id = r.artist_id
  where l.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
    and r.publication_status = 'published'
    and r.moderation_status = 'active'
    and public.account_is_active(r.artist_id)
  group by r.id, r.slug, r.title, p.username, p.avatar_path, p.role, p.tags, r.published_at
  order by count(*) desc, r.published_at desc, r.id
  limit least(greatest(p_limit, 1), 50);
$$;

revoke execute on function public.get_top_rooms(integer, integer) from public;
grant execute on function public.get_top_rooms(integer, integer) to anon, authenticated;
