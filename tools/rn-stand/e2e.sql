delete from staff; delete from admins; delete from places;
insert into auth.users(id,email) select x::uuid, x from unnest(array['00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b3']) x on conflict do nothing;
insert into admins(user_id,name) values ('00000000-0000-0000-0000-0000000000a1','Ստեփան Փորձյան');
insert into staff(id,name,phone,status,is_cashier) values ('00000000-0000-0000-0000-0000000000c1','Թամարա Փորձյան','901','approved',true),('00000000-0000-0000-0000-0000000000b1','Վիգեն Փորձյան','902','approved',false),('00000000-0000-0000-0000-0000000000b2','Արսեն Փորձյան','903','approved',false),('00000000-0000-0000-0000-0000000000b3','Հայկուհի Փորձյան','904','approved',false);
insert into stage_role_staff(firm,role,staff_id) values ('ae','design','00000000-0000-0000-0000-0000000000b3') on conflict do nothing;
-- проверки кассы на копии: PIN и код кассира здесь не вводятся
create or replace function public._cash_guard(s public.staff, p_device text) returns text language sql as $$ select null::text $$;
