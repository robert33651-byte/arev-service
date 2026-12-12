-- НЕ ПРИМЕНЕНО к рабочей базе (12.12): ждёт согласия директора.
-- Касса на компьютере: открытие привязано к конкретному входу (сеансу браузера), а не к человеку.
-- Раньше «касса открыта» хранилось у сотрудника: пока Тамара работала на своём компьютере,
-- касса без всякого кода открывалась в любом другом браузере/устройстве, где выполнен её вход.
alter table public.staff add column if not exists cash_unlock_sid text;
alter table public.staff add column if not exists cash_totp_sid text;

create or replace function public._cash_sid() returns text
language sql stable as $$ select nullif(auth.jwt()->>'session_id', '') $$;

-- чтобы не прерывать работу кассира прямо сейчас: открытым остаётся тот вход, где был введён код Google Authenticator
update public.staff s set cash_unlock_sid = x.sid, cash_totp_sid = x.sid
  from (select distinct on (user_id) user_id, id::text as sid from auth.sessions where aal::text = 'aal2' order by user_id, updated_at desc nulls last) x
 where x.user_id = s.id and s.is_cashier and s.cash_unlock_sid is null;

create or replace function public._cash_guard(s public.staff, p_device text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_device = 'web' then
    if not s.web_access then return 'WEB_NOT_ALLOWED'; end if;
    -- кассир на компьютере: нужен разблокированный сеанс (кассовый PIN) именно в этом входе; действие продлевает его на 15 минут
    if s.is_cashier then
      if s.cash_pin_hash is null then return 'NO_PIN'; end if;
      if s.cash_unlock_until is null or s.cash_unlock_until < now() then return 'LOCKED'; end if;
      if s.cash_unlock_sid is null or s.cash_unlock_sid is distinct from public._cash_sid() then return 'LOCKED'; end if;
      update public.staff set cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
    end if;
    return null;
  end if;
  return public._guard(s, p_device, false);
end $$;

create or replace function public.cash_pin_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; tt boolean; un boolean; sid text;
begin
  s := public._staff();
  sid := public._cash_sid();
  tt := public._has_totp(s.id);
  un := s.cash_unlock_until is not null and s.cash_unlock_until > now() and s.cash_unlock_sid is not null and s.cash_unlock_sid = sid;
  return jsonb_build_object('set', s.cash_pin_hash is not null,
    'unlocked', un,
    'totp', tt,
    -- больше часа без действий или новый вход (другой браузер/устройство): PIN не подходит, нужен код из Google Authenticator
    'need_totp', tt and not un and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour' or s.cash_totp_sid is distinct from sid),
    'locked_until', case when s.cash_pin_locked_until > now() then s.cash_pin_locked_until end);
end $$;

create or replace function public.cash_set_pin(p_pin text, p_old text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; salt text;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('error', 'BAD_PIN_FORMAT'); end if;
  if s.cash_pin_hash is not null then
    if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
    if p_old is null or split_part(s.cash_pin_hash, '$', 2) <> public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), p_old) then
      return jsonb_build_object('error', 'PIN_WRONG');
    end if;
  end if;
  salt := replace(gen_random_uuid()::text, '-', '');
  update public.staff set cash_pin_hash = salt || '$' || public._cash_pin_hash(salt, p_pin), cash_pin_fails = 0,
         cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now(),
         cash_unlock_sid = public._cash_sid() where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cash_unlock(p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; fails int; sid text;
begin
  s := public._staff();
  sid := public._cash_sid();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if sid is null then return jsonb_build_object('error', 'LOCKED'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
  if public._has_totp(s.id) and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour' or s.cash_totp_sid is distinct from sid) then
    return jsonb_build_object('error', 'NEED_TOTP');
  end if;
  if split_part(s.cash_pin_hash, '$', 2) = public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), coalesce(p_pin, '')) then
    update public.staff set cash_pin_fails = 0, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now(), cash_unlock_sid = sid where id = s.id;
    return jsonb_build_object('ok', true);
  end if;
  fails := s.cash_pin_fails + 1;
  if fails >= 5 then
    update public.staff set cash_pin_fails = 0, cash_pin_locked_until = now() + interval '15 minutes', cash_unlock_until = null where id = s.id;
    insert into public.alerts(staff_id, level, kind, message)
    values (s.id, 'bad', 'cash', 'Кассовый PIN введён неверно 5 раз подряд (' || s.name || '). Касса на компьютере заблокирована на 15 минут.');
    return jsonb_build_object('error', 'PIN_LOCKED', 'until', now() + interval '15 minutes');
  end if;
  update public.staff set cash_pin_fails = fails where id = s.id;
  return jsonb_build_object('error', 'PIN_WRONG', 'left', 5 - fails);
end $$;

create or replace function public.cash_lock() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  -- закрыть кассу может только тот вход, в котором она открыта (чужая вкладка не выбьет работающего кассира)
  update public.staff set cash_unlock_until = null
   where id = auth.uid() and (cash_unlock_sid is null or cash_unlock_sid is not distinct from public._cash_sid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cash_unlock_totp() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; ts bigint; sid text;
begin
  s := public._staff();
  sid := public._cash_sid();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if sid is null then return jsonb_build_object('error', 'LOCKED'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if not public._has_totp(s.id) then return jsonb_build_object('error', 'NO_TOTP'); end if;
  if coalesce(auth.jwt()->>'aal', '') <> 'aal2' then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  select max((a->>'timestamp')::bigint) into ts from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a where a->>'method' = 'totp';
  if ts is null or ts < extract(epoch from now())::bigint - 180 then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  update public.staff set cash_pin_fails = 0, cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now(),
         cash_unlock_sid = sid, cash_totp_sid = sid where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cash_touch() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff
     set cash_unlock_until = least(now() + interval '15 minutes', cash_last_act + interval '75 minutes')
   where id = auth.uid() and status = 'approved' and is_cashier and web_access
     and cash_unlock_until is not null and cash_unlock_until > now()
     and cash_unlock_sid is not null and cash_unlock_sid is not distinct from public._cash_sid()
     and cash_last_act is not null and cash_last_act > now() - interval '60 minutes';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;

revoke all on function public._cash_sid() from public, anon;
grant execute on function public._cash_sid() to authenticated;
notify pgrst, 'reload schema';
