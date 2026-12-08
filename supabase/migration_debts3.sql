-- Долги партнёрам: ручное погашение (08.12.2026).
-- Кассир вписывает, сколько погасили партнёру; долг в программе сразу уменьшается, админ получает уведомление.
-- Ошибку можно исправить или удалить запись (админ тоже получает уведомление).
-- Новый файл: долг «в программе на момент загрузки» = сумма последнего файла − погашения, внесённые после его загрузки.
-- Можно запускать повторно.
create table if not exists public.debt_pays(
  id bigserial primary key,
  firm text not null,
  name text not null,
  code text,
  amount numeric(14,2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid,
  by_name text,
  edited_at timestamptz,
  edited_by text
);
create index if not exists debt_pays_key on public.debt_pays(firm, name);
alter table public.debt_pays enable row level security;
do $$ begin
  drop policy if exists debt_pays_read on public.debt_pays;
  create policy debt_pays_read on public.debt_pays for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

create or replace function public._debt_who() returns text language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then public._actor_name(auth.uid())
              when public._is_cashier() then (select name from public.staff where id = auth.uid()) end $$;
create or replace function public._debt_amt(n numeric) returns text language sql immutable as $$
  select trim(to_char(round(n), 'FM999 999 999 999')) || ' ֏' $$;

create or replace function public.debt_pay(p_firm text, p_name text, p_amount numeric, p_date date, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public._debt_who(); r public.debt_pays; cd text;
begin
  if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if nullif(trim(p_name), '') is null or nullif(trim(p_firm), '') is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select code into cd from public.debt_rows where firm = trim(p_firm) and trim(name) = trim(p_name) and code is not null order by id desc limit 1;
  insert into public.debt_pays(firm, name, code, amount, paid_on, note, created_by, by_name)
  values (trim(p_firm), trim(p_name), cd, round(p_amount, 2), coalesce(p_date, current_date), nullif(left(trim(coalesce(p_note, '')), 300), ''), auth.uid(), who)
  returning * into r;
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (null, true, 'Պարտքից մարվեց՝ ' || public._debt_amt(r.amount),
          r.name || ' (' || r.firm || ') · մուտքագրել է՝ ' || coalesce(who, '') || coalesce(' · ' || r.note, ''), 'debt');
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

-- исправить запись; p_amount = 0 или null — удалить
create or replace function public.debt_pay_edit(p_id bigint, p_amount numeric, p_date date, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public._debt_who(); o public.debt_pays;
begin
  if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into o from public.debt_pays where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_amount, 0) <= 0 then
    delete from public.debt_pays where id = p_id;
    insert into public.notify_queue(to_staff, to_admins, title, body, link)
    values (null, true, 'Պարտքի մարումը ջնջվեց՝ ' || public._debt_amt(o.amount), o.name || ' (' || o.firm || ') · ' || coalesce(who, ''), 'debt');
    return jsonb_build_object('ok', true, 'deleted', true);
  end if;
  if p_amount > 10000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.debt_pays set amount = round(p_amount, 2), paid_on = coalesce(p_date, paid_on),
         note = nullif(left(trim(coalesce(p_note, '')), 300), ''), edited_at = now(), edited_by = who where id = p_id;
  if round(p_amount, 2) <> o.amount then
    insert into public.notify_queue(to_staff, to_admins, title, body, link)
    values (null, true, 'Պարտքի մարումը ուղղվեց՝ ' || public._debt_amt(o.amount) || ' → ' || public._debt_amt(p_amount), o.name || ' (' || o.firm || ') · ' || coalesce(who, ''), 'debt');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- загрузка файла: prev = долг в программе на момент загрузки (последний файл − погашения после него)
create or replace function public.debt_upload(p_as_of date, p_file text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := public._debt_who(); u public.debt_uploads; base public.debt_uploads; n int;
begin
  if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_as_of is null or p_as_of > current_date + 1 or p_as_of < date '2020-01-01' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 2000 then return jsonb_build_object('error', 'EMPTY'); end if;
  select * into base from public.debt_uploads where as_of <> p_as_of order by uploaded_at desc, id desc limit 1;
  create temp table if not exists _dbase(firm text, name text, code text, amount numeric) on commit drop;
  delete from _dbase where true;   -- без where API-роли запрещено (safeupdate)
  if base.id is not null then
    insert into _dbase
    select k.firm, k.name, max(k.code), sum(k.amount) from (
      select b.firm, trim(b.name) name, b.code, b.amount from public.debt_rows b where b.upload_id = base.id
      union all
      select p.firm, trim(p.name), p.code, -p.amount from public.debt_pays p where p.created_at > base.uploaded_at
        and exists (select 1 from public.debt_rows b where b.upload_id = base.id and b.firm = p.firm and trim(b.name) = trim(p.name))
    ) k group by k.firm, k.name;
  end if;
  delete from public.debt_uploads where as_of = p_as_of;
  insert into public.debt_uploads(as_of, file_name, uploaded_by, by_name) values (p_as_of, left(p_file, 200), auth.uid(), who) returning * into u;
  insert into public.debt_rows(upload_id, firm, code, name, amount, prev)
  select u.id, x.firm, x.code, x.name, x.amount, (select round(d.amount, 2) from _dbase d where d.firm = x.firm and d.name = x.name)
    from (select left(coalesce(nullif(trim(r->>'firm'), ''), '—'), 40) firm, left(max(nullif(trim(r->>'code'), '')), 40) code,
                 left(trim(r->>'name'), 200) name, round(sum(coalesce((r->>'amount')::numeric, 0)), 2) amount
            from jsonb_array_elements(p_rows) r where nullif(trim(r->>'name'), '') is not null
           group by 1, 3) x;
  get diagnostics n = row_count;
  insert into public.debt_rows(upload_id, firm, code, name, amount, prev, gone)
  select u.id, d.firm, d.code, d.name, 0, round(d.amount, 2), true from _dbase d
   where d.amount > 0.5 and not exists (select 1 from public.debt_rows r where r.upload_id = u.id and r.firm = d.firm and trim(r.name) = d.name);
  return jsonb_build_object('ok', true, 'id', u.id, 'rows', n);
end $$;
revoke all on function public.debt_pay(text, text, numeric, date, text), public.debt_pay_edit(bigint, numeric, date, text), public.debt_upload(date, text, jsonb) from public, anon;
grant execute on function public.debt_pay(text, text, numeric, date, text), public.debt_pay_edit(bigint, numeric, date, text), public.debt_upload(date, text, jsonb) to authenticated;
revoke all on function public._debt_who(), public._debt_amt(numeric) from public, anon;
notify pgrst, 'reload schema';
