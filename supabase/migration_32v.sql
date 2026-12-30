-- 32v (записи 828, 836–840): новые 17 стадий Solar — механизм. Сам переход (справочник стадий и живые объекты) — отдельно, 32w.
-- Номера стадий 20–36: 20–25 проходит заявка (leads.work_stage), 26 — превращение в объект, 27–36 проходит объект (places.stage).
-- Старые номера 0–9 не переиспользуются: на них ссылается история, их названия переедут в stage_defs.firm='ae0'.
-- ЗАМЕНЯЮТСЯ: place_pass, place_stage_set, place_stage_early, pre_stage_set, leads_board2, _lead_firm_sync (для EnergoBuild и надзора поведение прежнее).
alter table public.stage_defs drop constraint if exists stage_defs_firm_chk;
alter table public.stage_defs add constraint stage_defs_firm_chk check (firm in ('ae', 'ae0', 'eb', 'hh'));

-- номер заявки: по порядку создания, дальше ставится сам
alter table public.leads add column if not exists num bigint, add column if not exists src text;
create sequence if not exists public.leads_num_seq;
update public.leads l set num = q.n from (select id, row_number() over (order by created_at, id) n from public.leads) q where q.id = l.id and l.num is null and not exists(select 1 from public.leads where num is not null);
select setval('public.leads_num_seq', greatest(coalesce((select max(num) from public.leads), 0), 1), exists(select 1 from public.leads where num is not null));
alter table public.leads alter column num set default nextval('public.leads_num_seq');
create unique index if not exists leads_num_uq on public.leads(num);

-- что сделано на стадиях: выбор, текст, файл, завершение ('_done'). Сумм здесь нет
create table if not exists public.stage_steps(
  id bigint generated always as identity primary key,
  lead_id uuid references public.leads(id) on delete cascade, place_id uuid references public.places(id) on delete cascade,
  stage int not null, key text not null, val jsonb not null default '{}', by_id uuid, by_name text, role text,
  at timestamptz not null default now(), void_at timestamptz, check (lead_id is not null or place_id is not null));
create index if not exists stage_steps_lead on public.stage_steps(lead_id) where lead_id is not null;
create index if not exists stage_steps_place on public.stage_steps(place_id) where place_id is not null;
alter table public.stage_steps enable row level security;
revoke all on public.stage_steps from public, anon, authenticated;

create or replace function public._s17_on() returns boolean language sql stable security definer set search_path to 'public' as $$ select exists(select 1 from public.stage_defs where firm = 'ae' and idx = 20) $$;
-- c — выбор из списка, t — текст, f — файл или фото
create or replace function public._s17_keys() returns table(stage int, key text, typ text, opts text[], label text) language sql immutable set search_path to 'public' as $$
  values (20, 'src', 't', null::text[], 'Որտեղից է եկել հաճախորդը'),
    (22, 'd3', 'c', array['yes', 'no'], '3D մոդելավորում'), (22, 'd3file', 'f', null, '3D մոդել'), (22, 'offer', 'f', null, 'Գնառաջարկ'),
    (23, 'pay', 'c', array['contract', 'credit'], 'Պայմանագիր կամ վարկ'), (23, 'doc', 'f', null, 'Պայմանագիր կամ վարկի փաստաթուղթ'),
    (24, 'tp', 'c', array['has', 'apply'], 'ՀԷՑ ՏՊ'), (24, 'tpfile', 'f', null, 'ՀԷՑ-ի տեխնիկական պայման'), (24, 'app', 'f', null, 'ՀԷՑ-ի դիմում'),
    (25, 'fin', 'c', array['advance', 'credit'], 'Ֆինանսական մուտք'),
    (27, 'crew', 'c', array['yes', 'no'], 'Նախնական այց'), (27, 'photo', 'f', null, 'Այցի լուսանկար'),
    (28, 'd3f', 'c', array['yes', 'no'], 'Ամբողջական 3D'), (28, 'd3ffile', 'f', null, 'Ամբողջական 3D ֆայլ'),
    (29, 'mat', 't', null, 'Նյութերի ցանկ'), (29, 'matfile', 'f', null, 'Նյութերի ցանկի ֆայլ'),
    (30, 'tpfile', 'f', null, 'ՀԷՑ-ի տեխնիկական պայման'),
    (31, 'label', 'f', null, 'Պանելի պիտակը'), (31, 'photo', 'f', null, 'Ապրանքի լուսանկար'),
    (32, 'photo', 'f', null, 'Աշխատանքի լուսանկար'), (33, 'photo', 'f', null, 'Ստուգման լուսանկար'),
    (34, 'fdoc', 'c', array['hec', 'bank', 'both'], 'Ում է պետք փաստաթուղթ'), (34, 'hecfile', 'f', null, 'ՀԷՑ-ի փաստաթուղթ'), (34, 'bankfile', 'f', null, 'Բանկի փաստաթուղթ'),
    (35, 'inv', 'f', null, 'Ինվերտորը'), (35, 'mppt', 'f', null, 'MPPT string'), (35, 'login', 't', null, 'Ինվերտորի մուտքանունը'), (35, 'pass', 't', null, 'Ինվերտորի գաղտնաբառը'), (35, 'final', 'f', null, 'Ավարտական լուսանկար') $$;

