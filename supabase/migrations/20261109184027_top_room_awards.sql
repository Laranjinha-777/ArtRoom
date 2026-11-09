-- Tags de Top 1 a 5. Toda segunda-feira às 18:00 (Brasília) o site guarda quem
-- está no pódio semanal. Na primeira segunda-feira do mês guarda também o mensal.
-- As tags são só de aparência: ninguém escreve aqui além da apuração automática.

create table if not exists public.profile_awards (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  room_id    uuid references public.rooms (id) on delete set null,
  period     text not null check (period in ('weekly', 'monthly')),
  rank       smallint not null check (rank between 1 and 5),
  award_date date not null,
  created_at timestamptz not null default now(),
  constraint profile_awards_position_key unique (period, award_date, rank)
);

create index if not exists profile_awards_user_idx on public.profile_awards (user_id);

alter table public.profile_awards enable row level security;

drop policy if exists "Tags de top são públicas" on public.profile_awards;
create policy "Tags de top são públicas"
  on public.profile_awards for select
  to anon, authenticated
  using (true);

revoke all on public.profile_awards from anon, authenticated;
grant select on public.profile_awards to anon, authenticated;

-- A melhor colocação de cada tipo; em empate de colocação, a data mais recente.
create or replace function public.profile_best_awards(p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('period', b.period, 'rank', b.rank, 'date', b.award_date) order by b.period desc),
    '[]'::jsonb
  )
  from (
    select distinct on (a.period) a.period, a.rank, a.award_date
      from public.profile_awards a
     where a.user_id = p_user
     order by a.period, a.rank, a.award_date desc
  ) b;
$$;

grant execute on function public.profile_best_awards(uuid) to anon, authenticated;

-- Destaques também mostra as tags de top.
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
  artist_hidden_tags text[],
  artist_awards      jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, count(*) as likes,
         (select a.file_path from public.artworks a where a.room_id = r.id order by a.slot limit 1),
         p.avatar_path, p.role::text, p.tags, p.hidden_tags,
         public.profile_best_awards(r.artist_id)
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

-- A apuração. Rodar de novo no mesmo dia não duplica nem muda nada.
create or replace function public.award_top_rooms()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  insert into public.profile_awards (user_id, room_id, period, rank, award_date)
  select r.artist_id, r.id, 'weekly', t.ordinality, today
    from public.get_top_rooms(7, 5) with ordinality as t
    join public.rooms r on r.id = t.room_id
  on conflict (period, award_date, rank) do nothing;

  if extract(day from today) <= 7 then
    insert into public.profile_awards (user_id, room_id, period, rank, award_date)
    select r.artist_id, r.id, 'monthly', t.ordinality, today
      from public.get_top_rooms(30, 5) with ordinality as t
      join public.rooms r on r.id = t.room_id
    on conflict (period, award_date, rank) do nothing;
  end if;
end;
$$;

revoke execute on function public.award_top_rooms() from public, anon, authenticated;

-- Segunda-feira, 21:00 UTC = 18:00 em Brasília (o Brasil não tem horário de verão).
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'artroom-top-tags';
select cron.schedule('artroom-top-tags', '0 21 * * 1', 'select public.award_top_rooms()');
