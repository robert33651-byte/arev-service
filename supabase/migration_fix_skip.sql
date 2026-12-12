-- Постоянные расходы: «в этом месяце уже оплачено» — строка не считается до конца месяца, со следующего считается снова
alter table public.fixed_costs add column if not exists skip_month text;
create or replace function public.fixed_cost_skip(p_id uuid, p_skip boolean, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.fixed_costs;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  update public.fixed_costs set skip_month = case when coalesce(p_skip, true) then to_char(now() at time zone 'Asia/Yerevan', 'YYYY-MM') else null end,
         updated_at = now(), updated_by = a.who where id = p_id returning * into x;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return to_jsonb(x);
end $$;
revoke all on function public.fixed_cost_skip(uuid, boolean, text) from public, anon;
grant execute on function public.fixed_cost_skip(uuid, boolean, text) to authenticated;
notify pgrst, 'reload schema';
