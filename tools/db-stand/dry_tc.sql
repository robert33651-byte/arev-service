do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; c uuid := '33333333-3333-3333-3333-333333333333'; j jsonb; o text := ''; tid uuid;
begin
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.task_add_cashier(w2, 'x'); o := o || 'worker: ' || j::text || ' given=' || public.tasks_given()::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.task_add_cashier(w1, ' '); o := o || 'no title: ' || j::text || E'\n';
  j := public.task_add_cashier(w1, 'x', null, current_date - 2); o := o || 'past due: ' || j::text || E'\n';
  j := public.task_add_cashier(w1, 'Ստուգել վահանակը', 'չի միանում', current_date + 1, 'urgent', 40.3, 44.6, 'Կարեն', '091123456', 'Արտաշատ 5'); tid := (j->>'id')::uuid;
  o := o || 'ok: ' || (j ? 'id')::text || ' → ' || (select replace(note, E'\n', ' / ') || ' | ' || priority || ' | ' || due || ' | ' || by_name || ' | ' || origin || ' | ' || lat from public.tasks where id = tid)
         || ' notifWorker=' || (select count(*) from public.notify_queue where to_staff = w1 and task_id = tid) || ' notifAdmins=' || (select count(*) from public.notify_queue where title = 'Առաջադրանք դրամարկղից')
         || ' log=' || (select count(*) from public.task_log where task_id = tid) || E'\n';
  o := o || 'given: ' || (select jsonb_array_length(public.tasks_given()) || ' ' || (public.tasks_given()->0->>'staff_name') || ' ' || (public.tasks_given()->0->>'status')) || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || 'worker sees in my_tasks: ' || (select count(*) from public.my_tasks() x where x->>'id' = tid::text) || E'\n';
  j := public.task_cancel_cashier(tid); o := o || 'worker cancel: ' || j::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.task_cancel_cashier(tid); o := o || 'cashier cancel: ' || j::text || ' status=' || (select status from public.tasks where id = tid) || E'\n';
  j := public.task_cancel_cashier(tid); o := o || 'again: ' || j::text || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
