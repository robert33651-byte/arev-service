-- Изменение суммы заказа (ожидаемого прихода) кассиром вступает в силу только после подтверждения директора.
--  * exp_edit_req — запросы кассира: старая и новая сумма, причина, решение директора
--  * exp_edit — директор меняет сразу; у кассира изменение суммы превращается в запрос (срок оплаты меняется сразу)
--  * exp_edit_decide — решение директора; exp_edit_cancel — кассир отзывает свой запрос
-- Можно запускать повторно, данные не удаляются.
create table if not exists public.exp_edit_req(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exp_id uuid not null references public.cash_expected(id) on delete cascade,
  total_old int not null, left_old int not null,
  total_new int not null, left_new int not null,
  note text,
  by_id uuid references public.staff(id) on delete set null,
  by_name text,
  status text not null default 'wait' check (status in ('wait','ok','no')),
  decided_at timestamptz, decided_by text, decide_note text
);
create index if not exists exp_edit_req_wait on public.exp_edit_req(exp_id) where status = 'wait';
alter table public.exp_edit_req enable row level security;
do $$ begin
  drop policy if exists eer_read on public.exp_edit_req;
  create policy eer_read on public.exp_edit_req for select to authenticated
    using (public.is_admin() or public._is_cashier());
end $$;
do $$ begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'exp_edit_req') then
    alter publication supabase_realtime add table public.exp_edit_req;
  end if;
end $$;

create or replace function public.exp_edit(p_id uuid, p_total int, p_left int, p_note text default null, p_device text default null,
  p_due date default null, p_due_set boolean default false)   -- p_due_set = true: срок тоже меняется (null — убрать срок)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; who text; x public.cash_expected; ot int; ol int; nt text; msg text; od date; dch boolean; adm boolean := public.is_admin(); rid uuid;
begin
  if adm then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  select * into x from public.cash_expected where id = p_id and status = 'open' for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  ot := coalesce(x.amount_total, x.amount); ol := x.amount;
  if p_total is null or p_left is null or p_total <= 0 or p_left <= 0 or p_left > p_total or p_total > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  od := x.due; dch := coalesce(p_due_set, false) and p_due is distinct from od;
  if p_total = ot and p_left = ol and not dch then return jsonb_build_object('error', 'NO_CHANGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 250), '');
  msg := concat_ws(' · ', case when p_total <> ot then 'պայմանագիր՝ ' || ot || ' → ' || p_total || ' ֏' end,
    case when p_left <> ol then 'մնացորդ՝ ' || ol || ' → ' || p_left || ' ֏' end,
    case when dch then 'ժամկետ՝ ' || coalesce(to_char(od, 'DD/MM/YY'), '—') || ' → ' || coalesce(to_char(p_due, 'DD/MM/YY'), '—') end);
  -- кассир: сумму меняет только директор. Запрос уходит ему на подтверждение, срок (если менялся) сохраняется сразу
  if not adm and (p_total <> ot or p_left <> ol) then
    update public.exp_edit_req set status = 'no', decided_at = now(), decided_by = who, decide_note = 'փոխարինվել է նոր հարցումով' where exp_id = x.id and status = 'wait';
    insert into public.exp_edit_req(exp_id, total_old, left_old, total_new, left_new, note, by_id, by_name)
    values (x.id, ot, ol, p_total, p_left, nt, s.id, who) returning id into rid;
    if dch then
      update public.cash_expected set due = p_due where id = x.id returning * into x;
      insert into public.cash_expected_log(exp_id, amount, by_name, how, note)
      values (x.id, 0, who, 'edit', 'ժամկետ՝ ' || coalesce(to_char(od, 'DD/MM/YY'), '—') || ' → ' || coalesce(to_char(p_due, 'DD/MM/YY'), '—'));
    end if;
    perform public._notify(null, true, 'Պատվերի գումարի փոփոխություն · սպասում է ձեր հաստատմանը',
      coalesce(x.source, '') || ' · ' || concat_ws(' · ', case when p_total <> ot then 'պայմանագիր՝ ' || ot || ' → ' || p_total || ' ֏' end,
        case when p_left <> ol then 'մնացորդ՝ ' || ol || ' → ' || p_left || ' ֏' end) || ' · ' || who || coalesce(' · ' || nt, ''), null);
    return jsonb_build_object('pending', true, 'req', rid);
  end if;
  update public.cash_expected set amount_total = p_total, amount = p_left, due = case when dch then p_due else due end where id = x.id returning * into x;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note) values (x.id, 0, who, 'edit', msg || coalesce(' · ' || nt, ''));
  perform public._notify(null, true, 'Սպասվող մուտքը փոփոխվել է', x.source || ' · ' || msg || ' · փոխել է՝ ' || who || coalesce(' · ' || nt, ''), null);
  return to_jsonb(x);
