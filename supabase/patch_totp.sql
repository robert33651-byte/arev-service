alter table public.staff add column if not exists cash_last_act timestamptz;
do $$ declare r record; begin for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('_has_totp','_cash_guard','cash_pin_state','cash_set_pin','cash_unlock','cash_unlock_totp','cash_totp_reset') loop execute 'drop function '||r.sig||' cascade'; end loop; end $$;
create function public._has_totp(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from auth.mfa_factors f where f.user_id = p_uid and f.factor_type::text = 'totp' and f.status::text = 'verified')
$$;

create function public._cash_guard(s public.staff, p_device text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_device = 'web' then
    if not s.web_access then return 'WEB_NOT_ALLOWED'; end if;
    -- кассир на компьютере: нужен разблокированный сеанс (кассовый PIN); действие продлевает его на 15 минут
    if s.is_cashier then
      if s.cash_pin_hash is null then return 'NO_PIN'; end if;
      if s.cash_unlock_until is null or s.cash_unlock_until < now() then return 'LOCKED'; end if;
      update public.staff set cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
    end if;
    return null;
  end if;
  return public._guard(s, p_device, false);
end $$;

create function public.cash_pin_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; tt boolean; un boolean;
begin
  s := public._staff();
  tt := public._has_totp(s.id);
  un := s.cash_unlock_until is not null and s.cash_unlock_until > now();
  return jsonb_build_object('set', s.cash_pin_hash is not null,
    'unlocked', un,
    'totp', tt,
    -- больше часа без действий: PIN не подходит, нужен код из Google Authenticator
    'need_totp', tt and not un and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour'),
    'locked_until', case when s.cash_pin_locked_until > now() then s.cash_pin_locked_until end);
end $$;

create function public.cash_set_pin(p_pin text, p_old text default null) returns jsonb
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
         cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create function public.cash_unlock(p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; fails int;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if s.cash_pin_locked_until > now() then return jsonb_build_object('error', 'PIN_LOCKED', 'until', s.cash_pin_locked_until); end if;
  if public._has_totp(s.id) and (s.cash_last_act is null or s.cash_last_act < now() - interval '1 hour') then
    return jsonb_build_object('error', 'NEED_TOTP');
  end if;
  if split_part(s.cash_pin_hash, '$', 2) = public._cash_pin_hash(split_part(s.cash_pin_hash, '$', 1), coalesce(p_pin, '')) then
    update public.staff set cash_pin_fails = 0, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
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

create function public.cash_unlock_totp() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; ts bigint;
begin
  s := public._staff();
  if not s.is_cashier or not s.web_access then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if s.cash_pin_hash is null then return jsonb_build_object('error', 'NO_PIN'); end if;
  if not public._has_totp(s.id) then return jsonb_build_object('error', 'NO_TOTP'); end if;
  if coalesce(auth.jwt()->>'aal', '') <> 'aal2' then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  select max((a->>'timestamp')::bigint) into ts from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a where a->>'method' = 'totp';
  if ts is null or ts < extract(epoch from now())::bigint - 180 then return jsonb_build_object('error', 'TOTP_REQUIRED'); end if;
  update public.staff set cash_pin_fails = 0, cash_pin_locked_until = null, cash_unlock_until = now() + interval '15 minutes', cash_last_act = now() where id = s.id;
  return jsonb_build_object('ok', true);
end $$;

create function public.cash_totp_reset(p_staff uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  delete from auth.mfa_factors where user_id = p_staff;
  update public.staff set cash_unlock_until = null where id = p_staff;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._has_totp(uuid), public._cash_guard(public.staff,text), public.cash_pin_state(), public.cash_set_pin(text,text), public.cash_unlock(text), public.cash_unlock_totp(), public.cash_totp_reset(uuid) from public, anon;
revoke all on function public._has_totp(uuid), public._cash_guard(public.staff,text) from authenticated;
grant execute on function public.cash_pin_state(), public.cash_set_pin(text,text), public.cash_unlock(text), public.cash_unlock_totp(), public.cash_totp_reset(uuid) to authenticated;
