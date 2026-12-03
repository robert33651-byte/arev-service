-- Работник взял заказ и договорился о цене → это сразу ожидаемый приход (видят кассир и директор).
-- Сумма в драмах; если работник указал доллары, пересчёт по курсу из настроек (config.usd_rate), исходная сумма остаётся в тексте.
-- По желанию: фото и место (можно добавить сразу или позже).
alter table public.cash_expected add column if not exists staff_id uuid references public.staff(id) on delete set null;
alter table public.cash_expected add column if not exists photo text;
alter table public.cash_expected add column if not exists lat double precision;
alter table public.cash_expected add column if not exists lng double precision;
alter table public.config add column if not exists usd_rate numeric;

drop function if exists public.exp_worker_add(numeric, text, text, text, date);
drop function if exists public.exp_my();

create or replace function public.exp_worker_add(p_amount numeric, p_cur text, p_what text, p_kind text default 'cash', p_due date default null,
  p_photo text default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected; amt int; rate numeric; src text; e text;
begin
  s := public._staff();
  if p_kind not in ('cash','bank') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if coalesce(trim(p_what), '') = '' then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  if p_photo is not null then e := public._own_upload(p_photo); if e is not null then return jsonb_build_object('error', e); end if; end if;
  src := left(trim(p_what), 170);
  if p_cur = 'USD' then
    select usd_rate into rate from public.config where id = 1;
    if rate is null or rate <= 0 then return jsonb_build_object('error', 'NO_RATE'); end if;
    amt := round(p_amount * rate);
    src := src || ' · ' || trim(to_char(p_amount, 'FM999999990.##'), '.') || ' $';
  else amt := round(p_amount);
  end if;
  if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if exists(select 1 from public.cash_expected where staff_id = s.id and status = 'open' and amount_total = amt and source = src and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, photo, lat, lng)
    values (p_kind, amt, amt, src, p_due, s.name, s.id, p_photo, p_lat, p_lng) returning * into x;
  perform public._notify(null, true, 'Նոր պատվեր՝ ' || amt || ' ֏', s.name || ' · ' || src, null);
  perform public._req_notify_cashiers('Նոր սպասվող մուտք՝ ' || amt || ' ֏', s.name || ' · ' || src);
  return jsonb_build_object('id', x.id, 'amount', x.amount);
end $$;

-- добавить фото или место к своему заказу позже
create or replace function public.exp_worker_update(p_id uuid, p_photo text default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text;
begin
  s := public._staff();
  if p_photo is not null then e := public._own_upload(p_photo); if e is not null then return jsonb_build_object('error', e); end if; end if;
  update public.cash_expected set photo = coalesce(p_photo, photo), lat = coalesce(p_lat, lat), lng = coalesce(p_lng, lng)
   where id = p_id and staff_id = s.id and status <> 'cancelled';
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- свои заказы работника: только суммы и статус, без заметок кассира и директора
create or replace function public.exp_my()
returns table(id uuid, created_at timestamptz, kind text, amount int, amount_total int, source text, status text, due date, photo text, lat double precision, lng double precision)
language sql stable security definer set search_path = public as $$
  select e.id, e.created_at, e.kind, e.amount, coalesce(e.amount_total, e.amount), e.source, e.status, e.due, e.photo, e.lat, e.lng
    from public.cash_expected e where e.staff_id = auth.uid() and e.created_at > now() - interval '90 days'
   order by e.created_at desc limit 100
$$;

-- работник ошибся — может убрать свой заказ, пока по нему ничего не получено
create or replace function public.exp_worker_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected;
begin
  s := public._staff();
  select * into x from public.cash_expected where id = p_id and staff_id = s.id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.amount <> coalesce(x.amount_total, x.amount) then return jsonb_build_object('error', 'HAS_PAYMENTS'); end if;
  update public.cash_expected set status = 'cancelled', closed_at = now(), closed_by = s.name where id = x.id;
  perform public._notify(null, true, 'Պատվերը չեղարկվել է՝ ' || x.amount || ' ֏', s.name || ' · ' || x.source, null);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.exp_worker_add, public.exp_worker_update, public.exp_my, public.exp_worker_cancel from public, anon;
grant execute on function public.exp_worker_add, public.exp_worker_update, public.exp_my, public.exp_worker_cancel to authenticated;
