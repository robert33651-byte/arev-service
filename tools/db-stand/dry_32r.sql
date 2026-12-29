-- 32r: цена объекта только у директора и кассира. Откатывается.
begin;
\set o '''10000000-0000-0000-0000-0000000000f1'''
insert into auth.users(id,email) select ('00000000-0000-0000-0000-0000000000'||x)::uuid, x||'r' from unnest(array['a1','c1','b1','b2','b4']) x on conflict do nothing;
insert into admins(user_id,name) values ('00000000-0000-0000-0000-0000000000a1','Ստեփան Փորձյան') on conflict do nothing;
insert into staff(id,name,phone,status,is_cashier,kind) values ('00000000-0000-0000-0000-0000000000c1','Թամարա Փորձյան','901','approved',true,'office'),('00000000-0000-0000-0000-0000000000b1','Վիգեն Փորձյան','902','approved',false,'field'),
 ('00000000-0000-0000-0000-0000000000b2','Արմեն Փորձյան','903','approved',false,'field'),('00000000-0000-0000-0000-0000000000b4','Գրասենյակ Փորձյան','905','approved',false,'office') on conflict (id) do update set status=excluded.status,is_cashier=excluded.is_cashier,kind=excluded.kind;
insert into places(id,name,lat,lng,firm,kind,holder_id,holder_name) values (:o,'Փորձ',40.18,44.51,'ae','client','00000000-0000-0000-0000-0000000000b1','Վիգեն Փորձյան');
insert into cash_expected(kind,amount,amount_total,source,by_name,place_id,status) values ('any',300,1000,'Փորձ','Թամարա',:o,'open');
create temp table z(t text, ok boolean, x text); grant all on z to public;
do $$ declare u text; r jsonb; begin foreach u in array array['a1','c1','b1','b2','b4'] loop
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000'||u,true); perform set_config('request.jwt.claims',json_build_object('sub','00000000-0000-0000-0000-0000000000'||u,'role','authenticated')::text,true); set local role authenticated;
  r := place_money('10000000-0000-0000-0000-0000000000f1');
  insert into z values (case u when 'a1' then 'директор видит' when 'c1' then 'кассир видит' when 'b1' then 'ответственный не видит' when 'b2' then 'работник не видит' else 'офис не видит' end,
    case when u in ('a1','c1') then (r->>'total')='1000' and (r->>'left')='300' else r is null end, coalesce(r::text,'—')); reset role; end loop; end $$;
insert into z values ('без входа закрыто', not has_function_privilege('anon','place_money(uuid)','execute'), '');
select case when ok then 'ok   ' else 'ПЛОХО' end, t, x from z;
rollback;
