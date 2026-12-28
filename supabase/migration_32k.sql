-- 32k: ожидаемые расходы объекта по столбцам «план / запрос / подтверждено / разница», отдельно «Վճար» и «Փոխանցում» (запись 778).
-- 1. Какая часть плана пойдёт переводом. Отдельная таблица, а не колонки places: places читают все сотрудники, а суммы видят только директор и кассир.
create table if not exists public.place_plan_tr(
  place_id uuid primary key references public.places(id) on delete cascade,
  mat bigint check (mat >= 0), work bigint check (work >= 0), mech bigint check (mech >= 0),
  updated_at timestamptz not null default now(), updated_by text
);
alter table public.place_plan_tr enable row level security;
revoke all on public.place_plan_tr from public, anon, authenticated;
grant select on public.place_plan_tr to authenticated;
drop policy if exists place_plan_tr_read on public.place_plan_tr;
create policy place_plan_tr_read on public.place_plan_tr for select to authenticated using ((select public.is_admin()) or (select public._is_cashier()));

-- 2. План: по каждому виду две суммы. Общий план по-прежнему пишет place_forecast_set3 (не меняется), поэтому все прежние расчёты верны.
create or replace function public.place_forecast_set4(p_place uuid, p_mat bigint, p_work bigint, p_mech bigint,
  p_mat_tr bigint, p_work_tr bigint, p_mech_tr bigint, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; r jsonb;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if least(coalesce(p_mat, 0), coalesce(p_work, 0), coalesce(p_mech, 0), coalesce(p_mat_tr, 0), coalesce(p_work_tr, 0), coalesce(p_mech_tr, 0)) < 0 then
    return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  r := public.place_forecast_set3(p_place,
    case when p_mat is null and p_mat_tr is null then null else coalesce(p_mat, 0) + coalesce(p_mat_tr, 0) end,
    case when p_work is null and p_work_tr is null then null else coalesce(p_work, 0) + coalesce(p_work_tr, 0) end,
    case when p_mech is null and p_mech_tr is null then null else coalesce(p_mech, 0) + coalesce(p_mech_tr, 0) end, p_device);
  if r ? 'error' then return r; end if;
  insert into public.place_plan_tr(place_id, mat, work, mech, updated_at, updated_by)
  values (p_place, coalesce(p_mat_tr, 0), coalesce(p_work_tr, 0), coalesce(p_mech_tr, 0), now(), a.who)
  on conflict (place_id) do update set mat = excluded.mat, work = excluded.work, mech = excluded.mech, updated_at = now(), updated_by = excluded.updated_by;
  return r;
end $$;

-- 3. Вид расхода у запроса, где его не указали (касса при выдаче вид не спрашивает). Ставит директор или кассир; сумма и решение не меняются.
create or replace function public.req_cat_set(p_id uuid, p_cat text, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; c text := nullif(trim(coalesce(p_cat, '')), ''); n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if c is not null and c not in ('materials','machinery','crew','tool','fuel','other') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  update public.cash_requests set cat = c where id = p_id; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'cat', c);
end $$;

revoke all on function public.place_forecast_set4(uuid, bigint, bigint, bigint, bigint, bigint, bigint, text), public.req_cat_set(uuid, text, text) from public, anon;
grant execute on function public.place_forecast_set4(uuid, bigint, bigint, bigint, bigint, bigint, bigint, text), public.req_cat_set(uuid, text, text) to authenticated;
