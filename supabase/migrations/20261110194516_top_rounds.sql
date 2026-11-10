-- Top em rodadas. Curtidas nunca são apagadas: o coração da sala mostra o
-- total de sempre. O ranking só conta as curtidas dadas dentro da rodada:
--   semanal: de segunda às 18:00 até a segunda seguinte às 18:00 (Brasília)
--   mensal:  do dia 30 às 18:00 até o dia 30 seguinte às 18:00; no mês sem
--            dia 30 (fevereiro), fecha no último dia do mês
-- Regras do ranking:
--   - vale a data da PRIMEIRA curtida: descurtir e curtir de novo não é voto novo
--   - curtida de conta com menos de 1 dia não conta
--   - cada artista entra com uma sala só (a mais curtida dele na rodada)
--   - empate: fica na frente quem chegou primeiro àquele número

-- 1. Primeira curtida de cada pessoa em cada sala ----------------------------
create table if not exists public.like_firsts (
  user_id        uuid not null references public.profiles (id) on delete cascade,
  room_id        uuid not null references public.rooms (id) on delete cascade,
  first_liked_at timestamptz not null,
  primary key (user_id, room_id)
);

create index if not exists like_firsts_time_idx on public.like_firsts (first_liked_at);

alter table public.like_firsts enable row level security;
revoke all on public.like_firsts from anon, authenticated;

insert into public.like_firsts (user_id, room_id, first_liked_at)
select user_id, room_id, created_at from public.likes
on conflict (user_id, room_id) do nothing;

create or replace function public.remember_first_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.like_firsts (user_id, room_id, first_liked_at)
  values (new.user_id, new.room_id, new.created_at)
  on conflict (user_id, room_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.remember_first_like() from public, anon, authenticated;

drop trigger if exists likes_first_trigger on public.likes;
create trigger likes_first_trigger
  after insert on public.likes
  for each row execute function public.remember_first_like();

-- 2. Começo e fim das rodadas --------------------------------------------------
-- Fechamento do mês de p_month, no horário de Brasília (dia 30 ou o último).
create or replace function public.top_month_close(p_month date)
returns timestamp
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', p_month)::date
          + (least(30, extract(day from date_trunc('month', p_month) + interval '1 month - 1 day')::int) - 1))
         + time '18:00';
$$;

-- p_back = 0: rodada atual; 1: a que acabou por último; e assim por diante.
create or replace function public.top_round(p_period text, p_back integer default 0)
returns table (round_start timestamptz, round_end timestamptz)
language plpgsql
stable
set search_path = ''
as $$
declare
  local_now timestamp := now() at time zone 'America/Sao_Paulo';
  back integer := least(greatest(coalesce(p_back, 0), 0), 60);
  s timestamp;
  e timestamp;
  m date;
begin
  if p_period = 'weekly' then
    s := date_trunc('week', local_now) + interval '18 hours';
    if local_now < s then
      s := s - interval '7 days';
    end if;
    s := s - make_interval(days => 7 * back);
    e := s + interval '7 days';
  elsif p_period = 'monthly' then
    m := date_trunc('month', local_now)::date;
    if local_now < public.top_month_close(m) then
      m := (m - interval '1 month')::date;
    end if;
    m := (m - make_interval(months => back))::date;
    s := public.top_month_close(m);
    e := public.top_month_close((m + interval '1 month')::date);
  else
    raise exception 'Período inválido: use weekly ou monthly.';
  end if;
  return query select s at time zone 'America/Sao_Paulo', e at time zone 'America/Sao_Paulo';
end;
$$;

grant execute on function public.top_round(text, integer) to anon, authenticated;

-- 3. Ranking de uma rodada (uso interno) -------------------------------------
create or replace function public.top_round_ranking(p_start timestamptz, p_end timestamptz, p_limit integer)
returns table (place bigint, room_id uuid, artist_id uuid, likes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with votes as (
    select f.room_id, count(*) as likes, max(f.first_liked_at) as reached_at
      from public.like_firsts f
      join public.likes l on l.user_id = f.user_id and l.room_id = f.room_id
      join public.profiles v on v.id = f.user_id
     where f.first_liked_at >= p_start
       and f.first_liked_at < p_end
       and f.first_liked_at >= v.created_at + interval '1 day'
       and public.account_is_active(f.user_id)
     group by f.room_id
  ), best as (
    select distinct on (r.artist_id) r.id, r.artist_id, vo.likes, vo.reached_at
      from votes vo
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

-- 4. Para a página Destaques ---------------------------------------------------
-- Ranking ao vivo da rodada atual. Mesmo formato do get_top_rooms.
create or replace function public.get_top_round(p_period text, p_limit integer default 10)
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
  select r.id, r.slug, r.title, p.username, t.likes,
         (select a.file_path from public.artworks a where a.room_id = r.id order by a.slot limit 1),
         p.avatar_path, p.role::text, p.tags, p.hidden_tags,
         public.profile_best_awards(p.id)
    from public.top_round(p_period, 0) w
    cross join lateral public.top_round_ranking(w.round_start, w.round_end, p_limit) t
    join public.rooms r on r.id = t.room_id
    join public.profiles p on p.id = r.artist_id
   order by t.place;
$$;

revoke execute on function public.get_top_round(text, integer) from public;
grant execute on function public.get_top_round(text, integer) to anon, authenticated;

-- Curtidas que cada vencedor tinha ao fechar a rodada.
alter table public.profile_awards add column if not exists likes integer check (likes >= 0);

-- Vencedores da última apuração. Sala fora do ar aparece sem link.
create or replace function public.get_last_top_round(p_period text)
returns table (
  rank               smallint,
  award_date         date,
  likes              integer,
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
  select a.rank, a.award_date, a.likes,
         case when v.ok then r.id end,
         case when v.ok then r.slug end,
         case when v.ok then r.title end,
         case when v.ok then (select ar.file_path from public.artworks ar where ar.room_id = r.id order by ar.slot limit 1) end,
         p.username, p.avatar_path, p.role::text, p.tags, p.hidden_tags,
         public.profile_best_awards(p.id)
    from public.profile_awards a
    join public.profiles p on p.id = a.user_id
    left join public.rooms r on r.id = a.room_id
    cross join lateral (
      select coalesce(r.publication_status = 'published' and r.moderation_status = 'active', false) as ok
    ) v
   where a.period = p_period
     and a.award_date = (select max(x.award_date) from public.profile_awards x where x.period = p_period)
     and public.account_is_active(a.user_id)
   order by a.rank;
$$;

revoke execute on function public.get_last_top_round(text) from public;
grant execute on function public.get_last_top_round(text) to anon, authenticated;

-- 5. Apuração -------------------------------------------------------------------
-- Roda toda hora: premia a rodada que acabou de fechar, uma vez só. Rodadas que
-- fecharam há mais de 2 dias não são premiadas depois (nem as de antes desta
-- mudança).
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
    continue when exists (select 1 from public.profile_awards a where a.period = per and a.award_date = day);

    insert into public.profile_awards (user_id, room_id, period, rank, award_date, likes)
    select t.artist_id, t.room_id, per, t.place, day, t.likes
      from public.top_round_ranking(w.round_start, w.round_end, 5) t
    on conflict (period, award_date, rank) do nothing;
  end loop;
end;
$$;

revoke execute on function public.award_top_rooms() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'artroom-top-tags';
select cron.schedule('artroom-top-tags', '1 * * * *', 'select public.award_top_rooms()');
