-- 32a: файлы клиента открываются у любого подтверждённого сотрудника.
-- Карточку клиента без цен все видят с 31z, но сами файлы хранилище отдавало только автору, держателю,
-- тому, кто нашёл клиента, кассиру и директору — у остальных на экране были пустые квадраты.
-- Речь только о leads.photos (вложения клиента); документы (leads.docs) этой функцией не открываются.
create or replace function public._lead_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.leads l, jsonb_array_elements(l.photos) p where p->>'path' = p_name)
     and (public.is_admin() or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')) $$;
revoke all on function public._lead_photo_ok(text) from public, anon;
grant execute on function public._lead_photo_ok(text) to authenticated;
