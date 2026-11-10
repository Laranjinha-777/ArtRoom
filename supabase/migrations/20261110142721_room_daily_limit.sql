-- Limites para ninguém encher o armazenamento: até 20 salas por conta em 24 horas,
-- contando também o envio direto de imagens. O envio de áudio fica fechado: as
-- músicas são links do YouTube e do SoundCloud, e os arquivos antigos continuam.

create or replace function public.guard_room_daily_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Pedidos ao mesmo tempo esperam a vez, para não passarem juntos do limite.
  perform pg_advisory_xact_lock(hashtextextended('artroom-room-limit:' || new.artist_id::text, 0));

  if (select count(*)
        from public.rooms r
       where r.artist_id = new.artist_id
         and r.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'Você chegou ao limite de 20 salas por dia. Tente de novo amanhã.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_room_daily_limit() from public, anon, authenticated;

drop trigger if exists rooms_daily_limit_guard on public.rooms;
create trigger rooms_daily_limit_guard
  before insert on public.rooms
  for each row execute function public.guard_room_daily_limit();

create or replace function public.artwork_upload_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) < 20
    from storage.objects o
   where o.bucket_id = 'artworks'
     and (storage.foldername(o.name))[1] = (select auth.uid())::text
     and o.created_at > now() - interval '24 hours';
$$;

revoke execute on function public.artwork_upload_allowed() from public, anon;
grant execute on function public.artwork_upload_allowed() to authenticated;

drop policy if exists "Limite diário de artes" on storage.objects;
create policy "Limite diário de artes"
  on storage.objects as restrictive for insert
  to authenticated
  with check (bucket_id <> 'artworks' or (select public.artwork_upload_allowed()));

drop policy if exists "Envio de áudio desativado" on storage.objects;
create policy "Envio de áudio desativado"
  on storage.objects as restrictive for insert
  to authenticated
  with check (bucket_id <> 'music');
