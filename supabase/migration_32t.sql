-- 32t: ежемесячные расходы таблицей (записи 824–826): частичные оплаты, остаток, перенос неоплаченного на следующий месяц.
-- Новое: fixed_costs.since, таблицы fixed_dues (сколько было к оплате в прошедшем месяце) и fixed_pays (оплаты), функции
-- fixed_state / fixed_pay / fixed_pay_void / fixed_cost_split. Существующие функции НЕ заменяются.
-- «Փոխանցում» (transfer) — запись сразу, кассу не трогает. «Վճար» (cash) — запрос директору, как у любых денег из кассы:
-- деньги уходят из кассы после одобрения и выдачи; оплатой считается с одобрения (тогда же сумма вычтена из «в кассе останется»).
begin;
alter table public.fixed_costs add column if not exists since text;
-- декабрь 2026 не переносится ни у одной строки (его оплаты нигде не записаны), перенос начинается с января
update public.fixed_costs set since = greatest('2027-01', to_char(now() at time zone 'Asia/Yerevan', 'YYYY-MM')) where since is null;
alter table public.fixed_costs alter column since set default greatest('2027-01', to_char(now() at time zone 'Asia/Yerevan', 'YYYY-MM'));

create table if not exists public.fixed_dues(
  cost_id uuid not null references public.fixed_costs(id) on delete cascade, month text not null check (month ~ '^\d{4}-\d{2}$'),
  amount bigint not null check (amount >= 0), primary key (cost_id, month));
create table if not exists public.fixed_pays(
  id uuid primary key default gen_random_uuid(), cost_id uuid not null references public.fixed_costs(id) on delete cascade,
  at timestamptz not null default now(), amount bigint not null check (amount > 0), how text not null check (how in ('cash','transfer')),
  req_id uuid references public.cash_requests(id) on delete set null, by_name text, voided_at timestamptz, void_by text);
create index if not exists fixed_pays_cost on public.fixed_pays(cost_id, at desc);
create index if not exists fixed_pays_req on public.fixed_pays(req_id) where req_id is not null;
alter table public.fixed_dues enable row level security; alter table public.fixed_pays enable row level security;
revoke all on public.fixed_dues, public.fixed_pays from public, anon, authenticated;

create or replace function public._ym(t timestamptz) returns text language sql stable set search_path to 'public' as
$$ select to_char(t at time zone 'Asia/Yerevan', 'YYYY-MM') $$;

-- Месяцы, по которым долг уже набежал: с since по прошлый; у записанных — сохранённая сумма, у остальных — нынешняя
create or replace function public._fixed_due(x public.fixed_costs) returns table(month text, amount bigint)
language sql stable security definer set search_path to 'public' as $$
  select m, coalesce(d.amount, case when x.skip_month = m then 0 else x.amount end)
    from (select to_char(g, 'YYYY-MM') m from generate_series(to_date(x.since, 'YYYY-MM')::timestamp, to_date(public._ym(now()), 'YYYY-MM')::timestamp - interval '1 month', interval '1 month') g) k
    left join public.fixed_dues d on d.cost_id = x.id and d.month = k.m $$;

-- Перед любой правкой строки прошедшие месяцы запоминаются с прежней суммой: новая сумма не меняет старый долг
create or replace function public._fixed_snap() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if (old.amount, old.active, old.skip_month) is distinct from (new.amount, new.active, new.skip_month) then
    insert into public.fixed_dues(cost_id, month, amount) select old.id, d.month, d.amount from public._fixed_due(old) d on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists fixed_snap on public.fixed_costs;
create trigger fixed_snap before update on public.fixed_costs for each row execute function public._fixed_snap();

-- Оплаты строки с их нынешним состоянием: paid — оплачено, appr — одобрено, ждёт выдачи (уже вычтено из «останется»), wait — у директора.
-- Отклонённые, отменённые и с аннулированной выдачей не считаются. Месяц оплаты из кассы — месяц решения директора.
create or replace function public._fixed_pays(p_cost uuid) returns table(id uuid, at timestamptz, amount bigint, how text, st text, by_name text)
language sql stable security definer set search_path to 'public' as $$
  select p.id, case when p.req_id is null then p.at else coalesce(r.decided_at, p.at) end, case when r.status in ('approved','paid') then coalesce(r.amount_approved, p.amount)::bigint else p.amount end, p.how,
         case when p.how = 'transfer' then 'paid' when r.status = 'paid' then 'paid' when r.status = 'approved' then 'appr' else 'wait' end, p.by_name
    from public.fixed_pays p left join public.cash_requests r on r.id = p.req_id left join public.cash_ledger l on l.id = r.issue_id
   where p.cost_id = p_cost and p.voided_at is null
     and (p.how = 'transfer' or (r.id is not null and r.status not in ('rejected','cancelled') and l.voided_at is null)) $$;

create or replace function public._fixed_row(x public.fixed_costs) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare cur text := public._ym(now()); due bigint; pprev bigint; pcur bigint; w bigint; debt bigint; now_due bigint; skip boolean := x.skip_month is not distinct from public._ym(now()); pays jsonb;
begin
  select coalesce(sum(d.amount), 0) into due from public._fixed_due(x) d;
  select coalesce(sum(p.amount) filter (where p.st <> 'wait' and public._ym(p.at) < cur and public._ym(p.at) >= x.since), 0),
         coalesce(sum(p.amount) filter (where p.st <> 'wait' and public._ym(p.at) = cur), 0), coalesce(sum(p.amount) filter (where p.st = 'wait'), 0),
         coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.at, 'amount', p.amount, 'how', p.how, 'st', p.st, 'by', p.by_name) order by p.at) filter (where p.st = 'wait' or public._ym(p.at) = cur), '[]'::jsonb)
    into pprev, pcur, w, pays from public._fixed_pays(x.id) p;
  debt := greatest(0, due - pprev); now_due := case when skip then 0 else x.amount end;
  return jsonb_build_object('id', x.id, 'name', x.name, 'cat', x.cat, 'firm', x.firm, 'full', x.amount, 'skip', skip, 'debt', debt, 'paid', pcur, 'wait', w,
    'left', greatest(0, debt + now_due - pcur), 'pays', pays, 'updated_by', x.updated_by, 'updated_at', x.updated_at, 'created_at', x.created_at);
