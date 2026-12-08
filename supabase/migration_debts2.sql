-- Долги партнёрам, упрощение (08.12.2026): при загрузке нового файла у каждой строки запоминается,
-- сколько было в программе на момент загрузки (prev) — изменение считается от этих цифр.
-- Партнёры, которых в новом файле нет, сохраняются строкой с долгом 0 (gone = true): «долг закрыт».
-- Можно запускать повторно.
alter table public.debt_rows add column if not exists prev numeric(14,2);
alter table public.debt_rows add column if not exists gone boolean not null default false;

-- 1) старые загрузки: дубли одного партнёра в одной загрузке сводим в одну строку
do $$ declare r record; begin
  for r in select upload_id, firm, trim(name) nm, min(id) keep, sum(amount) s, count(*) c
             from public.debt_rows group by upload_id, firm, trim(name) having count(*) > 1 loop
    update public.debt_rows set amount = r.s where id = r.keep;
    delete from public.debt_rows where upload_id = r.upload_id and firm = r.firm and trim(name) = r.nm and id <> r.keep;
  end loop;
end $$;

-- 2) старые загрузки: заполнить prev по порядку загрузки (если ещё не заполнено)
do $$ declare u record; p uuid := null; begin
  for u in select id from public.debt_uploads order by uploaded_at, id loop
    if p is not null and not exists (select 1 from public.debt_rows where upload_id = u.id and (prev is not null or gone)) then
      update public.debt_rows d set prev = b.amount from public.debt_rows b
       where d.upload_id = u.id and b.upload_id = p and b.firm = d.firm and trim(b.name) = trim(d.name);
      insert into public.debt_rows(upload_id, firm, code, name, amount, prev, gone)
      select u.id, b.firm, b.code, b.name, 0, b.amount, true from public.debt_rows b
       where b.upload_id = p and b.amount > 0.5
         and not exists (select 1 from public.debt_rows d where d.upload_id = u.id and d.firm = b.firm and trim(d.name) = trim(b.name));
    end if;
    p := u.id;
  end loop;
end $$;

-- 3) загрузка файла. p_rows = [{firm, code, name, amount}]. Повторная загрузка на ту же дату заменяет прежнюю.
create or replace function public.debt_upload(p_as_of date, p_file text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; u public.debt_uploads; base uuid; n int;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_as_of is null or p_as_of > current_date + 1 or p_as_of < date '2020-01-01' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 2000 then return jsonb_build_object('error', 'EMPTY'); end if;
  -- то, что сейчас в программе: последняя загрузка (кроме файла на ту же дату, который заменяем)
  select id into base from public.debt_uploads where as_of <> p_as_of order by uploaded_at desc, id desc limit 1;
  delete from public.debt_uploads where as_of = p_as_of;
  insert into public.debt_uploads(as_of, file_name, uploaded_by, by_name) values (p_as_of, left(p_file, 200), auth.uid(), who) returning * into u;
  insert into public.debt_rows(upload_id, firm, code, name, amount, prev)
  select u.id, x.firm, x.code, x.name, x.amount,
         (select sum(b.amount) from public.debt_rows b where base is not null and b.upload_id = base and b.firm = x.firm and trim(b.name) = x.name)
    from (select left(coalesce(nullif(trim(r->>'firm'), ''), '—'), 40) firm, left(max(nullif(trim(r->>'code'), '')), 40) code,
                 left(trim(r->>'name'), 200) name, round(sum(coalesce((r->>'amount')::numeric, 0)), 2) amount
            from jsonb_array_elements(p_rows) r where nullif(trim(r->>'name'), '') is not null
           group by 1, 3) x;
  get diagnostics n = row_count;
  if base is not null then
    insert into public.debt_rows(upload_id, firm, code, name, amount, prev, gone)
    select u.id, b.firm, max(b.code), trim(b.name), 0, sum(b.amount), true from public.debt_rows b
     where b.upload_id = base
       and not exists (select 1 from public.debt_rows d where d.upload_id = u.id and d.firm = b.firm and trim(d.name) = trim(b.name))
     group by b.firm, trim(b.name) having sum(b.amount) > 0.5;
  end if;
  return jsonb_build_object('ok', true, 'id', u.id, 'rows', n);
end $$;
revoke all on function public.debt_upload(date, text, jsonb) from public, anon;
grant execute on function public.debt_upload(date, text, jsonb) to authenticated;
notify pgrst, 'reload schema';
