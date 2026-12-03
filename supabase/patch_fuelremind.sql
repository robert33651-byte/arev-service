
-- Цена топлива (драм за литр, для метана — за килограмм): по ней и расходу машины считается стоимость километра.
alter table public.config add column if not exists price_petrol int;
alter table public.config add column if not exists price_lpg int;
alter table public.config add column if not exists price_gas int;
alter table public.config add column if not exists price_diesel int;

-- Напоминание сотруднику закрыть рабочий день: через 15 минут после конца рабочего дня и потом раз в час, до 23:00 по Еревану.
alter table public.shifts add column if not exists end_reminded_at timestamptz;
create or replace function public.shift_close_remind() returns int
language plpgsql security definer set search_path = public as $$
declare c public.config; nowy timestamp; endt time; n int := 0; r record;
begin
  select * into c from public.config where id = 1;
  nowy := now() at time zone 'Asia/Yerevan';
  if extract(dow from nowy) = 0 then return 0; end if;                      -- воскресенье
  endt := case when extract(dow from nowy) = 6 then coalesce(c.sat_end, '17:00') else coalesce(c.work_end, '18:30') end;
  if nowy::time < endt + interval '15 minutes' or nowy::time >= time '23:00' then return 0; end if;
  for r in select sh.id, sh.staff_id from public.shifts sh join public.staff s on s.id = sh.staff_id and s.status = 'approved'
            where sh.end_at is null and sh.start_at >= (date_trunc('day', nowy) at time zone 'Asia/Yerevan')
              and (sh.end_reminded_at is null or sh.end_reminded_at < now() - interval '55 minutes')
  loop
    perform public._notify(r.staff_id, false, 'Փակեք աշխատանքային օրը', 'Աշխատանքային օրն ավարտվել է, բայց հավելվածում այն դեռ բաց է։ Բացեք հավելվածը և սեղմեք «Ավարտել օրը»։', null);
    update public.shifts set end_reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.shift_close_remind() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shift-close-remind';
    perform cron.schedule('shift-close-remind', '*/15 * * * *', 'select public.shift_close_remind()');
  end if;
end $$;
