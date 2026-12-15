do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; c uuid := '33333333-3333-3333-3333-333333333333'; l1 uuid; l2 uuid; j jsonb; o text := ''; pid uuid;
begin
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, price, stage) values (w1, 'Արսեն', 'Клиент А', '+37499', 'адр', 40.1, 44.5, 500000, 'confirm') returning id into l1;
  insert into public.leads(staff_id, staff_name, client_name, price, stage) values (c, 'Թամարա', 'Клиент Б', 100000, 'confirm') returning id into l2;
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.lead_confirm(l1, true, null); pid := (j->>'place_id')::uuid;
  o := o || 'A ' || coalesce(j->>'error','ok') || ' holder_ok=' || ((select holder_id from public.places where id = pid) = w1)::text || ' name=' || (select holder_name from public.places where id = pid) || ' log=' || (select count(*) from public.place_holder_log where place_id = pid) || ' sys=' || (select count(*) from public.place_msgs where place_id = pid and kind='sys') || ' selfnotify=' || (select count(*) from public.notify_queue where to_staff = w1 and link = 'place:' || pid) || E'\n';
  -- замерщик-кассир: ответственным не назначается
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.lead_confirm(l2, true, null);
  o := o || 'B ' || coalesce(j->>'error','ok') || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
