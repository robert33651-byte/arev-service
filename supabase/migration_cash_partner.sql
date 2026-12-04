-- Приход в кассу: «Գործընկեր» (партнёр — кто заплатил) и прикреплённые файлы (договор, счёт, фото чека).
-- Можно запускать повторно.
alter table public.cash_ledger add column if not exists partner text;
alter table public.cash_ledger add column if not exists files jsonb;      -- [{path, name}] в хранилище photos

drop function if exists public.cash_topup(int, text, text);
drop function if exists public.cash_topup(int, text, text, text, jsonb);
create function public.cash_topup(p_amount int, p_note text, p_device text default null,
                                  p_partner text default null, p_files jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row public.cash_ledger; s public.staff; e text; adm boolean; pt text; fl jsonb;
begin
  adm := public.is_admin();
  pt := nullif(left(trim(coalesce(p_partner, '')), 120), '');
  if not adm then
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(trim(p_note), '') = '' and pt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  -- файлы: только свои (папка = свой id), не больше 10
  if p_files is not null and jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) > 0 then
    select jsonb_agg(jsonb_build_object('path', x->>'path', 'name', left(coalesce(nullif(x->>'name', ''), 'file'), 120)))
      into fl
      from (select x from jsonb_array_elements(p_files) x limit 10) q
     where (x->>'path') like auth.uid()::text || '/%';
  end if;
  insert into public.cash_ledger(kind, amount, cashier_id, by_name, purpose, note, status, confirmed_at, partner, files)
  values ('topup', p_amount, case when adm then null else s.id end,
          case when adm then public._actor_name(auth.uid()) else s.name end,
          case when adm then 'Пополнение кассы' else 'Приход (внёс кассир)' end,
          nullif(left(trim(coalesce(p_note, '')), 300), ''), 'confirmed', now(), pt, fl)
  returning * into row;
  return to_jsonb(row);
end $$;
revoke all on function public.cash_topup(int, text, text, text, jsonb) from public, anon;
grant execute on function public.cash_topup(int, text, text, text, jsonb) to authenticated;
notify pgrst, 'reload schema';
