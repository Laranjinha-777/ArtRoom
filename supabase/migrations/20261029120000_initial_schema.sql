-- =====================================================================
-- ArtRoom: schema inicial
-- Salas 3D com artes e música, likes, denúncias e banimentos.
--
-- Convenções:
--   * Todo acesso de cliente (anon/authenticated) passa por RLS.
--   * Colunas que o cliente não deve escrever (contadores, status de
--     moderação, slug, datas) ficam fora dos GRANTs de coluna; só
--     triggers SECURITY DEFINER as alteram.
--   * Meses são calculados em UTC.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------

-- Todo usuário logado pode criar salas, então "artist" é o papel padrão.
-- Visitantes anônimos não têm perfil.
create type public.app_role as enum ('artist', 'admin');

create type public.publication_status as enum ('draft', 'published');

-- Moderação tem só dois estados; o histórico (quem/quando/por quê)
-- fica em room_bans.
create type public.moderation_status as enum ('active', 'banned');

-- pending: aguardando análise · dismissed: arquivada sem ação ·
-- actioned: resultou em banimento.
create type public.report_status as enum ('pending', 'dismissed', 'actioned');


-- ---------------------------------------------------------------------
-- 2. Perfis (1:1 com auth.users)
-- ---------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text check (char_length(display_name) <= 60),
  bio          text check (char_length(bio) <= 500),
  avatar_path  text,
  role         public.app_role not null default 'artist',
  created_at   timestamptz not null default now()
);

