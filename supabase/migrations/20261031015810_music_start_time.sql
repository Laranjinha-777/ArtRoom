-- Ponto de início da música: o artista escolhe o trecho (em segundos) de
-- onde a música da sala começa a tocar. 0 = do começo. Limite de 12 horas,
-- folgado para qualquer vídeo/faixa.

alter table public.room_music
  add column if not exists start_seconds integer not null default 0;

alter table public.room_music drop constraint if exists room_music_start_seconds_check;
alter table public.room_music add constraint room_music_start_seconds_check
  check (start_seconds between 0 and 43200);

-- O dono grava e altera (as políticas de room_music já limitam às salas
-- dele); a leitura pública já vem do grant de select da tabela.
grant insert (start_seconds), update (start_seconds) on public.room_music to authenticated;
