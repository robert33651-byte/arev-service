-- Партнёры (Գործընկերներ): отдельный список — кто платит нам (покупатели за наличные, фирмы).
-- Добавляются в кассе или в админке, а также сами — при приходе в кассу с новым партнёром.
-- Можно запускать повторно.
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  tax_id text,                -- ՀՎՀՀ
  note text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  active boolean not null default true
);
create unique index if not exists partners_name_uq on public.partners (lower(trim(name)));
alter table public.partners enable row level security;
do $$ begin
  drop policy if exists partners_read on public.partners;
  create policy partners_read on public.partners for select to authenticated
    using (public.is_admin() or exists(select 1 from public.staff c where c.id = auth.uid() and c.is_cashier and c.status = 'approved'));
end $$;
alter table public.cash_ledger add column if not exists partner_id uuid references public.partners(id);

-- найти партнёра по имени (без учёта регистра) или создать
create or replace function public._partner_get(p_name text, p_by uuid, p_by_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; n text;
begin
  n := nullif(left(trim(coalesce(p_name, '')), 120), '');
  if n is null then return null; end if;
  select id into v from public.partners where lower(trim(name)) = lower(n) limit 1;
  if v is null then
    insert into public.partners(name, created_by, created_by_name) values (n, p_by, p_by_name)
      on conflict do nothing returning id into v;
    if v is null then select id into v from public.partners where lower(trim(name)) = lower(n) limit 1; end if;
  end if;
  return v;
end $$;
revoke all on function public._partner_get(text, uuid, text) from public, anon, authenticated;

create or replace function public._partner_who() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  if public.is_admin() then return jsonb_build_object('id', auth.uid(), 'name', public._actor_name(auth.uid())); end if;
  select * into s from public.staff where id = auth.uid();
  if s.id is null or s.status <> 'approved' or not s.is_cashier then return null; end if;
  return jsonb_build_object('id', s.id, 'name', s.name);
end $$;
revoke all on function public._partner_who() from public, anon, authenticated;

-- добавить партнёра (кассир или администратор)
create or replace function public.partner_add(p_name text, p_phone text default null, p_tax text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w jsonb; n text; v uuid;
begin
  w := public._partner_who(); if w is null then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  n := nullif(left(trim(coalesce(p_name, '')), 120), '');
  if n is null then return jsonb_build_object('error', 'EMPTY'); end if;
  select id into v from public.partners where lower(trim(name)) = lower(n) limit 1;
  if v is not null then return jsonb_build_object('error', 'EXISTS', 'id', v); end if;
  insert into public.partners(name, phone, tax_id, note, created_by, created_by_name)
  values (n, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_tax, '')), 40), ''),
          nullif(left(trim(coalesce(p_note, '')), 500), ''), (w->>'id')::uuid, w->>'name')
  returning id into v;
  return jsonb_build_object('id', v);
end $$;

-- изменить данные партнёра; при смене имени — и в записях кассы
create or replace function public.partner_update(p_id uuid, p_name text, p_phone text default null, p_tax text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w jsonb; n text;
begin
  w := public._partner_who(); if w is null then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  n := nullif(left(trim(coalesce(p_name, '')), 120), '');
  if n is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if exists(select 1 from public.partners where lower(trim(name)) = lower(n) and id <> p_id) then return jsonb_build_object('error', 'EXISTS'); end if;
  update public.partners set name = n, phone = nullif(left(trim(coalesce(p_phone, '')), 40), ''),
         tax_id = nullif(left(trim(coalesce(p_tax, '')), 40), ''), note = nullif(left(trim(coalesce(p_note, '')), 500), '')
   where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.cash_ledger set partner = n where partner_id = p_id;
  return jsonb_build_object('id', p_id);
end $$;
revoke all on function public.partner_add(text, text, text, text), public.partner_update(uuid, text, text, text, text) from public, anon;
grant execute on function public.partner_add(text, text, text, text), public.partner_update(uuid, text, text, text, text) to authenticated;

-- приход в кассу: партнёр выбирается из списка или создаётся сам
drop function if exists public.cash_topup(int, text, text);
drop function if exists public.cash_topup(int, text, text, text, jsonb);
create function public.cash_topup(p_amount int, p_note text, p_device text default null,
                                  p_partner text default null, p_files jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row public.cash_ledger; s public.staff; e text; adm boolean; pt text; fl jsonb; pid uuid;
begin
  adm := public.is_admin();
  pt := nullif(left(trim(coalesce(p_partner, '')), 120), '');
  if not adm then
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    if coalesce(trim(p_note), '') = '' and pt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_files is not null and jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) > 0 then
    select jsonb_agg(jsonb_build_object('path', x->>'path', 'name', left(coalesce(nullif(x->>'name', ''), 'file'), 120)))
      into fl
      from (select x from jsonb_array_elements(p_files) x limit 10) q
     where (x->>'path') like auth.uid()::text || '/%';
  end if;
  if pt is not null then
    pid := public._partner_get(pt, auth.uid(), case when adm then public._actor_name(auth.uid()) else s.name end);
    select name into pt from public.partners where id = pid;      -- имя как в списке партнёров
  end if;
  insert into public.cash_ledger(kind, amount, cashier_id, by_name, purpose, note, status, confirmed_at, partner, partner_id, files)
  values ('topup', p_amount, case when adm then null else s.id end,
          case when adm then public._actor_name(auth.uid()) else s.name end,
          case when adm then 'Пополнение кассы' else 'Приход (внёс кассир)' end,
          nullif(left(trim(coalesce(p_note, '')), 300), ''), 'confirmed', now(), pt, pid, fl)
  returning * into row;
  return to_jsonb(row);
end $$;
revoke all on function public.cash_topup(int, text, text, text, jsonb) from public, anon;
grant execute on function public.cash_topup(int, text, text, text, jsonb) to authenticated;

-- уже записанные приходы с партнёром — в список
do $$ declare r record; begin
  for r in select id, partner, by_name, cashier_id from public.cash_ledger where partner is not null and partner_id is null loop
    update public.cash_ledger set partner_id = public._partner_get(r.partner, r.cashier_id, r.by_name) where id = r.id;
  end loop;
end $$;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'partners') then
    alter publication supabase_realtime add table public.partners;
  end if;
exception when others then null; end $$;
notify pgrst, 'reload schema';
