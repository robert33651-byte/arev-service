-- migration_31e: топливный запас «на сейчас».
-- Счёт у каждого работника начинается с его последней выдачи на топливо (staff.fuel_from) и дальше идёт без обнулений:
-- запас = выдано на топливо с этой даты − пробег с этой даты × ставка машины. Сегодняшний незакрытый день считается по GPS.
-- Считает сервер — одно и то же число видят работник в приложении и директор в админке. Только добавления.
alter table public.staff add column if not exists fuel_from timestamptz;

create or replace function public._is_fuel(p text) returns boolean language sql immutable as $$
  select coalesce(p, '') ~* 'топлив|бензин|заправ|газ|дизел|пропан|метан|վառել|բենզ|լիցք|գազ|դիզել|պրոպան|մեթան|benzin|gaz|fuel' $$;

-- начальная точка: последняя выдача на топливо (один раз, для тех, у кого точка ещё не задана)
update public.staff s set fuel_from = q.at
  from (select l.staff_id, max(l.at) at from public.cash_ledger l where l.kind = 'issue' and l.voided_at is null and public._is_fuel(l.purpose) group by l.staff_id) q
 where q.staff_id = s.id and s.fuel_from is null;

create or replace function public._fuel_bal(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.staff; cj jsonb; z record; f timestamptz; rm numeric; r numeric; k numeric; o numeric; g numeric;
        kms numeric := 0; due numeric := 0; got numeric := 0; v public.vehicles;
begin
  select * into s from public.staff where id = p_staff;
  if s.id is null then return null; end if;
  f := s.fuel_from;
  if f is null then return jsonb_build_object('from', null); end if;
  select to_jsonb(c) into cj from public.config c where c.id = 1;
  rm := coalesce(nullif(s.fuel_rate, 0), round(coalesce(s.norm_approved, 0) * coalesce((cj->>('price_' || coalesce(s.fuel_type, 'petrol')))::numeric, 0)), 0);
  for z in select * from public.shifts where staff_id = p_staff and coalesce(end_at, now()) > f order by start_at loop
    if z.ride_with is not null or coalesce(z.no_car, false) then continue; end if;
    o := case when z.end_at is not null and z.end_odo is not null and z.start_odo is not null and z.end_odo >= z.start_odo then z.end_odo - z.start_odo end;
    if z.end_at is not null and z.start_at >= f then
      if o is null then continue; end if;                       -- закрытый день без одометра не считается
      g := z.gps_km;
      k := case when g is not null and g >= 1 then g else coalesce(z.route_km, 0) end;
      if o < k or k = 0 then k := o; end if;                    -- меньшее из GPS и одометра; без GPS — одометр
    else
      k := coalesce(public._gps_km(p_staff, greatest(z.start_at, f), coalesce(z.end_at, now())), 0);   -- незакрытый день или день самой выдачи: по GPS с этой минуты
      if o is not null and o < k then k := o; end if;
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

-- работник: свой запас
create or replace function public.fuel_bal_my() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.staff;
begin
  s := public._staff();
  return public._fuel_bal(s.id);
end $$;
revoke all on function public.fuel_bal_my() from public, anon;
grant execute on function public.fuel_bal_my() to authenticated;

-- директор и кассир: запас по всем выездным работникам
create or replace function public.fuel_bal_all() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier() then
    coalesce((select jsonb_agg(public._fuel_bal(s.id) || jsonb_build_object('staff_id', s.id)) from public.staff s where s.status = 'approved' and s.kind <> 'office'), '[]'::jsonb)
  else '[]'::jsonb end $$;
revoke all on function public.fuel_bal_all() from public, anon;
grant execute on function public.fuel_bal_all() to authenticated;

-- директор: начать счёт заново с указанного момента (например, после сверки на руках)
create or replace function public.fuel_from_set(p_staff uuid, p_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  update public.staff set fuel_from = p_at where id = p_staff;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.fuel_from_set(uuid, timestamptz) from public, anon;
grant execute on function public.fuel_from_set(uuid, timestamptz) to authenticated;
notify pgrst, 'reload schema';