end $$;
revoke all on function public.exp_edit(uuid, int, int, text, text, date, boolean) from public, anon;
grant execute on function public.exp_edit(uuid, int, int, text, text, date, boolean) to authenticated;

create or replace function public.exp_edit_decide(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.exp_edit_req; x public.cash_expected; who text; nt text; msg text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  who := public._actor_name(auth.uid());
  select * into r from public.exp_edit_req where id = p_id for update;
  if r.id is null or r.status <> 'wait' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 250), '');
  select * into x from public.cash_expected where id = r.exp_id for update;
  msg := concat_ws(' · ', case when r.total_new <> r.total_old then 'պայմանագիր՝ ' || r.total_old || ' → ' || r.total_new || ' ֏' end,
    case when r.left_new <> r.left_old then 'մնացորդ՝ ' || r.left_old || ' → ' || r.left_new || ' ֏' end);
  if not coalesce(p_ok, false) then
    update public.exp_edit_req set status = 'no', decided_at = now(), decided_by = who, decide_note = nt where id = r.id;
    if r.by_id is not null then perform public._notify(r.by_id, false, 'Գումարի փոփոխությունը մերժվել է', coalesce(x.source, '') || ' · ' || msg || coalesce(' · ' || nt, ''), null); end if;
    return jsonb_build_object('ok', true, 'status', 'no');
  end if;
  if x.id is null or x.status <> 'open' then return jsonb_build_object('error', 'EXP_CLOSED'); end if;
  -- пока запрос ждал, по заказу приняли оплату или сумму уже изменили: применять старые цифры нельзя
  if coalesce(x.amount_total, x.amount) <> r.total_old or x.amount <> r.left_old then return jsonb_build_object('error', 'CHANGED'); end if;
  update public.cash_expected set amount_total = r.total_new, amount = r.left_new where id = x.id;
  insert into public.cash_expected_log(exp_id, amount, by_name, how, note)
  values (x.id, 0, coalesce(r.by_name, who), 'edit', msg || coalesce(' · ' || r.note, '') || ' · հաստատել է՝ ' || who);
  update public.exp_edit_req set status = 'ok', decided_at = now(), decided_by = who, decide_note = nt where id = r.id;
  if r.by_id is not null then perform public._notify(r.by_id, false, 'Գումարի փոփոխությունը հաստատվել է ✓', coalesce(x.source, '') || ' · ' || msg, null); end if;
  return jsonb_build_object('ok', true, 'status', 'ok');
end $$;

create or replace function public.exp_edit_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  update public.exp_edit_req set status = 'no', decided_at = now(), decided_by = who, decide_note = 'հետ է կանչվել' where id = p_id and status = 'wait';
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.exp_edit_decide(uuid, boolean, text), public.exp_edit_cancel(uuid) from public, anon;
grant execute on function public.exp_edit_decide(uuid, boolean, text), public.exp_edit_cancel(uuid) to authenticated;
notify pgrst, 'reload schema';
