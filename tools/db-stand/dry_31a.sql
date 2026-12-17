do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; j jsonb; o text := ''; pid uuid; sid uuid; dv text;
begin
  select id into pid from public.places where name = 'Աբովյան 12'; update public.places set forecast = 1000 where id = pid;
  select device_id into dv from public.staff where id = w1;
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.exp_worker_add_obj(pid, 1000, 'տանիք', 'cash', 200);
  o := o || 'extra: ' || j::text || ' forecast=' || (select forecast from public.places where id = pid) || ' extras=' || (public.place_extras(pid)->0->>'cost') || E'\n';
  j := public.exp_worker_add_obj(pid, 500, 'առանց ծախսի'); o := o || 'no cost: ' || (j - 'id')::text || ' forecast=' || (select forecast from public.places where id = pid) || E'\n';
  o := o || 'bad cost: ' || public.exp_worker_add_obj(pid, 500, 'x', 'cash', -5)::text || E'\n';
  j := public.end_shift_nocar(40.1, 44.5, 10, false, false, dv); o := o || 'end without shift: ' || j::text || E'\n';
  j := public.start_shift_nocar(40.1, 44.5, 10, false, false, dv); sid := (j->>'id')::uuid;
  o := o || 'start nocar: ' || coalesce(j->>'error', 'ok') || ' no_car=' || (select no_car::text || ' odo=' || coalesce(start_odo::text,'null') from public.shifts where id = sid) || ' notif=' || (select count(*) from public.notify_queue where title = 'Աշխատանքային օր առանց մեքենայի') || E'\n';
  o := o || 'start again: ' || public.start_shift_nocar(40.1, 44.5, 10, false, false, dv)::text || E'\n';
  j := public.end_shift_nocar(40.1, 44.5, 10, false, false, dv); o := o || 'end nocar: ' || coalesce(j->>'error', 'ok') || ' ended=' || (select (end_at is not null)::text from public.shifts where id = sid) || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
