-- 32s: офисный сотрудник работает с компьютера так же, как с телефона (запись 817).
-- 1) _guard: p_device = 'web' разрешён офисным с отметкой «вход с компьютера»; телефон при этом НЕ привязывается к «web»
--    и прежняя привязка телефона не мешает. Кассиру по-прежнему нужен открытый кассовый PIN. Полевым работникам — отказ.
-- 2) my_notices: свои уведомления (те же, что уходят на телефон) — для показа на открытой странице.
-- Данные не меняются. Тело _guard для телефонов прежнее.
create or replace function public._guard(s public.staff, p_device text, p_mocked boolean)
returns text language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_device = 'web' then
    if s.is_cashier then return public._cash_guard(s, 'web'); end if;
    if s.kind is distinct from 'office' or not coalesce(s.web_access, false) then return 'WEB_NOT_ALLOWED'; end if;
    return null;
  end if;
  -- после сброса привязки админом сотрудник привязывается к телефону при первом действии
  if s.device_id is null and p_device is not null then
    update public.staff set device_id = p_device where id = s.id;
  elsif s.device_id is not null and (p_device is null or s.device_id <> p_device) then
    -- пустой номер телефона тоже отказ: иначе привязку можно обойти, вызвав функцию напрямую
    insert into public.alerts(staff_id, kind, message) values (s.id, 'device', 'Попытка действия с другого телефона');
    return 'OTHER_DEVICE';
  end if;
  if coalesce(p_mocked, false) then
    insert into public.alerts(staff_id, kind, message) values (s.id, 'mock', 'Попытка отметки с подменой местоположения');
    return 'MOCK_LOCATION';
  end if;
  return null;
end $function$;

-- Свои уведомления новее p_after (номер строки); без p_after — последние 20 за трое суток.
create or replace function public.my_notices(p_after bigint default null)
returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.id), '[]'::jsonb) from (
    select n.id, n.created_at as at, n.title, n.body, n.link, n.task_id
      from public.notify_queue n
     where n.to_staff = auth.uid() and n.created_at > now() - interval '3 days'
       and (p_after is null or n.id > p_after)
       and exists(select 1 from public.staff s where s.id = auth.uid() and s.status = 'approved')
     order by n.id desc limit 20) q
$function$;
revoke all on function public.my_notices(bigint) from public, anon;
grant execute on function public.my_notices(bigint) to authenticated;
revoke all on function public._guard(public.staff, text, boolean) from public, anon, authenticated;
