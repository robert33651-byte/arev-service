-- 32l + 32m: объект и вид расхода обязательны. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:c1,:b1]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier,device_id) values (:c1,'Թամարա Փորձյան','901','approved',true,'d'),(:b1,'Վիգեն Փորձյան','902','approved',false,'d') on conflict (id) do update set status='approved',is_cashier=excluded.is_cashier,device_id='d';
update staff set web_access=true where id=:c1; update staff set cash_pin_hash='x' where id=:c1;
update staff set cash_unlock_until=now()+interval '5 minutes', cash_unlock_sid='50000000-0000-0000-0000-000000000001' where id=:c1;
insert into places(id,name,firm,dir_own) values ('10000000-0000-0000-0000-0000000000f1','Կայան','eb',false),('10000000-0000-0000-0000-0000000000f2','Գրասենյակ','ae',true),('10000000-0000-0000-0000-0000000000f3','Հող','ae',true);
\i /home/claude/arev-service/supabase/migration_32l.sql
create temp table z(ord serial, t text, ok boolean, x text);grant all on z to authenticated;grant usage on sequence z_ord_seq to authenticated;
insert into z(t,ok,x) select 'офис найден по названию', office_place='10000000-0000-0000-0000-0000000000f2' and not req_strict, office_place::text from config where id=1;
create function pg_temp.su(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated','session_id','50000000-0000-0000-0000-000000000001')::text,true);end $$;
create function pg_temp.t(n text, p_as uuid, q text, want text) returns void language plpgsql as $$ declare r jsonb; g text; begin
 perform pg_temp.su(p_as); set local role authenticated;
 begin execute 'select '||q into r; g := coalesce(r->>'error', (select concat_ws('|',(select name from places where id=(r->>'place_id')::uuid),r->>'cat',r->>'firm',r->>'purpose'))); exception when others then g := 'EX '||sqlerrm; end;
 reset role; insert into z(t,ok,x) values (n, g=want, g||case when g=want then '' else '   ждали: '||want end); end $$;
\set st '''10000000-0000-0000-0000-0000000000f1'''
\set of '''10000000-0000-0000-0000-0000000000f2'''
\set ow '''10000000-0000-0000-0000-0000000000f3'''
create function pg_temp.all(k text) returns void language plpgsql as $$ declare a uuid:='00000000-0000-0000-0000-0000000000a1'; c uuid:='00000000-0000-0000-0000-0000000000c1'; b uuid:='00000000-0000-0000-0000-0000000000b1'; s boolean := k='запрет'; begin
 perform pg_temp.t(k||': директор себе из офиса',a,$q$req_admin_create2(null,1000,'Անձնական','10000000-0000-0000-0000-0000000000f2')$q$,'Գրասենյակ|ae|Անձնական');
 perform pg_temp.t(k||': директор работнику топливо',a,$q$req_admin_create2('00000000-0000-0000-0000-0000000000b1',1000,'','10000000-0000-0000-0000-0000000000f2','fuel')$q$,'Գրասենյակ|fuel|ae|Վառելիք');
 perform pg_temp.t(k||': директор на стройку с видом',a,$q$req_admin_create2('00000000-0000-0000-0000-0000000000b1',1000,'Մալուխ','10000000-0000-0000-0000-0000000000f1','materials')$q$,'Կայան|materials|eb|Մալուխ');
 perform pg_temp.t(k||': директор на стройку без вида',a,$q$req_admin_create2(null,1000,'Մալուխ','10000000-0000-0000-0000-0000000000f1')$q$,'NEED_KIND');
 perform pg_temp.t(k||': директор без объекта',a,$q$req_admin_create2(null,1000,'Մալուխ',null)$q$,'NEED_PLACE');
 perform pg_temp.t(k||': топливо на стройку',a,$q$req_admin_create2(null,1000,'','10000000-0000-0000-0000-0000000000f1','fuel')$q$,'FUEL_OFFICE');
 perform pg_temp.t(k||': касса бригаде',c,$q$req_cashier_create2(null,1000,'Մոնտաժ','10000000-0000-0000-0000-0000000000f1','crew',null,'web',false,'crew')$q$,'Կայան|crew|eb|Մոնտաժ');
 perform pg_temp.t(k||': касса наш объект без вида',c,$q$req_cashier_create2(null,1000,'Ցանկապատ','10000000-0000-0000-0000-0000000000f3',null,null,'web')$q$,'Հող|ae|Ցանկապատ');
 perform pg_temp.t(k||': касса без объекта',c,$q$req_cashier_create2(null,1000,'x',null,'crew',null,'web')$q$,'NEED_PLACE');
 perform pg_temp.t(k||': работник не выдаёт за кассу',b,$q$req_cashier_create2(null,1000,'x','10000000-0000-0000-0000-0000000000f1','crew')$q$,'NOT_CASHIER');
 perform pg_temp.t(k||': работник не выдаёт за директора',b,$q$req_admin_create2(null,1000,'x','10000000-0000-0000-0000-0000000000f1','crew')$q$,'FORBIDDEN');
 perform pg_temp.t(k||': работник, стикер топлива в офисе',b,$q$req_create_obj('10000000-0000-0000-0000-0000000000f2','fuel',1000,'cash',null,'d')$q$,'Գրասենյակ|fuel|ae|Վառելիք · Գրասենյակ');
 perform pg_temp.t(k||': работник, стикер материала',b,$q$req_create_obj('10000000-0000-0000-0000-0000000000f1','materials',1000,'cash',null,'d')$q$,'Կայան|materials|eb|Նյութեր · Կայան');
 perform pg_temp.t(k||': работник, материал переводом',b,$q$req_create_obj('10000000-0000-0000-0000-0000000000f1','materials',1000,'transfer',null,'d')$q$,'Կայան|materials|eb|Նյութեր · Կայան');
 perform pg_temp.t(k||': старое приложение, топливо без объекта',b,$q$req_create(1000,'Վառելիք',null,'d')$q$,'Գրասենյակ|fuel|ae|Վառելիք');
 perform pg_temp.t(k||': старый запрос без объекта',b,$q$req_create(1000,'Այլ բան',null,'d')$q$,case when s then 'EX NEED_PLACE' else 'Այլ բան' end);
 perform pg_temp.t(k||': старая касса без объекта',c,$q$req_cashier_create(null,1000,'x',null,'web')$q$,case when s then 'EX NEED_PLACE' else 'x' end);
end $$;
select pg_temp.all('до запрета');
insert into z(t,ok,x) select 'задание привязано к объекту', count(*)=1, count(*)::text from tasks where place_id='10000000-0000-0000-0000-0000000000f1' and money=1000;
insert into z(t,ok,x) select 'остаток топлива видит выдачу', public._is_fuel(purpose), purpose from cash_requests where cat='fuel' and origin='boss' limit 1;
select pg_temp.su(:a1);
insert into cash_ledger(id,kind,amount,purpose,firm,by_name,status) values ('40000000-0000-0000-0000-000000000001','issue',500,'x','ae','x','confirmed');
insert into cash_requests(id,requester_name,origin,amount_asked,purpose,status,firm,cat,issue_id) values ('30000000-0000-0000-0000-000000000009','Офис','cashier',500,'x','paid','ae','fuel','40000000-0000-0000-0000-000000000001');
set local role authenticated; insert into z(t,ok,x) select 'перенос на стройку', r ? 'ok', r::text from req_set_place('30000000-0000-0000-0000-000000000009',:st,null) r; reset role;
insert into z(t,ok,x) select 'компания перешла и у выдачи, вид снят', r.firm='eb' and l.firm='eb' and r.cat is null, concat_ws('|',r.firm,l.firm,r.cat) from cash_requests r join cash_ledger l on l.id=r.issue_id where r.id='30000000-0000-0000-0000-000000000009';
set local role authenticated; insert into z(t,ok,x) select 'до запрета объект можно снять', r ? 'ok', r::text from req_set_place('30000000-0000-0000-0000-000000000009',null,null) r; reset role;
\i /home/claude/arev-service/supabase/migration_32m.sql
select pg_temp.all('запрет');
select pg_temp.su(:a1); set local role authenticated; insert into z(t,ok,x) select 'после запрета объект не снять', r->>'error'='NEED_PLACE', r::text from req_set_place('30000000-0000-0000-0000-000000000009',null,null) r; reset role;
insert into z(t,ok,x) select 'офис остаётся на Arev', firm='ae', firm from places where id=:of;
-- 32n: старые записи офиса
insert into cash_ledger(id,kind,amount,purpose,firm,by_name,status) values ('40000000-0000-0000-0000-000000000002','issue',900,'x',null,'x','confirmed');
insert into cash_requests(id,requester_name,origin,amount_asked,purpose,status,firm,cat,place_id,issue_id) values ('30000000-0000-0000-0000-00000000000a','Офис','cashier',900,'x','paid','ae','other','10000000-0000-0000-0000-0000000000f2','40000000-0000-0000-0000-000000000002');
update cash_requests set firm='common' where id='30000000-0000-0000-0000-00000000000a'; update cash_ledger set firm='common' where id='40000000-0000-0000-0000-000000000002';
create temp table bf as select r.id, r.firm from cash_requests r where place_id is distinct from '10000000-0000-0000-0000-0000000000f2';
\i /home/claude/arev-service/supabase/migration_32n.sql
insert into z(t,ok,x) select 'старые записи офиса на Arev, сумма та же', r.firm='ae' and l.firm='ae' and r.amount_asked=900 and l.amount=900, concat_ws('|',r.firm,l.firm) from cash_requests r join cash_ledger l on l.id=r.issue_id where r.id='30000000-0000-0000-0000-00000000000a';
insert into z(t,ok,x) select 'чужие записи не тронуты', count(*)=0, count(*)::text from bf join cash_requests r using(id) where r.firm is distinct from bf.firm;
insert into z(t,ok,x) select 'anon закрыт: '||p.proname, not has_function_privilege('anon',p.oid,'execute'), '' from pg_proc p where proname in ('req_admin_create2','req_cashier_create2','req_set_place','_req_fill','_req_need','_req_purpose');
insert into z(t,ok,x) select 'внутренние закрыты: '||p.proname, not has_function_privilege('authenticated',p.oid,'execute'), '' from pg_proc p where proname in ('_req_fill','_req_need','_req_purpose');
select case when ok then 'ok   ' else 'FAIL ' end||t||'  '||coalesce(x,'') from z order by ord;
rollback;
