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
