-- 32i (25.12): напоминания без ночи и без повторов по каждому запросу; деньги на руках видят не все;
-- объект с деньгами на руках не удаляется; касса отмечает «Մեր օբյեկտ».
-- Заменяются: req_reminders, appeal_reminders (сверить md5 перед применением), политика pch_read.
-- Новые: _remind_due, _amt, place_own_set, _place_del_guard + триггер places_del_guard.

-- 1. Когда напоминать: первые сутки через p_gap после прошлого раза, дальше — реже (p_slow)
create or replace function public._remind_due(p_created timestamptz, p_last timestamptz, p_gap interval, p_slow interval) returns boolean
language sql stable set search_path = public as $$
  select coalesce(p_last, p_created) < now() - case when p_created < now() - interval '24 hours' then p_slow else p_gap end
$$;
create or replace function public._amt(p bigint) returns text
language sql immutable set search_path = public as $$ select replace(to_char(coalesce(p, 0), 'FM999,999,999,990'), ',', ' ') || ' ֏' $$;
revoke all on function public._remind_due(timestamptz, timestamptz, interval, interval) from public, anon, authenticated;
revoke all on function public._amt(bigint) from public, anon, authenticated;

-- 2. Запросы денег. Только 10:00–20:00 и не в воскресенье (_remind_ok). Одно уведомление на все ждущие запросы:
--    директору — через 3 часа, дальше каждые 3 часа, а если висит больше суток — раз в день;
--    кассиру об одобренных, но не выданных — через час, дальше каждый час, после суток — каждые 3 часа.
create or replace function public.req_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; due boolean; k int; txt text; c record; n int := 0;
begin
  if not public._remind_ok(now()) then return 0; end if;

  with w as (
    select r.* from public.cash_requests r
     where r.status = 'forwarded'
        -- директор попросил подождать: напоминаем, только если кассир потом что-то написал
        or (r.status = 'waiting' and
            (select max(l.at) from public.cash_request_log l where l.request_id = r.id and l.actor_role = 'cashier' and l.kind in ('text','voice'))
            > coalesce((select max(l.at) from public.cash_request_log l where l.request_id = r.id and l.actor_role = 'admin'), r.decided_at)))
  select array_agg(w.id), count(*), coalesce(bool_or(public._remind_due(w.created_at, w.last_reminded_at, interval '3 hours', interval '20 hours')), false),
         (select string_agg(t.s, ', ') from (select coalesce(x.requester_name, '—') || '՝ ' || public._amt(x.amount_asked) s from w x order by x.created_at limit 3) t)
    into ids, k, due, txt from w;
  if due then
    insert into public.notify_queue(to_staff, to_admins, title, body, link)
    values (null, true, 'Ձեր որոշմանը սպասում է ' || k || ' գումարի հայտ', txt || case when k > 3 then ' և ևս ' || (k - 3) else '' end, 'req');
    perform public._req_log(i, null, 'system', 'event', 'reminder', null, null) from unnest(ids) i;
    update public.cash_requests set last_reminded_at = now() where id = any(ids);
    n := n + 1;
  end if;

  select array_agg(r.id), count(*), coalesce(bool_or(public._remind_due(coalesce(r.decided_at, r.created_at), r.last_reminded_at, interval '1 hour', interval '3 hours')), false),
         (select string_agg(t.s, ', ') from (select coalesce(x.requester_name, '—') || '՝ ' || public._amt(x.amount_approved) s from public.cash_requests x where x.status = 'approved' order by x.decided_at limit 3) t)
    into ids, k, due, txt from public.cash_requests r where r.status = 'approved';
  if due then
    for c in select id from public.staff where is_cashier and status = 'approved' loop
      insert into public.notify_queue(to_staff, to_admins, title, body, link)
      values (c.id, false, 'Հաստատված է, բայց դեռ տրված չէ՝ ' || k || ' հայտ', txt || case when k > 3 then ' և ևս ' || (k - 3) else '' end, 'req');
    end loop;
    update public.cash_requests set last_reminded_at = now() where id = any(ids);
    n := n + 1;
  end if;
  return n;
end $$;

-- 3. Обращения работников: так же, одним уведомлением и без ночи
create or replace function public.appeal_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; due boolean; k int; txt text;
begin
  if not public._remind_ok(now()) then return 0; end if;
  select array_agg(a.id), count(*), coalesce(bool_or(public._remind_due(a.created_at, a.last_reminded_at, interval '3 hours', interval '20 hours')), false),
         (select string_agg(t.s, E'\n') from (select coalesce(x.staff_name, '—') || '՝ ' || left(coalesce(x.body, 'կցված ֆայլ'), 60) s from public.appeals x where x.status in ('new','seen') order by x.created_at limit 3) t)
    into ids, k, due, txt from public.appeals a where a.status in ('new','seen');
  if not due then return 0; end if;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (null, true, 'Ձեր պատասխանին սպասում է ' || k || ' դիմում', txt || case when k > 3 then E'\nև ևս ' || (k - 3) else '' end, 'appeal');
  perform public._appeal_log(i, null, 'system', 'event', 'reminder', null, null) from unnest(ids) i;
  update public.appeals set last_reminded_at = now() where id = any(ids);
  return 1;
end $$;
revoke all on function public.req_reminders() from public, anon, authenticated;
revoke all on function public.appeal_reminders() from public, anon, authenticated;

-- 4. Деньги клиента на руках у работника: директор, кассир, ответственный за объект и сам работник (раньше — все подтверждённые)
drop policy if exists pch_read on public.place_cash_hand;
create policy pch_read on public.place_cash_hand for select to authenticated
  using ((select public.is_admin()) or (select public._is_cashier()) or staff_id = (select auth.uid()) or public._place_money(place_id));

-- 5. Объект, по которому работник получал деньги клиента, удалить нельзя: вместе с ним пропадала и запись о деньгах
create or replace function public._place_del_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists(select 1 from public.place_cash_hand h where h.place_id = old.id and h.status <> 'cancelled') then
    raise exception 'Այս օբյեկտով աշխատակիցը հաճախորդից գումար է ստացել, դրա համար այն չի ջնջվում։';
  end if;
  return old;
end $$;
revoke all on function public._place_del_guard() from public, anon, authenticated;
drop trigger if exists places_del_guard on public.places;
create trigger places_del_guard before delete on public.places for each row execute function public._place_del_guard();

-- 6. «Մեր օբյեկտ» отмечает и кассир (раньше только директор): у своих объектов нет стадий и заказа
create or replace function public.place_own_set(p_id uuid, p_own boolean, p_device text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; o public.places; v boolean := coalesce(p_own, false);
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into o from public.places where id = p_id for update;
  if o.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(o.dir_own, false) = v then return jsonb_build_object('ok', true, 'same', true); end if;
  update public.places set dir_own = v where id = p_id;
  if not public.is_admin() then   -- правки директора записывает общий триггер admin_audit
    insert into public.admin_log(user_id, actor, action, tbl, row_id, title, changes)
    values (auth.uid(), a.who, 'update', 'places', o.id::text, o.name, jsonb_build_object('dir_own', jsonb_build_object('from', coalesce(o.dir_own, false), 'to', v)));
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_own_set(uuid, boolean, text) from public, anon;
grant execute on function public.place_own_set(uuid, boolean, text) to authenticated;
notify pgrst, 'reload schema';
