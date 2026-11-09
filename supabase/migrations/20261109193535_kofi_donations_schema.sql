-- Doações do Ko-fi. O Ko-fi avisa a função kofi-webhook, que grava aqui. Cada conta
-- tem um código para colar na mensagem da doação; sem ele, a conta Dev liga à mão.
--
-- Regras: doações em reais somam e dão Bronze (R$ 1), Prata (R$ 5), Ouro (R$ 10) ou
-- Diamante (R$ 20), para sempre. Assinatura mensal de qualquer valor dá Realeza
-- enquanto os pagamentos chegarem; pagamentos de assinatura não somam nas medalhas.
-- Cores: doações de R$ 1 a R$ 19 liberam verde e laranja; R$ 20 ou mais, qualquer
-- cor. Assinatura de R$ 5 ou mais libera qualquer cor enquanto estiver paga.

create table if not exists public.kofi_donations (
  message_id      text primary key,
  transaction_id  text,
  kind            text not null,
  is_subscription boolean not null default false,
  amount          numeric(12, 2) not null,
  currency        text not null,
  brl_cents       integer,
  from_name       text,
  message         text,
  user_id         uuid references public.profiles (id) on delete set null,
  donated_at      timestamptz not null,
  received_at     timestamptz not null default now()
);

create index if not exists kofi_donations_user_idx on public.kofi_donations (user_id);

-- Nenhum acesso direto: só as funções abaixo leem e gravam.
alter table public.kofi_donations enable row level security;
revoke all on public.kofi_donations from anon, authenticated;

alter table public.profiles
  add column if not exists donor_code      text,
  add column if not exists donor_tier      text,
  add column if not exists donor_tier_date date,
  add column if not exists subscriber_until timestamptz,
  add column if not exists color_manual    text;

alter table public.profiles drop constraint if exists profiles_donor_code_key;
alter table public.profiles add constraint profiles_donor_code_key unique (donor_code);

alter table public.profiles drop constraint if exists profiles_donor_tier_check;
alter table public.profiles add constraint profiles_donor_tier_check
  check (donor_tier in ('bronze', 'prata', 'ouro', 'diamante'));

alter table public.profiles drop constraint if exists profiles_color_manual_check;
alter table public.profiles add constraint profiles_color_manual_check
  check (color_manual in ('orange', 'free'));

-- O que a conta Dev já liberou à mão continua valendo.
update public.profiles set color_manual = color_access where color_access <> 'none' and color_manual is null;

-- O código fica fora das colunas públicas de propósito.
grant select (donor_tier, donor_tier_date, subscriber_until) on public.profiles to anon, authenticated;

-- Recalcula medalha, Realeza e cores da conta a partir das doações guardadas.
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
    when total >= 2000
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

revoke execute on function public.recompute_donor(uuid) from public, anon, authenticated;

-- A liberação manual agora só mexe na parte manual; doações continuam valendo.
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

  update public.profiles set color_manual = nullif(p_access, 'none') where id = p_user;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;

  perform public.recompute_donor(p_user);
end;
$$;

-- Código pessoal da própria conta; é criado na primeira vez.
create or replace function public.get_my_donor_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  code text;
begin
  if me is null then
    raise exception 'Entre na sua conta' using errcode = '42501';
  end if;
  select donor_code into code from public.profiles where id = me;
  while code is null loop
    begin
      code := 'AR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      update public.profiles set donor_code = code where id = me;
    exception when unique_violation then
      code := null;
    end;
  end loop;
  return code;
end;
$$;

revoke execute on function public.get_my_donor_code() from public, anon;
grant execute on function public.get_my_donor_code() to authenticated;

-- Chamada só pela função kofi-webhook. Repetir o mesmo aviso não conta duas vezes.
create or replace function public.apply_kofi_donation(p jsonb)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  msg      text := nullif(p ->> 'message', '');
  currency text := upper(p ->> 'currency');
  amount   numeric := (p ->> 'amount')::numeric;
  code     text := upper(substring(msg from '(?i)AR-[0-9A-F]{8}'));
  target   uuid;
