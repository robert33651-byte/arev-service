-- 32j: кто получает уведомление об ответе. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set b2 '''00000000-0000-0000-0000-0000000000b2'''
\set b3 '''00000000-0000-0000-0000-0000000000b3'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:c1,:b1,:b2,:b3]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier) values (:c1,'Թամարա Փորձյան','901','approved',true),(:b1,'Վիգեն Փորձյան','902','approved',false),(:b2,'Արմեն Փորձյան','903','approved',false),(:b3,'Հայկ Փորձյան','904','approved',false) on conflict (id) do update set status='approved',name=excluded.name,is_cashier=excluded.is_cashier;
insert into places(id,name,firm,holder_id) values ('10000000-0000-0000-0000-0000000000f1','Օբյեկտ 1','ae',:b3);
insert into place_msgs(id,place_id,staff_id,by_name,role,kind,body) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-0000000000f1',:b1,'Վիգեն Փորձյան','worker','text','Պետք է մալուխ'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-0000000000f1',null,'Ստեփան Փորձյան','admin','text','Շտապեք'),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-0000000000f1',:b3,'Հայկ Փորձյան','worker','text','Տեղում եմ'),
 ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-0000000000f1',null,'Համակարգ','system','sys','Փոխանցվել է');
insert into cash_requests(id,requester_id,requester_name,origin,amount_asked,purpose,status,place_id) values
 ('30000000-0000-0000-0000-000000000001',:b2,'Արմեն Փորձյան','cashier',7000,'x','forwarded','10000000-0000-0000-0000-0000000000f1'),
 ('30000000-0000-0000-0000-000000000002',null,'Рабочие','cashier',8000,'x','forwarded','10000000-0000-0000-0000-0000000000f1');
delete from notify_queue;
create function pg_temp.ok(t text, b boolean) returns text language sql as $$ select case when b then 'ok   ' else 'FAIL ' end||t $$;
create function pg_temp.q() returns text language sql as $$ select coalesce(string_agg(case when to_admins then 'АДМ' else (select split_part(name,' ',1) from staff where id=to_staff) end||': '||title||' / '||body||' ['||coalesce(link,'')||']',E'\n   ' order by id),'—') from notify_queue $$;
-- отправка и отметка под чужим входом, как из приложения
create function pg_temp.say(p_as uuid, p_to uuid, p_body text, p_kind text default 'text') returns jsonb language plpgsql as $$
declare c uuid := gen_random_uuid(); r jsonb; begin
 perform set_config('request.jwt.claim.sub', p_as::text, true); perform set_config('request.jwt.claims', json_build_object('sub',p_as,'role','authenticated')::text, true); set local role authenticated;
 r := place_msg_send('10000000-0000-0000-0000-0000000000f1', c, p_kind, p_body); if r ? 'error' then reset role; return r; end if;
 r := place_msg_reply('10000000-0000-0000-0000-0000000000f1', c, p_to);
 perform place_msg_reply('10000000-0000-0000-0000-0000000000f1', c, p_to);   -- повтор после обрыва связи
 reset role; return r; end $$;
create temp table z(n text, q text, c int);
create function pg_temp.run(n text, p_as uuid, p_to uuid, p_body text default 'Լավ') returns void language plpgsql as $$ declare r jsonb; begin delete from notify_queue; r := pg_temp.say(p_as,p_to,p_body); insert into z values (n||' '||coalesce(r->>'error',''), pg_temp.q(), (select count(*) from notify_queue)); end $$;
select pg_temp.run('директор → Վիգեն (не ответственный)',:a1,'20000000-0000-0000-0000-000000000001');
select pg_temp.run('директор → Հայկ (ответственный)',:a1,'20000000-0000-0000-0000-000000000003');
select pg_temp.run('Արմեն → Վիգեն',:b2,'20000000-0000-0000-0000-000000000001');
select pg_temp.run('Վիգեն → директор',:b1,'20000000-0000-0000-0000-000000000002');
select pg_temp.run('Վիգեն → сам себе',:b1,'20000000-0000-0000-0000-000000000001');
select pg_temp.run('директор → сам себе',:a1,'20000000-0000-0000-0000-000000000002');
select pg_temp.run('Թամարա → Վիգեն',:c1,'20000000-0000-0000-0000-000000000001');
select pg_temp.run('директор → запрос без стикера (Արմեն)',:a1,'30000000-0000-0000-0000-000000000001',E'↪ Արմեն: Գումարի հայտ · 7 000 ֏\nՍպասիր');
select pg_temp.run('директор → запрос кассы без работника',:a1,'30000000-0000-0000-0000-000000000002');
select pg_temp.run('директор → служебная строка',:a1,'20000000-0000-0000-0000-000000000004');
select n||E'\n   '||q from z;
select pg_temp.ok('не ответственный: ему «ответили» и ответственному «новая заметка»',(select c=2 and q like '%Վիգեն: Ստեփանը պատասխանել է ձեզ / Օբյեկտ 1 · Լավ [place:%' from z where n like 'директор → Վիգեն%'));
select pg_temp.ok('ответственному одно уведомление, и оно про ответ',(select c=1 and q like 'Հայկ: Ստեփանը պատասխանել է ձեզ%' from z where n like 'директор → Հայկ%'));
select pg_temp.ok('работник работнику',(select c=1 and q like 'Վիգեն: Արմենը պատասխանել է ձեզ%' from z where n like 'Արմեն →%'));
select pg_temp.ok('работник директору',(select c=1 and q like 'АДМ: Վիգենը պատասխանել է ձեզ%' from z where n like 'Վիգեն → директор%'));
select pg_temp.ok('себе не шлём',(select bool_and(q not like '%պատասխանել%') from z where n like '%сам себе%'));
select pg_temp.ok('касса: Թամարան',(select q like '%Վիգեն: Թամարան պատասխանել է ձեզ%' from z where n like 'Թամարա%'));
select pg_temp.ok('запрос без стикера: автору, без суммы',(select q like '%Արմեն: Ստեփանը պատասխանել է ձեզ / Օբյեկտ 1 · Սպասիր%' and q not like '%7 000%' from z where n like '%без стикера%'));
select pg_temp.ok('запрос кассы: кассиру',(select q like '%Թամարա: Ստեփանը%' from z where n like '%кассы без%'));
select pg_temp.ok('на служебную ответить нельзя',(select n like '%BAD_REF%' and q not like '%պատասխանել%' from z where n like '%служебная%'));
-- уже ушедшее «новая заметка» второй раз не дублируется
delete from notify_queue; create function pg_temp.sent() returns trigger language plpgsql as $$ begin new.sent_at := now(); return new; end $$; create trigger zz before insert on notify_queue for each row execute function pg_temp.sent();
select pg_temp.say(:a1,'20000000-0000-0000-0000-000000000003','Լավ2'); select pg_temp.ok('ответственный: первое уже ушло — второго нет',(select count(*)=1 from notify_queue)); drop trigger zz on notify_queue;
-- чужой номер отправки ничего не рассылает
insert into place_msgs(place_id,client_id,staff_id,by_name,role,kind,body) values ('10000000-0000-0000-0000-0000000000f1','40000000-0000-0000-0000-000000000001',:b2,'Արմեն Փորձյան','worker','text','чужое');
delete from notify_queue; select set_config('request.jwt.claim.sub',:b3,true),set_config('request.jwt.claims',json_build_object('sub',:b3)::text,true); set local role authenticated;
select place_msg_reply('10000000-0000-0000-0000-0000000000f1','40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001'); reset role;
select pg_temp.ok('чужое сообщение: уведомления нет',(select count(*)=0 from notify_queue));
-- клиент
insert into leads(id,client_name,staff_id,staff_name,holder_id,holder_name,firm,stage,log) values ('50000000-0000-0000-0000-000000000001','Հաճախորդ',:b3,'Հայկ Փորձյան',:b3,'Հայկ Փորձյան','ae','new',jsonb_build_array(jsonb_build_object('uid',:b1,'by','Վիգեն Փորձյան','msg',true,'text','Զանգեց','body','Զանգեց հաճախորդը'),jsonb_build_object('uid',:c1,'by','Թամարա Փորձյան','msg',true,'body','ok')));
create function pg_temp.ln(p_as uuid,t text) returns text language plpgsql as $$ begin delete from notify_queue; perform set_config('request.jwt.claim.sub',p_as::text,true); perform set_config('request.jwt.claims',json_build_object('sub',p_as)::text,true); set local role authenticated; perform lead_note('50000000-0000-0000-0000-000000000001',t); reset role; return pg_temp.q(); end $$;
create temp table y as select pg_temp.ln(:a1,E'↪ Վիգեն: Զանգեց հաճա…\nԵրբ՞') a; insert into y select pg_temp.ln(:b2,E'↪ Թամարա: ok\nԼավ'); insert into y select pg_temp.ln(:b2,'Սովորական');
select a from y;
select pg_temp.ok('клиент: автор узнаёт об ответе директора',(select bool_or(a like '%Վիգեն: Ստեփանը պատասխանել է ձեզ / Հաճախորդ · Երբ՞ [lead:%') from y)); select pg_temp.ok('клиент: кассиру второе не шлём',(select count(*)=1 from y where a like '%պատասխանել%'));
-- задание
insert into tasks(id,staff_id,staff2_id,title,status) values ('60000000-0000-0000-0000-000000000001',:b1,:b2,'Բերել մալուխ','new'); insert into task_log(task_id,actor_id,actor_name,actor_role,kind,body) values ('60000000-0000-0000-0000-000000000001',:b1,'Վիգեն Փորձյան','staff','text','Խանութում եմ');
delete from notify_queue; insert into task_log(task_id,actor_id,actor_name,actor_role,kind,body) values ('60000000-0000-0000-0000-000000000001',:b2,'Արմեն Փորձյան','staff','text',E'↪ Վիգեն: Խանութում եմ\nՍպասում եմ');
select pg_temp.q(); select pg_temp.ok('задание: второй исполнитель ответил первому',pg_temp.q() like 'Վիգեն: Արմենը պատասխանել է ձեզ / Բերել մալուխ · Սպասում եմ%');
select pg_temp.ok('имена: ',_reply_title('albert','admin')='Տնօրենը պատասխանել է ձեզ' and _reply_title('Անի Ա','worker')='Անին պատասխանել է ձեզ' and _reply_title('Գոռ','worker')='Գոռը պատասխանել է ձեզ');
select pg_temp.ok('anon закрыт',not has_function_privilege('anon','place_msg_reply(uuid,uuid,uuid)','execute') and not has_function_privilege('anon','lead_note(uuid,text,jsonb)','execute') and not has_function_privilege('authenticated','_quoted_uid(text,jsonb)','execute'));
rollback;
