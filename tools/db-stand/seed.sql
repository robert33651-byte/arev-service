insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','w1@x'),('22222222-2222-2222-2222-222222222222','w2@x'),('33333333-3333-3333-3333-333333333333','c@x');
insert into public.staff(id, name, phone, status, is_cashier) values
 ('11111111-1111-1111-1111-111111111111','Արսեն','37499111111','approved',false),
 ('22222222-2222-2222-2222-222222222222','Վիգեն','37499222222','approved',false),
 ('33333333-3333-3333-3333-333333333333','Թամարա','37499333333','approved',true);
insert into public.places(name, kind, firm, lat, lng, active, address) values ('Աբովյան 12','client','ae',40.2,44.6,true,'Աբովյան'),('Մասիս 5','client','eb',40.1,44.4,true,'Մասիս');
