-- Дополнительные машины сотрудника. Основная машина — как раньше, в карточке сотрудника (staff.car_model);
-- здесь — остальные. Добавляет сам работник (в приложении) или директор (в админке).
-- В начале рабочего дня работник выбирает, на какой машине едет; одометр сверяется по этой машине.
-- Заодно: отпроситься на несколько часов могут и выездные. Можно запускать повторно.
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  name text not null,                 -- марка / модель
  plate text,
  fuel_type text not null default 'petrol' check (fuel_type in ('petrol','gas','lpg','diesel')),
  norm numeric,                       -- расход на 100 км
  fuel_rate int,                      -- ставка за 100 км, ֏ (если задана вручную директором)
  active boolean not null default true,
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists vehicles_staff on public.vehicles(staff_id);
alter table public.vehicles enable row level security;
do $$ begin
  drop policy if exists vehicles_read on public.vehicles;
  create policy vehicles_read on public.vehicles for select to authenticated using (public.is_admin() or staff_id = auth.uid());
end $$;
alter table public.shifts add column if not exists vehicle_id uuid references public.vehicles(id) on delete set null;

-- работник добавляет себе машину
create or replace function public.my_vehicle_add(p_name text, p_plate text default null, p_fuel text default 'petrol', p_norm numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; n text; r public.vehicles;
begin
  s := public._staff();
  n := nullif(left(trim(coalesce(p_name, '')), 80), '');
  if n is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if coalesce(p_fuel, 'petrol') not in ('petrol','gas','lpg','diesel') then return jsonb_build_object('error', 'BAD_FUEL'); end if;
  if (select count(*) from public.vehicles where staff_id = s.id and active) >= 10 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  insert into public.vehicles(staff_id, name, plate, fuel_type, norm, created_by_name)
  values (s.id, n, nullif(left(trim(coalesce(p_plate, '')), 20), ''), coalesce(p_fuel, 'petrol'),
          case when p_norm > 0 and p_norm < 100 then p_norm end, s.name) returning * into r;
  perform public._notify(null, true, 'Նոր մեքենա՝ ' || s.name, n || coalesce(' · ' || r.plate, ''), null);
  return to_jsonb(r);
end $$;

-- машины работника для выбора в начале дня: основная (id = null) + дополнительные, с последним одометром
create or replace function public.my_vehicles() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; res jsonb;
begin
  s := public._staff();
  select coalesce(jsonb_agg(x order by ord), '[]'::jsonb) into res from (
    select 0 ord, jsonb_build_object('id', null, 'name', coalesce(nullif(s.car_model, ''), '—'), 'plate', s.car_plate, 'main', true,
      'last_odo', (select end_odo from public.shifts where staff_id = s.id and vehicle_id is null and end_odo is not null order by end_at desc limit 1)) x
    union all
    select row_number() over (order by v.created_at) ord, jsonb_build_object('id', v.id, 'name', v.name, 'plate', v.plate, 'main', false,
      'last_odo', (select end_odo from public.shifts where vehicle_id = v.id and end_odo is not null order by end_at desc limit 1)) x
      from public.vehicles v where v.staff_id = s.id and v.active
  ) q;
  return res;
end $$;

-- директор: добавить / изменить / убрать машину сотрудника
create or replace function public.vehicle_save(p_id uuid, p_staff uuid, p_name text, p_plate text default null, p_fuel text default 'petrol',
  p_norm numeric default null, p_rate int default null, p_active boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n text; r public.vehicles;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'NOT_ADMIN'); end if;
  n := nullif(left(trim(coalesce(p_name, '')), 80), '');
  if n is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if coalesce(p_fuel, 'petrol') not in ('petrol','gas','lpg','diesel') then return jsonb_build_object('error', 'BAD_FUEL'); end if;
  if p_id is null then
    insert into public.vehicles(staff_id, name, plate, fuel_type, norm, fuel_rate, active, created_by_name)
    values (p_staff, n, nullif(left(trim(coalesce(p_plate, '')), 20), ''), coalesce(p_fuel, 'petrol'), nullif(p_norm, 0), nullif(p_rate, 0),
            coalesce(p_active, true), public._actor_name(auth.uid())) returning * into r;
  else
    update public.vehicles set name = n, plate = nullif(left(trim(coalesce(p_plate, '')), 20), ''), fuel_type = coalesce(p_fuel, 'petrol'),
           norm = nullif(p_norm, 0), fuel_rate = nullif(p_rate, 0), active = coalesce(p_active, true) where id = p_id returning * into r;
  end if;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return to_jsonb(r);
end $$;
revoke all on function public.my_vehicle_add(text, text, text, numeric), public.my_vehicles(),
  public.vehicle_save(uuid, uuid, text, text, text, numeric, int, boolean) from public, anon;
grant execute on function public.my_vehicle_add(text, text, text, numeric), public.my_vehicles(),
  public.vehicle_save(uuid, uuid, text, text, text, numeric, int, boolean) to authenticated;

-- начало рабочего дня: + на какой машине (null = основная). Старое приложение (без машины) работает как раньше.
drop function if exists public.start_shift(int, text, double precision, double precision, real, boolean, boolean, text);
drop function if exists public.start_shift(int, text, double precision, double precision, real, boolean, boolean, text, uuid);
create function public.start_shift(p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text, p_vehicle uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; prev int; r public.shifts; e text; off boolean;
begin
  s := public._staff();
  off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  if not off then
    e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(p_odo,0) <= 0 then return jsonb_build_object('error','NEED_ODO'); end if;
    if p_vehicle is not null and not exists(select 1 from public.vehicles where id = p_vehicle and staff_id = s.id and active) then
      return jsonb_build_object('error','BAD_VEHICLE'); end if;
  end if;
  if exists(select 1 from public.shifts where staff_id = s.id and end_at is null) then return jsonb_build_object('error','SHIFT_ALREADY_OPEN'); end if;
  select * into c from public.config where id = 1;
  if not off then
    select end_odo into prev from public.shifts where staff_id = s.id and end_at is not null and end_odo is not null
       and vehicle_id is not distinct from p_vehicle order by end_at desc limit 1;
    if prev is not null and p_odo < prev then
      insert into public.alerts(staff_id, kind, message) values (s.id, 'odo', 'Утром одометр ' || p_odo || ' км, а прошлым вечером был ' || prev || ' км');
    end if;
  end if;
  insert into public.shifts(staff_id, start_odo, start_photo, start_lat, start_lng, start_acc, start_dist, start_wifi_ok, start_device, vehicle_id)
  values (s.id, case when off then null else p_odo end, case when off then null else p_photo end, p_lat, p_lng, p_acc,
          public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), p_wifi_ok, p_device, case when off then null else p_vehicle end)
  returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.start_shift(int, text, double precision, double precision, real, boolean, boolean, text, uuid) from public, anon;
grant execute on function public.start_shift(int, text, double precision, double precision, real, boolean, boolean, text, uuid) to authenticated;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'vehicles') then
    alter publication supabase_realtime add table public.vehicles;
  end if;
exception when others then null; end $$;
notify pgrst, 'reload schema';
