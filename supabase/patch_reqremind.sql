-- Напоминания директору о запросах: «подождать» больше не нудит, пока кассир не ответит; остальные — каждые 3 часа.
create or replace function public.req_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; last_cashier timestamptz; last_admin timestamptz;
begin
  for r in select * from public.cash_requests
            where status in ('forwarded','waiting') and coalesce(last_reminded_at, created_at) < now() - interval '3 hours'
  loop
    if r.status = 'waiting' then
      select max(at) into last_cashier from public.cash_request_log
        where request_id = r.id and actor_role = 'cashier' and kind in ('text','voice');
      select max(at) into last_admin from public.cash_request_log
        where request_id = r.id and actor_role = 'admin';
      -- директор сказал «подождать» и кассир ничего нового не написал — молчим
      if last_cashier is null or last_cashier <= coalesce(last_admin, r.decided_at) then continue; end if;
      perform public._notify(null, true, 'Напоминание: кассир ответил по запросу ⏰', r.requester_name || ', ' || r.amount_asked || ' ֏', null);
    else
      perform public._notify(null, true, 'Напоминание: запрос денег ждёт решения ⏰', r.requester_name || ', ' || r.amount_asked || ' ֏', null);
    end if;
    perform public._req_log(r.id, null, 'system', 'event', 'reminder', null, null);
    update public.cash_requests set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select * from public.cash_requests
            where status = 'approved' and coalesce(last_reminded_at, decided_at) < now() - interval '1 hour'
  loop
    perform public._req_notify_cashiers('Напоминание: выдать ' || r.requester_name || ', ' || r.amount_approved || ' ֏ ⏰', r.purpose);
    update public.cash_requests set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.req_reminders() from public, anon, authenticated;
