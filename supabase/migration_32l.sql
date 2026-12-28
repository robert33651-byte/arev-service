-- 32l: каждый расход привязан к объекту, вид расхода = стикер (записи 779–782).
-- Компанию запрос берёт у объекта; офис (config.office_place) — общий. Топливо просят только в офисе.
-- Запрет «без объекта» здесь есть, но ВЫКЛЮЧЕН (config.req_strict = false): включает 32m, когда обновятся все телефоны.
alter table public.config add column if not exists office_place uuid references public.places(id);
alter table public.config add column if not exists req_strict boolean not null default false;
-- офис — единственный «наш объект» с таким названием; если их не один, поле остаётся пустым
update public.config set office_place = (select min(id::text)::uuid from public.places where dir_own and trim(name) = 'Գրասենյակ' having count(*) = 1)
 where id = 1 and office_place is null;

-- чего не хватает: NEED_PLACE | NOT_FOUND | NEED_KIND | FUEL_OFFICE | null
create or replace function public._req_need(p_place uuid, p_cat text) returns text
language sql stable security definer set search_path = public as $$
  select case when p_place is null then 'NEED_PLACE' when x.id is null then 'NOT_FOUND'
              when p_cat = 'fuel' and x.id is distinct from (select office_place from public.config where id = 1) then 'FUEL_OFFICE'
              when not coalesce(x.dir_own, false) and coalesce(p_cat, '') not in ('materials','machinery','crew') then 'NEED_KIND' end
    from (select 1) o left join public.places x on x.id = p_place $$;
revoke all on function public._req_need(uuid, text) from public, anon, authenticated;

-- одно место для всех способов записать расход: объект, вид и компания проставляются до вставки
create or replace function public._req_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.places; off uuid; st boolean; e text;
begin
  select office_place, req_strict into off, st from public.config where id = 1;
  if new.place_id is null then new.place_id := nullif(current_setting('arev.req_place', true), '')::uuid; end if;
  if new.cat is null then new.cat := nullif(current_setting('arev.req_cat', true), ''); end if;
  -- старое приложение просит топливо без объекта: такой запрос сам попадает в офис
  if new.place_id is null and off is not null and new.origin = 'worker' and coalesce(new.kind, '') <> 'reimb' and public._is_fuel(new.purpose) then new.place_id := off; end if;
  if new.place_id is not null then
    select * into p from public.places where id = new.place_id;
    if p.id = off then new.firm := 'common'; else new.firm := coalesce(p.firm, new.firm); end if;
    if new.cat is null then
      if p.id = off and public._is_fuel(new.purpose) and coalesce(new.kind, '') <> 'reimb' then new.cat := 'fuel';
      elsif new.kind = 'reimb' and not coalesce(p.dir_own, false) then new.cat := 'materials'; end if;
    end if;
  end if;
  if coalesce(st, false) then
    e := public._req_need(new.place_id, new.cat);
    if e is not null then raise exception '%', e using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke all on function public._req_fill() from public, anon, authenticated;
drop trigger if exists req_fill on public.cash_requests;
create trigger req_fill before insert on public.cash_requests for each row execute function public._req_fill();

-- топливо находят по слову в назначении (_is_fuel): слово ставится само
create or replace function public._req_purpose(p_purpose text, p_cat text) returns text
language sql immutable set search_path = public as $$
  select case when p_cat = 'fuel' and not public._is_fuel(p_purpose) then left('Վառելիք' || coalesce(' · ' || nullif(trim(p_purpose), ''), ''), 200) else p_purpose end $$;
revoke all on function public._req_purpose(text, text) from public, anon, authenticated;

-- директор выдаёт из кассы (себе или работнику, с заданием): объект и вид обязательны и пишутся сразу
create or replace function public.req_admin_create2(p_staff uuid, p_amount int, p_purpose text, p_place uuid, p_cat text default null, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text; r jsonb; c text := nullif(trim(coalesce(p_cat, '')), '');
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  e := public._req_need(p_place, c); if e is not null then return jsonb_build_object('error', e); end if;
  perform set_config('arev.req_place', p_place::text, true); perform set_config('arev.req_cat', coalesce(c, ''), true);
  r := public.req_admin_create(p_staff, p_amount, public._req_purpose(p_purpose, c), p_note, p_voice);
  perform set_config('arev.req_place', '', true); perform set_config('arev.req_cat', '', true);
  if r ? 'error' then return r; end if;
  if r->>'task_id' is not null then update public.tasks set place_id = p_place where id = (r->>'task_id')::uuid; end if;
  return r;
end $$;

-- касса просит выдать: то же самое; p_who — получатель без приложения (labor | machine | crew)
create or replace function public.req_cashier_create2(p_staff uuid, p_amount int, p_purpose text, p_place uuid, p_cat text default null, p_note text default null,
  p_device text default null, p_boss boolean default false, p_who text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text; r jsonb; c text := nullif(trim(coalesce(p_cat, '')), '');
begin
  if not public._is_cashier() then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  e := public._req_need(p_place, c); if e is not null then return jsonb_build_object('error', e); end if;
  perform set_config('arev.req_place', p_place::text, true); perform set_config('arev.req_cat', coalesce(c, ''), true);
  r := public.req_cashier_create(p_staff, p_amount, public._req_purpose(p_purpose, c), p_note, p_device, p_boss, p_who);
  perform set_config('arev.req_place', '', true); perform set_config('arev.req_cat', '', true);
  return r;
end $$;

-- объект у запроса меняют директор и касса: компания переходит вместе с объектом и у запроса, и у выдачи
create or replace function public.req_set_place(p_id uuid, p_place uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; off uuid; st boolean; f text; iid uuid; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select office_place, req_strict into off, st from public.config where id = 1;
  if p_place is null then
    if coalesce(st, false) then return jsonb_build_object('error', 'NEED_PLACE'); end if;
    update public.cash_requests set place_id = null where id = p_id; get diagnostics n = row_count;
  else
    select * into x from public.places where id = p_place;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    f := case when x.id = off then 'common' else x.firm end;
    -- на стройке видов три; топливо, инструмент и прочее там уточняют заново
    update public.cash_requests set place_id = p_place, firm = coalesce(f, firm),
           cat = case when not coalesce(x.dir_own, false) and cat not in ('materials','machinery','crew') then null else cat end
     where id = p_id returning issue_id into iid; get diagnostics n = row_count;
    if iid is not null and f is not null then update public.cash_ledger set firm = f where id = iid; end if;
  end if;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.req_admin_create2(uuid, int, text, uuid, text, text, text), public.req_cashier_create2(uuid, int, text, uuid, text, text, text, boolean, text), public.req_set_place(uuid, uuid, text) from public, anon;
grant execute on function public.req_admin_create2(uuid, int, text, uuid, text, text, text), public.req_cashier_create2(uuid, int, text, uuid, text, text, text, boolean, text), public.req_set_place(uuid, uuid, text) to authenticated;
notify pgrst, 'reload schema';
