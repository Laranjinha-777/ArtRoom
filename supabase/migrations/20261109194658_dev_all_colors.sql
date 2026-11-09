-- Conta Dev tem todas as cores liberadas, sem precisar doar. Quem perde o Dev volta
-- ao que as doações e a liberação manual derem.

create or replace function public.recompute_donor(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  total       integer;
  tier        text;
  sub_cents   integer;
  sub_until   timestamptz;
  access      text;
begin
  select coalesce(sum(d.brl_cents), 0) into total
    from public.kofi_donations d
   where d.user_id = p_user and not d.is_subscription and d.brl_cents is not null;

  tier := case
    when total >= 2000 then 'diamante'
    when total >= 1000 then 'ouro'
    when total >= 500 then 'prata'
    when total >= 100 then 'bronze'
  end;

  select d.brl_cents, d.donated_at + interval '35 days' into sub_cents, sub_until
    from public.kofi_donations d
   where d.user_id = p_user and d.is_subscription
   order by d.donated_at desc
   limit 1;

  select case
    when 'dev' = any (p.tags)
      or total >= 2000
      or (sub_until > now() and coalesce(sub_cents, 0) >= 500)
      or p.color_manual = 'free' then 'free'
    when total >= 100 or p.color_manual = 'orange' then 'orange'
    else 'none'
  end into access
  from public.profiles p where p.id = p_user;

  update public.profiles p
     set donor_tier = tier,
         donor_tier_date = case
           when tier is null then null
           when tier is distinct from p.donor_tier then (now() at time zone 'America/Sao_Paulo')::date
           else p.donor_tier_date
         end,
         subscriber_until = sub_until,
         color_access = access,
         accent_color = case when public.color_is_allowed(access, p.accent_color) then p.accent_color end
   where p.id = p_user;

  update public.rooms r
     set text_color = null
   where r.artist_id = p_user
     and not public.color_is_allowed(access, r.text_color);
end;
$$;

-- Igual à versão anterior, mais o recálculo no final: dar ou tirar o Dev muda as cores.
create or replace function public.admin_set_profile_access(p_user uuid, p_admin boolean, p_tags text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller        uuid := (select auth.uid());
  caller_is_dev boolean;
  target        public.profiles%rowtype;
  new_tags      text[] := coalesce((select array_agg(distinct t order by t) from unnest(p_tags) as t), '{}');
  old_tags      text[];
  want_admin    boolean := p_admin or 'dev' = any (new_tags);
  was_admin     boolean;
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito a administradores' using errcode = '42501';
  end if;

  select 'dev' = any (p.tags) into caller_is_dev from public.profiles p where p.id = caller;

  select * into target from public.profiles p where p.id = p_user for update;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;

  old_tags  := coalesce((select array_agg(distinct t order by t) from unnest(target.tags) as t), '{}');
  was_admin := target.role = 'admin';

  if not caller_is_dev and (new_tags <> old_tags or (was_admin and not want_admin)) then
    raise exception 'Só uma conta Dev pode tirar Admin ou mudar as tags Dev e Beta tester' using errcode = '42501';
  end if;

  if p_user = caller and (not want_admin or not ('dev' = any (new_tags))) and caller_is_dev then
    raise exception 'Você não pode tirar o próprio Dev ou Admin' using errcode = '42501';
  end if;

  -- Conta suspensa ou banida não vira admin: admin não pode ser moderado, e ela
  -- nunca mais poderia ser reativada.
  if want_admin and not was_admin and not public.account_is_active(p_user) then
    raise exception 'Reative a conta antes de torná-la admin' using errcode = '22023';
  end if;

  update public.profiles
     set role = case when want_admin then 'admin'::public.app_role else 'artist'::public.app_role end,
         tags = new_tags,
         hidden_tags = array(
           select h from unnest(target.hidden_tags) as h
            where not (h = any (new_tags) and not h = any (old_tags))
              and not (h = 'admin' and want_admin and not was_admin)
         )
   where id = p_user;

  perform public.recompute_donor(p_user);
end;
$$;

-- Vale já para quem hoje é Dev.
select public.recompute_donor(id) from public.profiles where 'dev' = any (tags);