-- шаги заявки и объекта вместе: у объекта видны и шаги заявки, из которой он вырос
create or replace function public._s17_steps(p_lead uuid, p_place uuid) returns setof public.stage_steps language sql stable security definer set search_path to 'public' as $$
  select s.* from public.stage_steps s where s.void_at is null
     and (s.lead_id = p_lead or s.place_id = p_place or (p_place is not null and s.lead_id in (select id from public.leads where place_id = p_place))) $$;
create or replace function public._s17_tp(p_lead uuid, p_place uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists(select 1 from public._s17_steps(p_lead, p_place) where key in ('tpfile', 'tp_ok')) $$;

-- чего не хватает, чтобы закончить стадию
create or replace function public._s17_miss(p_lead uuid, p_place uuid, p_stage int) returns text[] language plpgsql stable security definer set search_path to 'public' as $$
declare l public.leads; h jsonb; m text[] := '{}'; pic boolean;
begin
  if p_lead is not null then select * into l from public.leads where id = p_lead; end if;
  select coalesce(jsonb_object_agg(key, val), '{}') into h from (select distinct on (key) key, val from public._s17_steps(p_lead, p_place) where stage = p_stage order by key, id desc) q;
  pic := h ? 'photo' or (p_place is not null and exists(select 1 from public.place_msgs x where x.place_id = p_place and x.tag = 'stage' and x.stage = p_stage and x.kind in ('photo', 'file')));
  case p_stage
    when 20 then if nullif(trim(coalesce(l.src, '')), '') is null then m := m || 'src'::text; end if;
    when 21 then if l.meas_form is null then m := m || 'meas'::text; end if;
    when 22 then
      if coalesce(l.price, 0) <= 0 then m := m || 'price'::text; end if;
      if not h ? 'd3' then m := m || 'd3'::text; elsif h -> 'd3' ->> 'v' = 'yes' and not h ? 'd3file' then m := m || 'd3file'::text; end if;
    when 23 then if not h ? 'pay' then m := m || 'pay'::text; end if; if not h ? 'doc' then m := m || 'doc'::text; end if;
    when 24 then if not h ? 'tp' then m := m || 'tp'::text; elsif h -> 'tp' ->> 'v' = 'has' and not h ? 'tpfile' then m := m || 'tpfile'::text; end if;
    when 25 then if not h ? 'fin' then m := m || 'fin'::text; end if;
    when 27 then if not h ? 'crew' then m := m || 'crew'::text; end if; if not pic then m := m || 'photo'::text; end if;
    when 28 then if not h ? 'd3f' then m := m || 'd3f'::text; elsif h -> 'd3f' ->> 'v' = 'yes' and not h ? 'd3ffile' then m := m || 'd3ffile'::text; end if;
    when 29 then if not (h ? 'mat' or h ? 'matfile') then m := m || 'mat'::text; end if;
    when 30 then if not public._s17_tp(p_lead, p_place) then m := m || 'tpfile'::text; end if;
    when 31 then if not h ? 'label' then m := m || 'label'::text; end if;
    when 32, 33 then if not pic then m := m || 'photo'::text; end if;
    when 34 then
      if not h ? 'fdoc' then m := m || 'fdoc'::text; else
        if h -> 'fdoc' ->> 'v' in ('hec', 'both') and not h ? 'hecfile' then m := m || 'hecfile'::text; end if;
        if h -> 'fdoc' ->> 'v' in ('bank', 'both') and not h ? 'bankfile' then m := m || 'bankfile'::text; end if;
      end if;
    when 35 then
      if not h ? 'inv' then m := m || 'inv'::text; end if; if not h ? 'mppt' then m := m || 'mppt'::text; end if;
      if not h ? 'login' then m := m || 'login'::text; end if; if not h ? 'pass' then m := m || 'pass'::text; end if;
      if not h ? 'final' then m := m || 'final'::text; end if;
    when 36 then if exists(select 1 from public.cash_expected where place_id = p_place and status = 'open') then m := m || 'paid'::text; end if;
    else null;
  end case;
  return m;
end $$;

-- кто действует: директор, кассир или подтверждённый работник
create or replace function public._s17_who(out who text, out role text, out err text) language plpgsql stable security definer set search_path to 'public' as $$
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin'; return; end if;
  select name, case when coalesce(is_cashier, false) then 'cashier' else 'worker' end into who, role from public.staff where id = auth.uid() and status = 'approved';
  if who is null then err := 'FORBIDDEN'; end if;
end $$;

-- отметить пункт стадии. Права равные (запись 808): пишет любой подтверждённый; цену — у кого заявка, кассир, директор; исключение по ՏՊ — только директор
create or replace function public.step_set(p_lead uuid, p_place uuid, p_stage int, p_key text, p_val jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; l public.leads; x public.places; d record; v jsonb; t text; pth text; nm text; img boolean; amt int; ds record; r record;
begin
  select * into a from public._s17_who(); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if (p_lead is null) = (p_place is null) then return jsonb_build_object('error', 'BAD_KEY'); end if;
  if p_lead is not null then
    select * into l from public.leads where id = p_lead for update;
    if l.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if l.stage in ('object', 'closed') then return jsonb_build_object('error', 'CLOSED'); end if;
    if l.firm is distinct from 'ae' or p_stage not between 20 and 25 then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  else
    select * into x from public.places where id = p_place for update;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if x.firm is distinct from 'ae' or p_stage not between 27 and 36 then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  end if;
  if p_key = 'price' and p_stage = 22 then
    if a.role = 'worker' and l.holder_id is distinct from auth.uid() then return jsonb_build_object('error', 'NOT_HOLDER'); end if;
    if coalesce(p_val ->> 'v', '') !~ '^[0-9]{1,9}$' then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    amt := (p_val ->> 'v')::int; if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    if l.price is not distinct from amt then return jsonb_build_object('ok', true, 'same', true); end if;
    update public.leads set price = amt, price0 = coalesce(price0, amt), touched_at = now() where id = l.id;
    perform public._lead_log(l.id, a.who, a.role, 'Գնառաջարկի գինը նշվել է');
    return jsonb_build_object('ok', true);
  end if;
  if p_key = 'tp_ok' and p_stage = 30 then
    if a.role <> 'admin' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
    if x.stage is null or x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
    if public._s17_tp(null, x.id) then return jsonb_build_object('ok', true, 'same', true); end if;
    insert into public.stage_steps(place_id, stage, key, val, by_id, by_name, role) values (x.id, 30, 'tp_ok', '{}', auth.uid(), a.who, a.role);
    perform public._place_sys(x.id, 'Թույլատրված է շարունակել առանց ՀԷՑ ՏՊ-ի · ' || a.who, a.who, x.stage);
    if x.holder_id is not null then perform public._notify_l(x.holder_id, 'Կարելի է շարունակել առանց ՀԷՑ ՏՊ-ի', x.name, 'place:' || x.id); end if;
    return jsonb_build_object('ok', true);
  end if;
  select * into d from public._s17_keys() k where k.stage = p_stage and k.key = p_key;
  if d.key is null then return jsonb_build_object('error', 'BAD_KEY'); end if;
  if d.typ = 'c' then
    if not coalesce(p_val ->> 'v', '') = any(d.opts) then return jsonb_build_object('error', 'BAD_KEY'); end if;
    v := jsonb_build_object('v', p_val ->> 'v');
  elsif d.typ = 't' then
    t := nullif(left(trim(coalesce(p_val ->> 'v', '')), 2000), ''); if t is null then return jsonb_build_object('error', 'EMPTY'); end if;
    v := jsonb_build_object('v', t);
  else
    pth := coalesce(p_val ->> 'path', ''); nm := nullif(left(trim(coalesce(p_val ->> 'name', '')), 120), '');
    if pth not like auth.uid()::text || '/%' or position('..' in pth) > 0 or length(pth) > 300 then return jsonb_build_object('error', 'BAD_FILE'); end if;
    if (select count(*) from public._s17_steps(p_lead, p_place) where stage = p_stage and key = p_key) >= 20 then return jsonb_build_object('error', 'TOO_MANY'); end if;
    v := jsonb_strip_nulls(jsonb_build_object('path', pth, 'name', nm));
  end if;
  if d.typ <> 'f' then
    if exists(select 1 from public._s17_steps(p_lead, p_place) z where z.stage = p_stage and z.key = p_key and z.val - 'to' = v and p_val ->> 'to' is null) then return jsonb_build_object('ok', true, 'same', true); end if;
    update public.stage_steps set void_at = now() where void_at is null and stage = p_stage and key = p_key and (lead_id = p_lead or place_id = p_place);
  end if;
  if p_key = 'src' then update public.leads set src = left(t, 300), touched_at = now() where id = l.id; end if;
  -- нужен 3D: кому — выбирает сам, по умолчанию проектировщик
  if p_key = 'd3' and v ->> 'v' = 'yes' then
    select z.id, z.name into ds from public.staff z where z.status = 'approved' and z.id = coalesce(nullif(p_val ->> 'to', '')::uuid, (select staff_id from public.stage_role_staff where firm = 'ae' and role = 'design' order by created_at limit 1));
    if ds.id is not null then
      v := v || jsonb_build_object('to', ds.name);
      if ds.id is distinct from auth.uid() then perform public._notify_l(ds.id, 'Պետք է 3D մոդել', l.client_name || coalesce(' · ' || l.address, '') || ' · ' || a.who, 'lead:' || l.id); end if;
    end if;
  end if;
  insert into public.stage_steps(lead_id, place_id, stage, key, val, by_id, by_name, role) values (p_lead, p_place, p_stage, p_key, v, auth.uid(), a.who, a.role) returning id into r;
  if d.typ = 'f' then
    img := pth ~* '\.(jpe?g|png|webp|heic|gif)$';
    if p_lead is not null then
      update public.leads set photos = coalesce(photos, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('path', pth, 'by', a.who, 'name', coalesce(nm, d.label))), touched_at = now() where id = l.id;
    else
      insert into public.place_msgs(place_id, staff_id, by_name, role, kind, body, path, fname, stage, tag) values (x.id, case when a.role = 'admin' then null else auth.uid() end, a.who, a.role, case when img then 'photo' else 'file' end, d.label, pth, coalesce(nm, d.label), p_stage, 'stage');
    end if;
  end if;
  if p_lead is not null then perform public._lead_log(l.id, a.who, a.role, d.label || case d.typ when 'f' then '՝ ավելացված է' when 't' then '՝ նշված է' else '՝ ' || case v ->> 'v' when 'yes' then 'պետք է' when 'no' then 'պետք չէ' when 'contract' then 'պայմանագիր' when 'credit' then 'վարկ' when 'has' then 'արդեն կա' when 'apply' then 'դիմում ենք մենք' when 'advance' then 'կանխավճար' else '' end end);
  -- ՏՊ пришло раньше своей стадии: 11-я закрывается заранее
  elsif p_key = 'tpfile' and x.stage < 30 then update public.places set stages_early = coalesce(stages_early, '{}'::jsonb) || jsonb_build_object('30', jsonb_build_object('at', now(), 'by', a.who)) where id = x.id; end if;
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

create or replace function public.step_del(p_id bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; s public.stage_steps;
begin
  select * into a from public._s17_who(); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into s from public.stage_steps where id = p_id and void_at is null for update;
  if s.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if s.key in ('_done', 'tp_ok') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if a.role = 'worker' and s.by_id is distinct from auth.uid() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  -- после завершения стадии её подтверждения не убирают
  if exists(select 1 from public._s17_steps(s.lead_id, s.place_id) where key = '_done' and stage = s.stage) then return jsonb_build_object('error', 'STAGE_DONE'); end if;
  update public.stage_steps set void_at = now() where id = s.id;
  if s.val ? 'path' then
    if s.place_id is not null then delete from public.place_msgs where place_id = s.place_id and path = s.val ->> 'path';
      if s.key = 'tpfile' and not public._s17_tp(null, s.place_id) then update public.places set stages_early = stages_early - '30' where id = s.place_id; end if;
    else update public.leads set photos = (select coalesce(jsonb_agg(e), '[]') from jsonb_array_elements(photos) e where e ->> 'path' is distinct from s.val ->> 'path') where id = s.lead_id; end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- заявка становится объектом (бывшая вторая половина lead_confirm): сразу после 6-й стадии, делает тот, кто её закончил
create or replace function public._s17_to_place(r public.leads, p_who text, p_role text, p_to public.staff) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare pid uuid; nm text := r.client_name; bank int; rest int; cr boolean; tp jsonb := '{}';
begin
  if nullif(trim(coalesce(r.address, '')), '') is not null and exists(select 1 from public.places p where lower(trim(p.name)) = lower(trim(nm)) or lower(trim(coalesce(p.client_name, ''))) = lower(trim(nm))) then nm := left(nm || ' · ' || trim(r.address), 200); end if;
  if public._s17_tp(r.id, null) then tp := jsonb_build_object('30', jsonb_build_object('at', now(), 'by', p_who)); end if;
  insert into public.places(name, kind, lat, lng, radius, client_name, phone, address, note, active, created_by, created_by_name, origin, firm, stage, stage_at, stage_done, stages_early, holder_id, holder_name, holder_at)
  values (nm, 'client', r.lat, r.lng, 200, r.client_name, r.phone, r.address, left(coalesce(r.equipment, r.note, ''), 500), r.lat is not null, r.staff_id, r.staff_name, 'worker', 'ae', 27, now(), false, tp, p_to.id, p_to.name, now()) returning id into pid;
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (pid, r.holder_name, p_to.id, p_to.name, p_who, p_role, null);
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (pid, 25, 27, false, p_who, null);
  select val ->> 'v' = 'credit' into cr from public._s17_steps(r.id, null) where stage = 23 and key = 'pay' order by id desc limit 1;
  cr := coalesce(cr, r.credit, false);
  bank := case when cr then least(coalesce(r.bank_amount, r.price), r.price) else 0 end; rest := r.price - bank;
  if bank > 0 then insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin, firm) values ('bank', bank, bank, left(nm || coalesce(' · ' || r.bank_name, ''), 170), p_who, r.staff_id, r.lat, r.lng, pid, 'lead', 'ae'); end if;
  if rest > 0 then insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin, firm) values ('any', rest, rest, left(nm, 170), p_who, r.staff_id, r.lat, r.lng, pid, 'lead', 'ae'); end if;
  update public.leads set stage = 'object', confirm_at = now(), confirm_by = p_who, place_id = pid, work_stage = 26, work_stage_at = now(), credit = cr where id = r.id;
  insert into public.stage_steps(lead_id, stage, key, val, by_id, by_name, role) values (r.id, 26, '_done', jsonb_build_object('to', p_to.name), auth.uid(), p_who, p_role);
  perform public._lead_log(r.id, p_who, p_role, '✅ Հայտը դարձել է օբյեկտ');
  perform public._place_sys(pid, 'Հայտը դարձել է օբյեկտ' || case when p_to.id is distinct from auth.uid() then ' · ' || public._hy(p_who, 'nomv') || ' օբյեկտը փոխանցել է ' || public._hy(p_to.name, 'dat') else ' · ' || p_who end, p_who, 27);
  perform public._notify_cashiers_l('Նոր օբյեկտ՝ ' || nm, 'Հայտը օբյեկտ է դարձրել ' || public._hy(p_who, 'nom'), 'place:' || pid);
  perform public._notify_admins_l('Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · ' || p_who, 'place:' || pid);
  return pid;
end $$;

-- завершить стадию и передать кому угодно из подтверждённых (в том числе себе)
create or replace function public.stage_pass(p_lead uuid, p_place uuid, p_to uuid, p_note text default null, p_device text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r public.leads; x public.places; a record; s public.staff; tn public.staff; m text[]; nxt int; nm text; pid uuid; nt text := nullif(left(trim(coalesce(p_note, '')), 300), ''); whoo text; rl text; er text;
begin
  if (p_lead is null) = (p_place is null) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_lead is not null then
    select * into r from public.leads where id = p_lead for update;
    if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if r.stage in ('object', 'closed') then return jsonb_build_object('error', 'CLOSED'); end if;
    if r.firm is distinct from 'ae' or r.work_stage is null or r.work_stage not between 20 and 25 then return jsonb_build_object('error', 'BAD_STAGE'); end if;
    if public.is_admin() then whoo := public._actor_name(auth.uid()); rl := 'admin';
    else
      select * into s from public.staff where id = auth.uid();
      if s.id is null or s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
      rl := case when coalesce(s.is_cashier, false) then 'cashier' else 'worker' end; whoo := s.name;
      if rl = 'worker' and r.holder_id is distinct from s.id then return jsonb_build_object('error', 'NOT_HOLDER'); end if;
      er := public._guard(s, p_device, false); if er is not null then return jsonb_build_object('error', er); end if;
    end if;
    m := public._s17_miss(r.id, null, r.work_stage);
    if cardinality(m) > 0 then return jsonb_build_object('error', 'NEED_STEPS', 'miss', to_jsonb(m)); end if;
    if r.work_stage = 25 and coalesce(r.price, 0) <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
    select * into tn from public.staff where id = p_to and status = 'approved'; if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
    insert into public.stage_steps(lead_id, stage, key, val, by_id, by_name, role) values (r.id, r.work_stage, '_done', jsonb_strip_nulls(jsonb_build_object('to', tn.name, 'note', nt)), auth.uid(), whoo, rl);
    if r.work_stage = 25 then
      pid := public._s17_to_place(r, whoo, rl, tn);
      if tn.id is distinct from auth.uid() then perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', r.client_name || coalesce(' · ' || r.address, ''), 'place:' || pid); end if;
      return jsonb_build_object('ok', true, 'stage', 27, 'place_id', pid);
    end if;
    nxt := r.work_stage + 1; select name into nm from public.stage_defs where firm = 'ae' and idx = r.work_stage;
    update public.leads set work_stage = nxt, work_stage_at = now(), need_meas = nxt <= 21, holder_id = tn.id, holder_name = tn.name, hold_until = null, touched_at = now(),
           staff_id = case when r.work_stage = 21 and rl = 'worker' then auth.uid() else staff_id end, staff_name = case when r.work_stage = 21 and rl = 'worker' then whoo else staff_name end where id = r.id;
    perform public._lead_log(r.id, whoo, rl, 'Փուլն ավարտված է · «' || coalesce(nm, '') || '»' || case when tn.id is distinct from auth.uid() then ' · ' || public._hy(whoo, 'nom') || ' փոխանցել է ' || public._hy(tn.name, 'dat') else '' end || coalesce(' · ' || nt, ''));
    -- касса создаёт заявку сразу на замерщика: о ней он уже уведомлён
    if tn.id is distinct from auth.uid() and not (r.work_stage = 20 and r.holder_id = tn.id) then perform public._notify_l(tn.id, 'Հայտը փոխանցվել է ձեզ', r.client_name || coalesce(' · ' || r.address, '') || coalesce(' · ' || (select name from public.stage_defs where firm = 'ae' and idx = nxt), ''), 'lead:' || r.id); end if;
    return jsonb_build_object('ok', true, 'stage', nxt);
  end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.firm is distinct from 'ae' or x.stage is null or x.stage not between 27 and 36 then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  select * into a from public._place_actor(x, p_device, false); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  m := public._s17_miss(null, x.id, x.stage);
  if cardinality(m) > 0 then return jsonb_build_object('error', case when x.stage = 30 then 'NEED_TP' else 'NEED_STEPS' end, 'miss', to_jsonb(m)); end if;
  select min(idx) into nxt from public.stage_defs where firm = 'ae' and idx > x.stage and not (coalesce(x.stages_early, '{}'::jsonb) ? idx::text);
  -- доставка и дальше без ՏՊ закрыты, даже если 11-ю отметили заранее руками
  if nxt > 30 and x.stage <= 30 and not public._s17_tp(null, x.id) then return jsonb_build_object('error', 'NEED_TP'); end if;
  if nxt is null then
    insert into public.stage_steps(place_id, stage, key, val, by_id, by_name, role) values (x.id, x.stage, '_done', jsonb_strip_nulls(jsonb_build_object('note', nt)), auth.uid(), a.who, a.role);
    update public.places set stage_done = true where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, x.stage, true, a.who, nt);
    perform public._place_sys(x.id, 'Աշխատանքն ավարտված է · ' || a.who, a.who, x.stage);
    perform public._notify_cashiers_l('Օբյեկտի աշխատանքն ավարտված է', x.name || ' · ' || a.who, 'place:' || x.id);
    perform public._notify_admins_l('Օբյեկտի աշխատանքն ավարտված է', x.name || ' · ' || a.who, 'place:' || x.id);
    return jsonb_build_object('ok', true, 'done', true);
  end if;
  select * into tn from public.staff where id = p_to and status = 'approved'; if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  insert into public.stage_steps(place_id, stage, key, val, by_id, by_name, role) values (x.id, x.stage, '_done', jsonb_strip_nulls(jsonb_build_object('to', tn.name, 'note', nt)), auth.uid(), a.who, a.role);
  update public.places set stage = nxt, stage_done = false, stage_at = now(), holder_id = tn.id, holder_name = tn.name, holder_at = now() where id = x.id;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, nxt, false, a.who, nt);
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (x.id, x.holder_name, tn.id, tn.name, a.who, a.role, nt);
  perform public._place_sys(x.id, 'Փուլն ավարտված է' || case when tn.id is distinct from auth.uid() then ' · ' || public._hy(a.who, 'nomv') || ' օբյեկտը փոխանցել է ' || public._hy(tn.name, 'dat') else ' · ' || a.who end || coalesce(' · ' || nt, ''), a.who, nxt);
  if tn.id is distinct from auth.uid() then perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id); end if;
  if a.role <> 'cashier' then perform public._notify_cashiers_l('Փուլն ավարտված է', x.name || ' · ' || case when tn.id is distinct from auth.uid() then public._hy(a.who, 'nom') || ' փոխանցել է ' || public._hy(tn.name, 'dat') else a.who end, 'place:' || x.id); end if;
  return jsonb_build_object('ok', true, 'stage', nxt);
