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
