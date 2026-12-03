-- Сводка директору уведомлением два раза в день: 10:00 и 18:00 по Еревану.
create or replace function public.admin_digest() returns void
language plpgsql security definer set search_path = public as $$
declare bal bigint; nw int; sw bigint; np int; sp bigint; onw int; tot int; absn int; topen int; tover int; trep int; hh text; t0 timestamptz;
begin
  t0 := date_trunc('day', now() at time zone 'Asia/Yerevan') at time zone 'Asia/Yerevan';
  hh := to_char(now() at time zone 'Asia/Yerevan', 'HH24:MI');
  bal := public._cash_bal();
  select count(*), coalesce(sum(amount_asked), 0) into nw, sw from public.cash_requests where status in ('new', 'forwarded', 'waiting');
  select count(*), coalesce(sum(coalesce(amount_approved, amount_asked)), 0) into np, sp from public.cash_requests where status = 'approved';
  select count(*) into tot from public.staff where status = 'approved';
  select count(distinct sh.staff_id) into onw from public.shifts sh join public.staff s on s.id = sh.staff_id and s.status = 'approved' where sh.start_at >= t0 and sh.end_at is null;
  select count(*) into absn from public.staff s where s.status = 'approved' and not exists(select 1 from public.shifts sh where sh.staff_id = s.id and sh.start_at >= t0);
  select count(*) filter (where status = 'new'), count(*) filter (where status = 'new' and due is not null and due < (now() at time zone 'Asia/Yerevan')::date), count(*) filter (where status = 'report')
    into topen, tover, trep from public.tasks where archived_at is null and status in ('new', 'report');
  perform public._notify(null, true,
    'Ամփոփում՝ ' || hh,
    'Դրամարկղ՝ ' || replace(to_char(bal, 'FM999,999,999,990'), ',', ' ') || ' ֏ · Հայտեր՝ ' || nw || ' (' || replace(to_char(sw, 'FM999,999,999,990'), ',', ' ') || ' ֏), տրամադրման ենթակա՝ ' || np || ' (' || replace(to_char(sp, 'FM999,999,999,990'), ',', ' ') || ' ֏)' || E'\n' ||
    'Աշխատանքի են՝ ' || onw || ' / ' || tot || ', չեն նշվել՝ ' || absn || E'\n' ||
    'Առաջադրանքներ՝ ընթացքում ' || topen || ', ժամկետանց ' || tover || ', ստուգման սպասող ' || trep, null);
end $$;
revoke all on function public.admin_digest() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('admin-digest-am', 'admin-digest-pm');
    perform cron.schedule('admin-digest-am', '0 6 * * *', 'select public.admin_digest()');    -- 10:00 по Еревану
    perform cron.schedule('admin-digest-pm', '0 14 * * *', 'select public.admin_digest()');   -- 18:00 по Еревану
  end if;
end $$;
