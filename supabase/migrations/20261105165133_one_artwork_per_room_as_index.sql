-- A constraint unique (room_id) fez a API do Supabase tratar artworks como relação
-- um-para-um e devolver um objeto em vez de lista, o que derrubou a TV e os perfis.
-- Um índice único garante a mesma regra sem mudar o formato da API.
alter table public.artworks drop constraint if exists artworks_one_per_room;
create unique index if not exists artworks_one_per_room_idx on public.artworks (room_id);
notify pgrst, 'reload schema';
