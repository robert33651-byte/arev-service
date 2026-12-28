-- 32o (запись 784): 1) постоянные расходы — вид (кредит, аренда, зарплата, налоги) и обязательно одна из двух компаний;
-- 2) стадии, сделанные заблаговременно («Վաղաժամ կատարված»): отмечает кассир или директор, текущая стадия не меняется.
-- Данные не меняются. Можно запускать повторно.
-- Заменяются: fixed_cost_save (новую строку без компании или «общую» больше не принимает),
--             place_pass (при передаче пропускает стадии, сделанные заранее). Остальное новое.

-- ---------- 1. постоянные расходы ----------
alter table public.fixed_costs add column if not exists cat text;
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'fixed_costs_cat_chk') then
    alter table public.fixed_costs add constraint fixed_costs_cat_chk check (cat is null or cat in ('loan','rent','salary_tr','tax','salary','other'));
  end if;
end $$;

create or replace function public.fixed_cost_save(p_id uuid, p_name text, p_amount bigint, p_firm text default null, p_active boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); x public.fixed_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    if f is null or f = 'common' then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    insert into public.fixed_costs(name, amount, firm, updated_by) values (n, p_amount, f, a.who) returning * into x;
  else
    update public.fixed_costs set name = coalesce(n, name), amount = p_amount, firm = coalesce(f, firm), active = coalesce(p_active, true), updated_at = now(), updated_by = a.who
     where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

-- добавить или изменить строку: вид, название, сумма и компания (только ae или eb)
create or replace function public.fixed_cost_save2(p_id uuid, p_name text, p_amount bigint, p_firm text, p_cat text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); c text := nullif(trim(coalesce(p_cat, '')), ''); x public.fixed_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if f is null or f not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if c is not null and c not in ('loan','rent','salary_tr','tax','salary','other') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_id is null then
    insert into public.fixed_costs(name, amount, firm, cat, updated_by) values (n, p_amount, f, c, a.who) returning * into x;
  else
    update public.fixed_costs set name = n, amount = p_amount, firm = f, cat = coalesce(c, cat), updated_at = now(), updated_by = a.who
     where id = p_id and active returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;
revoke all on function public.fixed_cost_save2(uuid, text, bigint, text, text, text) from public, anon;
grant execute on function public.fixed_cost_save2(uuid, text, bigint, text, text, text) to authenticated;

-- ---------- 2. стадии, сделанные заблаговременно ----------
-- ключ — номер стадии, значение — когда и кто отметил: {"6": {"at": "...", "by": "..."}}
alter table public.places add column if not exists stages_early jsonb not null default '{}'::jsonb;

create or replace function public.place_stage_early(p_place uuid, p_stage int, p_on boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; nm text; k text := p_stage::text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if k is null then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if not coalesce(p_on, true) then
    if not (x.stages_early ? k) then return jsonb_build_object('ok', true, 'same', true); end if;
    select name into nm from public.stage_defs where firm = x.firm and idx = p_stage;
    update public.places set stages_early = stages_early - k where id = x.id;
    perform public._place_sys(x.id, 'Հանվել է «վաղաժամ կատարված» նշումը' || coalesce(' · «' || nm || '»', ''), a.who, x.stage);
    return jsonb_build_object('ok', true);
  end if;
  if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if x.stage is null then return jsonb_build_object('error', 'NEED_STAGE'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  -- авторский надзор (стадии 100+) идёт по обходам, вперёд не отмечается
  if x.stage >= 100 or p_stage >= 100 or p_stage <= x.stage then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  select name into nm from public.stage_defs where firm = x.firm and idx = p_stage;
  if nm is null then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  if x.stages_early ? k then return jsonb_build_object('ok', true, 'same', true); end if;
  update public.places set stages_early = stages_early || jsonb_build_object(k, jsonb_build_object('at', now(), 'by', a.who)) where id = x.id;
  perform public._place_sys(x.id, 'Վաղաժամ կատարված է · «' || nm || '»', a.who, x.stage);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_stage_early(uuid, int, boolean, text) from public, anon;
grant execute on function public.place_stage_early(uuid, int, boolean, text) to authenticated;

CREATE OR REPLACE FUNCTION public.place_pass(p_place uuid, p_to uuid, p_note text DEFAULT NULL::text, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x public.places; a record; tn public.staff; nxt int; last boolean; nt text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._place_actor(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if a.role <> 'worker' then return jsonb_build_object('error', 'NOT_HOLDER'); end if;
  if x.stage is null or x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if x.stage_done then return jsonb_build_object('error', 'ALREADY_DONE'); end if;
  if x.stage = 103 then return jsonb_build_object('error', 'NEED_VISITS'); end if;
  if not exists(select 1 from public.place_msgs m where m.place_id = x.id and m.tag = 'stage' and m.stage = x.stage
       and (m.kind = 'photo' or (m.kind = 'file' and exists(select 1 from public.stage_defs d where d.firm = x.firm and d.idx = x.stage and d.role in ('design','office'))))) then
    return jsonb_build_object('error', 'NEED_PHOTO');
  end if;
  select min(idx) into nxt from public.stage_defs where firm = case when x.stage >= 100 then 'hh' else x.firm end and idx > x.stage
     and not (coalesce(x.stages_early, '{}'::jsonb) ? idx::text);   -- сделанные заранее пропускаем
  last := nxt is null;
  if last then
    update public.places set stage_done = true where id = x.id;
    insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, x.stage, true, a.who, nt);
    perform public._place_sys(x.id, 'Աշխատանքն ավարտված է · ' || a.who, a.who, x.stage);
    perform public._notify_cashiers_l('Օբյեկտի աշխատանքն ավարտված է', x.name || ' · ' || a.who, 'place:' || x.id);
    return jsonb_build_object('ok', true, 'done', true);
  end if;
  select * into tn from public.staff where id = p_to and status = 'approved';
  if tn.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  update public.places set stage = nxt, stage_done = false, stage_at = now(), holder_id = tn.id, holder_name = tn.name, holder_at = now() where id = x.id;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note) values (x.id, x.stage, nxt, false, a.who, nt);
  insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (x.id, x.holder_name, tn.id, tn.name, a.who, 'worker', nt);
  perform public._place_sys(x.id, 'Փուլն ավարտված է · ' || public._hy(a.who, 'nomv') || ' օբյեկտը փոխանցել է ' || public._hy(tn.name, 'dat') || coalesce(' · ' || nt, ''), a.who, nxt);
  if tn.id is distinct from auth.uid() then
    perform public._notify_l(tn.id, 'Օբյեկտը փոխանցվել է ձեզ', x.name || coalesce(' · ' || x.address, ''), 'place:' || x.id);
  end if;
  perform public._notify_cashiers_l('Փուլն ավարտված է', x.name || ' · ' || public._hy(a.who, 'nom') || ' փոխանցել է ' || public._hy(tn.name, 'dat'), 'place:' || x.id);
  return jsonb_build_object('ok', true, 'stage', nxt);
end $function$;
