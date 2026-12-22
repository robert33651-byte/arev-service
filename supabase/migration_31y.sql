-- 31y: писать в переписку клиента (заметка, фото, файл) может любой подтверждённый сотрудник.
-- Передать, отложить и закрыть клиента по-прежнему может только ответственный. Можно запускать повторно.
CREATE OR REPLACE FUNCTION public.lead_note(p_id uuid, p_text text, p_photos jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.leads; who text; role text; fl jsonb; t text;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  elsif r.found_by = auth.uid() then who := coalesce(r.found_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  elsif r.holder_id = auth.uid() then who := coalesce(r.holder_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  else   -- 31y: заметку по клиенту может оставить любой подтверждённый сотрудник (цены он по-прежнему не видит)
    select name into who from public.staff where id = auth.uid() and status = 'approved';
    if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
    role := 'worker';
  end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  t := nullif(left(trim(coalesce(p_text, '')), 1000), '');
  fl := public._lead_files(p_photos, who);
  if t is null and jsonb_array_length(fl) = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  update public.leads set photos = photos || fl where id = p_id;
  -- сообщение чата заявки: текст и его файлы лежат вместе, чтобы лента показывала их как в объекте
  update public.leads set log = log || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', who, 'role', role, 'uid', auth.uid(), 'msg', true,
         'text', coalesce(t, '') || case when jsonb_array_length(fl) > 0 then case when t is null then '' else ' · ' end || '📎 ×' || jsonb_array_length(fl) else '' end,
         'body', t, 'files', case when jsonb_array_length(fl) > 0 then fl end))) where id = p_id;
  if role = 'worker' then
    perform public._notify_cashiers('Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''));
    perform public._notify(null, true, 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), null);
  else
    if coalesce(r.holder_id, r.staff_id) is not null and coalesce(r.holder_id, r.staff_id) is distinct from auth.uid() then
      perform public._notify_l(coalesce(r.holder_id, r.staff_id), 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), 'lead:' || r.id);
    end if;
    if role = 'admin' then perform public._notify_cashiers('Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), '')); end if;
    if role = 'cashier' then perform public._notify(null, true, 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), null); end if;
  end if;
  return jsonb_build_object('ok', true);
end $function$;
