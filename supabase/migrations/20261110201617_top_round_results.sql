-- Resultado de cada rodada, separado das tags:
--   - pódio: uma sala por conta; os 3 primeiros ganham as tags de Top 1, 2 e 3
--   - vencedores: as 5 salas mais curtidas (a mesma conta pode ter várias) e,
--     depois delas, as salas do pódio que ficaram de fora, na posição real
--     (6º, 7º...)

create table if not exists public.top_round_results (
  period       text not null check (period in ('weekly', 'monthly')),
  award_date   date not null,
  place        integer not null check (place >= 1),
  room_id      uuid references public.rooms (id) on delete set null,
  artist_id    uuid not null references public.profiles (id) on delete cascade,
  likes        integer check (likes >= 0),
  podium_place smallint check (podium_place between 1 and 3),
  primary key (period, award_date, place)
);

alter table public.top_round_results enable row level security;
revoke all on public.top_round_results from anon, authenticated;

-- As apurações antigas viram resultado com as posições que já tinham.
insert into public.top_round_results (period, award_date, place, room_id, artist_id, likes)
select period, award_date, rank, room_id, user_id, likes from public.profile_awards
on conflict do nothing;

-- Todas as salas da rodada, sem limite por conta (uso interno). Mesma ordem
-- do pódio: mais curtidas, depois quem chegou primeiro ao número.
create or replace function public.round_room_ranking(p_start timestamptz, p_end timestamptz)
returns table (place bigint, room_id uuid, artist_id uuid, likes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select row_number() over (order by vo.likes desc, vo.reached_at, r.id), r.id, r.artist_id, vo.likes
    from public.round_votes(p_start, p_end) vo
    join public.rooms r on r.id = vo.room_id
   where r.publication_status = 'published'
     and r.moderation_status = 'active'
     and public.account_is_active(r.artist_id)
   order by 1;
$$;

revoke execute on function public.round_room_ranking(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.award_top_rooms()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  per text;
  w record;
  day date;
begin
  foreach per in array array['weekly', 'monthly'] loop
    select * into w from public.top_round(per, 1);
    continue when w.round_end < now() - interval '2 days';
    day := (w.round_end at time zone 'America/Sao_Paulo')::date;
    continue when exists (select 1 from public.profile_awards a where a.period = per and a.award_date = day)
               or exists (select 1 from public.top_round_results x where x.period = per and x.award_date = day);

    -- Tags: o pódio, uma por conta.
    insert into public.profile_awards (user_id, room_id, period, rank, award_date, likes)
    select t.artist_id, t.room_id, per, t.place, day, t.likes
      from public.top_round_ranking(w.round_start, w.round_end, 3) t
    on conflict (period, award_date, rank) do nothing;

    -- Vencedores: as 5 salas mais curtidas e as do pódio que ficaram de fora.
    insert into public.top_round_results (period, award_date, place, room_id, artist_id, likes, podium_place)
    select per, day, rr.place, rr.room_id, rr.artist_id, rr.likes, pd.place
      from public.round_room_ranking(w.round_start, w.round_end) rr
      left join public.top_round_ranking(w.round_start, w.round_end, 3) pd on pd.room_id = rr.room_id
     where rr.place <= 5 or pd.place is not null
    on conflict do nothing;
  end loop;
end;
$$;

revoke execute on function public.award_top_rooms() from public, anon, authenticated;

-- Vencedores da última apuração. Sala fora do ar aparece sem link.
-- Substitui get_last_top_round, que fica sem uso.
create or replace function public.get_round_winners(p_period text)
returns table (
  rank               integer,
  award_date         date,
  likes              integer,
  podium_place       smallint,
  room_id            uuid,
  slug               text,
  title              text,
  cover_path         text,
  artist_username    text,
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
  select t.place, t.award_date, t.likes, t.podium_place,
         case when v.ok then r.id end,
         case when v.ok then r.slug end,
         case when v.ok then r.title end,
         case when v.ok then (select ar.file_path from public.artworks ar where ar.room_id = r.id order by ar.slot limit 1) end,
         p.username, p.avatar_path, p.role::text, p.tags, p.hidden_tags,
         public.profile_best_awards(p.id)
    from public.top_round_results t
    join public.profiles p on p.id = t.artist_id
    left join public.rooms r on r.id = t.room_id
    cross join lateral (
      select coalesce(r.publication_status = 'published' and r.moderation_status = 'active', false) as ok
    ) v
   where t.period = p_period
     and t.award_date = (select max(x.award_date) from public.top_round_results x where x.period = p_period)
     and public.account_is_active(t.artist_id)
   order by t.place;
$$;

revoke execute on function public.get_round_winners(text) from public;
grant execute on function public.get_round_winners(text) to anon, authenticated;
