-- O Spotify sai das opções de música: só YouTube e SoundCloud.
-- (Nenhuma sala usa Spotify hoje; se alguma usasse, este CHECK falharia
-- ao ser criado.) Espelhado em src/lib/rules.js (MUSIC_URL_PATTERN).

alter table public.room_music drop constraint if exists room_music_url_check;
alter table public.room_music add constraint room_music_url_check
  check (
    url is null
    or (
      char_length(url) <= 500
      and url ~* '^https://(((www|m|music)\.)?youtube\.com|youtu\.be|((www|m)\.)?soundcloud\.com)/'
    )
  );
