-- Объект = заказ (наш CRM): кассир регистрирует объект с суммой и тем, кто принёс работу →
-- сразу ожидаемый приход в кассе и в админке. Заказ можно добавить и к уже существующему объекту.
-- Объект — это клиент, которому ставим станцию. Партнёры (покупатели) сюда не относятся.
-- Можно запускать повторно.
alter table public.cash_expected add column if not exists place_id uuid references public.places(id) on delete set null;
alter table public.cash_expected add column if not exists partner text;
alter table public.cash_expected add column if not exists origin text;     -- worker | cashier | admin
update public.cash_expected set origin = case when staff_id is not null then 'worker' else 'cashier' end where origin is null;
create index if not exists cash_expected_place on public.cash_expected(place_id);
-- способ оплаты может быть ещё не известен: «банк или наличными»
alter table public.cash_expected drop constraint if exists cash_expected_kind_check;
alter table public.cash_expected add constraint cash_expected_kind_check check (kind in ('cash','bank','any'));
update public.cash_expected set partner = null where partner is not null and place_id is not null;

-- заказ (ожидаемая сумма) к объекту: кассир или директор
create or replace function public.obj_order_add(p_place uuid, p_amount numeric, p_cur text default 'AMD', p_kind text default 'cash',
  p_due date default null, p_staff uuid default null, p_what text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; adm boolean := public.is_admin(); e text; who text; pl public.places; amt int; rate numeric; src text; x public.cash_expected;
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
  if p_staff is not null and not exists(select 1 from public.staff where id = p_staff) then return jsonb_build_object('error', 'BAD_STAFF'); end if;
  src := left(pl.name || coalesce(' · ' || nullif(trim(coalesce(p_what, '')), ''), ''), 170);
  if p_cur = 'USD' then
    select usd_rate into rate from public.config where id = 1;
    if rate is null or rate <= 0 then return jsonb_build_object('error', 'NO_RATE'); end if;
    amt := round(p_amount * rate);
    src := src || ' · ' || trim(to_char(p_amount, 'FM999999990.##'), '.') || ' $';
  else amt := round(p_amount);
  end if;
  if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, lat, lng, place_id, partner, origin)
  values (coalesce(p_kind, 'any'), amt, amt, src, p_due, who, p_staff, pl.lat, pl.lng, pl.id,
          null, case when adm then 'admin' else 'cashier' end)
  returning * into x;
  return to_jsonb(x);
end $$;

-- новый объект сразу с заказом (сумма и кто принёс работу — по желанию)
create or replace function public.obj_add(p_name text, p_lat double precision, p_lng double precision,
  p_client_name text default null, p_phone text default null, p_address text default null, p_note text default null,
  p_force boolean default false, p_amount numeric default null, p_cur text default 'AMD', p_kind text default 'cash',
  p_due date default null, p_staff uuid default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; o jsonb;
begin
  if not public.is_admin() then
    if not coalesce((select is_cashier from public.staff where id = auth.uid() and status = 'approved'), false) then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  end if;
  if p_amount is not null and p_amount <= 0 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_cur = 'USD' and p_amount is not null and coalesce((select usd_rate from public.config where id = 1), 0) <= 0 then return jsonb_build_object('error', 'NO_RATE'); end if;
  r := public.place_add(p_name, p_lat, p_lng, p_client_name, p_phone, p_address, p_note, 'client', 200, p_force);
  if r ? 'error' or (r->>'id') is null then return r; end if;
  if p_amount is not null then
    o := public.obj_order_add((r->>'id')::uuid, p_amount, p_cur, p_kind, p_due, p_staff, null, p_device);
    if o ? 'error' then return r || jsonb_build_object('order_error', o->>'error'); end if;
    return r || jsonb_build_object('order', o);
  end if;
  return r;
end $$;
revoke all on function public.obj_order_add(uuid, numeric, text, text, date, uuid, text, text),
  public.obj_add(text, double precision, double precision, text, text, text, text, boolean, numeric, text, text, date, uuid, text) from public, anon;
grant execute on function public.obj_order_add(uuid, numeric, text, text, date, uuid, text, text),
  public.obj_add(text, double precision, double precision, text, text, text, text, boolean, numeric, text, text, date, uuid, text) to authenticated;

-- место указали позже — оно переходит и в заказы этого объекта
create or replace function public.place_set_location(p_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; pl public.places;
begin
  if not public.is_admin() then s := public._staff(); if not coalesce(s.is_cashier, false) then return jsonb_build_object('error', 'FORBIDDEN'); end if; end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.places set lat = p_lat, lng = p_lng, active = true where id = p_id and lat is null returning * into pl;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.cash_expected set lat = p_lat, lng = p_lng where place_id = p_id and lat is null;
  return jsonb_build_object('ok', true, 'name', pl.name);
end $$;

-- работник может отменить только свой заказ (не тот, что записала касса)
create or replace function public.exp_worker_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected;
begin
  s := public._staff();
  select * into x from public.cash_expected where id = p_id and staff_id = s.id and status = 'open' and coalesce(origin, 'worker') = 'worker' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.amount <> coalesce(x.amount_total, x.amount) then return jsonb_build_object('error', 'HAS_PAYMENTS'); end if;
  update public.cash_expected set status = 'cancelled', closed_at = now(), closed_by = s.name where id = x.id;
  perform public._notify(null, true, 'Պատվերը չեղարկվել է՝ ' || x.amount || ' ֏', s.name || ' · ' || x.source, null);
  return jsonb_build_object('ok', true);
end $$;

-- закрытие ожидаемого прихода целиком (старый способ; оплаты по частям — exp_pay в migration_obj_pay.sql)
create or replace function public.exp_close(p_id uuid, p_received boolean, p_device text default null, p_amount int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; res jsonb; part int;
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
  part := coalesce(p_amount, x.amount);
  if p_received and (part <= 0 or part > x.amount) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_received and x.kind = 'cash' then
    res := public.cash_topup(part, 'Ожидаемый приход: ' || x.source || case when part < x.amount then ' (часть)' else '' end, p_device);
    if res ? 'error' then return res; end if;
  end if;
  if p_received then
    insert into public.cash_expected_log(exp_id, amount, by_name) values (x.id, part, who);
    -- директору: кто, сколько и от кого принял из ожидаемых
    perform public._notify(null, true,
      case when x.kind = 'cash' then 'Приход в кассу: ' else 'Пришло на банк: ' end || part || ' ֏',
      x.source || ' · принял(а) ' || who || case when part < x.amount then ' · осталось ' || (x.amount - part) || ' ֏' else ' · получено полностью' end, null);
  end if;
  if p_received and part < x.amount then
    update public.cash_expected set amount = amount - part where id = x.id returning * into x;
    return to_jsonb(x) || jsonb_build_object('partial', part);
  end if;
  update public.cash_expected set status = case when p_received then 'received' else 'cancelled' end, closed_at = now(), closed_by = who where id = x.id returning * into x;
  return to_jsonb(x);
end $$;

notify pgrst, 'reload schema';
