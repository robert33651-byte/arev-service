do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; c uuid := '33333333-3333-3333-3333-333333333333'; ad uuid := gen_random_uuid(); j jsonb; o text := ''; tid uuid; nid uuid; pid uuid; lid uuid; g jsonb;
begin
  insert into auth.users(id) values (ad); insert into public.admins(user_id) values (ad);
  insert into public.places(name, client_name) values ('Տուն Արտաշատ', 'Անուշավան') returning id into pid;
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.lead_add_cashier('Կարեն', '091', 'Երևան', 'սարք', 100000, null, w1, true, 'ae'); lid := (j->>'id')::uuid; o := o || 'lead: ' || (lid is not null)::text || E'\n';
  -- старый вызов (10 аргументов) работает
  j := public.task_add_cashier(w1, 'հին կանչ', null, null, 'normal', null, null, null, null, null); o := o || 'old call: ' || (j ? 'id')::text || E'\n';
  j := public.task_add_cashier(w1, 'x', p_place => gen_random_uuid()); o := o || 'bad place: ' || j::text || E'\n';
  j := public.task_add_cashier(w1, 'x', p_lead => gen_random_uuid()); o := o || 'bad lead: ' || j::text || E'\n';
  j := public.task_add_cashier(w1, 'Ստուգել ինվերտորը', p_place => pid); tid := (j->>'id')::uuid;
  o := o || 'by place: ' || (select (place_id = pid)::text || ' lead=' || coalesce(lead_id::text, '-') from public.tasks where id = tid) || E'\n';
  j := public.task_add_cashier(w1, 'Զանգել հաճախորդին', p_lead => lid); tid := (j->>'id')::uuid;
  o := o || 'by lead: ' || (select (lead_id = lid)::text || ' place=' || coalesce(place_id::text, '-') from public.tasks where id = tid)
         || ' leadlog=' || (select (log->-1->>'text') from public.leads where id = lid) || E'\n';
  -- директору
  j := public.task_add_cashier(null, ' '); o := o || 'dir no title (no p_dir): ' || j::text || E'\n';
  j := public.task_add_cashier(null, 'x'); o := o || 'no staff no dir: ' || j::text || E'\n';
  j := public.task_add_cashier(null, 'Ստորագրել պայմանագիրը', 'մինչև ուրբաթ', current_date + 2, p_place => pid, p_dir => true); nid := (j->>'id')::uuid;
  o := o || 'dir: ' || j::text || E'\n   row: ' || (select status || ' | ' || by_name || ' | ' || due || ' | place=' || (place_id = pid)::text || ' | reminded=' || coalesce(reminded_on::text, '-') from public.dir_notes where id = nid)
         || ' notifAdmins=' || (select count(*) from public.notify_queue where to_admins and title = 'Հիշեցում դրամարկղից') || ' tasksCreated=' || (select count(*) from public.tasks where title = 'Ստորագրել պայմանագիրը') || E'\n';
  g := public.tasks_given(); o := o || 'given: n=' || jsonb_array_length(g) || ' dirs=' || (select count(*) from jsonb_array_elements(g) x where (x->>'to_dir')::boolean)
         || ' links=' || (select string_agg(coalesce(x->>'link_name', '-'), ',' order by x->>'created_at') from jsonb_array_elements(g) x) || E'\n';
  j := public.dir_note_mark(nid, 'seen'); o := o || 'cashier marks: ' || j::text || E'\n';
  o := o || 'reminders today (due +2): ' || public.dir_note_reminders() || E'\n';
  update public.dir_notes set due = current_date where id = nid;
  o := o || 'reminders on due day: ' || public.dir_note_reminders() || ' again: ' || public.dir_note_reminders() || E'\n';
  perform set_config('request.jwt.claim.sub', ad::text, true); perform set_config('request.jwt.claims', json_build_object('sub', ad)::text, true);
  j := public.dir_note_mark(nid, 'bad'); o := o || 'bad what: ' || j::text || E'\n';
  j := public.dir_note_mark(nid, 'seen'); o := o || 'admin seen: ' || j::text || ' → ' || (select status || ' by=' || coalesce(seen_by, '-') from public.dir_notes where id = nid) || ' notifCashier=' || (select count(*) from public.notify_queue where to_staff = c and title = 'Տնօրենը տեսել է հիշեցումը') || E'\n';
  j := public.dir_note_mark(nid, 'done', 'ստորագրված է'); o := o || 'admin done: ' || j::text || ' → ' || (select status || ' ' || done_note from public.dir_notes where id = nid) || E'\n';
  j := public.dir_note_mark(nid, 'done'); o := o || 'again: ' || j::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.task_cancel_cashier(nid); o := o || 'cancel done note: ' || j::text || E'\n';
  j := public.task_add_cashier(null, 'Երկրորդ', p_dir => true); nid := (j->>'id')::uuid; j := public.task_cancel_cashier(nid); o := o || 'cancel new note: ' || j::text || ' → ' || (select status from public.dir_notes where id = nid) || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.task_add_cashier(null, 'x', p_dir => true); o := o || 'worker → dir: ' || j::text || ' given=' || public.tasks_given()::text || E'\n';
  o := o || 'overloads=' || (select count(*) from pg_proc where proname = 'task_add_cashier') || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
