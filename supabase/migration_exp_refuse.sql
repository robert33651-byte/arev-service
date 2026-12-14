-- «Клиент отказался»: отмена ожидаемого прихода с комментарием (причина видна директору в журнале)
alter table public.cash_expected add column if not exists close_note text;
create or replace function public.exp_refuse(p_id uuid, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.exp_close(p_id, false, p_device);
  if r ? 'error' then return r; end if;
  update public.cash_expected set close_note = nullif(left(trim(coalesce(p_note, '')), 500), '') where id = p_id and status = 'cancelled';
  return r;
end $$;
revoke all on function public.exp_refuse(uuid, text, text) from public, anon;
grant execute on function public.exp_refuse(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';
