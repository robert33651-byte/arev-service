-- migration_31m: «удалить у всех» — автор удаляет своё фото / файл / голосовое / текст из ленты объекта, пока стадия не закрыта.
-- Строка удаляется совсем (директор её не видит), в ленте остаётся служебная строка «… ջնջեց …».
-- Файл в хранилище перестаёт быть доступен кому-либо (доступ даётся только по строке ленты).
create or replace function public.place_msg_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.place_msgs; x public.places; what text;
begin
  select * into m from public.place_msgs where id = p_id for update;
  if m.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if m.staff_id is distinct from auth.uid() or m.role = 'system' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into x from public.places where id = m.place_id;
  -- стадия сообщения уже пройдена или закрыта — удалять нельзя
  if m.stage is distinct from x.stage or coalesce(x.stage_done, false) then return jsonb_build_object('error', 'STAGE_CLOSED'); end if;
  what := case m.kind when 'photo' then 'լուսանկարը' when 'file' then 'ֆայլը' when 'voice' then 'ձայնային հաղորդագրությունը' else 'հաղորդագրությունը' end;
  if m.path is not null then delete from public.work_photos where path = m.path and staff_id = m.staff_id; end if;
  delete from public.place_msgs where id = m.id;
  perform public._place_sys(m.place_id, m.by_name || '-ը ջնջեց ' || what, m.by_name, m.stage);
  return jsonb_build_object('ok', true, 'path', m.path);
end $$;
revoke all on function public.place_msg_delete(uuid) from public, anon;
grant execute on function public.place_msg_delete(uuid) to authenticated;
notify pgrst, 'reload schema';
