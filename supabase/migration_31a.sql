-- >>> migration_31a.sql
-- ===================================================================
-- Сборка 3.1, часть А. Можно запускать повторно.
-- 1) Рабочий день без машины: работник сам отмечает начало и конец без одометра (решение директора 17.12).
-- 2) Дополнительная работа на объекте: сколько она прибавляет к затратам.

-- ---------- 1. день без машины ----------
create or replace function public.start_shift_nocar(p_lat double precision, p_lng double precision, p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; r public.shifts; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  if p_lat is null or p_lng is null then return jsonb_build_object('error', 'NEED_LOCATION'); end if;
  if exists(select 1 from public.shifts where staff_id = s.id and end_at is null) then return jsonb_build_object('error','SHIFT_ALREADY_OPEN'); end if;
  select * into c from public.config where id = 1;
  insert into public.shifts(staff_id, start_lat, start_lng, start_acc, start_dist, start_wifi_ok, start_device, no_car)
  values (s.id, p_lat, p_lng, p_acc, public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), p_wifi_ok, p_device, true)
  returning * into r;
  if s.kind is distinct from 'office' then
    perform public._notify(null, true, 'Աշխատանքային օր առանց մեքենայի', s.name, null);
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.end_shift_nocar(p_lat double precision, p_lng double precision, p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; r public.shifts; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.shifts where staff_id = s.id and end_at is null;
  if r.id is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  if not r.no_car then return jsonb_build_object('error','NEED_ODO'); end if;
  if exists(select 1 from public.tickets where staff_id = s.id and status in ('enroute','onsite')) then return jsonb_build_object('error','ACTIVE_ORDER'); end if;
  if exists(select 1 from public.leaves where staff_id = s.id and out_at is not null and back_at is null) then return jsonb_build_object('error','ON_LEAVE'); end if;
  select * into c from public.config where id = 1;
  update public.shifts set end_at = now(), end_lat = p_lat, end_lng = p_lng, end_acc = p_acc,
         end_dist = public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), end_wifi_ok = p_wifi_ok, end_device = p_device
   where id = r.id returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.start_shift_nocar(double precision, double precision, real, boolean, boolean, text),
  public.end_shift_nocar(double precision, double precision, real, boolean, boolean, text) from public, anon;
grant execute on function public.start_shift_nocar(double precision, double precision, real, boolean, boolean, text),
  public.end_shift_nocar(double precision, double precision, real, boolean, boolean, text) to authenticated;

-- ---------- 2. дополнительная работа: + к затратам ----------
alter table public.cash_expected add column if not exists extra_cost int;
drop function if exists public.exp_worker_add_obj(uuid, numeric, text, text);
create or replace function public.exp_worker_add_obj(p_place uuid, p_amount numeric, p_what text, p_kind text default 'cash', p_cost numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; pl public.places; x public.cash_expected; amt int; cst int; src text; w text; tail text;
begin
  s := public._staff();
  select * into pl from public.places where id = p_place and active;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_kind, '') not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_cost is not null and (p_cost < 0 or p_cost > 100000000) then return jsonb_build_object('error', 'BAD_COST'); end if;
  w := nullif(left(trim(coalesce(p_what, '')), 120), '');
  if w is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  amt := round(p_amount); cst := nullif(round(coalesce(p_cost, 0)), 0);
  src := left(pl.name || ' · Լրացուցիչ աշխատանք՝ ' || w, 170);
  if exists(select 1 from public.cash_expected where staff_id = s.id and place_id = pl.id and status = 'open' and amount_total = amt and source = src
             and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin, firm, extra_cost)
    values (p_kind, amt, amt, src, s.name, s.id, pl.lat, pl.lng, pl.id, 'worker', pl.firm, cst) returning * into x;
  -- запланированные затраты объекта растут на ту же сумму (только если кассир их уже указал)
  if cst is not null and pl.forecast is not null then update public.places set forecast = forecast + cst where id = pl.id; end if;
  tail := s.name || ' · ' || pl.name || ' · ' || w || coalesce(' · ծախս՝ ' || cst || ' ֏', '');
  perform public._notify(null, true, 'Լրացուցիչ աշխատանք՝ +' || amt || ' ֏', tail, null);
  perform public._req_notify_cashiers('Լրացուցիչ աշխատանք՝ +' || amt || ' ֏', tail);
  return jsonb_build_object('id', x.id, 'amount', x.amount, 'cost', cst);
end $$;
revoke all on function public.exp_worker_add_obj(uuid, numeric, text, text, numeric) from public, anon;
grant execute on function public.exp_worker_add_obj(uuid, numeric, text, text, numeric) to authenticated;

create or replace function public.place_extras(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'at', e.created_at, 'total', coalesce(e.amount_total, e.amount), 'left', e.amount, 'what', e.source,
                     'kind', e.kind, 'status', e.status, 'by_name', e.by_name, 'cost', e.extra_cost) order by e.created_at desc)
      from public.cash_expected e
     where e.place_id = p_place and e.origin = 'worker' and e.status <> 'cancelled' and e.source like '% · Լրացուցիչ աշխատանք՝ %'), '[]'::jsonb)
    else '[]'::jsonb end $$;
notify pgrst, 'reload schema';