-- Cria o perfil automaticamente no cadastro. O username provisório
-- (user_ + 24 hex do id, 96 bits) pode ser trocado depois pelo usuário.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    'user_' || right(replace(new.id::text, '-', ''), 24),
    nullif(left(new.raw_user_meta_data ->> 'display_name', 60), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Usado nas políticas. SECURITY DEFINER evita recursão de RLS e o
-- resultado depende só de auth.uid(), então não vaza nada.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;


-- ---------------------------------------------------------------------
-- 3. Salas
-- ---------------------------------------------------------------------

create table public.rooms (
  id                 uuid primary key default gen_random_uuid(),
  -- Identificador público do link (/r/<slug>). Gerado no insert e
  -- imutável: não está em nenhum GRANT de escrita.
  slug               text not null unique check (slug ~ '^[A-Za-z0-9_-]{10}$'),
  artist_id          uuid not null default auth.uid()
                     references public.profiles (id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 120),
  description        text check (char_length(description) <= 2000),
  publication_status public.publication_status not null default 'draft',
  moderation_status  public.moderation_status not null default 'active',
  -- Data da última publicação; ordena "últimas publicadas".
  published_at       timestamptz,
  -- Contador desnormalizado mantido pelo trigger de likes.
  likes_count        integer not null default 0 check (likes_count >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index rooms_artist_id_idx on public.rooms (artist_id);

-- Índices parciais só com salas públicas: atendem listagem pública,
-- top de todos os tempos e sorteio sem tocar em rascunhos/banidas.
create index rooms_public_recent_idx on public.rooms (published_at desc)
  where publication_status = 'published' and moderation_status = 'active';
create index rooms_public_likes_idx on public.rooms (likes_count desc)
  where publication_status = 'published' and moderation_status = 'active';

-- Painel admin: publicadas, inclusive banidas.
create index rooms_admin_recent_idx on public.rooms (published_at desc)
  where publication_status = 'published';

-- 10 caracteres base64url tirados de um UUID v4 (~56 bits aleatórios).
-- A chance de colisão é desprezível, e mesmo assim o trigger abaixo
-- tenta de novo e o UNIQUE é a garantia final.
create function public.generate_room_slug()
returns text
language sql
volatile
set search_path = ''
as $$
  select left(translate(encode(uuid_send(gen_random_uuid()), 'base64'), '+/', '-_'), 10);
$$;

-- SECURITY DEFINER para enxergar slugs de salas que o usuário não vê
-- (rascunhos de outros artistas) na checagem de colisão.
create function public.rooms_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  loop
    new.slug := public.generate_room_slug();
    exit when not exists (select 1 from public.rooms where slug = new.slug);
  end loop;
  return new;
end;
$$;

create trigger rooms_before_insert
  before insert on public.rooms
  for each row execute function public.rooms_before_insert();

-- Publicar exige música e ao menos uma arte ("a música é publicada
-- junto com a sala"). Também marca published_at e updated_at.
-- updated_at só muda com edição de conteúdo, não com likes.
create function public.rooms_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.publication_status = 'published' and old.publication_status <> 'published' then
    if not exists (select 1 from public.room_music where room_id = new.id) then
      raise exception 'A sala precisa de uma música para ser publicada'
        using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.artworks where room_id = new.id) then
      raise exception 'A sala precisa de ao menos uma arte para ser publicada'
        using errcode = 'check_violation';
    end if;
    new.published_at := now();
  end if;

  if (new.title, new.description, new.publication_status)
     is distinct from (old.title, old.description, old.publication_status) then
    new.updated_at := now();
  end if;

  return new;
end;
$$;

create trigger rooms_before_update
  before update on public.rooms
  for each row execute function public.rooms_before_update();


-- ---------------------------------------------------------------------
-- 4. Artes e música da sala
-- ---------------------------------------------------------------------

-- Interpretação escolhida: cada arte ocupa um "slot" numerado da sala;
-- o front decide onde cada slot fica no espaço 3D. Isso evita guardar
-- coordenadas e deixa a cena livre para mudar.
create table public.artworks (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  -- Caminho no bucket "artworks": <user_id>/<arquivo>
  file_path  text not null,
  title      text check (char_length(title) <= 120),
  slot       smallint not null check (slot between 0 and 99),
  created_at timestamptz not null default now(),
  -- Deferrable para permitir trocar dois slots na mesma transação.
  constraint artworks_room_slot_key unique (room_id, slot) deferrable initially deferred
);

-- Uma música por sala: room_id é a própria chave primária.
create table public.room_music (
  room_id    uuid primary key references public.rooms (id) on delete cascade,
  -- Caminho no bucket "music": <user_id>/<arquivo>
  file_path  text not null,
  title      text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 5. Likes e contadores
-- ---------------------------------------------------------------------

-- A PK garante no máximo um like por usuário por sala.
create table public.likes (
  user_id    uuid not null default auth.uid()
             references public.profiles (id) on delete cascade,
  room_id    uuid not null references public.rooms (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, room_id)
);

create index likes_room_id_idx on public.likes (room_id);

-- Likes por sala por mês (mês do like, em UTC). Alimenta o top do mês
-- sem varrer a tabela de likes a cada consulta.
create table public.room_monthly_likes (
  room_id     uuid not null references public.rooms (id) on delete cascade,
  month       date not null check (month = date_trunc('month', month)::date),
  likes_count integer not null default 0 check (likes_count >= 0),
  primary key (room_id, month)
);

create index room_monthly_likes_ranking_idx
  on public.room_monthly_likes (month, likes_count desc);

-- Mantém rooms.likes_count e room_monthly_likes na mesma transação do
-- like/unlike. Descurtir desconta do mês em que o like foi dado.
create function public.handle_like_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.rooms
      set likes_count = likes_count + 1
      where id = new.room_id;

    insert into public.room_monthly_likes (room_id, month, likes_count)
    values (new.room_id, date_trunc('month', new.created_at at time zone 'UTC')::date, 1)
    on conflict (room_id, month)
      do update set likes_count = public.room_monthly_likes.likes_count + 1;

    return new;
  end if;

  update public.rooms
    set likes_count = greatest(likes_count - 1, 0)
    where id = old.room_id;

  update public.room_monthly_likes
    set likes_count = greatest(likes_count - 1, 0)
    where room_id = old.room_id
      and month = date_trunc('month', old.created_at at time zone 'UTC')::date;

  return old;
end;
$$;

create trigger likes_count_trigger
  after insert or delete on public.likes
  for each row execute function public.handle_like_change();


-- ---------------------------------------------------------------------
-- 6. Denúncias
-- ---------------------------------------------------------------------

-- Motivo em texto livre (interpretação mais simples); pode virar enum
-- de categorias depois. Denunciar não altera a sala.
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms (id) on delete cascade,
  reporter_id uuid not null default auth.uid()
              references public.profiles (id) on delete cascade,
  reason      text not null check (char_length(reason) between 3 and 1000),
  status      public.report_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);

-- Evita spam: uma denúncia pendente por usuário por sala.
create unique index reports_one_pending_per_user_idx
  on public.reports (room_id, reporter_id) where status = 'pending';

-- Fila de moderação.
create index reports_pending_idx
  on public.reports (room_id, created_at) where status = 'pending';

-- Registra quem analisou e quando, sem o cliente informar.
create function public.reports_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger reports_before_update
  before update on public.reports
  for each row execute function public.reports_before_update();


-- ---------------------------------------------------------------------
-- 7. Banimentos
-- ---------------------------------------------------------------------

-- Histórico de banimentos. Banir = inserir; desbanir = preencher
-- lifted_at. rooms.moderation_status é derivado daqui por trigger.
create table public.room_bans (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  banned_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  reason     text not null check (char_length(reason) between 3 and 1000),
  banned_at  timestamptz not null default now(),
  lifted_by  uuid references public.profiles (id) on delete set null,
  lifted_at  timestamptz,
  constraint room_bans_lift_after_ban check (lifted_at is null or lifted_at >= banned_at)
);

-- No máximo um banimento ativo por sala.
create unique index room_bans_one_active_idx
  on public.room_bans (room_id) where lifted_at is null;

create function public.room_bans_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.lifted_at is not null then
    raise exception 'Este banimento já foi encerrado' using errcode = 'check_violation';
  end if;
  if new.lifted_at is not null then
    new.lifted_at := now();
    new.lifted_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger room_bans_before_update
  before update on public.room_bans
  for each row execute function public.room_bans_before_update();

-- Sincroniza a sala com o banimento. Ao banir, as denúncias pendentes
-- da sala viram "actioned", já que a decisão foi tomada.
create function public.room_bans_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_banned boolean;
begin
  is_banned := exists (
    select 1 from public.room_bans
    where room_id = new.room_id and lifted_at is null
  );

  update public.rooms
    set moderation_status = case when is_banned then 'banned' else 'active' end::public.moderation_status
    where id = new.room_id;

  if tg_op = 'INSERT' then
    update public.reports
      set status = 'actioned', reviewed_by = new.banned_by, reviewed_at = now()
      where room_id = new.room_id and status = 'pending';
  end if;

  return new;
end;
$$;

create trigger room_bans_after_change
  after insert or update on public.room_bans
  for each row execute function public.room_bans_after_change();


-- ---------------------------------------------------------------------
-- 8. Permissões de tabela (GRANTs)
-- ---------------------------------------------------------------------

-- O Supabase concede ALL em tabelas novas a anon/authenticated.
-- Revogamos tudo e concedemos só o necessário, coluna por coluna:
-- o RLS decide QUAIS linhas, os GRANTs decidem QUAIS colunas.
revoke all on
  public.profiles, public.rooms, public.artworks, public.room_music,
  public.likes, public.room_monthly_likes, public.reports, public.room_bans
from anon, authenticated;

grant select on
  public.profiles, public.rooms, public.artworks, public.room_music,
  public.room_monthly_likes
to anon, authenticated;

-- role não está aqui: ninguém se promove a admin pelo cliente.
grant update (username, display_name, bio, avatar_path) on public.profiles to authenticated;

-- Sala nasce como rascunho; slug, contadores e moderação ficam fora.
grant insert (title, description) on public.rooms to authenticated;
grant update (title, description, publication_status) on public.rooms to authenticated;
grant delete on public.rooms to authenticated;

grant insert (room_id, file_path, title, slot),
      update (file_path, title, slot),
      delete
  on public.artworks to authenticated;

grant insert (room_id, file_path, title),
      update (file_path, title),
      delete
  on public.room_music to authenticated;

-- Só room_id: user_id vem de auth.uid() e created_at não pode ser
-- forjado para cair em outro mês.
grant select, insert (room_id), delete on public.likes to authenticated;

grant select, insert (room_id, reason), update (status) on public.reports to authenticated;

grant select, insert (room_id, reason), update (lifted_at) on public.room_bans to authenticated;


-- ---------------------------------------------------------------------
-- 9. Row Level Security
-- ---------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.rooms              enable row level security;
alter table public.artworks           enable row level security;
alter table public.room_music         enable row level security;
alter table public.likes              enable row level security;
alter table public.room_monthly_likes enable row level security;
alter table public.reports            enable row level security;
alter table public.room_bans          enable row level security;

-- (select auth.uid()) em vez de auth.uid(): o Postgres avalia uma vez
-- por consulta, não por linha.

-- profiles ------------------------------------------------------------

create policy "Perfis são públicos"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "Usuário edita o próprio perfil"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- rooms ---------------------------------------------------------------

-- Público vê só publicadas e não banidas; o artista vê as próprias
-- (inclusive rascunho e banida); o admin vê todas.
create policy "Salas visíveis"
  on public.rooms for select
  to anon, authenticated
  using (
    (publication_status = 'published' and moderation_status = 'active')
    or artist_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Artista cria sala própria"
  on public.rooms for insert
  to authenticated
  with check (artist_id = (select auth.uid()));

create policy "Artista edita a própria sala"
  on public.rooms for update
  to authenticated
  using (artist_id = (select auth.uid()))
  with check (artist_id = (select auth.uid()));

create policy "Artista apaga a própria sala"
  on public.rooms for delete
  to authenticated
  using (artist_id = (select auth.uid()));

-- artworks ------------------------------------------------------------

-- O subselect em rooms já passa pelo RLS de rooms, então a arte segue
-- exatamente a visibilidade da sala.
create policy "Artes seguem a visibilidade da sala"
  on public.artworks for select
  to anon, authenticated
  using (exists (select 1 from public.rooms r where r.id = room_id));

-- Escrita: só o dono da sala, e o arquivo tem que estar na pasta dele.
create policy "Artista gerencia artes da própria sala (insert)"
  on public.artworks for insert
  to authenticated
  with check (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
    and file_path like (select auth.uid())::text || '/%'
  );

create policy "Artista gerencia artes da própria sala (update)"
  on public.artworks for update
  to authenticated
  using (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
    and file_path like (select auth.uid())::text || '/%'
  );

create policy "Artista gerencia artes da própria sala (delete)"
  on public.artworks for delete
  to authenticated
  using (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
  );

-- room_music ----------------------------------------------------------

create policy "Música segue a visibilidade da sala"
  on public.room_music for select
  to anon, authenticated
  using (exists (select 1 from public.rooms r where r.id = room_id));

create policy "Artista gerencia música da própria sala (insert)"
  on public.room_music for insert
  to authenticated
  with check (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
    and file_path like (select auth.uid())::text || '/%'
  );

create policy "Artista gerencia música da própria sala (update)"
  on public.room_music for update
  to authenticated
  using (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
    and file_path like (select auth.uid())::text || '/%'
  );

create policy "Artista gerencia música da própria sala (delete)"
  on public.room_music for delete
  to authenticated
  using (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
  );

-- likes ---------------------------------------------------------------

-- Cada usuário vê só os próprios likes (para pintar o 👍); os totais
-- públicos vêm de rooms.likes_count.
create policy "Usuário vê os próprios likes"
  on public.likes for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Like só em sala publicada e não banida.
create policy "Usuário curte sala pública"
  on public.likes for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.rooms r
                where r.id = room_id
                  and r.publication_status = 'published'
                  and r.moderation_status = 'active')
  );

create policy "Usuário remove o próprio like"
  on public.likes for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- room_monthly_likes --------------------------------------------------

-- Só leitura pelo cliente; escrita apenas pelo trigger de likes.
create policy "Contagem mensal segue a visibilidade da sala"
  on public.room_monthly_likes for select
  to anon, authenticated
  using (exists (select 1 from public.rooms r where r.id = room_id));

-- reports -------------------------------------------------------------

create policy "Denunciante vê as próprias denúncias; admin vê todas"
  on public.reports for select
  to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));

