-- >>> migration_exp_obj_extra.sql
-- ===================================================================
-- Работник на объекте договорился о дополнительной работе за деньги: «+ столько-то» к деньгам объекта.
-- Запись попадает в ожидаемые приходы объекта (как заказ, который добавляет кассир), её сразу видят директор и кассир.
-- Оплату, как и раньше, отмечает кассир. Можно запускать повторно.
create or replace function public.exp_worker_add_obj(p_place uuid, p_amount numeric, p_what text, p_kind text default 'cash')
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; pl public.places; x public.cash_expected; amt int; src text; w text;
begin
  s := public._staff();
  select * into pl from public.places where id = p_place and active;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_kind, '') not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  w := nullif(left(trim(coalesce(p_what, '')), 120), '');
  if w is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  amt := round(p_amount);
  src := left(pl.name || ' · Լրացուցիչ աշխատանք՝ ' || w, 170);
  if exists(select 1 from public.cash_expected where staff_id = s.id and place_id = pl.id and status = 'open' and amount_total = amt and source = src
             and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin, firm)
    values (p_kind, amt, amt, src, s.name, s.id, pl.lat, pl.lng, pl.id, 'worker', pl.firm) returning * into x;
  perform public._notify(null, true, 'Լրացուցիչ աշխատանք՝ +' || amt || ' ֏', s.name || ' · ' || pl.name || ' · ' || w, null);
  perform public._req_notify_cashiers('Լրացուցիչ աշխատանք՝ +' || amt || ' ֏', s.name || ' · ' || pl.name || ' · ' || w);
  return jsonb_build_object('id', x.id, 'amount', x.amount);
end $$;
revoke all on function public.exp_worker_add_obj(uuid, numeric, text, text) from public, anon;
grant execute on function public.exp_worker_add_obj(uuid, numeric, text, text) to authenticated;

-- дополнительные работы по объекту для страницы объекта у работника: что, сколько, сколько уже получено
create or replace function public.place_extras(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'at', e.created_at, 'total', coalesce(e.amount_total, e.amount), 'left', e.amount, 'what', e.source,
                     'kind', e.kind, 'status', e.status, 'by_name', e.by_name) order by e.created_at desc)
      from public.cash_expected e
     where e.place_id = p_place and e.origin = 'worker' and e.status <> 'cancelled' and e.source like '% · Լրացուցիչ աշխատանք՝ %'), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.place_extras(uuid) from public, anon;
grant execute on function public.place_extras(uuid) to authenticated;
notify pgrst, 'reload schema';
