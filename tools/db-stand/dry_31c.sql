do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; c uuid := '33333333-3333-3333-3333-333333333333';
 j jsonb; o text := ''; lid uuid; pe uuid; pa uuid; hid uuid; h2 uuid; ex uuid; n int; n2 int;
begin
  select id into pe from public.places where firm = 'eb' limit 1; select id into pa from public.places where firm = 'ae' limit 1;
  -- 1. заявка: «что нужно», ՀՀ
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.lead_new_worker('ՀՀ հաճախորդ', '091', 'x', 40.2, 44.6, null, 'eb', 'hh', 'offer'); lid := (j->>'id')::uuid;
  o := o || 'lead hh: ' || coalesce((select 'need=' || need || ' kind=' || kind || ' ws=' || work_stage from public.leads where id = lid), 'null') || E'\n';
  j := public.lead_new_worker('Սովորական', '092', 'x', null, null, null, 'ae', null, 'zzz');
  o := o || 'lead std: ' || coalesce((select 'need=' || coalesce(need, '-') || ' ws=' || coalesce(work_stage::text, '-') from public.leads where id = (j->>'id')::uuid), 'null') || E'\n';
  o := o || 'need_set: ' || public.lead_need_set(lid, 'project')::text || ' bad: ' || public.lead_need_set(lid, 'x')::text || ' → ' || (select need from public.leads where id = lid) || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  o := o || 'need_set stranger: ' || public.lead_need_set(lid, 'meas')::text || E'\n';
  -- заявка ՀՀ становится объектом → дорожка ՀՀ
  update public.leads set place_id = pe where id = lid;
  o := o || 'place after lead: ' || (select 'hh=' || hh || ' stage=' || stage from public.places where id = pe) || E'\n';
  -- 2. обходы
  update public.places set holder_id = w1, holder_name = 'Արսեն', stage = 103 where id = pe;
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || 'worker plans: ' || public.place_visit_plan(pe, 1, current_date + 1)::text || E'\n';
  o := o || 'pass at visits stage: ' || public.place_pass(pe, w2)::text || E'\n';
  o := o || 'visit 2 first: ' || public.place_visit_done(pe, 2)::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  o := o || 'cashier plans: ' || public.place_visit_plan(pe, 1, (now() at time zone 'Asia/Yerevan')::date)::text || ' ' || public.place_visit_plan(pe, 2, (now() at time zone 'Asia/Yerevan')::date - 2)::text || ' non-hh: ' || public.place_visit_plan(pa, 1, current_date)::text || E'\n';
  o := o || 'result too early: ' || public.place_hh_result(pe, true)::text || E'\n';
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '{}', true);
  select count(*) into n from public.notify_queue; n2 := public.place_visit_reminders();
  o := o || 'reminders: ' || n2 || ' +notif=' || ((select count(*) from public.notify_queue) - n) || ' again: ' || public.place_visit_reminders() || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  o := o || 'stranger visit: ' || public.place_visit_done(pe, 1)::text || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || 'v1: ' || public.place_visit_done(pe, 1, w1::text || '/v1.jpg', 'ամեն ինչ կարգին է')::text || ' v1 again: ' || public.place_visit_done(pe, 1)::text || ' foreign photo: ' || public.place_visit_done(pe, 2, w2::text || '/x.jpg')::text || E'\n';
  o := o || 'v2: ' || public.place_visit_done(pe, 2)::text || ' v3: ' || public.place_visit_done(pe, 3)::text || ' stage=' || (select stage from public.places where id = pe) || ' msgs(photo)=' || (select count(*) from public.place_msgs where place_id = pe and kind = 'photo' and tag = 'stage' and stage = 103) || ' sys=' || (select count(*) from public.place_msgs where place_id = pe and kind = 'sys' and body like 'Շրջայց%') || E'\n';
  o := o || 'visit after stage moved: ' || public.place_visit_done(pe, 3)::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  o := o || 'reject w/o note: ' || public.place_hh_result(pe, false)::text || ' reject: ' || public.place_hh_result(pe, false, 'փաստաթուղթ է պակասում')::text || ' stage=' || (select stage from public.places where id = pe) || E'\n';
  o := o || 'ok: ' || public.place_hh_result(pe, true)::text || ' stage=' || (select stage from public.places where id = pe) || E'\n';
  -- дорожки не смешиваются: обычный eb на 24-й — последняя; ՀՀ 105 → 106 → конец
  update public.places set holder_id = w1, stage = 105, stage_done = false where id = pe;
  insert into public.place_msgs(place_id, by_name, role, kind, path, stage, tag) values (pe, 'x', 'worker', 'photo', 'p', 105, 'stage'), (pe, 'x', 'worker', 'photo', 'p', 106, 'stage');
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || 'hh 105 pass → ' || (public.place_pass(pe, w1)->>'ok') || ' stage=' || (select stage from public.places where id = pe) || ' ; 106 pass → ' || public.place_pass(pe, null)::text || E'\n';
  update public.places set hh = false, stage = 24, stage_done = false where id = pe;
  insert into public.place_msgs(place_id, by_name, role, kind, path, stage, tag) values (pe, 'x', 'worker', 'photo', 'p', 24, 'stage');
  o := o || 'eb 24 pass (must be done, not 100) → ' || public.place_pass(pe, null)::text || E'\n';
  -- 3. проектная стадия: файл вместо фото
  update public.places set stage = 4, stage_done = false where id = pe;
  o := o || 'design w/o file: ' || public.place_pass(pe, w2)::text;
  j := public.place_msg_send(pe, gen_random_uuid(), 'file', null, w1::text || '/proj.pdf', 'proj.pdf', 1000, null, 'stage');
  o := o || ' file tag=' || coalesce(j->>'tag', 'null') || ' pass → ' || (public.place_pass(pe, w2)->>'ok') || ' stage=' || (select stage from public.places where id = pe) || E'\n';
  update public.places set stage = 3, stage_done = false, holder_id = w1 where id = pe;
  j := public.place_msg_send(pe, gen_random_uuid(), 'file', null, w1::text || '/a.pdf', 'a.pdf', 1000, null, 'stage');
  o := o || 'non-design stage, file only → ' || public.place_pass(pe, w2)::text || E'\n';
  -- 4. «Ստացա գումար»
  insert into public.cash_expected(kind, amount, amount_total, source, by_name, place_id, origin) values ('any', 500000, 500000, 'Մասիս 5', 'x', pe, 'lead') returning id into ex;
  o := o || 'add: ' || (public.cash_hand_add(pe, 200000, 'cash', 'կանխավճար')->>'status') || ' dup: ' || public.cash_hand_add(pe, 200000)::text || ' bad: ' || public.cash_hand_add(pe, 0)::text || E'\n';
  select id into hid from public.place_cash_hand where place_id = pe and amount = 200000;
  j := public.cash_hand_add(pe, 70000, 'cash'); h2 := (j->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  o := o || 'stranger add: ' || public.cash_hand_add(pa, 100)::text || ' stranger cancel: ' || public.cash_hand_cancel(hid)::text || ' stranger accept: ' || public.cash_hand_accept(hid, ex)::text || ' sees rows=' || (select count(*) from public.place_cash_hand) || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  select coalesce(sum(case when kind = 'topup' then amount else 0 end), 0) into n from public.cash_ledger;
  o := o || 'accept wrong exp: ' || public.cash_hand_accept(hid, gen_random_uuid())::text || E'\n';
  o := o || 'accept by exp: ' || public.cash_hand_accept(hid, ex)::text;
  o := o || ' exp left=' || (select amount from public.cash_expected where id = ex) || ' ledger+=' || ((select sum(amount) from public.cash_ledger where kind = 'topup') - n)
         || ' link=' || coalesce((select (exp_id = ex) || '/' || (place_id = pe) from public.cash_ledger where kind = 'topup' order by id desc limit 1), 'null') || ' again: ' || public.cash_hand_accept(hid, ex)::text || E'\n';
  o := o || 'accept w/o exp: ' || public.cash_hand_accept(h2, null)::text;
  o := o || ' ledger place=' || coalesce((select (place_id = pe)::text || ' exp_null=' || (exp_id is null) from public.cash_ledger where kind = 'topup' and amount = 70000), 'null') || E'\n';
  -- обычная оплата кассиром по ожидаемому: связь тоже пишется
  j := public.exp_pay(ex, 100000, 'cash'); o := o || 'plain exp_pay link=' || coalesce((select (exp_id = ex)::text from public.cash_ledger where kind = 'topup' and amount = 100000), 'null') || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.cash_hand_add(pe, 5000, 'cash'); o := o || 'own cancel: ' || public.cash_hand_cancel((j->>'id')::uuid)::text;
  j := public.cash_hand_add(pe, 9000, 'cash'); update public.place_cash_hand set at = now() - interval '3 days' where id = (j->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '{}', true);
  o := o || ' ; stale: ' || public.cash_hand_reminders() || ' again: ' || public.cash_hand_reminders() || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
