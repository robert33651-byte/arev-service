-- Отлучка с фото одометра: разрешённая директором отлучка — уходя и возвращаясь, работник снимает одометр.
-- Километры между «ушёл» и «вернулся» и часы отлучки вычитаются из рабочих. Позже разрешённого — уведомление директору.
-- Офисные: без одометра, только отметки времени. Можно запускать повторно.
alter table public.leaves
  add column if not exists out_at timestamptz, add column if not exists out_odo int, add column if not exists out_photo text,
  add column if not exists out_lat double precision, add column if not exists out_lng double precision,
  add column if not exists back_at timestamptz, add column if not exists back_odo int, add column if not exists back_photo text,
  add column if not exists back_lat double precision, add column if not exists back_lng double precision,
  add column if not exists late_min int;

create or replace function public.leave_out(p_id uuid, p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_mocked boolean, p_device text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves; sh public.shifts; e text; off boolean; now_t time := (now() at time zone 'Asia/Yerevan')::time;
begin
  s := public._staff(); off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.leaves where id = p_id and staff_id = s.id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  if r.day <> (now() at time zone 'Asia/Yerevan')::date then return jsonb_build_object('error', 'BAD_DAY'); end if;
  if r.out_at is not null then return jsonb_build_object('error', 'ALREADY_OUT'); end if;
  if now_t < r.t_from - interval '30 minutes' or now_t > r.t_to then return jsonb_build_object('error', 'NOT_YET'); end if;
  select * into sh from public.shifts where staff_id = s.id and end_at is null;
  if sh.id is null then return jsonb_build_object('error', 'NO_OPEN_SHIFT'); end if;
  if not off then
    e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
    if exists(select 1 from public.leaves where out_photo = p_photo or back_photo = p_photo) then return jsonb_build_object('error', 'PHOTO_USED'); end if;
    if coalesce(p_odo, 0) <= 0 or (sh.start_odo is not null and p_odo < sh.start_odo) then return jsonb_build_object('error', 'ODO_LESS_THAN_START'); end if;
  end if;
  update public.leaves set out_at = now(), out_odo = case when off then null else p_odo end, out_photo = case when off then null else p_photo end,
         out_lat = p_lat, out_lng = p_lng where id = r.id returning * into r;
  return to_jsonb(r);
end $$;

create or replace function public.leave_back(p_id uuid, p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_mocked boolean, p_device text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves; e text; off boolean; late int; due timestamptz;
begin
  s := public._staff(); off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.leaves where id = p_id and staff_id = s.id;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.out_at is null then return jsonb_build_object('error', 'NOT_OUT'); end if;
  if r.back_at is not null then return jsonb_build_object('error', 'ALREADY_BACK'); end if;
  if not off then
    e := public._check_photo(p_photo); if e is not null then return jsonb_build_object('error', e); end if;
    if exists(select 1 from public.leaves where out_photo = p_photo or back_photo = p_photo) then return jsonb_build_object('error', 'PHOTO_USED'); end if;
    if coalesce(p_odo, 0) <= 0 or p_odo < coalesce(r.out_odo, 0) then return jsonb_build_object('error', 'ODO_LESS_THAN_OUT'); end if;
  end if;
  due := (r.day + r.t_to) at time zone 'Asia/Yerevan';
  late := greatest(0, ceil(extract(epoch from (now() - due)) / 60)::int);
  update public.leaves set back_at = now(), back_odo = case when off then null else p_odo end, back_photo = case when off then null else p_photo end,
         back_lat = p_lat, back_lng = p_lng, late_min = nullif(late, 0) where id = r.id returning * into r;
  if late > 5 then
    perform public._notify_admins_l('Вернулся позже разрешённого՝ ' || s.name,
      to_char(r.day, 'DD.MM') || ', разрешено до ' || to_char(r.t_to, 'HH24:MI') || ', опоздал на ' || late || ' мин', 'leave:' || r.id);
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.leave_out(uuid, int, text, double precision, double precision, boolean, text),
  public.leave_back(uuid, int, text, double precision, double precision, boolean, text) from public, anon;
grant execute on function public.leave_out(uuid, int, text, double precision, double precision, boolean, text),
  public.leave_back(uuid, int, text, double precision, double precision, boolean, text) to authenticated;
-- Закончить день нельзя, пока не отмечено возвращение. Перед применением на рабочей базе сверить md5 prosrc end_shift с репозиторием.
create or replace function public.end_shift(p_odo int, p_photo text, p_lat double precision, p_lng double precision,
  p_acc real, p_mocked boolean, p_wifi_ok boolean, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; c public.config; r public.shifts; e text; off boolean;
begin
  s := public._staff();
  off := s.kind = 'office';
  e := public._guard(s, p_device, p_mocked); if e is not null then return jsonb_build_object('error', e); end if;
  select * into r from public.shifts where staff_id = s.id and end_at is null;
  if r.id is null then return jsonb_build_object('error','NO_OPEN_SHIFT'); end if;
  if not off then
    e := public._check_photo(p_photo);        if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(p_odo,0) <= 0 or (r.start_odo is not null and p_odo < r.start_odo) then return jsonb_build_object('error','ODO_LESS_THAN_START'); end if;
  end if;
  if exists(select 1 from public.tickets where staff_id = s.id and status in ('enroute','onsite')) then return jsonb_build_object('error','ACTIVE_ORDER'); end if;
  -- отпросился и не вернулся: сначала отметить возвращение (с фото одометра)
  if exists(select 1 from public.leaves where staff_id = s.id and out_at is not null and back_at is null) then return jsonb_build_object('error','ON_LEAVE'); end if;
  select * into c from public.config where id = 1;
  update public.shifts set end_at = now(), end_odo = case when off then null else p_odo end, end_photo = case when off then null else p_photo end,
         end_lat = p_lat, end_lng = p_lng, end_acc = p_acc,
         end_dist = public.dist_m(p_lat, p_lng, c.office_lat, c.office_lng), end_wifi_ok = p_wifi_ok, end_device = p_device,
         route_km = case when off then null else public._route_km(s.id, r.start_at, now()) end,
         gps_km = case when off then null else public._gps_km(s.id, r.start_at, now()) end
   where id = r.id returning * into r;
  return to_jsonb(r);
end $$;
notify pgrst, 'reload schema';
