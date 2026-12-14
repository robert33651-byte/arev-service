-- Ожидаемый приход без объекта (заказ работника или запись кассы) → настоящий объект.
-- Создаёт объект с тем же именем, фирмой и местом (если оно было в заказе) и привязывает приход к нему.
create or replace function public.exp_make_place(p_exp uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.cash_expected; r jsonb; pid uuid; nm text;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.cash_expected where id = p_exp for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.status <> 'open' then return jsonb_build_object('error', 'CLOSED'); end if;
  if x.place_id is not null then return jsonb_build_object('error', 'HAS_PLACE'); end if;
  nm := coalesce(nullif(trim(coalesce(x.partner, '')), ''), nullif(trim(coalesce(x.source, '')), ''));
  if nm is null then return jsonb_build_object('error', 'EMPTY'); end if;
  r := public.place_add(nm, x.lat, x.lng, nm, null, null, null, 'client', 200, true);
  if r ? 'error' or (r->>'id') is null then return r; end if;
  pid := (r->>'id')::uuid;
  update public.places set firm = coalesce(x.firm, firm) where id = pid;
  update public.cash_expected set place_id = pid where id = x.id;
  return jsonb_build_object('ok', true, 'place_id', pid, 'name', r->>'name', 'no_location', (r->>'no_location')::boolean);
end $$;
revoke all on function public.exp_make_place(uuid, text) from public, anon;
grant execute on function public.exp_make_place(uuid, text) to authenticated;
notify pgrst, 'reload schema';
