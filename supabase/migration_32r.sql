-- migration_32r: цену всего объекта (сколько стоит, получено, осталось) видят только директор и кассир (запись 810).
-- Раньше place_money отдавала её и сотрудникам с отметкой «офис» — по всем объектам. Данные не меняются. Можно запускать повторно.
create or replace function public.place_money(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier() then (
    select jsonb_build_object('total', coalesce(sum(coalesce(e.amount_total, e.amount)), 0),
                              'left', coalesce(sum(e.amount) filter (where e.status = 'open'), 0),
                              'n', count(*))
      from public.cash_expected e where e.place_id = p_place and e.status <> 'cancelled')
    else null end $$;
revoke all on function public.place_money(uuid) from public, anon;
grant execute on function public.place_money(uuid) to authenticated;
notify pgrst, 'reload schema';
