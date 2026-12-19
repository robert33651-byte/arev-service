-- Задачи, которые сотрудник поставил себе сам (by_self): «Выполнено» закрывает задачу сразу, без проверки директором и без мгновенных
-- уведомлений ему. Задача остаётся в журнале и в странице человека (done, событие «done»). Напоминания исполнителю не меняются.
-- Для остальных задач (поручения директора, регулярные) всё работает как раньше. Можно запускать повторно.

create or replace function public._tasks_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); v_role text := case when public.is_admin() then 'admin' when auth.uid() is null then 'system' else 'staff' end;
        names text; sname text;
begin
  if tg_op = 'INSERT' then
    perform public._log(new.id, coalesce(new.created_by, who), v_role, 'event',
                        case when new.self_added then 'self_added' else 'created' end, new.title, null);
    if new.self_added then
      perform public._notify(null, true, 'Сотрудник добавил себе задачу',
                             public._actor_name(new.staff_id) || ': ' || new.title, new.id);
    else
      perform public._notify(new.staff_id, false, 'Новая задача', new.title, new.id);
      if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Новая задача', new.title, new.id); end if;
    end if;
    return new;
  end if;

  -- смена исполнителей
  if new.staff_id is distinct from old.staff_id or new.staff2_id is distinct from old.staff2_id then
    names := public._actor_name(new.staff_id) || case when new.staff2_id is not null then ' + ' || public._actor_name(new.staff2_id) else '' end;
    perform public._log(new.id, who, v_role, 'event', 'assigned', names, null);
    if new.staff_id is distinct from old.staff_id then perform public._notify(new.staff_id, false, 'Вам назначена задача', new.title, new.id); end if;
    if new.staff2_id is not null and new.staff2_id is distinct from old.staff2_id then
      perform public._notify(new.staff2_id, false, 'Вам назначена задача', new.title, new.id);
    end if;
  end if;

  -- смена статуса
  if new.status is distinct from old.status then
    if new.status = 'done' and v_role = 'staff' and coalesce(new.by_self, false) then
      -- своя задача, выполнена самим сотрудником: только запись в журнале, директору ничего не уходит
      perform public._log(new.id, who, v_role, 'event', 'done', new.status, null);
    elsif new.status = 'done' and v_role = 'staff' then
      -- выполнено самим сотрудником по GPS-задаче (старый поток complete_task)
      perform public._log(new.id, who, v_role, 'event', 'done_field', new.status, null);
      perform public._notify(null, true, 'Выполнено на месте ✅', public._actor_name(new.staff_id) || ': ' || new.title, new.id);
    else
      perform public._log(new.id, who, v_role, 'event',
        case new.status when 'report' then 'reported' when 'done' then 'confirmed'
                        when 'new' then 'reopened' else 'status' end, new.status, null);
      if new.status = 'done' then
        perform public._notify(new.staff_id, false, 'Задача принята ✅', new.title, new.id);
        if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Задача принята ✅', new.title, new.id); end if;
      elsif new.status = 'new' and old.status in ('report','done') then
        perform public._notify(new.staff_id, false, 'Задача возвращена в работу', new.title, new.id);
        if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Задача возвращена в работу', new.title, new.id); end if;
      elsif new.status = 'cancelled' then
        perform public._notify(new.staff_id, false, 'Задача отменена', new.title, new.id);
      end if;
    end if;
  end if;

  -- срок или приоритет
  if (new.due is distinct from old.due or new.priority is distinct from old.priority) and new.status = 'new' then
    perform public._log(new.id, who, v_role, 'event', 'due_changed',
                        coalesce(to_char(new.due, 'DD.MM.YYYY'), 'без срока') || ' · ' || new.priority, null);
    perform public._notify(new.staff_id, false, 'Изменён срок или приоритет', new.title, new.id);
    if new.staff2_id is not null then perform public._notify(new.staff2_id, false, 'Изменён срок или приоритет', new.title, new.id); end if;
  end if;
  return new;
end $$;

create or replace function public.web_task_done(p_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks; nt text;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  -- своя задача (поставил себе сам): сразу «выполнена», без проверки директором
  update public.tasks set status = 'done', done_at = now(), done_note = nt
   where id = p_id and (staff_id = s.id or staff2_id = s.id) and status = 'new' and coalesce(by_self, false) returning * into r;
  if r.id is not null then
    if nt is not null then perform public._log(r.id, s.id, 'staff', 'text', null, nt, null); end if;
    return to_jsonb(r);
  end if;
  update public.tasks set status = 'report', report_at = now(), done_at = now(), done_note = nt
   where id = p_id and (staff_id = s.id or staff2_id = s.id) and status = 'new' returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if nt is not null then perform public._log(r.id, s.id, 'staff', 'text', null, nt, null); end if;
  perform public._notify(null, true, 'Առաջադրանքը կատարված է, սպասում է ստուգման', s.name || '՝ ' || r.title, r.id);
  return to_jsonb(r);
end $$;

create or replace function public.task_post(p_id uuid, p_kind text, p_body text default null, p_path text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff; e text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if p_kind not in ('text','voice','photo') then return jsonb_build_object('error','WRONG_KIND'); end if;
  if t.status in ('done','cancelled') or t.archived_at is not null then return jsonb_build_object('error','TASK_CLOSED'); end if;
  if p_kind = 'text' and coalesce(trim(p_body),'') = '' then return jsonb_build_object('error','EMPTY'); end if;
  if p_kind <> 'text' then
    if p_path is null then return jsonb_build_object('error','NEED_FILE'); end if;
    e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  perform public._log(t.id, s.id, 'staff', p_kind, null, nullif(trim(p_body),''), p_path);
  if coalesce(t.by_self, false) then return jsonb_build_object('ok', true); end if;   -- своя задача: записи в журнале достаточно, «вопроса» директору нет
  if t.disc_status <> 'open' then
    update public.tasks set disc_status = 'open' where id = t.id;
    perform public._log(t.id, s.id, 'staff', 'event', 'disc_open', null, null);
  end if;
  perform public._notify(null, true, 'Вопрос по задаче 💬', s.name || ': ' || t.title, t.id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.task_post_file(p_id uuid, p_path text, p_name text, p_body text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; s public.staff; e text;
begin
  s := public._staff();
  t := public._task_member(p_id);
  if t.status in ('done','cancelled') or t.archived_at is not null then return jsonb_build_object('error','TASK_CLOSED'); end if;
  if p_path is null or coalesce(trim(p_name),'') = '' then return jsonb_build_object('error','NEED_FILE'); end if;
  e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
  perform public._log(t.id, s.id, 'staff', 'file', left(trim(p_name), 200), nullif(trim(p_body),''), p_path);
  if coalesce(t.by_self, false) then return jsonb_build_object('ok', true); end if;   -- своя задача: файл в журнале, директору не шлём
  if t.disc_status <> 'open' then
    update public.tasks set disc_status = 'open' where id = t.id;
    perform public._log(t.id, s.id, 'staff', 'event', 'disc_open', null, null);
  end if;
  perform public._notify(null, true, 'Файл по задаче 📎', s.name || ': ' || t.title, t.id);
  return jsonb_build_object('ok', true);
end $$;

notify pgrst, 'reload schema';
