do $dry$
declare c uuid := '33333333-3333-3333-3333-333333333333'; adm uuid; p uuid; e uuid; j jsonb; o text := ''; rq uuid;
  st text := 'select amount_total || ''/'' || amount || '' due='' || coalesce(due::text,''-'') from public.cash_expected where id = $1'; v text;
begin
  adm := '99999999-9999-9999-9999-999999999999'; insert into auth.users(id) values (adm) on conflict do nothing; insert into public.admins(user_id, name) values (adm, 'Տնօրեն') on conflict do nothing;
  select id into p from public.places limit 1;
  insert into public.cash_expected(kind, amount, amount_total, source, by_name, place_id) values ('cash', 1000000, 1000000, 'Տեստ', 'x', p) returning id into e;
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.exp_edit(e, 1200000, 1200000, 'ավելացավ', null, '2027-01-10', true); execute st into v using e;
  o := o || 'cashier edit: ' || j::text || ' exp=' || v || ' wait=' || (select count(*) from public.exp_edit_req where status='wait') || ' notifAdmins=' || (select count(*) from public.notify_queue where title like 'Պատվերի գումարի%') || E'\n';
  j := public.exp_edit(e, 1300000, 1300000, null, null); o := o || 'second edit replaces: wait=' || (select count(*) from public.exp_edit_req where status='wait') || ' no=' || (select count(*) from public.exp_edit_req where status='no') || E'\n';
  rq := (j->>'req')::uuid;
  j := public.exp_edit_decide(rq, true, null); o := o || 'cashier decide: ' || j::text || E'\n';
  j := public.exp_edit(e, 1000000, 1000000, null, null, '2027-02-01', true); execute st into v using e; o := o || 'cashier due only: ' || coalesce(j->>'error', case when j ? 'pending' then 'pending' else 'applied' end) || ' exp=' || v || E'\n';
  if adm is null then o := o || 'NO ADMIN IN SEED' || E'\n'; else
    perform set_config('request.jwt.claim.sub', adm::text, true); perform set_config('request.jwt.claims', json_build_object('sub', adm)::text, true);
    j := public.exp_edit_decide(rq, true, null); execute st into v using e;
    o := o || 'admin ok: ' || j::text || ' exp=' || v || ' log=' || (select note from public.cash_expected_log where exp_id = e order by at desc, id desc limit 1) || ' notifCashier=' || (select count(*) from public.notify_queue where to_staff = c and title like 'Գումարի փոփոխությունը հաստատվել%') || E'\n';
    j := public.exp_edit_decide(rq, true, null); o := o || 'admin again: ' || j::text || E'\n';
    j := public.exp_edit(e, 1500000, 1400000, 'տնօրեն', null); execute st into v using e; o := o || 'admin direct edit: ' || coalesce(j->>'error','applied') || ' exp=' || v || E'\n';
    -- stale request
    perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
    j := public.exp_edit(e, 1600000, 1500000, null, null); rq := (j->>'req')::uuid;
    update public.cash_expected set amount = 900000 where id = e;
    perform set_config('request.jwt.claim.sub', adm::text, true); perform set_config('request.jwt.claims', json_build_object('sub', adm)::text, true);
    j := public.exp_edit_decide(rq, true, null); o := o || 'stale: ' || j::text || E'\n';
    j := public.exp_edit_decide(rq, false, 'ոչ'); o := o || 'reject: ' || j::text || E'\n';
    perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
    j := public.exp_edit(e, 1700000, 900000, null, null); j := public.exp_edit_cancel((j->>'req')::uuid); o := o || 'cancel: ' || j::text || ' wait=' || (select count(*) from public.exp_edit_req where status='wait') || E'\n';
  end if;
  raise exception 'DRY%', E'\n' || o;
end $dry$;
