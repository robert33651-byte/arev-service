do $dry$
declare c uuid := '33333333-3333-3333-3333-333333333333'; w1 uuid := '11111111-1111-1111-1111-111111111111'; p uuid; e uuid; j jsonb; o text := '';
begin
  select id into p from public.places limit 1;
  insert into public.cash_expected(kind, amount, amount_total, source, by_name, place_id, origin, firm) values ('any', 1000000, 1000000, 'Տեստ', 'x', p, 'lead', 'ae') returning id into e;
  perform set_config('request.jwt.claim.sub', w1::text, true); perform set_config('request.jwt.claims', json_build_object('sub', w1)::text, true);
  j := public.exp_set_how(e, 'cash'); o := o || 'worker: ' || j::text || E'\n';
  perform set_config('request.jwt.claim.sub', c::text, true); perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  j := public.exp_set_how(e, 'bank', null, '2027-01-15'); o := o || 'bank: ' || j::text || ' → ' || (select kind || ' ' || amount || ' ' || due from public.cash_expected where id = e) || E'\n';
  j := public.exp_set_how(e, 'mix', 1000000); o := o || 'mix too big: ' || j::text || E'\n';
  j := public.exp_set_how(e, 'mix', 600000, '2027-01-10', '2027-02-01'); o := o || 'mix: ' || coalesce(j->>'error','ok') || ' → ' || (select string_agg(kind || ' ' || amount || '/' || amount_total || ' ' || due || ' ' || coalesce(firm,'-') || ' ' || coalesce(origin,'-'), ' + ' order by kind) from public.cash_expected where place_id = p and source = 'Տեստ') || ' sum=' || (select sum(amount) from public.cash_expected where place_id = p and source = 'Տեստ') || E'\n';
  raise exception 'DRY%', E'\n' || o;
end $dry$;
