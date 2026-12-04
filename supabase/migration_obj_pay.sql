-- Оплата по заказу объекта частями: клиент принёс часть → кассир принимает (наличными — сразу в кассу, или на банк),
-- дата ставится сама, по желанию комментарий и файлы; сумма вычитается из ожидаемой.
-- Можно запускать повторно.
alter table public.cash_expected_log add column if not exists how text;        -- cash | bank
alter table public.cash_expected_log add column if not exists note text;
alter table public.cash_expected_log add column if not exists files jsonb;

create or replace function public.exp_pay(p_id uuid, p_amount int, p_how text default 'cash', p_note text default null,
  p_files jsonb default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; res jsonb; fl jsonb; nt text; left_ int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  if p_how not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  select * into x from public.cash_expected where id = p_id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > x.amount then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 300), '');
  if p_files is not null and jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) > 0 then
    select jsonb_agg(jsonb_build_object('path', f->>'path', 'name', left(coalesce(nullif(f->>'name', ''), 'file'), 120)))
      into fl from (select f from jsonb_array_elements(p_files) f limit 10) q
     where (f->>'path') like auth.uid()::text || '/%';
  end if;
  left_ := x.amount - p_amount;
  if p_how = 'cash' then
    res := public.cash_topup(p_amount, left('Оплата по объекту: ' || x.source || coalesce(' · ' || nt, ''), 300), p_device, null, fl);
    if res ? 'error' then return res; end if;
  end if;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note, files) values (x.id, p_amount, who, p_how, nt, fl);
  perform public._notify(null, true,
    case when p_how = 'cash' then 'Մուտք դրամարկղ՝ ' else 'Մուտք բանկով՝ ' end || p_amount || ' ֏',
    x.source || ' · ընդունել է՝ ' || who || case when left_ > 0 then ' · մնացել է ' || left_ || ' ֏' else ' · վճարված է ամբողջությամբ' end, null);
  if left_ > 0 then
    update public.cash_expected set amount = left_ where id = x.id returning * into x;
  else
    update public.cash_expected set status = 'received', closed_at = now(), closed_by = who where id = x.id returning * into x;
  end if;
  return to_jsonb(x) || jsonb_build_object('paid', p_amount, 'left', left_);
end $$;
revoke all on function public.exp_pay(uuid, int, text, text, jsonb, text) from public, anon;
grant execute on function public.exp_pay(uuid, int, text, text, jsonb, text) to authenticated;
notify pgrst, 'reload schema';
