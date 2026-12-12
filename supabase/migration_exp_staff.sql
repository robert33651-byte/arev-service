-- Ожидаемый приход без объекта (в т.ч. старый долг): указать сотрудника, через которого приходят деньги.
-- Тогда каждая записанная оплата уходит ему на подтверждение (существующий механизм pay_ack). Только добавления.
create or replace function public.exp_set_staff(p_id uuid, p_staff uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.cash_expected; nm text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.cash_expected where id = p_id and status <> 'cancelled' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_staff is not null then
    select name into nm from public.staff where id = p_staff and status = 'approved';
    if nm is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  update public.cash_expected set staff_id = p_staff, brought_name = nm, origin = coalesce(origin, 'cashier') where id = x.id;
  return jsonb_build_object('ok', true, 'name', nm);
end $$;
revoke all on function public.exp_set_staff(uuid, uuid, text) from public, anon;
grant execute on function public.exp_set_staff(uuid, uuid, text) to authenticated;

drop function if exists public.exp_add2(text, int, text, date, text, text, text);
create or replace function public.exp_add2(p_kind text, p_amount int, p_source text, p_due date default null, p_device text default null,
                                           p_partner text default null, p_firm text default null, p_staff uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; f text := nullif(trim(coalesce(p_firm, '')), ''); pt text := nullif(left(trim(coalesce(p_partner, '')), 120), ''); nm text;
begin
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_staff is not null then
    select name into nm from public.staff where id = p_staff and status = 'approved';
    if nm is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  r := public.exp_add(p_kind, p_amount, coalesce(nullif(trim(coalesce(p_source, '')), ''), pt), p_due, p_device);
  if r ? 'error' then return r; end if;
  update public.cash_expected set partner = pt, firm = coalesce(f, firm),
         staff_id = coalesce(p_staff, staff_id), brought_name = coalesce(nm, brought_name),
         origin = case when p_staff is not null then coalesce(origin, 'cashier') else origin end
   where id = (r->>'id')::uuid;
  return r || jsonb_build_object('partner', pt, 'firm', f, 'staff', nm);
end $$;
revoke all on function public.exp_add2(text, int, text, date, text, text, text, uuid) from public, anon;
grant execute on function public.exp_add2(text, int, text, date, text, text, text, uuid) to authenticated;
notify pgrst, 'reload schema';
