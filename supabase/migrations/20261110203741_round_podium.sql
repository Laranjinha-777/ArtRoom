-- Pódio dos Destaques: os ganhadores da última rodada apurada (as tags de Top
-- 1 a 3 daquela apuração), como um resumo da semana ou do mês passado.
-- Sala fora do ar aparece sem link; conta fora do ar não aparece.

create or replace function public.get_round_podium(p_period text)
returns table (
  place              smallint,
  award_date         date,
  likes              integer,
  room_id            uuid,
  slug               text,
  title              text,
  cover_path         text,
  artist_username    text,
  artist_avatar_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.rank, a.award_date, a.likes,
         case when v.ok then r.id end,
         case when v.ok then r.slug end,
         case when v.ok then r.title end,
         case when v.ok then (select ar.file_path from public.artworks ar where ar.room_id = r.id order by ar.slot limit 1) end,
         p.username, p.avatar_path
    from public.profile_awards a
    join public.profiles p on p.id = a.user_id
    left join public.rooms r on r.id = a.room_id
    cross join lateral (
      select coalesce(r.publication_status = 'published' and r.moderation_status = 'active', false) as ok
    ) v
   where a.period = p_period
     and a.rank <= 3
     and a.award_date = (select max(x.award_date) from public.profile_awards x where x.period = p_period)
     and public.account_is_active(a.user_id)
   order by a.rank;
$$;

revoke execute on function public.get_round_podium(text) from public;
grant execute on function public.get_round_podium(text) to anon, authenticated;
