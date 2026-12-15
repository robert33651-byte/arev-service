do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; j jsonb; o text := ''; lv uuid; lv2 uuid; lv3 uuid;
  t time := (now() at time zone 'Asia/Yerevan')::time; d date := (now() at time zone 'Asia/Yerevan')::date;
begin
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  insert into storage.objects(bucket_id, name, owner_id) values ('photos','p1',w1::text),('photos','p2',w1::text),('photos','p3',w1::text);
  insert into public.leaves(staff_id, staff_name, day, t_from, t_to, status) values (w1,'A',d, (t - interval '10 minutes')::time, (t + interval '60 minutes')::time, 'approved') returning id into lv;
  insert into public.leaves(staff_id, staff_name, day, t_from, t_to, status) values (w1,'A',d, (t - interval '10 minutes')::time, (t + interval '60 minutes')::time, 'pending') returning id into lv2;
  j := public.leave_out(lv, 1100, 'p1', 40.1, 44.5, false, null); o := o || 'no shift: ' || coalesce(j->>'error','ok') || E'\n';
  insert into public.shifts(staff_id, start_odo, start_photo) values (w1, 1000, 'sp');
  j := public.leave_out(lv2, 1100, 'p1', 40.1, 44.5, false, null); o := o || 'pending: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.leave_out(lv, 900, 'p1', 40.1, 44.5, false, null); o := o || 'odo<start: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.leave_out(lv, 1100, 'nope', 40.1, 44.5, false, null); o := o || 'no photo: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.leave_out(lv, 1100, 'p1', 40.1, 44.5, false, null); o := o || 'out: ' || coalesce(j->>'error','ok') || ' odo=' || (j->>'out_odo') || E'\n';
  j := public.leave_out(lv, 1100, 'p2', 40.1, 44.5, false, null); o := o || 'again: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.leave_back(lv, 1090, 'p2', 40.1, 44.5, false, null); o := o || 'back odo<out: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.leave_back(lv, 1130, 'p1', 40.1, 44.5, false, null); o := o || 'back reuse photo: ' || coalesce(j->>'error','ok') || E'\n';
  j := public.leave_back(lv, 1130, 'p2', 40.1, 44.5, false, null); o := o || 'back: ' || coalesce(j->>'error','ok') || ' km=' || ((j->>'back_odo')::int - (j->>'out_odo')::int) || ' late=' || coalesce(j->>'late_min','null') || ' notif=' || (select count(*) from public.notify_queue where link = 'leave:' || lv) || E'\n';
  -- опоздал: разрешено до «сейчас − 20 мин» (подменяем после ухода)
  insert into public.leaves(staff_id, staff_name, day, t_from, t_to, status) values (w1,'A',d, (t - interval '10 minutes')::time, (t + interval '60 minutes')::time, 'approved') returning id into lv3;
  j := public.leave_out(lv3, 1140, 'p3', 40.1, 44.5, false, null); o := o || 'out2: ' || coalesce(j->>'error','ok') || E'\n';
  update public.leaves set t_to = (t - interval '20 minutes')::time where id = lv3;
  insert into storage.objects(bucket_id, name, owner_id) values ('photos','p4',w1::text);
  j := public.leave_back(lv3, 1150, 'p4', 40.1, 44.5, false, null); o := o || 'late back: ' || coalesce(j->>'error','ok') || ' late=' || coalesce(j->>'late_min','null') || ' notif=' || (select count(*) from public.notify_queue where link = 'leave:' || lv3) || E'\n';
  -- чужая отлучка
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  j := public.leave_out(lv, 1, 'p1', 1, 1, false, null); o := o || 'other worker: ' || coalesce(j->>'error','ok') || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
