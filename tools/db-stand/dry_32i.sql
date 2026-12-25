begin;
insert into auth.users(id,email) select x::uuid, x from unnest(array['00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b3']) x;
insert into admins(user_id,name) values ('00000000-0000-0000-0000-0000000000a1','Տնօրեն');
insert into staff(id,name,phone,status,is_cashier) values ('00000000-0000-0000-0000-0000000000c1','Կասսիր','1','approved',true),('00000000-0000-0000-0000-0000000000b1','Բանվոր Մեկ','2','approved',false),('00000000-0000-0000-0000-0000000000b2','Բանվոր Երկու','3','approved',false),('00000000-0000-0000-0000-0000000000b3','Պատասխանատու','4','approved',false) on conflict (id) do update set status='approved',name=excluded.name,is_cashier=excluded.is_cashier;
insert into places(id,name,firm,holder_id) values ('10000000-0000-0000-0000-000000000001','Obj1','ae','00000000-0000-0000-0000-0000000000b3'),('10000000-0000-0000-0000-000000000002','Obj2','ae',null);
insert into place_cash_hand(place_id,staff_id,staff_name,amount) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000b1','B1',150000);
insert into cash_requests(id,requester_id,requester_name,origin,amount_asked,amount_approved,purpose,status,created_at,decided_at) values
 (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b1','Բ1','worker',1000,null,'x','forwarded',now()-interval '4 hours',null),
 (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b1','Բ2','worker',22000,null,'x','forwarded',now()-interval '5 days',null),
 (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b1','Բ3','worker',33000,null,'x','forwarded',now()-interval '10 minutes',null),
 (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b1','Բ4','worker',4000000,null,'x','forwarded',now()-interval '5 minutes',null),
 (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b1','Սպասող','worker',500,null,'x','waiting',now()-interval '4 days',now()-interval '3 days'),
 (gen_random_uuid(),'00000000-0000-0000-0000-0000000000b1','Տալու','worker',700,700,'x','approved',now()-interval '4 hours',now()-interval '2 hours');
insert into appeals(staff_id,staff_name,kind,body,status,created_at) values ('00000000-0000-0000-0000-0000000000b1','Բ1','problem','խնդիր',  'new',now()-interval '4 hours');
delete from notify_queue;
create function pg_temp.ok(t text, b boolean) returns text language sql as $$ select case when b then 'ok   ' else 'FAIL ' end||t $$;
-- ночь: ничего
create or replace function public._remind_ok(p_at timestamptz) returns boolean language sql immutable as $$ select false $$;
select pg_temp.ok('ночью молчим', req_reminders()=0 and appeal_reminders()=0 and (select count(*) from notify_queue)=0);
create or replace function public._remind_ok(p_at timestamptz) returns boolean language sql immutable as $$ select true $$;
select req_reminders(), appeal_reminders();
select to_admins, link, title, replace(body,E'\n',' | ') from notify_queue order by id;
select pg_temp.ok('директору одно на 4 запроса + одно по обращению, кассиру одно', (select count(*) filter (where to_admins and link='req')=1 and count(*) filter (where to_admins and link='appeal')=1 and count(*) filter (where not to_admins)=1 from notify_queue));
select pg_temp.ok('сразу повторно молчим', req_reminders()=0 and appeal_reminders()=0);
update cash_requests set last_reminded_at=now()-interval '4 hours', created_at=now()-interval '2 days', decided_at=coalesce(decided_at,null) where status='forwarded';
update cash_requests set last_reminded_at=now()-interval '90 minutes' where status='approved';
select 'шлёт', req_reminders();
select pg_temp.ok('через 4 ч по старым (больше суток) директору молчим, кассиру напоминаем', (select count(*) from notify_queue where to_admins and link='req')=1 and (select count(*) from notify_queue where not to_admins)=2);
update cash_requests set last_reminded_at=now()-interval '21 hours' where status='forwarded';
select 'шлёт', req_reminders();
select pg_temp.ok('через сутки снова одно', (select count(*) from notify_queue where to_admins and link='req')=2);
insert into cash_request_log(request_id,actor_role,kind,body,at) select id,'cashier','text','նոր',now() from cash_requests where status='waiting';
update cash_requests set last_reminded_at=null where status='waiting';
delete from notify_queue;
select req_reminders(), title from (select 1) q left join notify_queue on false;
select title from notify_queue;
update cash_requests set status='rejected';
delete from notify_queue;
select pg_temp.ok('нет ждущих — молчим', req_reminders()=0 and (select count(*) from notify_queue)=0);
-- доступ к деньгам на руках
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b2'; select pg_temp.ok('посторонний не видит', (select count(*) from place_cash_hand)=0);
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b1'; select pg_temp.ok('тот, у кого деньги, видит', (select count(*) from place_cash_hand)=1);
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b3'; select pg_temp.ok('ответственный видит', (select count(*) from place_cash_hand)=1);
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000c1'; select pg_temp.ok('кассир видит', (select count(*) from place_cash_hand)=1);
-- «наш объект»
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b2'; select 'посторонний:', place_own_set('10000000-0000-0000-0000-000000000002',true,'web');
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000c1'; select 'кассир без PIN:', place_own_set('10000000-0000-0000-0000-000000000002',true,'web');
reset role; update staff set web_access=true, cash_pin_hash='x', cash_unlock_until=now()+interval '5 minutes' where is_cashier; set local role authenticated;
select 'кассир:', place_own_set('10000000-0000-0000-0000-000000000002',true,'web'), (select dir_own from places where name='Obj2');
select 'повтор:', place_own_set('10000000-0000-0000-0000-000000000002',true,'web');
reset role; select 'журнал:', actor, title, changes from admin_log where tbl='places'; set local role authenticated;
-- удаление объекта
set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';
select pg_temp.ok('директор видит', (select count(*) from place_cash_hand)=1);
savepoint d; delete from places where name='Obj1'; rollback to d;
delete from places where name='Obj2'; select pg_temp.ok('Obj1 цел, Obj2 удалён', (select string_agg(name,',') from places)='Obj1');
reset role; set local role anon; select has_function_privilege('anon','public.place_own_set(uuid,boolean,text)','execute') anon_own, has_function_privilege('authenticated','public.req_reminders()','execute') auth_rem;
rollback;
