-- Клиент заплатил по объекту → работнику, который принёс этот заказ, приходит просьба подтвердить платёж.
-- Деньги считаются принятыми сразу; если работник оспорил — у кассира и директора появляется отметка о споре.
-- Можно запускать повторно.
alter table public.cash_expected_log add column if not exists ack_status text;   -- null | wait | ok | dispute
alter table public.cash_expected_log add column if not exists ack_at timestamptz;
alter table public.cash_expected_log add column if not exists ack_note text;
alter table public.cash_expected_log add column if not exists ack_voice text;

-- при записи платежа (не правки) — ставим «ждёт подтверждения» и уведомляем работника
create or replace function public._pay_ack_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare x public.cash_expected;
begin
  if coalesce(new.how, 'cash') not in ('cash', 'bank') or new.amount <= 0 then return new; end if;
  select * into x from public.cash_expected where id = new.exp_id;
  if x.staff_id is null or x.staff_id is not distinct from auth.uid() then return new; end if;
  if not exists(select 1 from public.staff where id = x.staff_id and status = 'approved' and not coalesce(is_cashier, false)) then return new; end if;
  new.ack_status := 'wait';
  insert into public.notify_queue(to_staff, to_admins, title, body, link)
  values (x.staff_id, false, 'Հաճախորդը վճարել է՝ ' || new.amount || ' ֏',
          x.source || ' · ընդունել է՝ ' || coalesce(new.by_name, '') || '։ Հաստատեք կամ առարկեք։', 'order');
  return new;
end $$;
drop trigger if exists pay_ack_ins on public.cash_expected_log;
create trigger pay_ack_ins before insert on public.cash_expected_log for each row execute function public._pay_ack_ins();

-- работник: подтвердить или оспорить платёж клиента
create or replace function public.pay_ack(p_id bigint, p_ok boolean, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; l public.cash_expected_log; x public.cash_expected; nt text; vc text; ttl text; body text;
begin
  s := public._staff();
  select * into l from public.cash_expected_log where id = p_id and ack_status in ('wait', 'dispute') for update;
  if l.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into x from public.cash_expected where id = l.exp_id and staff_id = s.id;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  vc := case when p_voice like s.id::text || '/%' then p_voice end;
  if not coalesce(p_ok, false) and nt is null and vc is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.cash_expected_log set ack_status = case when p_ok then 'ok' else 'dispute' end, ack_at = now(), ack_note = nt, ack_voice = vc where id = l.id;
  if not coalesce(p_ok, false) then
    ttl := 'Վճարումը վիճարկվել է ⚠️';
    body := s.name || ' · ' || x.source || ' · ' || l.amount || ' ֏' || coalesce(' · ' || nt, case when vc is not null then ' · 🎤' else '' end);
    perform public._notify_cashiers(ttl, body);
    insert into public.notify_queue(to_staff, to_admins, title, body, link) values (null, true, ttl, body, 'order');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- заказы работника: добавлены платежи клиента по каждому заказу
create or replace function public.exp_my2() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb) from (
    select e.id, e.created_at, e.kind, e.amount, coalesce(e.amount_total, e.amount) amount_total, e.source, e.status, e.due, e.photo, e.lat, e.lng,
           coalesce(e.origin, 'worker') origin, e.by_name, e.ack_status, e.ack_note, e.ack_voice,
           (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'amount', l.amount, 'how', l.how, 'by_name', l.by_name,
                     'ack_status', l.ack_status, 'ack_note', l.ack_note) order by l.at desc), '[]'::jsonb)
              from public.cash_expected_log l where l.exp_id = e.id and coalesce(l.how, 'cash') in ('cash', 'bank')) pays
      from public.cash_expected e where e.staff_id = auth.uid() and e.created_at > now() - interval '90 days'
     order by e.created_at desc limit 100) q
$$;

-- голосовое к спору (по заказу или по платежу) слышат кассир и директор
create or replace function public._exp_voice_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select (public._is_cashier() or public.is_admin()) and (
    exists(select 1 from public.cash_expected e where e.ack_voice = p_name)
    or exists(select 1 from public.cash_expected_log l where l.ack_voice = p_name)) $$;

revoke all on function public._pay_ack_ins() from public, anon, authenticated;
revoke all on function public.pay_ack(bigint, boolean, text, text) from public, anon;
grant execute on function public.pay_ack(bigint, boolean, text, text) to authenticated;
notify pgrst, 'reload schema';
