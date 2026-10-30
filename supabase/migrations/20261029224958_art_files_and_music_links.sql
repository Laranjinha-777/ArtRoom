-- =====================================================================
-- ArtRoom: artes em .png/.fbx e música por link
-- (YouTube, Spotify, SoundCloud).
--
-- Idempotente: pode ser executada mais de uma vez sem erro. Constraints
-- e políticas são removidas com IF EXISTS e recriadas; colunas usam
-- ADD COLUMN IF NOT EXISTS.
--
-- As regras daqui são espelhadas no cliente em src/lib/rules.js.
-- Se mudar uma, mude a outra.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Bucket de artes: aceita PNG e FBX
-- ---------------------------------------------------------------------

-- FBX não tem MIME oficial: navegadores mandam vazio ou
-- application/octet-stream. O cliente envia .fbx como octet-stream, e a
-- política de storage do bloco 2 confere a extensão, então liberar
-- octet-stream aqui não abre espaço para outros formatos.
-- Limite de 50 MB, porque modelos FBX costumam ser bem maiores que PNG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artworks', 'artworks', true, 52428800,
        array['image/png', 'application/octet-stream'])
on conflict (id) do update
  set file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- ---------------------------------------------------------------------
-- 2. Storage: no bucket de artes, só extensões .png e .fbx
-- ---------------------------------------------------------------------

-- Recria as políticas de escrita do schema inicial, mantendo a regra de
-- "cada um na própria pasta" e acrescentando a checagem de extensão.
drop policy if exists "Usuário envia para a própria pasta" on storage.objects;
create policy "Usuário envia para a própria pasta"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (bucket_id <> 'artworks' or lower(storage.extension(name)) in ('png', 'fbx'))
  );

drop policy if exists "Usuário substitui arquivos da própria pasta" on storage.objects;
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
    and (bucket_id <> 'artworks' or lower(storage.extension(name)) in ('png', 'fbx'))
  );


-- ---------------------------------------------------------------------
-- 3. Tabela artworks: valida a extensão e expõe o tipo do arquivo
-- ---------------------------------------------------------------------

-- Garante no banco o que o storage já garante, para o caso de alguém
-- gravar um file_path apontando para outro tipo de arquivo.
-- NOT VALID: vale para linhas novas e editadas, sem barrar a migration
-- se já existirem artes antigas em outro formato (ex.: .webp).
alter table public.artworks drop constraint if exists artworks_file_type_check;
alter table public.artworks
  add constraint artworks_file_type_check
  check (file_path ~* '\.(png|fbx)$') not valid;

-- 'png' ou 'fbx', calculado a partir do caminho. O front usa isso para
-- decidir entre mostrar uma imagem ou carregar um modelo 3D.
alter table public.artworks
  add column if not exists file_type text
  generated always as (lower(substring(file_path from '\.([A-Za-z0-9]+)$'))) stored;


-- ---------------------------------------------------------------------
-- 4. Tabela room_music: link da música
-- ---------------------------------------------------------------------

-- A música agora é um link. file_path continua existindo (passa a ser
-- opcional) para não quebrar dados antigos e para permitir arquivo
-- próprio no futuro; pelo menos um dos dois tem que estar preenchido.
alter table public.room_music add column if not exists url text;
alter table public.room_music alter column file_path drop not null;

-- Aceita só https em youtube.com (www/m/music), youtu.be,
-- open.spotify.com e soundcloud.com (www/m). A barra depois do domínio
-- impede truques como youtube.com.site-falso.com.
alter table public.room_music drop constraint if exists room_music_url_check;
alter table public.room_music
  add constraint room_music_url_check
  check (
    url is null
    or (
      char_length(url) <= 500
      and url ~* '^https://(((www|m|music)\.)?youtube\.com|youtu\.be|open\.spotify\.com|((www|m)\.)?soundcloud\.com)/'
    )
  );

alter table public.room_music drop constraint if exists room_music_source_check;
alter table public.room_music
  add constraint room_music_source_check
  check (num_nonnulls(file_path, url) >= 1);


-- ---------------------------------------------------------------------
-- 5. Permissões e RLS de room_music
-- ---------------------------------------------------------------------

-- O cliente passa a poder gravar a coluna url (os GRANTs por coluna do
-- schema inicial não a incluem). GRANT repetido não dá erro.
grant insert (url), update (url) on public.room_music to authenticated;

-- As políticas antigas exigiam file_path dentro da pasta do usuário; com
-- file_path nulo isso dava NULL e barrava o insert. Agora: só o dono da
-- sala grava, e, se houver arquivo, ele precisa estar na pasta dele.
drop policy if exists "Artista gerencia música da própria sala (insert)" on public.room_music;
create policy "Artista gerencia música da própria sala (insert)"
  on public.room_music for insert
  to authenticated
  with check (
    exists (select 1 from public.rooms r
            where r.id = room_id and r.artist_id = (select auth.uid()))
    and (file_path is null or file_path like (select auth.uid())::text || '/%')
  );

drop policy if exists "Artista gerencia música da própria sala (update)" on public.room_music;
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
    and (file_path is null or file_path like (select auth.uid())::text || '/%')
  );
