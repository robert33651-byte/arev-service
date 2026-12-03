do $$ declare r record; begin for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('_cash_bal','_cash_box') loop execute 'drop function '||r.sig||' cascade'; end loop; end $$;
create function public._cash_box() returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when kind = 'topup' then amount else -amount end), 0)
    from public.cash_ledger where voided_at is null
$$;
-- остаток кассы: вычет происходит в момент одобрения директором, поэтому из денег в ящике вычитаем одобренные, но ещё не выданные запросы
create function public._cash_bal() returns bigint language plpgsql stable security definer set search_path = public as $$
declare r bigint := 0;
begin
  if to_regclass('public.cash_requests') is not null then
    execute 'select coalesce(sum(coalesce(amount_approved, amount_asked)), 0) from public.cash_requests where status = ''approved''' into r;
  end if;
  return public._cash_box() - coalesce(r, 0);
end $$;
revoke all on function public._cash_bal(), public._cash_box() from public, anon, authenticated;
do $$ declare r record; begin for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('cash_issue') loop execute 'drop function '||r.sig||' cascade'; end loop; end $$;
create function public.cash_issue(p_staff uuid, p_amount int, p_purpose text, p_note text, p_task uuid, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.staff; e text; row public.cash_ledger; bal bigint;
begin
  s := public._staff();
  if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  -- кассир не выдаёт деньги сам: только по запросу, который одобрил директор (req_issue ставит этот признак)
  if coalesce(current_setting('arev.req_issue', true), '') <> '1' then return jsonb_build_object('error', 'NEED_APPROVAL'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_purpose), '') = '' then return jsonb_build_object('error', 'NEED_PURPOSE'); end if;
  bal := public._cash_box();   -- для предупреждения «выдача больше остатка» сравниваем с деньгами в ящике
  if p_staff is null then
    -- расход на нужды офиса: получателя нет, подтверждать некому, запись сразу считается выданной
    insert into public.cash_ledger(kind, amount, staff_id, staff_name, cashier_id, by_name, purpose, note, task_id, status, confirmed_at)
    values ('issue', p_amount, null, 'Офис', s.id, s.name, left(trim(p_purpose), 200), nullif(left(trim(coalesce(p_note, '')), 300), ''), p_task, 'confirmed', now())
    returning * into row;
    if p_amount > bal then
      insert into public.alerts(staff_id, level, kind, message)
      values (s.id, 'warn', 'cash', 'Выдача ' || p_amount || ' ֏ больше остатка кассы (' || bal || ' ֏). Пополнение кассы не внесено?');
    end if;
    return to_jsonb(row);
  end if;
  select * into r from public.staff where id = p_staff and status = 'approved';
  if r.id is null or r.id = s.id then return jsonb_build_object('error', 'BAD_RECIPIENT'); end if;
  insert into public.cash_ledger(kind, amount, staff_id, staff_name, cashier_id, by_name, purpose, note, task_id, status)
  values ('issue', p_amount, r.id, r.name, s.id, s.name, left(trim(p_purpose), 200), nullif(left(trim(coalesce(p_note, '')), 300), ''), p_task, 'pending')
  returning * into row;
  if p_amount > bal then
    insert into public.alerts(staff_id, level, kind, message)
    values (s.id, 'warn', 'cash', 'Выдача ' || p_amount || ' ֏ больше остатка кассы (' || bal || ' ֏). Пополнение кассы не внесено?');
  end if;
  perform public._notify(r.id, false, 'Вам выдали ' || p_amount || ' ֏', 'Касса: ' || left(trim(p_purpose), 200) || '. Подтвердите получение в приложении.', null);
  return to_jsonb(row);
end $$;
revoke all on function public.cash_issue(uuid,int,text,text,uuid,text) from public, anon;
grant execute on function public.cash_issue(uuid,int,text,text,uuid,text) to authenticated;
