-- Обращения к директору: «Проблема» (сообщить) или «На согласование» (чертёж, решение — одобрить или отклонить).
-- Видят только автор-работник и администраторы (директор). Кассир и офис не видят. Можно запускать повторно.

create table if not exists public.appeals(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  staff_name text,
  kind text not null check (kind in ('problem','approve')),
  body text,
  task_id uuid references public.tasks(id) on delete set null,
  status text not null default 'new' check (status in ('new','seen','approved','rejected','changes','noted')),
  seen_at timestamptz,
  decided_at timestamptz,
  decided_by text,
  last_reminded_at timestamptz
);
create index if not exists appeals_status on public.appeals(status, created_at desc);
create index if not exists appeals_staff on public.appeals(staff_id, created_at desc);

create table if not exists public.appeal_log(
  id bigserial primary key,
  appeal_id uuid not null references public.appeals(id) on delete cascade,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text,
  actor_role text not null default 'system' check (actor_role in ('worker','admin','system')),
  kind text not null default 'event' check (kind in ('event','text','voice','photo','file')),
  code text,
  body text,
  path text
);
create index if not exists appeal_log_appeal on public.appeal_log(appeal_id, at);

alter table public.appeals enable row level security;
alter table public.appeal_log enable row level security;
do $$ begin
  drop policy if exists appeals_read on public.appeals;
  create policy appeals_read on public.appeals for select to authenticated
    using (staff_id = (select auth.uid()) or (select public.is_admin()));
  drop policy if exists appeal_log_read on public.appeal_log;
  create policy appeal_log_read on public.appeal_log for select to authenticated
    using (exists(select 1 from public.appeals a where a.id = appeal_log.appeal_id
                   and (a.staff_id = (select auth.uid()) or (select public.is_admin()))));
  -- фото, файлы и голосовые из обращения читают автор и директор
  drop policy if exists photos_read_appeal on storage.objects;
  create policy photos_read_appeal on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(
      select 1 from public.appeal_log l join public.appeals a on a.id = l.appeal_id
       where l.path = storage.objects.name and (a.staff_id = (select auth.uid()) or (select public.is_admin()))));
end $$;

-- файл загружен этим же пользователем недавно (не чужой и не старый)
create or replace function public._own_upload(p_path text) returns text
language plpgsql security definer set search_path = public, storage as $$
declare c timestamptz;
begin
  if p_path is null then return null; end if;
  select created_at into c from storage.objects where bucket_id = 'photos' and name = p_path and owner_id = auth.uid()::text;
  if c is null then return 'FILE_NOT_FOUND'; end if;
  if c < now() - interval '12 hours' then return 'FILE_TOO_OLD'; end if;
  return null;
end $$;

create or replace function public._appeal_log(p_appeal uuid, p_uid uuid, p_role text, p_kind text, p_code text, p_body text, p_path text)
returns void language sql security definer set search_path = public as $$
  insert into public.appeal_log(appeal_id, actor_id, actor_name, actor_role, kind, code, body, path)
  values (p_appeal, p_uid, case when p_uid is null then 'Система' else public._actor_name(p_uid) end, p_role, p_kind, p_code, p_body, p_path)
$$;