end $$;

-- всё о стадиях одной заявки или объекта, для всех подтверждённых. Цены нет, только «указана / не указана»
create or replace function public.stage_card(p_lead uuid default null, p_place uuid default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare a record; l public.leads; x public.places; st int; dn boolean; hid uuid;
begin
  select * into a from public._s17_who(); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_place is not null then
    select * into x from public.places where id = p_place; if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    select * into l from public.leads where place_id = x.id order by (firm = 'ae') desc, created_at desc limit 1;
  else
    select * into l from public.leads where id = p_lead; if l.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  st := case when x.id is not null then x.stage else l.work_stage end; dn := coalesce(x.stage_done, false); hid := case when x.id is not null then x.holder_id else l.holder_id end;
  return jsonb_build_object('on', public._s17_on() and coalesce(x.firm, l.firm) = 'ae' and st between 20 and 36, 'lead_id', l.id, 'place_id', x.id, 'num', l.num, 'src', l.src, 'stage', st, 'done', dn,
    'stage_at', case when x.id is not null then x.stage_at else l.work_stage_at end, 'lead_at', l.created_at, 'found', l.found_name,
    'holder_id', hid, 'holder', case when x.id is not null then x.holder_name else l.holder_name end,
    'can', not dn and coalesce(l.stage, '') <> 'closed' and (a.role <> 'worker' or hid = auth.uid()), 'role', a.role,
    'meas', l.meas_form is not null, 'price', coalesce(l.price, 0) > 0, 'early', coalesce(x.stages_early, '{}'::jsonb), 'tp', public._s17_tp(case when x.id is null then l.id end, x.id),
    'miss', case when dn or st is null then '[]'::jsonb else to_jsonb(public._s17_miss(case when x.id is null then l.id end, x.id, st)) end,
    'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'stage', s.stage, 'key', s.key, 'val', s.val, 'by', s.by_name, 'at', s.at, 'mine', s.by_id = auth.uid()) order by s.id) from public._s17_steps(l.id, x.id) s), '[]'::jsonb),
    'pics', coalesce((select jsonb_agg(jsonb_build_object('stage', g.stage, 'path', g.path, 'name', g.fname, 'kind', g.kind, 'by', g.by_name, 'at', g.at) order by g.at) from public.place_msgs g where g.place_id = x.id and g.tag = 'stage' and g.stage between 27 and 36 and g.path is not null
                       and not exists(select 1 from public.stage_steps s where s.place_id = x.id and s.val ->> 'path' = g.path)), '[]'::jsonb));
end $$;

-- новая заявка Solar сразу получает стадию; замер из старого приложения переводит её дальше
create or replace function public._s17_lead_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._s17_on() or new.stage in ('object', 'closed') then return new; end if;
  if new.firm = 'ae' then
    if new.work_stage is null or new.work_stage not between 20 and 26 then new.work_stage := case when new.need_meas then 20 else 22 end; new.work_stage_at := now();
    elsif tg_op = 'UPDATE' and old.need_meas and not new.need_meas and new.work_stage in (20, 21) then new.work_stage := 22; new.work_stage_at := now(); end if;
  elsif tg_op = 'UPDATE' and old.firm = 'ae' and new.work_stage between 20 and 36 then new.work_stage := null; new.work_stage_at := null; end if;
  return new;
end $$;
drop trigger if exists leads_s17 on public.leads;
create trigger leads_s17 before insert or update of firm, need_meas on public.leads for each row execute function public._s17_lead_trg();

-- заменяемые функции: тело прежнее, добавлены строки с пометкой 32v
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
  if x.firm = 'ae' and x.stage between 27 and 36 then return public.stage_pass(null, p_place, p_to, p_note, p_device); end if;   -- 32v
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
  select min(idx) into nxt from public.stage_defs where firm = case when x.stage >= 100 then 'hh' else x.firm end and idx > x.stage
     and not (coalesce(x.stages_early, '{}'::jsonb) ? idx::text);   -- сделанные заранее пропускаем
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
CREATE OR REPLACE FUNCTION public.place_stage_set(p_place uuid, p_stage integer, p_done boolean DEFAULT false, p_note text DEFAULT NULL::text, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a record; x public.places; d boolean := coalesce(p_done, false);
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = case when p_stage >= 100 and x.firm = 'eb' then 'hh' else x.firm end and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
    if x.firm = 'ae' and p_stage between 20 and 26 then return jsonb_build_object('error', 'BAD_STAGE'); end if;   -- 32v: стадии заявки объекту не ставят
    if x.firm = 'ae' and p_stage between 31 and 36 and coalesce(x.stage, 27) between 20 and 30 and not public.is_admin() and not public._s17_tp(null, x.id) then return jsonb_build_object('error', 'NEED_TP'); end if;
  else d := false;
  end if;
  if x.stage is not distinct from p_stage and x.stage_done = d then return jsonb_build_object('ok', true, 'same', true); end if;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note)
    values (x.id, x.stage, p_stage, d, a.who, nullif(left(trim(coalesce(p_note, '')), 300), ''));
  update public.places set stage = p_stage, stage_done = d,
         stage_at = case when x.stage is distinct from p_stage then now() else coalesce(stage_at, now()) end
   where id = x.id;
  return jsonb_build_object('ok', true);
end $function$;
CREATE OR REPLACE FUNCTION public.place_stage_early(p_place uuid, p_stage integer, p_on boolean DEFAULT true, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a record; x public.places; nm text; k text := p_stage::text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if k is null then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if not coalesce(p_on, true) then
    if not (x.stages_early ? k) then return jsonb_build_object('ok', true, 'same', true); end if;
    select name into nm from public.stage_defs where firm = x.firm and idx = p_stage;
    update public.places set stages_early = stages_early - k where id = x.id;
    perform public._place_sys(x.id, 'Հանվել է «վաղաժամ կատարված» նշումը' || coalesce(' · «' || nm || '»', ''), a.who, x.stage);
    return jsonb_build_object('ok', true);
  end if;
  if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if x.stage is null then return jsonb_build_object('error', 'NEED_STAGE'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  -- авторский надзор (стадии 100+) идёт по обходам, вперёд не отмечается
  if x.stage >= 100 or p_stage >= 100 or p_stage <= x.stage then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  select name into nm from public.stage_defs where firm = x.firm and idx = p_stage;
  if nm is null then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if x.firm = 'ae' and p_stage between 30 and 36 and not public.is_admin() and not public._s17_tp(null, x.id) then return jsonb_build_object('error', 'NEED_TP'); end if;   -- 32v
  if x.stages_early ? k then return jsonb_build_object('ok', true, 'same', true); end if;
  update public.places set stages_early = stages_early || jsonb_build_object(k, jsonb_build_object('at', now(), 'by', a.who)) where id = x.id;
  perform public._place_sys(x.id, 'Վաղաժամ կատարված է · «' || nm || '»', a.who, x.stage);
  return jsonb_build_object('ok', true);
end $function$;
CREATE OR REPLACE FUNCTION public.pre_stage_set(p_kind text, p_id uuid, p_stage integer, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    if fm = 'ae' and p_stage > 25 and p_stage < 100 and p_kind = 'lead' then return jsonb_build_object('error', 'BAD_STAGE'); end if;   -- 32v: объектом заявка становится через stage_pass
  end if;
  if cur is not distinct from p_stage then return jsonb_build_object('ok', true, 'same', true); end if;
  if p_kind = 'lead' then
    update public.leads set need_meas = case when fm = 'ae' and p_stage between 20 and 25 then p_stage <= 21 else need_meas end, work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
    perform public._lead_log(p_id, a.who, 'cashier', 'Փուլ՝ ' || coalesce((select name from public.stage_defs where firm = fm and idx = p_stage), '—'));
  else
    update public.cash_expected set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.leads_board2()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved') or public.is_admin() then coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'client_name', l.client_name, 'phone', l.phone, 'address', l.address, 'firm', l.firm, 'stage', l.stage,
             'need_meas', l.need_meas, 'need', l.need, 'holder_id', l.holder_id, 'holder_name', l.holder_name, 'staff_id', l.staff_id, 'staff_name', l.staff_name,
             'found_by', l.found_by, 'found_name', l.found_name, 'created_at', l.created_at, 'touched_at', l.touched_at, 'place_id', l.place_id,
             'hold_until', l.hold_until, 'hold_reason', l.hold_reason, 'hold_by', l.hold_by, 'hold_at', l.hold_at,
             'num', l.num, 'work_stage', l.work_stage, 'closed_reason', l.closed_reason, 'closed_by', l.closed_by, 'closed_at', l.closed_at) order by l.created_at desc)
      from (select * from public.leads where stage <> 'object' order by created_at desc limit 400) l), '[]'::jsonb)
    else '[]'::jsonb end $function$;

