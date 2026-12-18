-- migration_31k: файлы заявки открываются у всех, кто с ней связан: автор, держатель, тот, кто нашёл клиента, кассир, директор.
create or replace function public._lead_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.leads l, jsonb_array_elements(l.photos) p
                 where p->>'path' = p_name and (l.staff_id = auth.uid() or l.holder_id = auth.uid() or l.found_by = auth.uid() or public._is_cashier() or public.is_admin())) $$;
revoke all on function public._lead_photo_ok(text) from public, anon;
grant execute on function public._lead_photo_ok(text) to authenticated;
