do $dry$
declare w1 uuid; w2 uuid; c uuid; pl public.places; j jsonb; o text := ''; k1 uuid := gen_random_uuid(); k2 uuid := gen_random_uuid(); k3 uuid := gen_random_uuid(); n int; mx int;
  u text; sh uuid;
begin
  select id into w1 from public.staff where status='approved' and not coalesce(is_cashier,false) order by created_at limit 1;
  select id into w2 from public.staff where status='approved' and not coalesce(is_cashier,false) and id <> w1 order by created_at limit 1;
  select id into c from public.staff where status='approved' and is_cashier order by created_at limit 1;
  update public.staff set device_id = 'dry' where id in (w1, w2, c);
  select * into pl from public.places where firm = 'ae' and active order by created_at limit 1;
  update public.places set stage = 1, stage_done = false, holder_id = null, holder_name = null, qc_at = null where id = pl.id;
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.place_handover(pl.id, w1, 'тест', 'dry'); o := o || 'T1 ' || coalesce(j->>'error', 'ok') || ' holder=' || ((select holder_id from public.places where id = pl.id) = w1)::text || ' log=' || (select count(*) from public.place_holder_log where place_id = pl.id) || ' sys=' || (select count(*) from public.place_msgs where place_id = pl.id and kind = 'sys') || ' nq=' || (select count(*) from public.notify_queue where to_staff = w1 and link = 'place:' || pl.id) || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  j := public.place_handover(pl.id, w2, null, 'dry'); o := o || 'T2 ' || coalesce(j->>'error', 'ok') || E'\n';
  j := public.place_msg_send(pl.id, k1, 'text', 'привет', null, null, null, null, null, 'dry'); o := o || 'T5 ' || coalesce(j->>'error', 'ok') || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.place_msg_send(pl.id, k1, 'text', 'привет', null, null, null, null, null, 'dry'); o := o || 'T3 ' || coalesce(j->>'error', 'ok');
  j := public.place_msg_send(pl.id, k1, 'text', 'привет', null, null, null, null, null, 'dry'); o := o || ' again n=' || (select count(*) from public.place_msgs where place_id = pl.id and client_id = k1) || E'\n';
  o := o || 'T4 photo=' || coalesce((public.place_msg_send(pl.id, k2, 'photo', null, w1::text || '/a.jpg', null, null, null, null, 'dry'))->>'error', 'ok')
        || ' foreign=' || coalesce((public.place_msg_send(pl.id, k2, 'file', null, w2::text || '/a.pdf', 'a.pdf', 10, null, null, 'dry'))->>'error', 'ok')
        || ' own=' || coalesce((public.place_msg_send(pl.id, k2, 'file', null, w1::text || '/a.pdf', 'a.pdf', 10, null, null, 'dry'))->>'error', 'ok')
        || ' voice=' || coalesce((public.place_msg_send(pl.id, k3, 'voice', null, w1::text || '/v.m4a', null, null, 12, null, 'dry'))->>'error', 'ok')
        || ' empty=' || coalesce((public.place_msg_send(pl.id, gen_random_uuid(), 'text', '  ', null, null, null, null, null, 'dry'))->>'error', 'ok') || E'\n';
  j := public.place_pass(pl.id, w2, null, 'dry'); o := o || 'T7 nophoto=' || coalesce(j->>'error', 'ok');
  insert into public.shifts(staff_id, start_at) values (w1, now() - interval '1 hour') returning id into sh;
  insert into storage.objects(bucket_id, name, owner_id) values ('photos', w1::text || '/st1.jpg', w1::text);
  j := public.place_photo_add(pl.id, gen_random_uuid(), w1::text || '/st1.jpg', 'stage', 40.1, 44.5, 5, false, 'dry', null, null); o := o || ' T8 photo=' || coalesce(j->>'error', 'ok');
  j := public.place_photo_add(pl.id, gen_random_uuid(), w1::text || '/st1.jpg', 'stage', 40.1, 44.5, 5, false, 'dry', null, null); o := o || ' reuse=' || coalesce(j->>'error', 'ok');
  j := public.place_pass(pl.id, null, null, 'dry'); o := o || ' passNoTo=' || coalesce(j->>'error', 'ok');
  j := public.place_pass(pl.id, w2, 'готово', 'dry'); o := o || ' pass=' || coalesce(j->>'error', 'ok') || ' stage=' || (select stage from public.places where id = pl.id) || ' holder2=' || ((select holder_id from public.places where id = pl.id) = w2)::text || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  j := public.place_qc_ok(pl.id, 'dry'); o := o || 'T10 noqc=' || coalesce(j->>'error', 'ok');
  insert into public.place_msgs(place_id, by_name, role, kind, path, stage, tag) values (pl.id, 'x', 'worker', 'file', w2::text || '/q.pdf', (select stage from public.places where id = pl.id), 'qc');
  j := public.place_qc_ok(pl.id, 'dry'); o := o || ' qc=' || coalesce(j->>'error', 'ok') || ' qc_at=' || ((select qc_at from public.places where id = pl.id) is not null)::text || E'\n';
  j := public.req_create_obj(pl.id, 'crew', 500000, 'transfer', 'заметка', 'dry'); o := o || 'T11 req=' || coalesce(j->>'error', 'ok') || ' cat=' || coalesce(j->>'cat', '-') || ' how=' || coalesce(j->>'pay_how', '-') || ' firm=' || coalesce(j->>'firm', '-') || ' place=' || (j->>'place_id' = pl.id::text)::text;
  o := o || ' badkind=' || coalesce((public.req_create_obj(pl.id, 'xx', 1000, 'cash', null, 'dry'))->>'error', 'ok') || ' badamt=' || coalesce((public.req_create_obj(pl.id, 'tool', 0, 'cash', null, 'dry'))->>'error', 'ok') || ' list=' || jsonb_array_length(public.place_reqs(pl.id)) || E'\n';
  o := o || 'T13 unread=' || jsonb_array_length(public.place_unread()); perform public.place_seen(pl.id); o := o || ' after=' || jsonb_array_length(public.place_unread()) || E'\n';
  select max(idx) into mx from public.stage_defs where firm = 'ae';
  update public.places set stage = mx, stage_done = false where id = pl.id;
  insert into public.place_msgs(place_id, by_name, role, kind, path, stage, tag) values (pl.id, 'x', 'worker', 'photo', w2::text || '/last.jpg', mx, 'stage');
  j := public.place_pass(pl.id, null, null, 'dry'); o := o || 'T14 last=' || coalesce(j->>'error', 'ok') || ' done=' || coalesce(j->>'done', '-') || ' flag=' || (select stage_done from public.places where id = pl.id)::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.place_handover(pl.id, null, null, 'dry'); o := o || 'T15 clear=' || coalesce(j->>'error', 'ok') || ' holder=' || coalesce((select holder_id::text from public.places where id = pl.id), 'null');
  raise exception 'DRY: %', o;
end $dry$;
