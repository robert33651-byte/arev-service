do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; c uuid := '33333333-3333-3333-3333-333333333333'; j jsonb; o text := ''; pid uuid; eid uuid; nq int;
begin
  select id into pid from public.places where name = 'Աբովյան 12';
  select count(*) into nq from public.notify_queue;
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || 'no place: ' || public.exp_worker_add_obj(gen_random_uuid(), 1000, 'x')::text || E'\n';
  o := o || 'zero: ' || public.exp_worker_add_obj(pid, 0, 'x')::text || E'\n';
  o := o || 'no what: ' || public.exp_worker_add_obj(pid, 1000, '  ')::text || E'\n';
  o := o || 'bad kind: ' || public.exp_worker_add_obj(pid, 1000, 'x', 'any')::text || E'\n';
  j := public.exp_worker_add_obj(pid, 50000, 'մալուխի անցկացում', 'bank'); eid := (j->>'id')::uuid;
  o := o || 'ok: ' || j::text || ' → ' || (select kind || ' | ' || amount || '/' || amount_total || ' | ' || source || ' | ' || origin || ' | firm=' || coalesce(firm,'-') || ' | place=' || (place_id = pid) || ' | staff=' || (staff_id = w1) || ' | status=' || status || ' | ack=' || coalesce(ack_status,'null') from public.cash_expected where id = eid) || E'\n';
  o := o || 'notifications added: ' || ((select count(*) from public.notify_queue) - nq) || E'\n';
  o := o || 'dup: ' || public.exp_worker_add_obj(pid, 50000, 'մալուխի անցկացում', 'bank')::text || E'\n';
  o := o || 'extras: ' || public.place_extras(pid)::text || E'\n';
  o := o || 'in exp_my2: ' || (select count(*) from jsonb_array_elements(public.exp_my2()) e where e->>'id' = eid::text) || E'\n';
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true); perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid())::text, true);
  o := o || 'stranger extras: ' || public.place_extras(pid)::text || E'\n';
  begin j := public.exp_worker_add_obj(pid, 1000, 'x'); o := o || 'stranger add: ' || j::text || E'\n'; exception when others then o := o || 'stranger add: EXC ' || sqlerrm || E'\n'; end;
  raise exception 'DRY%', E'\n' || o;
end $dry$;
