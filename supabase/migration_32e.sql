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
revoke all on function public.place_msg_reply(uuid, uuid, uuid) from public, anon;
grant execute on function public.place_msg_reply(uuid, uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
