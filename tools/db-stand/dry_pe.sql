do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; c uuid := '33333333-3333-3333-3333-333333333333'; p uuid; j jsonb; o text := '';
begin
  select id into p from public.places limit 1;
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.place_edit(p, 'X', null, null, null, null, null); o := o || 'worker: ' || coalesce(j->>'error','ok') || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.place_edit(p, '  ', null, null, null, null, null); o := o || 'empty name: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.place_edit(p, 'Նոր անուն', 'Սամվել', '099', 'հասցե', 'նշում', 12.5); o := o || 'cashier: ' || coalesce(j->>'error','ok') || ' → ' || (select name || '|' || client_name || '|' || phone || '|' || address || '|' || note || '|' || power_kw from public.places where id = p) || ' log=' || (select count(*) || ' ' || max(actor) || ' ' || (select count(*) from jsonb_object_keys((select changes from public.admin_log where row_id = p::text order by id desc limit 1))) from public.admin_log where row_id = p::text) || ' notif=' || (select count(*) from public.notify_queue where title like 'Օբյեկտի տվյալները%') || E'\n';
  j := public.place_edit(p, 'Նոր անուն', 'Սամվել', '099', 'հասցե', 'նշում', 12.5); o := o || 'same: ' || j::text || ' log=' || (select count(*) from public.admin_log where row_id = p::text) || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
