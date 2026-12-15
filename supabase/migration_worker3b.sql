-- Список коллег для передачи объекта (одобренные сотрудники, кроме кассиров). Только чтение. Можно запускать повторно.
create or replace function public.place_people() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind) order by s.name)
      from public.staff s where s.status = 'approved' and not coalesce(s.is_cashier, false)), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.place_people() from public, anon;
grant execute on function public.place_people() to authenticated;
notify pgrst, 'reload schema';