CREATE OR REPLACE FUNCTION public._lead_firm_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.place_id is not null and new.firm is not null and old.place_id is distinct from new.place_id then
    update public.places set firm = new.firm where id = new.place_id and firm is null;
    update public.cash_expected set firm = new.firm where place_id = new.place_id and firm is null;
  end if;
  if new.place_id is not null and new.work_stage is not null and old.place_id is distinct from new.place_id then
    update public.places set stage = case when new.firm = 'ae' and new.work_stage between 20 and 26 then 27 else new.work_stage end,   -- 32v: объект начинается с 8-й стадии
      stage_done = false, stage_at = coalesce(new.work_stage_at, now()) where id = new.place_id and stage is null;
  end if;
  return new;
end $function$;

revoke all on function public._s17_on(), public._s17_keys(), public._s17_steps(uuid, uuid), public._s17_tp(uuid, uuid), public._s17_miss(uuid, uuid, int), public._s17_who(), public._s17_to_place(public.leads, text, text, public.staff), public._s17_lead_trg(),
  public.step_set(uuid, uuid, int, text, jsonb), public.step_del(bigint), public.stage_pass(uuid, uuid, uuid, text, text), public.stage_card(uuid, uuid) from public, anon, authenticated;
grant execute on function public.step_set(uuid, uuid, int, text, jsonb), public.step_del(bigint), public.stage_pass(uuid, uuid, uuid, text, text), public.stage_card(uuid, uuid) to authenticated;
