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
