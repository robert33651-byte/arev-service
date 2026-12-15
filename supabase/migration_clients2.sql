-- Клиенты: рабочая стадия ещё до того, как появился объект (у заявки и у ожидаемого прихода без объекта).
-- Когда заявка или приход становится объектом, стадия переходит объекту.
alter table public.leads add column if not exists work_stage int;
alter table public.leads add column if not exists work_stage_at timestamptz;
alter table public.cash_expected add column if not exists work_stage int;
alter table public.cash_expected add column if not exists work_stage_at timestamptz;

create or replace function public.pre_stage_set(p_kind text, p_id uuid, p_stage int, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; fm text; cur int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_kind = 'lead' then
    select firm, work_stage into fm, cur from public.leads where id = p_id and stage not in ('object', 'closed') for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  elsif p_kind = 'exp' then
    select firm, work_stage into fm, cur from public.cash_expected where id = p_id and place_id is null and status = 'open' for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  else return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if fm is null or fm not in ('ae', 'eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = fm and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  end if;
  if cur is not distinct from p_stage then return jsonb_build_object('ok', true, 'same', true); end if;
  if p_kind = 'lead' then
    update public.leads set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
    perform public._lead_log(p_id, a.who, 'cashier', 'Փուլ՝ ' || coalesce((select name from public.stage_defs where firm = fm and idx = p_stage), '—'));
  else
    update public.cash_expected set work_stage = p_stage, work_stage_at = case when p_stage is null then null else now() end where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.pre_stage_set(text, uuid, int, text) from public, anon;
grant execute on function public.pre_stage_set(text, uuid, int, text) to authenticated;

-- заявка стала объектом: фирма и стадия переходят объекту
create or replace function public._lead_firm_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.place_id is not null and new.firm is not null and old.place_id is distinct from new.place_id then
    update public.places set firm = new.firm where id = new.place_id and firm is null;
    update public.cash_expected set firm = new.firm where place_id = new.place_id and firm is null;
  end if;
  if new.place_id is not null and new.work_stage is not null and old.place_id is distinct from new.place_id then
    update public.places set stage = new.work_stage, stage_done = false, stage_at = coalesce(new.work_stage_at, now()) where id = new.place_id and stage is null;
  end if;
  return new;
end $$;

create or replace function public.exp_make_place(p_exp uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.cash_expected; r jsonb; pid uuid; nm text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.cash_expected where id = p_exp for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.status <> 'open' then return jsonb_build_object('error', 'CLOSED'); end if;
  if x.place_id is not null then return jsonb_build_object('error', 'HAS_PLACE'); end if;
  nm := coalesce(nullif(trim(coalesce(x.partner, '')), ''), nullif(trim(coalesce(x.source, '')), ''));
  if nm is null then return jsonb_build_object('error', 'EMPTY'); end if;
  r := public.place_add(nm, x.lat, x.lng, nm, null, null, null, 'client', 200, true);
  if r ? 'error' or (r->>'id') is null then return r; end if;
  pid := (r->>'id')::uuid;
  update public.places set firm = coalesce(x.firm, firm) where id = pid;
  if x.work_stage is not null then
    update public.places set stage = x.work_stage, stage_done = false, stage_at = coalesce(x.work_stage_at, now()) where id = pid and stage is null;
  end if;
  update public.cash_expected set place_id = pid where id = x.id;
  return jsonb_build_object('ok', true, 'place_id', pid, 'name', r->>'name', 'no_location', (r->>'no_location')::boolean);
end $$;
notify pgrst, 'reload schema';
