-- Долги партнёрам: кассир загружает файл «Գործընկերների մնացորդներ» (листы «Արեվ» и «Սոլար»).
-- Каждая загрузка хранится целиком: по ним строится история; в последней загрузке ведётся план «сколько заплатить».
-- Можно запускать повторно.
create table if not exists public.debt_uploads(
  id uuid primary key default gen_random_uuid(),
  as_of date not null,                 -- на какую дату остатки (из файла)
  file_name text,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid,
  by_name text
);
create unique index if not exists debt_uploads_asof on public.debt_uploads(as_of);
create table if not exists public.debt_rows(
  id bigserial primary key,
  upload_id uuid not null references public.debt_uploads(id) on delete cascade,
  firm text not null,                  -- лист файла: Արեվ | Սոլար
  code text,
  name text not null,
  amount numeric(14,2) not null default 0,
  plan numeric(14,2),                  -- сколько планируют заплатить до следующей загрузки
  plan_by text,
  plan_at timestamptz
);
create index if not exists debt_rows_up on public.debt_rows(upload_id);
alter table public.debt_uploads enable row level security;
alter table public.debt_rows enable row level security;
do $$ begin
  drop policy if exists debt_up_read on public.debt_uploads;
  create policy debt_up_read on public.debt_uploads for select to authenticated using (public.is_admin() or public._is_cashier());
  drop policy if exists debt_rows_read on public.debt_rows;
  create policy debt_rows_read on public.debt_rows for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

-- загрузка файла: p_rows = [{firm, code, name, amount, plan}]. Повторная загрузка на ту же дату заменяет прежнюю.
create or replace function public.debt_upload(p_as_of date, p_file text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; u public.debt_uploads; n int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_as_of is null or p_as_of > current_date + 1 or p_as_of < date '2020-01-01' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 2000 then return jsonb_build_object('error', 'EMPTY'); end if;
  delete from public.debt_uploads where as_of = p_as_of;
  insert into public.debt_uploads(as_of, file_name, uploaded_by, by_name) values (p_as_of, left(p_file, 200), auth.uid(), who) returning * into u;
  insert into public.debt_rows(upload_id, firm, code, name, amount, plan, plan_by, plan_at)
  select u.id, left(coalesce(nullif(trim(r->>'firm'), ''), '—'), 40), left(nullif(trim(r->>'code'), ''), 40), left(trim(r->>'name'), 200),
         round(coalesce((r->>'amount')::numeric, 0), 2), nullif(round(coalesce((r->>'plan')::numeric, 0), 2), 0),
         case when coalesce((r->>'plan')::numeric, 0) > 0 then who end, case when coalesce((r->>'plan')::numeric, 0) > 0 then now() end
    from jsonb_array_elements(p_rows) r where nullif(trim(r->>'name'), '') is not null;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'id', u.id, 'rows', n);
end $$;

-- план «сколько заплатить» по строке (пусто или 0 — снять план)
create or replace function public.debt_plan(p_row bigint, p_plan numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; n int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_plan is not null and (p_plan < 0 or p_plan > 1000000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.debt_rows set plan = nullif(round(p_plan, 2), 0), plan_by = who, plan_at = now() where id = p_row;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- удалить загрузку (если загрузили не тот файл)
create or replace function public.debt_upload_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public._is_cashier()) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  delete from public.debt_uploads where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.debt_upload(date, text, jsonb), public.debt_plan(bigint, numeric), public.debt_upload_delete(uuid) from public, anon;
grant execute on function public.debt_upload(date, text, jsonb), public.debt_plan(bigint, numeric), public.debt_upload_delete(uuid) to authenticated;
notify pgrst, 'reload schema';
