-- 32o: постоянные расходы только на ae/eb, стадии заблаговременно, передача пропускает их. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set b2 '''00000000-0000-0000-0000-0000000000b2'''
\set o  '''10000000-0000-0000-0000-0000000000f1'''
\set e  '''10000000-0000-0000-0000-0000000000f2'''
\set h  '''10000000-0000-0000-0000-0000000000f3'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:c1,:b1,:b2]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier) values (:c1,'Թամարա Փորձյան','901','approved',true),(:b1,'Վիգեն Փորձյան','902','approved',false),(:b2,'Արմեն Փորձյան','903','approved',false) on conflict (id) do update set status='approved',is_cashier=excluded.is_cashier;
insert into places(id,name,firm,holder_id,holder_name,stage,stage_at) values (:o,'Օբյեկտ 1','ae',:b1,'Վիգեն Փորձյան',4,now()),(:e,'Օբյեկտ 2','eb',:b1,'Վիգեն Փորձյան',3,now()),(:h,'Օբյեկտ 3','eb',:b1,'Վիգեն Փորձյան',101,now());
insert into fixed_costs(id,name,amount,firm) values ('40000000-0000-0000-0000-000000000001','Փորձ ընդհանուր',500,'common');
update staff set web_access=true where id=:c1;
update staff set cash_pin_hash='x' where id=:c1;
update staff set cash_unlock_until=now()+interval '5 minutes', cash_unlock_sid='50000000-0000-0000-0000-000000000001' where id=:c1;
create temp table z(ord serial, t text, ok boolean, x text);grant all on z to authenticated;grant usage on sequence z_ord_seq to authenticated;
create function pg_temp.su(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated','session_id','50000000-0000-0000-0000-000000000001')::text,true);end $$;
do $$ declare u uuid; n text; r jsonb; good boolean; k int; d text; begin
 foreach n in array array['директор','кассир','ответственный','посторонний'] loop
  u := ('00000000-0000-0000-0000-0000000000'||case n when 'директор' then 'a1' when 'кассир' then 'c1' when 'ответственный' then 'b1' else 'b2' end)::uuid; good := n in ('директор','кассир'); d := case when n='кассир' then 'web' end;
  perform pg_temp.su(u); set local role authenticated;
  r := fixed_cost_save2(null,'Վարկ '||n,1000,'eb','loan',d); insert into z(t,ok,x) values (n||': новый расход',(r ? 'id')=good,left(r::text,90));
  r := place_stage_early('10000000-0000-0000-0000-0000000000f1',6,true,d); insert into z(t,ok,x) values (n||': стадия наперёд',(r ? 'ok')=good,r::text);
  r := place_stage_early('10000000-0000-0000-0000-0000000000f1',6,false,d); insert into z(t,ok,x) values (n||': снять отметку',(r ? 'ok')=good,r::text);
  select count(*) into k from fixed_costs where name like 'Վարկ %' or name='Փորձ ընդհանուր'; insert into z(t,ok,x) values (n||': видит расходы',(k>0)=good,k::text);
  begin update places set stages_early='{"9":{}}' where id='10000000-0000-0000-0000-0000000000f1'; get diagnostics k=row_count; if k>0 then update places set stages_early='{}' where id='10000000-0000-0000-0000-0000000000f1'; end if; exception when insufficient_privilege then k:=-1; end;
  insert into z(t,ok,x) values (n||': прямой записью '||case when n='директор' then 'может (как и остальные поля объекта)' else 'не может' end,(k>0)=(n='директор'),k::text);
  reset role;
 end loop; end $$;
select pg_temp.su(:c1); set local role authenticated;
insert into z(t,ok,x) select 'без компании нельзя', r->>'error'='NEED_FIRM', r::text from fixed_cost_save2(null,'Տ',1,null,'rent','web') r;
insert into z(t,ok,x) select 'на «общее» нельзя', r->>'error'='NEED_FIRM', r::text from fixed_cost_save2(null,'Տ',1,'common','rent','web') r;
insert into z(t,ok,x) select 'старым способом на «общее» нельзя', r->>'error'='NEED_FIRM', r::text from fixed_cost_save(null,'Տ',1,'common',true,'web') r;
insert into z(t,ok,x) select 'старым способом на компанию можно', r->>'firm'='ae', left(r::text,60) from fixed_cost_save(null,'Տ',1,'ae',true,'web') r;
insert into z(t,ok,x) select 'чужой вид', r->>'error'='BAD_KIND', r::text from fixed_cost_save2(null,'Տ',1,'ae','zzz','web') r;
insert into z(t,ok,x) select 'минус', r->>'error'='BAD_AMOUNT', r::text from fixed_cost_save2(null,'Տ',-1,'ae','tax','web') r;
insert into z(t,ok,x) select 'старую общую — на компанию, сумма та же', r->>'firm'='ae' and (r->>'amount')::int=500 and r->>'cat' is null, left(r::text,120) from fixed_cost_save2('40000000-0000-0000-0000-000000000001','Փորձ ընդհանուր',500,'ae',null,'web') r;
insert into z(t,ok,x) select 'удалить старым способом', (r->>'active')::boolean=false, '' from fixed_cost_save('40000000-0000-0000-0000-000000000001','Փորձ ընդհանուր',500,'ae',false,'web') r;
insert into z(t,ok,x) select 'удалённую не изменить', r->>'error'='NOT_FOUND', r::text from fixed_cost_save2('40000000-0000-0000-0000-000000000001','Փ',5,'ae',null,'web') r;
insert into z(t,ok,x) select 'текущую наперёд нельзя', r->>'error'='BAD_STAGE', r::text from place_stage_early(:o,4,true,'web') r;
insert into z(t,ok,x) select 'прошедшую нельзя', r->>'error'='BAD_STAGE', r::text from place_stage_early(:o,2,true,'web') r;
insert into z(t,ok,x) select 'несуществующую нельзя', r->>'error'='BAD_STAGE', r::text from place_stage_early(:o,55,true,'web') r;
insert into z(t,ok,x) select 'авторский надзор нельзя', r->>'error'='BAD_STAGE', r::text from place_stage_early(:h,102,true,'web') r;
insert into z(t,ok,x) select 'ae: 5 наперёд', r ? 'ok', r::text from place_stage_early(:o,5,true,'web') r;
insert into z(t,ok,x) select 'ae: 7 наперёд', r ? 'ok', r::text from place_stage_early(:o,7,true,'web') r;
insert into z(t,ok,x) select 'повтор ничего не меняет', r ? 'same', r::text from place_stage_early(:o,7,true,'web') r;
insert into z(t,ok,x) select 'eb: 6 наперёд', r ? 'ok', r::text from place_stage_early(:e,6,true,'web') r;
reset role;
insert into z(t,ok,x) select 'текущая стадия не сдвинулась', stage=4 and not stage_done and (select count(*) from jsonb_object_keys(stages_early))=2, stage||' '||stages_early::text from places where id=:o;
insert into z(t,ok,x) select 'записи в ленте', count(*)=2+6-2, string_agg(body,' | ') from place_msgs where place_id=:o and kind='sys' and (body like 'Վաղաժամ%' or body like 'Հանվել%');
insert into place_msgs(place_id,by_name,role,kind,body,stage,tag) values (:o,'Վ','worker','photo','',4,'stage'),(:o,'Վ','worker','photo','',6,'stage'),(:e,'Վ','worker','photo','',3,'stage');
select pg_temp.su(:b1); set local role authenticated;
insert into z(t,ok,x) select 'передача с 4 идёт сразу на 6 (5 сделана)', (r->>'stage')::int=6, r::text from place_pass(:o,:b2,null,null) r;
insert into z(t,ok,x) select 'eb: с 3 на 4, как обычно', (r->>'stage')::int=4, r::text from place_pass(:e,:b2,null,null) r;
select pg_temp.su(:b2);
insert into z(t,ok,x) select 'с 6 сразу на 8 (7 сделана)', (r->>'stage')::int=8, r::text from place_pass(:o,:b1,null,null) r;
reset role;
insert into z(t,ok,x) select 'отметки остались', stages_early ? '5' and stages_early ? '7', stages_early::text from places where id=:o;
update places set stage=8,stages_early=stages_early||'{"9":{}}' where id=:o; insert into place_msgs(place_id,by_name,role,kind,body,stage,tag) values (:o,'Վ','worker','photo','',8,'stage');
select pg_temp.su(:b1); set local role authenticated;
insert into z(t,ok,x) select 'впереди всё сделано — объект завершён', (r->>'done')::boolean, r::text from place_pass(:o,null,null,null) r;
reset role;
insert into z(t,ok,x) select 'anon закрыт', not has_function_privilege('anon','fixed_cost_save2(uuid,text,bigint,text,text,text)','execute') and not has_function_privilege('anon','place_stage_early(uuid,int,boolean,text)','execute') and not has_function_privilege('anon','place_pass(uuid,uuid,text,text)','execute') and not has_function_privilege('anon','fixed_cost_save(uuid,text,bigint,text,boolean,text)','execute'), '';
select case when ok then 'ok   ' else 'FAIL ' end||t||'  '||coalesce(x,'') from z order by ord;
rollback;
