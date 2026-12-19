-- migration_31o: экран «Տվյալներ» в приложении.
-- 1) участников объекта видят и сами участники (раньше — только директор и касса);
-- 2) деньги по объекту (цена, получено, осталось) — только директору, кассе и офисным сотрудникам.
create or replace function public.place_members(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'holder', s.id = (select holder_id from public.places where id = p_place)) order by s.name)
      from public.staff s
     where s.id in (select holder_id from public.places where id = p_place union select created_by from public.places where id = p_place
                    union select to_id from public.place_holder_log where place_id = p_place
                    union select staff_id from public.place_msgs where place_id = p_place
                    union select staff_id from public.leads where place_id = p_place union select holder_id from public.leads where place_id = p_place
                    union select requester_id from public.cash_requests where place_id = p_place
                    union select staff_id from public.cash_expected where place_id = p_place
                    union select staff_id from public.work_photos where place_id = p_place)), '[]'::jsonb)
    else '[]'::jsonb end $$;
create or replace function public.place_money(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier()
              or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved' and z.kind = 'office') then (
    select jsonb_build_object('total', coalesce(sum(coalesce(e.amount_total, e.amount)), 0),
                              'left', coalesce(sum(e.amount) filter (where e.status = 'open'), 0),
                              'n', count(*))
      from public.cash_expected e where e.place_id = p_place and e.status <> 'cancelled')
    else null end $$;
revoke all on function public.place_money(uuid) from public, anon;
grant execute on function public.place_money(uuid) to authenticated;
notify pgrst, 'reload schema';
