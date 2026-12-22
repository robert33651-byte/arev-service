-- 31v: հայերենի հոլովներ անուններով նախադասություններում («Թամարան օբյեկտը փոխանցել է Վիգենին»՝ «Փոխանցվել է՝ Վիգեն · Թամարա»-ի փոխարեն)
-- Меняется только текст новых записей и уведомлений; логика, права и старые записи не трогаются. Можно запускать повторно.
create or replace function public._hy(p_name text, p_case text) returns text
language plpgsql immutable set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); c text; v boolean; arm boolean;
begin
  if n = '' then return '—'; end if;
  c := lower(right(n, 1));
  arm := c ~ '[ա-ֆև]';
  if not arm then          -- լատինատառ կամ թվով վերջացող անուն՝ գծիկով
    return n || case p_case when 'dat' then '-ին' when 'abl' then '-ից' when 'nomv' then '-ն' else '-ը' end;
  end if;
  v := c in ('ա','ե','է','ը','ի','ո','օ') or lower(right(n, 2)) = 'ու';
  if p_case = 'dat' then return n || case when c in ('ա','ո') then 'յին' when c = 'ը' then '' else 'ին' end; end if;
  if p_case = 'abl' then return n || case when c in ('ա','ո') then 'յից' when c = 'ը' then '' else 'ից' end; end if;
  return n || case when c = 'ը' then '' when v or p_case = 'nomv' then 'ն' else 'ը' end;   -- 'nomv'՝ ձայնավորով սկսվող բառից առաջ (Վիգենն օբյեկտը…)
end $$;
revoke all on function public._hy(text, text) from public, anon;
grant execute on function public._hy(text, text) to authenticated;

CREATE OR REPLACE FUNCTION public.place_handover(p_place uuid, p_to uuid, p_note text DEFAULT NULL::text, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public._place_sys(x.id, case when tn.id is null then public._hy(a.who, 'nom') || ' հանել է պատասխանատուին' else public._hy(a.who, 'nomv') || ' օբյեկտը փոխանցել է ' || public._hy(tn.name, 'dat') end || coalesce(' · ' || nt, ''), a.who, x.stage);
  if tn.id is not null and tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  if x.holder_id is not null and x.holder_id is distinct from auth.uid() and x.holder_id is distinct from tn.id then
    perform public._notify_l(x.holder_id, 'Օբյեկտն այլևս ձեր մոտ չէ', x.name || coalesce(' · փոխանցվել է ' || public._hy(tn.name, 'dat'), ''), 'place:' || x.id);
  end if;
  if a.role = 'worker' then
    perform public._notify_cashiers_l('Օբյեկտը փոխանցվել է', x.name || ' · ' || public._hy(a.who, 'nom') || ' փոխանցել է ' || public._hy(tn.name, 'dat'), 'place:' || x.id);
  else
    perform public._notify_admins_l('Օբյեկտի պատասխանատուն փոխվել է', x.name || ' · ' || public._hy(a.who, 'nom') || coalesce(' փոխանցել է ' || public._hy(tn.name, 'dat'), ' հանել է պատասխանատուին'), 'place:' || x.id);
  end if;
  return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.place_pass(p_place uuid, p_to uuid, p_note text DEFAULT NULL::text, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public._place_sys(x.id, 'Փուլն ավարտված է · ' || public._hy(a.who, 'nomv') || ' օբյեկտը փոխանցել է ' || public._hy(tn.name, 'dat') || coalesce(' · ' || nt, ''), a.who, nxt);
  if tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  perform public._notify_cashiers_l('Փուլն ավարտված է', x.name || ' · ' || public._hy(a.who, 'nom') || ' փոխանցել է ' || public._hy(tn.name, 'dat'), 'place:' || x.id);
  return jsonb_build_object('ok', true, 'stage', nxt);
end $function$;

CREATE OR REPLACE FUNCTION public.lead_assign(p_id uuid, p_staff uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public._lead_log(p_id, who, role, case when r.need_meas then 'Չափագրման հայտը փոխանցվել է ' else 'Փոխանցվել է ' end || public._hy(st.name, 'dat'));
  if st.id is distinct from auth.uid() then
    perform public._notify(st.id, false, case when r.need_meas then 'Նոր չափագրման հայտ' else 'Հաճախորդը փոխանցվել է ձեզ' end,
      r.client_name || coalesce(' · ' || r.address, '') || coalesce(' · ' || r.phone, ''), null);
  end if;
  return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.lead_add_cashier(p_client text, p_phone text, p_address text, p_equipment text, p_price integer, p_note text, p_staff uuid, p_need_meas boolean DEFAULT false, p_firm text DEFAULT NULL::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public._lead_log(r.id, who, role, case when nm then 'Հաճախորդն ավելացվել է · չափագրման հայտը փոխանցվել է ' || public._hy(st.name, 'dat')
                                                 else 'Հաճախորդն ավելացվել է · չափագրել է ' || public._hy(st.name, 'nom') end);
  if nm then
    perform public._notify(st.id, false, 'Նոր չափագրման հայտ',
      cl || coalesce(' · ' || nullif(trim(coalesce(p_address, '')), ''), '') || coalesce(' · ' || nullif(trim(coalesce(p_phone, '')), ''), ''), null);
  end if;
  return jsonb_build_object('id', r.id);
end $function$;

CREATE OR REPLACE FUNCTION public.lead_meas_done(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public._lead_log(p_id, who, role, 'Չափագրումն արել է ' || public._hy(r.staff_name, 'nom') || ' · գինը՝ ' || r.price || ' ֏');
  return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.lead_new_worker(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision, p_note text, p_firm text, p_kind text DEFAULT NULL::text, p_need text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public._lead_log(r.id, s.name, 'worker', 'Նոր հայտ · հաճախորդին գտել է ' || public._hy(s.name, 'nom'));
  perform public._notify_cashiers('Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''));
  perform public._notify(null, true, 'Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''), null);
  return jsonb_build_object('id', r.id);
end $function$;

CREATE OR REPLACE FUNCTION public.task_add_cashier(p_staff uuid, p_title text, p_note text DEFAULT NULL::text, p_due date DEFAULT NULL::date, p_priority text DEFAULT 'normal'::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_contact text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_address text DEFAULT NULL::text, p_place uuid DEFAULT NULL::uuid, p_lead uuid DEFAULT NULL::uuid, p_dir boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if lid is not null then perform public._lead_log(lid, who, 'cashier', 'Առաջադրանք ' || public._hy(st.name, 'dat') || ' · ' || ttl); end if;
  perform public._notify(null, true, 'Առաջադրանք դրամարկղից', public._hy(who, 'nomv') || ' առաջադրանք է տվել ' || public._hy(st.name, 'dat') || '՝ ' || ttl || coalesce(' · մինչև ' || to_char(p_due, 'DD.MM'), ''), r.id);
  return jsonb_build_object('id', r.id);
end $function$;
