-- Касса даёт задание работнику: что сделать, контакт, адрес, место на карте, срок. Работник сразу получает уведомление
-- и видит задание в «Задачах»; директор видит в админке, что задание дала касса. Можно запускать повторно.
alter table public.tasks add column if not exists by_name text;   -- кто дал задание (имя кассира)
alter table public.tasks add column if not exists origin text;    -- cashier: задание из кассы

create or replace function public.task_add_cashier(p_staff uuid, p_title text, p_note text default null, p_due date default null,
  p_priority text default 'normal', p_lat double precision default null, p_lng double precision default null,
  p_contact text default null, p_phone text default null, p_address text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; st public.staff; r public.tasks; ttl text; nt text; c text; ph text; ad text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  ttl := nullif(left(trim(coalesce(p_title, '')), 300), '');
  if ttl is null then return jsonb_build_object('error', 'NEED_TITLE'); end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  if p_due is not null and p_due < (now() at time zone 'Asia/Yerevan')::date then return jsonb_build_object('error', 'BAD_DUE'); end if;
  c := nullif(left(trim(coalesce(p_contact, '')), 120), ''); ph := nullif(left(trim(coalesce(p_phone, '')), 40), ''); ad := nullif(left(trim(coalesce(p_address, '')), 300), '');
  nt := nullif(concat_ws(E'\n', case when c is not null or ph is not null then '👤 ' || concat_ws(' · ', c, ph) end, case when ad is not null then '📍 ' || ad end,
                         nullif(left(trim(coalesce(p_note, '')), 1500), '')), '');
  insert into public.tasks(staff_id, title, note, due, priority, created_by, lat, lng, by_name, origin)
  values (st.id, ttl, nt, p_due, case when p_priority in ('important', 'urgent') then p_priority else 'normal' end, auth.uid(), p_lat, p_lng, who, 'cashier')
  returning * into r;     -- уведомление работнику и запись в хронологию делает триггер _tasks_audit
  perform public._notify(null, true, 'Առաջադրանք դրամարկղից', who || ' → ' || st.name || '՝ ' || ttl || coalesce(' · մինչև ' || to_char(p_due, 'DD.MM'), ''), r.id);
  return jsonb_build_object('id', r.id);
end $$;

-- задания, которые дала касса (кассир не видит чужие задачи напрямую)
create or replace function public.tasks_given() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public._is_cashier()) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'created_at') desc) from (
    select jsonb_build_object('id', t.id, 'title', t.title, 'note', t.note, 'due', t.due, 'priority', t.priority, 'status', t.status,
             'created_at', t.created_at, 'seen_at', t.seen_at, 'report_at', t.report_at, 'done_at', t.done_at, 'done_note', t.done_note,
             'by_name', t.by_name, 'staff_name', s.name, 'has_point', t.lat is not null) x
      from public.tasks t join public.staff s on s.id = t.staff_id
     where t.origin = 'cashier' and t.created_at > now() - interval '45 days'
     order by t.created_at desc limit 200) q), '[]'::jsonb);
end $$;

create or replace function public.task_cancel_cashier(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into t from public.tasks where id = p_id and origin = 'cashier' for update;
  if t.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if t.status <> 'new' then return jsonb_build_object('error', 'WRONG_STATUS'); end if;
  update public.tasks set status = 'cancelled' where id = p_id;   -- работнику уходит «Задача отменена» (триггер)
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text), public.tasks_given(), public.task_cancel_cashier(uuid) from public, anon;
grant execute on function public.task_add_cashier(uuid, text, text, date, text, double precision, double precision, text, text, text), public.tasks_given(), public.task_cancel_cashier(uuid) to authenticated;
notify pgrst, 'reload schema';
