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
