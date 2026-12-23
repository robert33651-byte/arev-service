-- 32c: полный список клиентов для всех подтверждённых сотрудников — вместе с отклонёнными и с пояснениями
-- (кто, когда и почему отложил или отклонил). Без цен, оплаты и банка, как и leads_board.
-- Новая функция: leads_board не меняется, старые сборки приложения работают как раньше. Можно запускать повторно.
create or replace function public.leads_board2() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved') or public.is_admin() then coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'client_name', l.client_name, 'phone', l.phone, 'address', l.address, 'firm', l.firm, 'stage', l.stage,
             'need_meas', l.need_meas, 'need', l.need, 'holder_id', l.holder_id, 'holder_name', l.holder_name, 'staff_id', l.staff_id, 'staff_name', l.staff_name,
             'found_by', l.found_by, 'found_name', l.found_name, 'created_at', l.created_at, 'touched_at', l.touched_at, 'place_id', l.place_id,
             'hold_until', l.hold_until, 'hold_reason', l.hold_reason, 'hold_by', l.hold_by, 'hold_at', l.hold_at,
             'closed_reason', l.closed_reason, 'closed_by', l.closed_by, 'closed_at', l.closed_at) order by l.created_at desc)
      from (select * from public.leads where stage <> 'object' order by created_at desc limit 400) l), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.leads_board2() from public, anon;
grant execute on function public.leads_board2() to authenticated;
notify pgrst, 'reload schema';
