-- 32t: ежемесячные расходы: частичные оплаты, остаток, перенос, деление общей строки. Откатывается.
begin;
\set o '''10000000-0000-0000-0000-0000000000f7'''
insert into auth.users(id,email) select ('00000000-0000-0000-0000-0000000000'||x)::uuid, x||'t' from unnest(array['a1','c1','b1']) x on conflict do nothing;
insert into admins(user_id,name) values ('00000000-0000-0000-0000-0000000000a1','Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier,kind,web_access) values ('00000000-0000-0000-0000-0000000000c1','Թամարա Փորձյան','901','approved',true,'office',true),('00000000-0000-0000-0000-0000000000b1','Վիգեն Փորձյան','902','approved',false,'field',false)
 on conflict (id) do update set status='approved',is_cashier=excluded.is_cashier,web_access=excluded.web_access;
update staff set cash_pin_hash='x' where id='00000000-0000-0000-0000-0000000000c1';
update staff set cash_unlock_until=now()+interval '5 minutes', cash_unlock_sid='50000000-0000-0000-0000-000000000001' where id='00000000-0000-0000-0000-0000000000c1';
insert into places(id,name,firm,dir_own,kind) values (:o,'Գրասենյակ','ae',true,'client'); update config set office_place=:o, req_strict=true where id=1;
insert into cash_ledger(kind,amount,by_name,purpose,partner) values ('topup',100000,'Թամարա','x','x');
delete from fixed_costs;
insert into fixed_costs(id,name,amount,firm,cat) values ('40000000-0000-0000-0000-000000000001','Վարկ',5000,'ae','loan'),('40000000-0000-0000-0000-000000000002','Վարկ',2000,'eb','loan'),('40000000-0000-0000-0000-000000000003','Աշխատավարձ',9000,'common',null);
create temp table z(n serial, t text, ok boolean, x text); grant all on z to public; grant all on sequence z_n_seq to public;
create function pg_temp.su(u text) returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000'||u,true);
 perform set_config('request.jwt.claims',json_build_object('sub','00000000-0000-0000-0000-0000000000'||u,'role','authenticated','session_id','50000000-0000-0000-0000-000000000001')::text,true); set local role authenticated; end $$;
create function pg_temp.rw(i text) returns jsonb language sql as $$ select e from jsonb_array_elements(fixed_state()->'rows') e where e->>'id'=i $$;
create function pg_temp.pay(r jsonb, h text, m int) returns jsonb language sql as $$ select e from jsonb_array_elements(r->'pays') e where e->>'how'=h and (e->>'amount')::int=m $$;
do $$ declare a text:='40000000-0000-0000-0000-000000000001'; b text:='40000000-0000-0000-0000-000000000002'; g text:='40000000-0000-0000-0000-000000000003'; r jsonb; q uuid; box0 bigint; pid uuid; cur text;
begin
 box0 := _cash_box(); cur := _ym(now());
 perform pg_temp.su('c1');
 r := fixed_pay(a::uuid,500,'transfer','web'); insert into z(t,ok,x) values ('частичная оплата переводом', (r->>'left')::int=4500 and (r->>'paid')::int=500, r::text);
 r := fixed_pay(b::uuid,200,'transfer','web'); insert into z(t,ok,x) values ('вторая компания отдельно', (r->>'left')::int=1800, r::text);
 r := fixed_pay(a::uuid,4501,'transfer','web'); insert into z(t,ok,x) values ('больше остатка нельзя', r->>'error'='TOO_MUCH', r::text);
 r := fixed_pay(g::uuid,100,'transfer','web'); insert into z(t,ok,x) values ('общую сначала разделить', r->>'error'='NEED_FIRM', r::text);
 r := fixed_pay(b::uuid,1000,'cash','web'); insert into z(t,ok,x) values ('из кассы: ждёт директора, остаток прежний', (r->>'wait')::int=1000 and (r->>'left')::int=1800, r::text);
 r := fixed_pay(b::uuid,900,'transfer','web'); insert into z(t,ok,x) values ('ждущее второй раз не оплатить', r->>'error'='TOO_MUCH', r::text);
 r := fixed_state(); insert into z(t,ok,x) values ('кассир видит таблицу', jsonb_array_length(r->'rows')=3, r::text);
 reset role;
 select req_id into q from fixed_pays where how='cash'; 
 insert into z(t,ok,x) select 'запрос: офис, компания строки, у директора', r2.place_id='10000000-0000-0000-0000-0000000000f7' and r2.firm='eb' and r2.status='forwarded', to_jsonb(r2)::text from cash_requests r2 where id=q;
 insert into z(t,ok,x) values ('перевод кассу не тронул', _cash_box()=box0, '');
 perform pg_temp.su('a1'); r := req_decide(q,'approve'); r := pg_temp.rw(b); insert into z(t,ok,x) values ('одобрено: остаток уменьшился', (r->>'left')::int=800 and (r->>'wait')::int=0 and pg_temp.pay(r,'cash',1000)->>'st'='appr', r::text);
 r := fixed_pay(a::uuid,10,'cash',null); insert into z(t,ok,x) values ('директор из кассы не платит', r->>'error'='NOT_CASHIER', r::text);
 perform pg_temp.su('c1'); r := req_issue(q,'web'); r := pg_temp.rw(b); insert into z(t,ok,x) values ('выдано: оплачено, остаток тот же', (r->>'left')::int=800 and pg_temp.pay(r,'cash',1000)->>'st'='paid', r::text);
 pid := (pg_temp.pay(r,'cash',1000)->>'id')::uuid; r := fixed_pay_void(pid,'web'); insert into z(t,ok,x) values ('решённую оплату не отменить', r->>'error'='ALREADY_DECIDED', r::text);
 reset role; insert into z(t,ok,x) select 'касса уменьшилась на выдачу, компания EnergoBuild', _cash_box()=box0-1000 and l.firm='eb', to_jsonb(l)::text from cash_ledger l join cash_requests c on c.issue_id=l.id where c.id=q;
 perform pg_temp.su('c1'); r := fixed_pay(b::uuid,300,'cash','web'); pid := (pg_temp.pay(r,'cash',300)->>'id')::uuid; r := fixed_pay_void(pid,'web'); insert into z(t,ok,x) values ('ждущую отменить можно', (r->>'wait')::int=0 and (r->>'left')::int=800, r::text);
 r := fixed_pay(a::uuid,100,'transfer','web'); r := fixed_pay_void((pg_temp.pay(r,'transfer',100)->>'id')::uuid,'web'); insert into z(t,ok,x) values ('перевод отменён', (r->>'left')::int=4500, r::text);
 r := fixed_cost_split(g::uuid,6000,3000,'salary','web'); r := fixed_state(); insert into z(t,ok,x) values ('общая разделена, сумма та же', (select count(*)=4 and sum((e->>'full')::int) filter (where e->>'name'='Աշխատավարձ')=9000 and bool_and(e->>'firm' in ('ae','eb')) from jsonb_array_elements(r->'rows') e), r::text);
 r := fixed_cost_split(a::uuid,1,1,null,'web'); insert into z(t,ok,x) values ('строку компании не делят', r->>'error'='NOT_FOUND', r::text);
 -- перенос: строка живёт с позапрошлого месяца
 reset role; update fixed_costs set since=to_char((to_date(cur,'YYYY-MM') - interval '2 month'),'YYYY-MM') where id=a::uuid;
 insert into fixed_pays(cost_id,at,amount,how) values (a::uuid, to_date(cur,'YYYY-MM') - interval '40 days', 3000,'transfer');
 perform pg_temp.su('c1'); r := pg_temp.rw(a); insert into z(t,ok,x) values ('долг прошлых месяцев перенесён (2×5000−3000)', (r->>'debt')::int=7000 and (r->>'left')::int=11500, r::text);
 r := fixed_cost_save2(a::uuid,'Վարկ',6000,'ae','loan','web'); r := pg_temp.rw(a); insert into z(t,ok,x) values ('новая сумма старый долг не меняет', (r->>'debt')::int=7000 and (r->>'left')::int=12500, r::text);
 r := fixed_cost_skip(a::uuid,true,'web'); r := pg_temp.rw(a); insert into z(t,ok,x) values ('старая отметка «оплачено» работает', (r->>'left')::int=6500, r::text);
 perform pg_temp.su('b1'); r := fixed_state(); insert into z(t,ok,x) values ('работнику закрыто', r->>'error'='FORBIDDEN', r::text);
 r := fixed_pay(a::uuid,1,'transfer','web'); insert into z(t,ok,x) values ('работник не платит', r->>'error'='NOT_CASHIER', r::text);
 begin perform count(*) from fixed_pays; insert into z(t,ok,x) values ('таблица напрямую закрыта', false, 'читается'); exception when insufficient_privilege then insert into z(t,ok,x) values ('таблица напрямую закрыта', true, ''); end;
 reset role;
end $$;
update staff set cash_unlock_until=null where id='00000000-0000-0000-0000-0000000000c1';
do $$ declare r jsonb; begin perform pg_temp.su('c1'); r := fixed_pay('40000000-0000-0000-0000-000000000001',1,'transfer','web'); insert into z(t,ok,x) values ('без кассового PIN закрыто', r->>'error'='LOCKED', r::text); reset role; end $$;
insert into z(t,ok,x) select 'без входа закрыто', not bool_or(has_function_privilege('anon',oid,'execute')), '' from pg_proc where proname like 'fixed_%' and pronamespace='public'::regnamespace and proname in ('fixed_state','fixed_pay','fixed_pay_void','fixed_cost_split');
select case when ok then 'ok   ' else 'ПЛОХО' end, t, case when ok then '' else left(x,400) end from z order by n;
rollback;
