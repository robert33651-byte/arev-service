-- 32q: «Նոր հայտ» стикером внутри объекта. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set b2 '''00000000-0000-0000-0000-0000000000b2'''
\set b3 '''00000000-0000-0000-0000-0000000000b3'''
\set o  '''10000000-0000-0000-0000-0000000000e1'''
\set h  '''10000000-0000-0000-0000-0000000000e2'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:c1,:b1,:b2,:b3]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier) values (:c1,'Թամարա Փորձյան','901','approved',true),(:b1,'Վիգեն Փորձյան','902','approved',false),(:b2,'Արմեն Փորձյան','903','approved',false),(:b3,'Նոր Փորձյան','904','pending',false) on conflict (id) do update set status=excluded.status,is_cashier=excluded.is_cashier;
insert into places(id,name,client_name,phone,address,lat,lng,firm,kind,holder_id,holder_name,stage,stage_at,dir_own) values
 (:o,'Իվան Փորձյան','Իվան Փորձյան','091 000000','Աբովյան 5',40.18,44.51,'eb','client',:b1,'Վիգեն Փորձյան',3,now(),false),
 (:h,'Գրասենյակ փորձ',null,null,null,40.18,44.51,'ae','client',null,null,null,null,true);
create temp table z(ord serial, t text, ok boolean, x text);grant all on z to public;grant usage on sequence z_ord_seq to public;
create temp table v(k text primary key, id uuid);grant all on v to public;
create function pg_temp.su(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);end $$;
-- чужой (не ответственный) работник создаёт заявку на соседний дом
select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'без описания нельзя', r->>'error'='NEED_NOTE', r::text from lead_from_place(:o,'Իվան Փորձյան','091 000000','Աբովյան 7',40.181,44.512,'  ','eb') r;
insert into z(t,ok,x) select 'без компании нельзя', r->>'error'='NEED_FIRM', r::text from lead_from_place(:o,'Իվան Փորձյան','091','Աբովյան 7',null,null,'կայան',null) r;
insert into z(t,ok,x) select 'в «нашем» объекте нельзя', r->>'error'='OWN_PLACE', r::text from lead_from_place(:h,'Ա','1','Բ',null,null,'կայան','ae') r;
insert into v select 'l',(lead_from_place(:o,'Իվան Փորձյան','091 000000','Աբովյան 7',40.181,44.512,'Նոր կայան հարևան տանը','eb',null,'offer')->>'id')::uuid;
insert into z(t,ok,x) select 'двойное нажатие не создаёт вторую', r->>'error'='DUPLICATE', r::text from lead_from_place(:o,'Իվան Փորձյան','091 000000','Աբովյան 7',40.181,44.512,'Նոր կայան','eb') r;
insert into z(t,ok,x) select 'заявка у автора', r.holder_id=auth.uid() and r.found_by=auth.uid() and r.need_meas and r.address='Աբովյան 7' and r.firm='eb' and r.need='offer', r.stage from leads r, v where r.id=v.id;
reset role;
insert into z(t,ok,x) select 'стикер один, ссылка верная', count(*)=1 and min(m.ref_id::text)=(select id::text from v), min(m.body) from place_msgs m where place_id=:o and ref_kind='lead';
insert into z(t,ok,x) select 'кассиру и директору ушли уведомления', count(*) filter (where to_admins)>=1 and count(*) filter (where to_staff=:c1)>=1, count(*)::text from notify_queue where title like 'Նոր հայտ%' and body like 'Իվան%';
-- кто видит стикер; сумм нет
do $$ declare u text; r jsonb; m uuid; s text; begin select id into m from place_msgs where ref_kind='lead' and place_id='10000000-0000-0000-0000-0000000000e1';
 foreach u in array array['a1','c1','b1','b2','b3'] loop perform pg_temp.su(('00000000-0000-0000-0000-0000000000'||u)::uuid); set local role authenticated;
  r:=sticker_detail(m); insert into z(t,ok,x) values (u||': окно стикера', case when u='b3' then r ? 'error' else r->>'st'='meas' and r->>'lead_id' is not null and not r ? 'price' end, left(r::text,150));
  select x->>'st' into s from jsonb_array_elements(place_stickers('10000000-0000-0000-0000-0000000000e1')) x where x->>'ref_kind'='lead'; insert into z(t,ok,x) values (u||': состояние в ленте', case when u='b3' then s is null else s='meas' end, s);
  r:=lead_view((select id from v)); insert into z(t,ok,x) values (u||': карточка — откуда заявка', case when u='b3' then r ? 'error' else r->>'from_name'='Իվան Փորձյան' and not r ? 'price' end, r->>'from_name'); reset role; end loop; end $$;
-- что перенести: у всех работников одинаково, без цен (запись 808)
insert into leads(id,staff_id,staff_name,holder_id,client_name,price,stage,firm,place_id,docs,photos) values ('20000000-0000-0000-0000-0000000000e7',:b1,'Վիգեն Փորձյան',:b1,'Իվան Փորձյան',777123,'object','ae',:o,
 '{"pass":{"path":"q/pass.jpg"},"hec":{"v":"12345"}}','[{"path":"q/roof.jpg"},{"path":"q/pass.jpg","doc":"pass"}]');
create temp table c(u text, r jsonb, f boolean);grant all on c to public;
do $$ declare u text; begin foreach u in array array['a1','c1','b1','b2','b3'] loop perform pg_temp.su(('00000000-0000-0000-0000-0000000000'||u)::uuid); set local role authenticated;
  insert into c values (u, place_carry('10000000-0000-0000-0000-0000000000e1'), _lead_photo_ok('q/pass.jpg')); reset role; end loop; end $$;
insert into z(t,ok,x) select 'перенос: посторонний работник видит то же, что ведущий клиента', (select r from c where u='b2')=(select r from c where u='b1') and (select r->0->'docs'->'pass'->>'path' from c where u='b2')='q/pass.jpg' and (select f from c where u='b2'), (select r::text from c where u='b2');
insert into z(t,ok,x) select 'перенос: цены нет', bool_and(r::text !~ '777123'), '' from c;
insert into z(t,ok,x) select 'перенос: неподтверждённому закрыто', r='[]'::jsonb and not f, r::text from c where u='b3';
insert into z(t,ok,x) select 'перенос: без входа закрыто', not has_function_privilege('anon','place_carry(uuid)','execute'), '';
-- недостающие документы добавляет любой работник (запись 812)
select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'документы: посторонний добавляет текст', (r->>'ok')='true', r::text from lead_doc_set('20000000-0000-0000-0000-0000000000e7','phone1','091 111111') r;
insert into z(t,ok,x) select 'документы: посторонний добавляет фото из своей папки', (r->>'ok')='true', r::text from lead_doc_set('20000000-0000-0000-0000-0000000000e7','cert',null,'00000000-0000-0000-0000-0000000000b2/c.jpg') r;
insert into z(t,ok,x) select 'документы: чужая папка — нельзя', r->>'error'='NEED_FILE', r::text from lead_doc_set('20000000-0000-0000-0000-0000000000e7','copass',null,'00000000-0000-0000-0000-0000000000b1/c.jpg') r;
insert into z(t,ok,x) select 'документы: карточка показывает их, цены нет', r->'docs'->'phone1'->>'v'='091 111111' and r::text !~ '777123', '' from lead_view('20000000-0000-0000-0000-0000000000e7') r;
reset role; select pg_temp.su(:b3); set local role authenticated;
insert into z(t,ok,x) select 'документы: неподтверждённому нельзя', r->>'error'='FORBIDDEN', r::text from lead_doc_set('20000000-0000-0000-0000-0000000000e7','phone2','1') r;
reset role;
insert into z(t,ok,x) select 'документы: прежние на месте', docs->'pass'->>'path'='q/pass.jpg' and docs->'hec'->>'v'='12345', '' from leads where id='20000000-0000-0000-0000-0000000000e7';
delete from leads where id='20000000-0000-0000-0000-0000000000e7';
-- путь до объекта: замер работником → касса → подтверждение
select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'замер по заявке', not r ? 'error', r::text from lead_meas_worker((select id from v),'Կայան 10 կՎտ',2500000,null,null,null) r; reset role;
insert into z(t,ok,x) select 'после замера: у кассира', _lead_st(l)='sent', _lead_st(l) from leads l, v where l.id=v.id;
update leads set stage='confirm' where id=(select id from v);
insert into z(t,ok,x) select 'ждёт подтверждения', _lead_st(l)='confirm', _lead_st(l) from leads l, v where l.id=v.id;
select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'стал объектом', r->>'stage'='object', r::text from lead_confirm((select id from v),true,null) r; reset role;
insert into z(t,ok,x) select 'новый объект: название с адресом, свои данные', p.name='Իվան Փորձյան · Աբովյան 7' and p.client_name='Իվան Փորձյան' and p.address='Աբովյան 7' and p.firm='eb' and p.lat=40.181 and p.holder_id=:b2, p.name||' '||coalesce(p.firm,'-') from places p join leads l on l.place_id=p.id, v where l.id=v.id;
insert into z(t,ok,x) select 'исходный объект не изменился', name='Իվան Փորձյան' and address='Աբովյան 5' and stage=3 and holder_id=:b1, name from places where id=:o;
insert into z(t,ok,x) select 'стикер ведёт в новый объект', (r->>'st')='object' and r->>'place_id' is not null, r->>'st' from (select pg_temp.su(:b1)) q, place_msgs m, sticker_detail(m.id) r where m.ref_kind='lead' and m.place_id=:o;
-- обычная заявка (не из объекта) — название как раньше
insert into leads(id,staff_id,staff_name,client_name,address,price,stage,firm) values ('20000000-0000-0000-0000-0000000000e1',:b2,'Արմեն Փորձյան','Իվան Փորձյան','Այլ 1',100,'confirm','ae');
select pg_temp.su(:b2); set local role authenticated; select lead_confirm('20000000-0000-0000-0000-0000000000e1',true,null) \g /dev/null
reset role;
insert into z(t,ok,x) select 'обычная заявка: название как раньше', p.name='Իվան Փորձյան', p.name from places p join leads l on l.place_id=p.id where l.id='20000000-0000-0000-0000-0000000000e1';
delete from places where id=:o; insert into z(t,ok,x) select 'удалили исходный объект — заявка цела', l.from_place is null and l.place_id is not null, '' from leads l, v where l.id=v.id;
select case when ok then 'ok   ' else 'ПЛОХО' end, t, x from z order by ord;
rollback;
