-- Расходы для раздела «Գումար»: ежемесячные фиксированные расходы, прогноз расходов по объекту, привязка запроса денег к объекту.
-- Только добавления. Можно запускать повторно.
create table if not exists public.fixed_costs(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount bigint not null default 0 check (amount >= 0),
  firm text check (firm is null or firm in ('ae','eb','common')),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text,
  created_at timestamptz not null default now()
);
alter table public.fixed_costs enable row level security;
do $$ begin
  drop policy if exists fixed_costs_read on public.fixed_costs;
  create policy fixed_costs_read on public.fixed_costs for select to authenticated using (public.is_admin() or public._is_cashier());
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
    insert into public.fixed_costs(name, amount, firm, updated_by) values (n, p_amount, f, a.who) returning * into x;
  else
    update public.fixed_costs set name = coalesce(n, name), amount = p_amount, firm = coalesce(f, firm), active = coalesce(p_active, true), updated_at = now(), updated_by = a.who
     where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

alter table public.places add column if not exists forecast bigint;
create or replace function public.place_forecast_set(p_place uuid, p_amount bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_amount is not null and (p_amount < 0 or p_amount > 100000000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.places set forecast = p_amount where id = p_place; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

alter table public.cash_requests add column if not exists place_id uuid references public.places(id) on delete set null;
create index if not exists cash_requests_place on public.cash_requests(place_id) where place_id is not null;
create or replace function public.req_set_place(p_id uuid, p_place uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; pf text; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_place is not null then
    select firm into pf from public.places where id = p_place;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  update public.cash_requests set place_id = p_place, firm = coalesce(firm, pf) where id = p_id; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.fixed_cost_save(uuid, text, bigint, text, boolean, text), public.place_forecast_set(uuid, bigint, text), public.req_set_place(uuid, uuid, text) from public, anon;
grant execute on function public.fixed_cost_save(uuid, text, bigint, text, boolean, text), public.place_forecast_set(uuid, bigint, text), public.req_set_place(uuid, uuid, text) to authenticated;
notify pgrst, 'reload schema';
