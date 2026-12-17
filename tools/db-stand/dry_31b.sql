do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; c uuid := '33333333-3333-3333-3333-333333333333'; j jsonb; o text := ''; lid uuid; l2 uuid; n int;
 procedure_dummy int;
begin
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || coalesce('no firm: ' || public.lead_new_worker('Կարեն', '091', 'Աբովյան', 40.2, 44.6, null, null)::text, '<NULL>') || E'\n';
  j := public.lead_new_worker('Կարեն', '091', 'Աբովյան', 40.2, 44.6, 'ուզում է 10կՎտ', 'ae'); lid := (j->>'id')::uuid;
  o := o || coalesce('new: ' || (select need_meas || ' holder=' || (holder_id = w1) || ' firm=' || firm || ' kind=' || kind || ' found=' || found_name || ' stage=' || stage from public.leads where id = lid), '<NULL>') || E'\n';
  o := o || coalesce('dup: ' || public.lead_new_worker('Կարեն', '091', 'Աբովյան', 40.2, 44.6, null, 'ae')::text, '<NULL>') || E'\n';
  j := public.lead_new_worker('ՀՀ օբյեկտ', null, null, null, null, null, 'eb', 'hh'); l2 := (j->>'id')::uuid; j := public.lead_new_worker('X2', null, null, null, null, null, 'ae', 'hh');
  o := o || coalesce('hh kind: ' || (select kind from public.leads where id = l2) || ' ; hh with ae → ' || (select kind from public.leads where id = (j->>'id')::uuid), '<NULL>') || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  o := o || coalesce('other worker measures: ' || public.lead_meas_worker(lid, '10կՎտ', 100000)::text, '<NULL>') || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || coalesce('no equipment: ' || public.lead_meas_worker(lid, ' ', 100000)::text, '<NULL>') || E'\n';
  j := public.lead_meas_worker(lid, '10կՎտ ցանցային', 3000000, null, null, jsonb_build_object('pass', jsonb_build_object('path', w1::text || '/pass.jpg'), 'cert', jsonb_build_object('no', 'կբերի վաղը'),
        'email', jsonb_build_object('v', 'a@b.am'), 'phone1', jsonb_build_object('v', '091123456'), 'copass', jsonb_build_object('na', true), 'hec', jsonb_build_object('path', 'x'), 'evil', jsonb_build_object('v', 'x'), 'phone2', jsonb_build_object('path', w2::text || '/foreign.jpg')));
  o := o || coalesce('meas: ok=' || (j->>'ok') || ' missing=' || (select string_agg(x->>'k' || coalesce('(' || (x->>'no') || ')', ''), ',') from jsonb_array_elements(j->'missing') x), '<NULL>') || E'\n';
  o := o || coalesce('after: ' || (select 'need_meas=' || need_meas || ' holder=' || coalesce(holder_id::text, 'null') || ' price=' || price || ' docs=' || docs::text || ' photos=' || jsonb_array_length(photos) || ' docphoto=' || (photos->0->>'doc') from public.leads where id = lid), '<NULL>') || E'\n';
  o := o || coalesce('again: ' || public.lead_meas_worker(lid, 'x', 1)::text, '<NULL>') || E'\n';
  o := o || coalesce('doc text: ' || (public.lead_doc_set(lid, 'hec', '1234567')->'missing')::text, '<NULL>') || E'\n';
  o := o || coalesce('doc bad key: ' || public.lead_doc_set(lid, 'zzz', 'x')::text || ' ; empty: ' || public.lead_doc_set(lid, 'phone2', ' ')::text || ' ; foreign file: ' || public.lead_doc_set(lid, 'cert', null, w2::text || '/c.jpg')::text, '<NULL>') || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  o := o || coalesce('stranger doc: ' || public.lead_doc_set(lid, 'phone2', '077')::text, '<NULL>') || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.lead_doc_set(lid, 'cert', null, c::text || '/cert.jpg'); o := o || coalesce('cashier adds cert: missing=' || (select coalesce(string_agg(x->>'k', ','), '-') from jsonb_array_elements(j->'missing') x) || ' photos=' || (select jsonb_array_length(photos) from public.leads where id = lid), '<NULL>') || E'\n';
  -- старое приложение: 9 параметров
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.lead_add('Հին հավելված', '1', 'a', 40.2, 44.6, null, '5կՎտ', 100, null); o := o || coalesce('old lead_add: ' || (j ? 'id') || ' missing=' || jsonb_array_length(j->'missing'), '<NULL>') || E'\n';
  j := public.lead_add('Նոր', '1', 'a', 40.2, 44.6, null, '5կՎտ', 100, null, 'ae', null, '{}'::jsonb); o := o || coalesce('new lead_add ae: missing=' || jsonb_array_length(j->'missing'), '<NULL>') || E'\n';
  -- напоминания
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '{}', true);
  update public.leads set touched_at = now() - interval '4 days' where id = l2; select count(*) into n from public.notify_queue;
  o := o || coalesce('stale run: ' || public.lead_stale_reminders() || ' +notif=' || ((select count(*) from public.notify_queue) - n) || ' ; second run: ' || public.lead_stale_reminders(), '<NULL>') || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
