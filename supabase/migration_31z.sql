-- 31z: карточку клиента (без цен) читает любой подтверждённый сотрудник.
-- Писать заметку всем разрешено в 31y; здесь — чтение: данные клиента, файлы и только сообщения людей.
-- Служебные строки журнала не отдаются: в них бывают суммы.
create or replace function public.lead_view(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.leads;
begin
  if not (public.is_admin() or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')) then
    return jsonb_build_object('error', 'FORBIDDEN');
  end if;
  select * into r from public.leads where id = p_id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('id', r.id, 'client_name', r.client_name, 'phone', r.phone, 'address', r.address, 'lat', r.lat, 'lng', r.lng,
    'firm', r.firm, 'stage', r.stage, 'need_meas', r.need_meas, 'need', r.need, 'holder_id', r.holder_id, 'holder_name', r.holder_name,
    'staff_id', r.staff_id, 'staff_name', r.staff_name, 'found_by', r.found_by, 'found_name', r.found_name,
    'created_at', r.created_at, 'touched_at', r.touched_at, 'hold_until', r.hold_until, 'place_id', r.place_id,
    'photos', coalesce(r.photos, '[]'::jsonb),
    'log', coalesce((select jsonb_agg(e order by (e->>'at')) from jsonb_array_elements(coalesce(r.log, '[]'::jsonb)) e where (e->>'msg') = 'true'), '[]'::jsonb),
    'guest', true);
end $$;
revoke all on function public.lead_view(uuid) from public, anon;
grant execute on function public.lead_view(uuid) to authenticated;
