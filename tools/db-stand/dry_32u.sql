-- 32u: бланк замера. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set b2 '''00000000-0000-0000-0000-0000000000b2'''
\set b3 '''00000000-0000-0000-0000-0000000000b3'''
\set o  '''10000000-0000-0000-0000-0000000000e1'''
\set l  '''20000000-0000-0000-0000-0000000000e1'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:b1,:b2,:b3]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status) values (:b1,'Վիգեն Փորձյան','902','approved'),(:b2,'Արմեն Փորձյան','903','approved'),(:b3,'Նոր Փորձյան','904','pending') on conflict do nothing;
insert into leads(id,staff_id,staff_name,holder_id,holder_name,client_name,firm,stage,need_meas,docs,photos,log) values (:l,:b1,'Վիգեն Փորձյան',:b1,'Վիգեն Փորձյան','Իվան Փորձյան','ae','new',true,'{"hec":{"v":"12345"}}','[]','[]');
create temp table z(ord serial, t text, ok boolean, x text);grant all on z to public;grant usage on sequence z_ord_seq to public;
create function pg_temp.su(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);end $$;
\set f '''{"ph":3,"roofs":[{"l":"12","w":"7,5","h":"6","a":"15"},{"l":"","w":""},{"l":"4","w":"3","a":"0"}],"obst":[{"l":"1","w":"0.6","h":"1.5","pos":"Հյուսիսային կողմ"}],"obst_no":true,"cab":{"dc":"18","ac":"25","ge":"no","le":"abc"},"note":"  Մուտքը բակից  ","price":500000,"sketch":"00000000-0000-0000-0000-0000000000b1/lead-1.png"}'''
select pg_temp.su(:b1); set local role authenticated;
insert into z(t,ok,x) select 'пустой бланк не принимается', r->>'error'='EMPTY', r::text from lead_form_set(:l,'{"roofs":[{}],"price":5}') r;
insert into z(t,ok,x) select 'бланк записан', r->>'ok'='true', r::text from lead_form_set(:l,:f) r;
insert into z(t,ok,x) select 'поля верные: запятая, пустая строка, плоская крыша, лишнее отброшено', (f-'at')='{"ph":3,"roofs":[{"l":12,"w":7.5,"h":6,"a":15},{"l":4,"w":3,"a":0}],"obst":[{"l":1,"w":0.6,"h":1.5,"pos":"Հյուսիսային կողմ"}],"cab":{"dc":18,"ac":25,"ge":"no"},"note":"Մուտքը բակից","sketch":"00000000-0000-0000-0000-0000000000b1/lead-1.png","by":"Վիգեն Փորձյան"}'::jsonb, f::text from (select lead_form_get(:l)->'form' f) q;
insert into z(t,ok,x) select 'повтор того же не пишет вторую строку', r->>'same'='true', r::text from lead_form_set(:l,:f) r;
insert into z(t,ok,x) select 'код ՀԷՑ и клиент отдаются вместе', r->>'hec'='12345' and r->>'client_name'='Իվան Փորձյան', r::text from lead_form_get(:l) r;
reset role; select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'другой работник видит и правит, чертёж остаётся', r->>'ok'='true', r::text from lead_form_set(:l,jsonb_set(:f::jsonb,'{ph}','1')) r;
insert into z(t,ok,x) select 'чужой файл подставить нельзя', r->>'error'='BAD_FILE', r::text from lead_form_set(:l,jsonb_set(:f::jsonb,'{sketch}','"00000000-0000-0000-0000-0000000000a1/x.png"')) r;
reset role; select pg_temp.su(:b3); set local role authenticated;
insert into z(t,ok,x) select 'неподтверждённому закрыто', lead_form_get(:l)->>'error'='FORBIDDEN' and lead_form_set(:l,:f)->>'error'='FORBIDDEN', '';
reset role;
insert into z(t,ok,x) select 'чертёж один раз в файлах, история двумя строками', jsonb_array_length(photos)=1 and jsonb_array_length(log)=2, photos::text||log::text from leads where id=:l;
insert into places(id,name,firm,kind) values (:o,'Փորձ','ae','client'); update leads set place_id=:o, stage='object' where id=:l;
select pg_temp.su(:b2); set local role authenticated;
insert into z(t,ok,x) select 'бланк виден из объекта', r->'form'->>'ph'='1', r::text from lead_form_get(null,:o) r;
insert into z(t,ok,x) select 'правка после объекта принимается', r->>'ok'='true', r::text from lead_form_set(:l,'{"ph":3}') r;
insert into z(t,ok,x) select 'и пишется в ленту', count(*)=1, count(*)::text from place_msgs where place_id=:o and body like 'Չափագրման ձևաթուղթը փոփոխվել է%';
reset role;
insert into z(t,ok,x) select 'anon закрыт', not has_function_privilege('anon','lead_form_set(uuid,jsonb)','execute') and not has_function_privilege('anon','lead_form_get(uuid,uuid)','execute'), '';
select case when ok then 'ok   ' else 'ПЛОХО ' end||t||case when ok then '' else ' · '||coalesce(x,'') end from z order by ord;
rollback;
