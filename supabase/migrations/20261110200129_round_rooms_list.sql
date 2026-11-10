-- Destaques: lista de todas as salas no ar com as curtidas da rodada atual
-- (o placar zera quando a rodada fecha). A contagem de votos fica numa função
-- só, usada pelo pódio (top_round_ranking) e pela lista.

create or replace function public.round_votes(p_start timestamptz, p_end timestamptz)
returns table (room_id uuid, likes bigint, reached_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.room_id, count(*), max(f.first_liked_at)
    from public.like_firsts f
    join public.likes l on l.user_id = f.user_id and l.room_id = f.room_id
    join public.profiles v on v.id = f.user_id
   where f.first_liked_at >= p_start
     and f.first_liked_at < p_end
     and f.first_liked_at >= v.created_at + interval '1 day'
     and public.account_is_active(f.user_id)
   group by f.room_id;
$$;

revoke execute on function public.round_votes(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.top_round_ranking(p_start timestamptz, p_end timestamptz, p_limit integer)
returns table (place bigint, room_id uuid, artist_id uuid, likes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (r.artist_id) r.id, r.artist_id, vo.likes, vo.reached_at
      from public.round_votes(p_start, p_end) vo
      join public.rooms r on r.id = vo.room_id
     where r.publication_status = 'published'
       and r.moderation_status = 'active'
       and public.account_is_active(r.artist_id)
     order by r.artist_id, vo.likes desc, vo.reached_at, r.id
  )
  select row_number() over (order by b.likes desc, b.reached_at, b.id), b.id, b.artist_id, b.likes
    from best b
   order by 1
   limit least(greatest(p_limit, 1), 50);
$$;

revoke execute on function public.top_round_ranking(timestamptz, timestamptz, integer) from public, anon, authenticated;

-- Todas as salas no ar, das mais curtidas na rodada para as menos (sem limite
-- por artista; quem tem 0 curtida também aparece). Em páginas.
create or replace function public.get_round_rooms(p_period text, p_limit integer default 30, p_offset integer default 0)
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
  artist_hidden_tags text[],
  artist_awards      jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, coalesce(vo.likes, 0),
         (select a.file_path from public.artworks a where a.room_id = r.id order by a.slot limit 1),
         p.avatar_path, p.role::text, p.tags, p.hidden_tags,
         public.profile_best_awards(p.id)
    from public.top_round(p_period, 0) w
    cross join public.rooms r
    join public.profiles p on p.id = r.artist_id
    left join public.round_votes(w.round_start, w.round_end) vo on vo.room_id = r.id
   where r.publication_status = 'published'
     and r.moderation_status = 'active'
     and public.account_is_active(r.artist_id)
   order by coalesce(vo.likes, 0) desc, vo.reached_at nulls last, r.published_at desc, r.id
   limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.get_round_rooms(text, integer, integer) from public;
grant execute on function public.get_round_rooms(text, integer, integer) to anon, authenticated;
