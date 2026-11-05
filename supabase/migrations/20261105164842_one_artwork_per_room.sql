-- Cada sala tem uma imagem só. Espelhado em validateArtFiles (src/lib/rules.js).
alter table public.artworks drop constraint if exists artworks_one_per_room;
alter table public.artworks add constraint artworks_one_per_room unique (room_id);
