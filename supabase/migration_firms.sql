-- Две фирмы в одной кассе: Arev Energy (ae), Energobuild (eb) и «общее» (common).
-- Касса и остаток общие; у каждой записи (приход, расход, объект, заказ) может стоять фирма.
-- Старые записи остаются без фирмы; кассир и директор могут проставить её позже.
-- Можно запускать повторно.
alter table public.places        add column if not exists firm text;
alter table public.cash_expected add column if not exists firm text;
alter table public.cash_ledger   add column if not exists firm text;
alter table public.cash_requests add column if not exists firm text;
do $$ declare t text; begin
  foreach t in array array['places','cash_expected','cash_ledger','cash_requests'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_firm_check');
    execute format('alter table public.%I add constraint %I check (firm is null or firm in (''ae'',''eb'',''common''))', t, t || '_firm_check');
  end loop;
end $$;

-- кассир или директор: поставить / сменить / снять фирму
-- p_kind: ledger (запись кассы) | req (запрос на выдачу) | place (объект) | exp (заказ / ожидаемый приход)
create or replace function public.firm_set(p_kind text, p_id uuid, p_firm text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f text := nullif(trim(coalesce(p_firm, '')), ''); n int := 0; iid uuid;
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if f is not null and f not in ('ae', 'eb', 'common') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  if p_kind = 'ledger' then
    update public.cash_ledger set firm = f where id = p_id; get diagnostics n = row_count;
  elsif p_kind = 'req' then
    update public.cash_requests set firm = f where id = p_id returning issue_id into iid; get diagnostics n = row_count;
    if iid is not null then update public.cash_ledger set firm = f where id = iid; end if;
  elsif p_kind = 'place' then
    update public.places set firm = f where id = p_id; get diagnostics n = row_count;
    update public.cash_expected set firm = f where place_id = p_id;
  elsif p_kind = 'exp' then
    update public.cash_expected set firm = f where id = p_id; get diagnostics n = row_count;
  else return jsonb_build_object('error', 'BAD_KIND');
  end if;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'firm', f);
end $$;
revoke all on function public.firm_set(text, uuid, text) from public, anon;
grant execute on function public.firm_set(text, uuid, text) to authenticated;

-- заказ наследует фирму объекта
create or replace function public._firm_exp_ins() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.firm is null and new.place_id is not null then select firm into new.firm from public.places where id = new.place_id; end if;
  return new;
end $$;
drop trigger if exists firm_exp_ins on public.cash_expected;
create trigger firm_exp_ins before insert on public.cash_expected for each row execute function public._firm_exp_ins();

-- выдача по запросу наследует фирму запроса
create or replace function public._firm_req_issue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.issue_id is not null and new.firm is not null and new.issue_id is distinct from old.issue_id then
    update public.cash_ledger set firm = new.firm where id = new.issue_id and firm is null;
  end if;
  return new;
end $$;
drop trigger if exists firm_req_issue on public.cash_requests;
create trigger firm_req_issue after update of issue_id on public.cash_requests for each row execute function public._firm_req_issue();

-- оплата по объекту наличными: приход в кассе (создан в этой же операции) получает фирму заказа
create or replace function public._firm_pay_ins() returns trigger language plpgsql security definer set search_path = public as $$
declare f text;
begin
  if coalesce(new.how, '') <> 'cash' then return new; end if;
  select firm into f from public.cash_expected where id = new.exp_id;
  if f is null then return new; end if;
  update public.cash_ledger set firm = f
   where id = (select id from public.cash_ledger where kind = 'topup' and firm is null and amount = new.amount and at = now() order by id desc limit 1);
  return new;
end $$;
drop trigger if exists firm_pay_ins on public.cash_expected_log;
create trigger firm_pay_ins after insert on public.cash_expected_log for each row execute function public._firm_pay_ins();

revoke all on function public._firm_exp_ins(), public._firm_req_issue(), public._firm_pay_ins() from public, anon, authenticated;
notify pgrst, 'reload schema';
