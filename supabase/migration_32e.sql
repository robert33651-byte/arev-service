-- 32e: ответ на конкретное сообщение в ленте объекта (как в мессенджерах).
-- Новая колонка и новая функция; place_msg_send и place_photo_add не меняются. Можно запускать повторно.
alter table public.place_msgs add column if not exists reply_to uuid;

-- Приложение сначала отправляет сообщение как обычно, затем сообщает, на что это был ответ.
-- Своё сообщение узнаётся по client_id (случайный номер, известный только отправителю); только в том же объекте, один раз, в течение 2 часов.
create or replace function public.place_msg_reply(p_place uuid, p_client uuid, p_to uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public._place_member(p_place) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_client is null or p_to is null then return jsonb_build_object('error', 'BAD_REF'); end if;
  if not exists(select 1 from public.place_msgs where id = p_to and place_id = p_place and kind <> 'sys') then return jsonb_build_object('error', 'BAD_REF'); end if;
  update public.place_msgs set reply_to = p_to
   where place_id = p_place and client_id = p_client and id <> p_to and reply_to is null and at > now() - interval '2 hours';
  return jsonb_build_object('ok', found);
end $$;

-- Директор удаляет из ленты любое ошибочно загруженное сообщение, фото или файл (у работника остаётся прежнее правило:
-- только своё и только пока стадия не сменилась). В ленте остаётся строка, кто и что удалил. place_msg_delete не меняется.
create or replace function public.place_msg_delete_admin(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.place_msgs; what text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into m from public.place_msgs where id = p_id for update;
  if m.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if m.kind not in ('text','photo','file','voice') or m.role = 'system' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  what := case m.kind when 'photo' then 'լուսանկարը' when 'file' then 'ֆայլը' when 'voice' then 'ձայնային հաղորդագրությունը' else 'հաղորդագրությունը' end;
  if m.path is not null and m.staff_id is not null then delete from public.work_photos where path = m.path and staff_id = m.staff_id; end if;
  update public.place_msgs set reply_to = null where reply_to = m.id;
  delete from public.place_msgs where id = m.id;
  perform public._place_sys(m.place_id, 'Տնօրենը ջնջեց ' || what || coalesce(' · ' || nullif(m.by_name, ''), ''), 'Տնօրեն', m.stage);
  return jsonb_build_object('ok', true, 'path', m.path);
end $$;
revoke all on function public.place_msg_delete_admin(uuid) from public, anon;
grant execute on function public.place_msg_delete_admin(uuid) to authenticated;
revoke all on function public.place_msg_reply(uuid, uuid, uuid) from public, anon;
grant execute on function public.place_msg_reply(uuid, uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
