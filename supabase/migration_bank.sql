-- Счета в банке (остатки вводит кассир вручную) и ожидаемый приход с партнёром и фирмой.
-- Только добавления: существующие таблицы, функции и данные не меняются. Можно запускать повторно.

create table if not exists public.bank_accounts(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  firm text check (firm is null or firm in ('ae','eb','common')),
  balance bigint not null default 0,
  active boolean not null default true,
  updated_at timestamptz,          -- когда последний раз вписан остаток
  updated_by text,
  created_at timestamptz not null default now(),
  created_by text
);
create table if not exists public.bank_balance_log(
  id bigserial primary key,
  account_id uuid not null references public.bank_accounts(id) on delete cascade,
  at timestamptz not null default now(),
  balance bigint not null,
  by_name text
);
create index if not exists bank_balance_log_acc on public.bank_balance_log(account_id, at);
alter table public.bank_accounts enable row level security;
alter table public.bank_balance_log enable row level security;
do $$ begin
  drop policy if exists bank_acc_read on public.bank_accounts;
  create policy bank_acc_read on public.bank_accounts for select to authenticated using (public.is_admin() or public._is_cashier());
  drop policy if exists bank_log_read on public.bank_balance_log;
  create policy bank_log_read on public.bank_balance_log for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

-- кто действует: директор или кассир с открытой кассой
create or replace function public._bank_actor(p_device text, out who text, out err text)
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); return; end if;
  s := public._staff();
  if s.id is null or not coalesce(s.is_cashier, false) then err := 'NOT_CASHIER'; return; end if;
  err := public._cash_guard(s, p_device);
  who := s.name;
end $$;
revoke all on function public._bank_actor(text) from public, anon, authenticated;

-- завести счёт (p_id пусто) или изменить название / фирму / убрать из списка
create or replace function public.bank_acc_save(p_id uuid, p_name text, p_firm text default null, p_active boolean default true, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; f text := nullif(trim(coalesce(p_firm, '')), ''); n text := nullif(left(trim(coalesce(p_name, '')), 80), ''); x public.bank_accounts;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_id is null then
    if n is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
    insert into public.bank_accounts(name, firm, created_by) values (n, f, a.who) returning * into x;
  else
    update public.bank_accounts set name = coalesce(n, name), firm = f, active = coalesce(p_active, true) where id = p_id returning * into x;
    if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  end if;
  return to_jsonb(x);
end $$;

-- вписать остаток по счёту (история сохраняется)
create or replace function public.bank_bal_set(p_id uuid, p_balance bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.bank_accounts;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_balance is null or p_balance < -100000000000 or p_balance > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.bank_accounts set balance = p_balance, updated_at = now(), updated_by = a.who where id = p_id and active returning * into x;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  insert into public.bank_balance_log(account_id, balance, by_name) values (x.id, p_balance, a.who);
  return to_jsonb(x);
end $$;
revoke all on function public.bank_acc_save(uuid, text, text, boolean, text), public.bank_bal_set(uuid, bigint, text) from public, anon;
grant execute on function public.bank_acc_save(uuid, text, text, boolean, text), public.bank_bal_set(uuid, bigint, text) to authenticated;

-- ожидаемый приход без объекта: то же, что exp_add, плюс партнёр и фирма. Сама exp_add не меняется.
create or replace function public.exp_add2(p_kind text, p_amount int, p_source text, p_due date default null, p_device text default null,
                                           p_partner text default null, p_firm text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; f text := nullif(trim(coalesce(p_firm, '')), ''); pt text := nullif(left(trim(coalesce(p_partner, '')), 120), '');
begin
  if f is not null and f not in ('ae','eb','common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  r := public.exp_add(p_kind, p_amount, coalesce(nullif(trim(coalesce(p_source, '')), ''), pt), p_due, p_device);
  if r ? 'error' then return r; end if;
  update public.cash_expected set partner = pt, firm = coalesce(f, firm) where id = (r->>'id')::uuid;
  return r || jsonb_build_object('partner', pt, 'firm', f);
end $$;
revoke all on function public.exp_add2(text, int, text, date, text, text, text) from public, anon;
grant execute on function public.exp_add2(text, int, text, date, text, text, text) to authenticated;

-- когда ожидаемые наличные получены, партнёр переходит в запись прихода кассы (как фирма в _firm_pay_ins)
create or replace function public._partner_pay_ins() returns trigger language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if coalesce(new.how, '') <> 'cash' then return new; end if;
  select partner into p from public.cash_expected where id = new.exp_id;
  if p is null then return new; end if;
  update public.cash_ledger set partner = p
   where id = (select id from public.cash_ledger where kind = 'topup' and partner is null and amount = new.amount and at = now() order by id desc limit 1);
  return new;
end $$;
drop trigger if exists partner_pay_ins on public.cash_expected_log;
create trigger partner_pay_ins after insert on public.cash_expected_log for each row execute function public._partner_pay_ins();
revoke all on function public._partner_pay_ins() from public, anon, authenticated;

notify pgrst, 'reload schema';
