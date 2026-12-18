do $dry$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; w2 uuid := '22222222-2222-2222-2222-222222222222'; c uuid := '33333333-3333-3333-3333-333333333333'; j jsonb; o text := ''; l1 uuid; l2 uuid; n int; td date := (now() at time zone 'Asia/Yerevan')::date;
begin
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  l1 := (public.lead_new_worker('Հետաձգվող', '1', 'x', null, null, null, 'ae')->>'id')::uuid; l2 := (public.lead_new_worker('Մերժվող', '2', 'x', null, null, null, 'eb')->>'id')::uuid;
  o := o || 'hold no reason: ' || public.lead_hold(l1, td + 14)::text || ' past: ' || public.lead_hold(l1, td, 'x')::text || ' far: ' || public.lead_hold(l1, td + 900, 'x')::text || E'\n';
  o := o || 'hold: ' || public.lead_hold(l1, td + 14, 'հաճախորդը գումար է հավաքում')::text;
  o := o || ' → ' || (select hold_until - td || ' days · ' || hold_reason || ' · by ' || hold_by || ' · log=' || (log->-1->>'text') from public.leads where id = l1) || E'\n';
  perform set_config('request.jwt.claim.sub', w2::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w2)::text, true);
  o := o || 'stranger hold: ' || public.lead_hold(l1, td + 5, 'x')::text || ' stranger reject: ' || public.lead_reject(l2, 'x')::text || E'\n';
  -- напоминания: отложенную не трогаем, пока срок не наступил
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '{}', true);
  update public.leads set touched_at = now() - interval '5 days', created_at = now() - interval '5 days' where id in (l1, l2);
  select count(*) into n from public.notify_queue;
  o := o || 'stale run (only the non-held one): ' || public.lead_stale_reminders(); o := o || ' +notif=' || ((select count(*) from public.notify_queue) - n) || E'\n';
  update public.leads set hold_until = td where id = l1; select count(*) into n from public.notify_queue;
  o := o || 'hold due today: ' || public.lead_stale_reminders(); o := o || ' +notif=' || ((select count(*) from public.notify_queue) - n) || ' again: ' || public.lead_stale_reminders() || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  o := o || 'cashier clears hold: ' || public.lead_hold(l1, null)::text; o := o || ' → until=' || coalesce((select hold_until::text from public.leads where id = l1), 'null') || E'\n';
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  o := o || 'reject no reason: ' || public.lead_reject(l2, ' ')::text || ' reject: ' || public.lead_reject(l2, 'հաճախորդը հրաժարվեց')::text;
  o := o || ' → ' || (select stage || ' · ' || closed_reason || ' · ' || closed_by from public.leads where id = l2) || ' again: ' || public.lead_reject(l2, 'x')::text || ' hold closed: ' || public.lead_hold(l2, td + 3, 'x')::text || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
