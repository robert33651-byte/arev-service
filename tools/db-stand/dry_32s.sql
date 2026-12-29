-- 32s: офисный сотрудник с компьютера. Откатывается.
begin;
\set o '''10000000-0000-0000-0000-0000000000f5'''
insert into auth.users(id,email) select ('00000000-0000-0000-0000-0000000000'||x)::uuid, x||'s' from unnest(array['c1','b1','b4','b5','b6']) x on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier,kind,web_access,device_id) values
 ('00000000-0000-0000-0000-0000000000c1','Թամարա Փորձյան','901','approved',true,'office',true,null),
 ('00000000-0000-0000-0000-0000000000b1','Վիգեն Փորձյան','902','approved',false,'field',true,'phone-b1'),
 ('00000000-0000-0000-0000-0000000000b4','Անի Փորձյան','905','approved',false,'office',true,null),
 ('00000000-0000-0000-0000-0000000000b5','Արամ Փորձյան','906','approved',false,'office',true,'phone-b5'),
 ('00000000-0000-0000-0000-0000000000b6','Գոռ Փորձյան','907','approved',false,'office',false,null)
 on conflict (id) do update set status=excluded.status,is_cashier=excluded.is_cashier,kind=excluded.kind,web_access=excluded.web_access,device_id=excluded.device_id,cash_unlock_until=null;
insert into places(id,name,lat,lng,firm,kind,holder_id,holder_name,stage) values (:o,'Փորձ',40.18,44.51,'ae','client','00000000-0000-0000-0000-0000000000b4','Անի Փորձյան',1);
create temp table z(n serial, t text, ok boolean, x text); grant all on z to public; grant all on sequence z_n_seq to public;
create function pg_temp.asu(u text) returns void language plpgsql as $$ begin
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000'||u,true);
 perform set_config('request.jwt.claims',json_build_object('sub','00000000-0000-0000-0000-0000000000'||u,'role','authenticated')::text,true); end $$;
do $$ declare o uuid := '10000000-0000-0000-0000-0000000000f5'; r jsonb; n0 bigint; b4 text := '00000000-0000-0000-0000-0000000000b4';
begin
 insert into storage.objects(bucket_id,name,owner) values ('photos',b4||'/pm-1.pdf',b4::uuid);
 perform pg_temp.asu('b4'); set local role authenticated;
 r := web_shift('in'); insert into z(t,ok,x) values ('день начат с компьютера', r->>'id' is not null, r::text);
 r := place_msg_send(o,gen_random_uuid(),'text','Բարև',null,null,null,null,null,'web'); insert into z(t,ok,x) values ('сообщение в объект', r->>'id' is not null, r::text);
 r := place_pass(o,'00000000-0000-0000-0000-0000000000b1',null,'web'); insert into z(t,ok,x) values ('без чертежа этап не закрыть', r->>'error'='NEED_PHOTO', r::text);
 r := place_msg_send(o,gen_random_uuid(),'file',null,b4||'/pm-1.pdf','Նախագիծ.pdf',1000,null,'stage','web'); insert into z(t,ok,x) values ('чертёж как файл этапа', r->>'tag'='stage', r::text);
 r := place_pass(o,'00000000-0000-0000-0000-0000000000b1','պատրաստ է','web'); insert into z(t,ok,x) values ('этап передан другому', (r->>'ok')='true' and (r->>'stage')='2', r::text);
 r := place_pass(o,b4::uuid,null,'web'); insert into z(t,ok,x) values ('чужой этап не закрыть', r->>'error'='NOT_HOLDER', r::text);
 reset role;
 insert into z(t,ok,x) select 'телефон не привязан к web', device_id is null, coalesce(device_id,'—') from staff where id=b4::uuid;
 -- работник с телефоном: уведомление о передаче, и web ему закрыт
 perform pg_temp.asu('b1'); set local role authenticated;
 r := my_notices(); insert into z(t,ok,x) values ('получатель видит уведомление', r::text like '%Օբյեկտը փոխանցվել է ձեզ%' and r::text like '%place:%', r::text);
 n0 := (r->(jsonb_array_length(r)-1)->>'id')::bigint; r := my_notices(n0); insert into z(t,ok,x) values ('новых после последнего нет', r='[]'::jsonb, r::text);
 r := place_msg_send(o,gen_random_uuid(),'text','x',null,null,null,null,null,'web'); insert into z(t,ok,x) values ('полевому с компьютера нельзя', r->>'error'='WEB_NOT_ALLOWED', r::text);
 r := place_msg_send(o,gen_random_uuid(),'text','x',null,null,null,null,null,'phone-b1'); insert into z(t,ok,x) values ('с телефона как раньше', r->>'id' is not null, r::text);
 r := place_msg_send(o,gen_random_uuid(),'text','x',null,null,null,null,null,'phone-zz'); insert into z(t,ok,x) values ('чужой телефон закрыт', r->>'error'='OTHER_DEVICE', r::text);
 reset role;
 perform pg_temp.asu('b5'); set local role authenticated;
 r := place_msg_send(o,gen_random_uuid(),'text','x',null,null,null,null,null,'web'); insert into z(t,ok,x) values ('офисный с телефоном — и с компьютера', r->>'id' is not null, r::text);
 r := place_msg_send(o,gen_random_uuid(),'text','x',null,null,null,null,null,'phone-b5'); insert into z(t,ok,x) values ('и с телефона', r->>'id' is not null, r::text);
 r := my_notices(); insert into z(t,ok,x) values ('чужие уведомления не видны', r::text not like '%փոխանցվել է ձեզ%', r::text);
 reset role;
 perform pg_temp.asu('b6'); set local role authenticated;
 r := place_msg_send(o,gen_random_uuid(),'text','x',null,null,null,null,null,'web'); insert into z(t,ok,x) values ('без разрешения на компьютер нельзя', r->>'error'='WEB_NOT_ALLOWED', r::text);
 reset role;
 perform pg_temp.asu('c1'); set local role authenticated;
 r := place_set_location_w(o,40.1,44.5,'web'); insert into z(t,ok,x) values ('кассиру нужен кассовый PIN', r->>'error' in ('NO_PIN','LOCKED'), r::text);
 reset role;
end $$;
insert into z(t,ok,x) values ('без входа закрыто', not has_function_privilege('anon','my_notices(bigint)','execute') and not has_function_privilege('authenticated','_guard(staff,text,boolean)','execute'), '');
select case when ok then 'ok   ' else 'ПЛОХО' end, t, case when ok then '' else left(x,300) end from z order by n;
rollback;
