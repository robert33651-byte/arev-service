-- Касса: выбрать, как клиент заплатит по заказу, уже после того как клиент стал объектом.
-- kind: cash (առձեռն) | bank (փոխանցում) | any (ещё не известно) | mix (часть так, часть так: p_bank уходит отдельным ожидаемым приходом «банк»).
-- Общая сумма заказа не меняется, поэтому подтверждение директора не нужно. Можно запускать повторно.
create or replace function public.exp_set_how(p_id uuid, p_kind text, p_bank int default null, p_due date default null, p_due_bank date default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; nid uuid; msg text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  if p_kind not in ('cash','bank','any','mix') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  select * into x from public.cash_expected where id = p_id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_kind = 'mix' then
    if p_bank is null or p_bank <= 0 or p_bank >= x.amount then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    update public.cash_expected set kind = 'cash', amount = amount - p_bank, amount_total = coalesce(amount_total, amount) - p_bank, due = p_due where id = x.id;
    insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, lat, lng, place_id, partner, origin, brought_name, firm)
    values ('bank', p_bank, p_bank, x.source, p_due_bank, who, x.staff_id, x.lat, x.lng, x.place_id, x.partner, x.origin, x.brought_name, x.firm) returning id into nid;
    msg := 'վճարման ձևը՝ առձեռն ' || (x.amount - p_bank) || ' ֏ + փոխանցում ' || p_bank || ' ֏';
    insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (nid, 0, who, 'edit', msg);
  else
    update public.cash_expected set kind = p_kind, due = p_due where id = x.id;
    msg := 'վճարման ձևը՝ ' || case p_kind when 'cash' then 'առձեռն' when 'bank' then 'փոխանցում' else 'դեռ հայտնի չէ' end;
  end if;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (x.id, 0, who, 'edit', msg);
  return jsonb_build_object('ok', true, 'bank_id', nid);
end $$;
revoke all on function public.exp_set_how(uuid, text, int, date, date, text) from public, anon;
grant execute on function public.exp_set_how(uuid, text, int, date, date, text) to authenticated;
notify pgrst, 'reload schema';