create policy "Usuário denuncia sala pública"
  on public.reports for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (select 1 from public.rooms r
                where r.id = room_id
                  and r.publication_status = 'published'
                  and r.moderation_status = 'active')
  );

create policy "Admin analisa denúncias"
  on public.reports for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- room_bans -----------------------------------------------------------

create policy "Admin vê banimentos"
  on public.room_bans for select
  to authenticated
  using ((select public.is_admin()));

create policy "Admin bane salas"
  on public.room_bans for insert
  to authenticated
  with check ((select public.is_admin()) and banned_by = (select auth.uid()));

create policy "Admin encerra banimentos"
  on public.room_bans for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));


-- ---------------------------------------------------------------------
-- 10. Funções de leitura (RPC)
-- ---------------------------------------------------------------------

-- Todas são SECURITY INVOKER (padrão): rodam com o RLS de quem chama.
-- Mesmo assim filtram publicada + ativa explicitamente, para que um
-- admin logado não veja salas banidas no sorteio ou nos rankings.

-- ORDER BY random() é o mais simples e serve bem até dezenas de
-- milhares de salas; se crescer, trocar por TABLESAMPLE ou id aleatório.
create function public.get_random_room()
returns setof public.rooms
language sql
volatile
set search_path = ''
as $$
  select *
  from public.rooms
  where publication_status = 'published'
    and moderation_status = 'active'
  order by random()
  limit 1;
