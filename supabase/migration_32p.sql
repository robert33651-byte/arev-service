-- migration_32p: топливо считается только по одометру (решение пользователя 29.12.2026).
-- Было (31e): пробег дня — меньшее из GPS и одометра, сегодняшний незакрытый день — по GPS.
-- Стало: пробег дня = одометр вечером − одометр утром. Пока день не закончен, его пробег не считается:
-- вечернего числа ещё нет. День без одного из двух чисел не считается (как и раньше).
-- Единственное место, где участвует GPS, — день самой выдачи, с которой начат счёт (staff.fuel_from в середине дня):
-- километры берутся с одометра, а GPS только показывает, какая их часть пришлась на время после выдачи (нет GPS — по времени).
-- Записи смен и денег не меняются. Можно запускать повторно.
create or replace function public._fuel_bal(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.staff; cj jsonb; z record; f timestamptz; rm numeric; r numeric; k numeric; g numeric;
        kms numeric := 0; due numeric := 0; got numeric := 0; v public.vehicles;
begin
  select * into s from public.staff where id = p_staff;
  if s.id is null then return null; end if;
  f := s.fuel_from;
  if f is null then return jsonb_build_object('from', null); end if;
  select to_jsonb(c) into cj from public.config c where c.id = 1;
  rm := coalesce(nullif(s.fuel_rate, 0), round(coalesce(s.norm_approved, 0) * coalesce((cj->>('price_' || coalesce(s.fuel_type, 'petrol')))::numeric, 0)), 0);
  for z in select * from public.shifts where staff_id = p_staff and end_at > f order by start_at loop
    if z.ride_with is not null or coalesce(z.no_car, false) then continue; end if;
    if z.start_odo is null or z.end_odo is null or z.end_odo < z.start_odo then continue; end if;
    k := z.end_odo - z.start_odo;
    if z.start_at < f then                                      -- день самой выдачи: только часть после неё
      g := coalesce(public._gps_km(p_staff, z.start_at, z.end_at), 0);
      if g >= 1 then k := k * least(1, coalesce(public._gps_km(p_staff, f, z.end_at), 0) / g);
      else k := k * extract(epoch from (z.end_at - f)) / nullif(extract(epoch from (z.end_at - z.start_at)), 0); end if;
    end if;
    r := rm;
    if z.vehicle_id is not null then
      select * into v from public.vehicles where id = z.vehicle_id;
      if v.id is not null then
        r := coalesce(nullif(v.fuel_rate, 0), nullif(round(coalesce(v.norm, 0) * coalesce((cj->>('price_' || coalesce(v.fuel_type, 'petrol')))::numeric, 0)), 0), rm);
      end if;
    end if;
    kms := kms + k; due := due + k * r / 100.0;
  end loop;
  select coalesce(sum(l.amount), 0) into got from public.cash_ledger l
   where l.kind = 'issue' and l.staff_id = p_staff and l.voided_at is null and l.at >= f and public._is_fuel(l.purpose);
  return jsonb_build_object('from', f, 'got', got, 'km', round(kms), 'due', round(due), 'left', got - round(due), 'rate', rm);
end $$;
revoke all on function public._fuel_bal(uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';
