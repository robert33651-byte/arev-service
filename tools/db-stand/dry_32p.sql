-- 32p: топливо только по одометру. Откатывается.
begin;
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:b1,:a1]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status) values (:b1,'Վիգեն Փորձյան','902','approved') on conflict (id) do update set status='approved';
update staff set kind='field', fuel_rate=5000, fuel_from='2026-12-10 12:00+04' where id=:b1;
delete from shifts where staff_id=:b1;
insert into shifts(staff_id,start_at,end_at,start_odo,end_odo,gps_km,start_photo,no_car) values
 (:b1,'2026-12-09 09:00+04','2026-12-09 18:00+04',900,1000,90,'x',false),   -- до выдачи: не считается
 (:b1,'2026-12-10 09:00+04','2026-12-10 15:00+04',1000,1060,null,'x',false),-- день выдачи: половина времени = 30
 (:b1,'2026-12-11 09:00+04','2026-12-11 18:00+04',1100,1200,40,'x',false),  -- GPS меньше: 100
 (:b1,'2026-12-12 09:00+04','2026-12-12 18:00+04',1200,1201,80,'x',false),  -- GPS больше: 1
 (:b1,'2026-12-13 09:00+04','2026-12-13 18:00+04',1300,null,55,'x',false),  -- нет вечернего: 0
 (:b1,'2026-12-14 09:00+04','2026-12-14 18:00+04',null,null,55,null,true),  -- без машины: 0
 (:b1,now()-interval '3 hours',null,1400,null,null,'x',false);              -- сегодня не закрыт: 0
insert into track_points(staff_id,at,device_at,lat,lng) select :b1, now()-i*interval '10 minutes', now()-i*interval '10 minutes', 40.18+i*0.01, 44.5 from generate_series(0,12) i;
select set_config('request.jwt.claim.sub',:b1,true), set_config('request.jwt.claims',json_build_object('sub',:b1::uuid,'role','authenticated')::text,true);
set local role authenticated;
select 'работник: 131 км, 6550' t, (r->>'km')::int=131 and (r->>'due')::int=6550 ok, r from fuel_bal_my() r;
select 'работнику список всех закрыт' t, fuel_bal_all()='[]'::jsonb ok;
reset role;
select set_config('request.jwt.claim.sub',:a1,true), set_config('request.jwt.claims',json_build_object('sub',:a1::uuid,'role','authenticated')::text,true);
set local role authenticated;
select 'директор видит то же' t, (x->>'km')::int=131 ok from jsonb_array_elements(fuel_bal_all()) x where x->>'staff_id'=:b1;
reset role;
select 'anon/authenticated напрямую закрыты' t, not has_function_privilege('anon','_fuel_bal(uuid)','execute') and not has_function_privilege('authenticated','_fuel_bal(uuid)','execute') ok;
rollback;
