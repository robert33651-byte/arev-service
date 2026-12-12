-- Раздел «Գումար» по схеме директора: банк делится на Արև / Սոլար, прогноз по объекту — три вида, незапланированные расходы.
-- Только добавления. Можно запускать повторно.
alter table public.bank_accounts add column if not exists grp text check (grp is null or grp in ('arev','solar'));
update public.bank_accounts set grp = 'arev' where grp is null;
create or replace function public.bank_acc_save2(p_id uuid, p_name text, p_grp text, p_active boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); x public.bank_accounts;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_grp is null or p_grp not in ('arev','solar') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    insert into public.bank_accounts(name, grp, created_by) values (n, p_grp, a.who) returning * into x;
  else
    update public.bank_accounts set name = coalesce(n, name), grp = p_grp, active = coalesce(p_active, true) where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

alter table public.places add column if not exists forecast_mat bigint;
alter table public.places add column if not exists forecast_work bigint;
alter table public.places add column if not exists forecast_mech bigint;
create or replace function public.place_forecast_set3(p_place uuid, p_mat bigint, p_work bigint, p_mech bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if least(coalesce(p_mat, 0), coalesce(p_work, 0), coalesce(p_mech, 0)) < 0 or greatest(coalesce(p_mat, 0), coalesce(p_work, 0), coalesce(p_mech, 0)) > 100000000000 then
    return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.places set forecast_mat = p_mat, forecast_work = p_work, forecast_mech = p_mech,
         forecast = case when p_mat is null and p_work is null and p_mech is null then null else coalesce(p_mat, 0) + coalesce(p_work, 0) + coalesce(p_mech, 0) end
   where id = p_place; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

create table if not exists public.unplanned_costs(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount bigint not null check (amount > 0),
  firm text check (firm is null or firm in ('ae','eb','common')),
  state text not null default 'open' check (state in ('open','paid','cancel')),
  created_at timestamptz not null default now(),
  by_name text,
  closed_at timestamptz
);
alter table public.unplanned_costs enable row level security;
do $$ begin
  drop policy if exists unplanned_costs_read on public.unplanned_costs;
  create policy unplanned_costs_read on public.unplanned_costs for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;
-- добавить (p_id пусто) или закрыть: 'paid' — оплачено, 'cancel' — убрать
create or replace function public.unplanned_save(p_id uuid, p_name text, p_amount bigint, p_firm text default null, p_state text default 'open', p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 120), ''); x public.unplanned_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    if p_amount is null or p_amount <= 0 or p_amount > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
    if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
    insert into public.unplanned_costs(name, amount, firm, by_name) values (n, p_amount, f, a.who) returning * into x;
  else
    if p_state not in ('open','paid','cancel') then return jsonb_build_object('error', 'BAD_DECISION'); end if;
    update public.unplanned_costs set state = p_state, closed_at = case when p_state = 'open' then null else now() end where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;
revoke all on function public.bank_acc_save2(uuid, text, text, boolean, text), public.place_forecast_set3(uuid, bigint, bigint, bigint, text), public.unplanned_save(uuid, text, bigint, text, text, text) from public, anon;
grant execute on function public.bank_acc_save2(uuid, text, text, boolean, text), public.place_forecast_set3(uuid, bigint, bigint, bigint, text), public.unplanned_save(uuid, text, bigint, text, text, text) to authenticated;
notify pgrst, 'reload schema';
