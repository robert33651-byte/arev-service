-- 32h (25.12): cash_state — оспоренные выдачи отдельно.
-- В 32g оспоренная выдача считалась «не подтверждена» и прибавлялась к остатку кассира: старая оспоренная запись завышала число.
-- Теперь: pend_* — только ждущие подтверждения (до подтверждения из кассы не вычитаются); disp_* — оспоренные (вычтены, решает директор).
create or replace function public.cash_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.staff; box bigint; pn int; ps bigint; dn int; ds bigint; an int; asum bigint;
begin
  if not public.is_admin() then
    select * into s from public.staff where id = auth.uid();
    if s.id is null or s.status <> 'approved' or not s.is_cashier then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  end if;
  box := public._cash_box();
  select count(*), coalesce(sum(amount), 0) into pn, ps from public.cash_ledger
   where kind = 'issue' and voided_at is null and status = 'pending';
  select count(*), coalesce(sum(amount), 0) into dn, ds from public.cash_ledger
   where kind = 'issue' and voided_at is null and status = 'disputed';
  select count(*), coalesce(sum(coalesce(amount_approved, amount_asked)), 0) into an, asum from public.cash_requests where status = 'approved';
  return jsonb_build_object('box', box, 'pend_n', pn, 'pend_sum', ps, 'in_box', box + ps, 'appr_n', an, 'appr_sum', asum, 'left', box - asum, 'disp_n', dn, 'disp_sum', ds);
end $$;
revoke all on function public.cash_state() from public, anon;
grant execute on function public.cash_state() to authenticated;
