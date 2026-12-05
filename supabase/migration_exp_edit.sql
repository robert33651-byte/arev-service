-- 1) Кассир может исправить ожидаемую сумму (договор и остаток) — например, часть была получена раньше, до программы.
--    Правка записывается в историю заказа и видна директору, директор получает уведомление.
-- 2) «Кто принёс работу»: можно выбрать и самого кассира, и директора.
-- Можно запускать повторно.
alter table public.cash_expected add column if not exists brought_name text;
-- запись о правке суммы идёт в историю с суммой 0
alter table public.cash_expected_log drop constraint if exists cash_expected_log_amount_check;
alter table public.cash_expected_log add constraint cash_expected_log_amount_check check (amount >= 0);

create or replace function public.order_bringers() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() and not coalesce((select is_cashier from public.staff where id = auth.uid() and status = 'approved'), false) then
    return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', public._actor_name(a.user_id)))
                     from public.admins a where not exists(select 1 from public.staff s where s.id = a.user_id)), '[]'::jsonb);
end $$;
revoke all on function public.order_bringers() from public, anon;
grant execute on function public.order_bringers() to authenticated;

create or replace function public.obj_order_add(p_place uuid, p_amount numeric, p_cur text default 'AMD', p_kind text default 'cash',
  p_due date default null, p_staff uuid default null, p_what text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; adm boolean := public.is_admin(); e text; who text; pl public.places; amt int; rate numeric; src text; x public.cash_expected; bn text; sid uuid := p_staff;
begin
  if adm then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  select * into pl from public.places where id = p_place;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_kind, 'any') not in ('cash','bank','any') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  -- кто принёс работу: сотрудник (в т.ч. сам кассир) или директор (он не сотрудник — пишем имя)
  if p_staff is not null and not exists(select 1 from public.staff where id = p_staff) then
    if exists(select 1 from public.admins where user_id = p_staff) then bn := public._actor_name(p_staff); sid := null;
    else return jsonb_build_object('error', 'BAD_STAFF'); end if;
  end if;
  src := left(pl.name || coalesce(' · ' || nullif(trim(coalesce(p_what, '')), ''), ''), 170);
  if p_cur = 'USD' then
    select usd_rate into rate from public.config where id = 1;
    if rate is null or rate <= 0 then return jsonb_build_object('error', 'NO_RATE'); end if;
    amt := round(p_amount * rate);
    src := src || ' · ' || trim(to_char(p_amount, 'FM999999990.##'), '.') || ' $';
  else amt := round(p_amount);
  end if;
  if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, lat, lng, place_id, partner, origin, brought_name)
  values (coalesce(p_kind, 'any'), amt, amt, src, p_due, who, sid, pl.lat, pl.lng, pl.id,
          null, case when adm then 'admin' else 'cashier' end, bn)
  returning * into x;
  return to_jsonb(x);
end $$;

drop function if exists public.exp_edit(uuid, int, int, text, text);
create or replace function public.exp_edit(p_id uuid, p_total int, p_left int, p_note text default null, p_device text default null,
  p_due date default null, p_due_set boolean default false)   -- p_due_set = true: срок тоже меняется (null — убрать срок)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; ot int; ol int; nt text; msg text; od date; dch boolean;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  select * into x from public.cash_expected where id = p_id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  ot := coalesce(x.amount_total, x.amount); ol := x.amount;
  if p_total is null or p_left is null or p_total <= 0 or p_left <= 0 or p_left > p_total or p_total > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  od := x.due; dch := coalesce(p_due_set, false) and p_due is distinct from od;
  if p_total = ot and p_left = ol and not dch then return jsonb_build_object('error', 'NO_CHANGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 250), '');
  msg := concat_ws(' · ', case when p_total <> ot then 'պայմանագիր՝ ' || ot || ' → ' || p_total || ' ֏' end,
    case when p_left <> ol then 'մնացորդ՝ ' || ol || ' → ' || p_left || ' ֏' end,
    case when dch then 'ժամկետ՝ ' || coalesce(to_char(od, 'DD/MM/YY'), '—') || ' → ' || coalesce(to_char(p_due, 'DD/MM/YY'), '—') end);
  update public.cash_expected set amount_total = p_total, amount = p_left, due = case when dch then p_due else due end where id = x.id returning * into x;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (x.id, 0, who, 'edit', msg || coalesce(' · ' || nt, ''));
  perform public._notify(null, true, 'Սպասվող մուտքը փոփոխվել է', x.source || ' · ' || msg || ' · փոխել է՝ ' || who || coalesce(' · ' || nt, ''), null);
  return to_jsonb(x);
end $$;
revoke all on function public.exp_edit(uuid, int, int, text, text, date, boolean) from public, anon;
grant execute on function public.exp_edit(uuid, int, int, text, text, date, boolean) to authenticated;
notify pgrst, 'reload schema';
