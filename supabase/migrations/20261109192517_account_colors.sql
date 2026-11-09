-- Cores por conta. color_access diz o que a conta pode usar: 'none', 'orange'
-- (verde ou laranja) ou 'free' (qualquer cor clara o bastante). Por enquanto uma
-- conta Dev libera à mão; depois a integração com o Ko-fi fará isso sozinha.
-- A pessoa escolhe accent_color (o site) e text_color (a fonte da TV em cada sala).
-- Espelhado em src/lib/accent.js.

alter table public.profiles
  add column if not exists color_access text not null default 'none',
  add column if not exists accent_color text;

alter table public.profiles drop constraint if exists profiles_color_access_check;
alter table public.profiles add constraint profiles_color_access_check
  check (color_access in ('none', 'orange', 'free'));

alter table public.profiles drop constraint if exists profiles_accent_color_check;
alter table public.profiles add constraint profiles_accent_color_check
  check (accent_color ~ '^#[0-9a-f]{6}$');

alter table public.rooms add column if not exists text_color text;

alter table public.rooms drop constraint if exists rooms_text_color_check;
alter table public.rooms add constraint rooms_text_color_check
  check (text_color ~ '^#[0-9a-f]{6}$');

grant select (color_access, accent_color) on public.profiles to anon, authenticated;
grant update (accent_color) on public.profiles to authenticated;
grant insert (text_color), update (text_color) on public.rooms to authenticated;

create or replace function public.color_is_allowed(p_access text, p_color text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  r int; g int; b int;
begin
  if p_color is null then
    return true;
  end if;
  if p_access = 'orange' then
    return p_color in ('#7dff8a', '#ffb642');
  end if;
  if p_access <> 'free' then
    return false;
  end if;
  r := ('x' || substr(p_color, 2, 2))::bit(8)::int;
  g := ('x' || substr(p_color, 4, 2))::bit(8)::int;
  b := ('x' || substr(p_color, 6, 2))::bit(8)::int;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 >= 0.45;
end;
$$;

create or replace function public.guard_accent_color()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.accent_color is distinct from old.accent_color
     and not public.color_is_allowed(new.color_access, new.accent_color) then
    raise exception 'Sua conta não pode usar essa cor' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_accent_color_guard on public.profiles;
create trigger profiles_accent_color_guard
  before update on public.profiles
  for each row execute function public.guard_accent_color();

-- O nome vem depois de rooms_before_insert de propósito: os gatilhos rodam em
-- ordem alfabética, e aquele preenche o dono da sala.
create or replace function public.guard_room_text_color()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  access text;
begin
  if new.text_color is null
     or (tg_op = 'UPDATE' and new.text_color is not distinct from old.text_color) then
    return new;
  end if;
  select p.color_access into access from public.profiles p where p.id = new.artist_id;
  if not public.color_is_allowed(access, new.text_color) then
    raise exception 'Sua conta não pode usar essa cor' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_room_text_color() from public, anon, authenticated;
revoke execute on function public.guard_accent_color() from public, anon, authenticated;

drop trigger if exists rooms_text_color_guard on public.rooms;
create trigger rooms_text_color_guard
  before insert or update on public.rooms
  for each row execute function public.guard_room_text_color();

-- Só uma conta Dev libera ou retira. Ao retirar, some o que não vale mais.
create or replace function public.admin_set_color_access(p_user uuid, p_access text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin()
     or not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and 'dev' = any (p.tags)) then
    raise exception 'Só uma conta Dev pode liberar cores' using errcode = '42501';
  end if;

  update public.profiles
     set color_access = p_access,
         accent_color = case when public.color_is_allowed(p_access, accent_color) then accent_color end
   where id = p_user;

  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;

  update public.rooms
     set text_color = null
   where artist_id = p_user
     and not public.color_is_allowed(p_access, text_color);
end;
$$;

revoke execute on function public.admin_set_color_access(uuid, text) from public, anon;
grant execute on function public.admin_set_color_access(uuid, text) to authenticated;
