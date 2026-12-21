-- 31s: стикеры в ленте объекта (запрос денег, доп. работа), состояние и факт доп. работы, «Купил сам» с объектом.
-- В ленте стикер — крупная карточка без сумм; суммы отдаёт только sticker_detail тем, кто вправе их видеть
-- (директор, кассир, ответственный за объект, автор записи).

-- 1. стикер — новый вид сообщения ленты со ссылкой на запись
alter table public.place_msgs add column if not exists ref_kind text;
alter table public.place_msgs add column if not exists ref_id uuid;
alter table public.place_msgs drop constraint if exists place_msgs_kind_check;
alter table public.place_msgs add constraint place_msgs_kind_check check (kind in ('text','photo','file','voice','sys','sticker'));
alter table public.place_msgs drop constraint if exists place_msgs_ref_chk;
alter table public.place_msgs add constraint place_msgs_ref_chk check (ref_kind is null or ref_kind in ('req','extra','hand'));
create index if not exists place_msgs_ref on public.place_msgs(ref_kind, ref_id) where ref_id is not null;

-- 2. доп. работа: состояние (заявка → выполняется → сдано) и фактические затраты
alter table public.cash_expected add column if not exists work_state text;
alter table public.cash_expected drop constraint if exists cash_expected_work_state_chk;
alter table public.cash_expected add constraint cash_expected_work_state_chk check (work_state is null or work_state in ('request','doing','done'));
alter table public.cash_expected add column if not exists extra_fact int;
-- запрос, записанный в план (оплата переводом): фактически потрачено вносит ответственный сам
alter table public.cash_requests add column if not exists fact_amount int;

create or replace function public._place_sticker(p_place uuid, p_staff uuid, p_by text, p_ref_kind text, p_ref uuid, p_body text, p_stage int) returns void
language sql security definer set search_path = public as $$
  insert into public.place_msgs(place_id, staff_id, by_name, role, kind, body, stage, ref_kind, ref_id)
  values (p_place, p_staff, coalesce(p_by, 'Համակարգ'), 'worker', 'sticker', p_body, p_stage, p_ref_kind, p_ref) $$;
revoke all on function public._place_sticker(uuid, uuid, text, text, uuid, text, int) from public, anon, authenticated;

-- 3. запрос денег по объекту: после создания в ленте появляется стикер (текст стикера — вид расхода, без суммы)
drop function if exists public.req_create_obj(uuid, text, int, text, text, text, text);
create or replace function public.req_create_obj(p_place uuid, p_cat text, p_amount int, p_how text default 'cash', p_note text default null,
  p_device text default null, p_voice text default null, p_title text default null)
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
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose, place_id, firm, cat, pay_how, status)
  values (s.id, s.name, 'worker', p_amount, left(lbl || ' · ' || x.name, 200), x.id, x.firm, p_cat, how, case when how = 'transfer' then 'noted' else 'new' end) returning * into r;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'created', p_amount::text, null);
  if coalesce(trim(p_note), '') <> '' then perform public._req_log(r.id, s.id, 'worker', 'text', null, left(trim(p_note), 500), null); end if;
  if p_voice is not null then perform public._req_log(r.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  perform public._place_sticker(x.id, s.id, s.name, 'req', r.id, coalesce(nullif(left(trim(coalesce(p_title, '')), 80), ''), lbl), x.stage);
  if how <> 'transfer' then
    perform public._notify_cashiers_l('Запрос денег: ' || s.name || ', ' || p_amount || ' ֏', lbl || ' · ' || x.name, 'req:' || r.id);
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.req_create_obj(uuid, text, int, text, text, text, text, text) from public, anon;
grant execute on function public.req_create_obj(uuid, text, int, text, text, text, text, text) to authenticated;

-- 4. доп. работа: стикер + начальное состояние «заявка»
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
  insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin, firm, extra_cost, work_state)
    values (p_kind, amt, amt, src, s.name, s.id, pl.lat, pl.lng, pl.id, 'worker', pl.firm, cst, 'request') returning * into x;
  if cst is not null and pl.forecast is not null then update public.places set forecast = forecast + cst where id = pl.id; end if;
  perform public._place_sticker(pl.id, s.id, s.name, 'extra', x.id, w, pl.stage);
  tail := s.name || ' · ' || pl.name || ' · ' || w || coalesce(' · ծախս՝ ' || cst || ' ֏', '');
  perform public._notify(null, true, 'Լրացուցիչ աշխատանք՝ +' || amt || ' ֏', tail, null);
  perform public._req_notify_cashiers('Լրացուցիչ աշխատանք՝ +' || amt || ' ֏', tail);
  return jsonb_build_object('id', x.id, 'amount', x.amount, 'cost', cst);
