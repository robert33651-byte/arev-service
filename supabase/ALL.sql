-- Arev Service — ВСЯ база одним файлом. Собран автоматически из schema.sql и миграций (2026-12-09).
-- Supabase → SQL Editor → New query → вставить целиком → Run. Можно запускать повторно, данные не удаляются.
-- Порядок внутри: schema → tasks v2 → tasks geo → tasks v3 → admin name → talks → registry → cash → task files → requests → simplify → recurring.

-- ===================================================================
-- >>> schema.sql
-- ===================================================================
-- =====================================================================
-- Arev Service — схема базы данных для Supabase
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Файл можно запускать повторно: он ничего не удаляет из ваших данных.
--
-- Принципы защиты:
--  * Сотрудник не может напрямую писать в таблицы. Все действия идут через
--    серверные функции (RPC), которые сами ставят время now() сервера,
--    сами считают расстояния и отказывают при подмене GPS.
--  * Записанное нельзя изменить или удалить со стороны сотрудника.
--  * Сотрудник видит только свои данные. Админ видит всё.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- служебное ----------
create or replace function public.dist_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns integer language sql immutable as $$
  select case when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null
  else round(2*6371000*asin(sqrt(power(sin(radians(lat2-lat1)/2),2)
       + cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2))))::int end
$$;

-- ---------- админы ----------
create table if not exists public.admins(
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.admins where user_id = auth.uid())
$$;

-- ---------- настройки (одна строка) ----------
create table if not exists public.config(
  id int primary key default 1 check (id = 1),
  company text not null default 'Arev Service',
  office_lat double precision,
  office_lng double precision,
  office_wifi text,                       -- имя или BSSID офисной сети, по желанию
  office_radius int not null default 150,
  client_radius int not null default 200,
  work_start time not null default '09:30',
  work_end time not null default '18:30',
  grace_min int not null default 10,
  photo_max_age_min int not null default 10,
  max_idle_min int not null default 120,
  route_k numeric not null default 1.3,
  default_norm numeric not null default 9,
  updated_at timestamptz not null default now()
);
insert into public.config(id) values (1) on conflict (id) do nothing;
-- график: будни work_start–work_end, суббота sat_start–sat_end, воскресенье выходной.
-- При первом запуске ставим график компании (будни 9:30–18:30, суббота 10:00–17:00); дальше меняется в «Настройках».
do $$ begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='config' and column_name='sat_start') then
    alter table public.config add column sat_start time not null default '10:00';
    alter table public.config add column sat_end time not null default '17:00';
    update public.config set work_start = '09:30', work_end = '18:30', sat_start = '10:00', sat_end = '17:00' where id = 1;
  end if;
end $$;
alter table public.config enable row level security;

-- ---------- сотрудники ----------
create table if not exists public.staff(
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  phone text not null,
  car_model text,
  car_plate text,
  fuel_type text not null default 'petrol' check (fuel_type in ('petrol','gas','lpg','diesel')),
  norm_claimed numeric,                    -- расход, который указал сотрудник
  norm_approved numeric,                   -- расход, который утвердил админ
  tank numeric,
  card_last4 text,                         -- последние цифры топливной карты
  device_id text,                          -- телефон, к которому привязан сотрудник
  status text not null default 'pending' check (status in ('pending','approved','rejected','blocked')),
  note text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
-- тип работы: field — выездной (одометр, трекинг), office — офисный (только отметка прихода и ухода)
alter table public.staff add column if not exists kind text not null default 'field';
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'staff_kind_chk') then
    alter table public.staff add constraint staff_kind_chk check (kind in ('field','office'));
  end if;
end $$;
alter table public.staff enable row level security;

-- ---------- смены ----------
create table if not exists public.shifts(
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  start_at timestamptz not null default now(),
  start_odo int not null,
  start_photo text not null,
  start_lat double precision, start_lng double precision, start_acc real,
  start_dist int, start_wifi_ok boolean, start_device text,
  end_at timestamptz,
  end_odo int,
  end_photo text,
  end_lat double precision, end_lng double precision, end_acc real,
  end_dist int, end_wifi_ok boolean, end_device text,
  route_km numeric
);
create unique index if not exists shifts_one_open on public.shifts(staff_id) where end_at is null;
create index if not exists shifts_staff_time on public.shifts(staff_id, start_at desc);
-- у офисных сотрудников одометра и фото нет
alter table public.shifts alter column start_odo drop not null;
alter table public.shifts alter column start_photo drop not null;
alter table public.shifts enable row level security;

-- ---------- заправки ----------
create table if not exists public.fuel(
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  at timestamptz not null default now(),
  liters numeric not null check (liters > 0 and liters < 500),
  amount int not null check (amount >= 0),
  photo text not null,
  lat double precision, lng double precision, acc real,
  device text,
  shift_id uuid references public.shifts(id)
);
create index if not exists fuel_staff_time on public.fuel(staff_id, at desc);
alter table public.fuel enable row level security;

-- ---------- заказы ----------
create table if not exists public.tickets(
  id uuid primary key default gen_random_uuid(),
  num text not null default ('AS-' || to_char(now(),'DDMM') || '-' || lpad((floor(random()*900)+100)::text,3,'0')),
  created_at timestamptz not null default now(),
  client_name text not null,
  client_phone text not null,
  address text not null,
  lat double precision, lng double precision,
  category text not null default 'other',
  descr text,
  err_code text,
  urgent boolean not null default false,
  est_min int, est_max int,
  status text not null default 'new' check (status in ('new','assigned','enroute','onsite','done','closed','cancelled')),
  staff_id uuid references public.staff(id),
  assigned_at timestamptz,
  enroute_at timestamptz, enroute_lat double precision, enroute_lng double precision,
  onsite_at timestamptz,  onsite_lat double precision,  onsite_lng double precision,  onsite_dist int,
  done_at timestamptz,    done_lat double precision,    done_lng double precision,    done_dist int,
  price int,
  work text,
  closed_at timestamptz,
  confirmed_by text,                       -- 'client' или 'admin'
  rating int check (rating between 1 and 5),
  review text,
  refusals jsonb not null default '[]'::jsonb
);
create index if not exists tickets_status on public.tickets(status, created_at desc);
create index if not exists tickets_staff on public.tickets(staff_id, created_at desc);
alter table public.tickets enable row level security;

create table if not exists public.ticket_photos(
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  staff_id uuid references public.staff(id),
  kind text not null check (kind in ('client','before','after')),
  path text not null,
  lat double precision, lng double precision,
  at timestamptz not null default now()
);
alter table public.ticket_photos enable row level security;

-- ---------- трек смены (точки из фона) ----------
create table if not exists public.track_points(
  id bigserial primary key,
  staff_id uuid not null references public.staff(id) on delete cascade,
  at timestamptz not null default now(),        -- время сервера
  device_at timestamptz,                        -- время телефона
  lat double precision not null, lng double precision not null,
  acc real, speed real, mocked boolean not null default false
);
create index if not exists track_staff_time on public.track_points(staff_id, at desc);
create index if not exists track_time on public.track_points(at);
alter table public.track_points enable row level security;

-- ---------- подозрительные события (подмена GPS, чужой телефон) ----------
create table if not exists public.alerts(
  id bigserial primary key,
  staff_id uuid references public.staff(id) on delete cascade,
  at timestamptz not null default now(),
  level text not null default 'bad' check (level in ('bad','warn')),
  kind text not null,
  message text not null
);
alter table public.alerts enable row level security;

-- ---------- проверки ИИ и выписка ----------
create table if not exists public.ai_checks(
  photo text primary key,
  kind text not null check (kind in ('odo','receipt','purchase')),
  result jsonb not null,
  at timestamptz not null default now()
);
alter table public.ai_checks enable row level security;

create table if not exists public.card_tx(
  id text primary key,
  at timestamptz not null,
  card text,
  liters numeric not null,
  amount int,
  station text,
  product text,
  imported_at timestamptz not null default now(),
  file text
);
create index if not exists card_tx_at on public.card_tx(at desc);
alter table public.card_tx enable row level security;

-- ---------- закупки товара ----------
create table if not exists public.purchases(
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  created_at timestamptz not null default now(),
  supplier text not null,
  lines jsonb not null default '[]'::jsonb,          -- [{name, qty, unit}]
  amount int not null default 0,
  photo text not null,                                -- накладная или чек
  lat double precision, lng double precision, acc real, device text,
  shift_id uuid references public.shifts(id),
  dest text not null default 'warehouse',            -- куда везёт: warehouse склад, site объект, ticket объект по заказу
  site text,                                          -- объект: клиент или адрес (если без заказа)
  ticket_id uuid references public.tickets(id),                                   -- для какого заказа (если на объект)
  status text not null default 'bought' check (status in ('bought','partial','delivered','accepted','cancelled')),
  delivered_at timestamptz, delivered_photo text,
  delivered_lat double precision, delivered_lng double precision, delivered_dist int,
  used_lines jsonb,                                   -- сколько использовано на объекте (по строкам)
  left_lines jsonb,                                   -- остаток, который надо сдать на склад
  left_at timestamptz, left_photo text, left_lat double precision, left_lng double precision, left_dist int,
  accepted_at timestamptz, accepted_lines jsonb, shortage boolean, accept_note text
);
create index if not exists purchases_staff_time on public.purchases(staff_id, created_at desc);
create index if not exists purchases_status on public.purchases(status, created_at desc);
create index if not exists purchases_ticket on public.purchases(ticket_id);

-- ---------- места: объекты клиентов, поставщики, склад. Стоянки здесь не считаются подозрительными ----------
create table if not exists public.places(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'client' check (kind in ('client','supplier','warehouse','other')),
  lat double precision not null,
  lng double precision not null,
  radius int not null default 200,
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.places enable row level security;

-- ---------- задачи на день от руководителя ----------
create table if not exists public.tasks(
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  day date not null default current_date,
  place_id uuid references public.places(id) on delete set null,
  title text not null,
  note text,
  lat double precision, lng double precision,
  ord int not null default 0,
  status text not null default 'new' check (status in ('new','done','cancelled')),
  created_at timestamptz not null default now(),
  done_at timestamptz, done_photo text, done_lat double precision, done_lng double precision, done_dist int, done_note text
);
create index if not exists tasks_staff_day on public.tasks(staff_id, day);
alter table public.tasks enable row level security;

-- ---------- фото проделанных работ (с заказом или без) ----------
create table if not exists public.work_photos(
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  at timestamptz not null default now(),
  path text not null,
  kind text not null default 'other' check (kind in ('before','after','other')),
  object text,                                        -- объект: клиент или адрес
  note text,
  ticket_id uuid references public.tickets(id),
  shift_id uuid references public.shifts(id),
  lat double precision, lng double precision, acc real, device text
);
create index if not exists work_photos_staff_time on public.work_photos(staff_id, at desc);
alter table public.work_photos enable row level security;
alter table public.purchases enable row level security;

-- новые настройки и поля (для баз, созданных прошлой версией схемы)
alter table public.config add column if not exists warehouse_lat double precision;
alter table public.config add column if not exists warehouse_lng double precision;
alter table public.config add column if not exists purchase_max_hours int not null default 24;
alter table public.config add column if not exists long_stop_min int not null default 30;
alter table public.config add column if not exists keep_track_days int not null default 180;   -- сколько дней хранить точки маршрута
alter table public.config add column if not exists cleaned_until timestamptz;                    -- до какой даты файлы уже очищены
alter table public.config add column if not exists keep_photo_months int not null default 0;   -- через сколько месяцев удалять файлы фото и записей (0 — не удалять)
alter table public.config add column if not exists stop_min int not null default 20;
alter table public.shifts add column if not exists gps_km numeric;
alter table public.purchases add column if not exists site text;
alter table public.purchases add column if not exists source text not null default 'shop';
alter table public.purchases drop constraint if exists purchases_source_check;
alter table public.purchases add constraint purchases_source_check check (source in ('shop','warehouse'));
alter table public.config add column if not exists office_phone text;
alter table public.work_photos add column if not exists taken_at timestamptz;
alter table public.purchases drop constraint if exists purchases_dest_check;
alter table public.purchases add constraint purchases_dest_check check (dest in ('warehouse','site','ticket'));
alter table public.ai_checks drop constraint if exists ai_checks_kind_check;
alter table public.ai_checks add constraint ai_checks_kind_check check (kind in ('odo','receipt','purchase'));

-- =====================================================================
-- Права чтения (RLS). Писать напрямую может только админ.
-- =====================================================================
do $$ begin
  -- config
  drop policy if exists config_read on public.config;
  create policy config_read on public.config for select to authenticated using (true);
  drop policy if exists config_admin on public.config;
  create policy config_admin on public.config for all to authenticated using (public.is_admin()) with check (public.is_admin());
  -- admins
  drop policy if exists admins_read on public.admins;
  create policy admins_read on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());
  -- staff
  drop policy if exists staff_read on public.staff;
  create policy staff_read on public.staff for select to authenticated using (id = auth.uid() or public.is_admin());
  drop policy if exists staff_admin on public.staff;
  create policy staff_admin on public.staff for update to authenticated using (public.is_admin()) with check (public.is_admin());
  -- shifts / fuel / track / photos: свои или админ, писать только через функции
  drop policy if exists shifts_read on public.shifts;
  create policy shifts_read on public.shifts for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists fuel_read on public.fuel;
  create policy fuel_read on public.fuel for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists track_read on public.track_points;
  -- (select ...) вместо прямого вызова: проверка прав выполняется один раз на запрос, а не на каждую точку (на 270 тыс. точек это 295 мс -> 6 мс на страницу)
  create policy track_read on public.track_points for select to authenticated using (staff_id in (select auth.uid()) or (select public.is_admin()));
  drop policy if exists tphotos_read on public.ticket_photos;
  create policy tphotos_read on public.ticket_photos for select to authenticated using (public.is_admin() or exists(select 1 from public.tickets t where t.id = ticket_id and t.staff_id = auth.uid()));
  -- tickets: свои заказы; новые заказы сотрудник получает через get_pool() без телефона клиента
  drop policy if exists tickets_read on public.tickets;
  create policy tickets_read on public.tickets for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists tickets_admin on public.tickets;
  create policy tickets_admin on public.tickets for all to authenticated using (public.is_admin()) with check (public.is_admin());
  -- только админ
  drop policy if exists tasks_read on public.tasks;
  create policy tasks_read on public.tasks for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists tasks_admin on public.tasks;
  create policy tasks_admin on public.tasks for all to authenticated using (public.is_admin()) with check (public.is_admin());
  drop policy if exists places_read on public.places;
  create policy places_read on public.places for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff st where st.id = auth.uid() and st.status = 'approved'));
  drop policy if exists places_admin on public.places;
  create policy places_admin on public.places for all to authenticated using (public.is_admin()) with check (public.is_admin());
  drop policy if exists work_photos_read on public.work_photos;
  create policy work_photos_read on public.work_photos for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists purchases_read on public.purchases;
  create policy purchases_read on public.purchases for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists purchases_admin on public.purchases;
  create policy purchases_admin on public.purchases for update to authenticated using (public.is_admin()) with check (public.is_admin());
  drop policy if exists alerts_admin on public.alerts;
  create policy alerts_admin on public.alerts for select to authenticated using (public.is_admin());
  drop policy if exists ai_admin on public.ai_checks;
  create policy ai_admin on public.ai_checks for select to authenticated using (public.is_admin());
  drop policy if exists tx_admin on public.card_tx;
  create policy tx_admin on public.card_tx for all to authenticated using (public.is_admin()) with check (public.is_admin());
end $$;

-- =====================================================================
-- Хранилище фото: сотрудник может только ЗАГРУЗИТЬ в свою папку.
-- Изменить или удалить фото нельзя. Время загрузки ставит сервер.
-- =====================================================================
insert into storage.buckets(id, name, public) values ('photos','photos', false) on conflict (id) do nothing;
do $$ begin  -- не больше 30 МБ на файл
  update storage.buckets set file_size_limit = 31457280 where id = 'photos' and file_size_limit is null;
exception when others then null; end $$;
do $$ begin
  drop policy if exists photos_insert on storage.objects;
  create policy photos_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
  drop policy if exists photos_read on storage.objects;
  create policy photos_read on storage.objects for select to authenticated
    using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
end $$;

-- =====================================================================
-- Серверные функции для приложения сотрудника
-- =====================================================================

-- пересоздаём функции (их типы могли поменяться между версиями)
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_me','_staff','_guard','_check_photo','_check_mock','register','update_car',
             'start_shift','end_shift','add_fuel','add_track','get_pool','take_ticket','refuse_ticket','ticket_step','add_ticket_photo','_route_km','_gps_km','add_purchase','deliver_purchase','add_work_photo','complete_task')
  loop execute 'drop function ' || f.sig; end loop;
end $$;

-- текущий сотрудник; ошибка, если не зарегистрирован или не одобрен
create function public._staff() returns public.staff
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  select * into s from public.staff where id = auth.uid();
  if s.id is null then raise exception 'NOT_REGISTERED'; end if;
  if s.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
  return s;
end $$;

-- проверка телефона и подмены GPS. Не бросает ошибку, а возвращает её код,
-- чтобы запись о тревоге сохранилась и админ её увидел.
create function public._guard(s public.staff, p_device text, p_mocked boolean) returns text
language plpgsql security definer set search_path = public as $$
begin
  -- после сброса привязки админом сотрудник привязывается к телефону при первом действии
  if s.device_id is null and p_device is not null then
    update public.staff set device_id = p_device where id = s.id;
  elsif s.device_id is not null and (p_device is null or s.device_id <> p_device) then
    -- пустой номер телефона тоже отказ: иначе привязку можно обойти, вызвав функцию напрямую
    insert into public.alerts(staff_id, kind, message) values (s.id, 'device', 'Попытка действия с другого телефона');
    return 'OTHER_DEVICE';
  end if;
  if coalesce(p_mocked, false) then
    insert into public.alerts(staff_id, kind, message) values (s.id, 'mock', 'Попытка отметки с подменой местоположения');
    return 'MOCK_LOCATION';
  end if;
  return null;
end $$;

-- проверка, что фото действительно только что загружено этим сотрудником
create function public._check_photo(p_path text) returns text
language plpgsql security definer set search_path = public, storage as $$
declare c timestamptz; lim int;
begin
  select photo_max_age_min into lim from public.config where id = 1;
  select created_at into c from storage.objects
   where bucket_id = 'photos' and name = p_path and owner_id = auth.uid()::text;
  if c is null then return 'PHOTO_NOT_FOUND'; end if;
  if c < now() - make_interval(mins => lim) then return 'PHOTO_TOO_OLD'; end if;
  -- одно фото — одна отметка: одометр, чек заправки и чек закупки нельзя использовать повторно
  if exists(select 1 from public.shifts where start_photo = p_path or end_photo = p_path)
     or exists(select 1 from public.fuel where photo = p_path)
     or exists(select 1 from public.purchases where photo = p_path or delivered_photo = p_path or left_photo = p_path) then
    return 'PHOTO_USED';
  end if;
  return null;
end $$;

-- регистрация (сотрудник сам). Телефон привязывается при первой регистрации.
create function public.register(p_name text, p_phone text, p_car_model text, p_car_plate text,
  p_fuel_type text, p_norm numeric, p_tank numeric, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  if auth.uid() is null then return jsonb_build_object('error','NOT_SIGNED_IN'); end if;
  if coalesce(trim(p_name),'') = '' or coalesce(trim(p_phone),'') = '' then return jsonb_build_object('error','NEED_NAME_PHONE'); end if;
  insert into public.staff(id, name, phone, car_model, car_plate, fuel_type, norm_claimed, tank, device_id)
  values (auth.uid(), trim(p_name), trim(p_phone), p_car_model, p_car_plate, coalesce(p_fuel_type,'petrol'), p_norm, p_tank, p_device)
  on conflict (id) do update set name = excluded.name, phone = excluded.phone
  returning * into s;
  return to_jsonb(s);
end $$;

-- изменение машины: новый расход ждёт утверждения админом
create function public.update_car(p_car_model text, p_car_plate text, p_fuel_type text, p_norm numeric, p_tank numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.staff set car_model = p_car_model, car_plate = p_car_plate, fuel_type = coalesce(p_fuel_type, fuel_type),
         norm_claimed = p_norm, tank = p_tank
   where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- км по заказам за смену: офис → клиенты → офис × коэффициент дорог
create function public._route_km(p_staff uuid, p_from timestamptz, p_to timestamptz)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare c public.config; m numeric := 0; plat double precision; plng double precision; t record;
begin
  select * into c from public.config where id = 1;
  plat := c.office_lat; plng := c.office_lng;
  for t in select coalesce(onsite_lat, lat) la, coalesce(onsite_lng, lng) lo from public.tickets
            where staff_id = p_staff and onsite_at between p_from and p_to order by onsite_at loop
    if plat is not null and t.la is not null then m := m + public.dist_m(plat, plng, t.la, t.lo); end if;
    plat := coalesce(t.la, plat); plng := coalesce(t.lo, plng);
  end loop;
  if m > 0 and c.office_lat is not null then m := m + public.dist_m(plat, plng, c.office_lat, c.office_lng); end if;
  return round(m * c.route_k / 1000.0, 1);
end $$;

-- начало смены
create function public.start_shift(p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; prev int; r public.shifts; e text; off boolean;
begin
  s := public._staff();
  off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  if not off then
    e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(p_odo,0) <= 0 then return jsonb_build_object('error','NEED_ODO'); end if;
  end if;
  if exists(select 1 from public.shifts where staff_id = s.id and end_at is null) then return jsonb_build_object('error','SHIFT_ALREADY_OPEN'); end if;
  select * into c from public.config where id = 1;
  if not off then
    select end_odo into prev from public.shifts where staff_id = s.id and end_at is not null and end_odo is not null order by end_at desc limit 1;
    if prev is not null and p_odo < prev then
      insert into public.alerts(staff_id, kind, message) values (s.id, 'odo', 'Утром одометр ' || p_odo || ' км, а прошлым вечером был ' || prev || ' км');
    end if;
  end if;
  insert into public.shifts(staff_id, start_odo, start_photo, start_lat, start_lng, start_acc, start_dist, start_wifi_ok, start_device)
  values (s.id, case when off then null else p_odo end, case when off then null else p_photo end, p_lat, p_lng, p_acc,
          public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), p_wifi_ok, p_device)
  returning * into r;
  return to_jsonb(r);
end $$;

-- км по GPS-треку: сумма расстояний между точками; без точек с подменой,
-- неточных (хуже 100 м) и невозможных скачков (быстрее 200 км/ч)
create function public._gps_km(p_staff uuid, p_from timestamptz, p_to timestamptz)
returns numeric language sql stable security definer set search_path = public as $$
  with p as (
    select lat, lng, coalesce(device_at, at) t,
           lag(lat) over w plat, lag(lng) over w plng, lag(coalesce(device_at, at)) over w pt
      from public.track_points
     where staff_id = p_staff and coalesce(device_at, at) between p_from and p_to
       and not mocked and coalesce(acc, 0) <= 100
    window w as (order by coalesce(device_at, at))
  )
  select round(coalesce(sum(d), 0) / 1000.0, 1) from (
    select public.dist_m(plat, plng, lat, lng) d, extract(epoch from t - pt) sec from p where plat is not null
  ) x where sec > 0 and d / sec < 55
$$;

-- конец смены
create function public.end_shift(p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; r public.shifts; e text; off boolean;
begin
  s := public._staff();
  off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.shifts where staff_id = s.id and end_at is null;
  if r.id is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  if not off then
    e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(p_odo,0) <= 0 or (r.start_odo is not null and p_odo < r.start_odo) then return jsonb_build_object('error','ODO_LESS_THAN_START'); end if;
  end if;
  if exists(select 1 from public.tickets where staff_id = s.id and status in ('enroute','onsite')) then return jsonb_build_object('error','ACTIVE_ORDER'); end if;
  select * into c from public.config where id = 1;
  update public.shifts set end_at = now(), end_odo = case when off then null else p_odo end, end_photo = case when off then null else p_photo end,
         end_lat = p_lat, end_lng = p_lng, end_acc = p_acc,
         end_dist = public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), end_wifi_ok = p_wifi_ok, end_device = p_device,
         route_km = case when off then null else public._route_km(s.id, r.start_at, now()) end,
         gps_km = case when off then null else public._gps_km(s.id, r.start_at, now()) end
   where id = r.id returning * into r;
  return to_jsonb(r);
end $$;

-- заправка
create function public.add_fuel(p_liters numeric, p_amount int, p_photo text, p_lat double precision,
  p_lng double precision, p_acc real, p_mocked boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.fuel; sh uuid; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
  if coalesce(p_liters,0) <= 0 or p_liters >= 500 then return jsonb_build_object('error','NEED_LITERS'); end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  insert into public.fuel(staff_id, liters, amount, photo, lat, lng, acc, device, shift_id)
  values (s.id, p_liters, coalesce(p_amount,0), p_photo, p_lat, p_lng, p_acc, p_device, sh) returning * into r;
  return to_jsonb(r);
end $$;

-- точки фонового трека (пачкой)
create function public.add_track(p_points jsonb, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; n int := 0; p jsonb; mocked int := 0; tp timestamptz; late int := 0;
begin
  s := public._staff();
  if s.device_id is not null and (p_device is null or s.device_id <> p_device) then return jsonb_build_object('error','OTHER_DEVICE'); end if;
  if jsonb_array_length(coalesce(p_points,'[]'::jsonb)) > 2000 then return jsonb_build_object('error','TOO_MANY_POINTS'); end if;
  for p in select * from jsonb_array_elements(coalesce(p_points,'[]'::jsonb)) loop
    -- время точки с телефона: не из будущего и не старше 3 суток (офлайн-очередь), иначе точка не принимается
    tp := to_timestamp((p->>'t')::double precision / 1000);
    if tp is null or tp > now() + interval '5 minutes' or tp < now() - interval '3 days' then continue; end if;
    if tp < now() - interval '6 hours' then late := late + 1; end if;
    insert into public.track_points(staff_id, device_at, lat, lng, acc, speed, mocked)
    values (s.id, tp, (p->>'lat')::double precision, (p->>'lng')::double precision,
            (p->>'acc')::real, (p->>'spd')::real, coalesce((p->>'mock')::boolean, false));
    if coalesce((p->>'mock')::boolean, false) then mocked := mocked + 1; end if;
    n := n + 1;
  end loop;
  if mocked > 0 then
    insert into public.alerts(staff_id, kind, message) values (s.id, 'mock', 'В треке рабочего дня ' || mocked || ' точек с подменой местоположения');
  end if;
  -- точки пришли с большим опозданием: телефон был без связи или маршрут дописан задним числом — руководитель должен видеть
  if late > 0 and not exists(select 1 from public.alerts where staff_id = s.id and kind = 'late_track' and at > now() - interval '6 hours') then
    insert into public.alerts(staff_id, kind, message) values (s.id, 'late_track', 'Точки маршрута пришли с опозданием больше 6 часов (' || late || ' шт.)');
  end if;
  -- точки могли дойти уже после конца смены (не было связи) — пересчитываем км по GPS у недавних закрытых смен
  if n > 0 then
    update public.shifts sh set gps_km = public._gps_km(s.id, sh.start_at, sh.end_at)
     where sh.staff_id = s.id and sh.end_at is not null and sh.end_at > now() - interval '3 days';
  end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- очистка старых данных (вызывает админка раз в день): точки маршрута и служебная очередь уведомлений
create or replace function public.purge_old() returns jsonb
language plpgsql security definer set search_path = public as $$
declare d int; n bigint := 0; m bigint := 0;
begin
  if not public.is_admin() then return jsonb_build_object('error','NOT_ADMIN'); end if;
  select greatest(coalesce(keep_track_days, 180), 30) into d from public.config where id = 1;
  delete from public.track_points where at < now() - make_interval(days => coalesce(d, 180));
  get diagnostics n = row_count;
  if to_regclass('public.notify_queue') is not null then
    execute 'delete from public.notify_queue where sent_at is not null and sent_at < now() - interval ''30 days''';
    get diagnostics m = row_count;
  end if;
  return jsonb_build_object('ok', true, 'track', n, 'notify', m);
end $$;
revoke all on function public.purge_old from public, anon;
grant execute on function public.purge_old to authenticated;

-- отключено: тревоги об экономии батареи убраны. Функция оставлена пустой, её ещё вызывают версии приложения 1.8.2–1.8.3
create or replace function public.report_power(p_opt boolean, p_saver boolean) returns jsonb
language sql security definer set search_path = public as $$ select jsonb_build_object('ok', true) $$;
revoke all on function public.report_power from public, anon;
grant execute on function public.report_power to authenticated;

-- приложение увидело подмену местоположения и не дало сделать отметку — руководитель должен об этом узнать
create or replace function public.report_mock() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  s := public._staff();
  if not exists(select 1 from public.alerts where staff_id = s.id and kind = 'mock' and at > now() - interval '10 minutes') then
    insert into public.alerts(staff_id, kind, message) values (s.id, 'mock', 'Попытка отметки с подменой местоположения');
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.report_mock from public, anon;
grant execute on function public.report_mock to authenticated;

-- новые заказы для сотрудника на смене (без имени и телефона клиента)
create function public.get_pool()
returns table(id uuid, num text, created_at timestamptz, address text, lat double precision, lng double precision,
              category text, descr text, err_code text, urgent boolean, est_min int, est_max int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists(select 1 from public.staff st where st.id = auth.uid() and st.status = 'approved') then return; end if;
  if not exists(select 1 from public.shifts sh where sh.staff_id = auth.uid() and sh.end_at is null) then return; end if;
  return query select t.id, t.num, t.created_at, t.address, t.lat, t.lng, t.category, t.descr, t.err_code, t.urgent, t.est_min, t.est_max
    from public.tickets t where t.status = 'new' and t.staff_id is null order by t.urgent desc, t.created_at;
end $$;

-- взять заказ (атомарно: двое не возьмут один)
create function public.take_ticket(p_id uuid, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tickets; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, false); if e is not null then return jsonb_build_object('error', e); end if;
  if not exists(select 1 from public.shifts where staff_id = s.id and end_at is null) then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  update public.tickets set staff_id = s.id, status = 'assigned', assigned_at = now()
   where id = p_id and status = 'new' and staff_id is null returning * into r;
  if r.id is null then return jsonb_build_object('error','ALREADY_TAKEN'); end if;
  return to_jsonb(r);
end $$;

create function public.refuse_ticket(p_id uuid, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  s := public._staff();
  update public.tickets set staff_id = null, status = 'new', assigned_at = null,
         refusals = refusals || jsonb_build_array(jsonb_build_object('by', s.id, 'at', now()))
   where id = p_id and staff_id = s.id and status = 'assigned';
  if not found then return jsonb_build_object('error','CANNOT_REFUSE'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- шаги заказа: выехал → на месте → завершил
create function public.ticket_step(p_id uuid, p_step text, p_lat double precision, p_lng double precision,
  p_mocked boolean, p_device text, p_price int default null, p_work text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tickets; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.tickets where id = p_id and staff_id = s.id;
  if r.id is null then return jsonb_build_object('error','NOT_YOUR_TICKET'); end if;
  if p_step = 'enroute' and r.status = 'assigned' then
    update public.tickets set status = 'enroute', enroute_at = now(), enroute_lat = p_lat, enroute_lng = p_lng where id = p_id returning * into r;
  elsif p_step = 'onsite' and r.status = 'enroute' then
    update public.tickets set status = 'onsite', onsite_at = now(), onsite_lat = p_lat, onsite_lng = p_lng,
           onsite_dist = public.dist_m(p_lat, p_lng, lat, lng) where id = p_id returning * into r;
  elsif p_step = 'done' and r.status = 'onsite' then
    if not exists(select 1 from public.ticket_photos where ticket_id = p_id and kind = 'before')
       or not exists(select 1 from public.ticket_photos where ticket_id = p_id and kind = 'after') then
      return jsonb_build_object('error','NEED_PHOTOS');
    end if;
    if coalesce(p_price,0) <= 0 then return jsonb_build_object('error','NEED_PRICE'); end if;
    if exists(select 1 from public.purchases where ticket_id = p_id and status = 'bought') then
      return jsonb_build_object('error','PURCHASE_NOT_DELIVERED');
    end if;
    update public.tickets set status = 'done', done_at = now(), done_lat = p_lat, done_lng = p_lng,
           done_dist = public.dist_m(p_lat, p_lng, lat, lng), price = p_price, work = p_work where id = p_id returning * into r;
  else
    return jsonb_build_object('error','WRONG_STEP');
  end if;
  return to_jsonb(r);
end $$;

-- фото работ до/после
create function public.add_ticket_photo(p_id uuid, p_kind text, p_path text, p_lat double precision,
  p_lng double precision, p_mocked boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_path);        if e is not null then return jsonb_build_object('error', e); end if;
  if p_kind not in ('before','after') then return jsonb_build_object('error','WRONG_KIND'); end if;
  if not exists(select 1 from public.tickets where id = p_id and staff_id = s.id and status = 'onsite') then return jsonb_build_object('error','NOT_ONSITE'); end if;
  insert into public.ticket_photos(ticket_id, staff_id, kind, path, lat, lng) values (p_id, s.id, p_kind, p_path, p_lat, p_lng);
  return jsonb_build_object('ok', true);
end $$;

-- закупка: что, где и за сколько купил (фото накладной или чека обязательно).
-- p_ticket: если товар везут сразу на объект, указывается заказ (свой и ещё не завершённый).
create function public.add_purchase(p_supplier text, p_lines jsonb, p_amount int, p_photo text, p_lat double precision,
  p_lng double precision, p_acc real, p_mocked boolean, p_device text, p_ticket uuid default null, p_site text default null,
  p_source text default 'shop')
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.purchases; e text; sh uuid; d text; src text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
  src := case when p_source = 'warehouse' then 'warehouse' else 'shop' end;
  if src = 'shop' and coalesce(trim(p_supplier),'') = '' then return jsonb_build_object('error','NEED_SUPPLIER'); end if;
  if src = 'warehouse' and p_ticket is null and coalesce(trim(p_site),'') = '' then return jsonb_build_object('error','NEED_OBJECT'); end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then return jsonb_build_object('error','NEED_LINES'); end if;
  if exists(select 1 from jsonb_array_elements(p_lines) x
             where coalesce(trim(x->>'name'),'') = '' or coalesce((x->>'qty')::numeric, 0) <= 0) then
    return jsonb_build_object('error','NEED_LINES');
  end if;
  if src = 'shop' and coalesce(p_amount,0) <= 0 then return jsonb_build_object('error','NEED_AMOUNT'); end if;
  if p_ticket is not null and not exists(select 1 from public.tickets where id = p_ticket and staff_id = s.id
                                          and status in ('assigned','enroute','onsite')) then
    return jsonb_build_object('error','BAD_TICKET');
  end if;
  d := case when p_ticket is not null then 'ticket' when coalesce(trim(p_site),'') <> '' then 'site' else 'warehouse' end;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  insert into public.purchases(staff_id, supplier, lines, amount, photo, lat, lng, acc, device, shift_id, dest, ticket_id, site, source)
  values (s.id, case when src = 'warehouse' then 'Склад' else trim(p_supplier) end, p_lines, coalesce(p_amount,0), p_photo,
          p_lat, p_lng, p_acc, p_device, sh, d, p_ticket, nullif(trim(p_site),''), src)
  returning * into r;
  return to_jsonb(r);
end $$;

-- сдать закупку: фото товара на месте, место проверяется сервером.
-- на склад: расстояние до склада (или офиса).
-- на объект: только когда мастер «на месте» по этому заказу; p_used — сколько использовано
--   по каждой строке; остаток становится обязательством «сдать на склад» (статус partial).
-- остаток (partial): сдаётся на склад тем же вызовом.
create function public.deliver_purchase(p_id uuid, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_device text, p_used jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; r public.purchases; t public.tickets; e text;
        used jsonb; lft jsonb; has_left boolean;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
  select * into c from public.config where id = 1;
  select * into r from public.purchases where id = p_id and staff_id = s.id for update;
  if r.id is null then return jsonb_build_object('error','CANNOT_DELIVER'); end if;

  if r.status = 'partial' then
    update public.purchases set status = 'delivered', left_at = now(), left_photo = p_photo, left_lat = p_lat, left_lng = p_lng,
           left_dist = public.dist_m(p_lat, p_lng, coalesce(c.warehouse_lat, c.office_lat), coalesce(c.warehouse_lng, c.office_lng))
     where id = r.id returning * into r;
    return to_jsonb(r);
  end if;
  if r.status <> 'bought' then return jsonb_build_object('error','CANNOT_DELIVER'); end if;

  if r.dest = 'warehouse' then
    update public.purchases set status = 'delivered', delivered_at = now(), delivered_photo = p_photo, delivered_lat = p_lat, delivered_lng = p_lng,
           delivered_dist = public.dist_m(p_lat, p_lng, coalesce(c.warehouse_lat, c.office_lat), coalesce(c.warehouse_lng, c.office_lng))
     where id = r.id returning * into r;
    return to_jsonb(r);
  end if;

  if r.dest = 'ticket' then
    select * into t from public.tickets where id = r.ticket_id;
    if t.id is null or t.staff_id is distinct from s.id or t.status <> 'onsite' then
      return jsonb_build_object('error','NOT_ONSITE');
    end if;
  end if;
  -- использовано по строкам; если не передано, считаем, что использовано всё
  if p_used is null then
    used := (select jsonb_agg((x->>'qty')::numeric order by n) from jsonb_array_elements(r.lines) with ordinality a(x, n));
  else
    if jsonb_typeof(p_used) <> 'array' or jsonb_array_length(p_used) <> jsonb_array_length(r.lines) then
      return jsonb_build_object('error','BAD_USED');
    end if;
    if exists(select 1 from jsonb_array_elements(r.lines) with ordinality a(x, n)
               join jsonb_array_elements(p_used) with ordinality b(u, m) on n = m
              where jsonb_typeof(u) <> 'number' or u::text::numeric < 0 or u::text::numeric > (x->>'qty')::numeric) then
      return jsonb_build_object('error','BAD_USED');
    end if;
    used := p_used;
  end if;
  select jsonb_agg(jsonb_build_object('name', x->>'name', 'unit', x->>'unit',
                   'qty', (x->>'qty')::numeric - u::text::numeric) order by n),
         bool_or((x->>'qty')::numeric - u::text::numeric > 0)
    into lft, has_left
    from jsonb_array_elements(r.lines) with ordinality a(x, n)
    join jsonb_array_elements(used) with ordinality b(u, m) on n = m;
  update public.purchases set status = case when has_left then 'partial' else 'delivered' end,
         delivered_at = now(), delivered_photo = p_photo, delivered_lat = p_lat, delivered_lng = p_lng,
         delivered_dist = case when r.dest = 'ticket' then public.dist_m(p_lat, p_lng, t.lat, t.lng) end,
         used_lines = used, left_lines = case when has_left then lft end
   where id = r.id returning * into r;
  return to_jsonb(r);
end $$;

-- фото проделанной работы: камера приложения, место и время пишет сервер
create function public.add_work_photo(p_path text, p_kind text, p_object text, p_note text, p_lat double precision,
  p_lng double precision, p_acc real, p_mocked boolean, p_device text, p_ticket uuid default null, p_taken_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.work_photos; e text; sh uuid; tk timestamptz;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_path);        if e is not null then return jsonb_build_object('error', e); end if;
  -- снято без интернета: время съёмки с телефона, не старше 48 часов и не из будущего
  tk := least(coalesce(p_taken_at, now()), now());
  if tk < now() - interval '48 hours' then return jsonb_build_object('error','PHOTO_TOO_OLD'); end if;
  select id into sh from public.shifts where staff_id = s.id and start_at <= tk + interval '5 minutes'
     and (end_at is null or end_at >= tk) order by start_at desc limit 1;
  if sh is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  if coalesce(trim(p_object),'') = '' and p_ticket is null then return jsonb_build_object('error','NEED_OBJECT'); end if;
  if p_ticket is not null and not exists(select 1 from public.tickets where id = p_ticket and staff_id = s.id) then
    return jsonb_build_object('error','BAD_TICKET');
  end if;
  insert into public.work_photos(staff_id, path, kind, object, note, ticket_id, shift_id, lat, lng, acc, device, taken_at)
  values (s.id, p_path, case when p_kind in ('before','after') then p_kind else 'other' end, nullif(trim(p_object),''),
          nullif(trim(p_note),''), p_ticket, sh, p_lat, p_lng, p_acc, p_device, case when p_taken_at is not null then tk end)
  returning * into r;
  return to_jsonb(r);
end $$;

-- задача выполнена: фото на месте, расстояние до точки задачи считает сервер; фото попадает и в «Фото работ»
create function public.complete_task(p_id uuid, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_device text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; t public.tasks; e text; sh uuid; pname text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  if sh is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  select * into t from public.tasks where id = p_id and staff_id = s.id for update;
  if t.id is null or t.status <> 'new' then return jsonb_build_object('error','CANNOT_COMPLETE'); end if;
  select name into pname from public.places where id = t.place_id;
  update public.tasks set status = 'done', done_at = now(), done_photo = p_photo, done_lat = p_lat, done_lng = p_lng,
         done_dist = public.dist_m(p_lat, p_lng, t.lat, t.lng), done_note = nullif(trim(p_note),'')
   where id = t.id returning * into t;
  insert into public.work_photos(staff_id, path, kind, object, note, shift_id, lat, lng, acc, device)
  values (s.id, p_photo, 'after', coalesce(pname, t.title), coalesce(nullif(trim(p_note),''), t.title), sh, p_lat, p_lng, p_acc, p_device);
  return to_jsonb(t);
end $$;

-- права на вызов функций
revoke all on function public.register, public.update_car, public.start_shift, public.end_shift, public.add_fuel,
  public.add_track, public.get_pool, public.take_ticket, public.refuse_ticket, public.ticket_step, public.add_ticket_photo,
  public.add_purchase, public.deliver_purchase, public.add_work_photo, public.complete_task from public, anon;
grant execute on function public.register, public.update_car, public.start_shift, public.end_shift, public.add_fuel,
  public.add_track, public.get_pool, public.take_ticket, public.refuse_ticket, public.ticket_step, public.add_ticket_photo,
  public.add_purchase, public.deliver_purchase, public.add_work_photo, public.complete_task, public.is_admin to authenticated;
revoke all on function public._staff, public._guard, public._check_photo, public._route_km, public._gps_km from public, anon, authenticated;

-- =====================================================================
-- Первый администратор: кнопка «Стать администратором» в админке.
-- Срабатывает только один раз, пока в системе нет ни одного админа,
-- и не срабатывает для аккаунтов сотрудников.
-- =====================================================================
create or replace function public.claim_first_admin() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare em text;
begin
  if auth.uid() is null then return jsonb_build_object('error','NOT_SIGNED_IN'); end if;
  if exists(select 1 from public.admins) then
    if exists(select 1 from public.admins where user_id = auth.uid()) then return jsonb_build_object('ok', true); end if;
    return jsonb_build_object('error','ADMIN_EXISTS');
  end if;
  select email into em from auth.users where id = auth.uid();
  if em is null or em like '%@staff.arevservice.app' then return jsonb_build_object('error','STAFF_ACCOUNT'); end if;
  -- в работающей системе (есть утверждённые сотрудники) первого админа назначают только через SQL Editor
  if exists(select 1 from public.staff where status = 'approved') then return jsonb_build_object('error','ADMIN_EXISTS'); end if;
  insert into public.admins(user_id) values (auth.uid());
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.claim_first_admin from public, anon;
grant execute on function public.claim_first_admin to authenticated;

-- тревоги об экономии батареи больше не используются
delete from public.alerts where kind = 'power';

-- ===================================================================
-- >>> migration_tasks_v2.sql
-- ===================================================================
-- =====================================================================
-- Arev Service — миграция «Задачи 2.0» (всё из Telegram-бота внутри приложения)
-- Запускать ПОСЛЕ schema.sql: Supabase → SQL Editor → New query → Run.
-- Файл можно запускать повторно. Данные не удаляются, приложение 1.4.0
-- продолжает работать (старые функции и поля не меняются).
--
-- Что добавляется:
--  * staff: push-токен, telegram_id (необязательный канал-дублёр)
--  * tasks: второй исполнитель, срок, приоритет, «прочитано» (👀), статус
--    «report» (Զեկուցվող), обсуждение, архив, напоминания
--  * task_log: единая хронология (события + текст + голос + фото)
--  * notify_queue: очередь уведомлений (push; Telegram — по желанию)
--  * функции: task_seen, task_report, task_post, task_self_add, save_push_token
--  * админ-функции: task_confirm, task_reopen, task_reply, task_close_discussion
--  * триггеры: журнал и уведомления пишутся сами, в том числе при правке из таблицы
--  * почасовое напоминание тем, кто не открыл задачу (pg_cron, если включён)
-- =====================================================================

-- ---------- сотрудники: каналы уведомлений ----------
alter table public.staff add column if not exists push_token text;
alter table public.staff add column if not exists telegram_id bigint;
-- у менеджера обычно нет приложения: уведомления ему идут в Telegram (по желанию) или push, если он вошёл в приложение
alter table public.admins add column if not exists push_token text;
alter table public.admins add column if not exists telegram_id bigint;
alter table public.admins add column if not exists name text;  -- имя менеджера в переписке по задачам

-- ---------- задачи ----------
alter table public.tasks add column if not exists staff2_id uuid references public.staff(id) on delete set null;
alter table public.tasks add column if not exists due date;
alter table public.tasks add column if not exists priority text not null default 'normal';
alter table public.tasks add column if not exists seen_at timestamptz;          -- 👀 исполнитель 1 открыл
alter table public.tasks add column if not exists seen2_at timestamptz;         -- 👀 исполнитель 2 открыл
alter table public.tasks add column if not exists last_remind_at timestamptz;
alter table public.tasks add column if not exists disc_status text not null default 'none';  -- none / open / closed
alter table public.tasks add column if not exists report_at timestamptz;        -- когда сообщили «готово»
alter table public.tasks add column if not exists archived_at timestamptz;
alter table public.tasks add column if not exists created_by uuid;              -- кто поставил (админ или сам сотрудник)
alter table public.tasks add column if not exists self_added boolean not null default false;

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check check (status in ('new','report','done','cancelled'));
alter table public.tasks drop constraint if exists tasks_priority_check;
alter table public.tasks add constraint tasks_priority_check check (priority in ('normal','important','urgent'));
alter table public.tasks drop constraint if exists tasks_disc_check;
alter table public.tasks add constraint tasks_disc_check check (disc_status in ('none','open','closed'));

create index if not exists tasks_staff2 on public.tasks(staff2_id) where staff2_id is not null;
create index if not exists tasks_open on public.tasks(status) where archived_at is null;

-- ---------- единая хронология задачи ----------
-- kind: event (системное событие), text, voice, photo
-- code (для event): created, assigned, seen, reported, confirmed, reopened, reminder,
--                   disc_open, disc_closed, status, due_changed, self_added
create table if not exists public.task_log(
  id bigserial primary key,
  task_id uuid not null references public.tasks(id) on delete cascade,
  at timestamptz not null default now(),
  actor_id uuid,                             -- auth.users id; null = система
  actor_name text not null default 'Система',
  actor_role text not null default 'system' check (actor_role in ('admin','staff','system')),
  kind text not null default 'event' check (kind in ('event','text','voice','photo')),
  code text,
  body text,
  path text                                  -- файл в бакете photos (голос или фото)
);
create index if not exists task_log_task on public.task_log(task_id, at);
alter table public.task_log enable row level security;

-- ---------- очередь уведомлений ----------
-- to_staff = null означает «всем администраторам»
create table if not exists public.notify_queue(
  id bigserial primary key,
  created_at timestamptz not null default now(),
  to_staff uuid references public.staff(id) on delete cascade,
  to_admins boolean not null default false,
  title text not null,
  body text,
  task_id uuid references public.tasks(id) on delete cascade,
  sent_at timestamptz,
  error text
);
create index if not exists notify_pending on public.notify_queue(created_at) where sent_at is null;
alter table public.notify_queue enable row level security;

-- ---------- права чтения (RLS) ----------
do $$ begin
  -- задачи видит основной исполнитель, второй исполнитель и админ
  drop policy if exists tasks_read on public.tasks;
  create policy tasks_read on public.tasks for select to authenticated
    using (staff_id = auth.uid() or staff2_id = auth.uid() or public.is_admin());
  -- хронология: участники задачи и админ; писать напрямую нельзя
  drop policy if exists task_log_read on public.task_log;
  create policy task_log_read on public.task_log for select to authenticated
    using (public.is_admin() or exists(select 1 from public.tasks t
            where t.id = task_id and (t.staff_id = auth.uid() or t.staff2_id = auth.uid())));
  -- очередь видит только админ (отправку делает серверная функция)
  drop policy if exists notify_admin on public.notify_queue;
  create policy notify_admin on public.notify_queue for select to authenticated using (public.is_admin());
end $$;

-- Файлы обсуждения (голос, фото) читают все участники задачи: оба исполнителя и менеджер.
-- Без этого сотрудник не смог бы открыть файл, загруженный менеджером или напарником.
do $$ begin
  drop policy if exists photos_read_tasklog on storage.objects;
  create policy photos_read_tasklog on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(
      select 1 from public.task_log l join public.tasks t on t.id = l.task_id
       where l.path = storage.objects.name and (t.staff_id = auth.uid() or t.staff2_id = auth.uid())));
end $$;

-- Админу, как и раньше, разрешены прямые правки tasks (политика tasks_admin).
-- Сотрудник напрямую писать не может: только через функции ниже.

-- =====================================================================
-- Внутренние помощники
-- =====================================================================
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_actor_name','_notify','_task_member','_log',
             'task_seen','task_report','task_post','task_self_add','save_push_token',
             'task_confirm','task_reopen','task_reply','task_close_discussion','queue_unseen_reminders','set_admin_telegram','my_tasks',
             '_tasks_audit')
  loop execute 'drop function ' || f.sig || ' cascade'; end loop;
end $$;

-- имя автора для журнала
create function public._actor_name(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select name from public.staff where id = p_uid),
                  (select nullif(trim(name), '') from public.admins where user_id = p_uid),
                  (select nullif(trim(raw_user_meta_data->>'name'), '') from auth.users where id = p_uid),
                  (select split_part(email, '@', 1) from auth.users where id = p_uid),
                  'Система')
$$;

-- запись в очередь уведомлений
create function public._notify(p_staff uuid, p_admins boolean, p_title text, p_body text, p_task uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.notify_queue(to_staff, to_admins, title, body, task_id)
  values (p_staff, p_admins, p_title, p_body, p_task)
$$;

-- запись в хронологию
create function public._log(p_task uuid, p_uid uuid, p_role text, p_kind text, p_code text, p_body text, p_path text)
returns void language sql security definer set search_path = public as $$
  insert into public.task_log(task_id, actor_id, actor_name, actor_role, kind, code, body, path)
  values (p_task, p_uid, case when p_uid is null then 'Система' else public._actor_name(p_uid) end,
          coalesce(p_role, 'system'), p_kind, p_code, p_body, p_path)
$$;

-- является ли текущий сотрудник исполнителем задачи
create function public._task_member(p_id uuid) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff;
begin
  s := public._staff();
  select * into t from public.tasks where id = p_id and (staff_id = s.id or staff2_id = s.id);
  if t.id is null then raise exception 'NOT_YOUR_TASK'; end if;
  return t;
end $$;

-- =====================================================================
-- Триггер: журнал и уведомления пишутся сами (приложение, админка, таблица)
-- =====================================================================
create function public._tasks_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); v_role text := case when public.is_admin() then 'admin' when auth.uid() is null then 'system' else 'staff' end;
        names text; sname text;
begin
  if tg_op = 'INSERT' then
    perform public._log(new.id, coalesce(new.created_by, who), v_role, 'event',
                        case when new.self_added then 'self_added' else 'created' end, new.title, null);
    if new.self_added then
      perform public._notify(null, true, 'Сотрудник добавил себе задачу',
                             public._actor_name(new.staff_id) || ': ' || new.title, new.id);
    else
      perform public._notify(new.staff_id, false, 'Новая задача', new.title, new.id);
      if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Новая задача', new.title, new.id); end if;
    end if;
    return new;
  end if;

  -- смена исполнителей
  if new.staff_id is distinct from old.staff_id or new.staff2_id is distinct from old.staff2_id then
    names := public._actor_name(new.staff_id) || case when new.staff2_id is not null then ' + ' || public._actor_name(new.staff2_id) else '' end;
    perform public._log(new.id, who, v_role, 'event', 'assigned', names, null);
    if new.staff_id is distinct from old.staff_id then perform public._notify(new.staff_id, false, 'Вам назначена задача', new.title, new.id); end if;
    if new.staff2_id is not null and new.staff2_id is distinct from old.staff2_id then
      perform public._notify(new.staff2_id, false, 'Вам назначена задача', new.title, new.id);
    end if;
  end if;

  -- смена статуса
  if new.status is distinct from old.status then
    if new.status = 'done' and v_role = 'staff' then
      -- выполнено самим сотрудником по GPS-задаче (старый поток complete_task)
      perform public._log(new.id, who, v_role, 'event', 'done_field', new.status, null);
      perform public._notify(null, true, 'Выполнено на месте ✅', public._actor_name(new.staff_id) || ': ' || new.title, new.id);
    else
      perform public._log(new.id, who, v_role, 'event',
        case new.status when 'report' then 'reported' when 'done' then 'confirmed'
                        when 'new' then 'reopened' else 'status' end, new.status, null);
      if new.status = 'done' then
        perform public._notify(new.staff_id, false, 'Задача принята ✅', new.title, new.id);
        if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Задача принята ✅', new.title, new.id); end if;
      elsif new.status = 'new' and old.status in ('report','done') then
        perform public._notify(new.staff_id, false, 'Задача возвращена в работу', new.title, new.id);
        if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Задача возвращена в работу', new.title, new.id); end if;
      elsif new.status = 'cancelled' then
        perform public._notify(new.staff_id, false, 'Задача отменена', new.title, new.id);
      end if;
    end if;
  end if;

  -- срок или приоритет
  if (new.due is distinct from old.due or new.priority is distinct from old.priority) and new.status = 'new' then
    perform public._log(new.id, who, v_role, 'event', 'due_changed',
                        coalesce(to_char(new.due, 'DD.MM.YYYY'), 'без срока') || ' · ' || new.priority, null);
    perform public._notify(new.staff_id, false, 'Изменён срок или приоритет', new.title, new.id);
    if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Изменён срок или приоритет', new.title, new.id); end if;
  end if;
  return new;
end $$;

drop trigger if exists tasks_audit_ins on public.tasks;
create trigger tasks_audit_ins after insert on public.tasks for each row execute function public._tasks_audit();
drop trigger if exists tasks_audit_upd on public.tasks;
create trigger tasks_audit_upd after update on public.tasks for each row execute function public._tasks_audit();

-- =====================================================================
-- Функции сотрудника
-- =====================================================================

-- 👀 открыл задачу: время фиксируется один раз на каждого исполнителя
create function public.task_seen(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if t.staff_id = s.id and t.seen_at is null then
    update public.tasks set seen_at = now() where id = t.id;
    perform public._log(t.id, s.id, 'staff', 'event', 'seen', null, null);
    -- по регулярным задачам директора не беспокоим: ему важны только «выполнено» и «срок сегодня, не сделано»
    if (to_jsonb(t) ->> 'tpl_id') is null then perform public._notify(null, true, 'Задачу открыли 👀', s.name || ': ' || t.title, t.id); end if;
  elsif t.staff2_id = s.id and t.seen2_at is null then
    update public.tasks set seen2_at = now() where id = t.id;
    perform public._log(t.id, s.id, 'staff', 'event', 'seen', null, null);
    -- по регулярным задачам директора не беспокоим: ему важны только «выполнено» и «срок сегодня, не сделано»
    if (to_jsonb(t) ->> 'tpl_id') is null then perform public._notify(null, true, 'Задачу открыли 👀', s.name || ': ' || t.title, t.id); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ✅ готово: одним нажатием, фото и заметка по желанию. Статус «report», ждёт подтверждения менеджера
create function public.task_report(p_id uuid, p_photo text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff; e text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if t.status <> 'new' then return jsonb_build_object('error','WRONG_STATUS'); end if;
  if p_photo is not null then
    e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
    perform public._log(t.id, s.id, 'staff', 'photo', null, nullif(trim(p_note),''), p_photo);
  elsif nullif(trim(p_note),'') is not null then
    perform public._log(t.id, s.id, 'staff', 'text', null, trim(p_note), null);
  end if;
  update public.tasks set status = 'report', report_at = now(),
         done_photo = coalesce(p_photo, done_photo), done_note = coalesce(nullif(trim(p_note),''), done_note)
   where id = t.id;
  perform public._notify(null, true, 'Сообщили о готовности', s.name || ': ' || t.title, t.id);
  return jsonb_build_object('ok', true);
end $$;

-- 💬 сообщение в обсуждении: текст, голос или фото; первое сообщение открывает обсуждение
create function public.task_post(p_id uuid, p_kind text, p_body text default null, p_path text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff; e text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if p_kind not in ('text','voice','photo') then return jsonb_build_object('error','WRONG_KIND'); end if;
  if t.status in ('done','cancelled') or t.archived_at is not null then return jsonb_build_object('error','TASK_CLOSED'); end if;
  if p_kind = 'text' and coalesce(trim(p_body),'') = '' then return jsonb_build_object('error','EMPTY'); end if;
  if p_kind <> 'text' then
    if p_path is null then return jsonb_build_object('error','NEED_FILE'); end if;
    e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  perform public._log(t.id, s.id, 'staff', p_kind, null, nullif(trim(p_body),''), p_path);
  if t.disc_status <> 'open' then
    update public.tasks set disc_status = 'open' where id = t.id;
    perform public._log(t.id, s.id, 'staff', 'event', 'disc_open', null, null);
  end if;
  perform public._notify(null, true, 'Вопрос по задаче 💬', s.name || ': ' || t.title, t.id);
  return jsonb_build_object('ok', true);
end $$;

-- ➕ сотрудник добавляет задачу себе; менеджер получает уведомление
create function public.task_self_add(p_title text, p_note text default null, p_due date default null, p_priority text default 'normal') returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks;
begin
  s := public._staff();
  if coalesce(trim(p_title),'') = '' then return jsonb_build_object('error','NEED_TITLE'); end if;
  insert into public.tasks(staff_id, title, note, due, priority, created_by, self_added)
  values (s.id, trim(p_title), nullif(trim(p_note),''), p_due,
          case when p_priority in ('important','urgent') then p_priority else 'normal' end, s.id, true)
  returning * into r;
  return to_jsonb(r);
end $$;

-- мои задачи с именами исполнителей (сотрудник не видит чужие строки staff, поэтому имена отдаёт функция)
create function public.my_tasks() returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists(select 1 from public.staff st where st.id = auth.uid() and st.status = 'approved') then return; end if;
  return query
    select to_jsonb(t) || jsonb_build_object('name1', s1.name, 'name2', s2.name)
      from public.tasks t
      join public.staff s1 on s1.id = t.staff_id
      left join public.staff s2 on s2.id = t.staff2_id
     where (t.staff_id = auth.uid() or t.staff2_id = auth.uid())
       and t.archived_at is null and t.status in ('new','report')
     order by case t.priority when 'urgent' then 0 when 'important' then 1 else 2 end, t.due nulls last, t.created_at;
end $$;

-- токен push-уведомлений (приложение вызывает при входе)
create function public.save_push_token(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update public.staff set push_token = p_token where id = auth.uid();
  update public.admins set push_token = p_token where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- админ привязывает свой Telegram (узнать id можно у любого бота-«id»); уведомления менеджеру идут туда
create function public.set_admin_telegram(p_telegram_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error','NOT_ADMIN'); end if;
  update public.admins set telegram_id = p_telegram_id where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- =====================================================================
-- Функции администратора (только is_admin)
-- =====================================================================

-- подтвердить выполнение: задача уходит в архив вместе с хронологией
create function public.task_confirm(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error','NOT_ADMIN'); end if;
  update public.tasks set status = 'done', done_at = coalesce(done_at, now()), archived_at = now(),
         disc_status = case when disc_status = 'open' then 'closed' else disc_status end
   where id = p_id and status in ('new','report') and archived_at is null;
  if not found then return jsonb_build_object('error','WRONG_STATUS'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- вернуть в работу (например, сделано не так)
create function public.task_reopen(p_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error','NOT_ADMIN'); end if;
  update public.tasks set status = 'new', report_at = null, done_at = null, archived_at = null where id = p_id;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  if nullif(trim(p_note),'') is not null then
    perform public._log(p_id, auth.uid(), 'admin', 'text', null, trim(p_note), null);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ответ менеджера в обсуждении (текст, голос или фото)
create function public.task_reply(p_id uuid, p_kind text, p_body text default null, p_path text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  if not public.is_admin() then return jsonb_build_object('error','NOT_ADMIN'); end if;
  if p_kind not in ('text','voice','photo') then return jsonb_build_object('error','WRONG_KIND'); end if;
  select * into t from public.tasks where id = p_id;
  if t.id is null then return jsonb_build_object('error','NOT_FOUND'); end if;
  if p_kind = 'text' and coalesce(trim(p_body),'') = '' then return jsonb_build_object('error','EMPTY'); end if;
  if p_kind <> 'text' and p_path is null then return jsonb_build_object('error','NEED_FILE'); end if;
  perform public._log(t.id, auth.uid(), 'admin', p_kind, null, nullif(trim(p_body),''), p_path);
  perform public._notify(t.staff_id, false, 'Ответ менеджера 💬', t.title, t.id);
  if t.staff2_id is not null then perform public._notify(t.staff2_id, false, 'Ответ менеджера 💬', t.title, t.id); end if;
  return jsonb_build_object('ok', true);
end $$;

-- закрыть обсуждение («вопрос решён»): только менеджер
create function public.task_close_discussion(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  if not public.is_admin() then return jsonb_build_object('error','NOT_ADMIN'); end if;
  update public.tasks set disc_status = 'closed' where id = p_id and disc_status = 'open' returning * into t;
  if t.id is null then return jsonb_build_object('error','NO_OPEN_DISCUSSION'); end if;
  perform public._log(t.id, auth.uid(), 'admin', 'event', 'disc_closed', null, null);
  perform public._notify(t.staff_id, false, 'Вопрос решён ✔', t.title, t.id);
  if t.staff2_id is not null then perform public._notify(t.staff2_id, false, 'Вопрос решён ✔', t.title, t.id); end if;
  return jsonb_build_object('ok', true);
end $$;

-- =====================================================================
-- Напоминания: через час после назначения и далее каждый час, пока не открыто
-- =====================================================================
create function public.queue_unseen_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0; need1 boolean; need2 boolean;
begin
  for t in select * from public.tasks
            where status = 'new' and archived_at is null
              and created_at < now() - interval '1 hour'
              and (last_remind_at is null or last_remind_at < now() - interval '1 hour')
              and (seen_at is null or (staff2_id is not null and seen2_at is null))
  loop
    need1 := t.seen_at is null;
    need2 := t.staff2_id is not null and t.seen2_at is null;
    if need1 then perform public._notify(t.staff_id, false, 'Напоминание: откройте задачу ⏰', t.title, t.id); n := n + 1; end if;
    if need2 then perform public._notify(t.staff2_id, false, 'Напоминание: откройте задачу ⏰', t.title, t.id); n := n + 1; end if;
    perform public._log(t.id, null, 'system', 'event', 'reminder', null, null);
    update public.tasks set last_remind_at = now() where id = t.id;
  end loop;
  return n;
end $$;

-- расписание: раз в час (если расширение pg_cron включено: Database → Extensions → pg_cron)
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'task-reminders';
    perform cron.schedule('task-reminders', '0 * * * *', 'select public.queue_unseen_reminders()');
  else
    raise notice 'pg_cron не включён: включите его в Database → Extensions и запустите файл ещё раз';
  end if;
end $$;

-- =====================================================================
-- Архив: завершённые задачи с хронологией (для листа «Արխիվ» и экрана приложения)
-- =====================================================================
create or replace view public.task_archive with (security_invoker = true) as
select t.id, t.title, t.note, t.priority, t.due, t.created_at, t.report_at, t.done_at, t.archived_at,
       public._actor_name(t.staff_id) as assignee, public._actor_name(t.staff2_id) as assignee2,
       (select count(*) from public.task_log l where l.task_id = t.id and l.kind in ('voice','photo')) as media_count,
       (select jsonb_agg(jsonb_build_object('at', l.at, 'who', l.actor_name, 'role', l.actor_role,
                'kind', l.kind, 'code', l.code, 'body', l.body, 'path', l.path) order by l.at)
          from public.task_log l where l.task_id = t.id) as chronology
  from public.tasks t
 where t.archived_at is not null;

-- права на вызов
revoke all on function public.task_seen, public.task_report, public.task_post, public.task_self_add,
  public.save_push_token, public.my_tasks, public.task_confirm, public.task_reopen, public.task_reply,
  public.task_close_discussion, public.set_admin_telegram from public, anon;
grant execute on function public.task_seen, public.task_report, public.task_post, public.task_self_add,
  public.save_push_token, public.my_tasks, public.task_confirm, public.task_reopen, public.task_reply,
  public.task_close_discussion, public.set_admin_telegram to authenticated;
revoke all on function public._actor_name, public._notify, public._log, public._task_member,
  public.queue_unseen_reminders, public._tasks_audit from public, anon, authenticated;

-- ===================================================================
-- >>> migration_tasks_v2_geo.sql
-- ===================================================================
-- «Готово с фото на месте»: фото и геолокация сохраняются для менеджера, задача идёт на проверку (статус report).
-- Запускать после migration_tasks_v2.sql. Можно запускать повторно.
create or replace function public.task_report_geo(p_id uuid, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_device text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; t public.tasks; e text; sh uuid; pname text; d int; tx text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
  if t.status <> 'new' then return jsonb_build_object('error','WRONG_STATUS'); end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  select name into pname from public.places where id = t.place_id;
  d := public.dist_m(p_lat, p_lng, t.lat, t.lng);
  tx := concat_ws(' · ', nullif(trim(p_note),''), case when d is null then '📍 координаты сохранены' else '📍 ' || d || ' м от места' end);
  update public.tasks set status = 'report', report_at = now(), done_photo = p_photo, done_lat = p_lat, done_lng = p_lng,
         done_dist = d, done_note = nullif(trim(p_note),'') where id = t.id;
  perform public._log(t.id, s.id, 'staff', 'photo', null, tx, p_photo);
  insert into public.work_photos(staff_id, path, kind, object, note, shift_id, lat, lng, acc, device)
  values (s.id, p_photo, 'after', coalesce(pname, t.title), coalesce(nullif(trim(p_note),''), t.title), sh, p_lat, p_lng, p_acc, p_device);
  perform public._notify(null, true, 'Сообщили о готовности', s.name || ': ' || t.title || coalesce(' (' || d || ' м от места)', ''), t.id);
  return jsonb_build_object('ok', true, 'dist', d);
end $$;
revoke all on function public.task_report_geo from public, anon;
grant execute on function public.task_report_geo to authenticated;

-- ===================================================================
-- >>> migration_tasks_v3.sql
-- ===================================================================
-- Задачи v3: закупка и место прямо из задачи + новые напоминания.
-- Запускать после migration_tasks_v2.sql (можно повторно).

-- 1) закупка привязывается к задаче и попадает в обычную историю закупок
alter table public.purchases add column if not exists task_id uuid references public.tasks(id) on delete set null;
create index if not exists purchases_task on public.purchases(task_id);

drop function if exists public.add_purchase(text, jsonb, int, text, double precision, double precision, real, boolean, text, uuid, text, text);
drop function if exists public.add_purchase(text, jsonb, int, text, double precision, double precision, real, boolean, text, uuid, text, text, uuid);
create function public.add_purchase(p_supplier text, p_lines jsonb, p_amount int, p_photo text, p_lat double precision,
  p_lng double precision, p_acc real, p_mocked boolean, p_device text, p_ticket uuid default null, p_site text default null,
  p_source text default 'shop', p_task uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.purchases; e text; sh uuid; d text; src text; tk public.tasks; names text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
  src := case when p_source = 'warehouse' then 'warehouse' else 'shop' end;
  if src = 'shop' and coalesce(trim(p_supplier),'') = '' then return jsonb_build_object('error','NEED_SUPPLIER'); end if;
  if src = 'warehouse' and p_ticket is null and coalesce(trim(p_site),'') = '' then return jsonb_build_object('error','NEED_OBJECT'); end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then return jsonb_build_object('error','NEED_LINES'); end if;
  if exists(select 1 from jsonb_array_elements(p_lines) x
             where coalesce(trim(x->>'name'),'') = '' or coalesce((x->>'qty')::numeric, 0) <= 0) then
    return jsonb_build_object('error','NEED_LINES');
  end if;
  if src = 'shop' and coalesce(p_amount,0) <= 0 then return jsonb_build_object('error','NEED_AMOUNT'); end if;
  if p_ticket is not null and not exists(select 1 from public.tickets where id = p_ticket and staff_id = s.id
                                          and status in ('assigned','enroute','onsite')) then
    return jsonb_build_object('error','BAD_TICKET');
  end if;
  if p_task is not null then
    tk := public._task_member(p_task);
    if tk.archived_at is not null then return jsonb_build_object('error','TASK_CLOSED'); end if;
  end if;
  d := case when p_ticket is not null then 'ticket' when coalesce(trim(p_site),'') <> '' then 'site' else 'warehouse' end;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  insert into public.purchases(staff_id, supplier, lines, amount, photo, lat, lng, acc, device, shift_id, dest, ticket_id, site, source, task_id)
  values (s.id, case when src = 'warehouse' then 'Склад' else trim(p_supplier) end, p_lines, coalesce(p_amount,0), p_photo,
          p_lat, p_lng, p_acc, p_device, sh, d, p_ticket, nullif(trim(p_site),''), src, p_task)
  returning * into r;
  if p_task is not null then
    select string_agg(x->>'name', ', ') into names from jsonb_array_elements(p_lines) x;
    perform public._log(p_task, s.id, 'staff', 'event', 'purchase',
      case when src = 'warehouse' then 'Со склада: ' else trim(p_supplier) || ' · ' || r.amount || ' ֏ · ' end || left(coalesce(names,''), 120), p_photo);
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.add_purchase(text, jsonb, int, text, double precision, double precision, real, boolean, text, uuid, text, text, uuid) from public, anon;
grant execute on function public.add_purchase(text, jsonb, int, text, double precision, double precision, real, boolean, text, uuid, text, text, uuid) to authenticated;

-- 2) «Добавить место»: из списка мест или по текущему GPS
create or replace function public.task_set_place(p_id uuid, p_place uuid default null, p_lat double precision default null,
  p_lng double precision default null, p_mocked boolean default false, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; t public.tasks; pl public.places; e text; nm text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if t.archived_at is not null or t.status not in ('new','report') then return jsonb_build_object('error','TASK_CLOSED'); end if;
  -- место, которое поставил руководитель, сотрудник изменить не может (иначе отметку «на месте» можно сделать где угодно)
  if (t.place_id is not null or t.lat is not null) and not coalesce(t.self_added, false) then
    return jsonb_build_object('error','PLACE_FIXED');
  end if;
  if p_place is not null then
    select * into pl from public.places where id = p_place;
    if pl.id is null then return jsonb_build_object('error','NO_PLACE'); end if;
    update public.tasks set place_id = pl.id, lat = pl.lat, lng = pl.lng where id = t.id;
    nm := pl.name;
  else
    if p_lat is null or p_lng is null then return jsonb_build_object('error','NEED_PLACE'); end if;
    e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
    update public.tasks set place_id = null, lat = p_lat, lng = p_lng where id = t.id;
    nm := 'по GPS сотрудника';
  end if;
  perform public._log(t.id, s.id, 'staff', 'event', 'place_set', nm, null);
  return jsonb_build_object('ok', true, 'place', nm);
end $$;
revoke all on function public.task_set_place from public, anon;
grant execute on function public.task_set_place to authenticated;

-- 3) Напоминания о неоткрытой задаче: первое через 2 часа, далее каждые 3 часа, только с 09:00 до 20:00 (Ереван).
-- Чтобы изменить: правьте числа ниже (interval '2 hours', '3 hours', часы 9 и 19) и запустите файл ещё раз.
create or replace function public.queue_unseen_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0; need1 boolean; need2 boolean; hr int;
begin
  hr := extract(hour from (now() at time zone 'Asia/Yerevan'));
  if hr < 9 or hr > 19 then return 0; end if;
  for t in select * from public.tasks
            where status = 'new' and archived_at is null
              and created_at < now() - interval '2 hours'
              and (last_remind_at is null or last_remind_at < now() - interval '170 minutes')
              and (seen_at is null or (staff2_id is not null and seen2_at is null))
  loop
    need1 := t.seen_at is null;
    need2 := t.staff2_id is not null and t.seen2_at is null;
    if need1 then perform public._notify(t.staff_id, false, 'Напоминание: откройте задачу ⏰', t.title, t.id); n := n + 1; end if;
    if need2 then perform public._notify(t.staff2_id, false, 'Напоминание: откройте задачу ⏰', t.title, t.id); n := n + 1; end if;
    perform public._log(t.id, null, 'system', 'event', 'reminder', null, null);
    update public.tasks set last_remind_at = now() where id = t.id;
  end loop;
  return n;
end $$;

-- 4) Просроченная, но открытая и не выполненная задача: одно напоминание в день, в 09:00 по Еревану (05:00 UTC).
alter table public.tasks add column if not exists overdue_remind_on date;
create or replace function public.queue_overdue_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0; today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  for t in select * from public.tasks
            where status = 'new' and archived_at is null and due is not null and due < today
              and seen_at is not null
              and (overdue_remind_on is null or overdue_remind_on < today)
  loop
    perform public._notify(t.staff_id, false, 'Задача просрочена ⏰', t.title || ' (срок ' || to_char(t.due, 'DD.MM') || ')', t.id);
    if t.staff2_id is not null then
      perform public._notify(t.staff2_id, false, 'Задача просрочена ⏰', t.title || ' (срок ' || to_char(t.due, 'DD.MM') || ')', t.id);
    end if;
    perform public._log(t.id, null, 'system', 'event', 'overdue', to_char(t.due, 'DD.MM'), null);
    update public.tasks set overdue_remind_on = today where id = t.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.queue_overdue_reminders() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'task-overdue';
    perform cron.schedule('task-overdue', '0 5 * * *', 'select public.queue_overdue_reminders()');
  end if;
end $$;

-- Проекты (направления работы), по которым делятся задачи: список в настройках, у задачи — один проект
alter table public.config add column if not exists projects jsonb not null default '["Arev Energy","Energobuild"]'::jsonb;
alter table public.tasks add column if not exists project text;
create index if not exists tasks_project on public.tasks(project);

-- ===================================================================
-- >>> migration_admin_name.sql
-- ===================================================================
-- Имя администратора: вписывается при регистрации в админке и показывается в переписке по задачам.
-- Можно запускать повторно.
alter table public.admins add column if not exists name text;

-- имя автора для журнала задач: сотрудник → имя админа → имя из регистрации → начало e-mail
create or replace function public._actor_name(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select name from public.staff where id = p_uid),
                  (select nullif(trim(name), '') from public.admins where user_id = p_uid),
                  (select nullif(trim(raw_user_meta_data->>'name'), '') from auth.users where id = p_uid),
                  (select split_part(email, '@', 1) from auth.users where id = p_uid),
                  'Система')
$$;
revoke all on function public._actor_name from public, anon, authenticated;

-- админ сам задаёт или меняет своё имя (из админки)
create or replace function public.set_my_admin_name(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_name, ''))) < 2 then return jsonb_build_object('error', 'NEED_NAME'); end if;
  update public.admins set name = trim(p_name) where user_id = auth.uid();
  if not found then return jsonb_build_object('error', 'NOT_ADMIN'); end if;
  -- старые записи в переписке тоже получают новое имя
  update public.task_log set actor_name = trim(p_name) where actor_id = auth.uid() and actor_role = 'admin';
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.set_my_admin_name from public, anon;
grant execute on function public.set_my_admin_name to authenticated;

-- ===================================================================
-- >>> migration_talks.sql
-- ===================================================================
-- Записи разговоров с клиентами и ИИ-отчёт по ним.
-- Запускать после schema.sql. Можно запускать повторно.

create table if not exists public.talks(
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  at timestamptz not null default now(),
  path text not null,                                 -- аудио в хранилище photos
  duration_s int,
  object text,                                        -- объект: клиент или адрес
  consent boolean not null default false,             -- работник отметил: клиент предупреждён и согласен
  lat double precision, lng double precision, acc real, device text,
  shift_id uuid references public.shifts(id),
  status text not null default 'new' check (status in ('new','processing','done','error')),
  error text,
  processed_at timestamptz
);
create index if not exists talks_staff_time on public.talks(staff_id, at desc);
alter table public.talks enable row level security;

-- результат ИИ видит только руководитель (флаги и выводы работнику не показываются)
create table if not exists public.talk_ai(
  talk_id uuid primary key references public.talks(id) on delete cascade,
  transcript text,                                    -- что сказано, на армянском
  transcript_ru text,                                 -- перевод на русский
  summary jsonb,                                      -- краткий отчёт
  flags jsonb not null default '[]'::jsonb,           -- [{level: bad|warn, text}]
  mood text,                                          -- positive | neutral | negative
  model text,
  at timestamptz not null default now()
);
alter table public.talk_ai enable row level security;

do $$ begin
  drop policy if exists talks_read on public.talks;
  create policy talks_read on public.talks for select to authenticated using (staff_id = auth.uid() or public.is_admin());
  drop policy if exists talks_admin on public.talks;
  create policy talks_admin on public.talks for update to authenticated using (public.is_admin()) with check (public.is_admin());
  drop policy if exists talk_ai_admin on public.talk_ai;
  create policy talk_ai_admin on public.talk_ai for select to authenticated using (public.is_admin());
end $$;

-- сохранить запись разговора (аудио уже загружено в хранилище)
drop function if exists public.add_talk(text, text, int, boolean, double precision, double precision, real, boolean, text);
create function public.add_talk(p_path text, p_object text, p_duration int, p_consent boolean,
  p_lat double precision, p_lng double precision, p_acc real, p_mocked boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.talks; e text; sh uuid;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_path);        if e is not null then return jsonb_build_object('error', e); end if;
  if not coalesce(p_consent, false) then return jsonb_build_object('error','NEED_CONSENT'); end if;
  if coalesce(trim(p_object),'') = '' then return jsonb_build_object('error','NEED_OBJECT'); end if;
  if coalesce(p_duration, 0) < 3 then return jsonb_build_object('error','TOO_SHORT'); end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  if sh is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  insert into public.talks(staff_id, path, duration_s, object, consent, lat, lng, acc, device, shift_id)
  values (s.id, p_path, p_duration, trim(p_object), true, p_lat, p_lng, p_acc, p_device, sh)
  returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.add_talk from public, anon;
grant execute on function public.add_talk to authenticated;

-- связь с объектом (если реестр объектов, migration_registry.sql, уже включён)
alter table public.talks add column if not exists place_id uuid references public.places(id) on delete set null;
create index if not exists talks_place on public.talks(place_id);
do $$ begin
  if to_regproc('public._link_place') is not null then
    drop trigger if exists link_place on public.talks;
    create trigger link_place before insert on public.talks for each row execute function public._link_place();
  end if;
end $$;

-- ===================================================================
-- >>> migration_registry.sql
-- ===================================================================
-- Реестр объектов и оборудования, живая карта «где все сейчас», журнал действий администраторов.
-- Запускать после schema.sql и migration_talks.sql. Можно запускать повторно.

-- ======================= 1. Объекты и оборудование =======================
-- places = объекты (клиенты, поставщики, склад). Добавляем карточку клиента.
alter table public.places add column if not exists client_name text;
alter table public.places add column if not exists phone text;
alter table public.places add column if not exists address text;
alter table public.places add column if not exists installed_at date;      -- дата монтажа станции
alter table public.places add column if not exists power_kw numeric;       -- мощность станции, кВт
alter table public.places add column if not exists service_months int;     -- плановое обслуживание раз в N месяцев (пусто — не нужно)

create table if not exists public.equipment(
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  kind text not null default 'other' check (kind in ('panel','inverter','battery','mount','meter','other')),
  model text not null,
  serial text,
  qty int not null default 1,
  installed_at date,
  warranty_until date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists equipment_place on public.equipment(place_id);
alter table public.equipment enable row level security;

-- связь записей с объектом
alter table public.work_photos add column if not exists place_id uuid references public.places(id) on delete set null;
alter table public.purchases   add column if not exists place_id uuid references public.places(id) on delete set null;
create index if not exists work_photos_place on public.work_photos(place_id);
create index if not exists purchases_place on public.purchases(place_id);
-- разговоры (migration_talks.sql) могут быть ещё не включены — тогда этот блок пропускается
do $$ begin
  if to_regclass('public.talks') is not null then
    alter table public.talks add column if not exists place_id uuid references public.places(id) on delete set null;
    create index if not exists talks_place on public.talks(place_id);
  end if;
end $$;

-- объект по названию (мастер выбирает объект из списка, в запись попадает его название)
create or replace function public._place_by_name(p text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.places where active and lower(trim(name)) = lower(trim(coalesce(p,''))) order by created_at limit 1
$$;
revoke all on function public._place_by_name from public, anon, authenticated;

create or replace function public._link_place() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.place_id is null then
    if tg_table_name = 'purchases' then new.place_id := public._place_by_name(new.site);
    else new.place_id := public._place_by_name(new.object); end if;
  end if;
  return new;
end $$;
drop trigger if exists link_place on public.work_photos;
create trigger link_place before insert on public.work_photos for each row execute function public._link_place();
drop trigger if exists link_place on public.purchases;
create trigger link_place before insert on public.purchases for each row execute function public._link_place();
do $$ begin
  if to_regclass('public.talks') is not null then
    drop trigger if exists link_place on public.talks;
    create trigger link_place before insert on public.talks for each row execute function public._link_place();
  end if;
end $$;

-- старые записи
update public.work_photos set place_id = public._place_by_name(object) where place_id is null and object is not null;
update public.purchases set place_id = public._place_by_name(site) where place_id is null and site is not null;
do $$ begin
  if to_regclass('public.talks') is not null then
    update public.talks set place_id = public._place_by_name(object) where place_id is null and object is not null;
  end if;
end $$;

-- ======================= 2. Живая карта: последняя точка каждого сотрудника =======================
create or replace function public.last_positions()
returns table(staff_id uuid, at timestamptz, lat double precision, lng double precision, acc real, speed real, mocked boolean)
language sql stable security definer set search_path = public as $$
  select distinct on (t.staff_id) t.staff_id, coalesce(t.device_at, t.at), t.lat, t.lng, t.acc, t.speed, t.mocked
  from public.track_points t
  where public.is_admin() and t.at > now() - interval '2 days'
  order by t.staff_id, t.at desc
$$;
revoke all on function public.last_positions from public, anon;
grant execute on function public.last_positions to authenticated;

-- ======================= 3. Журнал действий администраторов =======================
create table if not exists public.admin_log(
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid,
  actor text,                      -- имя администратора на момент действия
  action text not null,            -- insert | update | delete | и действия серверных функций
  tbl text not null,
  row_id text,
  title text,                      -- что это за запись: имя сотрудника, название объекта…
  changes jsonb                    -- что изменилось: {поле: {from, to}}
);
create index if not exists admin_log_at on public.admin_log(at desc);
alter table public.admin_log enable row level security;

-- имя администратора (admins.name → имя из регистрации → e-mail)
create or replace function public._admin_name(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select nullif(trim(name), '') from public.admins where user_id = p_uid),
                  (select nullif(trim(raw_user_meta_data->>'name'), '') from auth.users where id = p_uid),
                  (select email from auth.users where id = p_uid), 'Администратор')
$$;
revoke all on function public._admin_name from public, anon, authenticated;

-- пишется триггерами при изменениях от администратора; запись из серверных функций — через admin_log_write
create or replace function public._admin_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o jsonb; n jsonb; ch jsonb := '{}'::jsonb; k text; ttl text; rid text;
begin
  if uid is null or not public.is_admin() then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then o := to_jsonb(old); n := null; else n := to_jsonb(new); o := case when tg_op = 'UPDATE' then to_jsonb(old) end; end if;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k not in ('updated_at') and (o->k) is distinct from (n->k) then
        ch := ch || jsonb_build_object(k, jsonb_build_object('from', o->k, 'to', n->k));
      end if;
    end loop;
    if ch = '{}'::jsonb then return new; end if;
  elsif tg_op = 'INSERT' then
    ch := n - 'id' - 'created_at';
  else
    ch := o - 'id';
  end if;
  rid := coalesce(n->>'id', o->>'id');
  ttl := coalesce(n->>'name', o->>'name', n->>'title', o->>'title', n->>'supplier', o->>'supplier', n->>'model', o->>'model', n->>'num', o->>'num', n->>'object', o->>'object');
  insert into public.admin_log(user_id, actor, action, tbl, row_id, title, changes)
  values (uid, public._admin_name(uid), lower(tg_op), tg_table_name, rid, ttl, ch);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['staff','purchases','tasks','config','places','equipment','tickets','talks','fuel','admins'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists admin_audit on public.%I', t);
      execute format('create trigger admin_audit after insert or update or delete on public.%I for each row execute function public._admin_audit()', t);
    end if;
  end loop;
end $$;

-- запись из серверной функции admin-tools (там действует service role, auth.uid() пустой)
create or replace function public.admin_log_write(p_uid uuid, p_action text, p_tbl text, p_row_id text, p_title text, p_changes jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_log(user_id, actor, action, tbl, row_id, title, changes)
  values (p_uid, public._admin_name(p_uid), p_action, p_tbl, p_row_id, p_title, p_changes)
$$;
revoke all on function public.admin_log_write from public, anon, authenticated;

-- ======================= права =======================
do $$ begin
  drop policy if exists equipment_read on public.equipment;
  create policy equipment_read on public.equipment for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff st where st.id = auth.uid() and st.status = 'approved'));
  drop policy if exists equipment_admin on public.equipment;
  create policy equipment_admin on public.equipment for all to authenticated using (public.is_admin()) with check (public.is_admin());
  drop policy if exists admin_log_read on public.admin_log;
  create policy admin_log_read on public.admin_log for select to authenticated using (public.is_admin());
end $$;

-- ===================================================================
-- >>> migration_cash.sql
-- ===================================================================
-- Касса: наличные выдаёт один кассир, получатель подтверждает в приложении, директор видит всё в админке.
-- Запускать после schema.sql и migration_tasks_v2.sql. Можно запускать повторно, данные не удаляются.
--  * staff.is_cashier — галочка «Кассир» (ставит администратор в карточке сотрудника)
--  * cash_ledger — журнал: пополнения кассы (topup) и выдачи сотрудникам (issue). Удалять и править нельзя:
--    ошибка исправляется отменой (voided_at), запись остаётся в журнале
--  * остаток = пополнения − выдачи (без отменённых); только драмы

alter table public.staff add column if not exists is_cashier boolean not null default false;
-- вход с компьютера (веб-страница кассы): разрешает администратор в карточке сотрудника
alter table public.staff add column if not exists web_access boolean not null default false;
alter table public.staff add column if not exists cash_pin_hash text;
-- последнее действие кассира на компьютере: если прошло больше часа и подключён Google Authenticator, PIN уже не подходит — нужен код из приложения
alter table public.staff add column if not exists cash_last_act timestamptz;
alter table public.staff add column if not exists cash_pin_fails int not null default 0;
alter table public.staff add column if not exists cash_pin_locked_until timestamptz;
alter table public.staff add column if not exists cash_unlock_until timestamptz;
alter table public.tasks add column if not exists by_self boolean not null default false;
alter table public.config add column if not exists cash_purposes jsonb not null default
  '["Закупка материалов","Командировка","Топливо","Зарплата / аванс","Прочее"]'::jsonb;
alter table public.config add column if not exists cash_confirm_hours int not null default 24;

create table if not exists public.cash_ledger(
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  kind text not null check (kind in ('topup','issue')),
  amount int not null check (amount > 0 and amount <= 100000000),
  staff_id uuid references public.staff(id) on delete set null,     -- получатель (у пополнения пусто)
  staff_name text,                                                    -- имя получателя на момент выдачи
  cashier_id uuid references public.staff(id) on delete set null,
  by_name text,                                                       -- кто внёс запись: кассир или администратор
  purpose text,
  note text,
  task_id uuid references public.tasks(id) on delete set null,
  status text not null default 'confirmed' check (status in ('pending','confirmed','disputed')),
  confirmed_at timestamptz,
  confirmed_by_admin boolean not null default false,
  dispute_note text,
  voided_at timestamptz,
  void_reason text,
  void_by text
);
create index if not exists cash_at on public.cash_ledger(at desc);
create index if not exists cash_staff on public.cash_ledger(staff_id, at desc);
create index if not exists cash_pending on public.cash_ledger(at) where status = 'pending' and voided_at is null;
alter table public.cash_ledger enable row level security;

-- читать: администратор и кассир — всё, получатель — свои выдачи. Писать напрямую нельзя: только функции ниже.
do $$ begin
  drop policy if exists cash_read on public.cash_ledger;
  create policy cash_read on public.cash_ledger for select to authenticated
    using (public.is_admin()
           or staff_id = auth.uid()
           or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('cash_issue','cash_confirm','cash_void','cash_admin_confirm','cash_topup','cash_balance','cash_people','_cash_bal','_cash_box','_cash_guard','cash_pin_state','cash_set_pin','cash_unlock','cash_lock','cash_pin_reset','_cash_pin_hash','_has_totp','cash_unlock_totp','cash_totp_reset','web_task_add','web_task_done','web_task_cancel')
  loop execute 'drop function ' || f.sig || ' cascade'; end loop;
end $$;

-- проверка телефона для операций кассы; 'web' — вход с компьютера, только если разрешён администратором
create function public._cash_guard(s public.staff, p_device text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_device = 'web' then
    if not s.web_access then return 'WEB_NOT_ALLOWED'; end if;
    -- кассир на компьютере: нужен разблокированный сеанс (кассовый PIN); действие продлевает его на 15 минут
    if s.is_cashier then
      if s.cash_pin_hash is null then return 'NO_PIN'; end if;
      if s.cash_unlock_until is null or s.cash_unlock_until < now() then return 'LOCKED'; end if;
      update public.staff set cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
    end if;
    return null;
  end if;
  return public._guard(s, p_device, false);
end $$;

-- остаток кассы
-- сколько денег физически лежит в кассе (по журналу)
create function public._cash_box() returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when kind = 'topup' then amount else -amount end), 0)
    from public.cash_ledger where voided_at is null
$$;
-- остаток кассы: вычет происходит в момент одобрения директором, поэтому из денег в ящике вычитаем одобренные, но ещё не выданные запросы
create function public._cash_bal() returns bigint language plpgsql stable security definer set search_path = public as $$
declare r bigint := 0;
begin
  if to_regclass('public.cash_requests') is not null then
    execute 'select coalesce(sum(coalesce(amount_approved, amount_asked)), 0) from public.cash_requests where status = ''approved''' into r;
  end if;
  return public._cash_box() - coalesce(r, 0);
end $$;

-- остаток видят кассир и администратор
create function public.cash_balance() returns bigint
language plpgsql stable security definer set search_path = public as $$
declare s public.staff;
begin
  if not public.is_admin() then
    select * into s from public.staff where id = auth.uid();
    if s.id is null or s.status <> 'approved' or not s.is_cashier then raise exception 'NOT_CASHIER'; end if;
  end if;
  return public._cash_bal();
end $$;

-- список сотрудников для выбора получателя
create function public.cash_people() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.staff;
begin
  if not public.is_admin() then
    select * into s from public.staff where id = auth.uid();
    if s.id is null or s.status <> 'approved' or not s.is_cashier then raise exception 'NOT_CASHIER'; end if;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name)
                     from public.staff where status = 'approved' and id is distinct from auth.uid()), '[]'::jsonb);
end $$;

-- выдача наличных: только кассир
create function public.cash_issue(p_staff uuid, p_amount int, p_purpose text, p_note text, p_task uuid, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.staff; e text; row public.cash_ledger; bal bigint;
begin
  s := public._staff();
  if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  -- кассир не выдаёт деньги сам: только по запросу, который одобрил директор (req_issue ставит этот признак)
  if coalesce(current_setting('arev.req_issue', true), '') <> '1' then return jsonb_build_object('error', 'NEED_APPROVAL'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  bal := public._cash_box();   -- для предупреждения «выдача больше остатка» сравниваем с деньгами в ящике
  if p_staff is null then
    -- расход на нужды офиса: получателя нет, подтверждать некому, запись сразу считается выданной
    insert into public.cash_ledger(kind, amount, staff_id, staff_name, cashier_id, by_name, purpose, note, task_id, status, confirmed_at)
    values ('issue', p_amount, null, 'Офис', s.id, s.name, left(trim(p_purpose), 200), nullif(left(trim(coalesce(p_note, '')), 300), ''), p_task, 'confirmed', now())
    returning * into row;
    if p_amount > bal then
      insert into public.alerts(staff_id, level, kind, message)
      values (s.id, 'warn', 'cash', 'Выдача ' || p_amount || ' ֏ больше остатка кассы (' || bal || ' ֏). Пополнение кассы не внесено?');
    end if;
    return to_jsonb(row);
  end if;
  select * into r from public.staff where id = p_staff and status = 'approved';
  if r.id is null or r.id = s.id then return jsonb_build_object('error', 'BAD_RECIPIENT'); end if;
  insert into public.cash_ledger(kind, amount, staff_id, staff_name, cashier_id, by_name, purpose, note, task_id, status)
  values ('issue', p_amount, r.id, r.name, s.id, s.name, left(trim(p_purpose), 200), nullif(left(trim(coalesce(p_note, '')), 300), ''), p_task, 'pending')
  returning * into row;
  if p_amount > bal then
    insert into public.alerts(staff_id, level, kind, message)
    values (s.id, 'warn', 'cash', 'Выдача ' || p_amount || ' ֏ больше остатка кассы (' || bal || ' ֏). Пополнение кассы не внесено?');
  end if;
  perform public._notify(r.id, false, 'Вам выдали ' || p_amount || ' ֏', 'Касса: ' || left(trim(p_purpose), 200) || '. Подтвердите получение в приложении.', null);
  return to_jsonb(row);
end $$;

-- получатель подтверждает или оспаривает выдачу
create function public.cash_confirm(p_id uuid, p_ok boolean, p_note text, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; row public.cash_ledger;
begin
  s := public._staff();
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  select * into row from public.cash_ledger
   where id = p_id and kind = 'issue' and staff_id = s.id and status = 'pending' and voided_at is null for update;
  if row.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_ok, false) then
    update public.cash_ledger set status = 'confirmed', confirmed_at = now() where id = row.id returning * into row;
  else
    if coalesce(trim(p_note), '') = '' then return jsonb_build_object('error', 'NEED_NOTE'); end if;
    update public.cash_ledger set status = 'disputed', confirmed_at = now(), dispute_note = left(trim(p_note), 300)
     where id = row.id returning * into row;
    insert into public.alerts(staff_id, level, kind, message)
    values (s.id, 'bad', 'cash', 'Не подтвердил(а) получение ' || row.amount || ' ֏ (' || coalesce(row.purpose, '') || '): ' || row.dispute_note);
    perform public._notify(null, true, s.name || ': выдача ' || row.amount || ' ֏ оспорена', row.dispute_note, null);
    if row.cashier_id is not null then
      perform public._notify(row.cashier_id, false, s.name || ' не подтвердил(а) ' || row.amount || ' ֏', row.dispute_note, null);
    end if;
  end if;
  return to_jsonb(row);
end $$;

-- отмена выдачи: кассир — только свою неподтверждённую, администратор — любую
create function public.cash_void(p_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; row public.cash_ledger; adm boolean; who text;
begin
  if coalesce(trim(p_reason), '') = '' then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  adm := public.is_admin();
  if adm then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    who := s.name;
  end if;
  select * into row from public.cash_ledger where id = p_id and voided_at is null for update;
  if row.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not adm and not (row.kind = 'issue' and row.cashier_id = s.id and (row.status = 'pending' or row.staff_id is null)) then
    return jsonb_build_object('error', 'CANNOT_VOID');
  end if;
  update public.cash_ledger set voided_at = now(), void_reason = left(trim(p_reason), 300), void_by = who
   where id = row.id returning * into row;
  if row.kind = 'issue' and row.staff_id is not null then
    perform public._notify(row.staff_id, false, 'Выдача ' || row.amount || ' ֏ отменена', row.void_reason, null);
  end if;
  return to_jsonb(row);
end $$;

-- администратор подтверждает выдачу за сотрудника (не обновил приложение) или закрывает спор
create function public.cash_admin_confirm(p_id uuid, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row public.cash_ledger;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  update public.cash_ledger set status = 'confirmed', confirmed_at = now(), confirmed_by_admin = true,
         dispute_note = case when nullif(trim(coalesce(p_note, '')), '') is null then dispute_note
                             else coalesce(dispute_note || ' → ', '') || 'админ: ' || left(trim(p_note), 200) end
   where id = p_id and kind = 'issue' and voided_at is null and status <> 'confirmed' returning * into row;
  if row.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return to_jsonb(row);
end $$;

-- пополнение кассы: администратор или кассир (кассир обязан указать, откуда деньги; запись помечается «внёс кассир»)
create function public.cash_topup(p_amount int, p_note text, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row public.cash_ledger; s public.staff; e text; adm boolean;
begin
  adm := public.is_admin();
  if not adm then
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(trim(p_note), '') = '' then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  insert into public.cash_ledger(kind, amount, cashier_id, by_name, purpose, note, status, confirmed_at)
  values ('topup', p_amount, case when adm then null else s.id end,
          case when adm then public._actor_name(auth.uid()) else s.name end,
          case when adm then 'Пополнение кассы' else 'Приход (внёс кассир)' end,
          nullif(left(trim(coalesce(p_note, '')), 300), ''), 'confirmed', now())
  returning * into row;
  return to_jsonb(row);
end $$;

revoke all on function public.cash_balance, public.cash_people, public.cash_issue, public.cash_confirm, public.cash_void,
  public.cash_admin_confirm, public.cash_topup, public._cash_bal, public._cash_guard from public, anon;
grant execute on function public.cash_balance, public.cash_people, public.cash_issue, public.cash_confirm, public.cash_void,
  public.cash_admin_confirm, public.cash_topup to authenticated;

-- отметка прихода/ухода офисного сотрудника с компьютера: без фото, без одометра, без геолокации
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'web_shift'
  loop execute 'drop function ' || f.sig || ' cascade'; end loop;
end $$;
create function public.web_shift(p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.shifts;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  if p_action = 'in' then
    if exists(select 1 from public.shifts where staff_id = s.id and end_at is null) then return jsonb_build_object('error', 'SHIFT_ALREADY_OPEN'); end if;
    insert into public.shifts(staff_id, start_device) values (s.id, 'web') returning * into r;
  elsif p_action = 'out' then
    update public.shifts set end_at = now(), end_device = 'web' where staff_id = s.id and end_at is null returning * into r;
    if r.id is null then return jsonb_build_object('error', 'NO_OPEN_SHIFT'); end if;
  else
    return jsonb_build_object('error', 'BAD_ACTION');
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.web_shift from public, anon;
grant execute on function public.web_shift to authenticated;

-- ---------- кассовый PIN кассира (вход с компьютера) ----------
create function public._cash_pin_hash(p_salt text, p_pin text) returns text
language sql immutable as $$ select encode(sha256(convert_to(p_salt || ':' || p_pin, 'UTF8')), 'hex') $$;

-- подключён ли у пользователя Google Authenticator (подтверждённый TOTP-фактор Supabase Auth)
create function public._has_totp(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from auth.mfa_factors f where f.user_id = p_uid and f.factor_type::text = 'totp' and f.status::text = 'verified')
$$;

create function public.cash_pin_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; tt boolean; un boolean;
begin
  s := public._staff();
  tt := public._has_totp(s.id);
  un := s.cash_unlock_until is not null and s.cash_unlock_until > now();
  return jsonb_build_object('set', s.cash_pin_hash is not null,
    'unlocked', un,
    'totp', tt,
    -- больше часа без действий: PIN не подходит, нужен код из Google Authenticator
    'need_totp', tt and not un and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour'),
    'locked_until', case when s.cash_pin_locked_until > now() then s.cash_pin_locked_until end);
end $$;

-- первый раз: задать PIN (4–6 цифр); потом смена требует старый PIN
create function public.cash_set_pin(p_pin text, p_old text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; salt text;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('error', 'BAD_PIN_FORMAT'); end if;
  if s.cash_pin_hash is not null then
    if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
    if p_old is null or split_part(s.cash_pin_hash, '$', 2) <> public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), p_old) then
      return jsonb_build_object('error', 'PIN_WRONG');
    end if;
  end if;
  salt := replace(gen_random_uuid()::text, '-', '');
  update public.staff set cash_pin_hash = salt || '$' || public._cash_pin_hash(salt, p_pin), cash_pin_fails = 0,
         cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create function public.cash_unlock(p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; fails int;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
  if public._has_totp(s.id) and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour') then
    return jsonb_build_object('error', 'NEED_TOTP');
  end if;
  if split_part(s.cash_pin_hash, '$', 2) = public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), coalesce(p_pin, '')) then
    update public.staff set cash_pin_fails = 0, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
    return jsonb_build_object('ok', true);
  end if;
  fails := s.cash_pin_fails + 1;
  if fails >= 5 then
    update public.staff set cash_pin_fails = 0, cash_pin_locked_until = now() + interval '15 minutes', cash_unlock_until = null where id = s.id;
    insert into public.alerts(staff_id, level, kind, message)
    values (s.id, 'bad', 'cash', 'Кассовый PIN введён неверно 5 раз подряд (' || s.name || '). Касса на компьютере заблокирована на 15 минут.');
    return jsonb_build_object('error', 'PIN_LOCKED', 'until', now() + interval '15 minutes');
  end if;
  update public.staff set cash_pin_fails = fails where id = s.id;
  return jsonb_build_object('error', 'PIN_WRONG', 'left', 5 - fails);
end $$;

create function public.cash_lock() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update public.staff set cash_unlock_until = null where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- открыть кассу кодом из Google Authenticator: код проверяет Supabase Auth (страница вызывает mfa.challengeAndVerify),
-- здесь проверяем, что в токене есть свежая (не старше 3 минут) отметка о проверке TOTP
create function public.cash_unlock_totp() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; ts bigint;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if not public._has_totp(s.id) then return jsonb_build_object('error', 'NO_TOTP'); end if;
  if coalesce(auth.jwt()->>'aal', '') <> 'aal2' then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  select max((a->>'timestamp')::bigint) into ts from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a where a->>'method' = 'totp';
  if ts is null or ts < extract(epoch from now())::bigint - 180 then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  update public.staff set cash_pin_fails = 0, cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

-- администратор отвязывает Google Authenticator (кассир потерял или сменил телефон)
create function public.cash_totp_reset(p_staff uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  delete from auth.mfa_factors where user_id = p_staff;
  update public.staff set cash_unlock_until = null where id = p_staff;
  return jsonb_build_object('ok', true);
end $$;

-- администратор сбрасывает кассовый PIN (кассир задаст новый при следующем входе)
create function public.cash_pin_reset(p_staff uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  update public.staff set cash_pin_hash = null, cash_pin_fails = 0, cash_pin_locked_until = null, cash_unlock_until = null where id = p_staff;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- задачи офисного сотрудника на компьютере ----------
create function public.web_task_add(p_title text, p_note text default null, p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  if s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  if coalesce(trim(p_title), '') = '' then return jsonb_build_object('error', 'NEED_TITLE'); end if;
  -- срок ставится, только если сотрудник сам выбрал дату; без даты задача «без срока» и просроченной не считается
  insert into public.tasks(staff_id, day, due, title, note, by_self)
  values (s.id, coalesce(p_day, current_date), p_day, left(trim(p_title), 200), nullif(left(trim(coalesce(p_note, '')), 500), ''), true)
  returning * into r;
  return to_jsonb(r);
end $$;

create function public.web_task_done(p_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  update public.tasks set status = 'done', done_at = now(), done_note = nullif(left(trim(coalesce(p_note, '')), 500), '')
   where id = p_id and (staff_id = s.id or staff2_id = s.id) and status = 'new' returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  -- регулярная задача выполнена: сообщаем директору
  if (to_jsonb(r) ->> 'tpl_id') is not null then
    perform public._notify(null, true, 'Регулярная задача выполнена ✅', s.name || ': ' || r.title, r.id);
  end if;
  return to_jsonb(r);
end $$;

-- отменить можно только задачу, которую создал сам
create function public.web_task_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  update public.tasks set status = 'cancelled' where id = p_id and staff_id = s.id and status = 'new' and by_self returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return to_jsonb(r);
end $$;

revoke all on function public.cash_pin_state, public.cash_set_pin, public.cash_unlock, public.cash_lock, public.cash_pin_reset,
  public.web_task_add, public.web_task_done, public.web_task_cancel from public, anon;
grant execute on function public.cash_pin_state, public.cash_set_pin, public.cash_unlock, public.cash_lock, public.cash_pin_reset,
  public.web_task_add, public.web_task_done, public.web_task_cancel to authenticated;
revoke all on function public._cash_pin_hash from public, anon, authenticated;
revoke all on function public._has_totp(uuid), public.cash_unlock_totp(), public.cash_totp_reset(uuid) from public, anon;
revoke all on function public._has_totp(uuid) from authenticated;
grant execute on function public.cash_unlock_totp(), public.cash_totp_reset(uuid) to authenticated;

-- ===================================================================
-- >>> migration_task_files.sql
-- ===================================================================
-- Файл в переписке по задаче (любой формат: PDF, Word, Excel, фото...). Можно запускать повторно.
do $$ begin
  alter table public.task_log drop constraint if exists task_log_kind_check;
  alter table public.task_log add constraint task_log_kind_check check (kind in ('event','text','voice','photo','file'));
end $$;

drop function if exists public.task_post_file(uuid, text, text, text);
create function public.task_post_file(p_id uuid, p_path text, p_name text, p_body text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff; e text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if t.status in ('done','cancelled') or t.archived_at is not null then return jsonb_build_object('error','TASK_CLOSED'); end if;
  if p_path is null or coalesce(trim(p_name),'') = '' then return jsonb_build_object('error','NEED_FILE'); end if;
  e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
  perform public._log(t.id, s.id, 'staff', 'file', left(trim(p_name), 200), nullif(trim(p_body),''), p_path);
  if t.disc_status <> 'open' then
    update public.tasks set disc_status = 'open' where id = t.id;
    perform public._log(t.id, s.id, 'staff', 'event', 'disc_open', null, null);
  end if;
  perform public._notify(null, true, 'Файл по задаче 📎', s.name || ': ' || t.title, t.id);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.task_post_file from public, anon;
grant execute on function public.task_post_file to authenticated;

-- ===================================================================
-- >>> migration_requests.sql
-- ===================================================================
-- Запросы денег: работник просит → кассир передаёт директору со своим комментарием → директор одобряет / отклоняет / «ждать»
-- (может изменить сумму) → кассир выдаёт наличные (обычная запись кассы, работник подтверждает получение).
-- Директор может и сам создать выдачу для сотрудника (с комментарием или голосовым).
-- Запускать после migration_cash.sql. Можно запускать повторно, данные не удаляются.
--  * cash_requests — сами запросы; удалять нельзя, только менять статус
--  * cash_request_log — переписка и события по запросу (текст, голос)
--  * архив: у работника основной список — текущий месяц, старые запросы остаются в архиве (отбор по дате)
--  * напоминание директору каждый час, пока запрос не решён (pg_cron); кассиру — пока одобренное не выдано

create table if not exists public.cash_requests(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  requester_id uuid references public.staff(id) on delete set null,   -- кому нужны деньги
  requester_name text not null,
  origin text not null default 'worker' check (origin in ('worker','boss')),
  amount_asked int not null check (amount_asked > 0 and amount_asked <= 100000000),
  amount_approved int check (amount_approved > 0 and amount_approved <= 100000000),
  purpose text not null,
  status text not null default 'new' check (status in ('new','forwarded','waiting','approved','rejected','paid','cancelled')),
  forwarded_at timestamptz,
  decided_at timestamptz,
  decided_by text,
  paid_at timestamptz,
  issue_id uuid references public.cash_ledger(id) on delete set null,
  last_reminded_at timestamptz
);
create index if not exists cash_requests_created on public.cash_requests(created_at desc);
create index if not exists cash_requests_who on public.cash_requests(requester_id, created_at desc);
create index if not exists cash_requests_open on public.cash_requests(status) where status in ('new','forwarded','waiting','approved');
alter table public.cash_requests add column if not exists task_id uuid;
alter table public.tasks add column if not exists money int;   -- сколько денег директор выделил на эту задачу
alter table public.cash_requests add column if not exists kind text not null default 'advance';  -- advance: просит заранее; reimb: купил за свои, просит вернуть
alter table public.cash_requests add column if not exists purchase_id uuid;
alter table public.cash_requests add column if not exists photo text;                             -- фото чека или товара
alter table public.cash_requests drop constraint if exists cash_requests_origin_check;
alter table public.cash_requests add constraint cash_requests_origin_check check (origin in ('worker','boss','cashier','self'));  -- cashier: выдачу предлагает кассир, решает директор
alter table public.cash_requests enable row level security;

create table if not exists public.cash_request_log(
  id bigserial primary key,
  request_id uuid not null references public.cash_requests(id) on delete cascade,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null default 'Система',
  actor_role text not null default 'system' check (actor_role in ('worker','cashier','admin','system')),
  kind text not null default 'event' check (kind in ('event','text','voice')),
  code text,
  body text,
  path text
);
create index if not exists cash_request_log_req on public.cash_request_log(request_id, at);
alter table public.cash_request_log drop constraint if exists cash_request_log_kind_check;
alter table public.cash_request_log add constraint cash_request_log_kind_check check (kind in ('event','text','voice','photo'));
alter table public.cash_request_log enable row level security;

do $$ begin
  drop policy if exists creq_read on public.cash_requests;
  create policy creq_read on public.cash_requests for select to authenticated
    using (public.is_admin() or requester_id = auth.uid()
           or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
  drop policy if exists creq_log_read on public.cash_request_log;
  create policy creq_log_read on public.cash_request_log for select to authenticated
    using (public.is_admin() or exists(select 1 from public.cash_requests r where r.id = request_id and
           (exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved')
            -- работник видит только этапы и свои собственные сообщения: слова и голос кассира и директора ему не показываются
            or (r.requester_id = auth.uid() and (cash_request_log.kind = 'event' or cash_request_log.actor_id = auth.uid())))));
  -- голосовые сообщения читают участники запроса и администратор
  drop policy if exists photos_read_creq on storage.objects;
  create policy photos_read_creq on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(
      select 1 from public.cash_request_log l join public.cash_requests r on r.id = l.request_id
       where l.path = storage.objects.name
         and (public.is_admin()
              or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved')
              or (r.requester_id = auth.uid() and l.actor_id = auth.uid()))));
  end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('req_create','req_cancel','req_forward','req_decide','req_issue','req_say','req_admin_create','_req_log','_req_notify_cashiers','req_reminders','exp_add','exp_close','exp_worker_add','exp_worker_update','exp_my','exp_worker_cancel','req_reimb','req_cashier_create')
  loop execute 'drop function ' || f.sig || ' cascade'; end loop;
end $$;

create function public._req_log(p_req uuid, p_uid uuid, p_role text, p_kind text, p_code text, p_body text, p_path text)
returns void language sql security definer set search_path = public as $$
  insert into public.cash_request_log(request_id, actor_id, actor_name, actor_role, kind, code, body, path)
  values (p_req, p_uid, case when p_uid is null then 'Система' else public._actor_name(p_uid) end, coalesce(p_role, 'system'), p_kind, p_code, p_body, p_path)
$$;

create function public._req_notify_cashiers(p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in select id from public.staff where is_cashier and status = 'approved' loop
    perform public._notify(c.id, false, p_title, p_body, null);
  end loop;
end $$;

-- 1) работник просит деньги → уведомление кассиру
create function public.req_create(p_amount int, p_purpose text, p_note text default null, p_device text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; r public.cash_requests;
begin
  s := public._staff();
  if s.is_cashier then return jsonb_build_object('error', 'CASHIER_CANNOT'); end if;
  if s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  if p_voice is not null then
    e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose)
  values (s.id, s.name, 'worker', p_amount, left(trim(p_purpose), 200)) returning * into r;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'created', p_amount::text, null);
  if coalesce(trim(p_note), '') <> '' then
    perform public._req_log(r.id, s.id, 'worker', 'text', null, left(trim(p_note), 500), null);
  end if;
  if p_voice is not null then
    perform public._req_log(r.id, s.id, 'worker', 'voice', null, null, p_voice);
  end if;
  perform public._req_notify_cashiers('Запрос денег: ' || s.name || ', ' || p_amount || ' ֏', left(trim(p_purpose), 200));
  return to_jsonb(r);
end $$;

-- работник отменяет свой запрос, пока деньги не выданы
create function public.req_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.cash_requests;
begin
  s := public._staff();
  update public.cash_requests set status = 'cancelled'
   where id = p_id and requester_id = s.id and origin = 'worker' and status in ('new','forwarded','waiting') returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'cancelled', null, null);
  perform public._req_notify_cashiers('Запрос отменён: ' || r.requester_name, r.amount_asked || ' ֏');
  return to_jsonb(r);
end $$;

-- 2) кассир передаёт запрос директору со своими словами / голосовым → уведомление директору, далее напоминание каждый час
create function public.req_forward(p_id uuid, p_note text default null, p_voice text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; r public.cash_requests;
begin
  s := public._staff();
  if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  if p_voice is not null then
    e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  update public.cash_requests set status = 'forwarded', forwarded_at = now(), last_reminded_at = now()
   where id = p_id and status in ('new','waiting') returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._req_log(r.id, s.id, 'cashier', 'event', 'forwarded', null, null);
  if coalesce(trim(p_note), '') <> '' then
    perform public._req_log(r.id, s.id, 'cashier', 'text', null, left(trim(p_note), 500), null);
  end if;
  if p_voice is not null then
    perform public._req_log(r.id, s.id, 'cashier', 'voice', null, null, p_voice);
  end if;
  perform public._notify(r.requester_id, false, 'Ваш запрос передан директору', r.amount_asked || ' ֏: ' || r.purpose, null);
  perform public._notify(null, true, 'Запрос денег: ' || r.requester_name || ', ' || r.amount_asked || ' ֏', r.purpose || coalesce(' · кассир: ' || nullif(left(trim(coalesce(p_note, '')), 120), ''), ''), null);
  return to_jsonb(r);
end $$;

-- 3) директор решает: approve / reject / wait; при одобрении может изменить сумму
-- p_extra + p_task: директор добавляет сверху сумму и отдельную задачу на неё (например, «купить ещё отвёртки»)
create function public.req_decide(p_id uuid, p_decision text, p_amount int default null, p_note text default null, p_extra int default null, p_task text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.cash_requests; who text; amt int; ex int; tid uuid;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_decision not in ('approve','reject','wait') then return jsonb_build_object('error', 'BAD_DECISION'); end if;
  who := public._actor_name(auth.uid());
  select * into r from public.cash_requests where id = p_id and status in ('new','forwarded','waiting') for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_decision = 'approve' then
    amt := coalesce(p_amount, r.amount_asked);
    ex := greatest(coalesce(p_extra, 0), 0);
    if ex > 0 and coalesce(trim(p_task), '') = '' then return jsonb_build_object('error', 'NEED_TASK'); end if;
    amt := amt + ex;
    if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    update public.cash_requests set status = 'approved', amount_approved = amt, decided_at = now(), decided_by = who, last_reminded_at = now()
     where id = r.id returning * into r;
    perform public._req_log(r.id, auth.uid(), 'admin', 'event', 'approved', amt::text, null);
    if coalesce(trim(p_task), '') <> '' and r.requester_id is not null then
      insert into public.tasks(staff_id, day, title, note, created_by, money)
      values (r.requester_id, current_date, left(trim(p_task), 200), 'К запросу: ' || r.purpose, auth.uid(), nullif(ex, 0))
      returning id into tid;
      update public.cash_requests set task_id = coalesce(task_id, tid) where id = r.id returning * into r;
      perform public._req_log(r.id, auth.uid(), 'admin', 'event', 'extra_task', ex::text, null);
      perform public._req_log(r.id, auth.uid(), 'admin', 'text', null, 'Доп. задача: ' || left(trim(p_task), 200) || case when ex > 0 then ' (+' || ex || ' ֏)' else '' end, null);
      perform public._notify(r.requester_id, false, 'Новая задача от директора' || case when ex > 0 then ': +' || ex || ' ֏' else '' end, left(trim(p_task), 200), null);
      perform public._req_notify_cashiers('Директор добавил к запросу ' || r.requester_name || case when ex > 0 then ' +' || ex || ' ֏' else '' end, left(trim(p_task), 200));
    end if;
    perform public._notify(r.requester_id, false, 'Запрос одобрен: ' || amt || ' ֏', coalesce(nullif(left(trim(coalesce(p_note, '')), 200), ''), 'Кассир скоро выдаст деньги.'), null);
    perform public._req_notify_cashiers('К выдаче: ' || r.requester_name || ', ' || amt || ' ֏', r.purpose);
  elsif p_decision = 'reject' then
    update public.cash_requests set status = 'rejected', decided_at = now(), decided_by = who where id = r.id returning * into r;
    perform public._req_log(r.id, auth.uid(), 'admin', 'event', 'rejected', null, null);
    perform public._notify(r.requester_id, false, 'Запрос отклонён', coalesce(nullif(left(trim(coalesce(p_note, '')), 200), ''), r.amount_asked || ' ֏'), null);
    perform public._req_notify_cashiers('Запрос отклонён: ' || r.requester_name, r.amount_asked || ' ֏');
  else
    update public.cash_requests set status = 'waiting', decided_at = now(), decided_by = who, last_reminded_at = now() where id = r.id returning * into r;
    perform public._req_log(r.id, auth.uid(), 'admin', 'event', 'waiting', null, null);
    perform public._notify(r.requester_id, false, 'Запрос: подождите', coalesce(nullif(left(trim(coalesce(p_note, '')), 200), ''), 'Директор попросил подождать.'), null);
    perform public._req_notify_cashiers('Директор: подождать по запросу ' || r.requester_name, r.amount_asked || ' ֏');
  end if;
  if coalesce(trim(p_note), '') <> '' then
    perform public._req_log(r.id, auth.uid(), 'admin', 'text', null, left(trim(p_note), 500), null);
  end if;
  return to_jsonb(r);
end $$;

-- директор сам создаёт выдачу для сотрудника (уже одобрена): кассир получает «к выдаче»
create function public.req_admin_create(p_staff uuid, p_amount int, p_purpose text, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.staff; r public.cash_requests; e text; who text; tid uuid;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  -- p_staff пустой: директор берёт деньги из кассы на своё имя (origin = self), запрос сразу одобрен
  if p_staff is null then
    if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
    who := public._actor_name(auth.uid());
    insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, amount_approved, purpose, status, decided_at, decided_by, last_reminded_at)
    values (null, coalesce(nullif(who, ''), 'Директор'), 'self', p_amount, p_amount, left(trim(p_purpose), 200), 'approved', now(), who, now()) returning * into r;
    perform public._req_log(r.id, auth.uid(), 'admin', 'event', 'boss_created', p_amount::text, null);
    if coalesce(trim(p_note), '') <> '' then
      perform public._req_log(r.id, auth.uid(), 'admin', 'text', null, left(trim(p_note), 500), null);
    end if;
    perform public._req_notify_cashiers('Директор: выдать ' || r.requester_name || ', ' || p_amount || ' ֏', left(trim(p_purpose), 200));
    return to_jsonb(r);
  end if;
  select * into t from public.staff where id = p_staff and status = 'approved' and not is_cashier;
  if t.id is null then return jsonb_build_object('error', 'BAD_RECIPIENT'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  if p_voice is not null then
    e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  who := public._actor_name(auth.uid());
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, amount_approved, purpose, status, decided_at, decided_by, last_reminded_at)
  values (t.id, t.name, 'boss', p_amount, p_amount, left(trim(p_purpose), 200), 'approved', now(), who, now()) returning * into r;
  -- работнику сразу ставится задача: видно, на что выделены деньги; позже директор видит, кто выполнил и сколько потратил
  insert into public.tasks(staff_id, day, title, note, created_by, money)
  values (t.id, current_date, left(trim(p_purpose), 200), nullif(left(trim(coalesce(p_note, '')), 500), ''), auth.uid(), p_amount)
  returning id into tid;
  update public.cash_requests set task_id = tid where id = r.id returning * into r;
  perform public._req_log(r.id, auth.uid(), 'admin', 'event', 'boss_created', p_amount::text, null);
  if coalesce(trim(p_note), '') <> '' then
    perform public._req_log(r.id, auth.uid(), 'admin', 'text', null, left(trim(p_note), 500), null);
  end if;
  if p_voice is not null then
    perform public._req_log(r.id, auth.uid(), 'admin', 'voice', null, null, p_voice);
  end if;
  perform public._req_notify_cashiers('Директор: выдать ' || t.name || ', ' || p_amount || ' ֏', left(trim(p_purpose), 200));
  perform public._notify(t.id, false, 'Директор выделил вам ' || p_amount || ' ֏', left(trim(p_purpose), 200), null);
  return to_jsonb(r);
end $$;

-- 4) кассир выдаёт одобренную сумму: создаётся обычная выдача, работник подтверждает получение в приложении
create function public.req_issue(p_id uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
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
  update public.cash_requests set status = 'paid', paid_at = now(), issue_id = (res->>'id')::uuid where id = r.id returning * into r;
  perform public._req_log(r.id, s.id, 'cashier', 'event', 'paid', r.amount_approved::text, null);
  return to_jsonb(r);
end $$;

-- комментарий в переписке запроса (работник — к своему; кассир и директор — к любому открытому)
create function public.req_say(p_id uuid, p_body text default null, p_voice text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.cash_requests; e text; role text; uid uuid := auth.uid();
begin
  select * into r from public.cash_requests where id = p_id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then role := 'admin';
  else
    s := public._staff();
    if s.is_cashier then
      role := 'cashier';
      e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    elsif r.requester_id = s.id then role := 'worker';
    else return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  if r.status in ('paid','cancelled','rejected') then return jsonb_build_object('error', 'REQ_CLOSED'); end if;
  if coalesce(trim(p_body), '') = '' and p_voice is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if p_voice is not null then
    e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  if coalesce(trim(p_body), '') <> '' then
    perform public._req_log(r.id, uid, role, 'text', null, left(trim(p_body), 500), null);
  end if;
  if p_voice is not null then perform public._req_log(r.id, uid, role, 'voice', null, null, p_voice); end if;
  if role = 'worker' then
    perform public._req_notify_cashiers('Запрос ' || r.requester_name || ': сообщение', left(coalesce(trim(p_body), 'голосовое'), 120));
    if r.status in ('forwarded','waiting') then perform public._notify(null, true, 'Запрос ' || r.requester_name || ': сообщение', left(coalesce(trim(p_body), 'голосовое'), 120), null); end if;
  elsif role = 'cashier' then
    perform public._notify(r.requester_id, false, 'Кассир по запросу', left(coalesce(trim(p_body), 'голосовое'), 120), null);
  else
    perform public._notify(r.requester_id, false, 'Директор по запросу', left(coalesce(trim(p_body), 'голосовое'), 120), null);
    perform public._req_notify_cashiers('Директор по запросу ' || r.requester_name, left(coalesce(trim(p_body), 'голосовое'), 120));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Напоминания директору о нерешённых запросах — каждые 3 часа.
-- «Подождать» (waiting): не напоминаем, пока кассир не напишет ответ после решения директора;
-- как только мяч снова на стороне директора (кассир написал последним) — тоже напоминаем каждые 3 часа.
-- Кассиру про одобренное, но не выданное — каждый час.
create or replace function public.req_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; last_cashier timestamptz; last_admin timestamptz;
begin
  for r in select * from public.cash_requests
            where status in ('forwarded','waiting') and coalesce(last_reminded_at, created_at) < now() - interval '3 hours'
  loop
    if r.status = 'waiting' then
      select max(at) into last_cashier from public.cash_request_log
        where request_id = r.id and actor_role = 'cashier' and kind in ('text','voice');
      select max(at) into last_admin from public.cash_request_log
        where request_id = r.id and actor_role = 'admin';
      -- директор сказал «подождать» и кассир ничего нового не написал — молчим
      if last_cashier is null or last_cashier <= coalesce(last_admin, r.decided_at) then continue; end if;
      perform public._notify(null, true, 'Напоминание: кассир ответил по запросу ⏰', r.requester_name || ', ' || r.amount_asked || ' ֏', null);
    else
      perform public._notify(null, true, 'Напоминание: запрос денег ждёт решения ⏰', r.requester_name || ', ' || r.amount_asked || ' ֏', null);
    end if;
    perform public._req_log(r.id, null, 'system', 'event', 'reminder', null, null);
    update public.cash_requests set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select * from public.cash_requests
            where status = 'approved' and coalesce(last_reminded_at, decided_at) < now() - interval '1 hour'
  loop
    perform public._req_notify_cashiers('Напоминание: выдать ' || r.requester_name || ', ' || r.amount_approved || ' ֏ ⏰', r.purpose);
    update public.cash_requests set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'cash-req-reminders';
    perform cron.schedule('cash-req-reminders', '0 * * * *', 'select public.req_reminders()');
  else
    raise notice 'pg_cron не включён: включите его в Database → Extensions и запустите файл ещё раз';
  end if;
end $$;

-- работник купил за свои и просит вернуть: фото чека или товара обязательно, покупка попадает в «Закупки» (её проверяет ИИ)
create function public.req_reimb(p_amount int, p_what text, p_supplier text, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_device text, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; r public.cash_requests; pid uuid; sh uuid;
begin
  s := public._staff();
  if s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  if s.is_cashier then return jsonb_build_object('error', 'CASHIER_CANNOT'); end if;
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
  if p_voice is not null then
    e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_what), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  insert into public.purchases(staff_id, supplier, lines, amount, photo, lat, lng, acc, device, shift_id, dest, source, status, accepted_at, accept_note)
  values (s.id, coalesce(nullif(trim(p_supplier), ''), 'Куплено за свои'), jsonb_build_array(jsonb_build_object('name', left(trim(p_what), 200), 'qty', 1, 'unit', 'шт')),
          p_amount, p_photo, p_lat, p_lng, p_acc, p_device, sh, 'warehouse', 'shop', 'accepted', now(), 'Куплено за свои, возврат через кассу')
  returning id into pid;
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose, kind, purchase_id, photo)
  values (s.id, s.name, 'worker', p_amount, left('Возврат за покупку: ' || trim(p_what), 200), 'reimb', pid, p_photo) returning * into r;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'created', p_amount::text, null);
  perform public._req_log(r.id, s.id, 'worker', 'photo', null, nullif(trim(coalesce(p_supplier, '')), ''), p_photo);
  if p_voice is not null then perform public._req_log(r.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  perform public._req_notify_cashiers('Купил за свои: ' || s.name || ', ' || p_amount || ' ֏', left(trim(p_what), 200));
  return to_jsonb(r);
end $$;
revoke all on function public.req_reimb from public, anon;
grant execute on function public.req_reimb to authenticated;

-- кассир сам предлагает выдачу (сотруднику или на нужды офиса): запрос сразу уходит директору, без его одобрения выдать нельзя
create function public.req_cashier_create(p_staff uuid, p_amount int, p_purpose text, p_note text default null, p_device text default null, p_boss boolean default false, p_cat text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; t public.staff; e text; r public.cash_requests; nm text;
begin
  s := public._staff();
  if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  if p_staff is null then
    -- получатель без приложения: подтверждать некому, выдача идёт так же через одобрение директора
    nm := case when coalesce(p_boss, false) then 'Директор'
               when p_cat = 'labor' then 'Рабочие (подённая работа)'
               when p_cat = 'machine' then 'Машины и механизмы'
               when p_cat = 'crew' then 'Строительная бригада'
               else 'Офис' end;
  else
    select * into t from public.staff where id = p_staff and status = 'approved';
    if t.id is null or t.id = s.id then return jsonb_build_object('error', 'BAD_RECIPIENT'); end if;
    nm := t.name;
  end if;
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose, status, forwarded_at, last_reminded_at)
  values (p_staff, nm, 'cashier', p_amount, left(trim(p_purpose), 200), 'forwarded', now(), now()) returning * into r;
  perform public._req_log(r.id, s.id, 'cashier', 'event', 'cashier_created', p_amount::text, null);
  if coalesce(trim(p_note), '') <> '' then
    perform public._req_log(r.id, s.id, 'cashier', 'text', null, left(trim(p_note), 500), null);
  end if;
  perform public._notify(null, true, 'Кассир просит выдать: ' || nm || ', ' || p_amount || ' ֏', left(trim(p_purpose), 200), null);
  return to_jsonb(r);
end $$;
revoke all on function public.req_cashier_create from public, anon;
grant execute on function public.req_cashier_create to authenticated;

-- ожидаемые (предстоящие) приходы: наличными и на банк. В остаток кассы не входят.
-- Наличный приход при получении превращается в обычное пополнение кассы; банковский просто закрывается.
create table if not exists public.cash_expected(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('cash','bank')),
  amount int not null check (amount > 0 and amount <= 100000000),
  source text not null,
  due date,
  by_name text,
  status text not null default 'open' check (status in ('open','received','cancelled')),
  closed_at timestamptz,
  closed_by text
);
-- Сколько ждали изначально (amount уменьшается по мере частичных приходов) и журнал поступлений по каждому ожидаемому приходу.
alter table public.cash_expected add column if not exists amount_total int;
update public.cash_expected set amount_total = amount where amount_total is null;
create table if not exists public.cash_expected_log(
  id bigserial primary key,
  exp_id uuid not null references public.cash_expected(id) on delete cascade,
  at timestamptz not null default now(),
  amount int not null check (amount > 0),
  by_name text
);
create index if not exists cash_expected_log_exp on public.cash_expected_log(exp_id, at);
alter table public.cash_expected_log enable row level security;
do $$ begin
  drop policy if exists cexpl_read on public.cash_expected_log;
  create policy cexpl_read on public.cash_expected_log for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
end $$;
alter table public.cash_expected enable row level security;
do $$ begin
  drop policy if exists cexp_read on public.cash_expected;
  create policy cexp_read on public.cash_expected for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
end $$;

create function public.exp_add(p_kind text, p_amount int, p_source text, p_due date default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  if p_kind not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_source), '') = '' then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name) values (p_kind, p_amount, p_amount, left(trim(p_source), 200), p_due, who) returning * into x;
  return to_jsonb(x);
end $$;

-- p_amount: пришла только часть — она вносится в кассу (для наличных), остаток продолжает ожидаться
create function public.exp_close(p_id uuid, p_received boolean, p_device text default null, p_amount int default null)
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
revoke all on function public.exp_add, public.exp_close from public, anon;
grant execute on function public.exp_add, public.exp_close to authenticated;

-- Работник взял заказ и договорился о цене → это сразу ожидаемый приход (видят кассир и директор).
-- Сумма в драмах; если работник указал доллары, пересчёт по курсу из настроек (config.usd_rate), исходная сумма остаётся в тексте.
-- По желанию: фото и место (можно добавить сразу или позже).
alter table public.cash_expected add column if not exists staff_id uuid references public.staff(id) on delete set null;
alter table public.cash_expected add column if not exists photo text;
alter table public.cash_expected add column if not exists lat double precision;
alter table public.cash_expected add column if not exists lng double precision;
alter table public.config add column if not exists usd_rate numeric;

drop function if exists public.exp_worker_add(numeric, text, text, text, date);
drop function if exists public.exp_my();

create or replace function public.exp_worker_add(p_amount numeric, p_cur text, p_what text, p_kind text default 'cash', p_due date default null,
  p_photo text default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected; amt int; rate numeric; src text; e text;
begin
  s := public._staff();
  if p_kind not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_what), '') = '' then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  if p_photo is not null then e := public._own_upload(p_photo); if e is not null then return jsonb_build_object('error', e); end if; end if;
  src := left(trim(p_what), 170);
  if p_cur = 'USD' then
    select usd_rate into rate from public.config where id = 1;
    if rate is null or rate <= 0 then return jsonb_build_object('error', 'NO_RATE'); end if;
    amt := round(p_amount * rate);
    src := src || ' · ' || trim(to_char(p_amount, 'FM999999990.##'), '.') || ' $';
  else amt := round(p_amount);
  end if;
  if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if exists(select 1 from public.cash_expected where staff_id = s.id and status = 'open' and amount_total = amt and source = src and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, photo, lat, lng)
    values (p_kind, amt, amt, src, p_due, s.name, s.id, p_photo, p_lat, p_lng) returning * into x;
  perform public._notify(null, true, 'Նոր պատվեր՝ ' || amt || ' ֏', s.name || ' · ' || src, null);
  perform public._req_notify_cashiers('Նոր սպասվող մուտք՝ ' || amt || ' ֏', s.name || ' · ' || src);
  return jsonb_build_object('id', x.id, 'amount', x.amount);
end $$;

-- добавить фото или место к своему заказу позже
create or replace function public.exp_worker_update(p_id uuid, p_photo text default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text;
begin
  s := public._staff();
  if p_photo is not null then e := public._own_upload(p_photo); if e is not null then return jsonb_build_object('error', e); end if; end if;
  update public.cash_expected set photo = coalesce(p_photo, photo), lat = coalesce(p_lat, lat), lng = coalesce(p_lng, lng)
   where id = p_id and staff_id = s.id and status <> 'cancelled';
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- свои заказы работника: только суммы и статус, без заметок кассира и директора
create or replace function public.exp_my()
returns table(id uuid, created_at timestamptz, kind text, amount int, amount_total int, source text, status text, due date, photo text, lat double precision, lng double precision)
language sql stable security definer set search_path = public as $$
  select e.id, e.created_at, e.kind, e.amount, coalesce(e.amount_total, e.amount), e.source, e.status, e.due, e.photo, e.lat, e.lng
    from public.cash_expected e where e.staff_id = auth.uid() and e.created_at > now() - interval '90 days'
   order by e.created_at desc limit 100
$$;

-- работник ошибся — может убрать свой заказ, пока по нему ничего не получено
create or replace function public.exp_worker_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected;
begin
  s := public._staff();
  select * into x from public.cash_expected where id = p_id and staff_id = s.id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.amount <> coalesce(x.amount_total, x.amount) then return jsonb_build_object('error', 'HAS_PAYMENTS'); end if;
  update public.cash_expected set status = 'cancelled', closed_at = now(), closed_by = s.name where id = x.id;
  perform public._notify(null, true, 'Պատվերը չեղարկվել է՝ ' || x.amount || ' ֏', s.name || ' · ' || x.source, null);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.exp_worker_add, public.exp_worker_update, public.exp_my, public.exp_worker_cancel from public, anon;
grant execute on function public.exp_worker_add, public.exp_worker_update, public.exp_my, public.exp_worker_cancel to authenticated;


revoke all on function public.req_create, public.req_cancel, public.req_forward, public.req_decide, public.req_issue,
  public.req_say, public.req_admin_create from public, anon;
grant execute on function public.req_create, public.req_cancel, public.req_forward, public.req_decide, public.req_issue,
  public.req_say, public.req_admin_create to authenticated;
revoke all on function public._req_log, public._req_notify_cashiers, public.req_reminders from public, anon, authenticated;

-- ===================================================================
-- >>> migration_simplify.sql
-- ===================================================================
-- Упрощение приложения работника: фото при выполнении задачи и заказа больше не обязательны.
-- Запускать после schema.sql (можно повторно).

create or replace function public.ticket_step(p_id uuid, p_step text, p_lat double precision, p_lng double precision,
  p_mocked boolean, p_device text, p_price int default null, p_work text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tickets; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.tickets where id = p_id and staff_id = s.id;
  if r.id is null then return jsonb_build_object('error','NOT_YOUR_TICKET'); end if;
  if p_step = 'enroute' and r.status = 'assigned' then
    update public.tickets set status = 'enroute', enroute_at = now(), enroute_lat = p_lat, enroute_lng = p_lng where id = p_id returning * into r;
  elsif p_step = 'onsite' and r.status = 'enroute' then
    update public.tickets set status = 'onsite', onsite_at = now(), onsite_lat = p_lat, onsite_lng = p_lng,
           onsite_dist = public.dist_m(p_lat, p_lng, lat, lng) where id = p_id returning * into r;
  elsif p_step = 'done' and r.status = 'onsite' then
    -- фото до/после больше не обязательны: их можно приложить по желанию
    if coalesce(p_price,0) <= 0 then return jsonb_build_object('error','NEED_PRICE'); end if;
    if exists(select 1 from public.purchases where ticket_id = p_id and status = 'bought') then
      return jsonb_build_object('error','PURCHASE_NOT_DELIVERED');
    end if;
    update public.tickets set status = 'done', done_at = now(), done_lat = p_lat, done_lng = p_lng,
           done_dist = public.dist_m(p_lat, p_lng, lat, lng), price = p_price, work = p_work where id = p_id returning * into r;
  else
    return jsonb_build_object('error','WRONG_STEP');
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.complete_task(p_id uuid, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_device text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; t public.tasks; e text; sh uuid; pname text;
begin
  s := public._staff();
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  if p_photo is not null then
    e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  if sh is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  select * into t from public.tasks where id = p_id and staff_id = s.id for update;
  if t.id is null or t.status <> 'new' then return jsonb_build_object('error','CANNOT_COMPLETE'); end if;
  select name into pname from public.places where id = t.place_id;
  update public.tasks set status = 'done', done_at = now(), done_photo = p_photo, done_lat = p_lat, done_lng = p_lng,
         done_dist = public.dist_m(p_lat, p_lng, t.lat, t.lng), done_note = nullif(trim(p_note),'')
   where id = t.id returning * into t;
  if p_photo is not null then
    insert into public.work_photos(staff_id, path, kind, object, note, shift_id, lat, lng, acc, device)
    values (s.id, p_photo, 'after', coalesce(pname, t.title), coalesce(nullif(trim(p_note),''), t.title), sh, p_lat, p_lng, p_acc, p_device);
  end if;
  return to_jsonb(t);
end $$;

-- ===================================================================
-- >>> migration_recurring.sql
-- ===================================================================
-- Повторяющиеся задачи (для кассира, бухгалтера и т.п.): шаблон «каждый месяц такого-то числа».
-- Задача сама появляется у исполнителя за несколько дней до срока; исполнитель может перенести срок —
-- директору приходит простое уведомление. В админке такие задачи видны, только когда по ним есть вопрос,
-- они выполнены или просрочены.
-- Запускать после migration_requests.sql. Можно запускать повторно.

create table if not exists public.task_templates(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  title text not null,
  note text,
  days int[] not null,                 -- числа месяца: {1,10,20}; 29–31 в коротком месяце = последний день
  lead_days int not null default 3 check (lead_days between 0 and 15),  -- за сколько дней до срока показать задачу
  active boolean not null default true
);
alter table public.task_templates enable row level security;
do $$ begin
  drop policy if exists ttpl_admin on public.task_templates;
  create policy ttpl_admin on public.task_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());
  drop policy if exists ttpl_read on public.task_templates;
  create policy ttpl_read on public.task_templates for select to authenticated using (staff_id = auth.uid());
end $$;

alter table public.tasks add column if not exists tpl_id uuid references public.task_templates(id) on delete set null;
alter table public.tasks add column if not exists due_moved_from date;   -- первоначальный срок, если исполнитель перенёс
create index if not exists tasks_tpl on public.tasks(tpl_id, due);

do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('tpl_generate','task_move_due') loop
    execute 'drop function ' || r.sig || ' cascade';
  end loop;
end $$;

-- создаёт задачи по шаблонам на этот и следующий месяц, когда до срока осталось не больше lead_days
create function public.tpl_generate() returns int
language plpgsql security definer set search_path = public as $$
declare t record; d int; m date; dd date; n int := 0; tid uuid;
        today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  for t in select tp.* from public.task_templates tp join public.staff s on s.id = tp.staff_id
            where tp.active and s.status = 'approved' loop
    foreach d in array t.days loop
      for m in select generate_series(date_trunc('month', today)::date, (date_trunc('month', today) + interval '1 month')::date, interval '1 month')::date loop
        dd := least(m + (greatest(least(d, 31), 1) - 1), (m + interval '1 month' - interval '1 day')::date);
        if dd >= today and dd - today <= t.lead_days
           and not exists(select 1 from public.tasks x where x.tpl_id = t.id and coalesce(x.due_moved_from, x.due) = dd) then
          insert into public.tasks(staff_id, day, due, title, note, tpl_id)
          values (t.staff_id, dd, dd, t.title, t.note, t.id) returning id into tid;
          perform public._notify(t.staff_id, false, 'Регулярная задача до ' || to_char(dd, 'DD.MM'), t.title, tid);
          n := n + 1;
        end if;
      end loop;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.tpl_generate() from public, anon;
grant execute on function public.tpl_generate() to authenticated;

-- в последний день срока, если регулярная задача ещё не сделана, директору уходит одно уведомление
alter table public.tasks add column if not exists due_alert_on date;
create or replace function public.tpl_due_alerts() returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0; today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  for t in select x.*, s.name as sname from public.tasks x join public.staff s on s.id = x.staff_id
            where x.tpl_id is not null and x.status = 'new' and x.archived_at is null and x.due = today
              and (x.due_alert_on is null or x.due_alert_on < today) loop
    perform public._notify(null, true, 'Срок сегодня, не выполнено ⏰', t.sname || ': ' || t.title, t.id);
    update public.tasks set due_alert_on = today where id = t.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.tpl_due_alerts() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'task-recurring-due';
    perform cron.schedule('task-recurring-due', '0 12 * * *', 'select public.tpl_due_alerts()');  -- 16:00 по Еревану
  end if;
end $$;

-- исполнитель переносит срок регулярной задачи (выходной, праздник): директору — простое уведомление
create function public.task_move_due(p_id uuid, p_due date, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; t public.tasks; old date;
        today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  s := public._staff();
  if s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  select * into t from public.tasks where id = p_id and (staff_id = s.id or staff2_id = s.id) and status = 'new' for update;
  if t.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if t.tpl_id is null then return jsonb_build_object('error', 'NOT_RECURRING'); end if;
  if p_due is null or p_due < today or p_due > today + 45 then return jsonb_build_object('error', 'BAD_DATE'); end if;
  old := t.due;
  if old = p_due then return to_jsonb(t); end if;
  update public.tasks set due = p_due, day = p_due, due_moved_from = coalesce(due_moved_from, old), overdue_remind_on = null, due_alert_on = null
   where id = t.id returning * into t;
  perform public._notify(null, true, s.name || ' перенёс(ла) срок: ' || to_char(old, 'DD.MM') || ' → ' || to_char(p_due, 'DD.MM'),
                         t.title || case when coalesce(trim(p_reason), '') <> '' then ' — ' || left(trim(p_reason), 200) else '' end, t.id);
  return to_jsonb(t);
end $$;
revoke all on function public.task_move_due from public, anon;
grant execute on function public.task_move_due to authenticated;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'task-recurring';
    perform cron.schedule('task-recurring', '15 3 * * *', 'select public.tpl_generate()');
  end if;
end $$;

-- ---------- Запуск кассы с прошлой даты ----------
-- config.cash_backfill_from: пока задано, кассир может вносить приход и расход задним числом (не раньше этой даты).
-- Такие записи помечены «Внесено задним числом» и сразу видны директору. Выключить: update config set cash_backfill_from = null.
alter table public.config add column if not exists cash_backfill_from date;
alter table public.cash_ledger add column if not exists backfilled boolean not null default false;
-- записи, аннулированные при «начать кассу заново», скрыты от кассира и сотрудников (директор видит их в журнале)
alter table public.cash_ledger add column if not exists hidden boolean not null default false;
do $$ begin
  drop policy if exists cash_read on public.cash_ledger;
  create policy cash_read on public.cash_ledger for select to authenticated
    using (public.is_admin()
           or (not hidden and (staff_id = auth.uid()
               or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'))));
end $$;

do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('cash_backfill','cash_start','backfill_decide') loop
    execute 'drop function ' || r.sig || ' cascade';
  end loop;
end $$;

-- запись задним числом сначала ждёт подтверждения директора и только потом попадает в кассу
create table if not exists public.cash_backfill_req(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  op_date date not null,
  kind text not null check (kind in ('topup','issue')),
  amount int not null check (amount > 0 and amount <= 100000000),
  who text,
  purpose text not null,
  cashier_id uuid references public.staff(id) on delete set null,
  by_name text,
  status text not null default 'wait' check (status in ('wait','ok','no')),
  decided_at timestamptz,
  decided_by text,
  ledger_id uuid
);
alter table public.cash_backfill_req add column if not exists amount_asked int;   -- сколько вписал кассир, если директор изменил сумму
alter table public.cash_backfill_req add column if not exists decide_note text;   -- комментарий директора
alter table public.cash_backfill_req enable row level security;
do $$ begin
  drop policy if exists cbf_read on public.cash_backfill_req;
  create policy cbf_read on public.cash_backfill_req for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
end $$;

create function public.cash_backfill(p_kind text, p_amount int, p_date date, p_purpose text, p_who text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; c public.config; x public.cash_backfill_req;
        today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  s := public._staff();
  if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  select * into c from public.config where id = 1;
  if c.cash_backfill_from is null then return jsonb_build_object('error', 'BACKFILL_OFF'); end if;
  if p_date is null or p_date < c.cash_backfill_from or p_date > today then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_kind not in ('topup','issue') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  insert into public.cash_backfill_req(op_date, kind, amount, who, purpose, cashier_id, by_name)
  values (p_date, p_kind, p_amount, nullif(left(trim(coalesce(p_who, '')), 100), ''), left(trim(p_purpose), 200), s.id, s.name)
  returning * into x;
  perform public._notify(null, true, case when p_kind = 'topup' then 'Подтвердите приход за ' else 'Подтвердите расход за ' end || to_char(p_date, 'DD.MM') || ': ' || p_amount || ' ֏',
                         s.name || ': ' || left(trim(p_purpose), 200) || coalesce(' · ' || x.who, ''), null);
  return to_jsonb(x);
end $$;
revoke all on function public.cash_backfill from public, anon;
grant execute on function public.cash_backfill to authenticated;

create function public.backfill_decide(p_id uuid, p_ok boolean, p_amount int default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.cash_backfill_req; l public.cash_ledger; actor text; amt int; nt text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  actor := public._actor_name(auth.uid());
  select * into x from public.cash_backfill_req where id = p_id and status = 'wait' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  amt := coalesce(p_amount, x.amount); nt := nullif(left(trim(coalesce(p_note, '')), 300), '');
  if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_ok then
    insert into public.cash_ledger(at, kind, amount, staff_name, cashier_id, by_name, purpose, note, status, confirmed_at, backfilled)
    values ((x.op_date::text || ' 12:00')::timestamp at time zone 'Asia/Yerevan', x.kind, amt, x.who, x.cashier_id, x.by_name, x.purpose,
            'Внесено задним числом', 'confirmed', now(), true)
    returning * into l;
  end if;
  update public.cash_backfill_req set status = case when p_ok then 'ok' else 'no' end, decided_at = now(), decided_by = actor, ledger_id = l.id, decide_note = nt,
         amount_asked = case when p_ok and amt <> amount then amount else amount_asked end, amount = case when p_ok then amt else amount end
   where id = x.id returning * into x;
  if x.cashier_id is not null then
    perform public._notify(x.cashier_id, false, case when p_ok then 'Директор подтвердил запись за ' else 'Директор отклонил запись за ' end || to_char(x.op_date, 'DD.MM'),
                           x.amount || ' ֏ · ' || x.purpose || coalesce(' — ' || nt, ''), null);
  end if;
  return to_jsonb(x);
end $$;
revoke all on function public.backfill_decide from public, anon;
grant execute on function public.backfill_decide to authenticated;

-- Начать кассу заново с даты и остатка. Старые записи не удаляются, а аннулируются (их видно в журнале).
-- Запускается только вручную из SQL-редактора: select public.cash_start('2026-11-24', -120670);
create function public.cash_start(p_date date, p_balance int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.cash_ledger set voided_at = now(), void_reason = 'Касса начата заново с ' || to_char(p_date, 'DD.MM.YYYY'), void_by = 'Система'
   where voided_at is null;
  get diagnostics n = row_count;
  update public.cash_ledger set hidden = true where voided_at is not null and not hidden;
  delete from public.cash_backfill_req;   -- пробные записи задним числом начинаются с чистого листа
  if p_balance <> 0 then
    insert into public.cash_ledger(at, kind, amount, by_name, purpose, note, status, confirmed_at, backfilled)
    values ((p_date::text || ' 00:01')::timestamp at time zone 'Asia/Yerevan', case when p_balance > 0 then 'topup' else 'issue' end, abs(p_balance),
            'Система', 'Начальный остаток на ' || to_char(p_date, 'DD.MM.YYYY'), 'Начальный остаток', 'confirmed', now(), true);
  end if;
  update public.config set cash_backfill_from = p_date where id = 1;
  return jsonb_build_object('voided', n, 'balance', public._cash_bal());
end $$;
revoke all on function public.cash_start from public, anon, authenticated;

-- Топливо деньгами: ставка в драмах на 100 км, задаёт администратор в карточке сотрудника.
alter table public.staff add column if not exists fuel_rate int check (fuel_rate is null or (fuel_rate >= 0 and fuel_rate <= 100000));

-- Незакрытый рабочий день офисного сотрудника закрывается сам в 21:00 по Еревану (end_device = 'auto').
-- Выездных не трогаем: у них в конце дня вводится одометр.
create or replace function public.shifts_autoclose() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.shifts sh set end_at = now(), end_device = 'auto'
   where sh.end_at is null and exists(select 1 from public.staff s where s.id = sh.staff_id and s.kind = 'office');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.shifts_autoclose from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shifts-autoclose';
    perform cron.schedule('shifts-autoclose', '0 17 * * *', 'select public.shifts_autoclose()');  -- 21:00 по Еревану
  end if;
end $$;

-- Живое обновление экранов кассы: изменения этих таблиц рассылаются открытым страницам (с учётом прав доступа).
do $$ declare t text; begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['cash_ledger','cash_requests','cash_expected','cash_backfill_req'] loop
      if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Сводка директору уведомлением два раза в день: 10:00 и 18:00 по Еревану.
create or replace function public.admin_digest() returns void
language plpgsql security definer set search_path = public as $$
declare bal bigint; nw int; sw bigint; np int; sp bigint; onw int; tot int; absn int; topen int; tover int; trep int; hh text; t0 timestamptz;
begin
  t0 := date_trunc('day', now() at time zone 'Asia/Yerevan') at time zone 'Asia/Yerevan';
  hh := to_char(now() at time zone 'Asia/Yerevan', 'HH24:MI');
  bal := public._cash_bal();
  select count(*), coalesce(sum(amount_asked), 0) into nw, sw from public.cash_requests where status in ('new', 'forwarded', 'waiting');
  select count(*), coalesce(sum(coalesce(amount_approved, amount_asked)), 0) into np, sp from public.cash_requests where status = 'approved';
  select count(*) into tot from public.staff where status = 'approved';
  select count(distinct sh.staff_id) into onw from public.shifts sh join public.staff s on s.id = sh.staff_id and s.status = 'approved' where sh.start_at >= t0 and sh.end_at is null;
  select count(*) into absn from public.staff s where s.status = 'approved' and not exists(select 1 from public.shifts sh where sh.staff_id = s.id and sh.start_at >= t0);
  select count(*) filter (where status = 'new'), count(*) filter (where status = 'new' and due is not null and due < (now() at time zone 'Asia/Yerevan')::date), count(*) filter (where status = 'report')
    into topen, tover, trep from public.tasks where archived_at is null and status in ('new', 'report');
  perform public._notify(null, true,
    'Ամփոփում՝ ' || hh,
    'Դրամարկղ՝ ' || replace(to_char(bal, 'FM999,999,999,990'), ',', ' ') || ' ֏ · Հայտեր՝ ' || nw || ' (' || replace(to_char(sw, 'FM999,999,999,990'), ',', ' ') || ' ֏), տրամադրման ենթակա՝ ' || np || ' (' || replace(to_char(sp, 'FM999,999,999,990'), ',', ' ') || ' ֏)' || E'\n' ||
    'Աշխատանքի են՝ ' || onw || ' / ' || tot || ', չեն նշվել՝ ' || absn || E'\n' ||
    'Առաջադրանքներ՝ ընթացքում ' || topen || ', ժամկետանց ' || tover || ', ստուգման սպասող ' || trep, null);
end $$;
revoke all on function public.admin_digest() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('admin-digest-am', 'admin-digest-pm');
    perform cron.schedule('admin-digest-am', '0 6 * * *', 'select public.admin_digest()');    -- 10:00 по Еревану
    perform cron.schedule('admin-digest-pm', '0 14 * * *', 'select public.admin_digest()');   -- 18:00 по Еревану
  end if;
end $$;

-- Цена топлива (драм за литр, для метана — за килограмм): по ней и расходу машины считается стоимость километра.
alter table public.config add column if not exists price_petrol int;
alter table public.config add column if not exists price_lpg int;
alter table public.config add column if not exists price_gas int;
alter table public.config add column if not exists price_diesel int;

-- Напоминание сотруднику закрыть рабочий день: через 15 минут после конца рабочего дня и потом раз в час, до 23:00 по Еревану.
alter table public.shifts add column if not exists end_reminded_at timestamptz;
create or replace function public.shift_close_remind() returns int
language plpgsql security definer set search_path = public as $$
declare c public.config; nowy timestamp; endt time; n int := 0; r record;
begin
  select * into c from public.config where id = 1;
  nowy := now() at time zone 'Asia/Yerevan';
  if extract(dow from nowy) = 0 then return 0; end if;                      -- воскресенье
  endt := case when extract(dow from nowy) = 6 then coalesce(c.sat_end, '17:00') else coalesce(c.work_end, '18:30') end;
  if nowy::time < endt + interval '15 minutes' or nowy::time >= time '23:00' then return 0; end if;
  for r in select sh.id, sh.staff_id from public.shifts sh join public.staff s on s.id = sh.staff_id and s.status = 'approved'
            where sh.end_at is null and sh.start_at >= (date_trunc('day', nowy) at time zone 'Asia/Yerevan')
              and (sh.end_reminded_at is null or sh.end_reminded_at < now() - interval '55 minutes')
  loop
    perform public._notify(r.staff_id, false, 'Ավարտեք աշխատանքային օրը', 'Աշխատանքային օրն ավարտվել է, բայց հավելվածում այն դեռ բաց է։ Բացեք հավելվածը և սեղմեք «Ավարտել օրը»։ Ավտովազքի ծախսը փոխհատուցման ենթակա չէ, եթե չեն պահպանվել օրվա սկիզբի և ավարտի նշումները։', null);
    update public.shifts set end_reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.shift_close_remind() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shift-close-remind';
    perform cron.schedule('shift-close-remind', '*/15 * * * *', 'select public.shift_close_remind()');
  end if;
end $$;

-- ===================================================================
-- >>> migration_appeals.sql
-- ===================================================================
-- Обращения к директору: «Проблема» (сообщить) или «На согласование» (чертёж, решение — одобрить или отклонить).
-- Видят только автор-работник и администраторы (директор). Кассир и офис не видят. Можно запускать повторно.

create table if not exists public.appeals(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  staff_name text,
  kind text not null check (kind in ('problem','approve')),
  body text,
  task_id uuid references public.tasks(id) on delete set null,
  status text not null default 'new' check (status in ('new','seen','approved','rejected','changes','noted')),
  seen_at timestamptz,
  decided_at timestamptz,
  decided_by text,
  last_reminded_at timestamptz
);
create index if not exists appeals_status on public.appeals(status, created_at desc);
create index if not exists appeals_staff on public.appeals(staff_id, created_at desc);

create table if not exists public.appeal_log(
  id bigserial primary key,
  appeal_id uuid not null references public.appeals(id) on delete cascade,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text,
  actor_role text not null default 'system' check (actor_role in ('worker','admin','system')),
  kind text not null default 'event' check (kind in ('event','text','voice','photo','file')),
  code text,
  body text,
  path text
);
create index if not exists appeal_log_appeal on public.appeal_log(appeal_id, at);

alter table public.appeals enable row level security;
alter table public.appeal_log enable row level security;
do $$ begin
  drop policy if exists appeals_read on public.appeals;
  create policy appeals_read on public.appeals for select to authenticated
    using (staff_id = (select auth.uid()) or (select public.is_admin()));
  drop policy if exists appeal_log_read on public.appeal_log;
  create policy appeal_log_read on public.appeal_log for select to authenticated
    using (exists(select 1 from public.appeals a where a.id = appeal_log.appeal_id
                   and (a.staff_id = (select auth.uid()) or (select public.is_admin()))));
  -- фото, файлы и голосовые из обращения читают автор и директор
  drop policy if exists photos_read_appeal on storage.objects;
  create policy photos_read_appeal on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(
      select 1 from public.appeal_log l join public.appeals a on a.id = l.appeal_id
       where l.path = storage.objects.name and (a.staff_id = (select auth.uid()) or (select public.is_admin()))));
end $$;

-- файл загружен этим же пользователем недавно (не чужой и не старый)
create or replace function public._own_upload(p_path text) returns text
language plpgsql security definer set search_path = public, storage as $$
declare c timestamptz;
begin
  if p_path is null then return null; end if;
  select created_at into c from storage.objects where bucket_id = 'photos' and name = p_path and owner_id = auth.uid()::text;
  if c is null then return 'FILE_NOT_FOUND'; end if;
  if c < now() - interval '12 hours' then return 'FILE_TOO_OLD'; end if;
  return null;
end $$;

create or replace function public._appeal_log(p_appeal uuid, p_uid uuid, p_role text, p_kind text, p_code text, p_body text, p_path text)
returns void language sql security definer set search_path = public as $$
  insert into public.appeal_log(appeal_id, actor_id, actor_name, actor_role, kind, code, body, path)
  values (p_appeal, p_uid, case when p_uid is null then 'Система' else public._actor_name(p_uid) end, p_role, p_kind, p_code, p_body, p_path)
$$;

-- вложения: [{"path": "...", "name": "чертёж.pdf", "kind": "photo"|"file"}]
create or replace function public._appeal_files(p_appeal uuid, p_uid uuid, p_role text, p_files jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare f jsonb; e text; k text;
begin
  for f in select * from jsonb_array_elements(coalesce(p_files, '[]'::jsonb)) loop
    e := public._own_upload(f->>'path'); if e is not null then return e; end if;
    k := case when f->>'kind' = 'photo' then 'photo' else 'file' end;
    perform public._appeal_log(p_appeal, p_uid, p_role, k, left(coalesce(nullif(trim(f->>'name'), ''), 'файл'), 200), null, f->>'path');
  end loop;
  return null;
end $$;

-- работник: новое обращение
create or replace function public.appeal_create(p_kind text, p_body text, p_files jsonb default '[]'::jsonb, p_voice text default null, p_task uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; a public.appeals; e text; n int;
begin
  s := public._staff();
  if p_kind not in ('problem','approve') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  n := jsonb_array_length(coalesce(p_files, '[]'::jsonb));
  if coalesce(trim(p_body), '') = '' and p_voice is null and n = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  if n > 10 then return jsonb_build_object('error', 'TOO_MANY_FILES'); end if;
  e := public._own_upload(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  if p_task is not null and not exists(select 1 from public.tasks where id = p_task and staff_id = s.id) then p_task := null; end if;
  insert into public.appeals(staff_id, staff_name, kind, body, task_id, last_reminded_at)
    values (s.id, s.name, p_kind, nullif(left(trim(coalesce(p_body, '')), 2000), ''), p_task, now()) returning * into a;
  perform public._appeal_log(a.id, s.id, 'worker', 'event', 'created', null, null);
  if a.body is not null then perform public._appeal_log(a.id, s.id, 'worker', 'text', null, a.body, null); end if;
  if p_voice is not null then perform public._appeal_log(a.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  e := public._appeal_files(a.id, s.id, 'worker', p_files);
  if e is not null then raise exception '%', e; end if;
  perform public._notify(null, true,
    case when p_kind = 'approve' then 'На согласование 📐' else 'Проблема от сотрудника ⚠️' end,
    s.name || ': ' || coalesce(left(a.body, 120), case when n > 0 then 'вложения: ' || n else 'голосовое' end), null);
  return jsonb_build_object('id', a.id);
end $$;

-- директор открыл обращение
create or replace function public.appeal_seen(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  update public.appeals set status = 'seen', seen_at = now() where id = p_id and status = 'new';
  if found then perform public._appeal_log(p_id, auth.uid(), 'admin', 'event', 'seen', null, null); end if;
  return jsonb_build_object('ok', true);
end $$;

-- директор: решение. На согласование: approved / rejected / changes. Проблема: noted.
create or replace function public.appeal_decide(p_id uuid, p_decision text, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.appeals; e text; who text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into a from public.appeals where id = p_id for update;
  if a.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if (a.kind = 'approve' and p_decision not in ('approved','rejected','changes'))
     or (a.kind = 'problem' and p_decision <> 'noted') then return jsonb_build_object('error', 'BAD_DECISION'); end if;
  e := public._own_upload(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  who := public._actor_name(auth.uid());
  update public.appeals set status = p_decision, decided_at = now(), decided_by = who, seen_at = coalesce(seen_at, now()), last_reminded_at = now()
   where id = a.id;
  perform public._appeal_log(a.id, auth.uid(), 'admin', 'event', p_decision, null, null);
  if coalesce(trim(p_note), '') <> '' then perform public._appeal_log(a.id, auth.uid(), 'admin', 'text', null, left(trim(p_note), 1000), null); end if;
  if p_voice is not null then perform public._appeal_log(a.id, auth.uid(), 'admin', 'voice', null, null, p_voice); end if;
  perform public._notify(a.staff_id, false,
    case p_decision when 'approved' then 'Տնօրենը հաստատեց ✅' when 'rejected' then 'Տնօրենը մերժեց'
                    when 'changes' then 'Տնօրենը ուղղումներ է խնդրում ✏️' else 'Տնօրենը տեղեկացավ ձեր խնդրի մասին' end,
    coalesce(nullif(left(trim(p_note), 120), ''), left(coalesce(a.body, 'Դիմում'), 100)), null);
  return jsonb_build_object('ok', true);
end $$;

-- сообщение в переписке (обе стороны), можно с файлами и голосом
create or replace function public.appeal_say(p_id uuid, p_body text default null, p_voice text default null, p_files jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.appeals; s public.staff; role text; uid uuid := auth.uid(); e text; n int;
begin
  select * into a from public.appeals where id = p_id for update;
  if a.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then role := 'admin';
  else
    s := public._staff();
    if a.staff_id <> s.id then return jsonb_build_object('error', 'FORBIDDEN'); end if;
    role := 'worker';
  end if;
  n := jsonb_array_length(coalesce(p_files, '[]'::jsonb));
  if coalesce(trim(p_body), '') = '' and p_voice is null and n = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  if n > 10 then return jsonb_build_object('error', 'TOO_MANY_FILES'); end if;
  e := public._own_upload(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  if coalesce(trim(p_body), '') <> '' then perform public._appeal_log(a.id, uid, role, 'text', null, left(trim(p_body), 1000), null); end if;
  if p_voice is not null then perform public._appeal_log(a.id, uid, role, 'voice', null, null, p_voice); end if;
  e := public._appeal_files(a.id, uid, role, p_files);
  if e is not null then raise exception '%', e; end if;
  if role = 'worker' then
    -- директор просил правки, работник прислал исправленное — снова ждёт решения
    if a.status = 'changes' then
      update public.appeals set status = 'new', last_reminded_at = now() where id = a.id;
      perform public._appeal_log(a.id, uid, 'worker', 'event', 'resubmitted', null, null);
    end if;
    perform public._notify(null, true, 'Обращение: ответ сотрудника 💬',
      a.staff_name || ': ' || coalesce(nullif(left(trim(p_body), 120), ''), case when n > 0 then 'вложения: ' || n else 'голосовое' end), null);
  else
    perform public._notify(a.staff_id, false, 'Տնօրենի պատասխանը 💬',
      coalesce(nullif(left(trim(p_body), 120), ''), case when n > 0 then 'ֆայլ' else 'ձայնային հաղորդագրություն' end), null);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- напоминание директору: нерешённые обращения — раз в 3 часа
create or replace function public.appeal_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select * from public.appeals
            where status in ('new','seen') and coalesce(last_reminded_at, created_at) < now() - interval '3 hours'
  loop
    perform public._notify(null, true,
      case when r.kind = 'approve' then 'Напоминание: ждёт согласования ⏰' else 'Напоминание: проблема от сотрудника ⏰' end,
      r.staff_name || ': ' || left(coalesce(r.body, 'вложения'), 100), null);
    perform public._appeal_log(r.id, null, 'system', 'event', 'reminder', null, null);
    update public.appeals set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public._own_upload, public._appeal_log, public._appeal_files, public.appeal_reminders from public, anon, authenticated;
revoke all on function public.appeal_create, public.appeal_seen, public.appeal_decide, public.appeal_say from public, anon;
grant execute on function public.appeal_create, public.appeal_seen, public.appeal_decide, public.appeal_say to authenticated;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'appeal-reminders';
    perform cron.schedule('appeal-reminders', '5 * * * *', 'select public.appeal_reminders()');
  end if;
end $$;

-- живое обновление админки
do $$ begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appeals') then
    alter publication supabase_realtime add table public.appeals;
  end if;
end $$;

-- ===================================================================
-- >>> migration_places_add.sql
-- ===================================================================
-- Объекты добавляют не только директор: кассир с компьютера, позже — работники из приложения.
-- Всё попадает в тот же список мест (places), который уже использует админка.
-- Кассир добавляет без уведомления; объект от работника — директору приходит уведомление «Նոր օբյեկտ».
-- Можно запускать повторно.
alter table public.places add column if not exists created_by uuid references public.staff(id) on delete set null;
alter table public.places add column if not exists created_by_name text;
alter table public.places add column if not exists origin text not null default 'admin';
-- пока поля не обязательные: объект можно сохранить без места. Такой объект неактивен (не участвует в маршрутах
-- и не виден в приложении работников), пока место не укажут.
alter table public.places alter column lat drop not null;
alter table public.places alter column lng drop not null;

create or replace function public.place_add(p_name text, p_lat double precision, p_lng double precision,
  p_client_name text default null, p_phone text default null, p_address text default null, p_note text default null,
  p_kind text default 'client', p_radius int default 200, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; adm boolean := public.is_admin(); near record; pl public.places; who text; org text; nm text; has_ll boolean;
begin
  if not adm then s := public._staff(); end if;
  has_ll := p_lat is not null and p_lng is not null;
  if has_ll and (p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then
    return jsonb_build_object('error', 'BAD_LOCATION');   -- координаты не в Армении: скорее всего, перепутаны или вставлены не те цифры
  end if;
  nm := coalesce(nullif(trim(coalesce(p_name, '')), ''), nullif(trim(coalesce(p_client_name, '')), ''), nullif(trim(coalesce(p_address, '')), ''),
                 'Օբյեկտ ' || to_char(now() at time zone 'Asia/Yerevan', 'DD.MM HH24:MI'));
  if coalesce(trim(p_name), '') = '' and coalesce(trim(p_client_name), '') = '' and coalesce(trim(p_address), '') = ''
     and coalesce(trim(p_phone), '') = '' and coalesce(trim(p_note), '') = '' and not has_ll then
    return jsonb_build_object('error', 'EMPTY');
  end if;
  if p_kind not in ('client','supplier','warehouse','other') then p_kind := 'client'; end if;
  -- рядом уже есть объект — не плодим дубли, если не подтвердили явно
  if has_ll and not p_force then
    select p.name, round(public.dist_m(p_lat, p_lng, p.lat, p.lng)) as d into near
      from public.places p where p.active and p.lat is not null and public.dist_m(p_lat, p_lng, p.lat, p.lng) < 60
     order by public.dist_m(p_lat, p_lng, p.lat, p.lng) limit 1;
    if near.name is not null then return jsonb_build_object('error', 'NEAR', 'name', near.name, 'dist', near.d); end if;
  end if;
  who := case when adm then public._actor_name(auth.uid()) else s.name end;
  org := case when adm then 'admin' when s.is_cashier then 'cashier' else 'worker' end;
  insert into public.places(name, kind, lat, lng, radius, note, client_name, phone, address, created_by, created_by_name, origin, active)
  values (left(nm, 120), p_kind, p_lat, p_lng, greatest(30, least(3000, coalesce(p_radius, 200))),
          nullif(left(trim(coalesce(p_note, '')), 500), ''), nullif(left(trim(coalesce(p_client_name, '')), 120), ''),
          nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 200), ''),
          case when adm then null else s.id end, who, org, has_ll)
  returning * into pl;
  if org = 'worker' then
    perform public._notify(null, true, 'Նոր օբյեկտ 📍', who || '՝ ' || pl.name, null);
  end if;
  return jsonb_build_object('id', pl.id, 'name', pl.name, 'no_location', not has_ll);
end $$;

-- указать место позже (объект, сохранённый без места): кассир или директор
create or replace function public.place_set_location(p_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; pl public.places;
begin
  if not public.is_admin() then s := public._staff(); if not coalesce(s.is_cashier, false) then return jsonb_build_object('error', 'FORBIDDEN'); end if; end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.places set lat = p_lat, lng = p_lng, active = true where id = p_id and lat is null returning * into pl;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'name', pl.name);
end $$;
revoke all on function public.place_set_location from public, anon;
grant execute on function public.place_set_location to authenticated;

revoke all on function public.place_add from public, anon;
grant execute on function public.place_add to authenticated;

-- ===================================================================
-- >>> migration_cash_partner.sql
-- ===================================================================
-- Приход в кассу: «Գործընկեր» (партнёр — кто заплатил) и прикреплённые файлы (договор, счёт, фото чека).
-- Можно запускать повторно.
alter table public.cash_ledger add column if not exists partner text;
alter table public.cash_ledger add column if not exists files jsonb;      -- [{path, name}] в хранилище photos

drop function if exists public.cash_topup(int, text, text);
drop function if exists public.cash_topup(int, text, text, text, jsonb);
create function public.cash_topup(p_amount int, p_note text, p_device text default null,
                                  p_partner text default null, p_files jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row public.cash_ledger; s public.staff; e text; adm boolean; pt text; fl jsonb;
begin
  adm := public.is_admin();
  pt := nullif(left(trim(coalesce(p_partner, '')), 120), '');
  if not adm then
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(trim(p_note), '') = '' and pt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  -- файлы: только свои (папка = свой id), не больше 10
  if p_files is not null and jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) > 0 then
    select jsonb_agg(jsonb_build_object('path', x->>'path', 'name', left(coalesce(nullif(x->>'name', ''), 'file'), 120)))
      into fl
      from (select x from jsonb_array_elements(p_files) x limit 10) q
     where (x->>'path') like auth.uid()::text || '/%';
  end if;
  insert into public.cash_ledger(kind, amount, cashier_id, by_name, purpose, note, status, confirmed_at, partner, files)
  values ('topup', p_amount, case when adm then null else s.id end,
          case when adm then public._actor_name(auth.uid()) else s.name end,
          case when adm then 'Пополнение кассы' else 'Приход (внёс кассир)' end,
          nullif(left(trim(coalesce(p_note, '')), 300), ''), 'confirmed', now(), pt, fl)
  returning * into row;
  return to_jsonb(row);
end $$;
revoke all on function public.cash_topup(int, text, text, text, jsonb) from public, anon;
grant execute on function public.cash_topup(int, text, text, text, jsonb) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_partners.sql
-- ===================================================================
-- Партнёры (Գործընկերներ): отдельный список — кто платит нам (покупатели за наличные, фирмы).
-- Добавляются в кассе или в админке, а также сами — при приходе в кассу с новым партнёром.
-- Можно запускать повторно.
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  tax_id text,                -- ՀՎՀՀ
  note text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  active boolean not null default true
);
create unique index if not exists partners_name_uq on public.partners (lower(trim(name)));
alter table public.partners enable row level security;
do $$ begin
  drop policy if exists partners_read on public.partners;
  create policy partners_read on public.partners for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
end $$;
alter table public.cash_ledger add column if not exists partner_id uuid references public.partners(id);

-- найти партнёра по имени (без учёта регистра) или создать
create or replace function public._partner_get(p_name text, p_by uuid, p_by_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; n text;
begin
  n := nullif(left(trim(coalesce(p_name, '')), 120), '');
  if n is null then return null; end if;
  select id into v from public.partners where lower(trim(name)) = lower(n) limit 1;
  if v is null then
    insert into public.partners(name, created_by, created_by_name) values (n, p_by, p_by_name)
      on conflict do nothing returning id into v;
    if v is null then select id into v from public.partners where lower(trim(name)) = lower(n) limit 1; end if;
  end if;
  return v;
end $$;
revoke all on function public._partner_get(text, uuid, text) from public, anon, authenticated;

create or replace function public._partner_who() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  if public.is_admin() then return jsonb_build_object('id', auth.uid(), 'name', public._actor_name(auth.uid())); end if;
  select * into s from public.staff where id = auth.uid();
  if s.id is null or s.status <> 'approved' or not s.is_cashier then return null; end if;
  return jsonb_build_object('id', s.id, 'name', s.name);
end $$;
revoke all on function public._partner_who() from public, anon, authenticated;

-- добавить партнёра (кассир или администратор)
create or replace function public.partner_add(p_name text, p_phone text default null, p_tax text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w jsonb; n text; v uuid;
begin
  w := public._partner_who(); if w is null then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  n := nullif(left(trim(coalesce(p_name, '')), 120), '');
  if n is null then return jsonb_build_object('error', 'EMPTY'); end if;
  select id into v from public.partners where lower(trim(name)) = lower(n) limit 1;
  if v is not null then return jsonb_build_object('error', 'EXISTS', 'id', v); end if;
  insert into public.partners(name, phone, tax_id, note, created_by, created_by_name)
  values (n, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_tax, '')), 40), ''),
          nullif(left(trim(coalesce(p_note, '')), 500), ''), (w->>'id')::uuid, w->>'name')
  returning id into v;
  return jsonb_build_object('id', v);
end $$;

-- изменить данные партнёра; при смене имени — и в записях кассы
create or replace function public.partner_update(p_id uuid, p_name text, p_phone text default null, p_tax text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w jsonb; n text;
begin
  w := public._partner_who(); if w is null then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  n := nullif(left(trim(coalesce(p_name, '')), 120), '');
  if n is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if exists(select 1 from public.partners where lower(trim(name)) = lower(n) and id <> p_id) then return jsonb_build_object('error', 'EXISTS'); end if;
  update public.partners set name = n, phone = nullif(left(trim(coalesce(p_phone, '')), 40), ''),
         tax_id = nullif(left(trim(coalesce(p_tax, '')), 40), ''), note = nullif(left(trim(coalesce(p_note, '')), 500), '')
   where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.cash_ledger set partner = n where partner_id = p_id;
  return jsonb_build_object('id', p_id);
end $$;
revoke all on function public.partner_add(text, text, text, text), public.partner_update(uuid, text, text, text, text) from public, anon;
grant execute on function public.partner_add(text, text, text, text), public.partner_update(uuid, text, text, text, text) to authenticated;

-- приход в кассу: партнёр выбирается из списка или создаётся сам
drop function if exists public.cash_topup(int, text, text);
drop function if exists public.cash_topup(int, text, text, text, jsonb);
create function public.cash_topup(p_amount int, p_note text, p_device text default null,
                                  p_partner text default null, p_files jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row public.cash_ledger; s public.staff; e text; adm boolean; pt text; fl jsonb; pid uuid;
begin
  adm := public.is_admin();
  pt := nullif(left(trim(coalesce(p_partner, '')), 120), '');
  if not adm then
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(trim(p_note), '') = '' and pt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_files is not null and jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) > 0 then
    select jsonb_agg(jsonb_build_object('path', x->>'path', 'name', left(coalesce(nullif(x->>'name', ''), 'file'), 120)))
      into fl
      from (select x from jsonb_array_elements(p_files) x limit 10) q
     where (x->>'path') like auth.uid()::text || '/%';
  end if;
  if pt is not null then
    pid := public._partner_get(pt, auth.uid(), case when adm then public._actor_name(auth.uid()) else s.name end);
    select name into pt from public.partners where id = pid;      -- имя как в списке партнёров
  end if;
  insert into public.cash_ledger(kind, amount, cashier_id, by_name, purpose, note, status, confirmed_at, partner, partner_id, files)
  values ('topup', p_amount, case when adm then null else s.id end,
          case when adm then public._actor_name(auth.uid()) else s.name end,
          case when adm then 'Пополнение кассы' else 'Приход (внёс кассир)' end,
          nullif(left(trim(coalesce(p_note, '')), 300), ''), 'confirmed', now(), pt, pid, fl)
  returning * into row;
  return to_jsonb(row);
end $$;
revoke all on function public.cash_topup(int, text, text, text, jsonb) from public, anon;
grant execute on function public.cash_topup(int, text, text, text, jsonb) to authenticated;

-- уже записанные приходы с партнёром — в список
do $$ declare r record; begin
  for r in select id, partner, by_name, cashier_id from public.cash_ledger where partner is not null and partner_id is null loop
    update public.cash_ledger set partner_id = public._partner_get(r.partner, r.cashier_id, r.by_name) where id = r.id;
  end loop;
end $$;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'partners') then
    alter publication supabase_realtime add table public.partners;
  end if;
exception when others then null; end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_obj_orders.sql
-- ===================================================================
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

-- ===================================================================
-- >>> migration_obj_pay.sql
-- ===================================================================
-- Оплата по заказу объекта частями: клиент принёс часть → кассир принимает (наличными — сразу в кассу, или на банк),
-- дата ставится сама, по желанию комментарий и файлы; сумма вычитается из ожидаемой.
-- Можно запускать повторно.
alter table public.cash_expected_log add column if not exists how text;        -- cash | bank
alter table public.cash_expected_log add column if not exists note text;
alter table public.cash_expected_log add column if not exists files jsonb;

create or replace function public.exp_pay(p_id uuid, p_amount int, p_how text default 'cash', p_note text default null,
  p_files jsonb default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; res jsonb; fl jsonb; nt text; left_ int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  if p_how not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  select * into x from public.cash_expected where id = p_id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > x.amount then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 300), '');
  if p_files is not null and jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) > 0 then
    select jsonb_agg(jsonb_build_object('path', f->>'path', 'name', left(coalesce(nullif(f->>'name', ''), 'file'), 120)))
      into fl from (select f from jsonb_array_elements(p_files) f limit 10) q
     where (f->>'path') like auth.uid()::text || '/%';
  end if;
  left_ := x.amount - p_amount;
  if p_how = 'cash' then
    res := public.cash_topup(p_amount, left('Оплата по объекту: ' || x.source || coalesce(' · ' || nt, ''), 300), p_device, null, fl);
    if res ? 'error' then return res; end if;
  end if;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note, files) values (x.id, p_amount, who, p_how, nt, fl);
  perform public._notify(null, true,
    case when p_how = 'cash' then 'Մուտք դրամարկղ՝ ' else 'Մուտք բանկով՝ ' end || p_amount || ' ֏',
    x.source || ' · ընդունել է՝ ' || who || case when left_ > 0 then ' · մնացել է ' || left_ || ' ֏' else ' · վճարված է ամբողջությամբ' end, null);
  if left_ > 0 then
    update public.cash_expected set amount = left_ where id = x.id returning * into x;
  else
    update public.cash_expected set status = 'received', closed_at = now(), closed_by = who where id = x.id returning * into x;
  end if;
  return to_jsonb(x) || jsonb_build_object('paid', p_amount, 'left', left_);
end $$;
revoke all on function public.exp_pay(uuid, int, text, text, jsonb, text) from public, anon;
grant execute on function public.exp_pay(uuid, int, text, text, jsonb, text) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_web_task_review.sql
-- ===================================================================
-- Офисный сотрудник нажал «Выполнено» на компьютере → задача уходит директору на проверку
-- (раньше сразу становилась выполненной и директор её не видел в «На проверке»).
-- Можно запускать повторно.
create or replace function public.web_task_done(p_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks; nt text;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  update public.tasks set status = 'report', report_at = now(), done_at = now(), done_note = nt
   where id = p_id and (staff_id = s.id or staff2_id = s.id) and status = 'new' returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if nt is not null then perform public._log(r.id, s.id, 'staff', 'text', null, nt, null); end if;
  perform public._notify(null, true, 'Առաջադրանքը կատարված է, սպասում է ստուգման', s.name || '՝ ' || r.title, r.id);
  return to_jsonb(r);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_leaves.sql
-- ===================================================================
-- Отпроситься на несколько часов (офисные — с компьютера, выездные — из приложения): просьба → директор разрешает или отказывает.
-- Можно запускать повторно.
create table if not exists public.leaves (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  staff_name text,
  day date not null,
  t_from time not null,
  t_to time not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','refused','cancelled')),
  decided_by text, decided_at timestamptz, decide_note text,
  created_at timestamptz not null default now()
);
create index if not exists leaves_staff on public.leaves(staff_id, day);
alter table public.leaves enable row level security;
do $$ begin
  drop policy if exists leaves_read on public.leaves;
  create policy leaves_read on public.leaves for select to authenticated using (public.is_admin() or staff_id = auth.uid());
end $$;

create or replace function public.leave_add(p_day date, p_from time, p_to time, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves; today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  s := public._staff();
  if p_day is null or p_from is null or p_to is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if p_day < today or p_day > today + 60 then return jsonb_build_object('error', 'BAD_DAY'); end if;
  if p_to <= p_from then return jsonb_build_object('error', 'BAD_TIME'); end if;
  if exists(select 1 from public.leaves where staff_id = s.id and day = p_day and status in ('pending','approved') and t_from < p_to and t_to > p_from)
    then return jsonb_build_object('error', 'OVERLAP'); end if;
  insert into public.leaves(staff_id, staff_name, day, t_from, t_to, reason)
  values (s.id, s.name, p_day, p_from, p_to, nullif(left(trim(coalesce(p_reason, '')), 300), '')) returning * into r;
  perform public._notify(null, true, 'Բացակայության խնդրանք՝ ' || s.name,
    to_char(p_day, 'DD.MM') || ', ' || to_char(p_from, 'HH24:MI') || '–' || to_char(p_to, 'HH24:MI') || coalesce(' · ' || r.reason, ''), null);
  return to_jsonb(r);
end $$;

create or replace function public.leave_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves;
begin
  s := public._staff();
  update public.leaves set status = 'cancelled' where id = p_id and staff_id = s.id and status in ('pending','approved') returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._notify(null, true, 'Բացակայության խնդրանքը չեղարկվել է', s.name || ' · ' || to_char(r.day, 'DD.MM') || ', ' || to_char(r.t_from, 'HH24:MI') || '–' || to_char(r.t_to, 'HH24:MI'), null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.leave_decide(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leaves;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'NOT_ADMIN'); end if;
  update public.leaves set status = case when p_ok then 'approved' else 'refused' end, decided_by = public._actor_name(auth.uid()),
         decided_at = now(), decide_note = nullif(left(trim(coalesce(p_note, '')), 300), '')
   where id = p_id and status in ('pending','approved','refused') returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._notify(r.staff_id, false,
    case when p_ok then 'Բացակայությունը թույլատրված է ✅' else 'Բացակայությունը մերժված է' end,
    to_char(r.day, 'DD.MM') || ', ' || to_char(r.t_from, 'HH24:MI') || '–' || to_char(r.t_to, 'HH24:MI') || coalesce(' · ' || r.decide_note, ''), null);
  return to_jsonb(r);
end $$;
revoke all on function public.leave_add(date, time, time, text), public.leave_cancel(uuid), public.leave_decide(uuid, boolean, text) from public, anon;
grant execute on function public.leave_add(date, time, time, text), public.leave_cancel(uuid), public.leave_decide(uuid, boolean, text) to authenticated;
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'leaves') then
    alter publication supabase_realtime add table public.leaves;
  end if;
exception when others then null; end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_vehicles.sql
-- ===================================================================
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

-- ===================================================================
-- >>> migration_exp_edit.sql
-- ===================================================================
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

-- ===================================================================
-- >>> migration_leads.sql
-- ===================================================================
-- Заявки (воронка до объекта): замер работника → кассир → банк (если кредит) → подтверждение работника → объект и ожидаемая сумма.
-- Стадии: new (у кассира) · bank (в банке) · confirm (ждёт подтверждения работника) · fix (работник вернул — у кассира на исправлении)
--         · object (стала объектом) · closed (не состоялась: отказ банка / клиент передумал).
-- Цена и оборудование — слово работника клиенту: price0 / equipment0 хранят то, что он отправил; правки кассира пишутся в историю.
-- Можно запускать повторно.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  staff_id uuid not null references public.staff(id),
  staff_name text,
  client_name text, phone text, address text,
  lat double precision, lng double precision,
  note text,                       -- заметки по замеру
  equipment text, equipment0 text, -- оборудование: сейчас / как предложил работник
  price int, price0 int,           -- цена: сейчас / как предложил работник
  photos jsonb not null default '[]'::jsonb,     -- [{path, by}]
  stage text not null default 'new' check (stage in ('new','bank','confirm','fix','object','closed')),
  credit boolean,                  -- через банк?
  bank_name text, bank_at timestamptz, bank_amount int,
  confirm_at timestamptz, confirm_by text, fix_note text,
  place_id uuid references public.places(id) on delete set null,
  closed_at timestamptz, closed_by text, closed_reason text,
  log jsonb not null default '[]'::jsonb         -- [{at, by, role, text}]
);
create index if not exists leads_stage on public.leads(stage, created_at desc);
create index if not exists leads_staff on public.leads(staff_id, created_at desc);
alter table public.leads enable row level security;

create or replace function public._is_cashier() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.staff where id = auth.uid() and status = 'approved' and is_cashier) $$;
revoke all on function public._is_cashier() from public, anon;
grant execute on function public._is_cashier() to authenticated;

do $$ begin
  drop policy if exists leads_read on public.leads;
  create policy leads_read on public.leads for select to authenticated
    using (public.is_admin() or public._is_cashier() or staff_id = auth.uid());
end $$;

-- фото заявки видят: автор, кассир, директор
create or replace function public._lead_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.leads l, jsonb_array_elements(l.photos) p
                 where p->>'path' = p_name and (l.staff_id = auth.uid() or public._is_cashier())) $$;
revoke all on function public._lead_photo_ok(text) from public, anon;
grant execute on function public._lead_photo_ok(text) to authenticated;
do $$ begin
  drop policy if exists photos_read_lead on storage.objects;
  create policy photos_read_lead on storage.objects for select to authenticated
    using (bucket_id = 'photos' and public._lead_photo_ok(name));
end $$;

create or replace function public._lead_log(p_id uuid, p_by text, p_role text, p_text text) returns void
language sql security definer set search_path = public as $$
  update public.leads set log = log || jsonb_build_array(jsonb_build_object('at', now(), 'by', p_by, 'role', p_role, 'text', p_text)) where id = p_id $$;
revoke all on function public._lead_log(uuid, text, text, text) from public, anon, authenticated;

-- только свои загруженные файлы, не больше 12
create or replace function public._lead_files(p_files jsonb, p_by text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', f->>'path', 'by', p_by)), '[]'::jsonb)
    from (select f from jsonb_array_elements(case when jsonb_typeof(p_files) = 'array' then p_files else '[]'::jsonb end) f limit 12) q
   where (f->>'path') like auth.uid()::text || '/%' $$;
revoke all on function public._lead_files(jsonb, text) from public, anon, authenticated;

create or replace function public._notify_cashiers(p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in select id from public.staff where status = 'approved' and is_cashier loop
    perform public._notify(c.id, false, p_title, p_body, null);
  end loop;
end $$;
revoke all on function public._notify_cashiers(text, text) from public, anon, authenticated;

-- 1. Работник: замер
create or replace function public.lead_add(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_equipment text, p_price int, p_photos jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; cl text; eq text;
begin
  s := public._staff();
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_lat is not null and (p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then p_lat := null; p_lng := null; end if;
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, note, equipment, equipment0, price, price0, photos)
  values (s.id, s.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          p_lat, p_lng, nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price, public._lead_files(p_photos, s.name))
  returning * into r;
  perform public._lead_log(r.id, s.name, 'worker', 'Չափագրումն ուղարկվել է');
  perform public._notify_cashiers('Նոր չափագրում՝ ' || s.name, cl || coalesce(' · ' || p_price || ' ֏', ''));
  perform public._notify(null, true, 'Նոր չափագրում՝ ' || s.name, cl || coalesce(' · ' || p_price || ' ֏', ''), null);
  return jsonb_build_object('id', r.id);
end $$;

-- комментарий / фото к заявке: автор, кассир, директор (пока заявка не закрыта)
create or replace function public.lead_note(p_id uuid, p_text text, p_photos jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; fl jsonb; t text;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  t := nullif(left(trim(coalesce(p_text, '')), 1000), '');
  fl := public._lead_files(p_photos, who);
  if t is null and jsonb_array_length(fl) = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  update public.leads set photos = photos || fl where id = p_id;
  perform public._lead_log(p_id, who, role, coalesce(t, '') || case when jsonb_array_length(fl) > 0 then case when t is null then '' else ' · ' end || '📷 ×' || jsonb_array_length(fl) else '' end);
  return jsonb_build_object('ok', true);
end $$;

-- 2. Кассир / директор: правка данных. Изменения цены и оборудования записываются в историю.
create or replace function public.lead_edit(p_id uuid, p_client text, p_phone text, p_address text, p_equipment text, p_price int, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; eq text; ch text := '';
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if nullif(trim(coalesce(p_client, '')), '') is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  if p_price is distinct from r.price then ch := ch || 'գին՝ ' || coalesce(r.price::text, '—') || ' → ' || coalesce(p_price::text, '—') || ' ֏'; end if;
  if eq is distinct from r.equipment then ch := ch || case when ch = '' then '' else ' · ' end || 'սարքավորումը փոխվել է'; end if;
  update public.leads set client_name = left(trim(p_client), 120), phone = nullif(left(trim(coalesce(p_phone, '')), 40), ''),
         address = nullif(left(trim(coalesce(p_address, '')), 300), ''), equipment = eq, price = p_price,
         note = nullif(left(trim(coalesce(p_note, '')), 2000), '') where id = p_id;
  if ch <> '' then perform public._lead_log(p_id, who, role, '✏️ ' || ch); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 3. Кассир / директор: стадия. p_to: bank (передано в банк) · confirm (на подтверждение работнику) · closed (не состоялась)
create or replace function public.lead_stage(p_id uuid, p_to text, p_bank text default null, p_bank_amount int default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if p_to = 'bank' then
    if r.stage not in ('new','fix') then return jsonb_build_object('error', 'BAD_STAGE'); end if;
    update public.leads set stage = 'bank', credit = true, bank_name = nullif(left(trim(coalesce(p_bank, '')), 80), ''), bank_at = now() where id = p_id;
    perform public._lead_log(p_id, who, role, 'Փոխանցվել է բանկ' || coalesce('՝ ' || nullif(trim(coalesce(p_bank, '')), ''), ''));
  elsif p_to = 'confirm' then
    if r.price is null then return jsonb_build_object('error', 'NEED_PRICE'); end if;
    if p_bank_amount is not null and (p_bank_amount <= 0 or p_bank_amount > r.price) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    update public.leads set stage = 'confirm', credit = (r.stage = 'bank' or coalesce(r.credit, false)),
           bank_amount = case when r.stage = 'bank' or coalesce(r.credit, false) then coalesce(p_bank_amount, r.bank_amount) end, fix_note = null where id = p_id;
    perform public._lead_log(p_id, who, role, case when r.stage = 'bank' then 'Բանկը հաստատել է' || coalesce('՝ ' || p_bank_amount || ' ֏', '') || ' · ' else '' end || 'Ուղարկվել է աշխատակցին՝ հաստատման');
    perform public._notify(r.staff_id, false, 'Հաստատեք գինը և սարքավորումը', r.client_name || ' · ' || r.price || ' ֏', null);
  elsif p_to = 'closed' then
    update public.leads set stage = 'closed', closed_at = now(), closed_by = who, closed_reason = nullif(left(trim(coalesce(p_reason, '')), 300), '') where id = p_id;
    perform public._lead_log(p_id, who, role, 'Փակվել է՝ չկայացավ' || coalesce(' · ' || nullif(trim(coalesce(p_reason, '')), ''), ''));
    perform public._notify(r.staff_id, false, 'Հայտը չկայացավ', r.client_name || coalesce(' · ' || nullif(trim(coalesce(p_reason, '')), ''), ''), null);
  else return jsonb_build_object('error', 'BAD_STAGE');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 4. Работник (или директор за него): подтверждает цену и оборудование → объект и ожидаемая сумма; или возвращает кассиру
create or replace function public.lead_confirm(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; adm boolean := public.is_admin(); pid uuid; nm text; nt text; bank int; rest int;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if adm then who := public._actor_name(auth.uid()); role := 'admin';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage <> 'confirm' then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  if not coalesce(p_ok, false) then
    if nt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
    update public.leads set stage = 'fix', fix_note = nt where id = p_id;
    perform public._lead_log(p_id, who, role, '↩️ Չի համապատասխանում՝ ' || nt);
    perform public._notify_cashiers('Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt);
    perform public._notify(null, true, 'Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt, null);
    return jsonb_build_object('ok', true, 'stage', 'fix');
  end if;
  if r.price is null or r.price <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  -- объект
  nm := r.client_name;
  insert into public.places(name, kind, lat, lng, radius, client_name, phone, address, note, active, created_by, created_by_name, origin)
  values (nm, 'client', r.lat, r.lng, 200, r.client_name, r.phone, r.address, left(coalesce(r.equipment, ''), 500), r.lat is not null, r.staff_id, r.staff_name, 'worker')
  returning id into pid;
  -- ожидаемая сумма: кредит → перевод; если банк дал меньше цены — остаток отдельной строкой
  if coalesce(r.credit, false) then
    bank := least(coalesce(r.bank_amount, r.price), r.price); rest := r.price - bank;
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('bank', bank, bank, left(nm || coalesce(' · ' || r.bank_name, ''), 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    if rest > 0 then
      insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
      values ('any', rest, rest, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    end if;
  else
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('any', r.price, r.price, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
  end if;
  update public.leads set stage = 'object', confirm_at = now(), confirm_by = who, place_id = pid where id = p_id;
  perform public._lead_log(p_id, who, role, '✅ Հաստատված է. դարձել է օբյեկտ');
  perform public._notify_cashiers('Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who);
  perform public._notify(null, true, 'Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who, null);
  return jsonb_build_object('ok', true, 'stage', 'object', 'place_id', pid);
end $$;

revoke all on function public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb), public.lead_note(uuid, text, jsonb),
  public.lead_edit(uuid, text, text, text, text, int, text), public.lead_stage(uuid, text, text, int, text), public.lead_confirm(uuid, boolean, text) from public, anon;
grant execute on function public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb), public.lead_note(uuid, text, jsonb),
  public.lead_edit(uuid, text, text, text, text, int, text), public.lead_stage(uuid, text, text, int, text), public.lead_confirm(uuid, boolean, text) to authenticated;
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'leads') then
    alter publication supabase_realtime add table public.leads;
  end if;
exception when others then null; end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_ack_links.sql
-- ===================================================================
-- 1) Кассир записал объект/заказ на работника → работнику уведомление: подтвердить или оспорить (текстом или голосом).
-- 2) Кассир может изменить место объекта.
-- 3) У уведомлений появляется тема (link) — по нажатию приложение открывает нужный экран.
-- Можно запускать повторно.
alter table public.cash_expected add column if not exists ack_status text;     -- null | wait | ok | dispute
alter table public.cash_expected add column if not exists ack_at timestamptz;
alter table public.cash_expected add column if not exists ack_note text;
alter table public.cash_expected add column if not exists ack_voice text;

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
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, lat, lng, place_id, partner, origin, brought_name, ack_status)
  values (coalesce(p_kind, 'any'), amt, amt, src, p_due, who, sid, pl.lat, pl.lng, pl.id,
          null, case when adm then 'admin' else 'cashier' end, bn, case when sid is not null and sid is distinct from auth.uid() then 'wait' end)
  returning * into x;
  if x.ack_status = 'wait' then
    perform public._notify(sid, false, 'Հաստատեք պատվերը՝ ' || amt || ' ֏', who || '-ը գրանցել է օբյեկտ՝ ' || pl.name || '։ Հաստատեք կամ առարկեք մեկնաբանությամբ կամ ձայնային հաղորդագրությամբ։', null);
  end if;
  return to_jsonb(x);
end $$;

-- работник: подтвердить или оспорить заказ, записанный на него кассиром
create or replace function public.exp_ack(p_id uuid, p_ok boolean, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected; nt text; vc text;
begin
  s := public._staff();
  select * into x from public.cash_expected where id = p_id and staff_id = s.id and ack_status in ('wait','dispute') for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  vc := case when p_voice like s.id::text || '/%' then p_voice end;
  if not coalesce(p_ok, false) and nt is null and vc is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.cash_expected set ack_status = case when p_ok then 'ok' else 'dispute' end, ack_at = now(), ack_note = nt, ack_voice = vc where id = x.id;
  perform public._notify_cashiers(case when p_ok then 'Պատվերը հաստատվել է ✅' else 'Պատվերը վիճարկվել է ⚠️' end,
    s.name || ' · ' || x.source || ' · ' || coalesce(x.amount_total, x.amount) || ' ֏' || coalesce(' · ' || nt, case when vc is not null then ' · 🎤' else '' end));
  perform public._notify(null, true, case when p_ok then 'Պատվերը հաստատվել է ✅' else 'Պատվերը վիճարկվել է ⚠️' end,
    s.name || ' · ' || x.source || ' · ' || coalesce(x.amount_total, x.amount) || ' ֏' || coalesce(' · ' || nt, case when vc is not null then ' · 🎤' else '' end), null);
  return jsonb_build_object('ok', true);
end $$;

-- заказы работника для приложения (новая версия: со статусом подтверждения)
create or replace function public.exp_my2() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb) from (
    select e.id, e.created_at, e.kind, e.amount, coalesce(e.amount_total, e.amount) amount_total, e.source, e.status, e.due, e.photo, e.lat, e.lng,
           coalesce(e.origin, 'worker') origin, e.by_name, e.ack_status, e.ack_note, e.ack_voice
      from public.cash_expected e where e.staff_id = auth.uid() and e.created_at > now() - interval '90 days'
     order by e.created_at desc limit 100) q
$$;

-- голосовое к спору слышат кассир и директор
create or replace function public._exp_voice_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.cash_expected e where e.ack_voice = p_name and (public._is_cashier() or public.is_admin())) $$;
revoke all on function public._exp_voice_ok(text) from public, anon;
grant execute on function public._exp_voice_ok(text) to authenticated;
do $$ begin
  drop policy if exists photos_read_expvoice on storage.objects;
  create policy photos_read_expvoice on storage.objects for select to authenticated
    using (bucket_id = 'photos' and public._exp_voice_ok(name));
end $$;

-- кассир / директор: изменить место объекта (и заказов этого объекта)
create or replace function public.place_move(p_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pl public.places; who text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.places set lat = p_lat, lng = p_lng, active = true where id = p_id returning * into pl;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.cash_expected set lat = p_lat, lng = p_lng where place_id = p_id and status = 'open';
  perform public._notify(null, true, 'Օբյեկտի վայրը փոխվել է 📍', who || '՝ ' || pl.name, null);
  return jsonb_build_object('ok', true, 'name', pl.name);
end $$;
revoke all on function public.exp_ack(uuid, boolean, text, text), public.exp_my2(), public.place_move(uuid, double precision, double precision) from public, anon;
grant execute on function public.exp_ack(uuid, boolean, text, text), public.exp_my2(), public.place_move(uuid, double precision, double precision) to authenticated;

-- тема уведомления: приложение по ней открывает нужный экран
alter table public.notify_queue add column if not exists link text;
create or replace function public._notify_link() returns trigger language plpgsql as $$
declare t text := coalesce(new.title, '');
begin
  if new.link is not null then return new; end if;
  new.link := case
    when new.task_id is not null then 'task'
    when t ~* '(չափագր|Հայտը վերադարձ|Հայտը չկայ|Հաստատեք գինը|Նոր օբյեկտ՝)' then 'lead'
    when t ~* 'Բացակայ' then 'leave'
    when t ~* '(Обращение|Տնօրենի պատասխանը|Դիմում)' then 'appeal'
    when t ~* '(պատվեր|Սպասվող մուտք)' then 'order'
    when t ~* 'օբյեկտ' then 'place'
    when t ~* 'մեքենա' then 'vehicle'
    when t ~* 'Ավարտեք աշխատանքային' then 'shift'
    when t ~* '(запрос|кассир просит|выдать|к выдаче|купил за свои|директор выделил|հայտ)' then 'req'
    when t ~* '(выдали|выдач|приход|запись за|не подтвердил|Մուտք)' then 'cash'
    when t ~* '(задач|առաջադրանք)' then 'task'
    else null end;
  return new;
end $$;
drop trigger if exists notify_link on public.notify_queue;
create trigger notify_link before insert on public.notify_queue for each row execute function public._notify_link();
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_pay_ack.sql
-- ===================================================================
-- Клиент заплатил по объекту → работнику, который принёс этот заказ, приходит просьба подтвердить платёж.
-- Деньги считаются принятыми сразу; если работник оспорил — у кассира и директора появляется отметка о споре.
-- Можно запускать повторно.
alter table public.cash_expected_log add column if not exists ack_status text;   -- null | wait | ok | dispute
alter table public.cash_expected_log add column if not exists ack_at timestamptz;
alter table public.cash_expected_log add column if not exists ack_note text;
alter table public.cash_expected_log add column if not exists ack_voice text;

-- при записи платежа (не правки) — ставим «ждёт подтверждения» и уведомляем работника
create or replace function public._pay_ack_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare x public.cash_expected;
begin
  if coalesce(new.how, 'cash') not in ('cash', 'bank') or new.amount <= 0 then return new; end if;
  select * into x from public.cash_expected where id = new.exp_id;
  if x.staff_id is null or x.staff_id is not distinct from auth.uid() then return new; end if;
  if not exists(select 1 from public.staff where id = x.staff_id and status = 'approved' and not coalesce(is_cashier, false)) then return new; end if;
  new.ack_status := 'wait';
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (x.staff_id, false, 'Հաճախորդը վճարել է՝ ' || new.amount || ' ֏',
          x.source || ' · ընդունել է՝ ' || coalesce(new.by_name, '') || '։ Հաստատեք կամ առարկեք։', 'order');
  return new;
end $$;
drop trigger if exists pay_ack_ins on public.cash_expected_log;
create trigger pay_ack_ins before insert on public.cash_expected_log for each row execute function public._pay_ack_ins();

-- работник: подтвердить или оспорить платёж клиента
create or replace function public.pay_ack(p_id bigint, p_ok boolean, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; l public.cash_expected_log; x public.cash_expected; nt text; vc text; ttl text; body text;
begin
  s := public._staff();
  select * into l from public.cash_expected_log where id = p_id and ack_status in ('wait', 'dispute') for update;
  if l.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into x from public.cash_expected where id = l.exp_id and staff_id = s.id;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  vc := case when p_voice like s.id::text || '/%' then p_voice end;
  if not coalesce(p_ok, false) and nt is null and vc is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.cash_expected_log set ack_status = case when p_ok then 'ok' else 'dispute' end, ack_at = now(), ack_note = nt, ack_voice = vc where id = l.id;
  if not coalesce(p_ok, false) then
    ttl := 'Վճարումը վիճարկվել է ⚠️';
    body := s.name || ' · ' || x.source || ' · ' || l.amount || ' ֏' || coalesce(' · ' || nt, case when vc is not null then ' · 🎤' else '' end);
    perform public._notify_cashiers(ttl, body);
    insert into public.notify_queue(to_staff, to_admins, title, body, link) values (null, true, ttl, body, 'order');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- заказы работника: добавлены платежи клиента по каждому заказу
create or replace function public.exp_my2() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb) from (
    select e.id, e.created_at, e.kind, e.amount, coalesce(e.amount_total, e.amount) amount_total, e.source, e.status, e.due, e.photo, e.lat, e.lng,
           coalesce(e.origin, 'worker') origin, e.by_name, e.ack_status, e.ack_note, e.ack_voice,
           (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'amount', l.amount, 'how', l.how, 'by_name', l.by_name,
                     'ack_status', l.ack_status, 'ack_note', l.ack_note) order by l.at desc), '[]'::jsonb)
              from public.cash_expected_log l where l.exp_id = e.id and coalesce(l.how, 'cash') in ('cash', 'bank')) pays
      from public.cash_expected e where e.staff_id = auth.uid() and e.created_at > now() - interval '90 days'
     order by e.created_at desc limit 100) q
$$;

-- голосовое к спору (по заказу или по платежу) слышат кассир и директор
create or replace function public._exp_voice_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select (public._is_cashier() or public.is_admin()) and (
    exists(select 1 from public.cash_expected e where e.ack_voice = p_name)
    or exists(select 1 from public.cash_expected_log l where l.ack_voice = p_name)) $$;

revoke all on function public._pay_ack_ins() from public, anon, authenticated;
revoke all on function public.pay_ack(bigint, boolean, text, text) from public, anon;
grant execute on function public.pay_ack(bigint, boolean, text, text) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_firms.sql
-- ===================================================================
-- Две фирмы в одной кассе: Arev Energy (ae), Energobuild (eb) и «общее» (common).
-- Касса и остаток общие; у каждой записи (приход, расход, объект, заказ) может стоять фирма.
-- Старые записи остаются без фирмы; кассир и директор могут проставить её позже.
-- Можно запускать повторно.
alter table public.places        add column if not exists firm text;
alter table public.cash_expected add column if not exists firm text;
alter table public.cash_ledger   add column if not exists firm text;
alter table public.cash_requests add column if not exists firm text;
do $$ declare t text; begin
  foreach t in array array['places','cash_expected','cash_ledger','cash_requests'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_firm_check');
    execute format('alter table public.%I add constraint %I check (firm is null or firm in (''ae'',''eb'',''common''))', t, t || '_firm_check');
  end loop;
end $$;

-- кассир или директор: поставить / сменить / снять фирму
-- p_kind: ledger (запись кассы) | req (запрос на выдачу) | place (объект) | exp (заказ / ожидаемый приход)
create or replace function public.firm_set(p_kind text, p_id uuid, p_firm text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f text := nullif(trim(coalesce(p_firm, '')), ''); n int := 0; iid uuid;
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if f is not null and f not in ('ae', 'eb', 'common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_kind = 'ledger' then
    update public.cash_ledger set firm = f where id = p_id; get diagnostics n = row_count;
  elsif p_kind = 'req' then
    update public.cash_requests set firm = f where id = p_id returning issue_id into iid; get diagnostics n = row_count;
    if iid is not null then update public.cash_ledger set firm = f where id = iid; end if;
  elsif p_kind = 'place' then
    update public.places set firm = f where id = p_id; get diagnostics n = row_count;
    update public.cash_expected set firm = f where place_id = p_id;
  elsif p_kind = 'exp' then
    update public.cash_expected set firm = f where id = p_id; get diagnostics n = row_count;
  else return jsonb_build_object('error', 'BAD_KIND');
  end if;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'firm', f);
end $$;
revoke all on function public.firm_set(text, uuid, text) from public, anon;
grant execute on function public.firm_set(text, uuid, text) to authenticated;

-- заказ наследует фирму объекта
create or replace function public._firm_exp_ins() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.firm is null and new.place_id is not null then select firm into new.firm from public.places where id = new.place_id; end if;
  return new;
end $$;
drop trigger if exists firm_exp_ins on public.cash_expected;
create trigger firm_exp_ins before insert on public.cash_expected for each row execute function public._firm_exp_ins();

-- выдача по запросу наследует фирму запроса
create or replace function public._firm_req_issue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.issue_id is not null and new.firm is not null and new.issue_id is distinct from old.issue_id then
    update public.cash_ledger set firm = new.firm where id = new.issue_id and firm is null;
  end if;
  return new;
end $$;
drop trigger if exists firm_req_issue on public.cash_requests;
create trigger firm_req_issue after update of issue_id on public.cash_requests for each row execute function public._firm_req_issue();

-- оплата по объекту наличными: приход в кассе (создан в этой же операции) получает фирму заказа
create or replace function public._firm_pay_ins() returns trigger language plpgsql security definer set search_path = public as $$
declare f text;
begin
  if coalesce(new.how, '') <> 'cash' then return new; end if;
  select firm into f from public.cash_expected where id = new.exp_id;
  if f is null then return new; end if;
  update public.cash_ledger set firm = f
   where id = (select id from public.cash_ledger where kind = 'topup' and firm is null and amount = new.amount and at = now() order by id desc limit 1);
  return new;
end $$;
drop trigger if exists firm_pay_ins on public.cash_expected_log;
create trigger firm_pay_ins after insert on public.cash_expected_log for each row execute function public._firm_pay_ins();

revoke all on function public._firm_exp_ins(), public._firm_req_issue(), public._firm_pay_ins() from public, anon, authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_ride.sql
-- ===================================================================
-- Двое едут на одной машине: пробег и топливо считаются только водителю, пассажиру — ноль.
-- Директор отмечает это в админке (позже — и сам работник в приложении при начале дня).
-- Можно запускать повторно.
alter table public.shifts add column if not exists ride_with uuid references public.staff(id) on delete set null;  -- с кем ехал пассажиром (водитель)
alter table public.shifts add column if not exists ride_skip boolean not null default false;                       -- проверено: ехали на разных машинах
alter table public.shifts add column if not exists ride_by text;
alter table public.shifts add column if not exists ride_at timestamptz;

-- директор: p_driver — водитель (смена становится «пассажирской»); p_skip — «это разные машины»; оба пусто — снять отметку
create or replace function public.shift_ride(p_shift uuid, p_driver uuid default null, p_skip boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sh public.shifts;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into sh from public.shifts where id = p_shift;
  if sh.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_driver is not null and (p_driver = sh.staff_id or not exists(select 1 from public.staff where id = p_driver)) then return jsonb_build_object('error', 'BAD_STAFF'); end if;
  update public.shifts set ride_with = p_driver, ride_skip = coalesce(p_skip, false) and p_driver is null,
         ride_by = public._actor_name(auth.uid()), ride_at = now() where id = p_shift;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.shift_ride(uuid, uuid, boolean) from public, anon;
grant execute on function public.shift_ride(uuid, uuid, boolean) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_debts.sql
-- ===================================================================
-- Долги партнёрам: кассир загружает файл «Գործընկերների մնացորդներ» (листы «Արեվ» и «Սոլար»).
-- Каждая загрузка хранится целиком: по ним строится история; в последней загрузке ведётся план «сколько заплатить».
-- Можно запускать повторно.
create table if not exists public.debt_uploads(
  id uuid primary key default gen_random_uuid(),
  as_of date not null,                 -- на какую дату остатки (из файла)
  file_name text,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid,
  by_name text
);
create unique index if not exists debt_uploads_asof on public.debt_uploads(as_of);
create table if not exists public.debt_rows(
  id bigserial primary key,
  upload_id uuid not null references public.debt_uploads(id) on delete cascade,
  firm text not null,                  -- лист файла: Արեվ | Սոլար
  code text,
  name text not null,
  amount numeric(14,2) not null default 0,
  plan numeric(14,2),                  -- сколько планируют заплатить до следующей загрузки
  plan_by text,
  plan_at timestamptz
);
create index if not exists debt_rows_up on public.debt_rows(upload_id);
alter table public.debt_uploads enable row level security;
alter table public.debt_rows enable row level security;
do $$ begin
  drop policy if exists debt_up_read on public.debt_uploads;
  create policy debt_up_read on public.debt_uploads for select to authenticated using (public.is_admin() or public._is_cashier());
  drop policy if exists debt_rows_read on public.debt_rows;
  create policy debt_rows_read on public.debt_rows for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

-- загрузка файла: p_rows = [{firm, code, name, amount, plan}]. Повторная загрузка на ту же дату заменяет прежнюю.
create or replace function public.debt_upload(p_as_of date, p_file text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; u public.debt_uploads; n int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_as_of is null or p_as_of > current_date + 1 or p_as_of < date '2020-01-01' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 2000 then return jsonb_build_object('error', 'EMPTY'); end if;
  delete from public.debt_uploads where as_of = p_as_of;
  insert into public.debt_uploads(as_of, file_name, uploaded_by, by_name) values (p_as_of, left(p_file, 200), auth.uid(), who) returning * into u;
  insert into public.debt_rows(upload_id, firm, code, name, amount, plan, plan_by, plan_at)
  select u.id, left(coalesce(nullif(trim(r->>'firm'), ''), '—'), 40), left(nullif(trim(r->>'code'), ''), 40), left(trim(r->>'name'), 200),
         round(coalesce((r->>'amount')::numeric, 0), 2), nullif(round(coalesce((r->>'plan')::numeric, 0), 2), 0),
         case when coalesce((r->>'plan')::numeric, 0) > 0 then who end, case when coalesce((r->>'plan')::numeric, 0) > 0 then now() end
    from jsonb_array_elements(p_rows) r where nullif(trim(r->>'name'), '') is not null;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'id', u.id, 'rows', n);
end $$;

-- план «сколько заплатить» по строке (пусто или 0 — снять план)
create or replace function public.debt_plan(p_row bigint, p_plan numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; n int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_plan is not null and (p_plan < 0 or p_plan > 1000000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.debt_rows set plan = nullif(round(p_plan, 2), 0), plan_by = who, plan_at = now() where id = p_row;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- удалить загрузку (если загрузили не тот файл)
create or replace function public.debt_upload_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  delete from public.debt_uploads where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.debt_upload(date, text, jsonb), public.debt_plan(bigint, numeric), public.debt_upload_delete(uuid) from public, anon;
grant execute on function public.debt_upload(date, text, jsonb), public.debt_plan(bigint, numeric), public.debt_upload_delete(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_debts2.sql
-- ===================================================================
-- Долги партнёрам, упрощение (08.12.2026): при загрузке нового файла у каждой строки запоминается,
-- сколько было в программе на момент загрузки (prev) — изменение считается от этих цифр.
-- Партнёры, которых в новом файле нет, сохраняются строкой с долгом 0 (gone = true): «долг закрыт».
-- Можно запускать повторно.
alter table public.debt_rows add column if not exists prev numeric(14,2);
alter table public.debt_rows add column if not exists gone boolean not null default false;

-- 1) старые загрузки: дубли одного партнёра в одной загрузке сводим в одну строку
do $$ declare r record; begin
  for r in select upload_id, firm, trim(name) nm, min(id) keep, sum(amount) s, count(*) c
             from public.debt_rows group by upload_id, firm, trim(name) having count(*) > 1 loop
    update public.debt_rows set amount = r.s where id = r.keep;
    delete from public.debt_rows where upload_id = r.upload_id and firm = r.firm and trim(name) = r.nm and id <> r.keep;
  end loop;
end $$;

-- 2) старые загрузки: заполнить prev по порядку загрузки (если ещё не заполнено)
do $$ declare u record; p uuid := null; begin
  for u in select id from public.debt_uploads order by uploaded_at, id loop
    if p is not null and not exists (select 1 from public.debt_rows where upload_id = u.id and (prev is not null or gone)) then
      update public.debt_rows d set prev = b.amount from public.debt_rows b
       where d.upload_id = u.id and b.upload_id = p and b.firm = d.firm and trim(b.name) = trim(d.name);
      insert into public.debt_rows(upload_id, firm, code, name, amount, prev, gone)
      select u.id, b.firm, b.code, b.name, 0, b.amount, true from public.debt_rows b
       where b.upload_id = p and b.amount > 0.5
         and not exists (select 1 from public.debt_rows d where d.upload_id = u.id and d.firm = b.firm and trim(d.name) = trim(b.name));
    end if;
    p := u.id;
  end loop;
end $$;

-- 3) загрузка файла. p_rows = [{firm, code, name, amount}]. Повторная загрузка на ту же дату заменяет прежнюю.
create or replace function public.debt_upload(p_as_of date, p_file text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; u public.debt_uploads; base uuid; n int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_as_of is null or p_as_of > current_date + 1 or p_as_of < date '2020-01-01' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 2000 then return jsonb_build_object('error', 'EMPTY'); end if;
  -- то, что сейчас в программе: последняя загрузка (кроме файла на ту же дату, который заменяем)
  select id into base from public.debt_uploads where as_of <> p_as_of order by uploaded_at desc, id desc limit 1;
  delete from public.debt_uploads where as_of = p_as_of;
  insert into public.debt_uploads(as_of, file_name, uploaded_by, by_name) values (p_as_of, left(p_file, 200), auth.uid(), who) returning * into u;
  insert into public.debt_rows(upload_id, firm, code, name, amount, prev)
  select u.id, x.firm, x.code, x.name, x.amount,
         (select sum(b.amount) from public.debt_rows b where base is not null and b.upload_id = base and b.firm = x.firm and trim(b.name) = x.name)
    from (select left(coalesce(nullif(trim(r->>'firm'), ''), '—'), 40) firm, left(max(nullif(trim(r->>'code'), '')), 40) code,
                 left(trim(r->>'name'), 200) name, round(sum(coalesce((r->>'amount')::numeric, 0)), 2) amount
            from jsonb_array_elements(p_rows) r where nullif(trim(r->>'name'), '') is not null
           group by 1, 3) x;
  get diagnostics n = row_count;
  if base is not null then
    insert into public.debt_rows(upload_id, firm, code, name, amount, prev, gone)
    select u.id, b.firm, max(b.code), trim(b.name), 0, sum(b.amount), true from public.debt_rows b
     where b.upload_id = base
       and not exists (select 1 from public.debt_rows d where d.upload_id = u.id and d.firm = b.firm and trim(d.name) = trim(b.name))
     group by b.firm, trim(b.name) having sum(b.amount) > 0.5;
  end if;
  return jsonb_build_object('ok', true, 'id', u.id, 'rows', n);
end $$;
revoke all on function public.debt_upload(date, text, jsonb) from public, anon;
grant execute on function public.debt_upload(date, text, jsonb) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_debts3.sql
-- ===================================================================
-- Долги партнёрам: ручное погашение (08.12.2026).
-- Кассир вписывает, сколько погасили партнёру; долг в программе сразу уменьшается, админ получает уведомление.
-- Ошибку можно исправить или удалить запись (админ тоже получает уведомление).
-- Новый файл: долг «в программе на момент загрузки» = сумма последнего файла − погашения, внесённые после его загрузки.
-- Можно запускать повторно.
create table if not exists public.debt_pays(
  id bigserial primary key,
  firm text not null,
  name text not null,
  code text,
  amount numeric(14,2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid,
  by_name text,
  edited_at timestamptz,
  edited_by text
);
create index if not exists debt_pays_key on public.debt_pays(firm, name);
alter table public.debt_pays enable row level security;
do $$ begin
  drop policy if exists debt_pays_read on public.debt_pays;
  create policy debt_pays_read on public.debt_pays for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

create or replace function public._debt_who() returns text language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then public._actor_name(auth.uid())
              when public._is_cashier() then (select name from public.staff where id = auth.uid()) end $$;
create or replace function public._debt_amt(n numeric) returns text language sql immutable as $$
  select trim(to_char(round(n), 'FM999 999 999 999')) || ' ֏' $$;

create or replace function public.debt_pay(p_firm text, p_name text, p_amount numeric, p_date date, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public._debt_who(); r public.debt_pays; cd text;
begin
  if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if nullif(trim(p_name), '') is null or nullif(trim(p_firm), '') is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select code into cd from public.debt_rows where firm = trim(p_firm) and trim(name) = trim(p_name) and code is not null order by id desc limit 1;
  insert into public.debt_pays(firm, name, code, amount, paid_on, note, created_by, by_name)
  values (trim(p_firm), trim(p_name), cd, round(p_amount, 2), coalesce(p_date, current_date), nullif(left(trim(coalesce(p_note, '')), 300), ''), auth.uid(), who)
  returning * into r;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (null, true, 'Պարտքից մարվեց՝ ' || public._debt_amt(r.amount),
          r.name || ' (' || r.firm || ') · մուտքագրել է՝ ' || coalesce(who, '') || coalesce(' · ' || r.note, ''), 'debt');
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

-- исправить запись; p_amount = 0 или null — удалить
create or replace function public.debt_pay_edit(p_id bigint, p_amount numeric, p_date date, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public._debt_who(); o public.debt_pays;
begin
  if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into o from public.debt_pays where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_amount, 0) <= 0 then
    delete from public.debt_pays where id = p_id;
    insert into public.notify_queue(to_staff, to_admins, title, body, link)
    values (null, true, 'Պարտքի մարումը ջնջվեց՝ ' || public._debt_amt(o.amount), o.name || ' (' || o.firm || ') · ' || coalesce(who, ''), 'debt');
    return jsonb_build_object('ok', true, 'deleted', true);
  end if;
  if p_amount > 10000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.debt_pays set amount = round(p_amount, 2), paid_on = coalesce(p_date, paid_on),
         note = nullif(left(trim(coalesce(p_note, '')), 300), ''), edited_at = now(), edited_by = who where id = p_id;
  if round(p_amount, 2) <> o.amount then
    insert into public.notify_queue(to_staff, to_admins, title, body, link)
    values (null, true, 'Պարտքի մարումը ուղղվեց՝ ' || public._debt_amt(o.amount) || ' → ' || public._debt_amt(p_amount), o.name || ' (' || o.firm || ') · ' || coalesce(who, ''), 'debt');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- загрузка файла: prev = долг в программе на момент загрузки (последний файл − погашения после него)
create or replace function public.debt_upload(p_as_of date, p_file text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public._debt_who(); u public.debt_uploads; base public.debt_uploads; n int;
begin
  if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_as_of is null or p_as_of > current_date + 1 or p_as_of < date '2020-01-01' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 2000 then return jsonb_build_object('error', 'EMPTY'); end if;
  select * into base from public.debt_uploads where as_of <> p_as_of order by uploaded_at desc, id desc limit 1;
  create temp table if not exists _dbase(firm text, name text, code text, amount numeric) on commit drop;
  delete from _dbase where true;   -- без where API-роли запрещено (safeupdate)
  if base.id is not null then
    insert into _dbase
    select k.firm, k.name, max(k.code), sum(k.amount) from (
      select b.firm, trim(b.name) name, b.code, b.amount from public.debt_rows b where b.upload_id = base.id
      union all
      select p.firm, trim(p.name), p.code, -p.amount from public.debt_pays p where p.created_at > base.uploaded_at
        and exists (select 1 from public.debt_rows b where b.upload_id = base.id and b.firm = p.firm and trim(b.name) = trim(p.name))
    ) k group by k.firm, k.name;
  end if;
  delete from public.debt_uploads where as_of = p_as_of;
  insert into public.debt_uploads(as_of, file_name, uploaded_by, by_name) values (p_as_of, left(p_file, 200), auth.uid(), who) returning * into u;
  insert into public.debt_rows(upload_id, firm, code, name, amount, prev)
  select u.id, x.firm, x.code, x.name, x.amount, (select round(d.amount, 2) from _dbase d where d.firm = x.firm and d.name = x.name)
    from (select left(coalesce(nullif(trim(r->>'firm'), ''), '—'), 40) firm, left(max(nullif(trim(r->>'code'), '')), 40) code,
                 left(trim(r->>'name'), 200) name, round(sum(coalesce((r->>'amount')::numeric, 0)), 2) amount
            from jsonb_array_elements(p_rows) r where nullif(trim(r->>'name'), '') is not null
           group by 1, 3) x;
  get diagnostics n = row_count;
  insert into public.debt_rows(upload_id, firm, code, name, amount, prev, gone)
  select u.id, d.firm, d.code, d.name, 0, round(d.amount, 2), true from _dbase d
   where d.amount > 0.5 and not exists (select 1 from public.debt_rows r where r.upload_id = u.id and r.firm = d.firm and trim(r.name) = d.name);
  return jsonb_build_object('ok', true, 'id', u.id, 'rows', n);
end $$;
revoke all on function public.debt_pay(text, text, numeric, date, text), public.debt_pay_edit(bigint, numeric, date, text), public.debt_upload(date, text, jsonb) from public, anon;
grant execute on function public.debt_pay(text, text, numeric, date, text), public.debt_pay_edit(bigint, numeric, date, text), public.debt_upload(date, text, jsonb) to authenticated;
revoke all on function public._debt_who(), public._debt_amt(numeric) from public, anon;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_nocar.sql
-- ===================================================================
-- «Не на машине» (08.12.2026): работник приехал без своей машины (маршрутка и т.п.) и не может
-- отметиться в приложении, потому что нужно фото одометра. Директор отмечает его приход/уход в админке.
-- Такой день: без одометра, без пробега, топливо за него не считается.
-- Можно запускать повторно.
alter table public.shifts add column if not exists no_car boolean not null default false;
alter table public.shifts add column if not exists manual_by text;

create or replace function public.admin_shift_start(p_staff uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.shifts; who text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not exists(select 1 from public.staff where id = p_staff and status = 'approved') then return jsonb_build_object('error', 'BAD_STAFF'); end if;
  if exists(select 1 from public.shifts where staff_id = p_staff and end_at is null) then return jsonb_build_object('error', 'ALREADY_OPEN'); end if;
  who := public._actor_name(auth.uid());
  insert into public.shifts(staff_id, start_at, no_car, manual_by, start_device) values (p_staff, now(), true, who, 'admin') returning * into r;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (p_staff, false, 'Աշխատանքային օրը սկսված է', 'Նշել է՝ ' || coalesce(who, 'տնօրենը') || ' · առանց մեքենայի։ Օրվա վերջում նույնպես կնշի տնօրենը։', 'shift');
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

create or replace function public.admin_shift_end(p_shift uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.shifts;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into r from public.shifts where id = p_shift;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.end_at is not null then return jsonb_build_object('error', 'ALREADY_CLOSED'); end if;
  if not r.no_car then return jsonb_build_object('error', 'NOT_MANUAL'); end if;
  update public.shifts set end_at = now(), end_device = 'admin' where id = p_shift;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (r.staff_id, false, 'Աշխատանքային օրն ավարտված է', 'Նշել է՝ ' || coalesce(public._actor_name(auth.uid()), 'տնօրենը'), 'shift');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_shift_start(uuid), public.admin_shift_end(uuid) from public, anon;
grant execute on function public.admin_shift_start(uuid), public.admin_shift_end(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_place_admin.sql
-- ===================================================================
-- Объекты: стадии работы и закрытые поля (09.12.2026).
-- Отдельная таблица, видна ТОЛЬКО администраторам: цена работы, расчёт со строителями,
-- группа, логин/пароль инвертора, текущая стадия. Таблица places читается всеми работниками,
-- поэтому эти данные в неё класть нельзя.
-- Стадии: 0 Չափագրում հայտ · 1 Նախագծային փուլ · 2 Բանկային կամ պայմանագրային փուլ · 3 ՀԷՑ փուլ
--         4 Առաքում · 5 Տեղադրում · 6 Բանկային · 7 = завершён
-- Можно запускать повторно.
create table if not exists public.place_admin(
  place_id uuid primary key references public.places(id) on delete cascade,
  stage int not null default 0 check (stage between 0 and 7),
  stage_log jsonb not null default '[]'::jsonb,
  price numeric(14,2),
  builders_ask numeric(14,2),
  builders_paid numeric(14,2),
  team text,
  inv_login text,
  inv_pass text,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.place_admin enable row level security;
do $$ begin
  drop policy if exists place_admin_all on public.place_admin;
  create policy place_admin_all on public.place_admin for all to authenticated using (public.is_admin()) with check (public.is_admin());
end $$;
grant select, insert, update, delete on public.place_admin to authenticated;
notify pgrst, 'reload schema';
-- Счета в банке (остатки вводит кассир вручную) и ожидаемый приход с партнёром и фирмой.
-- Только добавления: существующие таблицы, функции и данные не меняются. Можно запускать повторно.

create table if not exists public.bank_accounts(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  firm text check (firm is null or firm in ('ae','eb','common')),
  balance bigint not null default 0,
  active boolean not null default true,
  updated_at timestamptz,          -- когда последний раз вписан остаток
  updated_by text,
  created_at timestamptz not null default now(),
  created_by text
);
create table if not exists public.bank_balance_log(
  id bigserial primary key,
  account_id uuid not null references public.bank_accounts(id) on delete cascade,
  at timestamptz not null default now(),
  balance bigint not null,
  by_name text
);
create index if not exists bank_balance_log_acc on public.bank_balance_log(account_id, at);
alter table public.bank_accounts enable row level security;
alter table public.bank_balance_log enable row level security;
do $$ begin
  drop policy if exists bank_acc_read on public.bank_accounts;
  create policy bank_acc_read on public.bank_accounts for select to authenticated using (public.is_admin() or public._is_cashier());
  drop policy if exists bank_log_read on public.bank_balance_log;
  create policy bank_log_read on public.bank_balance_log for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

-- кто действует: директор или кассир с открытой кассой
create or replace function public._bank_actor(p_device text, out who text, out err text)
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); return; end if;
  s := public._staff();
  if s.id is null or not coalesce(s.is_cashier, false) then err := 'NOT_CASHIER'; return; end if;
  err := public._cash_guard(s, p_device);
  who := s.name;
end $$;
revoke all on function public._bank_actor(text) from public, anon, authenticated;

-- завести счёт (p_id пусто) или изменить название / фирму / убрать из списка
create or replace function public.bank_acc_save(p_id uuid, p_name text, p_firm text default null, p_active boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); x public.bank_accounts;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    insert into public.bank_accounts(name, firm, created_by) values (n, f, a.who) returning * into x;
  else
    update public.bank_accounts set name = coalesce(n, name), firm = f, active = coalesce(p_active, true) where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

-- вписать остаток по счёту (история сохраняется)
create or replace function public.bank_bal_set(p_id uuid, p_balance bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.bank_accounts;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_balance is null or p_balance < -100000000000 or p_balance > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.bank_accounts set balance = p_balance, updated_at = now(), updated_by = a.who where id = p_id and active returning * into x;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  insert into public.bank_balance_log(account_id, balance, by_name) values (x.id, p_balance, a.who);
  return to_jsonb(x);
end $$;
revoke all on function public.bank_acc_save(uuid, text, text, boolean, text), public.bank_bal_set(uuid, bigint, text) from public, anon;
grant execute on function public.bank_acc_save(uuid, text, text, boolean, text), public.bank_bal_set(uuid, bigint, text) to authenticated;

-- ожидаемый приход без объекта: то же, что exp_add, плюс партнёр и фирма. Сама exp_add не меняется.
create or replace function public.exp_add2(p_kind text, p_amount int, p_source text, p_due date default null, p_device text default null,
                                           p_partner text default null, p_firm text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; f text := nullif(trim(coalesce(p_firm, '')), ''); pt text := nullif(left(trim(coalesce(p_partner, '')), 120), '');
begin
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  r := public.exp_add(p_kind, p_amount, coalesce(nullif(trim(coalesce(p_source, '')), ''), pt), p_due, p_device);
  if r ? 'error' then return r; end if;
  update public.cash_expected set partner = pt, firm = coalesce(f, firm) where id = (r->>'id')::uuid;
  return r || jsonb_build_object('partner', pt, 'firm', f);
end $$;
revoke all on function public.exp_add2(text, int, text, date, text, text, text) from public, anon;
grant execute on function public.exp_add2(text, int, text, date, text, text, text) to authenticated;

-- когда ожидаемые наличные получены, партнёр переходит в запись прихода кассы (как фирма в _firm_pay_ins)
create or replace function public._partner_pay_ins() returns trigger language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if coalesce(new.how, '') <> 'cash' then return new; end if;
  select partner into p from public.cash_expected where id = new.exp_id;
  if p is null then return new; end if;
  update public.cash_ledger set partner = p
   where id = (select id from public.cash_ledger where kind = 'topup' and partner is null and amount = new.amount and at = now() order by id desc limit 1);
  return new;
end $$;
drop trigger if exists partner_pay_ins on public.cash_expected_log;
create trigger partner_pay_ins after insert on public.cash_expected_log for each row execute function public._partner_pay_ins();
revoke all on function public._partner_pay_ins() from public, anon, authenticated;

notify pgrst, 'reload schema';
-- Чек (фото) к запросу денег с компьютера или к уже созданному запросу; продление открытой кассы, пока кассир работает на странице.
-- Только добавления. Можно запускать повторно.
create or replace function public.req_attach(p_id uuid, p_path text, p_name text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.cash_requests; e text; role text; uid uuid := auth.uid();
begin
  select * into r from public.cash_requests where id = p_id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then role := 'admin';
  else
    s := public._staff();
    if s.is_cashier then
      role := 'cashier';
      e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    elsif r.requester_id = s.id then role := 'worker';
    else return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  if r.status in ('cancelled','rejected') then return jsonb_build_object('error', 'REQ_CLOSED'); end if;
  if p_path is null or p_path not like uid::text || '/%' then return jsonb_build_object('error', 'BAD_PATH'); end if;
  if (select count(*) from public.cash_request_log where request_id = r.id and kind = 'photo') >= 20 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  perform public._req_log(r.id, uid, role, 'photo', null, nullif(left(trim(coalesce(p_name, '')), 120), ''), p_path);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.req_attach(uuid, text, text, text) from public, anon;
grant execute on function public.req_attach(uuid, text, text, text) to authenticated;

-- касса уже открыта и кассир работает на странице: продлить ещё на 15 минут. Закрытую кассу не открывает.
create or replace function public.cash_touch() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff set cash_unlock_until = now() + interval '15 minutes', cash_last_act = now()
   where id = auth.uid() and status = 'approved' and is_cashier and web_access
     and cash_unlock_until is not null and cash_unlock_until > now();
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;
revoke all on function public.cash_touch() from public, anon;
grant execute on function public.cash_touch() to authenticated;
notify pgrst, 'reload schema';
-- Стадии объектов: справочник стадий по фирмам, текущая стадия у объекта и история переходов.
-- Только добавления. Можно запускать повторно.
create table if not exists public.stage_defs(
  firm text not null check (firm in ('ae','eb')),
  idx int not null,
  name text not null,
  kind text,
  role text,
  grp text,
  lim_days int not null default 0,
  per10 boolean not null default false,
  primary key (firm, idx)
);
insert into public.stage_defs(firm, idx, name, kind, role, grp, lim_days, per10) values
('ae',0,'Չափագրում','meas','meas',null,2,false),
('ae',1,'3D մոդելավորում',null,'design',null,2,false),
('ae',2,'Գնառաջարկ','offer','meas',null,1,false),
('ae',3,'Վարկավորում կամ կանխավճար','fin','office',null,2,false),
('ae',4,'ՀԷՑ / տեխ. պայման',null,'office',null,2,false),
('ae',5,'Շինապրանքի առաքում',null,'supply',null,2,false),
('ae',6,'Շինարարական փուլ','build','build',null,3,true),
('ae',7,'Որակի վերահսկում','qc','qc',null,2,false),
('ae',8,'Ավարտական փուլ','final','office',null,0,false),
('ae',9,'Ֆինանսական փուլ','money','office',null,0,false),
('eb',0,'Չափագրում','meas','meas','Նախագծում',2,false),
('eb',1,'Տեխ. պայման','tp','office','Նախագծում',0,false),
('eb',2,'URBAN համաձայնություն',null,'office','Նախագծում',0,false),
('eb',3,'Պայմանագրային փուլ',null,'office','Նախագծում',1,false),
('eb',4,'Նախագիծ՝ ամբողջական',null,'design','Նախագծում',5,false),
('eb',5,'Գնառաջարկ / էսքիզ','offer','meas','Նախագծում',0,false),
('eb',6,'ՀԷՑ համաձայնություն',null,'office','Նախագծում',0,false),
('eb',7,'Նախագծման ավարտ',null,'design','Նախագծում',0,false),
('eb',8,'Շին. պրոցեսի մեկնարկ',null,'office','Շինարարություն',0,false),
('eb',9,'Տեխզննում և նոր օբյեկտի ձևավորում',null,'meas','Շինարարություն',0,false),
('eb',10,'Գնառաջարկ','offer','meas','Շինարարություն',0,false),
('eb',11,'Պայմանագիր','fin','office','Շինարարություն',0,false),
('eb',12,'Ապրանքի գնում',null,'supply','Շինարարություն',0,false),
('eb',13,'Շին. խմբի բանակցություն','crew','build','Շինարարություն',0,false),
('eb',14,'Շին. խմբի հրահանգավորում',null,'build','Շինարարություն',0,false),
('eb',15,'Շին. աշխատանքների սկիզբ','start','build','Շինարարություն',0,false),
('eb',16,'Հիմնական ապրանքի մատակարարում',null,'supply','Շինարարություն',0,false),
('eb',17,'Ընթացիկ առաքում','rep','supply','Շինարարություն',0,false),
('eb',18,'Ավարտ','qc','qc','Շինարարություն',0,false),
('eb',19,'7/9 արձանագրություն',null,'office','Հանձնում',0,false),
('eb',20,'Տեսչականի դիմում',null,'office','Հանձնում',0,false),
('eb',21,'Տեսչական կամ ԷլՏեխ','pick','office','Հանձնում',0,false),
('eb',22,'Տեսչական ստուգայց','insp','office','Հանձնում',0,false),
('eb',23,'Լարման տակ դնելու կարգադրություն',null,'office','Հանձնում',0,false),
('eb',24,'Հանձնված է','money','office','Հանձնում',0,false)
on conflict (firm, idx) do nothing;
alter table public.places add column if not exists stage int;
alter table public.places add column if not exists stage_at timestamptz;
alter table public.places add column if not exists stage_done boolean not null default false;
create table if not exists public.place_stage_log(
  id bigserial primary key,
  place_id uuid not null references public.places(id) on delete cascade,
  at timestamptz not null default now(),
  from_stage int,
  to_stage int,
  done boolean not null default false,
  by_name text,
  note text
);
create index if not exists place_stage_log_place on public.place_stage_log(place_id, at);
alter table public.stage_defs enable row level security;
alter table public.place_stage_log enable row level security;
do $$ begin
  drop policy if exists stage_defs_read on public.stage_defs;
  create policy stage_defs_read on public.stage_defs for select to authenticated using (true);
  drop policy if exists place_stage_log_read on public.place_stage_log;
  create policy place_stage_log_read on public.place_stage_log for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

-- поставить объект на стадию / снять со стадий (p_stage пусто) / отметить завершённым: директор или кассир
create or replace function public.place_stage_set(p_place uuid, p_stage int, p_done boolean default false, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; d boolean := coalesce(p_done, false);
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = x.firm and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  else d := false;
  end if;
  if x.stage is not distinct from p_stage and x.stage_done = d then return jsonb_build_object('ok', true, 'same', true); end if;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note)
    values (x.id, x.stage, p_stage, d, a.who, nullif(left(trim(coalesce(p_note, '')), 300), ''));
  update public.places set stage = p_stage, stage_done = d,
         stage_at = case when x.stage is distinct from p_stage then now() else coalesce(stage_at, now()) end
   where id = x.id;
  return jsonb_build_object('ok', true);
end $$;
-- срок стадии в днях: директор или кассир
create or replace function public.stage_def_save(p_firm text, p_idx int, p_lim int, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_lim is null or p_lim < 0 or p_lim > 365 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.stage_defs set lim_days = p_lim where firm = p_firm and idx = p_idx; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_stage_set(uuid, int, boolean, text, text), public.stage_def_save(text, int, int, text) from public, anon;
grant execute on function public.place_stage_set(uuid, int, boolean, text, text), public.stage_def_save(text, int, int, text) to authenticated;
notify pgrst, 'reload schema';

-- 12.12: cash_touch — продление не дольше часа после последнего настоящего действия
create or replace function public.cash_touch() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff
     set cash_unlock_until = least(now() + interval '15 minutes', cash_last_act + interval '75 minutes')
   where id = auth.uid() and status = 'approved' and is_cashier and web_access
     and cash_unlock_until is not null and cash_unlock_until > now()
     and cash_last_act is not null and cash_last_act > now() - interval '60 minutes';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;
revoke all on function public.cash_touch() from public, anon;
grant execute on function public.cash_touch() to authenticated;
-- Ожидаемый приход без объекта (в т.ч. старый долг): указать сотрудника, через которого приходят деньги.
-- Тогда каждая записанная оплата уходит ему на подтверждение (существующий механизм pay_ack). Только добавления.
create or replace function public.exp_set_staff(p_id uuid, p_staff uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.cash_expected; nm text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.cash_expected where id = p_id and status <> 'cancelled' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_staff is not null then
    select name into nm from public.staff where id = p_staff and status = 'approved';
    if nm is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  update public.cash_expected set staff_id = p_staff, brought_name = nm, origin = coalesce(origin, 'cashier') where id = x.id;
  return jsonb_build_object('ok', true, 'name', nm);
end $$;
revoke all on function public.exp_set_staff(uuid, uuid, text) from public, anon;
grant execute on function public.exp_set_staff(uuid, uuid, text) to authenticated;

drop function if exists public.exp_add2(text, int, text, date, text, text, text);
create or replace function public.exp_add2(p_kind text, p_amount int, p_source text, p_due date default null, p_device text default null,
                                           p_partner text default null, p_firm text default null, p_staff uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; f text := nullif(trim(coalesce(p_firm, '')), ''); pt text := nullif(left(trim(coalesce(p_partner, '')), 120), ''); nm text;
begin
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_staff is not null then
    select name into nm from public.staff where id = p_staff and status = 'approved';
    if nm is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  r := public.exp_add(p_kind, p_amount, coalesce(nullif(trim(coalesce(p_source, '')), ''), pt), p_due, p_device);
  if r ? 'error' then return r; end if;
  update public.cash_expected set partner = pt, firm = coalesce(f, firm),
         staff_id = coalesce(p_staff, staff_id), brought_name = coalesce(nm, brought_name),
         origin = case when p_staff is not null then coalesce(origin, 'cashier') else origin end
   where id = (r->>'id')::uuid;
  return r || jsonb_build_object('partner', pt, 'firm', f, 'staff', nm);
end $$;
revoke all on function public.exp_add2(text, int, text, date, text, text, text, uuid) from public, anon;
grant execute on function public.exp_add2(text, int, text, date, text, text, text, uuid) to authenticated;
notify pgrst, 'reload schema';
-- Расходы для раздела «Գումար»: ежемесячные фиксированные расходы, прогноз расходов по объекту, привязка запроса денег к объекту.
-- Только добавления. Можно запускать повторно.
create table if not exists public.fixed_costs(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount bigint not null default 0 check (amount >= 0),
  firm text check (firm is null or firm in ('ae','eb','common')),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text,
  created_at timestamptz not null default now()
);
alter table public.fixed_costs enable row level security;
do $$ begin
  drop policy if exists fixed_costs_read on public.fixed_costs;
  create policy fixed_costs_read on public.fixed_costs for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;
create or replace function public.fixed_cost_save(p_id uuid, p_name text, p_amount bigint, p_firm text default null, p_active boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); x public.fixed_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    insert into public.fixed_costs(name, amount, firm, updated_by) values (n, p_amount, f, a.who) returning * into x;
  else
    update public.fixed_costs set name = coalesce(n, name), amount = p_amount, firm = coalesce(f, firm), active = coalesce(p_active, true), updated_at = now(), updated_by = a.who
     where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

alter table public.places add column if not exists forecast bigint;
create or replace function public.place_forecast_set(p_place uuid, p_amount bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_amount is not null and (p_amount < 0 or p_amount > 100000000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.places set forecast = p_amount where id = p_place; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

alter table public.cash_requests add column if not exists place_id uuid references public.places(id) on delete set null;
create index if not exists cash_requests_place on public.cash_requests(place_id) where place_id is not null;
create or replace function public.req_set_place(p_id uuid, p_place uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; pf text; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_place is not null then
    select firm into pf from public.places where id = p_place;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  update public.cash_requests set place_id = p_place, firm = coalesce(firm, pf) where id = p_id; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.fixed_cost_save(uuid, text, bigint, text, boolean, text), public.place_forecast_set(uuid, bigint, text), public.req_set_place(uuid, uuid, text) from public, anon;
grant execute on function public.fixed_cost_save(uuid, text, bigint, text, boolean, text), public.place_forecast_set(uuid, bigint, text), public.req_set_place(uuid, uuid, text) to authenticated;
notify pgrst, 'reload schema';
-- Раздел «Գումար» по схеме директора: банк делится на Արև / Սոլար, прогноз по объекту — три вида, незапланированные расходы.
-- Только добавления. Можно запускать повторно.
alter table public.bank_accounts add column if not exists grp text check (grp is null or grp in ('arev','solar'));
update public.bank_accounts set grp = 'arev' where grp is null;
create or replace function public.bank_acc_save2(p_id uuid, p_name text, p_grp text, p_active boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); x public.bank_accounts;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_grp is null or p_grp not in ('arev','solar') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    insert into public.bank_accounts(name, grp, created_by) values (n, p_grp, a.who) returning * into x;
  else
    update public.bank_accounts set name = coalesce(n, name), grp = p_grp, active = coalesce(p_active, true) where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

alter table public.places add column if not exists forecast_mat bigint;
alter table public.places add column if not exists forecast_work bigint;
alter table public.places add column if not exists forecast_mech bigint;
create or replace function public.place_forecast_set3(p_place uuid, p_mat bigint, p_work bigint, p_mech bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if least(coalesce(p_mat, 0), coalesce(p_work, 0), coalesce(p_mech, 0)) < 0 or greatest(coalesce(p_mat, 0), coalesce(p_work, 0), coalesce(p_mech, 0)) > 100000000000 then
    return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.places set forecast_mat = p_mat, forecast_work = p_work, forecast_mech = p_mech,
         forecast = case when p_mat is null and p_work is null and p_mech is null then null else coalesce(p_mat, 0) + coalesce(p_work, 0) + coalesce(p_mech, 0) end
   where id = p_place; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

create table if not exists public.unplanned_costs(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount bigint not null check (amount > 0),
  firm text check (firm is null or firm in ('ae','eb','common')),
  state text not null default 'open' check (state in ('open','paid','cancel')),
  created_at timestamptz not null default now(),
  by_name text,
  closed_at timestamptz
);
alter table public.unplanned_costs enable row level security;
do $$ begin
  drop policy if exists unplanned_costs_read on public.unplanned_costs;
  create policy unplanned_costs_read on public.unplanned_costs for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;
-- добавить (p_id пусто) или закрыть: 'paid' — оплачено, 'cancel' — убрать
create or replace function public.unplanned_save(p_id uuid, p_name text, p_amount bigint, p_firm text default null, p_state text default 'open', p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 120), ''); x public.unplanned_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    if p_amount is null or p_amount <= 0 or p_amount > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
    insert into public.unplanned_costs(name, amount, firm, by_name) values (n, p_amount, f, a.who) returning * into x;
  else
    if p_state not in ('open','paid','cancel') then return jsonb_build_object('error', 'BAD_DECISION'); end if;
    update public.unplanned_costs set state = p_state, closed_at = case when p_state = 'open' then null else now() end where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;
revoke all on function public.bank_acc_save2(uuid, text, text, boolean, text), public.place_forecast_set3(uuid, bigint, bigint, bigint, text), public.unplanned_save(uuid, text, bigint, text, text, text) from public, anon;
grant execute on function public.bank_acc_save2(uuid, text, text, boolean, text), public.place_forecast_set3(uuid, bigint, bigint, bigint, text), public.unplanned_save(uuid, text, bigint, text, text, text) to authenticated;
notify pgrst, 'reload schema';


-- ===== migration_fix_skip.sql =====
-- Постоянные расходы: «в этом месяце уже оплачено» — строка не считается до конца месяца, со следующего считается снова
alter table public.fixed_costs add column if not exists skip_month text;
create or replace function public.fixed_cost_skip(p_id uuid, p_skip boolean, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.fixed_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  update public.fixed_costs set skip_month = case when coalesce(p_skip, true) then to_char(now() at time zone 'Asia/Yerevan', 'YYYY-MM') else null end,
         updated_at = now(), updated_by = a.who where id = p_id returning * into x;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return to_jsonb(x);
end $$;
revoke all on function public.fixed_cost_skip(uuid, boolean, text) from public, anon;
grant execute on function public.fixed_cost_skip(uuid, boolean, text) to authenticated;
notify pgrst, 'reload schema';


-- ===== migration_cash_sid.sql =====
-- Касса на компьютере: открытие привязано к конкретному входу (сеансу браузера), а не к человеку.
-- Раньше «касса открыта» хранилось у сотрудника: пока Тамара работала на своём компьютере,
-- касса без всякого кода открывалась в любом другом браузере/устройстве, где выполнен её вход.
alter table public.staff add column if not exists cash_unlock_sid text;
alter table public.staff add column if not exists cash_totp_sid text;

create or replace function public._cash_sid() returns text
language sql stable as $$ select nullif(auth.jwt()->>'session_id', '') $$;

-- чтобы не прерывать работу кассира прямо сейчас: открытым остаётся тот вход, где был введён код Google Authenticator
update public.staff s set cash_unlock_sid = x.sid, cash_totp_sid = x.sid
  from (select distinct on (user_id) user_id, id::text as sid from auth.sessions where aal::text = 'aal2' order by user_id, updated_at desc nulls last) x
 where x.user_id = s.id and s.is_cashier and s.cash_unlock_sid is null;

create or replace function public._cash_guard(s public.staff, p_device text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_device = 'web' then
    if not s.web_access then return 'WEB_NOT_ALLOWED'; end if;
    -- кассир на компьютере: нужен разблокированный сеанс (кассовый PIN) именно в этом входе; действие продлевает его на 15 минут
    if s.is_cashier then
      if s.cash_pin_hash is null then return 'NO_PIN'; end if;
      if s.cash_unlock_until is null or s.cash_unlock_until < now() then return 'LOCKED'; end if;
      if s.cash_unlock_sid is null or s.cash_unlock_sid is distinct from public._cash_sid() then return 'LOCKED'; end if;
      update public.staff set cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
    end if;
    return null;
  end if;
  return public._guard(s, p_device, false);
end $$;

create or replace function public.cash_pin_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; tt boolean; un boolean; sid text;
begin
  s := public._staff();
  sid := public._cash_sid();
  tt := public._has_totp(s.id);
  un := s.cash_unlock_until is not null and s.cash_unlock_until > now() and s.cash_unlock_sid is not null and s.cash_unlock_sid = sid;
  return jsonb_build_object('set', s.cash_pin_hash is not null,
    'unlocked', un,
    'totp', tt,
    -- больше часа без действий или новый вход (другой браузер/устройство): PIN не подходит, нужен код из Google Authenticator
    'need_totp', tt and not un and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour' or s.cash_totp_sid is distinct from sid),
    'locked_until', case when s.cash_pin_locked_until > now() then s.cash_pin_locked_until end);
end $$;

create or replace function public.cash_set_pin(p_pin text, p_old text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; salt text;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('error', 'BAD_PIN_FORMAT'); end if;
  if s.cash_pin_hash is not null then
    if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
    if p_old is null or split_part(s.cash_pin_hash, '$', 2) <> public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), p_old) then
      return jsonb_build_object('error', 'PIN_WRONG');
    end if;
  end if;
  salt := replace(gen_random_uuid()::text, '-', '');
  update public.staff set cash_pin_hash = salt || '$' || public._cash_pin_hash(salt, p_pin), cash_pin_fails = 0,
         cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now(),
         cash_unlock_sid = public._cash_sid() where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cash_unlock(p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; fails int; sid text;
begin
  s := public._staff();
  sid := public._cash_sid();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if sid is null then return jsonb_build_object('error', 'LOCKED'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
  if public._has_totp(s.id) and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour' or s.cash_totp_sid is distinct from sid) then
    return jsonb_build_object('error', 'NEED_TOTP');
  end if;
  if split_part(s.cash_pin_hash, '$', 2) = public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), coalesce(p_pin, '')) then
    update public.staff set cash_pin_fails = 0, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now(), cash_unlock_sid = sid where id = s.id;
    return jsonb_build_object('ok', true);
  end if;
  fails := s.cash_pin_fails + 1;
  if fails >= 5 then
    update public.staff set cash_pin_fails = 0, cash_pin_locked_until = now() + interval '15 minutes', cash_unlock_until = null where id = s.id;
    insert into public.alerts(staff_id, level, kind, message)
    values (s.id, 'bad', 'cash', 'Кассовый PIN введён неверно 5 раз подряд (' || s.name || '). Касса на компьютере заблокирована на 15 минут.');
    return jsonb_build_object('error', 'PIN_LOCKED', 'until', now() + interval '15 minutes');
  end if;
  update public.staff set cash_pin_fails = fails where id = s.id;
  return jsonb_build_object('error', 'PIN_WRONG', 'left', 5 - fails);
end $$;

create or replace function public.cash_lock() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  -- закрыть кассу может только тот вход, в котором она открыта (чужая вкладка не выбьет работающего кассира)
  update public.staff set cash_unlock_until = null
   where id = auth.uid() and (cash_unlock_sid is null or cash_unlock_sid is not distinct from public._cash_sid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cash_unlock_totp() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; ts bigint; sid text;
begin
  s := public._staff();
  sid := public._cash_sid();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if sid is null then return jsonb_build_object('error', 'LOCKED'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if not public._has_totp(s.id) then return jsonb_build_object('error', 'NO_TOTP'); end if;
  if coalesce(auth.jwt()->>'aal', '') <> 'aal2' then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  select max((a->>'timestamp')::bigint) into ts from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a where a->>'method' = 'totp';
  if ts is null or ts < extract(epoch from now())::bigint - 180 then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  update public.staff set cash_pin_fails = 0, cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now(),
         cash_unlock_sid = sid, cash_totp_sid = sid where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cash_touch() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff
     set cash_unlock_until = least(now() + interval '15 minutes', cash_last_act + interval '75 minutes')
   where id = auth.uid() and status = 'approved' and is_cashier and web_access
     and cash_unlock_until is not null and cash_unlock_until > now()
     and cash_unlock_sid is not null and cash_unlock_sid is not distinct from public._cash_sid()
     and cash_last_act is not null and cash_last_act > now() - interval '60 minutes';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;

revoke all on function public._cash_sid() from public, anon;
grant execute on function public._cash_sid() to authenticated;
notify pgrst, 'reload schema';


-- ===== migration_exp_place.sql =====
-- Ожидаемый приход без объекта (заказ работника или запись кассы) → настоящий объект.
-- Создаёт объект с тем же именем, фирмой и местом (если оно было в заказе) и привязывает приход к нему.
create or replace function public.exp_make_place(p_exp uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.cash_expected; r jsonb; pid uuid; nm text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.cash_expected where id = p_exp for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.status <> 'open' then return jsonb_build_object('error', 'CLOSED'); end if;
  if x.place_id is not null then return jsonb_build_object('error', 'HAS_PLACE'); end if;
  nm := coalesce(nullif(trim(coalesce(x.partner, '')), ''), nullif(trim(coalesce(x.source, '')), ''));
  if nm is null then return jsonb_build_object('error', 'EMPTY'); end if;
  r := public.place_add(nm, x.lat, x.lng, nm, null, null, null, 'client', 200, true);
  if r ? 'error' or (r->>'id') is null then return r; end if;
  pid := (r->>'id')::uuid;
  update public.places set firm = coalesce(x.firm, firm) where id = pid;
  update public.cash_expected set place_id = pid where id = x.id;
  return jsonb_build_object('ok', true, 'place_id', pid, 'name', r->>'name', 'no_location', (r->>'no_location')::boolean);
end $$;
revoke all on function public.exp_make_place(uuid, text) from public, anon;
grant execute on function public.exp_make_place(uuid, text) to authenticated;
notify pgrst, 'reload schema';


-- ===== migration_exp_refuse.sql =====
-- «Клиент отказался»: отмена ожидаемого прихода с комментарием (причина видна директору в журнале)
alter table public.cash_expected add column if not exists close_note text;
create or replace function public.exp_refuse(p_id uuid, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.exp_close(p_id, false, p_device);
  if r ? 'error' then return r; end if;
  update public.cash_expected set close_note = nullif(left(trim(coalesce(p_note, '')), 500), '') where id = p_id and status = 'cancelled';
  return r;
end $$;
revoke all on function public.exp_refuse(uuid, text, text) from public, anon;
grant execute on function public.exp_refuse(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';


-- ===== migration_place_files.sql =====
-- Файлы объекта (договор, проект, акты, фото): прикрепляет кассир или директор, видят оба.
create table if not exists public.place_files(
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  path text not null,
  name text,
  by_id uuid,
  by_name text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists place_files_place on public.place_files(place_id);
alter table public.place_files enable row level security;
drop policy if exists place_files_read on public.place_files;
create policy place_files_read on public.place_files for select to authenticated
  using (public.is_admin() or public._is_cashier());

create or replace function public.place_file_add(p_place uuid, p_path text, p_name text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; uid uuid := auth.uid(); x public.place_files;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if not exists(select 1 from public.places where id = p_place) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_path is null or p_path not like uid::text || '/%' then return jsonb_build_object('error', 'BAD_PATH'); end if;
  if (select count(*) from public.place_files where place_id = p_place and deleted_at is null) >= 60 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  insert into public.place_files(place_id, path, name, by_id, by_name)
  values (p_place, p_path, nullif(left(trim(coalesce(p_name, '')), 160), ''), uid, a.who) returning * into x;
  return to_jsonb(x);
end $$;

create or replace function public.place_file_del(p_id uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.place_files;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  update public.place_files set deleted_at = now(), deleted_by = a.who where id = p_id and deleted_at is null returning * into x;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.place_file_add(uuid, text, text, text) from public, anon;
grant execute on function public.place_file_add(uuid, text, text, text) to authenticated;
revoke all on function public.place_file_del(uuid, text) from public, anon;
grant execute on function public.place_file_del(uuid, text) to authenticated;

-- сам файл в хранилище читают директор и кассир (пока файл не удалён из объекта)
do $$ begin
  drop policy if exists photos_read_place on storage.objects;
  create policy photos_read_place on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(
      select 1 from public.place_files f
       where f.path = storage.objects.name and f.deleted_at is null
         and (public.is_admin() or public._is_cashier())));
end $$;
notify pgrst, 'reload schema';

-- ===== migration_clients.sql =====
-- ===================================================================
-- Клиенты (15.12.2026)
--  1) заявку (клиента) может завести кассир: кто замерил / кому передать замер, «ждёт замера», фирма;
--  2) передача другому сотруднику (holder), возврат в кассу, отметка «замер сделан»;
--  3) комментарии и файлы к заявке может добавлять и тот, у кого она сейчас; у файла хранится имя;
--  4) законченный объект (стадии закрыты, денег не ждём) можно отправить в «клиенты» и вернуть обратно.
-- Только добавляет: существующие строки и приложение работников не меняются. Можно запускать повторно.
-- ===================================================================
alter table public.leads add column if not exists holder_id uuid references public.staff(id);
alter table public.leads add column if not exists holder_name text;
alter table public.leads add column if not exists need_meas boolean not null default false;
alter table public.leads add column if not exists added_by text;
alter table public.leads add column if not exists firm text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'leads_firm_chk') then
    alter table public.leads add constraint leads_firm_chk check (firm is null or firm in ('ae','eb'));
  end if;
end $$;
alter table public.places add column if not exists client_at timestamptz;
alter table public.places add column if not exists client_by text;

-- заявку видит ещё и тот, кому её передали
do $$ begin
  drop policy if exists leads_read on public.leads;
  create policy leads_read on public.leads for select to authenticated
    using (public.is_admin() or public._is_cashier() or staff_id = auth.uid() or holder_id = auth.uid());
end $$;
create or replace function public._lead_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.leads l, jsonb_array_elements(l.photos) p
                 where p->>'path' = p_name and (l.staff_id = auth.uid() or l.holder_id = auth.uid() or public._is_cashier())) $$;
revoke all on function public._lead_photo_ok(text) from public, anon;
grant execute on function public._lead_photo_ok(text) to authenticated;

-- файлы заявки: только свои загруженные, не больше 12; сохраняем имя файла
create or replace function public._lead_files(p_files jsonb, p_by text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('path', f->>'path', 'by', p_by, 'name', nullif(left(f->>'name', 120), '')))), '[]'::jsonb)
    from (select f from jsonb_array_elements(case when jsonb_typeof(p_files) = 'array' then p_files else '[]'::jsonb end) f limit 12) q
   where (f->>'path') like auth.uid()::text || '/%' $$;
revoke all on function public._lead_files(jsonb, text) from public, anon, authenticated;

-- комментарий / файлы: автор, тот у кого заявка сейчас, кассир, директор (пока заявка не закрыта)
create or replace function public.lead_note(p_id uuid, p_text text, p_photos jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; fl jsonb; t text;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  elsif r.holder_id = auth.uid() then who := coalesce(r.holder_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  t := nullif(left(trim(coalesce(p_text, '')), 1000), '');
  fl := public._lead_files(p_photos, who);
  if t is null and jsonb_array_length(fl) = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  update public.leads set photos = photos || fl where id = p_id;
  perform public._lead_log(p_id, who, role, coalesce(t, '') || case when jsonb_array_length(fl) > 0 then case when t is null then '' else ' · ' end || '📎 ×' || jsonb_array_length(fl) else '' end);
  return jsonb_build_object('ok', true);
end $$;

-- кассир / директор заводит клиента сам
create or replace function public.lead_add_cashier(p_client text, p_phone text, p_address text, p_equipment text, p_price int, p_note text,
  p_staff uuid, p_need_meas boolean default false, p_firm text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; role text; st public.staff; r public.leads; cl text; eq text; nm boolean := coalesce(p_need_meas, false);
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if not nm and p_price is null then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  if p_firm is not null and p_firm not in ('ae','eb') then p_firm := null; end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  insert into public.leads(staff_id, staff_name, client_name, phone, address, note, equipment, equipment0, price, price0,
                           need_meas, holder_id, holder_name, added_by, firm)
  values (st.id, st.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price,
          nm, case when nm then st.id end, case when nm then st.name end, who, p_firm)
  returning * into r;
  perform public._lead_log(r.id, who, role, case when nm then 'Հաճախորդն ավելացվել է · չափագրման հայտը փոխանցվել է՝ ' || st.name
                                                 else 'Հաճախորդն ավելացվել է · չափագրել է՝ ' || st.name end);
  if nm then
    perform public._notify(st.id, false, 'Նոր չափագրման հայտ',
      cl || coalesce(' · ' || nullif(trim(coalesce(p_address, '')), ''), '') || coalesce(' · ' || nullif(trim(coalesce(p_phone, '')), ''), ''), null);
  end if;
  return jsonb_build_object('id', r.id);
end $$;

-- передать другому сотруднику (p_staff = null — вернуть в кассу). Пока замера нет, новый человек становится и замерщиком.
create or replace function public.lead_assign(p_id uuid, p_staff uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; st public.staff;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.holder_id = auth.uid() then who := coalesce(r.holder_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if p_staff is null then
    if r.need_meas then return jsonb_build_object('error', 'NEED_STAFF'); end if;
    update public.leads set holder_id = null, holder_name = null where id = p_id;
    perform public._lead_log(p_id, who, role, 'Վերադարձվել է դրամարկղ');
    if role = 'worker' then perform public._notify_cashiers('Հաճախորդը վերադարձվել է դրամարկղ', r.client_name || ' · ' || who); end if;
    return jsonb_build_object('ok', true);
  end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  update public.leads set holder_id = st.id, holder_name = st.name,
         staff_id = case when r.need_meas then st.id else staff_id end,
         staff_name = case when r.need_meas then st.name else staff_name end
   where id = p_id;
  perform public._lead_log(p_id, who, role, case when r.need_meas then 'Չափագրման հայտը փոխանցվել է՝ ' else 'Փոխանցվել է՝ ' end || st.name);
  if st.id is distinct from auth.uid() then
    perform public._notify(st.id, false, case when r.need_meas then 'Նոր չափագրման հայտ' else 'Հաճախորդը փոխանցվել է ձեզ' end,
      r.client_name || coalesce(' · ' || r.address, '') || coalesce(' · ' || r.phone, ''), null);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- кассир / директор: замер сделан (цена уже вписана) → заявка снова в кассе, дальше обычный путь
create or replace function public.lead_meas_done(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if not r.need_meas then return jsonb_build_object('ok', true, 'same', true); end if;
  if r.price is null or r.price <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  update public.leads set need_meas = false, holder_id = null, holder_name = null,
         price0 = coalesce(price0, price), equipment0 = coalesce(equipment0, equipment) where id = p_id;
  perform public._lead_log(p_id, who, role, 'Չափագրումն արված է՝ ' || r.staff_name || ' · գինը՝ ' || r.price || ' ֏');
  return jsonb_build_object('ok', true);
end $$;

-- когда заявка стала объектом — фирма заявки переходит объекту и его ожидаемым суммам (если у них фирма не задана)
create or replace function public._lead_firm_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.place_id is not null and new.firm is not null and old.place_id is distinct from new.place_id then
    update public.places set firm = new.firm where id = new.place_id and firm is null;
    update public.cash_expected set firm = new.firm where place_id = new.place_id and firm is null;
  end if;
  return new;
end $$;
drop trigger if exists lead_firm_sync on public.leads;
create trigger lead_firm_sync after update of place_id on public.leads for each row execute function public._lead_firm_sync();

-- законченный объект → в клиенты (и обратно). Только если стадии закрыты и по объекту не ждём денег.
create or replace function public.place_to_clients(p_place uuid, p_on boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_on, true) then
    if x.client_at is not null then return jsonb_build_object('ok', true, 'same', true); end if;
    if not coalesce(x.stage_done, false) then return jsonb_build_object('error', 'NOT_DONE'); end if;
    select count(*) into n from public.cash_expected where place_id = p_place and status = 'open';
    if n > 0 then return jsonb_build_object('error', 'HAS_OPEN', 'n', n); end if;
    update public.places set client_at = now(), client_by = a.who where id = p_place;
  else
    update public.places set client_at = null, client_by = null where id = p_place;
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.lead_note(uuid, text, jsonb), public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text),
  public.lead_assign(uuid, uuid), public.lead_meas_done(uuid), public.place_to_clients(uuid, boolean, text) from public, anon;
grant execute on function public.lead_note(uuid, text, jsonb), public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text),
  public.lead_assign(uuid, uuid), public.lead_meas_done(uuid), public.place_to_clients(uuid, boolean, text) to authenticated;
revoke all on function public._lead_firm_sync() from public, anon, authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_worker3.sql
-- ===================================================================
-- Приложение работника 3.0 (15.12): у объекта один ответственный, лента заметок объекта (текст, фото, файлы, голос),
-- передача объекта / стадии, запрос денег по объекту с видом расхода, подтверждение качества.
-- Всё добавляется; ничего существующего не меняется. Приложение 2.0.0 продолжает работать.

-- ---------- 0. уведомление со ссылкой на экран (приложение по ссылке открывает нужное место) ----------
create or replace function public._notify_l(p_staff uuid, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notify_queue(to_staff, to_admins, title, body, task_id, link) values (p_staff, false, p_title, p_body, null, p_link) $$;
create or replace function public._notify_cashiers_l(p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in select id from public.staff where status = 'approved' and is_cashier loop
    perform public._notify_l(c.id, p_title, p_body, p_link);
  end loop;
end $$;
create or replace function public._notify_admins_l(p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notify_queue(to_staff, to_admins, title, body, task_id, link) values (null, true, p_title, p_body, null, p_link) $$;
revoke all on function public._notify_l(uuid, text, text, text), public._notify_cashiers_l(text, text, text), public._notify_admins_l(text, text, text) from public, anon, authenticated;

-- «видит ли пользователь объекты»: одобренный сотрудник или директор
create or replace function public._can_see_places() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists(select 1 from public.staff where id = auth.uid() and status = 'approved') $$;
revoke all on function public._can_see_places() from public, anon;
grant execute on function public._can_see_places() to authenticated;

-- ---------- 1. ответственный за объект ----------
alter table public.places add column if not exists holder_id uuid references public.staff(id) on delete set null;
alter table public.places add column if not exists holder_name text;
alter table public.places add column if not exists holder_at timestamptz;
alter table public.places add column if not exists qc_at timestamptz;     -- качество и объём подтверждены
alter table public.places add column if not exists qc_by text;
alter table public.places add column if not exists qc_stage int;
create index if not exists places_holder on public.places(holder_id);

create table if not exists public.place_holder_log(
  id bigserial primary key,
  place_id uuid not null references public.places(id) on delete cascade,
  at timestamptz not null default now(),
  from_name text, to_id uuid, to_name text,
  by_name text, by_role text, note text
);
create index if not exists place_holder_log_place on public.place_holder_log(place_id, at);
alter table public.place_holder_log enable row level security;
drop policy if exists phl_read on public.place_holder_log;
create policy phl_read on public.place_holder_log for select to authenticated using (public.is_admin() or public._is_cashier());

-- старые объекты: ответственный — тот, кто их завёл (если это был работник)
update public.places p set holder_id = p.created_by, holder_name = p.created_by_name, holder_at = now()
 where p.holder_id is null and p.created_by is not null and p.origin = 'worker' and p.active
   and exists(select 1 from public.staff s where s.id = p.created_by and s.status = 'approved');

-- ---------- 2. лента заметок объекта ----------
create table if not exists public.place_msgs(
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  client_id uuid,
  at timestamptz not null default now(),
  staff_id uuid references public.staff(id) on delete set null,
  by_name text not null,
  role text not null default 'worker' check (role in ('worker','cashier','admin','system')),
  kind text not null check (kind in ('text','photo','file','voice','sys')),
  body text, path text, fname text, size_b bigint, dur_s int,
  stage int, tag text check (tag in ('stage','qc')),
  lat double precision, lng double precision, taken_at timestamptz
);
create unique index if not exists place_msgs_client on public.place_msgs(place_id, client_id) where client_id is not null;
create index if not exists place_msgs_place on public.place_msgs(place_id, at);
create index if not exists place_msgs_path on public.place_msgs(path) where path is not null;
alter table public.place_msgs enable row level security;
drop policy if exists pm_read on public.place_msgs;
create policy pm_read on public.place_msgs for select to authenticated using (public._can_see_places());

create table if not exists public.place_reads(
  place_id uuid not null references public.places(id) on delete cascade,
  staff_id uuid not null references public.staff(id) on delete cascade,
  staff_name text,
  seen_at timestamptz not null default now(),
  primary key (place_id, staff_id)
);
alter table public.place_reads enable row level security;
drop policy if exists pr_read on public.place_reads;
create policy pr_read on public.place_reads for select to authenticated using (public._can_see_places());

-- файлы и фото ленты читают те, кто видит объекты
do $$ begin
  drop policy if exists photos_read_place_msgs on storage.objects;
  create policy photos_read_place_msgs on storage.objects for select to authenticated
    using (bucket_id = 'photos' and public._can_see_places()
           and exists(select 1 from public.place_msgs m where m.path = storage.objects.name));
end $$;

-- кто сейчас действует: работник-ответственный, кассир или директор
create or replace function public._place_actor(p_place public.places, p_device text, p_mocked boolean, out who text, out role text, out uid uuid, out err text)
language plpgsql security definer set search_path = public as $$
declare s public.staff; a record;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin'; return; end if;
  select * into s from public.staff where id = auth.uid();
  if s.id is null or s.status <> 'approved' then err := 'NOT_APPROVED'; return; end if;
  if coalesce(s.is_cashier, false) then
    err := public._cash_guard(s, p_device); who := s.name; role := 'cashier'; uid := s.id; return;
  end if;
  if p_place.holder_id is distinct from s.id then err := 'NOT_HOLDER'; return; end if;
  err := public._guard(s, p_device, p_mocked); who := s.name; role := 'worker'; uid := s.id;
end $$;
revoke all on function public._place_actor(public.places, text, boolean) from public, anon, authenticated;

create or replace function public._place_sys(p_place uuid, p_text text, p_by text, p_stage int) returns void
language sql security definer set search_path = public as $$
  insert into public.place_msgs(place_id, by_name, role, kind, body, stage) values (p_place, coalesce(p_by, 'Համակարգ'), 'system', 'sys', p_text, p_stage) $$;
revoke all on function public._place_sys(uuid, text, text, int) from public, anon, authenticated;

-- файл ленты: путь должен лежать в папке автора
create or replace function public._own_path(p_path text) returns boolean
language sql stable as $$ select p_path is not null and p_path like auth.uid()::text || '/%' and length(p_path) < 300 $$;

-- текст, файл, голос (фото работника — place_photo_add). Повторная отправка с тем же client_id не дублирует.
create or replace function public.place_msg_send(p_place uuid, p_client uuid, p_kind text, p_body text default null, p_path text default null,
  p_name text default null, p_size bigint default null, p_dur int default null, p_tag text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; m public.place_msgs; t text; tg text;
begin
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_client is not null then
    select * into m from public.place_msgs where place_id = p_place and client_id = p_client;
    if m.id is not null then return to_jsonb(m); end if;
  end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_kind not in ('text','file','voice','photo') then return jsonb_build_object('error', 'WRONG_KIND'); end if;
  if p_kind = 'photo' and a.role = 'worker' then return jsonb_build_object('error', 'WRONG_KIND'); end if;
  t := nullif(left(trim(coalesce(p_body, '')), 2000), '');
  if p_kind = 'text' and t is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if p_kind <> 'text' and not public._own_path(p_path) then return jsonb_build_object('error', 'NEED_FILE'); end if;
  tg := case when p_tag = 'qc' then 'qc' else null end;
  insert into public.place_msgs(place_id, client_id, staff_id, by_name, role, kind, body, path, fname, size_b, dur_s, stage, tag)
  values (x.id, p_client, a.uid, a.who, a.role, p_kind, t, case when p_kind <> 'text' then p_path end, left(p_name, 120), p_size,
          case when p_kind = 'voice' then least(greatest(coalesce(p_dur, 0), 0), 7200) end, x.stage, tg)
  returning * into m;
  if a.role <> 'worker' and x.holder_id is not null and x.holder_id is distinct from a.uid then
    perform public._notify_l(x.holder_id, 'Նոր նշում օբյեկտում', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  if tg = 'qc' and a.role = 'worker' then
    perform public._notify_cashiers_l('Որակի ստուգում՝ նոր նյութ', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  return to_jsonb(m);
end $$;

-- фото работника на объекте (стадия или проверка качества): штамп «кто · когда · где», как у «Фото работ»
create or replace function public.place_photo_add(p_place uuid, p_client uuid, p_path text, p_tag text,
  p_lat double precision, p_lng double precision, p_acc real, p_mocked boolean, p_device text,
  p_taken_at timestamptz default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; m public.place_msgs; e text; sh uuid; tk timestamptz; tg text;
begin
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_client is not null then
    select * into m from public.place_msgs where place_id = p_place and client_id = p_client;
    if m.id is not null then return to_jsonb(m); end if;
  end if;
  select * into a from public._place_actor(x, p_device, p_mocked);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  tg := case when p_tag = 'qc' then 'qc' else 'stage' end;
  if a.role = 'worker' then
    e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
    if exists(select 1 from public.place_msgs where path = p_path) or exists(select 1 from public.work_photos where path = p_path) then
      return jsonb_build_object('error', 'PHOTO_USED');
    end if;
    tk := least(coalesce(p_taken_at, now()), now());
    if tk < now() - interval '48 hours' then return jsonb_build_object('error', 'PHOTO_TOO_OLD'); end if;
    select id into sh from public.shifts where staff_id = a.uid and start_at <= tk + interval '5 minutes' and (end_at is null or end_at >= tk) order by start_at desc limit 1;
    if sh is null then return jsonb_build_object('error', 'NO_OPEN_SHIFT'); end if;
    insert into public.work_photos(staff_id, path, kind, object, note, place_id, shift_id, lat, lng, acc, device, taken_at)
    values (a.uid, p_path, 'other', x.name, nullif(trim(p_note), ''), x.id, sh, p_lat, p_lng, p_acc, p_device, case when p_taken_at is not null then tk end);
  elsif not public._own_path(p_path) then return jsonb_build_object('error', 'NEED_FILE');
  end if;
  insert into public.place_msgs(place_id, client_id, staff_id, by_name, role, kind, body, path, stage, tag, lat, lng, taken_at)
  values (x.id, p_client, a.uid, a.who, a.role, 'photo', nullif(left(trim(coalesce(p_note, '')), 500), ''), p_path, x.stage, tg, p_lat, p_lng, tk)
  returning * into m;
  if tg = 'qc' and a.role = 'worker' then
    perform public._notify_cashiers_l('Որակի ստուգում՝ նոր նյութ', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  return to_jsonb(m);
end $$;

-- «увидел»: работник открыл ленту объекта
create or replace function public.place_seen(p_place uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  select * into s from public.staff where id = auth.uid() and status = 'approved';
  if s.id is null then return jsonb_build_object('ok', true, 'skip', true); end if;
  insert into public.place_reads(place_id, staff_id, staff_name, seen_at) values (p_place, s.id, s.name, now())
  on conflict (place_id, staff_id) do update set seen_at = now(), staff_name = excluded.staff_name;
  return jsonb_build_object('ok', true);
end $$;

-- сколько непрочитанных по объектам, где я ответственный
create or replace function public.place_unread() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('place_id', p.id, 'n', n.c)), '[]'::jsonb)
    from public.places p
    join lateral (select count(*) c from public.place_msgs m
                   where m.place_id = p.id and m.role <> 'system' and m.staff_id is distinct from auth.uid()
                     and m.at > coalesce((select r.seen_at from public.place_reads r where r.place_id = p.id and r.staff_id = auth.uid()), '-infinity'::timestamptz)) n on n.c > 0
   where p.holder_id = auth.uid() $$;

-- ---------- 3. передача объекта ----------
-- работник-ответственный передаёт объект другому; кассир и директор могут назначить или переназначить (p_to пусто — снять)
create or replace function public.place_handover(p_place uuid, p_to uuid, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; b record; tn public.staff; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_to is null then
    if a.role = 'worker' then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  else
    select * into tn from public.staff where id = p_to and status = 'approved';
    if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
    if tn.id is not distinct from x.holder_id then return jsonb_build_object('ok', true, 'same', true); end if;
  end if;
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note)
    values (x.id, x.holder_name, tn.id, tn.name, a.who, a.role, nt);
  update public.places set holder_id = tn.id, holder_name = tn.name, holder_at = now() where id = x.id;
  perform public._place_sys(x.id, case when tn.id is null then 'Պատասխանատուն հանվել է' else 'Փոխանցվել է՝ ' || tn.name end || ' · ' || a.who || coalesce(' · ' || nt, ''), a.who, x.stage);
  if tn.id is not null and tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  if x.holder_id is not null and x.holder_id is distinct from auth.uid() and x.holder_id is distinct from tn.id then
    perform public._notify_l(x.holder_id, 'Օբյեկտն այլևս ձեր մոտ չէ', x.name || coalesce(' → ' || tn.name, ''), 'place:' || x.id);
  end if;
  if a.role = 'worker' then
    perform public._notify_cashiers_l('Օբյեկտը փոխանցվել է', x.name || ' · ' || a.who || ' → ' || tn.name, 'place:' || x.id);
  else
    perform public._notify_admins_l('Օբյեկտի պատասխանատուն փոխվել է', x.name || ' · ' || a.who || ' → ' || coalesce(tn.name, '—'), 'place:' || x.id);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- «Արեցի · փոխանցել»: стадия сделана (нужно фото стадии) → следующая стадия, объект уходит выбранному человеку.
-- На последней стадии p_to не нужен: объект отмечается законченным.
create or replace function public.place_pass(p_place uuid, p_to uuid, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; tn public.staff; nxt int; last boolean; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if a.role <> 'worker' then return jsonb_build_object('error', 'NOT_HOLDER'); end if;
  if x.stage is null or x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  if not exists(select 1 from public.place_msgs where place_id = x.id and kind = 'photo' and tag = 'stage' and stage = x.stage) then
    return jsonb_build_object('error', 'NEED_PHOTO');
  end if;
  select min(idx) into nxt from public.stage_defs where firm = x.firm and idx > x.stage;
  last := nxt is null;
  if last then
    update public.places set stage_done = true where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, x.stage, true, a.who, nt);
    perform public._place_sys(x.id, 'Աշխատանքն ավարտված է · ' || a.who, a.who, x.stage);
    perform public._notify_cashiers_l('Օբյեկտի աշխատանքն ավարտված է', x.name || ' · ' || a.who, 'place:' || x.id);
    return jsonb_build_object('ok', true, 'done', true);
  end if;
  select * into tn from public.staff where id = p_to and status = 'approved';
  if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  update public.places set stage = nxt, stage_done = false, stage_at = now(), holder_id = tn.id, holder_name = tn.name, holder_at = now() where id = x.id;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, nxt, false, a.who, nt);
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (x.id, x.holder_name, tn.id, tn.name, a.who, 'worker', nt);
  perform public._place_sys(x.id, 'Փուլն ավարտված է · փոխանցվել է՝ ' || tn.name || ' · ' || a.who || coalesce(' · ' || nt, ''), a.who, nxt);
  if tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  perform public._notify_cashiers_l('Փուլն ավարտված է', x.name || ' · ' || a.who || ' → ' || tn.name, 'place:' || x.id);
  return jsonb_build_object('ok', true, 'stage', nxt);
end $$;

-- ---------- 4. подтверждение качества и объёма ----------
create or replace function public.place_qc_ok(p_place uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record;
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if not exists(select 1 from public.place_msgs where place_id = x.id and tag = 'qc' and path is not null and stage is not distinct from x.stage) then
    return jsonb_build_object('error', 'NEED_PHOTO');
  end if;
  update public.places set qc_at = now(), qc_by = a.who, qc_stage = x.stage where id = x.id;
  perform public._place_sys(x.id, 'Որակը և ծավալը հաստատված են · ' || a.who, a.who, x.stage);
  perform public._notify_cashiers_l('Որակը և ծավալը հաստատված են', x.name || ' · ' || a.who, 'place:' || x.id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 5. запрос денег по объекту (с видом расхода) ----------
alter table public.cash_requests add column if not exists cat text;       -- materials | machinery | crew | tool | fuel | other
alter table public.cash_requests add column if not exists pay_how text;   -- cash | transfer
create or replace function public.req_create_obj(p_place uuid, p_cat text, p_amount int, p_how text default 'cash', p_note text default null,
  p_device text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; x public.places; r public.cash_requests; lbl text; how text;
begin
  select * into s from public.staff where id = auth.uid();
  if s.id is null or s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  if coalesce(s.is_cashier, false) then return jsonb_build_object('error', 'CASHIER_CANNOT'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  lbl := case p_cat when 'materials' then 'Նյութեր' when 'machinery' then 'Մեքենամեխանիզմ' when 'crew' then 'Շին. խումբ'
                    when 'tool' then 'Գործիք' when 'fuel' then 'Վառելիք' when 'other' then 'Այլ' end;
  if lbl is null then return jsonb_build_object('error', 'BAD_KIND'); end if;
  how := case when p_how = 'transfer' then 'transfer' else 'cash' end;
  if p_voice is not null then e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if; end if;
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose, place_id, firm, cat, pay_how)
  values (s.id, s.name, 'worker', p_amount, left(lbl || ' · ' || x.name, 200), x.id, x.firm, p_cat, how) returning * into r;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'created', p_amount::text, null);
  if coalesce(trim(p_note), '') <> '' then perform public._req_log(r.id, s.id, 'worker', 'text', null, left(trim(p_note), 500), null); end if;
  if p_voice is not null then perform public._req_log(r.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  perform public._place_sys(x.id, 'Գումարի հայտ՝ ' || p_amount || ' ֏ · ' || lbl || ' · ' || s.name, s.name, x.stage);
  perform public._notify_cashiers_l('Запрос денег: ' || s.name || ', ' || p_amount || ' ֏', lbl || ' · ' || x.name, 'req:' || r.id);
  return to_jsonb(r);
end $$;

-- заявки по объекту (видят все, кто видит объекты)
create or replace function public.place_reqs(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'amount_asked', r.amount_asked, 'amount_approved', r.amount_approved,
           'cat', r.cat, 'pay_how', r.pay_how, 'status', r.status, 'by', r.requester_name, 'mine', r.requester_id = auth.uid(), 'at', r.created_at, 'purpose', r.purpose) order by r.created_at desc)
      from (select * from public.cash_requests where place_id = p_place order by created_at desc limit 50) r), '[]'::jsonb) else '[]'::jsonb end $$;

revoke all on function public.place_msg_send(uuid, uuid, text, text, text, text, bigint, int, text, text), public.place_photo_add(uuid, uuid, text, text, double precision, double precision, real, boolean, text, timestamptz, text),
  public.place_seen(uuid), public.place_unread(), public.place_handover(uuid, uuid, text, text), public.place_pass(uuid, uuid, text, text), public.place_qc_ok(uuid, text),
  public.req_create_obj(uuid, text, int, text, text, text, text), public.place_reqs(uuid) from public, anon;
grant execute on function public.place_msg_send(uuid, uuid, text, text, text, text, bigint, int, text, text), public.place_photo_add(uuid, uuid, text, text, double precision, double precision, real, boolean, text, timestamptz, text),
  public.place_seen(uuid), public.place_unread(), public.place_handover(uuid, uuid, text, text), public.place_pass(uuid, uuid, text, text), public.place_qc_ok(uuid, text),
  public.req_create_obj(uuid, text, int, text, text, text, text), public.place_reqs(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_worker3b.sql
-- ===================================================================
-- Список коллег для передачи объекта (одобренные сотрудники, кроме кассиров). Только чтение. Можно запускать повторно.
create or replace function public.place_people() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind) order by s.name)
      from public.staff s where s.status = 'approved' and not coalesce(s.is_cashier, false)), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.place_people() from public, anon;
grant execute on function public.place_people() to authenticated;
notify pgrst, 'reload schema';

-- Объект из подтверждённой заявки на замер сразу получает ответственного: замерщика (решение директора 15.12).
create or replace function public.lead_confirm(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; adm boolean := public.is_admin(); pid uuid; nm text; nt text; bank int; rest int;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if adm then who := public._actor_name(auth.uid()); role := 'admin';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage <> 'confirm' then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  if not coalesce(p_ok, false) then
    if nt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
    update public.leads set stage = 'fix', fix_note = nt where id = p_id;
    perform public._lead_log(p_id, who, role, '↩️ Չի համապատասխանում՝ ' || nt);
    perform public._notify_cashiers('Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt);
    perform public._notify(null, true, 'Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt, null);
    return jsonb_build_object('ok', true, 'stage', 'fix');
  end if;
  if r.price is null or r.price <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  -- объект
  nm := r.client_name;
  insert into public.places(name, kind, lat, lng, radius, client_name, phone, address, note, active, created_by, created_by_name, origin)
  values (nm, 'client', r.lat, r.lng, 200, r.client_name, r.phone, r.address, left(coalesce(r.equipment, ''), 500), r.lat is not null, r.staff_id, r.staff_name, 'worker')
  returning id into pid;
  -- ответственный по объекту: работник, который сделал замер
  if r.staff_id is not null and exists(select 1 from public.staff z where z.id = r.staff_id and z.status = 'approved' and not coalesce(z.is_cashier, false)) then
    update public.places set holder_id = r.staff_id, holder_name = r.staff_name, holder_at = now() where id = pid;
    insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (pid, null, r.staff_id, r.staff_name, who, role, 'замерщик');
    perform public._place_sys(pid, 'Պատասխանատու՝ ' || r.staff_name || ' (չափագրող)', who, null);
    if r.staff_id is distinct from auth.uid() then
      perform public._notify_l(r.staff_id, 'Օբյեկտը ձեզ է վերագրված', nm, 'place:' || pid);
    end if;
  end if;
  -- ожидаемая сумма: кредит → перевод; если банк дал меньше цены — остаток отдельной строкой
  if coalesce(r.credit, false) then
    bank := least(coalesce(r.bank_amount, r.price), r.price); rest := r.price - bank;
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('bank', bank, bank, left(nm || coalesce(' · ' || r.bank_name, ''), 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    if rest > 0 then
      insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
      values ('any', rest, rest, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    end if;
  else
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('any', r.price, r.price, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
  end if;
  update public.leads set stage = 'object', confirm_at = now(), confirm_by = who, place_id = pid where id = p_id;
  perform public._lead_log(p_id, who, role, '✅ Հաստատված է. դարձել է օբյեկտ');
  perform public._notify_cashiers('Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who);
  perform public._notify(null, true, 'Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who, null);
  return jsonb_build_object('ok', true, 'stage', 'object', 'place_id', pid);
end $$;

-- ===================================================================
-- >>> migration_leave_odo.sql
-- ===================================================================
-- Отлучка с фото одометра: разрешённая директором отлучка — уходя и возвращаясь, работник снимает одометр.
-- Километры между «ушёл» и «вернулся» и часы отлучки вычитаются из рабочих. Позже разрешённого — уведомление директору.
-- Офисные: без одометра, только отметки времени. Можно запускать повторно.
alter table public.leaves
  add column if not exists out_at timestamptz, add column if not exists out_odo int, add column if not exists out_photo text,
  add column if not exists out_lat double precision, add column if not exists out_lng double precision,
  add column if not exists back_at timestamptz, add column if not exists back_odo int, add column if not exists back_photo text,
  add column if not exists back_lat double precision, add column if not exists back_lng double precision,
  add column if not exists late_min int;

create or replace function public.leave_out(p_id uuid, p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_mocked boolean, p_device text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves; sh public.shifts; e text; off boolean; now_t time := (now() at time zone 'Asia/Yerevan')::time;
begin
  s := public._staff(); off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.leaves where id = p_id and staff_id = s.id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  if r.day <> (now() at time zone 'Asia/Yerevan')::date then return jsonb_build_object('error', 'BAD_DAY'); end if;
  if r.out_at is not null then return jsonb_build_object('error', 'ALREADY_OUT'); end if;
  if now_t < r.t_from - interval '30 minutes' or now_t > r.t_to then return jsonb_build_object('error', 'NOT_YET'); end if;
  select * into sh from public.shifts where staff_id = s.id and end_at is null;
  if sh.id is null then return jsonb_build_object('error', 'NO_OPEN_SHIFT'); end if;
  if not off then
    e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
    if exists(select 1 from public.leaves where out_photo = p_photo or back_photo = p_photo) then return jsonb_build_object('error', 'PHOTO_USED'); end if;
    if coalesce(p_odo, 0) <= 0 or (sh.start_odo is not null and p_odo < sh.start_odo) then return jsonb_build_object('error', 'ODO_LESS_THAN_START'); end if;
  end if;
  update public.leaves set out_at = now(), out_odo = case when off then null else p_odo end, out_photo = case when off then null else p_photo end,
         out_lat = p_lat, out_lng = p_lng where id = r.id returning * into r;
  return to_jsonb(r);
end $$;

create or replace function public.leave_back(p_id uuid, p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_mocked boolean, p_device text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves; e text; off boolean; late int; due timestamptz;
begin
  s := public._staff(); off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.leaves where id = p_id and staff_id = s.id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.out_at is null then return jsonb_build_object('error', 'NOT_OUT'); end if;
  if r.back_at is not null then return jsonb_build_object('error', 'ALREADY_BACK'); end if;
  if not off then
    e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
    if exists(select 1 from public.leaves where out_photo = p_photo or back_photo = p_photo) then return jsonb_build_object('error', 'PHOTO_USED'); end if;
    if coalesce(p_odo, 0) <= 0 or p_odo < coalesce(r.out_odo, 0) then return jsonb_build_object('error', 'ODO_LESS_THAN_OUT'); end if;
  end if;
  due := (r.day + r.t_to) at time zone 'Asia/Yerevan';
  late := greatest(0, ceil(extract(epoch from (now() - due)) / 60)::int);
  update public.leaves set back_at = now(), back_odo = case when off then null else p_odo end, back_photo = case when off then null else p_photo end,
         back_lat = p_lat, back_lng = p_lng, late_min = nullif(late, 0) where id = r.id returning * into r;
  if late > 5 then
    perform public._notify_admins_l('Вернулся позже разрешённого՝ ' || s.name,
      to_char(r.day, 'DD.MM') || ', разрешено до ' || to_char(r.t_to, 'HH24:MI') || ', опоздал на ' || late || ' мин', 'leave:' || r.id);
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.leave_out(uuid, int, text, double precision, double precision, boolean, text),
  public.leave_back(uuid, int, text, double precision, double precision, boolean, text) from public, anon;
grant execute on function public.leave_out(uuid, int, text, double precision, double precision, boolean, text),
  public.leave_back(uuid, int, text, double precision, double precision, boolean, text) to authenticated;
-- Закончить день нельзя, пока не отмечено возвращение. Перед применением на рабочей базе сверить md5 prosrc end_shift с репозиторием.
create or replace function public.end_shift(p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; r public.shifts; e text; off boolean;
begin
  s := public._staff();
  off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.shifts where staff_id = s.id and end_at is null;
  if r.id is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  if not off then
    e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(p_odo,0) <= 0 or (r.start_odo is not null and p_odo < r.start_odo) then return jsonb_build_object('error','ODO_LESS_THAN_START'); end if;
  end if;
  if exists(select 1 from public.tickets where staff_id = s.id and status in ('enroute','onsite')) then return jsonb_build_object('error','ACTIVE_ORDER'); end if;
  -- отпросился и не вернулся: сначала отметить возвращение (с фото одометра)
  if exists(select 1 from public.leaves where staff_id = s.id and out_at is not null and back_at is null) then return jsonb_build_object('error','ON_LEAVE'); end if;
  select * into c from public.config where id = 1;
  update public.shifts set end_at = now(), end_odo = case when off then null else p_odo end, end_photo = case when off then null else p_photo end,
         end_lat = p_lat, end_lng = p_lng, end_acc = p_acc,
         end_dist = public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), end_wifi_ok = p_wifi_ok, end_device = p_device,
         route_km = case when off then null else public._route_km(s.id, r.start_at, now()) end,
         gps_km = case when off then null else public._gps_km(s.id, r.start_at, now()) end
   where id = r.id returning * into r;
  return to_jsonb(r);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_clients2.sql
-- ===================================================================
-- Клиенты: рабочая стадия ещё до того, как появился объект (у заявки и у ожидаемого прихода без объекта).
-- Когда заявка или приход становится объектом, стадия переходит объекту.
alter table public.leads add column if not exists work_stage int;
alter table public.leads add column if not exists work_stage_at timestamptz;
alter table public.cash_expected add column if not exists work_stage int;
alter table public.cash_expected add column if not exists work_stage_at timestamptz;

create or replace function public.pre_stage_set(p_kind text, p_id uuid, p_stage int, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; fm text; cur int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_kind = 'lead' then
    select firm, work_stage into fm, cur from public.leads where id = p_id and stage not in ('object', 'closed') for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  elsif p_kind = 'exp' then
    select firm, work_stage into fm, cur from public.cash_expected where id = p_id and place_id is null and status = 'open' for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  else return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if fm is null or fm not in ('ae', 'eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = fm and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  end if;
  if cur is not distinct from p_stage then return jsonb_build_object('ok', true, 'same', true); end if;
  if p_kind = 'lead' then
    update public.leads set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
    perform public._lead_log(p_id, a.who, 'cashier', 'Փուլ՝ ' || coalesce((select name from public.stage_defs where firm = fm and idx = p_stage), '—'));
  else
    update public.cash_expected set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.pre_stage_set(text, uuid, int, text) from public, anon;
grant execute on function public.pre_stage_set(text, uuid, int, text) to authenticated;

-- заявка стала объектом: фирма и стадия переходят объекту
create or replace function public._lead_firm_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.place_id is not null and new.firm is not null and old.place_id is distinct from new.place_id then
    update public.places set firm = new.firm where id = new.place_id and firm is null;
    update public.cash_expected set firm = new.firm where place_id = new.place_id and firm is null;
  end if;
  if new.place_id is not null and new.work_stage is not null and old.place_id is distinct from new.place_id then
    update public.places set stage = new.work_stage, stage_done = false, stage_at = coalesce(new.work_stage_at, now()) where id = new.place_id and stage is null;
  end if;
  return new;
end $$;

create or replace function public.exp_make_place(p_exp uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.cash_expected; r jsonb; pid uuid; nm text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.cash_expected where id = p_exp for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.status <> 'open' then return jsonb_build_object('error', 'CLOSED'); end if;
  if x.place_id is not null then return jsonb_build_object('error', 'HAS_PLACE'); end if;
  nm := coalesce(nullif(trim(coalesce(x.partner, '')), ''), nullif(trim(coalesce(x.source, '')), ''));
  if nm is null then return jsonb_build_object('error', 'EMPTY'); end if;
  r := public.place_add(nm, x.lat, x.lng, nm, null, null, null, 'client', 200, true);
  if r ? 'error' or (r->>'id') is null then return r; end if;
  pid := (r->>'id')::uuid;
  update public.places set firm = coalesce(x.firm, firm) where id = pid;
  if x.work_stage is not null then
    update public.places set stage = x.work_stage, stage_done = false, stage_at = coalesce(x.work_stage_at, now()) where id = pid and stage is null;
  end if;
  update public.cash_expected set place_id = pid where id = x.id;
  return jsonb_build_object('ok', true, 'place_id', pid, 'name', r->>'name', 'no_location', (r->>'no_location')::boolean);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_worker3c.sql
-- ===================================================================
-- Объект из подтверждённой заявки на замер сразу получает ответственного: замерщика (решение директора 15.12).
create or replace function public.lead_confirm(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; adm boolean := public.is_admin(); pid uuid; nm text; nt text; bank int; rest int;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if adm then who := public._actor_name(auth.uid()); role := 'admin';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage <> 'confirm' then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  if not coalesce(p_ok, false) then
    if nt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
    update public.leads set stage = 'fix', fix_note = nt where id = p_id;
    perform public._lead_log(p_id, who, role, '↩️ Չի համապատասխանում՝ ' || nt);
    perform public._notify_cashiers('Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt);
    perform public._notify(null, true, 'Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt, null);
    return jsonb_build_object('ok', true, 'stage', 'fix');
  end if;
  if r.price is null or r.price <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  -- объект
  nm := r.client_name;
  insert into public.places(name, kind, lat, lng, radius, client_name, phone, address, note, active, created_by, created_by_name, origin)
  values (nm, 'client', r.lat, r.lng, 200, r.client_name, r.phone, r.address, left(coalesce(r.equipment, ''), 500), r.lat is not null, r.staff_id, r.staff_name, 'worker')
  returning id into pid;
  -- ответственный по объекту: работник, который сделал замер
  if r.staff_id is not null and exists(select 1 from public.staff z where z.id = r.staff_id and z.status = 'approved' and not coalesce(z.is_cashier, false)) then
    update public.places set holder_id = r.staff_id, holder_name = r.staff_name, holder_at = now() where id = pid;
    insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (pid, null, r.staff_id, r.staff_name, who, role, 'замерщик');
    perform public._place_sys(pid, 'Պատասխանատու՝ ' || r.staff_name || ' (չափագրող)', who, null);
    if r.staff_id is distinct from auth.uid() then
      perform public._notify_l(r.staff_id, 'Օբյեկտը ձեզ է վերագրված', nm, 'place:' || pid);
    end if;
  end if;
  -- ожидаемая сумма: кредит → перевод; если банк дал меньше цены — остаток отдельной строкой
  if coalesce(r.credit, false) then
    bank := least(coalesce(r.bank_amount, r.price), r.price); rest := r.price - bank;
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('bank', bank, bank, left(nm || coalesce(' · ' || r.bank_name, ''), 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    if rest > 0 then
      insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
      values ('any', rest, rest, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    end if;
  else
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('any', r.price, r.price, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
  end if;
  update public.leads set stage = 'object', confirm_at = now(), confirm_by = who, place_id = pid where id = p_id;
  perform public._lead_log(p_id, who, role, '✅ Հաստատված է. դարձել է օբյեկտ');
  perform public._notify_cashiers('Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who);
  perform public._notify(null, true, 'Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who, null);
  return jsonb_build_object('ok', true, 'stage', 'object', 'place_id', pid);
end $$;

-- ===================================================================
-- >>> migration_lead_confirm_cashier.sql
-- ===================================================================
-- Кассир (Тамара) сама подтверждает заявку на замер и делает из неё объект — не дожидаясь замерщика.
-- Замерщику (если это не она) приходит уведомление, он становится ответственным за объект. Можно запускать повторно.
create or replace function public.lead_confirm(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; adm boolean := public.is_admin(); pid uuid; nm text; nt text; bank int; rest int;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if adm then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage <> 'confirm' then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  if not coalesce(p_ok, false) then
    if nt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
    update public.leads set stage = 'fix', fix_note = nt where id = p_id;
    perform public._lead_log(p_id, who, role, '↩️ Չի համապատասխանում՝ ' || nt);
    perform public._notify_cashiers('Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt);
    perform public._notify(null, true, 'Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt, null);
    return jsonb_build_object('ok', true, 'stage', 'fix');
  end if;
  if r.price is null or r.price <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  nm := r.client_name;
  insert into public.places(name, kind, lat, lng, radius, client_name, phone, address, note, active, created_by, created_by_name, origin)
  values (nm, 'client', r.lat, r.lng, 200, r.client_name, r.phone, r.address, left(coalesce(r.equipment, ''), 500), r.lat is not null, r.staff_id, r.staff_name, 'worker')
  returning id into pid;
  if r.staff_id is not null and exists(select 1 from public.staff z where z.id = r.staff_id and z.status = 'approved' and not coalesce(z.is_cashier, false)) then
    update public.places set holder_id = r.staff_id, holder_name = r.staff_name, holder_at = now() where id = pid;
    insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (pid, null, r.staff_id, r.staff_name, who, role, 'замерщик');
    perform public._place_sys(pid, 'Պատասխանատու՝ ' || r.staff_name || ' (չափագրող)', who, null);
    if r.staff_id is distinct from auth.uid() then
      perform public._notify_l(r.staff_id, 'Օբյեկտը ձեզ է վերագրված', nm, 'place:' || pid);
    end if;
  end if;
  if coalesce(r.credit, false) then
    bank := least(coalesce(r.bank_amount, r.price), r.price); rest := r.price - bank;
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('bank', bank, bank, left(nm || coalesce(' · ' || r.bank_name, ''), 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    if rest > 0 then
      insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
      values ('any', rest, rest, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    end if;
  else
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('any', r.price, r.price, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
  end if;
  update public.leads set stage = 'object', confirm_at = now(), confirm_by = who, place_id = pid where id = p_id;
  perform public._lead_log(p_id, who, role, '✅ Հաստատված է. դարձել է օբյեկտ');
  perform public._notify_cashiers('Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who);
  perform public._notify(null, true, 'Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who, null);
  return jsonb_build_object('ok', true, 'stage', 'object', 'place_id', pid);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_place_edit.sql
-- ===================================================================
-- Касса: кассир (и директор) правит данные объекта — название, клиент, телефон, адрес, описание, мощность.
-- Цена (ожидаемые оплаты) здесь не меняется. Можно запускать повторно, данные не удаляются.
create or replace function public.place_edit(p_id uuid, p_name text, p_client text, p_phone text, p_address text, p_note text, p_power numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.places; n public.places; who text; adm boolean := public.is_admin(); ch jsonb := '{}'::jsonb; nm text;
begin
  if adm then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  nm := nullif(left(trim(coalesce(p_name, '')), 200), '');
  if nm is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
  if p_power is not null and (p_power <= 0 or p_power > 100000) then return jsonb_build_object('error', 'BAD_POWER'); end if;
  select * into o from public.places where id = p_id for update;
  if o.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.places set name = nm,
    client_name = nullif(left(trim(coalesce(p_client, '')), 200), ''),
    phone = nullif(left(trim(coalesce(p_phone, '')), 40), ''),
    address = nullif(left(trim(coalesce(p_address, '')), 300), ''),
    note = nullif(left(trim(coalesce(p_note, '')), 2000), ''),
    power_kw = p_power
  where id = p_id returning * into n;
  if o.name is distinct from n.name then ch := ch || jsonb_build_object('name', jsonb_build_object('from', o.name, 'to', n.name)); end if;
  if o.client_name is distinct from n.client_name then ch := ch || jsonb_build_object('client_name', jsonb_build_object('from', o.client_name, 'to', n.client_name)); end if;
  if o.phone is distinct from n.phone then ch := ch || jsonb_build_object('phone', jsonb_build_object('from', o.phone, 'to', n.phone)); end if;
  if o.address is distinct from n.address then ch := ch || jsonb_build_object('address', jsonb_build_object('from', o.address, 'to', n.address)); end if;
  if o.note is distinct from n.note then ch := ch || jsonb_build_object('note', jsonb_build_object('from', o.note, 'to', n.note)); end if;
  if o.power_kw is distinct from n.power_kw then ch := ch || jsonb_build_object('power_kw', jsonb_build_object('from', o.power_kw, 'to', n.power_kw)); end if;
  if ch = '{}'::jsonb then return jsonb_build_object('ok', true, 'same', true); end if;
  if not adm then   -- правки директора записывает общий триггер admin_audit
    insert into public.admin_log(user_id, actor, action, tbl, row_id, title, changes) values (auth.uid(), who, 'update', 'places', n.id::text, n.name, ch);
    perform public._notify(null, true, 'Օբյեկտի տվյալները փոխվել են ✏️', who || '՝ ' || n.name, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_edit(uuid, text, text, text, text, text, numeric) from public, anon;
grant execute on function public.place_edit(uuid, text, text, text, text, text, numeric) to authenticated;

-- ===================================================================
-- >>> migration_exp_edit_req.sql
-- ===================================================================
-- Изменение суммы заказа (ожидаемого прихода) кассиром вступает в силу только после подтверждения директора.
--  * exp_edit_req — запросы кассира: старая и новая сумма, причина, решение директора
--  * exp_edit — директор меняет сразу; у кассира изменение суммы превращается в запрос (срок оплаты меняется сразу)
--  * exp_edit_decide — решение директора; exp_edit_cancel — кассир отзывает свой запрос
-- Можно запускать повторно, данные не удаляются.
create table if not exists public.exp_edit_req(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exp_id uuid not null references public.cash_expected(id) on delete cascade,
  total_old int not null, left_old int not null,
  total_new int not null, left_new int not null,
  note text,
  by_id uuid references public.staff(id) on delete set null,
  by_name text,
  status text not null default 'wait' check (status in ('wait','ok','no')),
  decided_at timestamptz, decided_by text, decide_note text
);
create index if not exists exp_edit_req_wait on public.exp_edit_req(exp_id) where status = 'wait';
alter table public.exp_edit_req enable row level security;
do $$ begin
  drop policy if exists eer_read on public.exp_edit_req;
  create policy eer_read on public.exp_edit_req for select to authenticated
    using (public.is_admin() or public._is_cashier());
end $$;
do $$ begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'exp_edit_req') then
    alter publication supabase_realtime add table public.exp_edit_req;
  end if;
end $$;

create or replace function public.exp_edit(p_id uuid, p_total int, p_left int, p_note text default null, p_device text default null,
  p_due date default null, p_due_set boolean default false)   -- p_due_set = true: срок тоже меняется (null — убрать срок)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; ot int; ol int; nt text; msg text; od date; dch boolean; adm boolean := public.is_admin(); rid uuid;
begin
  if adm then who := public._actor_name(auth.uid());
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
  -- кассир: сумму меняет только директор. Запрос уходит ему на подтверждение, срок (если менялся) сохраняется сразу
  if not adm and (p_total <> ot or p_left <> ol) then
    update public.exp_edit_req set status = 'no', decided_at = now(), decided_by = who, decide_note = 'փոխարինվել է նոր հարցումով' where exp_id = x.id and status = 'wait';
    insert into public.exp_edit_req(exp_id, total_old, left_old, total_new, left_new, note, by_id, by_name)
    values (x.id, ot, ol, p_total, p_left, nt, s.id, who) returning id into rid;
    if dch then
      update public.cash_expected set due = p_due where id = x.id returning * into x;
      insert into public.cash_expected_log(exp_id, amount, by_name, how, note)
      values (x.id, 0, who, 'edit', 'ժամկետ՝ ' || coalesce(to_char(od, 'DD/MM/YY'), '—') || ' → ' || coalesce(to_char(p_due, 'DD/MM/YY'), '—'));
    end if;
    perform public._notify(null, true, 'Պատվերի գումարի փոփոխություն · սպասում է ձեր հաստատմանը',
      coalesce(x.source, '') || ' · ' || concat_ws(' · ', case when p_total <> ot then 'պայմանագիր՝ ' || ot || ' → ' || p_total || ' ֏' end,
        case when p_left <> ol then 'մնացորդ՝ ' || ol || ' → ' || p_left || ' ֏' end) || ' · ' || who || coalesce(' · ' || nt, ''), null);
    return jsonb_build_object('pending', true, 'req', rid);
  end if;
  update public.cash_expected set amount_total = p_total, amount = p_left, due = case when dch then p_due else due end where id = x.id returning * into x;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (x.id, 0, who, 'edit', msg || coalesce(' · ' || nt, ''));
  perform public._notify(null, true, 'Սպասվող մուտքը փոփոխվել է', x.source || ' · ' || msg || ' · փոխել է՝ ' || who || coalesce(' · ' || nt, ''), null);
  return to_jsonb(x);
end $$;
revoke all on function public.exp_edit(uuid, int, int, text, text, date, boolean) from public, anon;
grant execute on function public.exp_edit(uuid, int, int, text, text, date, boolean) to authenticated;

create or replace function public.exp_edit_decide(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.exp_edit_req; x public.cash_expected; who text; nt text; msg text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  who := public._actor_name(auth.uid());
  select * into r from public.exp_edit_req where id = p_id for update;
  if r.id is null or r.status <> 'wait' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 250), '');
  select * into x from public.cash_expected where id = r.exp_id for update;
  msg := concat_ws(' · ', case when r.total_new <> r.total_old then 'պայմանագիր՝ ' || r.total_old || ' → ' || r.total_new || ' ֏' end,
    case when r.left_new <> r.left_old then 'մնացորդ՝ ' || r.left_old || ' → ' || r.left_new || ' ֏' end);
  if not coalesce(p_ok, false) then
    update public.exp_edit_req set status = 'no', decided_at = now(), decided_by = who, decide_note = nt where id = r.id;
    if r.by_id is not null then perform public._notify(r.by_id, false, 'Գումարի փոփոխությունը մերժվել է', coalesce(x.source, '') || ' · ' || msg || coalesce(' · ' || nt, ''), null); end if;
    return jsonb_build_object('ok', true, 'status', 'no');
  end if;
  if x.id is null or x.status <> 'open' then return jsonb_build_object('error', 'EXP_CLOSED'); end if;
  -- пока запрос ждал, по заказу приняли оплату или сумму уже изменили: применять старые цифры нельзя
  if coalesce(x.amount_total, x.amount) <> r.total_old or x.amount <> r.left_old then return jsonb_build_object('error', 'CHANGED'); end if;
  update public.cash_expected set amount_total = r.total_new, amount = r.left_new where id = x.id;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note)
  values (x.id, 0, coalesce(r.by_name, who), 'edit', msg || coalesce(' · ' || r.note, '') || ' · հաստատել է՝ ' || who);
  update public.exp_edit_req set status = 'ok', decided_at = now(), decided_by = who, decide_note = nt where id = r.id;
  if r.by_id is not null then perform public._notify(r.by_id, false, 'Գումարի փոփոխությունը հաստատվել է ✓', coalesce(x.source, '') || ' · ' || msg, null); end if;
  return jsonb_build_object('ok', true, 'status', 'ok');
end $$;

create or replace function public.exp_edit_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  update public.exp_edit_req set status = 'no', decided_at = now(), decided_by = who, decide_note = 'հետ է կանչվել' where id = p_id and status = 'wait';
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.exp_edit_decide(uuid, boolean, text), public.exp_edit_cancel(uuid) from public, anon;
grant execute on function public.exp_edit_decide(uuid, boolean, text), public.exp_edit_cancel(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_exp_set_how.sql
-- ===================================================================
-- Касса: выбрать, как клиент заплатит по заказу, уже после того как клиент стал объектом.
-- kind: cash (վճար) | bank (փոխանցում) | any (ещё не известно) | mix (часть так, часть так: p_bank уходит отдельным ожидаемым приходом «банк»).
-- Общая сумма заказа не меняется, поэтому подтверждение директора не нужно. Можно запускать повторно.
create or replace function public.exp_set_how(p_id uuid, p_kind text, p_bank int default null, p_due date default null, p_due_bank date default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; nid uuid; msg text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  if p_kind not in ('cash','bank','any','mix') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  select * into x from public.cash_expected where id = p_id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_kind = 'mix' then
    if p_bank is null or p_bank <= 0 or p_bank >= x.amount then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    update public.cash_expected set kind = 'cash', amount = amount - p_bank, amount_total = coalesce(amount_total, amount) - p_bank, due = p_due where id = x.id;
    insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, lat, lng, place_id, partner, origin, brought_name, firm)
    values ('bank', p_bank, p_bank, x.source, p_due_bank, who, x.staff_id, x.lat, x.lng, x.place_id, x.partner, x.origin, x.brought_name, x.firm) returning id into nid;
    msg := 'վճարման ձևը՝ վճար ' || (x.amount - p_bank) || ' ֏ + փոխանցում ' || p_bank || ' ֏';
    insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (nid, 0, who, 'edit', msg);
  else
    update public.cash_expected set kind = p_kind, due = p_due where id = x.id;
    msg := 'վճարման ձևը՝ ' || case p_kind when 'cash' then 'վճար' when 'bank' then 'փոխանցում' else 'դեռ հայտնի չէ' end;
  end if;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (x.id, 0, who, 'edit', msg);
  return jsonb_build_object('ok', true, 'bank_id', nid);
end $$;
revoke all on function public.exp_set_how(uuid, text, int, date, date, text) from public, anon;
grant execute on function public.exp_set_how(uuid, text, int, date, date, text) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_task_cashier.sql
-- ===================================================================
-- Касса даёт задание работнику: что сделать, контакт, адрес, место на карте, срок. Работник сразу получает уведомление
-- и видит задание в «Задачах»; директор видит в админке, что задание дала касса. Можно запускать повторно.
alter table public.tasks add column if not exists by_name text;   -- кто дал задание (имя кассира)
alter table public.tasks add column if not exists origin text;    -- cashier: задание из кассы

create or replace function public.task_add_cashier(p_staff uuid, p_title text, p_note text default null, p_due date default null,
  p_priority text default 'normal', p_lat double precision default null, p_lng double precision default null,
  p_contact text default null, p_phone text default null, p_address text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; st public.staff; r public.tasks; ttl text; nt text; c text; ph text; ad text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  ttl := nullif(left(trim(coalesce(p_title, '')), 300), '');
  if ttl is null then return jsonb_build_object('error', 'NEED_TITLE'); end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  if p_due is not null and p_due < (now() at time zone 'Asia/Yerevan')::date then return jsonb_build_object('error', 'BAD_DUE'); end if;
  c := nullif(left(trim(coalesce(p_contact, '')), 120), ''); ph := nullif(left(trim(coalesce(p_phone, '')), 40), ''); ad := nullif(left(trim(coalesce(p_address, '')), 300), '');
  nt := nullif(concat_ws(E'\n', case when c is not null or ph is not null then '👤 ' || concat_ws(' · ', c, ph) end, case when ad is not null then '📍 ' || ad end,
                         nullif(left(trim(coalesce(p_note, '')), 1500), '')), '');
  insert into public.tasks(staff_id, title, note, due, priority, created_by, lat, lng, by_name, origin)
  values (st.id, ttl, nt, p_due, case when p_priority in ('important', 'urgent') then p_priority else 'normal' end, auth.uid(), p_lat, p_lng, who, 'cashier')
  returning * into r;     -- уведомление работнику и запись в хронологию делает триггер _tasks_audit
  perform public._notify(null, true, 'Առաջադրանք դրամարկղից', who || ' → ' || st.name || '՝ ' || ttl || coalesce(' · մինչև ' || to_char(p_due, 'DD.MM'), ''), r.id);
  return jsonb_build_object('id', r.id);
end $$;

-- задания, которые дала касса (кассир не видит чужие задачи напрямую)
create or replace function public.tasks_given() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public._is_cashier()) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'created_at') desc) from (
    select jsonb_build_object('id', t.id, 'title', t.title, 'note', t.note, 'due', t.due, 'priority', t.priority, 'status', t.status,
             'created_at', t.created_at, 'seen_at', t.seen_at, 'report_at', t.report_at, 'done_at', t.done_at, 'done_note', t.done_note,
             'by_name', t.by_name, 'staff_name', s.name, 'has_point', t.lat is not null) x
      from public.tasks t join public.staff s on s.id = t.staff_id
     where t.origin = 'cashier' and t.created_at > now() - interval '45 days'
     order by t.created_at desc limit 200) q), '[]'::jsonb);
end $$;

create or replace function public.task_cancel_cashier(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into t from public.tasks where id = p_id and origin = 'cashier' for update;
  if t.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if t.status <> 'new' then return jsonb_build_object('error', 'WRONG_STATUS'); end if;
  update public.tasks set status = 'cancelled' where id = p_id;   -- работнику уходит «Задача отменена» (триггер)
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text), public.tasks_given(), public.task_cancel_cashier(uuid) from public, anon;
grant execute on function public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text), public.tasks_given(), public.task_cancel_cashier(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_place_people_all.sql
-- ===================================================================
-- Ответственным по объекту может быть и кассир (Тамара участвует в некоторых стадиях): список людей для выбора
-- теперь включает всех одобренных сотрудников. Можно запускать повторно.
create or replace function public.place_people() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind) order by s.name)
      from public.staff s where s.status = 'approved'), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.place_people() from public, anon;
grant execute on function public.place_people() to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_lead_cashier_loc.sql
-- ===================================================================
-- Касса: при добавлении нового клиента можно сразу указать место на карте (точка переходит в объект, когда клиент им становится).
-- Старая функция с 9 параметрами заменяется: прежние вызовы без места продолжают работать. Можно запускать повторно.
drop function if exists public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text);
create or replace function public.lead_add_cashier(p_client text, p_phone text, p_address text, p_equipment text, p_price int, p_note text,
  p_staff uuid, p_need_meas boolean default false, p_firm text default null,
  p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; role text; st public.staff; r public.leads; cl text; eq text; nm boolean := coalesce(p_need_meas, false);
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if not nm and p_price is null then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  if p_firm is not null and p_firm not in ('ae','eb') then p_firm := null; end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  insert into public.leads(staff_id, staff_name, client_name, phone, address, note, equipment, equipment0, price, price0,
                           need_meas, holder_id, holder_name, added_by, firm, lat, lng)
  values (st.id, st.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price,
          nm, case when nm then st.id end, case when nm then st.name end, who, p_firm, p_lat, p_lng)
  returning * into r;
  perform public._lead_log(r.id, who, role, case when nm then 'Հաճախորդն ավելացվել է · չափագրման հայտը փոխանցվել է՝ ' || st.name
                                                 else 'Հաճախորդն ավելացվել է · չափագրել է՝ ' || st.name end);
  if nm then
    perform public._notify(st.id, false, 'Նոր չափագրման հայտ',
      cl || coalesce(' · ' || nullif(trim(coalesce(p_address, '')), ''), '') || coalesce(' · ' || nullif(trim(coalesce(p_phone, '')), ''), ''), null);
  end if;
  return jsonb_build_object('id', r.id);
end $$;
revoke all on function public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text, double precision, double precision) from public, anon;
grant execute on function public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text, double precision, double precision) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_task_link.sql
-- ===================================================================
-- Задание из кассы можно привязать к объекту или к клиенту (по желанию) и можно отправить директору как напоминание.
--  * tasks.lead_id — задание по клиенту из «Новых клиентов»; tasks.place_id уже есть
--  * dir_notes — напоминания кассира директору: директор отмечает «видел» / «сделано», кассир это видит
--  * task_add_cashier — новые необязательные p_place, p_lead, p_dir; старые вызовы работают как раньше
-- Можно запускать повторно, данные не удаляются.
alter table public.tasks add column if not exists lead_id uuid references public.leads(id) on delete set null;
create index if not exists tasks_lead on public.tasks(lead_id) where lead_id is not null;

create table if not exists public.dir_notes(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  by_id uuid references public.staff(id) on delete set null,
  by_name text,
  title text not null,
  note text,
  due date,
  priority text not null default 'normal',
  place_id uuid references public.places(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  lat double precision, lng double precision,
  status text not null default 'new' check (status in ('new','seen','done','cancelled')),
  seen_at timestamptz, seen_by text,
  done_at timestamptz, done_by text, done_note text,
  reminded_on date
);
create index if not exists dir_notes_open on public.dir_notes(created_at) where status in ('new','seen');
alter table public.dir_notes enable row level security;
do $$ begin
  drop policy if exists dn_read on public.dir_notes;
  create policy dn_read on public.dir_notes for select to authenticated
    using (public.is_admin() or public._is_cashier());
end $$;
do $$ begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dir_notes') then
    alter publication supabase_realtime add table public.dir_notes;
  end if;
end $$;

drop function if exists public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text);
create or replace function public.task_add_cashier(p_staff uuid, p_title text, p_note text default null, p_due date default null,
  p_priority text default 'normal', p_lat double precision default null, p_lng double precision default null,
  p_contact text default null, p_phone text default null, p_address text default null,
  p_place uuid default null, p_lead uuid default null, p_dir boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; st public.staff; r public.tasks; n public.dir_notes; ttl text; nt text; c text; ph text; ad text; pid uuid; lid uuid; pr text;
  td date := (now() at time zone 'Asia/Yerevan')::date;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  ttl := nullif(left(trim(coalesce(p_title, '')), 300), '');
  if ttl is null then return jsonb_build_object('error', 'NEED_TITLE'); end if;
  if not coalesce(p_dir, false) then
    select * into st from public.staff where id = p_staff and status = 'approved';
    if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  if p_due is not null and p_due < td then return jsonb_build_object('error', 'BAD_DUE'); end if;
  if p_place is not null then
    select id into pid from public.places where id = p_place;
    if pid is null then return jsonb_build_object('error', 'BAD_LINK'); end if;
  elsif p_lead is not null then
    select id, place_id into lid, pid from public.leads where id = p_lead;   -- клиент уже стал объектом — задание видно и в объекте
    if lid is null then return jsonb_build_object('error', 'BAD_LINK'); end if;
  end if;
  pr := case when p_priority in ('important', 'urgent') then p_priority else 'normal' end;
  c := nullif(left(trim(coalesce(p_contact, '')), 120), ''); ph := nullif(left(trim(coalesce(p_phone, '')), 40), ''); ad := nullif(left(trim(coalesce(p_address, '')), 300), '');
  nt := nullif(concat_ws(E'\n', case when c is not null or ph is not null then '👤 ' || concat_ws(' · ', c, ph) end, case when ad is not null then '📍 ' || ad end,
                         nullif(left(trim(coalesce(p_note, '')), 1500), '')), '');
  if coalesce(p_dir, false) then
    insert into public.dir_notes(by_id, by_name, title, note, due, priority, place_id, lead_id, lat, lng, reminded_on)
    values ((select id from public.staff where id = auth.uid()), who, ttl, nt, p_due, pr, pid, lid, p_lat, p_lng, case when p_due is null or p_due <= td then td end)
    returning * into n;
    perform public._notify(null, true, 'Հիշեցում դրամարկղից', who || '՝ ' || ttl || coalesce(' · մինչև ' || to_char(p_due, 'DD.MM'), ''), null);
    return jsonb_build_object('id', n.id, 'dir', true);
  end if;
  insert into public.tasks(staff_id, title, note, due, priority, created_by, lat, lng, by_name, origin, place_id, lead_id)
  values (st.id, ttl, nt, p_due, pr, auth.uid(), p_lat, p_lng, who, 'cashier', pid, lid)
  returning * into r;     -- уведомление работнику и запись в хронологию делает триггер _tasks_audit
  if lid is not null then perform public._lead_log(lid, who, 'cashier', 'Առաջադրանք՝ ' || st.name || ' · ' || ttl); end if;
  perform public._notify(null, true, 'Առաջադրանք դրամարկղից', who || ' → ' || st.name || '՝ ' || ttl || coalesce(' · մինչև ' || to_char(p_due, 'DD.MM'), ''), r.id);
  return jsonb_build_object('id', r.id);
end $$;

-- задания, которые дала касса, и её напоминания директору (кассир не видит чужие задачи напрямую)
create or replace function public.tasks_given() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public._is_cashier()) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'created_at') desc) from (
    (select jsonb_build_object('id', t.id, 'title', t.title, 'note', t.note, 'due', t.due, 'priority', t.priority, 'status', t.status,
             'created_at', t.created_at, 'seen_at', t.seen_at, 'report_at', t.report_at, 'done_at', t.done_at, 'done_note', t.done_note,
             'by_name', t.by_name, 'staff_name', s.name, 'has_point', t.lat is not null, 'to_dir', false,
             'place_id', t.place_id, 'lead_id', t.lead_id, 'link_name', coalesce(nullif(p.client_name, ''), p.name, l.client_name)) x
      from public.tasks t join public.staff s on s.id = t.staff_id
      left join public.places p on p.id = t.place_id left join public.leads l on l.id = t.lead_id
     where t.origin = 'cashier' and t.created_at > now() - interval '45 days'
     order by t.created_at desc limit 200)
    union all
    (select jsonb_build_object('id', n.id, 'title', n.title, 'note', n.note, 'due', n.due, 'priority', n.priority, 'status', n.status,
             'created_at', n.created_at, 'seen_at', n.seen_at, 'report_at', null, 'done_at', n.done_at, 'done_note', n.done_note,
             'by_name', n.by_name, 'staff_name', null, 'has_point', n.lat is not null, 'to_dir', true,
             'place_id', n.place_id, 'lead_id', n.lead_id, 'link_name', coalesce(nullif(p.client_name, ''), p.name, l.client_name),
             'seen_by', n.seen_by, 'done_by', n.done_by) x
      from public.dir_notes n
      left join public.places p on p.id = n.place_id left join public.leads l on l.id = n.lead_id
     where n.created_at > now() - interval '45 days'
     order by n.created_at desc limit 100)) q), '[]'::jsonb);
end $$;

create or replace function public.task_cancel_cashier(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; n public.dir_notes;
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into t from public.tasks where id = p_id and origin = 'cashier' for update;
  if t.id is null then
    select * into n from public.dir_notes where id = p_id for update;
    if n.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if n.status not in ('new', 'seen') then return jsonb_build_object('error', 'WRONG_STATUS'); end if;
    update public.dir_notes set status = 'cancelled' where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  if t.status <> 'new' then return jsonb_build_object('error', 'WRONG_STATUS'); end if;
  update public.tasks set status = 'cancelled' where id = p_id;   -- работнику уходит «Задача отменена» (триггер)
  return jsonb_build_object('ok', true);
end $$;

-- директор отмечает напоминание кассы: seen — видел, done — сделано
create or replace function public.dir_note_mark(p_id uuid, p_what text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n public.dir_notes; who text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_what not in ('seen', 'done') then return jsonb_build_object('error', 'BAD_WHAT'); end if;
  select * into n from public.dir_notes where id = p_id for update;
  if n.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if n.status not in ('new', 'seen') then return jsonb_build_object('error', 'WRONG_STATUS'); end if;
  who := public._actor_name(auth.uid());
  if p_what = 'seen' then
    if n.status = 'seen' then return jsonb_build_object('ok', true); end if;
    update public.dir_notes set status = 'seen', seen_at = now(), seen_by = who where id = p_id;
    perform public._notify_cashiers('Տնօրենը տեսել է հիշեցումը', n.title);
  else
    update public.dir_notes set status = 'done', done_at = now(), done_by = who, done_note = nullif(left(trim(coalesce(p_note, '')), 500), ''),
           seen_at = coalesce(seen_at, now()), seen_by = coalesce(seen_by, who) where id = p_id;
    perform public._notify_cashiers('Տնօրենը նշել է՝ արված է', n.title);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- в день срока директору приходит уведомление ещё раз (один раз в день срока)
create or replace function public.dir_note_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n record; k int := 0; td date := (now() at time zone 'Asia/Yerevan')::date;
begin
  for n in select id, title, by_name from public.dir_notes
            where status in ('new', 'seen') and due is not null and due <= td and (reminded_on is null or reminded_on < due) for update loop
    perform public._notify(null, true, 'Հիշեցում՝ այսօր', coalesce(n.by_name || '՝ ', '') || n.title, null);
    update public.dir_notes set reminded_on = td where id = n.id;
    k := k + 1;
  end loop;
  return k;
end $$;

revoke all on function public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text, uuid, uuid, boolean),
  public.tasks_given(), public.task_cancel_cashier(uuid), public.dir_note_mark(uuid, text, text) from public, anon;
grant execute on function public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text, uuid, uuid, boolean),
  public.tasks_given(), public.task_cancel_cashier(uuid), public.dir_note_mark(uuid, text, text) to authenticated;
revoke all on function public.dir_note_reminders() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'dir-note-reminders';
    perform cron.schedule('dir-note-reminders', '0 5 * * *', 'select public.dir_note_reminders()');   -- 09:00 по Еревану
  end if;
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_stage_tp.sql
-- ===================================================================
-- В названиях стадий «տեխ. պայման» / «տեխնիկական պայման» заменяется на принятое сокращение «ՏՊ».
-- Меняются только названия в справочнике стадий; объекты, их текущие стадии и история не затрагиваются. Можно запускать повторно.
update public.stage_defs
   set name = regexp_replace(name, '[Տտ]եխ(նիկական|\.)?\s*պայման(ներ)?', 'ՏՊ', 'g')
 where name ~ '[Տտ]եխ(նիկական|\.)?\s*պայման';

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

-- >>> migration_place_chat_members.sql
-- ===================================================================
-- Лента объекта («Նշումներ») видна только участникам объекта, директору и кассиру (решение директора 17.12).
-- Участник: нынешний или бывший ответственный, тот, кто завёл объект или привёл клиента, писал или снимал в ленте,
-- просил деньги по объекту, добавлял по нему работу или фото работ. Можно запускать повторно.
create or replace function public._place_member(p_place uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public._is_cashier()
      or (exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')
          and (exists(select 1 from public.places p where p.id = p_place and (p.holder_id = auth.uid() or p.created_by = auth.uid()))
            or exists(select 1 from public.place_holder_log h where h.place_id = p_place and h.to_id = auth.uid())
            or exists(select 1 from public.place_msgs m where m.place_id = p_place and m.staff_id = auth.uid())
            or exists(select 1 from public.leads l where l.place_id = p_place and (l.staff_id = auth.uid() or l.holder_id = auth.uid()))
            or exists(select 1 from public.cash_requests r where r.place_id = p_place and r.requester_id = auth.uid())
            or exists(select 1 from public.cash_expected e where e.place_id = p_place and e.staff_id = auth.uid())
            or exists(select 1 from public.work_photos w where w.place_id = p_place and w.staff_id = auth.uid()))) $$;
revoke all on function public._place_member(uuid) from public, anon;
grant execute on function public._place_member(uuid) to authenticated;

drop policy if exists pm_read on public.place_msgs;
create policy pm_read on public.place_msgs for select to authenticated using (public._place_member(place_id));
drop policy if exists pr_read on public.place_reads;
create policy pr_read on public.place_reads for select to authenticated using (public._place_member(place_id));
do $$ begin
  drop policy if exists photos_read_place_msgs on storage.objects;
  create policy photos_read_place_msgs on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(select 1 from public.place_msgs m where m.path = storage.objects.name and public._place_member(m.place_id)));
end $$;

-- кто участвовал в объекте — для шапки ленты в админке и кассе
create or replace function public.place_members(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier() then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'holder', s.id = (select holder_id from public.places where id = p_place)) order by s.name)
      from public.staff s
     where s.id in (select holder_id from public.places where id = p_place union select created_by from public.places where id = p_place
                    union select to_id from public.place_holder_log where place_id = p_place
                    union select staff_id from public.place_msgs where place_id = p_place
                    union select staff_id from public.leads where place_id = p_place union select holder_id from public.leads where place_id = p_place
                    union select requester_id from public.cash_requests where place_id = p_place
                    union select staff_id from public.cash_expected where place_id = p_place
                    union select staff_id from public.work_photos where place_id = p_place)), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.place_members(uuid) from public, anon;
grant execute on function public.place_members(uuid) to authenticated;
notify pgrst, 'reload schema';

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

-- >>> migration_31b.sql
-- ===================================================================
-- Сборка 3.1, часть Б: клиенты у работника. Можно запускать повторно.
-- «Նոր հայտ» (клиент найден, замера ещё нет), замер по своей заявке, фирма и вид с первого шага,
-- обязательные данные Arev Energy (7 пунктов) с отметкой «сейчас нет», напоминания о зависших заявках.
alter table public.leads add column if not exists kind text not null default 'std';   -- std | hh (հեղինակային հսկողություն, только EnergoBuild)
alter table public.leads add column if not exists docs jsonb not null default '{}'::jsonb;   -- {pass:{path}|{no}, email:{v}, copass:{na:true} ...}
alter table public.leads add column if not exists found_by uuid references public.staff(id) on delete set null;   -- кто привёл клиента
alter table public.leads add column if not exists found_name text;
alter table public.leads add column if not exists touched_at timestamptz;   -- последнее движение по заявке (для напоминаний)
alter table public.leads add column if not exists stale_at timestamptz;     -- когда последний раз напомнили
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'leads_kind_chk') then
    alter table public.leads add constraint leads_kind_chk check (kind in ('std','hh'));
  end if;
end $$;

-- ключи обязательных данных: фото (p) или текст (t)
create or replace function public._lead_doc_keys() returns table(k text, typ text, ord int, label text)
language sql immutable as $$
  values ('pass','p',1,'Վարկառուի անձնագիր կամ նույնականացման քարտ'), ('cert','p',2,'Վկայական'), ('email','t',3,'Էլեկտրոնային փոստի հասցե'),
         ('phone1','t',4,'Հեռախոսահամար 1'), ('phone2','t',5,'Հեռախոսահամար 2'),
         ('copass','p',6,'Համավարկառուի անձնագիր կամ նույնականացման քարտ'), ('hec','t',7,'ՀԷՑ բաժանորդային կոդ') $$;

-- очистка присланных данных: только известные ключи; фото — только из своей папки; «нет созаёмщика» — только у созаёмщика
create or replace function public._lead_docs_clean(p_docs jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(d.k, x.v), '{}'::jsonb)
    from public._lead_doc_keys() d
    cross join lateral (select case
        when jsonb_typeof(p_docs -> d.k) <> 'object' then null
        when d.k = 'copass' and (p_docs -> d.k ->> 'na') = 'true' then jsonb_build_object('na', true)
        when d.typ = 'p' and (p_docs -> d.k ->> 'path') like auth.uid()::text || '/%' and length(p_docs -> d.k ->> 'path') < 300
          then jsonb_build_object('path', p_docs -> d.k ->> 'path')
        when d.typ = 't' and nullif(trim(p_docs -> d.k ->> 'v'), '') is not null then jsonb_build_object('v', left(trim(p_docs -> d.k ->> 'v'), 120))
        when nullif(trim(p_docs -> d.k ->> 'no'), '') is not null then jsonb_build_object('no', left(trim(p_docs -> d.k ->> 'no'), 200))
        else null end v) x
   where x.v is not null and jsonb_typeof(p_docs) = 'object' $$;
revoke all on function public._lead_docs_clean(jsonb) from public, anon, authenticated;

-- чего не хватает: только у Arev Energy; пункт закрыт, если есть значение/фото или «созаёмщика нет»
create or replace function public._lead_docs_missing(p_firm text, p_docs jsonb) returns jsonb
language sql immutable as $$
  select case when p_firm = 'ae' then coalesce((
    select jsonb_agg(jsonb_build_object('k', d.k, 'label', d.label, 'typ', d.typ, 'no', p_docs -> d.k ->> 'no') order by d.ord)
      from public._lead_doc_keys() d
     where not (coalesce(p_docs -> d.k, '{}'::jsonb) ? 'path' or coalesce(p_docs -> d.k, '{}'::jsonb) ? 'v' or coalesce(p_docs -> d.k, '{}'::jsonb) ? 'na')), '[]'::jsonb)
    else '[]'::jsonb end $$;

-- фото документов попадают и в общий список файлов заявки (их видят те же, кто видит заявку)
create or replace function public._lead_doc_photos(p_docs jsonb, p_by text) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', p_docs -> d.k ->> 'path', 'by', p_by, 'name', d.label, 'doc', d.k) order by d.ord), '[]'::jsonb)
    from public._lead_doc_keys() d where d.typ = 'p' and (p_docs -> d.k) ? 'path' $$;

-- ---------- замер сразу (как раньше) + фирма, вид, обязательные данные. Старое приложение (9 параметров) работает как прежде ----------
drop function if exists public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb);
create or replace function public.lead_add(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_equipment text, p_price int, p_photos jsonb default null, p_firm text default null, p_kind text default null, p_docs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; cl text; eq text; dc jsonb; kd text;
begin
  s := public._staff();
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_lat is not null and (p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then p_lat := null; p_lng := null; end if;
  if p_firm is not null and p_firm not in ('ae','eb') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  kd := case when p_kind = 'hh' and p_firm = 'eb' then 'hh' else 'std' end;
  dc := case when p_firm = 'ae' then public._lead_docs_clean(p_docs) else '{}'::jsonb end;
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, note, equipment, equipment0, price, price0, photos,
                           firm, kind, docs, found_by, found_name, touched_at)
  values (s.id, s.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          p_lat, p_lng, nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price,
          public._lead_files(p_photos, s.name) || public._lead_doc_photos(dc, s.name), p_firm, kd, dc, s.id, s.name, now())
  returning * into r;
  perform public._lead_log(r.id, s.name, 'worker', 'Չափագրումն ուղարկվել է');
  perform public._notify_cashiers('Նոր չափագրում՝ ' || s.name, cl || coalesce(' · ' || p_price || ' ֏', ''));
  perform public._notify(null, true, 'Նոր չափագրում՝ ' || s.name, cl || coalesce(' · ' || p_price || ' ֏', ''), null);
  return jsonb_build_object('id', r.id, 'missing', public._lead_docs_missing(r.firm, r.docs));
end $$;
revoke all on function public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb, text, text, jsonb) from public, anon;
grant execute on function public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb, text, text, jsonb) to authenticated;

-- ---------- «Նոր հայտ»: работник сам нашёл клиента, замера ещё не было; клиент числится за ним ----------
create or replace function public.lead_new_worker(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_firm text, p_kind text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; cl text; kd text;
begin
  s := public._staff();
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_firm is null or p_firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then p_lat := null; p_lng := null; end if;
  kd := case when p_kind = 'hh' and p_firm = 'eb' then 'hh' else 'std' end;
  if exists(select 1 from public.leads where found_by = s.id and client_name = cl and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, note, need_meas, holder_id, holder_name, firm, kind,
                           found_by, found_name, touched_at)
  values (s.id, s.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          p_lat, p_lng, nullif(left(trim(coalesce(p_note, '')), 2000), ''), true, s.id, s.name, p_firm, kd, s.id, s.name, now())
  returning * into r;
  perform public._lead_log(r.id, s.name, 'worker', 'Նոր հայտ · հաճախորդին գտել է՝ ' || s.name);
  perform public._notify_cashiers('Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''));
  perform public._notify(null, true, 'Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''), null);
  return jsonb_build_object('id', r.id);
end $$;
revoke all on function public.lead_new_worker(text, text, text, double precision, double precision, text, text, text) from public, anon;
grant execute on function public.lead_new_worker(text, text, text, double precision, double precision, text, text, text) to authenticated;

-- ---------- «Չափագրումն արված է»: тот, у кого заявка на замер, вносит результат; заявка уходит в офис ----------
create or replace function public.lead_meas_worker(p_id uuid, p_equipment text, p_price int, p_note text default null, p_photos jsonb default null, p_docs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; eq text; dc jsonb;
begin
  s := public._staff();
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if r.holder_id is distinct from s.id then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not r.need_meas then return jsonb_build_object('error', 'ALREADY_MEASURED'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  if eq is null then return jsonb_build_object('error', 'NEED_EQUIPMENT'); end if;
  dc := case when r.firm = 'ae' then r.docs || public._lead_docs_clean(p_docs) else r.docs end;
  update public.leads set need_meas = false, holder_id = null, holder_name = null, staff_id = s.id, staff_name = s.name,
         equipment = eq, equipment0 = eq, price = coalesce(p_price, price), price0 = coalesce(p_price, price),
         note = coalesce(nullif(left(trim(coalesce(p_note, '')), 2000), ''), note),
         photos = photos || public._lead_files(p_photos, s.name) || public._lead_doc_photos(public._lead_docs_clean(p_docs), s.name),
         docs = dc, touched_at = now()
   where id = p_id returning * into r;
  perform public._lead_log(p_id, s.name, 'worker', 'Չափագրումն արված է' || coalesce(' · գինը՝ ' || p_price || ' ֏', ''));
  perform public._notify_cashiers('Չափագրումն արված է՝ ' || s.name, r.client_name || coalesce(' · ' || r.price || ' ֏', ''));
  perform public._notify(null, true, 'Չափագրումն արված է՝ ' || s.name, r.client_name || coalesce(' · ' || r.price || ' ֏', ''), null);
  return jsonb_build_object('ok', true, 'missing', public._lead_docs_missing(r.firm, r.docs));
end $$;
revoke all on function public.lead_meas_worker(uuid, text, int, text, jsonb, jsonb) from public, anon;
grant execute on function public.lead_meas_worker(uuid, text, int, text, jsonb, jsonb) to authenticated;

-- ---------- догрузить недостающее: замерщик, тот у кого заявка, ответственный за объект, кассир, директор. Работает и когда заявка стала объектом ----------
create or replace function public.lead_doc_set(p_id uuid, p_key text, p_value text default null, p_path text default null, p_no text default null, p_na boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; one jsonb; d record;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')
        and (r.staff_id = auth.uid() or r.holder_id = auth.uid() or r.found_by = auth.uid()
             or exists(select 1 from public.places p where p.id = r.place_id and p.holder_id = auth.uid()))
    then who := (select name from public.staff where id = auth.uid()); role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage = 'closed' then return jsonb_build_object('error', 'CLOSED'); end if;
  select * into d from public._lead_doc_keys() x where x.k = p_key;
  if d.k is null then return jsonb_build_object('error', 'BAD_KEY'); end if;
  one := public._lead_docs_clean(jsonb_build_object(p_key, jsonb_strip_nulls(jsonb_build_object('v', p_value, 'path', p_path, 'no', p_no, 'na', case when p_na then true end)))) -> p_key;
  if one is null then return jsonb_build_object('error', case when d.typ = 'p' then 'NEED_FILE' else 'EMPTY' end); end if;
  update public.leads set docs = docs || jsonb_build_object(p_key, one),
         photos = case when one ? 'path' then photos || jsonb_build_array(jsonb_build_object('path', one ->> 'path', 'by', who, 'name', d.label, 'doc', d.k)) else photos end,
         touched_at = now()
   where id = p_id returning * into r;
  perform public._lead_log(p_id, who, role, case when one ? 'no' then 'Հիմա չկա՝ ' || d.label || ' · ' || (one ->> 'no')
                                                 when one ? 'na' then d.label || '՝ չկա' else 'Ավելացվել է՝ ' || d.label end);
  if r.place_id is not null and not (one ? 'no') then perform public._place_sys(r.place_id, 'Ավելացվել է փաստաթուղթ՝ ' || d.label || ' · ' || who, who, null); end if;
  return jsonb_build_object('ok', true, 'missing', public._lead_docs_missing(r.firm, r.docs));
end $$;
revoke all on function public.lead_doc_set(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.lead_doc_set(uuid, text, text, text, text, boolean) to authenticated;

-- обязательные данные объекта для участников (страница объекта у работника, чат в админке и кассе)
create or replace function public.place_docs(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('lead_id', l.id, 'firm', l.firm, 'docs', l.docs, 'missing', public._lead_docs_missing(l.firm, l.docs)) order by l.created_at)
      from public.leads l where l.place_id = p_place and l.firm = 'ae' and l.touched_at is not null), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.place_docs(uuid) from public, anon;
grant execute on function public.place_docs(uuid) to authenticated;

-- ---------- напоминания: заявка у работника 3 дня без движения → ему, раз в сутки; недостающие документы → раз в 3 дня ----------
create or replace function public.lead_stale_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; ms jsonb; who uuid;
begin
  for r in select * from public.leads l where l.stage not in ('object','closed') and l.holder_id is not null
            and coalesce(l.touched_at, l.created_at) < now() - interval '3 days' and coalesce(l.stale_at, '-infinity') < now() - interval '20 hours' loop
    perform public._notify(r.holder_id, false, 'Հայտը 3 օր անշարժ է', r.client_name || ' · նշեք չափագրումը կամ փոխանցեք', null);
    update public.leads set stale_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select l.*, p.holder_id place_holder from public.leads l left join public.places p on p.id = l.place_id
            where l.firm = 'ae' and l.stage <> 'closed' and not l.need_meas and l.touched_at is not null and coalesce(l.stale_at, '-infinity') < now() - interval '3 days'
              and coalesce(l.touched_at, l.created_at) < now() - interval '1 day' loop
    ms := public._lead_docs_missing(r.firm, r.docs);
    if jsonb_array_length(ms) = 0 then continue; end if;
    who := coalesce(r.place_holder, r.staff_id);
    perform public._notify(who, false, 'Պակասում է փաստաթուղթ՝ ' || jsonb_array_length(ms), r.client_name || ' · ' || (select string_agg(x ->> 'label', ', ') from jsonb_array_elements(ms) x), null);
    update public.leads set stale_at = now() where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lead_stale_reminders() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'lead-stale-reminders';
    perform cron.schedule('lead-stale-reminders', '15 5 * * *', 'select public.lead_stale_reminders()');   -- 09:15 по Еревану
  end if;
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31c.sql
-- ===================================================================
-- migration_31c: сборка 3.1, часть C
--  1) заявка: «что нужно» (գնառաջարկ / ՉՓԳ / ՆԽԳԾ)
--  2) EnergoBuild «Հեղինակային հսկողություն»: своя дорожка стадий (idx 100–106), три обхода с плановыми датами и напоминаниями
--  3) проектная стадия: подтверждением может быть файл, не только фото
--  4) «Ստացա գումար»: работник отмечает деньги, полученные от клиента по объекту; кассир принимает
--  5) запись кассы помнит объект и ожидаемый платёж
-- Только добавления и замена функций. Можно запускать повторно.

-- ---------- 1. заявка ----------
alter table public.leads add column if not exists need text;
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'leads_need_chk') then
    alter table public.leads add constraint leads_need_chk check (need is null or need in ('offer','meas','project'));
  end if;
end $$;
drop function if exists public.lead_new_worker(text, text, text, double precision, double precision, text, text, text);
create or replace function public.lead_new_worker(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_firm text, p_kind text default null, p_need text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; cl text; kd text; nd text := case when p_need in ('offer','meas','project') then p_need end;
begin
  s := public._staff();
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_firm is null or p_firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then p_lat := null; p_lng := null; end if;
  kd := case when p_kind = 'hh' and p_firm = 'eb' then 'hh' else 'std' end;
  if exists(select 1 from public.leads where found_by = s.id and client_name = cl and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, note, need_meas, holder_id, holder_name, firm, kind,
                           found_by, found_name, touched_at, need, work_stage, work_stage_at)
  values (s.id, s.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          p_lat, p_lng, nullif(left(trim(coalesce(p_note, '')), 2000), ''), true, s.id, s.name, p_firm, kd, s.id, s.name, now(), nd,
          case when kd = 'hh' then 100 end, case when kd = 'hh' then now() end)
  returning * into r;
  perform public._lead_log(r.id, s.name, 'worker', 'Նոր հայտ · հաճախորդին գտել է՝ ' || s.name);
  perform public._notify_cashiers('Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''));
  perform public._notify(null, true, 'Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''), null);
  return jsonb_build_object('id', r.id);
end $$;
revoke all on function public.lead_new_worker(text, text, text, double precision, double precision, text, text, text, text) from public, anon;
grant execute on function public.lead_new_worker(text, text, text, double precision, double precision, text, text, text, text) to authenticated;

-- «что нужно» может поправить автор, держатель, кассир, директор
create or replace function public.lead_need_set(p_id uuid, p_need text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not (public.is_admin() or public._is_cashier() or r.staff_id = auth.uid() or r.holder_id = auth.uid() or r.found_by = auth.uid()) then
    return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_need is not null and p_need not in ('offer','meas','project') then return jsonb_build_object('error', 'BAD_NEED'); end if;
  who := public._actor_name(auth.uid());
  update public.leads set need = p_need where id = p_id;
  perform public._lead_log(p_id, who, case when public.is_admin() then 'admin' when public._is_cashier() then 'cashier' else 'worker' end,
    'Պետք է՝ ' || case p_need when 'offer' then 'գնառաջարկ' when 'meas' then 'չափագրում' when 'project' then 'նախագիծ' else '—' end);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_need_set(uuid, text) from public, anon;
grant execute on function public.lead_need_set(uuid, text) to authenticated;

-- ---------- 2. Հեղինակային հսկողություն ----------
-- стадии ՀՀ лежат под своим ключом 'hh': старые версии приложения и страниц их не видят, у обычных объектов EnergoBuild ничего не меняется
do $$ declare c text; begin
  select conname into c from pg_constraint where conrelid = 'public.stage_defs'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%firm%';
  if c is not null then execute 'alter table public.stage_defs drop constraint ' || quote_ident(c); end if;
  alter table public.stage_defs add constraint stage_defs_firm_chk check (firm in ('ae','eb','hh'));
end $$;
delete from public.stage_defs where firm = 'eb' and idx >= 100;
insert into public.stage_defs(firm, idx, name, kind, role, grp, lim_days, per10) values
('hh',100,'Գնառաջարկ',null,'office',null,0,false),
('hh',101,'Պայմանագիր',null,'office',null,0,false),
('hh',102,'Ֆինանսական փուլ',null,'office',null,0,false),
('hh',103,'Շրջայց 1, 2, 3','visit','meas',null,0,false),
('hh',104,'Համապատասխանության ստացում կամ մերժում',null,'office',null,0,false),
('hh',105,'Ակտերի և արձանագրությունների ներկայացում',null,'office',null,0,false),
('hh',106,'Գործի փակում',null,'office',null,0,false)
on conflict (firm, idx) do nothing;

alter table public.places add column if not exists hh boolean not null default false;

-- заявка ՀՀ стала объектом → объект на дорожке ՀՀ
create or replace function public._lead_hh_place() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.place_id is not null and new.kind = 'hh' then
    update public.places set hh = true,
           stage = case when stage is null or stage < 100 then greatest(coalesce(new.work_stage, 100), 100) else stage end,
           stage_at = case when stage is null or stage < 100 then now() else stage_at end,
           firm = coalesce(firm, 'eb')
     where id = new.place_id and not hh;
  end if;
  return new;
end $$;
drop trigger if exists leads_hh_place on public.leads;
create trigger leads_hh_place after insert or update of place_id, kind on public.leads for each row execute function public._lead_hh_place();

create or replace function public.place_pass(p_place uuid, p_to uuid, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; tn public.staff; nxt int; last boolean; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if a.role <> 'worker' then return jsonb_build_object('error', 'NOT_HOLDER'); end if;
  if x.stage is null or x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  if x.stage = 103 then return jsonb_build_object('error', 'NEED_VISITS'); end if;
  if not exists(select 1 from public.place_msgs m where m.place_id = x.id and m.tag = 'stage' and m.stage = x.stage
       and (m.kind = 'photo' or (m.kind = 'file' and exists(select 1 from public.stage_defs d where d.firm = x.firm and d.idx = x.stage and d.role = 'design')))) then
    return jsonb_build_object('error', 'NEED_PHOTO');
  end if;
  select min(idx) into nxt from public.stage_defs where firm = case when x.stage >= 100 then 'hh' else x.firm end and idx > x.stage;
  last := nxt is null;
  if last then
    update public.places set stage_done = true where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, x.stage, true, a.who, nt);
    perform public._place_sys(x.id, 'Աշխատանքն ավարտված է · ' || a.who, a.who, x.stage);
    perform public._notify_cashiers_l('Օբյեկտի աշխատանքն ավարտված է', x.name || ' · ' || a.who, 'place:' || x.id);
    return jsonb_build_object('ok', true, 'done', true);
  end if;
  select * into tn from public.staff where id = p_to and status = 'approved';
  if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  update public.places set stage = nxt, stage_done = false, stage_at = now(), holder_id = tn.id, holder_name = tn.name, holder_at = now() where id = x.id;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, nxt, false, a.who, nt);
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (x.id, x.holder_name, tn.id, tn.name, a.who, 'worker', nt);
  perform public._place_sys(x.id, 'Փուլն ավարտված է · փոխանցվել է՝ ' || tn.name || ' · ' || a.who || coalesce(' · ' || nt, ''), a.who, nxt);
  if tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  perform public._notify_cashiers_l('Փուլն ավարտված է', x.name || ' · ' || a.who || ' → ' || tn.name, 'place:' || x.id);
  return jsonb_build_object('ok', true, 'stage', nxt);
end $$;

create or replace function public.place_msg_send(p_place uuid, p_client uuid, p_kind text, p_body text default null, p_path text default null,
  p_name text default null, p_size bigint default null, p_dur int default null, p_tag text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; m public.place_msgs; t text; tg text;
begin
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_client is not null then
    select * into m from public.place_msgs where place_id = p_place and client_id = p_client;
    if m.id is not null then return to_jsonb(m); end if;
  end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_kind not in ('text','file','voice','photo') then return jsonb_build_object('error', 'WRONG_KIND'); end if;
  if p_kind = 'photo' and a.role = 'worker' then return jsonb_build_object('error', 'WRONG_KIND'); end if;
  t := nullif(left(trim(coalesce(p_body, '')), 2000), '');
  if p_kind = 'text' and t is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if p_kind <> 'text' and not public._own_path(p_path) then return jsonb_build_object('error', 'NEED_FILE'); end if;
  tg := case when p_tag = 'qc' then 'qc' when p_tag = 'stage' and p_kind = 'file' and x.stage is not null then 'stage' else null end;
  insert into public.place_msgs(place_id, client_id, staff_id, by_name, role, kind, body, path, fname, size_b, dur_s, stage, tag)
  values (x.id, p_client, a.uid, a.who, a.role, p_kind, t, case when p_kind <> 'text' then p_path end, left(p_name, 120), p_size,
          case when p_kind = 'voice' then least(greatest(coalesce(p_dur, 0), 0), 7200) end, x.stage, tg)
  returning * into m;
  if a.role <> 'worker' and x.holder_id is not null and x.holder_id is distinct from a.uid then
    perform public._notify_l(x.holder_id, 'Նոր նշում օբյեկտում', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  if tg = 'qc' and a.role = 'worker' then
    perform public._notify_cashiers_l('Որակի ստուգում՝ նոր նյութ', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  return to_jsonb(m);
end $$;

create or replace function public.place_stage_set(p_place uuid, p_stage int, p_done boolean default false, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; d boolean := coalesce(p_done, false);
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = case when p_stage >= 100 and x.firm = 'eb' then 'hh' else x.firm end and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  else d := false;
  end if;
  if x.stage is not distinct from p_stage and x.stage_done = d then return jsonb_build_object('ok', true, 'same', true); end if;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note)
    values (x.id, x.stage, p_stage, d, a.who, nullif(left(trim(coalesce(p_note, '')), 300), ''));
  update public.places set stage = p_stage, stage_done = d,
         stage_at = case when x.stage is distinct from p_stage then now() else coalesce(stage_at, now()) end
   where id = x.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.pre_stage_set(p_kind text, p_id uuid, p_stage int, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; fm text; cur int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_kind = 'lead' then
    select firm, work_stage into fm, cur from public.leads where id = p_id and stage not in ('object', 'closed') for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  elsif p_kind = 'exp' then
    select firm, work_stage into fm, cur from public.cash_expected where id = p_id and place_id is null and status = 'open' for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  else return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if fm is null or fm not in ('ae', 'eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = case when p_stage >= 100 and fm = 'eb' then 'hh' else fm end and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  end if;
  if cur is not distinct from p_stage then return jsonb_build_object('ok', true, 'same', true); end if;
  if p_kind = 'lead' then
    update public.leads set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
    perform public._lead_log(p_id, a.who, 'cashier', 'Փուլ՝ ' || coalesce((select name from public.stage_defs where firm = fm and idx = p_stage), '—'));
  else
    update public.cash_expected set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create table if not exists public.place_visits(
  place_id uuid not null references public.places(id) on delete cascade,
  n int not null check (n between 1 and 3),
  plan_on date,
  plan_by text,
  done_at timestamptz,
  done_by uuid references public.staff(id) on delete set null,
  done_name text,
  note text,
  remind_eve date,
  remind_day date,
  primary key (place_id, n)
);
alter table public.place_visits enable row level security;
do $$ begin
  drop policy if exists pv_read on public.place_visits;
  create policy pv_read on public.place_visits for select to authenticated using (public._place_member(place_id));
end $$;
grant select on public.place_visits to authenticated;

-- плановая дата обхода: кассир или директор
create or replace function public.place_visit_plan(p_place uuid, p_n int, p_date date, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not x.hh then return jsonb_build_object('error', 'NOT_HH'); end if;
  if p_n is null or p_n not between 1 and 3 then return jsonb_build_object('error', 'BAD_N'); end if;
  if exists(select 1 from public.place_visits where place_id = p_place and n = p_n and done_at is not null) then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  insert into public.place_visits(place_id, n, plan_on, plan_by) values (p_place, p_n, p_date, a.who)
  on conflict (place_id, n) do update set plan_on = excluded.plan_on, plan_by = excluded.plan_by, remind_eve = null, remind_day = null;
  if x.holder_id is not null and p_date is not null then
    perform public._notify_l(x.holder_id, 'Շրջայց ' || p_n || ' · ' || to_char(p_date, 'DD.MM'), x.name || ' · նշանակել է՝ ' || a.who, 'place:' || x.id);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_visit_plan(uuid, int, date, text) from public, anon;
grant execute on function public.place_visit_plan(uuid, int, date, text) to authenticated;

-- обход сделан: ответственный по объекту (или кассир / директор). Фото — по желанию. После третьего — следующая стадия.
create or replace function public.place_visit_done(p_place uuid, p_n int, p_path text default null, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if not x.hh or x.stage is distinct from 103 then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if p_n is null or p_n not between 1 and 3 then return jsonb_build_object('error', 'BAD_N'); end if;
  if exists(select 1 from public.place_visits where place_id = p_place and n = p_n and done_at is not null) then return jsonb_build_object('ok', true, 'same', true); end if;
  if p_n > 1 and not exists(select 1 from public.place_visits where place_id = p_place and n = p_n - 1 and done_at is not null) then
    return jsonb_build_object('error', 'ORDER'); end if;
  if p_path is not null and not public._own_path(p_path) then return jsonb_build_object('error', 'NEED_FILE'); end if;
  insert into public.place_visits(place_id, n, done_at, done_by, done_name, note) values (p_place, p_n, now(), a.uid, a.who, nt)
  on conflict (place_id, n) do update set done_at = now(), done_by = excluded.done_by, done_name = excluded.done_name, note = excluded.note;
  if p_path is not null then
    insert into public.place_msgs(place_id, staff_id, by_name, role, kind, body, path, stage, tag)
    values (x.id, a.uid, a.who, a.role, 'photo', 'Շրջայց ' || p_n, p_path, 103, 'stage');
  end if;
  perform public._place_sys(x.id, 'Շրջայց ' || p_n || '-ը կատարված է · ' || a.who || coalesce(' · ' || nt, ''), a.who, 103);
  if p_n = 3 then
    update public.places set stage = 104, stage_done = false, stage_at = now() where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, 103, 104, false, a.who, 'երեք շրջայցն էլ կատարված են');
    perform public._notify_cashiers_l('Երեք շրջայցն էլ կատարված են', x.name || ' · ' || a.who, 'place:' || x.id);
    return jsonb_build_object('ok', true, 'next', 104);
  end if;
  if a.role = 'worker' then perform public._notify_cashiers_l('Շրջայց ' || p_n || '-ը կատարված է', x.name || ' · ' || a.who, 'place:' || x.id); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_visit_done(uuid, int, text, text, text) from public, anon;
grant execute on function public.place_visit_done(uuid, int, text, text, text) to authenticated;

-- «Հիշեցնել»: кассир или директор напоминает ответственному про обход
create or replace function public.place_visit_remind(p_place uuid, p_n int, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; v public.place_visits;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place;
  if x.id is null or not x.hh then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.holder_id is null then return jsonb_build_object('error', 'NO_HOLDER'); end if;
  select * into v from public.place_visits where place_id = p_place and n = p_n;
  if v.done_at is not null then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  perform public._notify_l(x.holder_id, 'Հիշեցում՝ շրջայց ' || p_n, x.name || coalesce(' · ' || to_char(v.plan_on, 'DD.MM'), '') || ' · ' || a.who, 'place:' || x.id);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_visit_remind(uuid, int, text) from public, anon;
grant execute on function public.place_visit_remind(uuid, int, text) to authenticated;

-- автонапоминания: накануне вечером, утром в день обхода, и раз в день — если просрочен
create or replace function public.place_visit_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; td date := (now() at time zone 'Asia/Yerevan')::date; hr int := extract(hour from now() at time zone 'Asia/Yerevan'); cnt int := 0;
begin
  for r in select v.*, p.name, p.holder_id from public.place_visits v join public.places p on p.id = v.place_id
            where v.done_at is null and v.plan_on is not null and p.hh and p.stage = 103 and p.holder_id is not null loop
    if r.plan_on = td + 1 and hr >= 17 and r.remind_eve is null then
      perform public._notify_l(r.holder_id, 'Վաղը՝ շրջայց ' || r.n, r.name, 'place:' || r.place_id);
      update public.place_visits v2 set remind_eve = td where v2.place_id = r.place_id and v2.n = r.n; cnt := cnt + 1;
    elsif r.plan_on = td and r.remind_day is distinct from td then
      perform public._notify_l(r.holder_id, 'Այսօր՝ շրջայց ' || r.n, r.name, 'place:' || r.place_id);
      update public.place_visits v2 set remind_day = td where v2.place_id = r.place_id and v2.n = r.n; cnt := cnt + 1;
    elsif r.plan_on < td and r.remind_day is distinct from td then
      perform public._notify_l(r.holder_id, 'Շրջայց ' || r.n || '-ն ուշանում է', r.name || ' · նախատեսված էր ' || to_char(r.plan_on, 'DD.MM'), 'place:' || r.place_id);
      perform public._notify_cashiers_l('Շրջայց ' || r.n || '-ն ուշանում է', r.name || ' · նախատեսված էր ' || to_char(r.plan_on, 'DD.MM'), 'place:' || r.place_id);
      update public.place_visits v2 set remind_day = td where v2.place_id = r.place_id and v2.n = r.n; cnt := cnt + 1;
    end if;
  end loop;
  return cnt;
end $$;
revoke all on function public.place_visit_reminders() from public, anon, authenticated;

-- стадия 104: результат. Получено → 105. Отказ — причина в ленту, стадию кассир возвращает сама.
create or replace function public.place_hh_result(p_place uuid, p_ok boolean, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not x.hh or x.stage is distinct from 104 then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if coalesce(p_ok, false) then
    update public.places set stage = 105, stage_done = false, stage_at = now() where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, 104, 105, false, a.who, coalesce(nt, 'համապատասխանությունը ստացված է'));
    perform public._place_sys(x.id, 'Համապատասխանությունը ստացված է · ' || a.who || coalesce(' · ' || nt, ''), a.who, 105);
    return jsonb_build_object('ok', true, 'next', 105);
  end if;
  if nt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  perform public._place_sys(x.id, 'Համապատասխանության մերժում՝ ' || nt || ' · ' || a.who, a.who, 104);
  if x.holder_id is not null then perform public._notify_l(x.holder_id, 'Համապատասխանության մերժում', x.name || ' · ' || nt, 'place:' || x.id); end if;
  return jsonb_build_object('ok', true, 'rejected', true);
end $$;
revoke all on function public.place_hh_result(uuid, boolean, text, text) from public, anon;
grant execute on function public.place_hh_result(uuid, boolean, text, text) to authenticated;

-- ---------- 5. запись кассы помнит объект и ожидаемый платёж ----------
alter table public.cash_ledger add column if not exists exp_id uuid;
alter table public.cash_ledger add column if not exists place_id uuid;
create or replace function public._cexpl_link() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.how = 'cash' then
    update public.cash_ledger l set exp_id = new.exp_id, place_id = (select e.place_id from public.cash_expected e where e.id = new.exp_id)
     where l.id = (select c.id from public.cash_ledger c where c.kind = 'topup' and c.amount = new.amount and c.at = now() and c.exp_id is null order by c.id desc limit 1);
  end if;
  return new;
end $$;
drop trigger if exists cexpl_link on public.cash_expected_log;
create trigger cexpl_link after insert on public.cash_expected_log for each row execute function public._cexpl_link();

-- ---------- 4. «Ստացա գումար» ----------
create table if not exists public.place_cash_hand(
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  staff_id uuid references public.staff(id) on delete set null,
  staff_name text,
  amount int not null check (amount > 0),
  how text not null default 'cash' check (how in ('cash','bank')),
  note text,
  at timestamptz not null default now(),
  status text not null default 'held' check (status in ('held','accepted','cancelled')),
  closed_at timestamptz,
  closed_by text,
  exp_id uuid,
  remind_on date
);
create index if not exists place_cash_hand_place on public.place_cash_hand(place_id, at desc);
create index if not exists place_cash_hand_held on public.place_cash_hand(status) where status = 'held';
alter table public.place_cash_hand enable row level security;
do $$ begin
  drop policy if exists pch_read on public.place_cash_hand;
  create policy pch_read on public.place_cash_hand for select to authenticated
    using (public.is_admin() or public._is_cashier() or staff_id = auth.uid() or public._place_member(place_id));
end $$;
grant select on public.place_cash_hand to authenticated;

create or replace function public.cash_hand_add(p_place uuid, p_amount int, p_how text default 'cash', p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.places; e text; r public.place_cash_hand; hw text := case when p_how = 'bank' then 'bank' else 'cash' end;
begin
  s := public._staff();
  e := public._guard(s, p_device, false); if e is not null then return jsonb_build_object('error', e); end if;
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not public._place_member(p_place) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 500000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if exists(select 1 from public.place_cash_hand where place_id = p_place and staff_id = s.id and amount = p_amount and at > now() - interval '2 minutes' and status = 'held')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.place_cash_hand(place_id, staff_id, staff_name, amount, how, note)
  values (p_place, s.id, s.name, p_amount, hw, nullif(left(trim(coalesce(p_note, '')), 300), '')) returning * into r;
  perform public._place_sys(x.id, case when hw = 'cash' then 'Հաճախորդից ստացվել է ' else 'Հաճախորդը փոխանցել է ' end || p_amount || ' ֏ · ' || s.name || coalesce(' · ' || r.note, ''), s.name, x.stage);
  perform public._notify_cashiers_l(case when hw = 'cash' then 'Աշխատակիցը գումար է ստացել՝ ' else 'Հաճախորդը փոխանցել է՝ ' end || p_amount || ' ֏', x.name || ' · ' || s.name, 'place:' || x.id);
  perform public._notify(null, true, case when hw = 'cash' then 'Աշխատակիցը գումար է ստացել՝ ' else 'Հաճախորդը փոխանցել է՝ ' end || p_amount || ' ֏', x.name || ' · ' || s.name, null);
  return to_jsonb(r);
end $$;
revoke all on function public.cash_hand_add(uuid, int, text, text, text) from public, anon;
grant execute on function public.cash_hand_add(uuid, int, text, text, text) to authenticated;

create or replace function public.cash_hand_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.place_cash_hand; who text;
begin
  select * into r from public.place_cash_hand where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not (r.staff_id = auth.uid() or public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.status <> 'held' then return jsonb_build_object('error', 'CLOSED'); end if;
  who := public._actor_name(auth.uid());
  update public.place_cash_hand set status = 'cancelled', closed_at = now(), closed_by = who where id = p_id;
  perform public._place_sys(r.place_id, 'Գումարի նշումը հանված է՝ ' || r.amount || ' ֏ · ' || who, who, null);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.cash_hand_cancel(uuid) from public, anon;
grant execute on function public.cash_hand_cancel(uuid) to authenticated;

-- кассир (или директор) принимает: по ожидаемому платежу объекта (p_exp) или просто приходом в кассу
create or replace function public.cash_hand_accept(p_id uuid, p_exp uuid default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; r public.place_cash_hand; x public.places; res jsonb; ex public.cash_expected;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into r from public.place_cash_hand where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.status <> 'held' then return jsonb_build_object('error', 'CLOSED'); end if;
  select * into x from public.places where id = r.place_id;
  if p_exp is not null then
    select * into ex from public.cash_expected where id = p_exp;
    if ex.id is null or ex.place_id is distinct from r.place_id then return jsonb_build_object('error', 'BAD_EXP'); end if;
    res := public.exp_pay(p_exp, r.amount, r.how, 'բերեց՝ ' || coalesce(r.staff_name, '—'), null, p_device);
    if res ? 'error' then return res; end if;
  elsif r.how = 'cash' then
    res := public.cash_topup(r.amount, left('Օբյեկտ՝ ' || coalesce(x.name, '—') || ' · բերեց՝ ' || coalesce(r.staff_name, '—'), 300), p_device, null, null);
    if res ? 'error' then return res; end if;
    update public.cash_ledger l set place_id = r.place_id
     where l.id = (select c.id from public.cash_ledger c where c.kind = 'topup' and c.amount = r.amount and c.at = now() and c.place_id is null order by c.id desc limit 1);
  else
    return jsonb_build_object('error', 'NEED_EXP');
  end if;
  update public.place_cash_hand set status = 'accepted', closed_at = now(), closed_by = a.who, exp_id = p_exp where id = p_id;
  perform public._place_sys(r.place_id, 'Ընդունված է ' || r.amount || ' ֏ · ' || a.who || ' · բերեց՝ ' || coalesce(r.staff_name, '—'), a.who, null);
  if r.staff_id is not null then perform public._notify_l(r.staff_id, 'Գումարն ընդունված է՝ ' || r.amount || ' ֏', coalesce(x.name, '') || ' · ' || a.who, 'place:' || r.place_id); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.cash_hand_accept(uuid, uuid, text) from public, anon;
grant execute on function public.cash_hand_accept(uuid, uuid, text) to authenticated;

-- деньги на руках дольше двух дней: напоминание работнику и директору, раз в день
create or replace function public.cash_hand_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; td date := (now() at time zone 'Asia/Yerevan')::date; n int := 0;
begin
  for r in select h.*, p.name from public.place_cash_hand h join public.places p on p.id = h.place_id
            where h.status = 'held' and h.how = 'cash' and h.at < now() - interval '2 days' and h.remind_on is distinct from td loop
    if r.staff_id is not null then perform public._notify_l(r.staff_id, 'Գումարը դեռ չի հանձնվել՝ ' || r.amount || ' ֏', r.name || ' · ' || to_char(r.at at time zone 'Asia/Yerevan', 'DD.MM') || '-ից', 'place:' || r.place_id); end if;
    perform public._notify(null, true, 'Գումարը դեռ աշխատակցի մոտ է՝ ' || r.amount || ' ֏', r.name || ' · ' || coalesce(r.staff_name, '—') || ' · ' || to_char(r.at at time zone 'Asia/Yerevan', 'DD.MM') || '-ից', null);
    update public.place_cash_hand set remind_on = td where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.cash_hand_reminders() from public, anon, authenticated;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('place-visit-reminders', 'cash-hand-reminders');
    perform cron.schedule('place-visit-reminders', '0 5,14 * * *', 'select public.place_visit_reminders()');   -- 09:00 и 18:00 по Еревану
    perform cron.schedule('cash-hand-reminders', '20 5 * * *', 'select public.cash_hand_reminders()');        -- 09:20 по Еревану
  end if;
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31d.sql
-- ===================================================================
-- migration_31d: EnergoBuild — новая стадия «Ներկայացնել դիմում տեսչական մարմին» перед «7/9 արձանագրություն».
-- Стадии с 20-й (idx 19) сдвигаются на одну; вместе с ними сдвигается номер стадии у объектов, заявок, ожидаемых платежей и в истории.
-- Дорожка «Հեղինակային հսկողություն» (ключ 'hh', номера 100+) не затрагивается. Выполняется один раз: повторный запуск ничего не меняет.
do $$
declare n_def int; n_pl int; n_ld int; n_ex int; n_log int; n_msg int;
begin
  if exists(select 1 from public.stage_defs where firm = 'eb' and name = 'Ներկայացնել դիմում տեսչական մարմին') then
    raise notice 'already applied'; return;
  end if;
  if not exists(select 1 from public.stage_defs where firm = 'eb' and idx = 19 and name = '7/9 արձանագրություն') then
    raise exception 'UNEXPECTED_STAGES: на 20-м месте EnergoBuild не «7/9 արձանագրություն»';
  end if;
  -- справочник: сначала в сторону, потом на место (первичный ключ firm+idx)
  update public.stage_defs set idx = idx + 1000 where firm = 'eb' and idx between 19 and 99;
  update public.stage_defs set idx = idx - 999 where firm = 'eb' and idx >= 1000;
  get diagnostics n_def = row_count;
  insert into public.stage_defs(firm, idx, name, kind, role, grp, lim_days, per10)
  values ('eb', 19, 'Ներկայացնել դիմում տեսչական մարմին', null, 'office', 'Հանձնում', 0, false);
  -- данные
  update public.place_msgs m set stage = m.stage + 1 from public.places p where p.id = m.place_id and p.firm = 'eb' and m.stage between 19 and 99;
  get diagnostics n_msg = row_count;
  update public.place_stage_log l set from_stage = case when l.from_stage between 19 and 99 then l.from_stage + 1 else l.from_stage end,
                                      to_stage = case when l.to_stage between 19 and 99 then l.to_stage + 1 else l.to_stage end
    from public.places p where p.id = l.place_id and p.firm = 'eb' and (l.from_stage between 19 and 99 or l.to_stage between 19 and 99);
  get diagnostics n_log = row_count;
  update public.places set qc_stage = qc_stage + 1 where firm = 'eb' and qc_stage between 19 and 99;
  update public.places set stage = stage + 1 where firm = 'eb' and stage between 19 and 99;
  get diagnostics n_pl = row_count;
  update public.leads set work_stage = work_stage + 1 where firm = 'eb' and work_stage between 19 and 99;
  get diagnostics n_ld = row_count;
  update public.cash_expected set work_stage = work_stage + 1 where firm = 'eb' and work_stage between 19 and 99;
  get diagnostics n_ex = row_count;
  raise notice 'shifted: defs=% places=% leads=% expected=% stage_log=% msgs=%', n_def, n_pl, n_ld, n_ex, n_log, n_msg;
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31e.sql
-- ===================================================================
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

-- ===================================================================
-- >>> migration_31f.sql
-- ===================================================================
-- migration_31f: клиент, который не становится объектом — «Մերժում» или «Երկարաձգել» (срок и причина).
-- Отказать или отложить может директор, кассир, автор заявки и тот, у кого она сейчас. Только добавления и замена функций.
alter table public.leads add column if not exists hold_until date;
alter table public.leads add column if not exists hold_reason text;
alter table public.leads add column if not exists hold_by text;
alter table public.leads add column if not exists hold_at timestamptz;
alter table public.leads add column if not exists hold_notified date;

create or replace function public._lead_actor(r public.leads, out who text, out role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif auth.uid() in (r.staff_id, r.holder_id, r.found_by) and exists(select 1 from public.staff s where s.id = auth.uid() and s.status = 'approved') then
    who := (select name from public.staff where id = auth.uid()); role := 'worker';
  end if;
end $$;
revoke all on function public._lead_actor(public.leads) from public, anon, authenticated;

-- «Երկարաձգել»: срок и причина обязательны; p_until = null — снять отсрочку
create or replace function public.lead_hold(p_id uuid, p_until date, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; a record; rs text := nullif(left(trim(coalesce(p_reason, '')), 300), ''); td date := (now() at time zone 'Asia/Yerevan')::date;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._lead_actor(r);
  if a.who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if p_until is null then
    if r.hold_until is null then return jsonb_build_object('ok', true, 'same', true); end if;
    update public.leads set hold_until = null, hold_reason = null, hold_by = null, hold_at = null, hold_notified = null, touched_at = now() where id = p_id;
    perform public._lead_log(p_id, a.who, a.role, 'Հետաձգումը հանված է');
    return jsonb_build_object('ok', true);
  end if;
  if p_until <= td or p_until > td + 730 then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if rs is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.leads set hold_until = p_until, hold_reason = rs, hold_by = a.who, hold_at = now(), hold_notified = null, touched_at = now() where id = p_id;
  perform public._lead_log(p_id, a.who, a.role, 'Երկարաձգվել է մինչև ' || to_char(p_until, 'DD.MM.YYYY') || ' · ' || rs);
  if a.role = 'worker' then
    perform public._notify_cashiers('Հայտը երկարաձգվել է', r.client_name || ' · մինչև ' || to_char(p_until, 'DD.MM') || ' · ' || a.who || '՝ ' || rs);
    perform public._notify(null, true, 'Հայտը երկարաձգվել է', r.client_name || ' · մինչև ' || to_char(p_until, 'DD.MM') || ' · ' || a.who || '՝ ' || rs, null);
  elsif coalesce(r.holder_id, r.staff_id) is not null then
    perform public._notify(coalesce(r.holder_id, r.staff_id), false, 'Հայտը երկարաձգվել է', r.client_name || ' · մինչև ' || to_char(p_until, 'DD.MM') || ' · ' || rs, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_hold(uuid, date, text) from public, anon;
grant execute on function public.lead_hold(uuid, date, text) to authenticated;

-- «Մերժում»: клиент не становится объектом, причина обязательна
create or replace function public.lead_reject(p_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; a record; rs text := nullif(left(trim(coalesce(p_reason, '')), 300), '');
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._lead_actor(r);
  if a.who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if rs is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.leads set stage = 'closed', closed_at = now(), closed_by = a.who, closed_reason = rs, hold_until = null, hold_reason = null where id = p_id;
  perform public._lead_log(p_id, a.who, a.role, 'Մերժում · ' || rs);
  if a.role = 'worker' then
    perform public._notify_cashiers('Հայտը մերժվել է', r.client_name || ' · ' || a.who || '՝ ' || rs);
    perform public._notify(null, true, 'Հայտը մերժվել է', r.client_name || ' · ' || a.who || '՝ ' || rs, null);
  elsif r.staff_id is not null then
    perform public._notify(r.staff_id, false, 'Հայտը մերժվել է', r.client_name || ' · ' || rs, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_reject(uuid, text) from public, anon;
grant execute on function public.lead_reject(uuid, text) to authenticated;

-- напоминания: отложенные заявки не тревожим до срока; когда срок наступил — напоминаем один раз
create or replace function public.lead_stale_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; ms jsonb; who uuid;
begin
  for r in select * from public.leads l where l.stage not in ('object','closed') and l.holder_id is not null
            and (l.hold_until is null or l.hold_until < (now() at time zone 'Asia/Yerevan')::date)
            and coalesce(l.touched_at, l.created_at) < now() - interval '3 days' and coalesce(l.stale_at, '-infinity') < now() - interval '20 hours' loop
    perform public._notify(r.holder_id, false, 'Հայտը 3 օր անշարժ է', r.client_name || ' · նշեք չափագրումը կամ փոխանցեք', null);
    update public.leads set stale_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select l.*, p.holder_id place_holder from public.leads l left join public.places p on p.id = l.place_id
            where l.firm = 'ae' and l.stage <> 'closed' and not l.need_meas and l.touched_at is not null and coalesce(l.stale_at, '-infinity') < now() - interval '3 days'
              and coalesce(l.touched_at, l.created_at) < now() - interval '1 day' loop
    ms := public._lead_docs_missing(r.firm, r.docs);
    if jsonb_array_length(ms) = 0 then continue; end if;
    who := coalesce(r.place_holder, r.staff_id);
    perform public._notify(who, false, 'Պակասում է փաստաթուղթ՝ ' || jsonb_array_length(ms), r.client_name || ' · ' || (select string_agg(x ->> 'label', ', ') from jsonb_array_elements(ms) x), null);
    update public.leads set stale_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select * from public.leads l where l.stage not in ('object','closed') and l.hold_until is not null
            and l.hold_until <= (now() at time zone 'Asia/Yerevan')::date and l.hold_notified is distinct from l.hold_until loop
    who := coalesce(r.holder_id, r.staff_id);
    if who is not null then perform public._notify(who, false, 'Հետաձգման ժամկետը լրացել է', r.client_name || coalesce(' · ' || r.hold_reason, ''), null); end if;
    perform public._notify_cashiers('Հետաձգման ժամկետը լրացել է', r.client_name || coalesce(' · ' || r.hold_reason, ''));
    update public.leads set hold_notified = r.hold_until where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31g.sql
-- ===================================================================
-- migration_31g: чат заявки как в объекте — сообщение хранит свой текст и файлы вместе; пишут директор, кассир, автор, держатель; получатели видят уведомление.
create or replace function public.lead_note(p_id uuid, p_text text, p_photos jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; fl jsonb; t text;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  elsif r.found_by = auth.uid() then who := coalesce(r.found_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  elsif r.holder_id = auth.uid() then who := coalesce(r.holder_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  t := nullif(left(trim(coalesce(p_text, '')), 1000), '');
  fl := public._lead_files(p_photos, who);
  if t is null and jsonb_array_length(fl) = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  update public.leads set photos = photos || fl where id = p_id;
  -- сообщение чата заявки: текст и его файлы лежат вместе, чтобы лента показывала их как в объекте
  update public.leads set log = log || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', who, 'role', role, 'uid', auth.uid(), 'msg', true,
         'text', coalesce(t, '') || case when jsonb_array_length(fl) > 0 then case when t is null then '' else ' · ' end || '📎 ×' || jsonb_array_length(fl) else '' end,
         'body', t, 'files', case when jsonb_array_length(fl) > 0 then fl end))) where id = p_id;
  if role = 'worker' then
    perform public._notify_cashiers('Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''));
    perform public._notify(null, true, 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), null);
  else
    if coalesce(r.holder_id, r.staff_id) is not null and coalesce(r.holder_id, r.staff_id) is distinct from auth.uid() then
      perform public._notify_l(coalesce(r.holder_id, r.staff_id), 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), 'lead:' || r.id);
    end if;
    if role = 'admin' then perform public._notify_cashiers('Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), '')); end if;
    if role = 'cashier' then perform public._notify(null, true, 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), null); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31h.sql
-- ===================================================================
-- migration_31h: место объекта может указать и работник, который с ним работает (пока место не задано; менять уже заданное — офис).
create or replace function public.place_set_location_w(p_id uuid, p_lat double precision, p_lng double precision, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; pl public.places; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, false); if e is not null then return jsonb_build_object('error', e); end if;
  if not public._place_member(p_id) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.places set lat = p_lat, lng = p_lng, active = true where id = p_id and lat is null returning * into pl;
  if pl.id is null then return jsonb_build_object('error', 'HAS_LOCATION'); end if;
  update public.cash_expected set lat = p_lat, lng = p_lng where place_id = p_id and lat is null;
  perform public._place_sys(p_id, 'Տեղը նշված է քարտեզի վրա · ' || s.name, s.name, pl.stage);
  perform public._notify_cashiers_l('Օբյեկտի տեղը նշված է', pl.name || ' · ' || s.name, 'place:' || p_id);
  return jsonb_build_object('ok', true, 'name', pl.name);
end $$;
revoke all on function public.place_set_location_w(uuid, double precision, double precision, text) from public, anon;
grant execute on function public.place_set_location_w(uuid, double precision, double precision, text) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31i.sql
-- ===================================================================
-- migration_31i: место у заявки (клиента) можно исправить. Директор и кассир — всегда, пока заявка не закрыта;
-- автор или держатель заявки — только если места ещё нет.
create or replace function public.lead_set_location(p_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; a record; had boolean;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._lead_actor(r);
  if a.who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  had := r.lat is not null;
  if a.role = 'worker' and had then return jsonb_build_object('error', 'HAS_LOCATION'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.leads set lat = p_lat, lng = p_lng where id = p_id;
  perform public._lead_log(p_id, a.who, a.role, case when had then 'Տեղը քարտեզում փոխված է' else 'Տեղը նշված է քարտեզում' end);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_set_location(uuid, double precision, double precision) from public, anon;
grant execute on function public.lead_set_location(uuid, double precision, double precision) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31j.sql
-- ===================================================================
-- migration_31j: новый клиент в кассе — цена не обязательна на этом шаге.
create or replace function public.lead_add_cashier(p_client text, p_phone text, p_address text, p_equipment text, p_price int, p_note text,
  p_staff uuid, p_need_meas boolean default false, p_firm text default null,
  p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; role text; st public.staff; r public.leads; cl text; eq text; nm boolean := coalesce(p_need_meas, false);
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  -- цена при создании клиента не обязательна: её впишут позже (без цены заявку нельзя отправить на подтверждение и сделать объектом)
  if p_firm is not null and p_firm not in ('ae','eb') then p_firm := null; end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  insert into public.leads(staff_id, staff_name, client_name, phone, address, note, equipment, equipment0, price, price0,
                           need_meas, holder_id, holder_name, added_by, firm, lat, lng)
  values (st.id, st.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price,
          nm, case when nm then st.id end, case when nm then st.name end, who, p_firm, p_lat, p_lng)
  returning * into r;
  perform public._lead_log(r.id, who, role, case when nm then 'Հաճախորդն ավելացվել է · չափագրման հայտը փոխանցվել է՝ ' || st.name
                                                 else 'Հաճախորդն ավելացվել է · չափագրել է՝ ' || st.name end);
  if nm then
    perform public._notify(st.id, false, 'Նոր չափագրման հայտ',
      cl || coalesce(' · ' || nullif(trim(coalesce(p_address, '')), ''), '') || coalesce(' · ' || nullif(trim(coalesce(p_phone, '')), ''), ''), null);
  end if;
  return jsonb_build_object('id', r.id);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31k.sql
-- ===================================================================
-- migration_31k: файлы заявки открываются у всех, кто с ней связан: автор, держатель, тот, кто нашёл клиента, кассир, директор.
create or replace function public._lead_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.leads l, jsonb_array_elements(l.photos) p
                 where p->>'path' = p_name and (l.staff_id = auth.uid() or l.holder_id = auth.uid() or l.found_by = auth.uid() or public._is_cashier() or public.is_admin())) $$;
revoke all on function public._lead_photo_ok(text) from public, anon;
grant execute on function public._lead_photo_ok(text) to authenticated;

-- ===================================================================
-- >>> migration_31l.sql
-- ===================================================================
-- migration_31l: у каждого файла в ленте объекта записано, откуда он загружен:
--   camera — снят камерой приложения на месте (есть время съёмки и точка);
--   phone  — выбран из файлов / галереи телефона (точка — где был телефон в момент загрузки, если известна);
--   web    — загружен с компьютера (касса, админка).
-- Только добавления: колонка, триггер, одна новая функция.
alter table public.place_msgs add column if not exists src text;
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'place_msgs_src_chk') then
    alter table public.place_msgs add constraint place_msgs_src_chk check (src is null or src in ('camera','phone','web'));
  end if;
end $$;
create or replace function public._place_msg_src() returns trigger language plpgsql as $$
begin
  if new.src is null and new.path is not null then
    new.src := case when new.role in ('cashier','admin') then 'web' when new.kind = 'photo' then 'camera' else 'phone' end;
  end if;
  return new;
end $$;
drop trigger if exists place_msg_src on public.place_msgs;
create trigger place_msg_src before insert on public.place_msgs for each row execute function public._place_msg_src();
update public.place_msgs set src = case when role in ('cashier','admin') then 'web' when kind = 'photo' then 'camera' else 'phone' end
 where src is null and path is not null;

-- телефон сообщает, где он был, когда загружал файл из галереи (только своё сообщение, только если точки ещё нет)
create or replace function public.place_msg_loc(p_place uuid, p_client uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.place_msgs set lat = p_lat, lng = p_lng
   where place_id = p_place and client_id = p_client and staff_id = auth.uid() and lat is null and at > now() - interval '2 hours';
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.place_msg_loc(uuid, uuid, double precision, double precision) from public, anon;
grant execute on function public.place_msg_loc(uuid, uuid, double precision, double precision) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31m.sql
-- ===================================================================
-- migration_31m: «удалить у всех» — автор удаляет своё фото / файл / голосовое / текст из ленты объекта, пока стадия не закрыта.
-- Строка удаляется совсем (директор её не видит), в ленте остаётся служебная строка «… ջնջեց …».
-- Файл в хранилище перестаёт быть доступен кому-либо (доступ даётся только по строке ленты).
create or replace function public.place_msg_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.place_msgs; x public.places; what text;
begin
  select * into m from public.place_msgs where id = p_id for update;
  if m.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if m.staff_id is distinct from auth.uid() or m.role = 'system' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into x from public.places where id = m.place_id;
  -- стадия сообщения уже пройдена или закрыта — удалять нельзя
  if m.stage is distinct from x.stage or coalesce(x.stage_done, false) then return jsonb_build_object('error', 'STAGE_CLOSED'); end if;
  what := case m.kind when 'photo' then 'լուսանկարը' when 'file' then 'ֆայլը' when 'voice' then 'ձայնային հաղորդագրությունը' else 'հաղորդագրությունը' end;
  if m.path is not null then delete from public.work_photos where path = m.path and staff_id = m.staff_id; end if;
  delete from public.place_msgs where id = m.id;
  perform public._place_sys(m.place_id, m.by_name || '-ը ջնջեց ' || what, m.by_name, m.stage);
  return jsonb_build_object('ok', true, 'path', m.path);
end $$;
revoke all on function public.place_msg_delete(uuid) from public, anon;
grant execute on function public.place_msg_delete(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31n.sql
-- ===================================================================
-- migration_31n: на офисных стадиях (Պայմանագիր, ՀԷՑ, Տեխ. պայման и т.п.) подтверждением стадии может быть загруженный файл или фото из телефона,
-- а не только снимок камерой приложения — как уже было на проектных стадиях. Остальное в функции без изменений.
create or replace function public.place_pass(p_place uuid, p_to uuid, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; tn public.staff; nxt int; last boolean; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if a.role <> 'worker' then return jsonb_build_object('error', 'NOT_HOLDER'); end if;
  if x.stage is null or x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  if x.stage = 103 then return jsonb_build_object('error', 'NEED_VISITS'); end if;
  if not exists(select 1 from public.place_msgs m where m.place_id = x.id and m.tag = 'stage' and m.stage = x.stage
       and (m.kind = 'photo' or (m.kind = 'file' and exists(select 1 from public.stage_defs d where d.firm = x.firm and d.idx = x.stage and d.role in ('design','office'))))) then
    return jsonb_build_object('error', 'NEED_PHOTO');
  end if;
  select min(idx) into nxt from public.stage_defs where firm = case when x.stage >= 100 then 'hh' else x.firm end and idx > x.stage;
  last := nxt is null;
  if last then
    update public.places set stage_done = true where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, x.stage, true, a.who, nt);
    perform public._place_sys(x.id, 'Աշխատանքն ավարտված է · ' || a.who, a.who, x.stage);
    perform public._notify_cashiers_l('Օբյեկտի աշխատանքն ավարտված է', x.name || ' · ' || a.who, 'place:' || x.id);
    return jsonb_build_object('ok', true, 'done', true);
  end if;
  select * into tn from public.staff where id = p_to and status = 'approved';
  if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  update public.places set stage = nxt, stage_done = false, stage_at = now(), holder_id = tn.id, holder_name = tn.name, holder_at = now() where id = x.id;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, nxt, false, a.who, nt);
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (x.id, x.holder_name, tn.id, tn.name, a.who, 'worker', nt);
  perform public._place_sys(x.id, 'Փուլն ավարտված է · փոխանցվել է՝ ' || tn.name || ' · ' || a.who || coalesce(' · ' || nt, ''), a.who, nxt);
  if tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  perform public._notify_cashiers_l('Փուլն ավարտված է', x.name || ' · ' || a.who || ' → ' || tn.name, 'place:' || x.id);
  return jsonb_build_object('ok', true, 'stage', nxt);
end $$;
notify pgrst, 'reload schema';

-- ===================================================================
-- >>> migration_31o.sql
-- ===================================================================
-- migration_31o: экран «Տվյալներ» в приложении.
-- 1) участников объекта видят и сами участники (раньше — только директор и касса);
-- 2) деньги по объекту (цена, получено, осталось) — только директору, кассе и офисным сотрудникам.
create or replace function public.place_members(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'holder', s.id = (select holder_id from public.places where id = p_place)) order by s.name)
      from public.staff s
     where s.id in (select holder_id from public.places where id = p_place union select created_by from public.places where id = p_place
                    union select to_id from public.place_holder_log where place_id = p_place
                    union select staff_id from public.place_msgs where place_id = p_place
                    union select staff_id from public.leads where place_id = p_place union select holder_id from public.leads where place_id = p_place
                    union select requester_id from public.cash_requests where place_id = p_place
                    union select staff_id from public.cash_expected where place_id = p_place
                    union select staff_id from public.work_photos where place_id = p_place)), '[]'::jsonb)
    else '[]'::jsonb end $$;
create or replace function public.place_money(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier()
              or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved' and z.kind = 'office') then (
    select jsonb_build_object('total', coalesce(sum(coalesce(e.amount_total, e.amount)), 0),
                              'left', coalesce(sum(e.amount) filter (where e.status = 'open'), 0),
                              'n', count(*))
      from public.cash_expected e where e.place_id = p_place and e.status <> 'cancelled')
    else null end $$;
revoke all on function public.place_money(uuid) from public, anon;
grant execute on function public.place_money(uuid) to authenticated;
notify pgrst, 'reload schema';
