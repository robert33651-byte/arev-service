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
