do $t$
declare w1 uuid := '11111111-1111-1111-1111-111111111111'; pl uuid; o text := ''; n int;
begin
  select id into pl from public.places where firm='ae' limit 1;
  update public.staff set device_id='dry';
  perform set_config('request.jwt.claim.sub', w1::text, true);
  update public.places set holder_id = w1, holder_name = 'W1' where id = pl;
  -- от имени authenticated
  set local role authenticated;
  o := o || 'send=' || coalesce((public.place_msg_send(pl, '99999999-9999-9999-9999-999999999999', 'text', 'x', null, null, null, null, null, 'dry'))->>'error', 'ok');
  select count(*) into n from public.place_msgs; o := o || 'select_msgs=' || n;
  begin insert into public.place_msgs(place_id, by_name, kind, body) values (pl, 'hack', 'text', 'x'); o := o || ' direct_insert=ALLOWED!'; exception when others then o := o || ' direct_insert=denied'; end;
  begin update public.places set holder_id = w1 where id = pl; get diagnostics n = row_count; o := o || ' places_update_rows=' || n; exception when others then o := o || ' places_update=denied'; end;
  o := o || ' wrongdev=' || coalesce((public.place_msg_send(pl, gen_random_uuid(), 'text', 'a', null, null, null, null, null, 'WRONGDEV'))->>'error', 'ok!');
  select count(*) into n from public.place_holder_log; o := o || ' holder_log_visible_to_worker=' || n;
  reset role; set local role anon;
  begin perform public.place_unread(); o := o || ' anon_fn=ALLOWED!'; exception when others then o := o || ' anon_fn=denied'; end;
  reset role;
  raise exception 'RLS: %', o;
end $t$;
