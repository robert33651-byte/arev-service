-- Чек (фото) к запросу денег с компьютера или к уже созданному запросу; продление открытой кассы, пока кассир работает на странице.
-- Только добавления. Можно запускать повторно.
create or replace function public.req_attach(p_id uuid, p_path text, p_name text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.cash_requests; e text; role text; uid uuid := auth.uid();
begin
  select * into r from public.cash_requests where id = p_id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then role := 'admin';
  else
    s := public._staff();
    if s.is_cashier then
      role := 'cashier';
      e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    elsif r.requester_id = s.id then role := 'worker';
    else return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  if r.status in ('cancelled','rejected') then return jsonb_build_object('error', 'REQ_CLOSED'); end if;
  if p_path is null or p_path not like uid::text || '/%' then return jsonb_build_object('error', 'BAD_PATH'); end if;
  if (select count(*) from public.cash_request_log where request_id = r.id and kind = 'photo') >= 20 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  perform public._req_log(r.id, uid, role, 'photo', null, nullif(left(trim(coalesce(p_name, '')), 120), ''), p_path);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.req_attach(uuid, text, text, text) from public, anon;
grant execute on function public.req_attach(uuid, text, text, text) to authenticated;

-- Касса уже открыта и кассир работает на странице: продлить. Закрытую кассу не открывает.
-- Продление возможно не дольше часа после последнего настоящего действия (сохранение, ввод PIN или кода): cash_last_act здесь НЕ обновляется,
-- поэтому оставленная открытой страница закрывается сама, а следующий вход требует код из Google Authenticator.
create or replace function public.cash_touch() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff
     set cash_unlock_until = least(now() + interval '15 minutes', cash_last_act + interval '75 minutes')
   where id = auth.uid() and status = 'approved' and is_cashier and web_access
     and cash_unlock_until is not null and cash_unlock_until > now()
     and cash_last_act is not null and cash_last_act > now() - interval '60 minutes';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;
revoke all on function public.cash_touch() from public, anon;
grant execute on function public.cash_touch() to authenticated;
notify pgrst, 'reload schema';
