do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; c uuid := '33333333-3333-3333-3333-333333333333'; o text := ''; pid uuid; n int;
begin
  select id into pid from public.places where name = 'Աբովյան 12';
  update public.places set holder_id = w1, holder_name = 'Արսեն', stage = 3 where id = pid;
  insert into public.place_msgs(place_id, staff_id, by_name, role, kind, body) values (pid, w1, 'Արսեն', 'worker', 'text', 'բարև');
  perform public._place_sys(pid, 'Փոխանցվել է', 'Համակարգ', 3);
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  set local role authenticated;
  select count(*) into n from public.place_msgs where place_id = pid; o := o || 'holder sees ' || n || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  select count(*) into n from public.place_msgs where place_id = pid; o := o || 'stranger worker sees ' || n || ' members()=' || public.place_members(pid)::text || E'\n';
  reset role; insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role) values (pid, 'Արսեն', w2, 'W2', 'Արսեն', 'worker'); set local role authenticated;
  select count(*) into n from public.place_msgs where place_id = pid; o := o || 'after handover to him sees ' || n || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  select count(*) into n from public.place_msgs where place_id = pid; o := o || 'cashier sees ' || n || ' members=' || (select string_agg(x->>'name' || case when (x->>'holder')::boolean then '*' else '' end, ', ') from jsonb_array_elements(public.place_members(pid)) x) || E'\n';
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true); perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid())::text, true);
  select count(*) into n from public.place_msgs where place_id = pid; o := o || 'unknown user sees ' || n || E'\n';
  reset role;
  raise exception 'DRY%', E'\n' || o;
end $dry$;
