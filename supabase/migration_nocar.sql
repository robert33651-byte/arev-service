-- «Не на машине» (08.12.2026): работник приехал без своей машины (маршрутка и т.п.) и не может
-- отметиться в приложении, потому что нужно фото одометра. Директор отмечает его приход/уход в админке.
-- Такой день: без одометра, без пробега, топливо за него не считается.
-- Можно запускать повторно.
alter table public.shifts add column if not exists no_car boolean not null default false;
alter table public.shifts add column if not exists manual_by text;

create or replace function public.admin_shift_start(p_staff uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.shifts; who text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not exists(select 1 from public.staff where id = p_staff and status = 'approved') then return jsonb_build_object('error', 'BAD_STAFF'); end if;
  if exists(select 1 from public.shifts where staff_id = p_staff and end_at is null) then return jsonb_build_object('error', 'ALREADY_OPEN'); end if;
  who := public._actor_name(auth.uid());
  insert into public.shifts(staff_id, start_at, no_car, manual_by, start_device) values (p_staff, now(), true, who, 'admin') returning * into r;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (p_staff, false, 'Աշխատանքային օրը սկսված է', 'Նշել է՝ ' || coalesce(who, 'տնօրենը') || ' · առանց մեքենայի։ Օրվա վերջում նույնպես կնշի տնօրենը։', 'shift');
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

create or replace function public.admin_shift_end(p_shift uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.shifts;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into r from public.shifts where id = p_shift;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.end_at is not null then return jsonb_build_object('error', 'ALREADY_CLOSED'); end if;
  if not r.no_car then return jsonb_build_object('error', 'NOT_MANUAL'); end if;
  update public.shifts set end_at = now(), end_device = 'admin' where id = p_shift;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (r.staff_id, false, 'Աշխատանքային օրն ավարտված է', 'Նշել է՝ ' || coalesce(public._actor_name(auth.uid()), 'տնօրենը'), 'shift');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_shift_start(uuid), public.admin_shift_end(uuid) from public, anon;
grant execute on function public.admin_shift_start(uuid), public.admin_shift_end(uuid) to authenticated;
notify pgrst, 'reload schema';