begin
  if code is not null then
    select id into target from public.profiles where donor_code = code;
  end if;

  insert into public.kofi_donations
    (message_id, transaction_id, kind, is_subscription, amount, currency, brl_cents, from_name, message, user_id, donated_at)
  values (
    p ->> 'message_id',
    p ->> 'kofi_transaction_id',
    coalesce(p ->> 'type', 'Donation'),
    coalesce((p ->> 'is_subscription_payment')::boolean, false),
    amount,
    currency,
    case when currency = 'BRL' then round(amount * 100)::integer end,
    left(p ->> 'from_name', 120),
    left(msg, 500),
    target,
    coalesce((p ->> 'timestamp')::timestamptz, now())
  )
  on conflict (message_id) do nothing;

  if not found then
    return 'repetida';
  end if;
  if target is null then
    return 'sem conta';
  end if;
  perform public.recompute_donor(target);
  return 'aplicada';
end;
$$;

revoke execute on function public.apply_kofi_donation(jsonb) from public, anon, authenticated;
grant execute on function public.apply_kofi_donation(jsonb) to service_role;

-- Painel da conta Dev: ver as doações, ligar à conta certa e desfazer.
create or replace function public.assert_dev()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin()
     or not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and 'dev' = any (p.tags)) then
    raise exception 'Só uma conta Dev pode ver as doações' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.assert_dev() from public, anon, authenticated;

create or replace function public.admin_list_donations()
returns table (
  message_id text, kind text, is_subscription boolean, amount numeric, currency text,
  brl_cents integer, from_name text, message text, username text, donated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_dev();
  return query
    select d.message_id, d.kind, d.is_subscription, d.amount, d.currency,
           d.brl_cents, d.from_name, d.message, p.username, d.donated_at
      from public.kofi_donations d
      left join public.profiles p on p.id = d.user_id
     order by d.donated_at desc
     limit 200;
end;
$$;

revoke execute on function public.admin_list_donations() from public, anon;
grant execute on function public.admin_list_donations() to authenticated;

-- Liga a uma conta (p_username), ou desliga com null. p_brl_cents acerta o valor em
-- reais de quem doou em outra moeda.
create or replace function public.admin_link_donation(p_message_id text, p_username text, p_brl_cents integer default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  previous uuid;
  target   uuid;
begin
  perform public.assert_dev();

  select user_id into previous from public.kofi_donations where message_id = p_message_id;
  if not found then
    raise exception 'Doação não encontrada' using errcode = 'P0002';
  end if;

  if p_username is not null then
    select id into target from public.profiles where username_key = lower(trim(p_username));
    if not found then
      raise exception 'Conta não encontrada' using errcode = 'P0002';
    end if;
  end if;

  update public.kofi_donations
     set user_id = target,
         brl_cents = coalesce(p_brl_cents, brl_cents)
   where message_id = p_message_id;

  if previous is not null then
    perform public.recompute_donor(previous);
  end if;
  if target is not null and target is distinct from previous then
    perform public.recompute_donor(target);
  end if;
end;
$$;

revoke execute on function public.admin_link_donation(text, text, integer) from public, anon;
grant execute on function public.admin_link_donation(text, text, integer) to authenticated;

-- Medalhas de Top, de doador e Realeza, tudo junto para as telas.
create or replace function public.profile_best_awards(p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select jsonb_agg(jsonb_build_object('period', b.period, 'rank', b.rank, 'date', b.award_date) order by b.period desc)
       from (
         select distinct on (a.period) a.period, a.rank, a.award_date
           from public.profile_awards a
          where a.user_id = p_user
          order by a.period, a.rank, a.award_date desc
       ) b),
    '[]'::jsonb
  )
  || coalesce(
    (select jsonb_build_array(jsonb_build_object('donor', p.donor_tier, 'date', p.donor_tier_date))
       from public.profiles p where p.id = p_user and p.donor_tier is not null),
    '[]'::jsonb
  )
  || coalesce(
    (select jsonb_build_array(jsonb_build_object('royal', true))
       from public.profiles p where p.id = p_user and p.subscriber_until > now()),
    '[]'::jsonb
  );
$$;

-- Assinatura vencida: tira as cores no dia seguinte, sem depender de nova doação.
create or replace function public.expire_subscribers()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  u uuid;
begin
  for u in
    select id from public.profiles
     where subscriber_until is not null
       and subscriber_until between now() - interval '3 days' and now()
  loop
    perform public.recompute_donor(u);
  end loop;
end;
$$;

revoke execute on function public.expire_subscribers() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'artroom-expire-subscribers';
select cron.schedule('artroom-expire-subscribers', '30 6 * * *', 'select public.expire_subscribers()');
