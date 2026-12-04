-- Офисный сотрудник нажал «Выполнено» на компьютере → задача уходит директору на проверку
-- (раньше сразу становилась выполненной и директор её не видел в «На проверке»).
-- Можно запускать повторно.
create or replace function public.web_task_done(p_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks; nt text;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if not s.web_access then return jsonb_build_object('error', 'WEB_NOT_ALLOWED'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  update public.tasks set status = 'report', report_at = now(), done_at = now(), done_note = nt
   where id = p_id and (staff_id = s.id or staff2_id = s.id) and status = 'new' returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if nt is not null then perform public._log(r.id, s.id, 'staff', 'text', null, nt, null); end if;
  perform public._notify(null, true, 'Առաջադրանքը կատարված է, սպասում է ստուգման', s.name || '՝ ' || r.title, r.id);
  return to_jsonb(r);
end $$;
notify pgrst, 'reload schema';
