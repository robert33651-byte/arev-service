-- 32d: директор прикладывает к заданию документ (не только фото): новая функция, task_reply не меняется.
-- Запись в хронологии такая же, как у работника (task_post_file): kind 'file', имя файла в code, подпись в body.
-- Можно запускать повторно.
create or replace function public.task_reply_file(p_id uuid, p_path text, p_name text, p_body text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; e text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'NOT_ADMIN'); end if;
  select * into t from public.tasks where id = p_id;
  if t.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_path is null or coalesce(trim(p_name), '') = '' then return jsonb_build_object('error', 'NEED_FILE'); end if;
  e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
  perform public._log(t.id, auth.uid(), 'admin', 'file', left(trim(p_name), 200), nullif(trim(p_body), ''), p_path);
  perform public._notify(t.staff_id, false, 'Файл по задаче 📎', t.title, t.id);
  if t.staff2_id is not null then perform public._notify(t.staff2_id, false, 'Файл по задаче 📎', t.title, t.id); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.task_reply_file(uuid, text, text, text) from public, anon;
grant execute on function public.task_reply_file(uuid, text, text, text) to authenticated;
notify pgrst, 'reload schema';
