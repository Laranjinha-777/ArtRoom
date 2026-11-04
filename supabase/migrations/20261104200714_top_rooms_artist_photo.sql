-- Destaques passa a mostrar a foto e a etiqueta do artista. As duas colunas já
-- são públicas em profiles. Mudar o retorno da função exige recriá-la.

drop function if exists public.get_top_rooms(integer, integer);

create function public.get_top_rooms(p_days integer default 7, p_limit integer default 10)
returns table (
  room_id           uuid,
  slug              text,
  title             text,
  artist_username   text,
  likes             bigint,
  cover_path        text,
  artist_avatar_path text,
  artist_role       text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, count(*) as likes,
         (select a.file_path from public.artworks a where a.room_id = r.id order by a.slot limit 1),
         p.avatar_path, p.role::text
  from public.likes l
  join public.rooms r on r.id = l.room_id
  join public.profiles p on p.id = r.artist_id
  where l.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
    and r.publication_status = 'published'
    and r.moderation_status = 'active'
    and public.account_is_active(r.artist_id)
  group by r.id, r.slug, r.title, p.username, p.avatar_path, p.role, r.published_at
  order by count(*) desc, r.published_at desc, r.id
  limit least(greatest(p_limit, 1), 50);
$$;

revoke execute on function public.get_top_rooms(integer, integer) from public;
grant execute on function public.get_top_rooms(integer, integer) to anon, authenticated;