-- вложения: [{"path": "...", "name": "чертёж.pdf", "kind": "photo"|"file"}]
create or replace function public._appeal_files(p_appeal uuid, p_uid uuid, p_role text, p_files jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare f jsonb; e text; k text;
begin
  for f in select * from jsonb_array_elements(coalesce(p_files, '[]'::jsonb)) loop
    e := public._own_upload(f->>'path'); if e is not null then return e; end if;
    k := case when f->>'kind' = 'photo' then 'photo' else 'file' end;
    perform public._appeal_log(p_appeal, p_uid, p_role, k, left(coalesce(nullif(trim(f->>'name'), ''), 'файл'), 200), null, f->>'path');
  end loop;
  return null;
end $$;

-- работник: новое обращение
create or replace function public.appeal_create(p_kind text, p_body text, p_files jsonb default '[]'::jsonb, p_voice text default null, p_task uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; a public.appeals; e text; n int;
begin
  s := public._staff();
  if p_kind not in ('problem','approve') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  n := jsonb_array_length(coalesce(p_files, '[]'::jsonb));
  if coalesce(trim(p_body), '') = '' and p_voice is null and n = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  if n > 10 then return jsonb_build_object('error', 'TOO_MANY_FILES'); end if;
  e := public._own_upload(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  if p_task is not null and not exists(select 1 from public.tasks where id = p_task and staff_id = s.id) then p_task := null; end if;
  insert into public.appeals(staff_id, staff_name, kind, body, task_id, last_reminded_at)
    values (s.id, s.name, p_kind, nullif(left(trim(coalesce(p_body, '')), 2000), ''), p_task, now()) returning * into a;
  perform public._appeal_log(a.id, s.id, 'worker', 'event', 'created', null, null);
  if a.body is not null then perform public._appeal_log(a.id, s.id, 'worker', 'text', null, a.body, null); end if;
  if p_voice is not null then perform public._appeal_log(a.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  e := public._appeal_files(a.id, s.id, 'worker', p_files);
  if e is not null then raise exception '%', e; end if;
  perform public._notify(null, true,
    case when p_kind = 'approve' then 'На согласование 📐' else 'Проблема от сотрудника ⚠️' end,
    s.name || ': ' || coalesce(left(a.body, 120), case when n > 0 then 'вложения: ' || n else 'голосовое' end), null);
  return jsonb_build_object('id', a.id);
end $$;

-- директор открыл обращение
create or replace function public.appeal_seen(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  update public.appeals set status = 'seen', seen_at = now() where id = p_id and status = 'new';
  if found then perform public._appeal_log(p_id, auth.uid(), 'admin', 'event', 'seen', null, null); end if;
  return jsonb_build_object('ok', true);
end $$;

-- директор: решение. На согласование: approved / rejected / changes. Проблема: noted.
create or replace function public.appeal_decide(p_id uuid, p_decision text, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.appeals; e text; who text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into a from public.appeals where id = p_id for update;
  if a.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if (a.kind = 'approve' and p_decision not in ('approved','rejected','changes'))
     or (a.kind = 'problem' and p_decision <> 'noted') then return jsonb_build_object('error', 'BAD_DECISION'); end if;
  e := public._own_upload(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  who := public._actor_name(auth.uid());
  update public.appeals set status = p_decision, decided_at = now(), decided_by = who, seen_at = coalesce(seen_at, now()), last_reminded_at = now()
   where id = a.id;
  perform public._appeal_log(a.id, auth.uid(), 'admin', 'event', p_decision, null, null);
  if coalesce(trim(p_note), '') <> '' then perform public._appeal_log(a.id, auth.uid(), 'admin', 'text', null, left(trim(p_note), 1000), null); end if;
  if p_voice is not null then perform public._appeal_log(a.id, auth.uid(), 'admin', 'voice', null, null, p_voice); end if;
  perform public._notify(a.staff_id, false,
    case p_decision when 'approved' then 'Տնօրենը հաստատեց ✅' when 'rejected' then 'Տնօրենը մերժեց'
                    when 'changes' then 'Տնօրենը ուղղումներ է խնդրում ✏️' else 'Տնօրենը տեղեկացավ ձեր խնդրի մասին' end,
    coalesce(nullif(left(trim(p_note), 120), ''), left(coalesce(a.body, 'Դիմում'), 100)), null);
  return jsonb_build_object('ok', true);
end $$;

-- сообщение в переписке (обе стороны), можно с файлами и голосом
create or replace function public.appeal_say(p_id uuid, p_body text default null, p_voice text default null, p_files jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.appeals; s public.staff; role text; uid uuid := auth.uid(); e text; n int;
begin
  select * into a from public.appeals where id = p_id for update;
  if a.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then role := 'admin';
  else
    s := public._staff();
    if a.staff_id <> s.id then return jsonb_build_object('error', 'FORBIDDEN'); end if;
    role := 'worker';
  end if;
  n := jsonb_array_length(coalesce(p_files, '[]'::jsonb));
  if coalesce(trim(p_body), '') = '' and p_voice is null and n = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  if n > 10 then return jsonb_build_object('error', 'TOO_MANY_FILES'); end if;
  e := public._own_upload(p_voice); if e is not null then return jsonb_build_object('error', e); end if;
  if coalesce(trim(p_body), '') <> '' then perform public._appeal_log(a.id, uid, role, 'text', null, left(trim(p_body), 1000), null); end if;
  if p_voice is not null then perform public._appeal_log(a.id, uid, role, 'voice', null, null, p_voice); end if;
  e := public._appeal_files(a.id, uid, role, p_files);
  if e is not null then raise exception '%', e; end if;
  if role = 'worker' then
    -- директор просил правки, работник прислал исправленное — снова ждёт решения
    if a.status = 'changes' then
      update public.appeals set status = 'new', last_reminded_at = now() where id = a.id;
      perform public._appeal_log(a.id, uid, 'worker', 'event', 'resubmitted', null, null);
    end if;
    perform public._notify(null, true, 'Обращение: ответ сотрудника 💬',
      a.staff_name || ': ' || coalesce(nullif(left(trim(p_body), 120), ''), case when n > 0 then 'вложения: ' || n else 'голосовое' end), null);
  else
    perform public._notify(a.staff_id, false, 'Տնօրենի պատասխանը 💬',
      coalesce(nullif(left(trim(p_body), 120), ''), case when n > 0 then 'ֆայլ' else 'ձայնային հաղորդագրություն' end), null);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- напоминание директору: нерешённые обращения — раз в 3 часа
create or replace function public.appeal_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select * from public.appeals
            where status in ('new','seen') and coalesce(last_reminded_at, created_at) < now() - interval '3 hours'
  loop
    perform public._notify(null, true,
      case when r.kind = 'approve' then 'Напоминание: ждёт согласования ⏰' else 'Напоминание: проблема от сотрудника ⏰' end,
      r.staff_name || ': ' || left(coalesce(r.body, 'вложения'), 100), null);
    perform public._appeal_log(r.id, null, 'system', 'event', 'reminder', null, null);
    update public.appeals set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public._own_upload, public._appeal_log, public._appeal_files, public.appeal_reminders from public, anon, authenticated;
revoke all on function public.appeal_create, public.appeal_seen, public.appeal_decide, public.appeal_say from public, anon;
grant execute on function public.appeal_create, public.appeal_seen, public.appeal_decide, public.appeal_say to authenticated;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'appeal-reminders';
    perform cron.schedule('appeal-reminders', '5 * * * *', 'select public.appeal_reminders()');
  end if;
end $$;

-- живое обновление админки
do $$ begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appeals') then
    alter publication supabase_realtime add table public.appeals;
  end if;
end $$;
