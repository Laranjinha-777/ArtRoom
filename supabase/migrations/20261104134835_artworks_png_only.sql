-- As artes passam a ser só .png: sai o .fbx do bucket, das políticas de envio
-- e do CHECK. Nenhuma arte usava .fbx. Espelhado em src/lib/rules.js.

update storage.buckets
   set allowed_mime_types = array['image/png']
 where id = 'artworks';

alter table public.artworks drop constraint if exists artworks_file_type_check;
alter table public.artworks add constraint artworks_file_type_check
  check (file_path ~* '\.png$');

drop policy if exists "Usuário envia para a própria pasta" on storage.objects;
create policy "Usuário envia para a própria pasta"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('artworks', 'music')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (bucket_id <> 'artworks' or lower(storage.extension(name)) = 'png')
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
    and (bucket_id <> 'artworks' or lower(storage.extension(name)) = 'png')
  );