end $$;

create or replace function public.fixed_state() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('month', public._ym(now()), 'rows', (select coalesce(jsonb_agg(public._fixed_row(x) order by x.created_at, x.id), '[]'::jsonb) from public.fixed_costs x where x.active));
end $$;

create or replace function public.fixed_pay(p_id uuid, p_amount bigint, p_how text, p_device text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a record; x public.fixed_costs; s jsonb; r jsonb; rq uuid; off uuid; nm text;
begin
  select * into a from public._bank_actor(p_device); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_how is null or p_how not in ('cash','transfer') then return jsonb_build_object('error', 'BAD_HOW'); end if;
  if p_how = 'cash' and public.is_admin() then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  if p_amount is null or p_amount <= 0 or (p_how = 'cash' and p_amount > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  select * into x from public.fixed_costs where id = p_id and active for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  s := public._fixed_row(x);
  if p_amount > (s->>'left')::bigint - (s->>'wait')::bigint then return jsonb_build_object('error', 'TOO_MUCH'); end if;
  if p_how = 'cash' then
    select office_place into off from public.config where id = 1;
    nm := left('Ամսական ծախս · ' || x.name || ' · ' || case x.firm when 'ae' then 'Solar' else 'EnergoBuild' end, 200);
    if off is null then r := public.req_cashier_create(null, p_amount::int, nm, null, p_device, false, null);
    else r := public.req_cashier_create2(null, p_amount::int, nm, off, null, null, p_device, false, null); end if;
    if r ? 'error' then return r; end if;
    rq := (r->>'id')::uuid;
    update public.cash_requests set firm = x.firm where id = rq;   -- запрос идёт через офис, но расход — той компании, чья строка
  end if;
  insert into public.fixed_pays(cost_id, amount, how, req_id, by_name) values (x.id, p_amount, p_how, rq, a.who);
  update public.fixed_costs set updated_at = now(), updated_by = a.who where id = x.id returning * into x;
  return public._fixed_row(x);
end $$;

-- Отменить ошибочную оплату: переводом — в том же месяце; из кассы — пока директор не решил
create or replace function public.fixed_pay_void(p_pay uuid, p_device text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a record; p public.fixed_pays; x public.fixed_costs; n int;
begin
  select * into a from public._bank_actor(p_device); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into p from public.fixed_pays where id = p_pay and voided_at is null for update;
  if p.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p.how = 'transfer' then
    if public._ym(p.at) <> public._ym(now()) then return jsonb_build_object('error', 'OLD_MONTH'); end if;
  else
    update public.cash_requests set status = 'cancelled' where id = p.req_id and status in ('new','forwarded','waiting');
    get diagnostics n = row_count; if n = 0 then return jsonb_build_object('error', 'ALREADY_DECIDED'); end if;
    perform public._req_log(p.req_id, auth.uid(), case when public.is_admin() then 'admin' else 'cashier' end, 'event', 'cancelled', null, null);
  end if;
  update public.fixed_pays set voided_at = now(), void_by = a.who where id = p.id;
  update public.fixed_costs set updated_at = now(), updated_by = a.who where id = p.cost_id returning * into x;
  return public._fixed_row(x);
end $$;

-- Общую строку разделить на две компании; старая убирается, поэтому сумма не считается дважды
create or replace function public.fixed_cost_split(p_id uuid, p_ae bigint, p_eb bigint, p_cat text default null, p_device text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a record; x public.fixed_costs; c text := nullif(trim(coalesce(p_cat, '')), '');
begin
  select * into a from public._bank_actor(p_device); if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if coalesce(p_ae, 0) < 0 or coalesce(p_eb, 0) < 0 or coalesce(p_ae, 0) + coalesce(p_eb, 0) <= 0 or greatest(p_ae, p_eb) > 100000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if c is not null and c not in ('loan','rent','salary_tr','tax','salary','other') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  select * into x from public.fixed_costs where id = p_id and active and firm is distinct from 'ae' and firm is distinct from 'eb' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  insert into public.fixed_costs(name, amount, firm, cat, skip_month, since, created_at, updated_by)
  select x.name, v.amount, v.firm, coalesce(c, x.cat), x.skip_month, x.since, x.created_at, a.who from (values ('ae', p_ae), ('eb', p_eb)) v(firm, amount) where coalesce(v.amount, 0) > 0;
  update public.fixed_costs set active = false, updated_at = now(), updated_by = a.who where id = x.id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._ym(timestamptz), public._fixed_due(public.fixed_costs), public._fixed_snap(), public._fixed_pays(uuid), public._fixed_row(public.fixed_costs),
  public.fixed_state(), public.fixed_pay(uuid, bigint, text, text), public.fixed_pay_void(uuid, text), public.fixed_cost_split(uuid, bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.fixed_state(), public.fixed_pay(uuid, bigint, text, text), public.fixed_pay_void(uuid, text), public.fixed_cost_split(uuid, bigint, bigint, text, text) to authenticated;
commit;
