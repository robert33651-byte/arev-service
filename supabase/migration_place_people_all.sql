-- Ответственным по объекту может быть и кассир (Тамара участвует в некоторых стадиях): список людей для выбора
-- теперь включает всех одобренных сотрудников. Можно запускать повторно.
create or replace function public.place_people() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind) order by s.name)
      from public.staff s where s.status = 'approved'), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.place_people() from public, anon;
grant execute on function public.place_people() to authenticated;
notify pgrst, 'reload schema';
