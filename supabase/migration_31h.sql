-- migration_31h: место объекта может указать и работник, который с ним работает (пока место не задано; менять уже заданное — офис).
create or replace function public.place_set_location_w(p_id uuid, p_lat double precision, p_lng double precision, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; pl public.places; e text;
begin
  s := public._staff();
  e := public._guard(s, p_device, false); if e is not null then return jsonb_build_object('error', e); end if;
  if not public._place_member(p_id) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.places set lat = p_lat, lng = p_lng, active = true where id = p_id and lat is null returning * into pl;
  if pl.id is null then return jsonb_build_object('error', 'HAS_LOCATION'); end if;
  update public.cash_expected set lat = p_lat, lng = p_lng where place_id = p_id and lat is null;
  perform public._place_sys(p_id, 'Տեղը նշված է քարտեզի վրա · ' || s.name, s.name, pl.stage);
  perform public._notify_cashiers_l('Օբյեկտի տեղը նշված է', pl.name || ' · ' || s.name, 'place:' || p_id);
  return jsonb_build_object('ok', true, 'name', pl.name);
end $$;
revoke all on function public.place_set_location_w(uuid, double precision, double precision, text) from public, anon;
grant execute on function public.place_set_location_w(uuid, double precision, double precision, text) to authenticated;
notify pgrst, 'reload schema';
