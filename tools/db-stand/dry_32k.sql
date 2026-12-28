-- 32k: план по видам и способу оплаты, вид расхода у запроса. Откатывается.
begin;
\set a1 '''00000000-0000-0000-0000-0000000000a1'''
\set c1 '''00000000-0000-0000-0000-0000000000c1'''
\set b1 '''00000000-0000-0000-0000-0000000000b1'''
\set b2 '''00000000-0000-0000-0000-0000000000b2'''
\set o  '''10000000-0000-0000-0000-0000000000f1'''
\set r1 '''30000000-0000-0000-0000-000000000001'''
insert into auth.users(id,email) select x::uuid, x from unnest(array[:a1,:c1,:b1,:b2]) x on conflict do nothing;
insert into admins(user_id,name) values (:a1,'Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier) values (:c1,'Թամարա Փորձյան','901','approved',true),(:b1,'Վիգեն Փորձյան','902','approved',false),(:b2,'Արմեն Փորձյան','903','approved',false) on conflict (id) do update set status='approved',is_cashier=excluded.is_cashier;
insert into places(id,name,firm,holder_id) values (:o,'Օբյեկտ 1','ae',:b1);
update staff set web_access=true where id=:c1;
update staff set cash_pin_hash='x' where id=:c1;
update staff set cash_unlock_until=now()+interval '5 minutes', cash_unlock_sid='50000000-0000-0000-0000-000000000001' where id=:c1;
insert into cash_requests(id,requester_name,origin,amount_asked,purpose,status,place_id) values (:r1,'Офис','cashier',7000,'x','paid',:o);
create temp table z(ord serial, t text, ok boolean, x text);grant all on z to authenticated;grant usage on sequence z_ord_seq to authenticated;
create function pg_temp.su(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated','session_id','50000000-0000-0000-0000-000000000001')::text,true);end $$;
do $$ declare u uuid; n text; r jsonb; good boolean; k int; begin
 foreach n in array array['директор','кассир','ответственный','посторонний'] loop
  u := ('00000000-0000-0000-0000-0000000000'||case n when 'директор' then 'a1' when 'кассир' then 'c1' when 'ответственный' then 'b1' else 'b2' end)::uuid; good := n in ('директор','кассир');
  perform pg_temp.su(u); set local role authenticated;
  r := place_forecast_set4('10000000-0000-0000-0000-0000000000f1',100,50,null,30,null,null,case when n='кассир' then 'web' end);
  insert into z(t,ok,x) values (n||': план',(r ? 'ok')=good,r::text);
  r := req_cat_set('30000000-0000-0000-0000-000000000001','materials',case when n='кассир' then 'web' end);
  insert into z(t,ok,x) values (n||': вид расхода',(r ? 'ok')=good,r::text);
  select count(*) into k from place_plan_tr; insert into z(t,ok,x) values (n||': читает деление плана',(k=1)=good,k::text);
  begin update place_plan_tr set mat=1; get diagnostics k=row_count; exception when insufficient_privilege then k:=-1; end; insert into z(t,ok,x) values (n||': напрямую не пишет',k<=0,k::text);
  reset role;
 end loop; end $$;
insert into z(t,ok,x) select 'общий план = сумма двух частей', forecast=180 and forecast_mat=130 and forecast_work=50 and forecast_mech is null, row(forecast,forecast_mat,forecast_work,forecast_mech)::text from places where id=:o;
insert into z(t,ok,x) select 'часть переводом', mat=30 and work=0 and mech=0, row(mat,work,mech)::text from place_plan_tr;
insert into z(t,ok,x) select 'сумма и решение запроса не изменились', cat='materials' and amount_asked=7000 and status='paid', row(cat,amount_asked,status)::text from cash_requests where id=:r1;
select pg_temp.su(:a1); set local role authenticated;
insert into z(t,ok,x) select 'отрицательная сумма', x->>'error'='BAD_AMOUNT', x::text from place_forecast_set4(:o,-1,null,null,5,null,null) x;
insert into z(t,ok,x) select 'чужой вид', x->>'error'='BAD_KIND', x::text from req_cat_set(:r1,'zzz') x;
insert into z(t,ok,x) select 'вид снят', x ? 'ok', x::text from req_cat_set(:r1,null) x;
insert into z(t,ok,x) select 'нет объекта', x->>'error'='NOT_FOUND', x::text from place_forecast_set4(:a1,1,null,null,null,null,null) x;
insert into z(t,ok,x) select 'план очищен', x ? 'ok', x::text from place_forecast_set4(:o,null,null,null,null,null,null) x;
reset role;
insert into z(t,ok,x) select 'после очистки плана нет', forecast is null, coalesce(forecast::text,'null') from places where id=:o;
insert into z(t,ok,x) select 'anon закрыт', not has_function_privilege('anon','place_forecast_set4(uuid,bigint,bigint,bigint,bigint,bigint,bigint,text)','execute') and not has_function_privilege('anon','req_cat_set(uuid,text,text)','execute') and not has_table_privilege('anon','place_plan_tr','select'), '';
select case when ok then 'ok   ' else 'FAIL ' end||t||'  '||coalesce(x,'') from z order by ord;
rollback;