$$;

-- Top do mês corrente (UTC) por likes recebidos no mês.
create function public.get_top_rooms_month(p_limit integer default 10)
returns table (
  room_id         uuid,
  slug            text,
  title           text,
  artist_username text,
  likes           integer
)
language sql
stable
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, m.likes_count
  from public.room_monthly_likes m
  join public.rooms r on r.id = m.room_id
  join public.profiles p on p.id = r.artist_id
  where m.month = date_trunc('month', now() at time zone 'UTC')::date
    and m.likes_count > 0
    and r.publication_status = 'published'
    and r.moderation_status = 'active'
  order by m.likes_count desc, r.published_at desc, r.id
  limit least(greatest(p_limit, 1), 50);
$$;

-- Top de todos os tempos pelo contador desnormalizado.
create function public.get_top_rooms_all_time(p_limit integer default 10)
returns table (
  room_id         uuid,
  slug            text,
  title           text,
  artist_username text,
  likes           integer
)
language sql
stable
set search_path = ''
as $$
  select r.id, r.slug, r.title, p.username, r.likes_count
  from public.rooms r
  join public.profiles p on p.id = r.artist_id
  where r.publication_status = 'published'
    and r.moderation_status = 'active'
  order by r.likes_count desc, r.published_at desc, r.id
  limit least(greatest(p_limit, 1), 50);
