-- migration_32q: «Նոր հայտ» стикером внутри объекта (запись 805).
-- У клиента новая работа (тот же дом или соседний): работник из ленты его объекта создаёт обычную заявку,
-- данные клиента подставляет приложение, работник может их исправить. Дальше заявка идёт обычным путём:
-- замер → касса → подтверждение → новый объект. В ленте исходного объекта стикер показывает, на каком она шаге.
-- Суммы стикер не отдаёт никому. Можно запускать повторно.

alter table public.leads add column if not exists from_place uuid references public.places(id) on delete set null;
create index if not exists leads_from_place on public.leads(from_place) where from_place is not null;

alter table public.place_msgs drop constraint if exists place_msgs_ref_chk;
alter table public.place_msgs add constraint place_msgs_ref_chk check (ref_kind is null or ref_kind in ('req','extra','hand','lead'));

-- шаг заявки одним словом, без сумм
create or replace function public._lead_st(l public.leads) returns text language sql stable set search_path = public as $$
  select case when l.stage in ('object','closed') then l.stage
              when l.hold_until is not null then 'hold'
              when l.stage = 'new' and l.need_meas then 'meas'
              when l.stage = 'new' then 'sent'
              else l.stage end $$;
revoke all on function public._lead_st(public.leads) from public, anon, authenticated;

create or replace function public.lead_from_place(p_place uuid, p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_firm text, p_kind text default null, p_need text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.places; r jsonb; lid uuid; w text;
begin
  s := public._staff();
  if not public._can_see_places() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(x.dir_own, false) then return jsonb_build_object('error', 'OWN_PLACE'); end if;
  w := nullif(trim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), '');
  if w is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  r := public.lead_new_worker(p_client, p_phone, p_address, p_lat, p_lng, p_note, p_firm, p_kind, p_need);
  if r ? 'error' then return r; end if;
  lid := (r->>'id')::uuid;
  update public.leads set from_place = x.id where id = lid;
  perform public._lead_log(lid, s.name, 'worker', 'Հայտը բացվել է օբյեկտից՝ ' || coalesce(nullif(x.client_name, ''), x.name));
  -- «Նոր հայտ · …» целиком: касса и старая админка показывают стикер строкой текста
  perform public._place_sticker(x.id, s.id, s.name, 'lead', lid, 'Նոր հայտ · ' || left(w, 120), x.stage);
  return jsonb_build_object('id', lid);
end $$;
revoke all on function public.lead_from_place(uuid, text, text, text, double precision, double precision, text, text, text, text) from public, anon;
grant execute on function public.lead_from_place(uuid, text, text, text, double precision, double precision, text, text, text, text) to authenticated;

-- что можно перенести в новую заявку: документы и файлы прежних заявок этого объекта.
-- Права в объекте у всех работников равные (запись 808): список одинаков, кто бы клиента ни вёл. Цен и журнала здесь нет.
create or replace function public.place_carry(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('docs', coalesce(l.docs, '{}'::jsonb), 'photos', coalesce(l.photos, '[]'::jsonb)) order by l.created_at desc)
      from (select * from public.leads where place_id = p_place order by created_at desc limit 5) l), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.place_carry(uuid) from public, anon;
grant execute on function public.place_carry(uuid) to authenticated;

-- состояние стикеров: добавлена заявка
create or replace function public.place_stickers(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('msg', m.id, 'ref_kind', m.ref_kind, 'ref_id', m.ref_id,
             'cat', case m.ref_kind when 'req' then (select r.cat from public.cash_requests r where r.id = m.ref_id) end,
             'st', case m.ref_kind when 'req' then (select r.status from public.cash_requests r where r.id = m.ref_id)
                                   when 'extra' then (select coalesce(e.work_state, 'request') from public.cash_expected e where e.id = m.ref_id)
                                   when 'hand' then (select h.status from public.place_cash_hand h where h.id = m.ref_id)
                                   when 'lead' then (select public._lead_st(l) from public.leads l where l.id = m.ref_id) end))
      from public.place_msgs m where m.place_id = p_place and m.kind = 'sticker'), '[]'::jsonb)
    else '[]'::jsonb end $$;

-- окно стикера: добавлена заявка
create or replace function public.sticker_detail(p_msg uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m public.place_msgs; pl public.places; r public.cash_requests; e public.cash_expected; h public.place_cash_hand; l public.leads; money boolean; o jsonb;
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
  elsif m.ref_kind = 'lead' then
    select * into l from public.leads where id = m.ref_id;
    if l.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    o := jsonb_build_object('kind', 'lead', 'title', m.body, 'st', public._lead_st(l), 'by', m.by_name, 'at', m.at, 'can_money', false, 'can_edit', false,
                            'lead_id', l.id, 'place_id', l.place_id, 'client_name', l.client_name, 'phone', l.phone, 'address', l.address, 'need', l.need,
                            'firm', l.firm, 'holder_name', l.holder_name);
  else
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;
  return o;
end $$;

-- карточка клиента: из какого объекта пришла заявка
create or replace function public.lead_view(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.leads;
begin
  if not (public.is_admin() or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')) then
    return jsonb_build_object('error', 'FORBIDDEN');
  end if;
  select * into r from public.leads where id = p_id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('id', r.id, 'client_name', r.client_name, 'phone', r.phone, 'address', r.address, 'lat', r.lat, 'lng', r.lng,
    'firm', r.firm, 'stage', r.stage, 'need_meas', r.need_meas, 'need', r.need, 'holder_id', r.holder_id, 'holder_name', r.holder_name,
    'staff_id', r.staff_id, 'staff_name', r.staff_name, 'found_by', r.found_by, 'found_name', r.found_name,
    'created_at', r.created_at, 'touched_at', r.touched_at, 'hold_until', r.hold_until, 'place_id', r.place_id,
    'from_place', r.from_place, 'from_name', (select coalesce(nullif(p.client_name, ''), p.name) from public.places p where p.id = r.from_place),
    'photos', coalesce(r.photos, '[]'::jsonb), 'docs', coalesce(r.docs, '{}'::jsonb),   -- документы видят все работники (запись 812)
    'log', coalesce((select jsonb_agg(e order by (e->>'at')) from jsonb_array_elements(coalesce(r.log, '[]'::jsonb)) e where (e->>'msg') = 'true'), '[]'::jsonb),
    'guest', true);
end $$;

-- недостающие документы клиента добавляет любой подтверждённый работник, а не только тот, кто его ведёт (запись 812)
create or replace function public.lead_doc_set(p_id uuid, p_key text, p_value text default null, p_path text default null, p_no text default null, p_na boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; one jsonb; d record;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')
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

-- объект из заявки: название с адресом, если такой клиент уже есть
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
  -- заявка из другого объекта того же клиента: чтобы не было двух объектов с одним названием, добавляем адрес
  if r.from_place is not null and nullif(trim(coalesce(r.address, '')), '') is not null
     and exists(select 1 from public.places p where lower(trim(p.name)) = lower(trim(nm)) or lower(trim(coalesce(p.client_name, ''))) = lower(trim(nm))) then
    nm := left(nm || ' · ' || trim(r.address), 200);
  end if;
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
notify pgrst, 'reload schema';
