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