end $$;
revoke all on function public.exp_worker_add_obj(uuid, numeric, text, text, numeric) from public, anon;
grant execute on function public.exp_worker_add_obj(uuid, numeric, text, text, numeric) to authenticated;

-- 5. изменить доп. работу: состояние, ожидаемые и фактические затраты. Ожидаемые затраты сразу меняют «Планируем потратить» объекта.
create or replace function public.extra_update(p_id uuid, p_state text default null, p_cost numeric default null, p_fact numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e public.cash_expected; pl public.places; who text; st text; w text; newc int;
begin
  if not public._can_see_places() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into e from public.cash_expected where id = p_id and origin = 'worker' and source like '% · Լրացուցիչ աշխատանք՝ %';
  if e.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into pl from public.places where id = e.place_id;
  if not (public.is_admin() or public._is_cashier() or pl.holder_id = auth.uid() or e.staff_id = auth.uid()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_state is not null and p_state not in ('request','doing','done') then return jsonb_build_object('error', 'BAD_STATE'); end if;
  if p_cost is not null and (p_cost < 0 or p_cost > 100000000) then return jsonb_build_object('error', 'BAD_COST'); end if;
  if p_fact is not null and (p_fact < 0 or p_fact > 100000000) then return jsonb_build_object('error', 'BAD_COST'); end if;
  who := coalesce((select name from public.staff where id = auth.uid()), public._actor_name(auth.uid()));
  w := split_part(e.source, ' · Լրացուցիչ աշխատանք՝ ', 2);
  if p_state is not null and p_state is distinct from coalesce(e.work_state, 'request') then
    update public.cash_expected set work_state = p_state where id = e.id;
    st := case p_state when 'request' then 'հայտ' when 'doing' then 'կատարվում է' else 'հանձնված է' end;
    perform public._place_sys(pl.id, 'Լրացուցիչ աշխատանք՝ ' || w || ' · ' || st, who, pl.stage);
  end if;
  if p_cost is not null then
    newc := nullif(round(p_cost), 0);
    if pl.forecast is not null then update public.places set forecast = greatest(0, forecast + coalesce(newc, 0) - coalesce(e.extra_cost, 0)) where id = pl.id; end if;
    update public.cash_expected set extra_cost = newc where id = e.id;
  end if;
  if p_fact is not null then update public.cash_expected set extra_fact = nullif(round(p_fact), 0) where id = e.id; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.extra_update(uuid, text, numeric, numeric) from public, anon;
grant execute on function public.extra_update(uuid, text, numeric, numeric) to authenticated;

-- 6. состояние стикеров объекта (без сумм) — ленту видят все участники
create or replace function public.place_stickers(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('msg', m.id, 'ref_kind', m.ref_kind, 'ref_id', m.ref_id,
             'cat', case m.ref_kind when 'req' then (select r.cat from public.cash_requests r where r.id = m.ref_id) end,
             'st', case m.ref_kind when 'req' then (select r.status from public.cash_requests r where r.id = m.ref_id)
                                   when 'extra' then (select coalesce(e.work_state, 'request') from public.cash_expected e where e.id = m.ref_id)
                                   when 'hand' then (select h.status from public.place_cash_hand h where h.id = m.ref_id) end))
      from public.place_msgs m where m.place_id = p_place and m.kind = 'sticker'), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.place_stickers(uuid) from public, anon;
grant execute on function public.place_stickers(uuid) to authenticated;

-- 7. окно стикера: суммы только директору, кассиру, ответственному за объект и автору записи
create or replace function public.sticker_detail(p_msg uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m public.place_msgs; pl public.places; r public.cash_requests; e public.cash_expected; h public.place_cash_hand; money boolean; o jsonb;
begin
  select * into m from public.place_msgs where id = p_msg and kind = 'sticker';
  if m.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not public._place_member(m.place_id) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into pl from public.places where id = m.place_id;
  if m.ref_kind = 'req' then
    select * into r from public.cash_requests where id = m.ref_id;
    if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    money := public.is_admin() or public._is_cashier() or pl.holder_id = auth.uid() or r.requester_id = auth.uid();
    o := jsonb_build_object('kind', 'req', 'title', m.body, 'st', r.status, 'by', r.requester_name, 'at', r.created_at, 'cat', r.cat, 'how', r.pay_how, 'can_money', money,
                            'can_edit', money and r.status = 'noted');
    if money then o := o || jsonb_build_object('asked', r.amount_asked, 'approved', r.amount_approved,
                            'fact', coalesce(r.fact_amount, case when r.status = 'paid' then coalesce(r.amount_approved, r.amount_asked) end)); end if;
  elsif m.ref_kind = 'extra' then
    select * into e from public.cash_expected where id = m.ref_id;
    if e.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    money := public.is_admin() or public._is_cashier() or pl.holder_id = auth.uid() or e.staff_id = auth.uid();
    o := jsonb_build_object('kind', 'extra', 'title', m.body, 'st', coalesce(e.work_state, 'request'), 'by', e.by_name, 'at', e.created_at, 'can_money', money, 'can_edit', money);
    if money then o := o || jsonb_build_object('price', coalesce(e.amount_total, e.amount), 'cost', e.extra_cost, 'fact', e.extra_fact); end if;
  elsif m.ref_kind = 'hand' then
    select * into h from public.place_cash_hand where id = m.ref_id;
    if h.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    money := public.is_admin() or public._is_cashier() or pl.holder_id = auth.uid() or h.staff_id = auth.uid();
    o := jsonb_build_object('kind', 'hand', 'title', m.body, 'st', h.status, 'by', h.staff_name, 'at', h.at, 'how', h.how, 'can_money', money, 'can_edit', false);
    if money then o := o || jsonb_build_object('amount', h.amount, 'note', h.note); end if;
  else
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  return o;
end $$;
revoke all on function public.sticker_detail(uuid) from public, anon;
grant execute on function public.sticker_detail(uuid) to authenticated;

-- 7a. запрос, записанный в план (оплата переводом): ответственный меняет планируемую и фактическую сумму
create or replace function public.req_note_update(p_id uuid, p_plan int default null, p_fact int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.cash_requests; pl public.places;
begin
  if not public._can_see_places() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into r from public.cash_requests where id = p_id and place_id is not null;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.status <> 'noted' then return jsonb_build_object('error', 'NOT_EDITABLE'); end if;
  select * into pl from public.places where id = r.place_id;
  if not (public.is_admin() or public._is_cashier() or pl.holder_id = auth.uid() or r.requester_id = auth.uid()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_plan is not null and (p_plan <= 0 or p_plan > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_fact is not null and (p_fact < 0 or p_fact > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_plan is not null then update public.cash_requests set amount_asked = p_plan where id = r.id; end if;
  if p_fact is not null then update public.cash_requests set fact_amount = nullif(p_fact, 0) where id = r.id; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.req_note_update(uuid, int, int) from public, anon;
grant execute on function public.req_note_update(uuid, int, int) to authenticated;

-- 7b. «Получил деньги»: тоже стикер в ленте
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
  perform public._place_sticker(x.id, s.id, s.name, 'hand', r.id, case when hw = 'cash' then 'Հաճախորդից ստացվել է' else 'Հաճախորդը փոխանցել է' end, x.stage);
  perform public._notify_cashiers_l(case when hw = 'cash' then 'Աշխատակիցը գումար է ստացել՝ ' else 'Հաճախորդը փոխանցել է՝ ' end || p_amount || ' ֏', x.name || ' · ' || s.name, 'place:' || x.id);
  perform public._notify(null, true, case when hw = 'cash' then 'Աշխատակիցը գումար է ստացել՝ ' else 'Հաճախորդը փոխանցել է՝ ' end || p_amount || ' ֏', x.name || ' · ' || s.name, null);
  return to_jsonb(r);
end $$;
revoke all on function public.cash_hand_add(uuid, int, text, text, text) from public, anon;
grant execute on function public.cash_hand_add(uuid, int, text, text, text) to authenticated;

-- 7c. суммы в списках «Деньги по объекту» видят только директор, кассир, ответственный и автор записи
create or replace function public.place_reqs(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (select (public.is_admin() or public._is_cashier() or exists(select 1 from public.places z where z.id = p_place and z.holder_id = auth.uid())) as ok)
  select case when public._can_see_places() then coalesce((select jsonb_agg(jsonb_build_object('id', r.id,
           'amount_asked', case when (select ok from g) or r.requester_id = auth.uid() then r.amount_asked end,
           'amount_approved', case when (select ok from g) or r.requester_id = auth.uid() then r.amount_approved end,
           'cat', r.cat, 'pay_how', r.pay_how, 'status', case when r.status = 'noted' then 'Записано в план объекта' else r.status end, 'by', r.requester_name, 'mine', r.requester_id = auth.uid(), 'at', r.created_at,
           'purpose', case when (select ok from g) or r.requester_id = auth.uid() then r.purpose end) order by r.created_at desc)
      from (select * from public.cash_requests where place_id = p_place order by created_at desc limit 50) r), '[]'::jsonb) else '[]'::jsonb end $$;

create or replace function public.place_extras(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (select (public.is_admin() or public._is_cashier() or exists(select 1 from public.places z where z.id = p_place and z.holder_id = auth.uid())) as ok)
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'at', e.created_at,
                     'total', case when (select ok from g) or e.staff_id = auth.uid() then coalesce(e.amount_total, e.amount) end,
                     'left', case when (select ok from g) or e.staff_id = auth.uid() then e.amount end, 'what', e.source,
                     'kind', e.kind, 'status', e.status, 'by_name', e.by_name,
                     'cost', case when (select ok from g) or e.staff_id = auth.uid() then e.extra_cost end) order by e.created_at desc)
      from public.cash_expected e
     where e.place_id = p_place and e.origin = 'worker' and e.status <> 'cancelled' and e.source like '% · Լրացուցիչ աշխատանք՝ %'), '[]'::jsonb)
    else '[]'::jsonb end $$;

-- 8. «Купил сам»: возврат привязывается к объекту (старые версии приложения шлют без объекта — это допустимо)
drop function if exists public.req_reimb(int, text, text, text, double precision, double precision, real, boolean, text, text);
create or replace function public.req_reimb(p_amount int, p_what text, p_supplier text, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_device text, p_voice text default null, p_place uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; r public.cash_requests; pid uuid; sh uuid; pl public.places;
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
  if p_place is not null then
    select * into pl from public.places where id = p_place and active;
    if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  select id into sh from public.shifts where staff_id = s.id and end_at is null;
  insert into public.purchases(staff_id, supplier, lines, amount, photo, lat, lng, acc, device, shift_id, dest, source, status, accepted_at, accept_note)
  values (s.id, coalesce(nullif(trim(p_supplier), ''), 'Куплено за свои'), jsonb_build_array(jsonb_build_object('name', left(trim(p_what), 200), 'qty', 1, 'unit', 'шт')),
          p_amount, p_photo, p_lat, p_lng, p_acc, p_device, sh, 'warehouse', 'shop', 'accepted', now(), 'Куплено за свои, возврат через кассу')
  returning id into pid;
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose, kind, purchase_id, photo, place_id, firm)
  values (s.id, s.name, 'worker', p_amount, left('Возврат за покупку: ' || trim(p_what) || case when pl.id is not null then ' · ' || pl.name else '' end, 200), 'reimb', pid, p_photo, pl.id, pl.firm) returning * into r;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'created', p_amount::text, null);
  perform public._req_log(r.id, s.id, 'worker', 'photo', null, nullif(trim(coalesce(p_supplier, '')), ''), p_photo);
  if p_voice is not null then perform public._req_log(r.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  perform public._req_notify_cashiers('Купил за свои: ' || s.name || ', ' || p_amount || ' ֏', left(trim(p_what), 200) || case when pl.id is not null then ' · ' || pl.name else '' end);
  return to_jsonb(r);
end $$;
revoke all on function public.req_reimb(int, text, text, text, double precision, double precision, real, boolean, text, text, uuid) from public, anon;
grant execute on function public.req_reimb(int, text, text, text, double precision, double precision, real, boolean, text, text, uuid) to authenticated;

notify pgrst, 'reload schema';
