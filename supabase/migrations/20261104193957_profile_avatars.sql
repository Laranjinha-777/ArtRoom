-- Foto de perfil. O site corta e reduz a imagem antes de enviar, mas o banco
-- também impõe os limites. Público lê pela URL; cada um escreve na própria pasta.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Usuário lê a própria pasta de fotos" on storage.objects;
create policy "Usuário lê a própria pasta de fotos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Usuário envia foto para a própria pasta" on storage.objects;
create policy "Usuário envia foto para a própria pasta"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(storage.extension(name)) in ('png', 'jpg', 'webp')
  );

drop policy if exists "Usuário apaga foto da própria pasta" on storage.objects;
create policy "Usuário apaga foto da própria pasta"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Conta suspensa ou banida também não envia foto.
drop policy if exists "Conta ativa para enviar arquivos" on storage.objects;
create policy "Conta ativa para enviar arquivos"
  on storage.objects as restrictive for insert
  to authenticated
  with check (
    bucket_id not in ('artworks', 'music', 'avatars')
    or (select public.account_is_active((select auth.uid())))
  );

-- O perfil só pode apontar para um arquivo da própria pasta.
alter table public.profiles drop constraint if exists profiles_avatar_path_check;
alter table public.profiles add constraint profiles_avatar_path_check
  check (avatar_path ~ ('^' || id::text || '/[A-Za-z0-9-]+\.(png|jpg|webp)$'));