$$;

-- Painel admin: últimas publicadas, incluindo banidas, com o número de
-- denúncias pendentes de cada uma.
create function public.admin_get_latest_rooms(
  p_limit  integer default 50,
  p_offset integer default 0
)
returns table (
  room_id           uuid,
  slug              text,
  title             text,
  artist_username   text,
  moderation_status public.moderation_status,
  published_at      timestamptz,
  likes             integer,
  pending_reports   bigint
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito a administradores' using errcode = '42501';
  end if;

  return query
    select r.id, r.slug, r.title, p.username, r.moderation_status,
           r.published_at, r.likes_count,
           (select count(*) from public.reports rp
             where rp.room_id = r.id and rp.status = 'pending')
    from public.rooms r
    join public.profiles p on p.id = r.artist_id
    where r.publication_status = 'published'
    order by r.published_at desc, r.id
    limit least(greatest(p_limit, 1), 200)
    offset greatest(p_offset, 0);
end;
$$;

-- Funções internas não precisam ser chamáveis via RPC.
revoke execute on function public.generate_room_slug() from anon, authenticated, public;
revoke execute on function public.admin_get_latest_rooms(integer, integer) from anon, public;
grant execute on function public.admin_get_latest_rooms(integer, integer) to authenticated;


-- ---------------------------------------------------------------------
-- 11. Storage
-- ---------------------------------------------------------------------

-- Buckets públicos: leitura por URL direta, sem custo de URL assinada.
-- Limitação aceita: o arquivo de uma sala banida continua acessível por
-- quem já tem a URL; a sala em si some das listagens. Para esconder
-- também o arquivo, tornar privados e servir com signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('artworks', 'artworks', true, 10485760,
   array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('music', 'music', true, 20971520,
   array['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/aac', 'audio/mp4'])
on conflict (id) do nothing;

-- Cada usuário só escreve na própria pasta: <bucket>/<user_id>/...
create policy "Usuário lê a própria pasta"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Usuário envia para a própria pasta"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Usuário substitui arquivos da própria pasta"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Usuário apaga arquivos da própria pasta"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
