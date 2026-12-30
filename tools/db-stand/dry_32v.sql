-- 32v + 32w: новые стадии Solar целиком — от заявки до архива. Запускать из корня репозитория на базе с 32u и 32v. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set b2 '''00000000-0000-0000-0000-0000000000b2'''
\set b3 '''00000000-0000-0000-0000-0000000000b3'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:c1,:b1,:b2,:b3]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier,web_access) values (:c1,'Թամարա Փորձյան','901','approved',true,false),(:b1,'Վիգեն Փորձյան','902','approved',false,false),(:b2,'Արսեն Փորձյան','903','approved',false,false),(:b3,'Հայկուհի Փորձյան','904','approved',false,false) on conflict (id) do update set status='approved',is_cashier=excluded.is_cashier;
delete from stage_role_staff where firm='ae' and role='design'; insert into stage_role_staff(firm,role,staff_id) values ('ae','design',:b3);
create temp table z(ord serial, t text, ok boolean, x text);grant all on z to public;grant usage on sequence z_ord_seq to public;
create temp table v(k text primary key, id uuid);grant all on v to public;
create function pg_temp.su(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);end $$;
create function pg_temp.v(x text) returns uuid language sql as $$ select id from v where k=x $$;
create function pg_temp.f(n text) returns jsonb language sql as $$ select jsonb_build_object('path',auth.uid()::text||'/'||n) $$;
-- до перехода: живые объекты и заявки по-старому
insert into places(id,name,firm,kind,stage,stage_done,stages_early) values ('10000000-0000-0000-0000-000000000001','Հին 4','ae','client',4,false,'{"6":{"by":"x"},"2":{"by":"x"}}'),('10000000-0000-0000-0000-000000000002','Հին 5','ae','client',5,false,'{}'),('10000000-0000-0000-0000-000000000003','Հին 7','ae','client',7,false,'{}'),('10000000-0000-0000-0000-000000000004','Հին ավարտ','ae','client',9,true,'{}'),('10000000-0000-0000-0000-000000000005','Էներգո','eb','client',4,false,'{}');
insert into leads(id,staff_id,staff_name,client_name,firm,stage,need_meas,work_stage) values ('20000000-0000-0000-0000-000000000001',:b1,'Վիգեն','Հին հայտ 1','ae','new',true,null),('20000000-0000-0000-0000-000000000002',:b1,'Վիգեն','Հին հայտ 2','ae','new',false,3),('20000000-0000-0000-0000-000000000004',:b1,'Վիգեն','Բանկում','ae','bank',false,null),('20000000-0000-0000-0000-000000000003',:b1,'Վիգեն','Էներգո հայտ','eb','new',false,1);
insert into z(t,ok,x) select 'до перехода новые заявки живут по-старому', not _s17_on() and work_stage is null, '' from leads where id='20000000-0000-0000-0000-000000000001';
\i supabase/migration_32w.sql
insert into z(t,ok,x) select 'объекты перешли: 4→30, 5→31, 7→33, готовый→36', string_agg(stage||case when stage_done then 'g' else '' end,',' order by id)='30,31,33,36g,4', string_agg(stage::text,',' order by id) from places where id::text like '10000000-0000-0000-0000-00000000000%';
insert into z(t,ok,x) select 'отметка «заранее» переехала на новый номер', stages_early='{"32":{"by":"x"}}', stages_early::text from places where name='Հին 4';
insert into z(t,ok,x) select 'заявки перешли, EnergoBuild не тронут', string_agg(work_stage||stage,',' order by id)='21new,23new,1new,23new', string_agg(work_stage||stage,',' order by id) from leads where id::text like '20000000%';
insert into z(t,ok,x) select 'старые названия стадий сохранены, сроков нет', (select count(*) from stage_defs where firm='ae0')=10 and (select count(*) from stage_defs where firm='ae')=17 and (select sum(lim_days) from stage_defs where firm='ae')=0, '';
-- новая заявка
select pg_temp.su(:b1); set local role authenticated;
insert into v select 'l',(lead_new_worker('Իվան Փորձյան','091 000000','Աբովյան 5',40.18,44.51,'Կայան','ae',null,null)->>'id')::uuid;
insert into z(t,ok,x) select 'новая заявка на 1-й стадии, номер есть, не хватает «откуда»', c->>'stage'='20' and (c->>'num')::int>0 and c->'miss'='["src"]' and (c->>'can')::boolean and (c->>'on')::boolean, c::text from stage_card(pg_temp.v('l')) c;
insert into z(t,ok,x) select 'без «откуда» не закрывается', r->>'error'='NEED_STEPS' and r->'miss'='["src"]', r::text from stage_pass(pg_temp.v('l'),null,:b1) r;
select step_set(pg_temp.v('l'),null,20,'src','{"v":"Ընկերոջ միջոցով"}');
insert into z(t,ok,x) select 'себе передать можно', r->>'stage'='21', r::text from stage_pass(pg_temp.v('l'),null,:b1,null,'d1') r;
insert into z(t,ok,x) select 'замер требует бланк', r->'miss'='["meas"]', r::text from stage_pass(pg_temp.v('l'),null,:b1,null,'d1') r;
select lead_form_set(pg_temp.v('l'),'{"ph":3}');
insert into z(t,ok,x) select 'после бланка — 3-я', r->>'stage'='22', r::text from stage_pass(pg_temp.v('l'),null,:b1,null,'d1') r;
insert into z(t,ok,x) select 'отметка «нужен замер» снята', not need_meas and staff_id=auth.uid(), '' from leads where id=pg_temp.v('l');
select step_set(pg_temp.v('l'),null,22,'d3','{"v":"yes"}');
insert into z(t,ok,x) select '3D нужно → ждёт файл и цену', c->'miss'='["price","d3file"]', c::text from stage_card(pg_temp.v('l')) c;
reset role;
insert into z(t,ok,x) select 'проектировщику пришло уведомление', count(*)=1, count(*)::text from notify_queue where to_staff=:b3 and title='Պետք է 3D մոդել';
select pg_temp.su(:b3); set local role authenticated;
insert into z(t,ok,x) select 'проектировщик прикладывает 3D, хотя заявка не у неё', r->>'ok'='true', r::text from step_set(pg_temp.v('l'),null,22,'d3file',pg_temp.f('m.pdf')) r;
insert into z(t,ok,x) select 'но цену и передачу — нет', step_set(pg_temp.v('l'),null,22,'price','{"v":"900000"}')->>'error'='NOT_HOLDER' and stage_pass(pg_temp.v('l'),null,:b3)->>'error'='NOT_HOLDER', '';
insert into z(t,ok,x) select 'цены в карточке нет ни у кого', stage_card(pg_temp.v('l'))::text !~ '900000', '';
insert into z(t,ok,x) select 'чужой файл нельзя', r->>'error'='BAD_FILE', r::text from step_set(pg_temp.v('l'),null,22,'offer','{"path":"00000000-0000-0000-0000-0000000000b1/x.pdf"}') r;
reset role; select pg_temp.su(:b1); set local role authenticated;
select step_set(pg_temp.v('l'),null,22,'price','{"v":"900000"}');
insert into z(t,ok,x) select 'цена указана, передано Арсену', r->>'stage'='23', r::text from stage_pass(pg_temp.v('l'),null,:b2,'զանգել առավոտյան','d1') r;
insert into z(t,ok,x) select 'у прежнего больше нет кнопки', not (c->>'can')::boolean, '' from stage_card(pg_temp.v('l')) c;
reset role; select pg_temp.su(:b2); set local role authenticated;
select step_set(pg_temp.v('l'),null,23,'pay','{"v":"credit"}'); select step_set(pg_temp.v('l'),null,23,'doc',pg_temp.f('d.pdf')); select stage_pass(pg_temp.v('l'),null,:b2,null,'d2');
select step_set(pg_temp.v('l'),null,24,'tp','{"v":"has"}');
insert into z(t,ok,x) select '«ՏՊ уже есть» требует документ', c->'miss'='["tpfile"]', c::text from stage_card(pg_temp.v('l')) c;
select step_set(pg_temp.v('l'),null,24,'tp','{"v":"apply"}');
insert into z(t,ok,x) select '«подаём мы» — дальше без документа', r->>'stage'='25', r::text from stage_pass(pg_temp.v('l'),null,:b2,null,'d2') r;
select step_set(pg_temp.v('l'),null,25,'fin','{"v":"credit"}');
insert into v select 'p',(r->>'place_id')::uuid from stage_pass(pg_temp.v('l'),null,:b2,null,'d2') r;
insert into z(t,ok,x) select 'закончил 6-ю — стал объектом сам, без директора', c->>'stage'='27' and c->>'holder'='Արսեն Փորձյան' and c->>'src'='Ընկերոջ միջոցով' and jsonb_array_length(c->'steps')>10, c::text from stage_card(null,pg_temp.v('p')) c;
reset role;
insert into z(t,ok,x) select 'ожидаемая оплата — кредит, на Solar', count(*)=1 and min(kind)='bank' and min(amount)=900000 and min(firm)='ae', '' from cash_expected where place_id=pg_temp.v('p');
insert into z(t,ok,x) select 'директор узнал о новом объекте', count(*)=1, count(*)::text from notify_queue where to_admins and link='place:'||pg_temp.v('p');
select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'старая кнопка передачи отвечает по новым правилам', r->>'error'='NEED_STEPS', r::text from place_pass(pg_temp.v('p'),:b2,null,'d2') r;
select step_set(null,pg_temp.v('p'),27,'crew','{"v":"yes"}'); select step_set(null,pg_temp.v('p'),27,'photo',pg_temp.f('a.jpg'));
insert into z(t,ok,x) select 'фото стадии видно в ленте', count(*)=1, '' from place_msgs where place_id=pg_temp.v('p') and kind='photo' and stage=27;
select stage_pass(null,pg_temp.v('p'),:b3,null,'d2');
reset role; select pg_temp.su(:b3); set local role authenticated;
select step_set(null,pg_temp.v('p'),28,'d3f','{"v":"no"}'); insert into z(t,ok,x) select '3D не нужно — пропуск', r->>'stage'='29', r::text from stage_pass(null,pg_temp.v('p'),:b2,null,'d3') r;
reset role; select pg_temp.su(:b2); set local role authenticated;
select step_set(null,pg_temp.v('p'),29,'mat','{"v":"30 պանել"}'); select stage_pass(null,pg_temp.v('p'),:b2,null,'d2');
insert into z(t,ok,x) select 'без ՏՊ доставка закрыта', r->>'error'='NEED_TP', r::text from stage_pass(null,pg_temp.v('p'),:b2,null,'d2') r;
insert into z(t,ok,x) select 'работник сам себе не разрешит', r->>'error'='FORBIDDEN', r::text from step_set(null,pg_temp.v('p'),30,'tp_ok','{}') r;
reset role; update staff set device_id='c' where id=:c1; select pg_temp.su(:c1); set local role authenticated;
insert into z(t,ok,x) select 'и кассир не обойдёт сменой стадии', place_stage_set(pg_temp.v('p'),31,false,null,'c')->>'error'='NEED_TP' and place_stage_early(pg_temp.v('p'),31,true,'c')->>'error'='NEED_TP', place_stage_set(pg_temp.v('p'),31,false,null,'c')::text||place_stage_early(pg_temp.v('p'),31,true,'c')::text;
insert into z(t,ok,x) select 'кассир может закончить стадию, но тоже не без ՏՊ', r->>'error'='NEED_TP', r::text from stage_pass(null,pg_temp.v('p'),:b2,null,'c') r;
reset role; select pg_temp.su(:a1); set local role authenticated;
insert into z(t,ok,x) select 'директор разрешает', r->>'ok'='true', r::text from step_set(null,pg_temp.v('p'),30,'tp_ok','{}') r;
reset role; select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'после разрешения — доставка', r->>'stage'='31', r::text from stage_pass(null,pg_temp.v('p'),:b2,null,'d2') r;
select step_set(null,pg_temp.v('p'),31,'photo',pg_temp.f('b.jpg'));
insert into z(t,ok,x) select 'обычного фото мало, нужна бирка', c->'miss'='["label"]', c::text from stage_card(null,pg_temp.v('p')) c;
select step_set(null,pg_temp.v('p'),31,'label',pg_temp.f('c.jpg')); select stage_pass(null,pg_temp.v('p'),:b2,null,'d2');
insert into place_msgs(place_id,staff_id,by_name,role,kind,path,stage,tag) select pg_temp.v('p'),:b2,'Արսեն','worker','photo','x/y.jpg',32,'stage' where false; -- лента пишется функциями
reset role; insert into place_msgs(place_id,staff_id,by_name,role,kind,path,stage,tag) values (pg_temp.v('p'),:b2,'Արսեն Փորձյան','worker','photo','q/cam.jpg',32,'stage'); select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'фото, снятое в ленте, тоже засчитывается', stage_card(null,pg_temp.v('p'))->'pics'->0->>'path'='q/cam.jpg' and r->>'stage'='33', r::text from stage_pass(null,pg_temp.v('p'),:b2,null,'d2') r;
select step_set(null,pg_temp.v('p'),33,'photo',pg_temp.f('e.jpg')); select stage_pass(null,pg_temp.v('p'),:b2,null,'d2');
select step_set(null,pg_temp.v('p'),34,'fdoc','{"v":"both"}'); select step_set(null,pg_temp.v('p'),34,'hecfile',pg_temp.f('g.pdf'));
insert into z(t,ok,x) select 'нужны оба — банка не хватает', c->'miss'='["bankfile"]', c::text from stage_card(null,pg_temp.v('p')) c;
insert into z(t,ok,x) select 'лишний файл можно убрать, из ленты тоже', step_del((select (e->>'id')::bigint from jsonb_array_elements(stage_card(null,pg_temp.v('p'))->'steps') e where e->>'key'='hecfile'))->>'ok'='true', '';
insert into z(t,ok,x) select 'в ленте его нет', count(*)=0, '' from place_msgs where place_id=pg_temp.v('p') and path like '%/g.pdf';
insert into z(t,ok,x) select 'из законченной стадии не убрать', step_del((select (e->>'id')::bigint from jsonb_array_elements(stage_card(null,pg_temp.v('p'))->'steps') e where e->>'key'='label'))->>'error'='STAGE_DONE', '';
select step_set(null,pg_temp.v('p'),34,'fdoc','{"v":"bank"}'); select step_set(null,pg_temp.v('p'),34,'bankfile',pg_temp.f('h.pdf')); select stage_pass(null,pg_temp.v('p'),:b2,null,'d2');
select step_set(null,pg_temp.v('p'),35,k,case when k in ('login','pass') then '{"v":"solar-1"}'::jsonb else pg_temp.f(k||'.jpg') end) from unnest(array['inv','mppt','login','pass','final']) k;
insert into z(t,ok,x) select 'инвертор: всё есть → оплата', r->>'stage'='36', r::text from stage_pass(null,pg_temp.v('p'),:b2,null,'d2') r;
insert into z(t,ok,x) select 'пока деньги не получены, не закрывается', r->'miss'='["paid"]', r::text from stage_pass(null,pg_temp.v('p'),null,null,'d2') r;
reset role; update cash_expected set status='received' where place_id=pg_temp.v('p'); select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'деньги получены — объект закрыт', r->>'done'='true', r::text from stage_pass(null,pg_temp.v('p'),null,null,'d2') r;
reset role; select pg_temp.su(:b1); set local role authenticated;
insert into z(t,ok,x) select 'пароль инвертора видит и другой работник', c->'steps' @> '[{"key":"pass","val":{"v":"solar-1"}}]' and (c->>'done')::boolean, '' from stage_card(null,pg_temp.v('p')) c;
reset role; insert into leads(id,staff_id,staff_name,client_name,firm,stage,need_meas,work_stage) values ('20000000-0000-0000-0000-000000000009',:b1,'Վիգեն','Հին ճանապարհով','ae','new',false,22); insert into places(id,name,kind) values ('10000000-0000-0000-0000-000000000009','Հին ճանապարհով','client'); update leads set place_id='10000000-0000-0000-0000-000000000009',stage='object' where id='20000000-0000-0000-0000-000000000009';
insert into z(t,ok,x) select 'привязка заявки к объекту старым путём — сразу 8-я', stage=27, stage::text from places where id='10000000-0000-0000-0000-000000000009';
select pg_temp.su(:b1); set local role authenticated;
-- ՏՊ заранее закрывает 11-ю
insert into v select 'l2',(lead_new_worker('Երկրորդ Փորձյան','092','Կոմիտաս 1',null,null,'Կայան','ae',null,null)->>'id')::uuid;
reset role; update leads set work_stage=24,need_meas=false,price=100,src='x' where id=pg_temp.v('l2'); select pg_temp.su(:b1); set local role authenticated;
select step_set(pg_temp.v('l2'),null,24,'tp','{"v":"has"}'); select step_set(pg_temp.v('l2'),null,24,'tpfile',pg_temp.f('tp.pdf')); select stage_pass(pg_temp.v('l2'),null,:b1,null,'d1'); select step_set(pg_temp.v('l2'),null,25,'fin','{"v":"advance"}');
insert into v select 'p2',(stage_pass(pg_temp.v('l2'),null,:b1,null,'d1')->>'place_id')::uuid;
reset role; update places set stage=29 where id=pg_temp.v('p2'); select pg_temp.su(:b1); set local role authenticated; select step_set(null,pg_temp.v('p2'),29,'mat','{"v":"x"}');
insert into z(t,ok,x) select 'ՏՊ был на 5-й → 11-я пропущена', r->>'stage'='31', r::text from stage_pass(null,pg_temp.v('p2'),:b1,null,'d1') r;
-- старое приложение: замер без бланка
insert into v select 'l3',(lead_new_worker('Երրորդ Փորձյան','093','Կոմիտաս 2',null,null,'Կայան','ae',null,null)->>'id')::uuid;
insert into z(t,ok,x) select 'старое приложение: замер отправлен → 3-я стадия', lead_meas_worker(pg_temp.v('l3'),'կայան',500,null,null,null)->>'ok'='true', '';
insert into z(t,ok,x) select 'и не зависла', c->>'stage'='22', c::text from stage_card(pg_temp.v('l3')) c;
insert into v select 'l4',(lead_new_worker('Էներգո Փորձյան','094','Կոմիտաս 3',null,null,'Կայան','eb',null,null)->>'id')::uuid;
insert into z(t,ok,x) select 'EnergoBuild без новых стадий', not (c->>'on')::boolean and c->>'stage' is null, c::text from stage_card(pg_temp.v('l4')) c;
reset role;
insert into z(t,ok,x) select 'номера разные и по порядку', count(distinct num)=count(*) and count(*) filter (where num is null)=0, '' from leads;
insert into z(t,ok,x) select 'anon закрыт, таблица закрыта', not has_function_privilege('anon','stage_card(uuid,uuid)','execute') and not has_function_privilege('authenticated','_s17_to_place(leads,text,text,staff)','execute') and not has_table_privilege('authenticated','stage_steps','select'), '';
select case when ok then 'ok   ' else 'ПЛОХО ' end||t||case when ok then '' else ' · '||coalesce(x,'') end from z order by ord;
rollback;
