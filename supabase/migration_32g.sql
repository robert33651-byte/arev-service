-- 32g (25.12): уведомления на все телефоны одного входа; подтверждение выдач из кассы.
-- 1) push_devices: у одного входа несколько телефонов (раньше — один push_token, последний телефон перебивал остальные).
--    Рассылку читает функция notify-push (её тоже обновить); старые колонки push_token продолжают заполняться.
-- 2) cash_state(): деньги в кассе с учётом неподтверждённых выдач и одобренных запросов (директор и кассир).
-- 3) req_issue: выдача самому директору (origin = self) ждёт его подтверждения.
-- 4) cash_confirm_reminders(): напоминания о неподтверждённой выдаче, только 10:00–20:00 по Еревану, кроме воскресенья.

create table if not exists public.push_devices (
  token text primary key,
  user_id uuid not null,
  updated_at timestamptz not null default now()
);
create index if not exists push_devices_user on public.push_devices(user_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;

-- то, что уже записано, переносится: никто не остаётся без уведомлений до следующего запуска приложения
insert into public.push_devices(token, user_id)
select push_token, id from public.staff where push_token is not null
on conflict (token) do nothing;
insert into public.push_devices(token, user_id)
select push_token, user_id from public.admins where push_token is not null
on conflict (token) do nothing;

create or replace function public.save_push_token(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(trim(p_token), '') = '' then return jsonb_build_object('error', 'BAD_TOKEN'); end if;
  update public.staff set push_token = p_token where id = auth.uid();
  update public.admins set push_token = p_token where user_id = auth.uid();
  -- этот телефон больше не числится за другими входами и в старых колонках
  update public.staff set push_token = null where push_token = p_token and id <> auth.uid();
  update public.admins set push_token = null where push_token = p_token and user_id <> auth.uid();
  -- телефон принадлежит тому, кто вошёл на нём последним: прежний владелец на этот телефон больше не получает
  insert into public.push_devices(token, user_id, updated_at) values (p_token, auth.uid(), now())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
  -- телефоны, где приложение не открывали два месяца, больше не считаются
  delete from public.push_devices where updated_at < now() - interval '60 days';
  return jsonb_build_object('ok', true);
end $$;

-- выход из приложения: этот телефон перестаёт получать уведомления этого входа
create or replace function public.drop_push_token(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  delete from public.push_devices where token = p_token and user_id = auth.uid();
  update public.staff set push_token = null where id = auth.uid() and push_token = p_token;
  update public.admins set push_token = null where user_id = auth.uid() and push_token = p_token;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.drop_push_token(text) from public, anon;
grant execute on function public.drop_push_token(text) to authenticated;

-- ---------- касса ----------
alter table public.cash_ledger add column if not exists remind_n integer not null default 0;
alter table public.cash_ledger add column if not exists remind_at timestamptz;
alter table public.cash_ledger add column if not exists escalated_at timestamptz;

-- box      — сколько осталось бы, если считать выданным всё, что кассир отдал (как раньше)
-- pend_*   — выдано, получатель ещё не подтвердил (или оспорил): до подтверждения из кассы не вычитается
-- in_box   — число кассира: box + pend_sum
-- appr_*   — одобрено директором, кассир ещё не выдал
-- left     — останется, когда всё одобренное выдано и всё выданное подтверждено
create or replace function public.cash_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.staff; box bigint; pn int; ps bigint; an int; asum bigint;
begin
  if not public.is_admin() then
    select * into s from public.staff where id = auth.uid();
    if s.id is null or s.status <> 'approved' or not s.is_cashier then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  end if;
  box := public._cash_box();
  select count(*), coalesce(sum(amount), 0) into pn, ps from public.cash_ledger
   where kind = 'issue' and voided_at is null and status in ('pending', 'disputed');
  select count(*), coalesce(sum(coalesce(amount_approved, amount_asked)), 0) into an, asum from public.cash_requests where status = 'approved';
  return jsonb_build_object('box', box, 'pend_n', pn, 'pend_sum', ps, 'in_box', box + ps, 'appr_n', an, 'appr_sum', asum, 'left', box - asum);
end $$;
revoke all on function public.cash_state() from public, anon;
grant execute on function public.cash_state() to authenticated;

CREATE OR REPLACE FUNCTION public.req_issue(p_id uuid, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.staff; r public.cash_requests; res jsonb;
begin
  s := public._staff();
  if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  select * into r from public.cash_requests where id = p_id and status = 'approved' for update;
  if r.id is null or (r.requester_id is null and r.origin not in ('cashier','self')) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform set_config('arev.req_issue', '1', true);
  res := public.cash_issue(r.requester_id, r.amount_approved, r.purpose, 'По запросу', null, p_device);
  if res ? 'error' then return res; end if;
  if r.requester_id is null and r.requester_name <> 'Офис' then update public.cash_ledger set staff_name = r.requester_name where id = (res->>'id')::uuid; end if;
  -- 32g: деньги берёт сам директор — запись ждёт его подтверждения, как у работника (подтверждает cash_admin_confirm)
  if r.requester_id is null and r.origin = 'self' then
    update public.cash_ledger set status = 'pending', confirmed_at = null where id = (res->>'id')::uuid;
  end if;
  update public.cash_requests set status = 'paid', paid_at = now(), issue_id = (res->>'id')::uuid where id = r.id returning * into r;
  perform public._req_log(r.id, s.id, 'cashier', 'event', 'paid', r.amount_approved::text, null);
  return to_jsonb(r);
end $function$;

-- Напоминания о неподтверждённой выдаче. Запускается каждые 10 минут; шлёт только 10:00–20:00 по Еревану, кроме воскресенья.
-- Работнику: через час после выдачи и дальше каждый час; после 10 напоминаний — один раз директору.
-- Директору (деньги на своё имя): через час, дальше каждые 4 часа.
-- Выдачи, сделанные до 25.12.2026, не трогаются.
-- можно ли сейчас слать напоминание: 10:00–20:00 по Еревану, кроме воскресенья
create or replace function public._remind_ok(p_at timestamptz) returns boolean
language sql immutable set search_path = public as $$
  select extract(dow from p_at at time zone 'Asia/Yerevan') <> 0
     and (p_at at time zone 'Asia/Yerevan')::time between time '10:00' and time '20:00'
$$;

create or replace function public.cash_confirm_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; own boolean; gap interval;
begin
  if not public._remind_ok(now()) then return 0; end if;
  for r in select * from public.cash_ledger
            where kind = 'issue' and status = 'pending' and voided_at is null and not hidden
              and at >= timestamptz '2026-12-25 00:00+04'
            order by at
  loop
    own := r.staff_id is null;
    gap := case when own and r.remind_n >= 1 then interval '4 hours' else interval '1 hour' end;
    if coalesce(r.remind_at, r.at) + gap > now() then continue; end if;
    if own then
      insert into public.notify_queue(to_staff, to_admins, title, body, link)
      values (null, true, 'Հաստատեք, որ ստացել եք ' || r.amount || ' ֏', 'Դրամարկղ՝ ' || coalesce(r.purpose, ''), 'cash');
    else
      insert into public.notify_queue(to_staff, to_admins, title, body, link)
      values (r.staff_id, false, 'Հաստատեք, որ ստացել եք ' || r.amount || ' ֏', 'Դրամարկղ՝ ' || coalesce(r.purpose, '') || '։ Հաստատեք հավելվածում։', 'cash');
      if r.remind_n >= 10 and r.escalated_at is null then
        insert into public.notify_queue(to_staff, to_admins, title, body, link)
        values (null, true, public._hy(split_part(coalesce(r.staff_name, ''), ' ', 1), 'nom') || ' չի հաստատում ' || r.amount || ' ֏-ի ստացումը',
                '10 հիշեցումից հետո էլ հաստատում չկա։ ' || coalesce(r.purpose, ''), 'cash');
        update public.cash_ledger set escalated_at = now() where id = r.id;
      end if;
    end if;
    update public.cash_ledger set remind_n = remind_n + 1, remind_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.cash_confirm_reminders() from public, anon, authenticated;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'cash-confirm-reminders';
    perform cron.schedule('cash-confirm-reminders', '*/10 * * * *', 'select public.cash_confirm_reminders()');
  else
    raise notice 'pg_cron не включён: напоминания о выдаче по расписанию работать не будут';
  end if;
end $$;
