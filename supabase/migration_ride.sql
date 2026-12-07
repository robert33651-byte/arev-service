-- Двое едут на одной машине: пробег и топливо считаются только водителю, пассажиру — ноль.
-- Директор отмечает это в админке (позже — и сам работник в приложении при начале дня).
-- Можно запускать повторно.
alter table public.shifts add column if not exists ride_with uuid references public.staff(id) on delete set null;  -- с кем ехал пассажиром (водитель)
alter table public.shifts add column if not exists ride_skip boolean not null default false;                       -- проверено: ехали на разных машинах
alter table public.shifts add column if not exists ride_by text;
alter table public.shifts add column if not exists ride_at timestamptz;

-- директор: p_driver — водитель (смена становится «пассажирской»); p_skip — «это разные машины»; оба пусто — снять отметку
create or replace function public.shift_ride(p_shift uuid, p_driver uuid default null, p_skip boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sh public.shifts;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into sh from public.shifts where id = p_shift;
  if sh.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_driver is not null and (p_driver = sh.staff_id or not exists(select 1 from public.staff where id = p_driver)) then return jsonb_build_object('error', 'BAD_STAFF'); end if;
  update public.shifts set ride_with = p_driver, ride_skip = coalesce(p_skip, false) and p_driver is null,
         ride_by = public._actor_name(auth.uid()), ride_at = now() where id = p_shift;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.shift_ride(uuid, uuid, boolean) from public, anon;
grant execute on function public.shift_ride(uuid, uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
