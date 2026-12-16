-- Касса: кассир (и директор) правит данные объекта — название, клиент, телефон, адрес, описание, мощность.
-- Цена (ожидаемые оплаты) здесь не меняется. Можно запускать повторно, данные не удаляются.
create or replace function public.place_edit(p_id uuid, p_name text, p_client text, p_phone text, p_address text, p_note text, p_power numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.places; n public.places; who text; adm boolean := public.is_admin(); ch jsonb := '{}'::jsonb; nm text;
begin
  if adm then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  nm := nullif(left(trim(coalesce(p_name, '')), 200), '');
  if nm is null then return jsonb_build_object('error', 'NEED_NAME'); end if;
  if p_power is not null and (p_power <= 0 or p_power > 100000) then return jsonb_build_object('error', 'BAD_POWER'); end if;
  select * into o from public.places where id = p_id for update;
  if o.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.places set name = nm,
    client_name = nullif(left(trim(coalesce(p_client, '')), 200), ''),
    phone = nullif(left(trim(coalesce(p_phone, '')), 40), ''),
    address = nullif(left(trim(coalesce(p_address, '')), 300), ''),
    note = nullif(left(trim(coalesce(p_note, '')), 2000), ''),
    power_kw = p_power
  where id = p_id returning * into n;
  if o.name is distinct from n.name then ch := ch || jsonb_build_object('name', jsonb_build_object('from', o.name, 'to', n.name)); end if;
  if o.client_name is distinct from n.client_name then ch := ch || jsonb_build_object('client_name', jsonb_build_object('from', o.client_name, 'to', n.client_name)); end if;
  if o.phone is distinct from n.phone then ch := ch || jsonb_build_object('phone', jsonb_build_object('from', o.phone, 'to', n.phone)); end if;
  if o.address is distinct from n.address then ch := ch || jsonb_build_object('address', jsonb_build_object('from', o.address, 'to', n.address)); end if;
  if o.note is distinct from n.note then ch := ch || jsonb_build_object('note', jsonb_build_object('from', o.note, 'to', n.note)); end if;
  if o.power_kw is distinct from n.power_kw then ch := ch || jsonb_build_object('power_kw', jsonb_build_object('from', o.power_kw, 'to', n.power_kw)); end if;
  if ch = '{}'::jsonb then return jsonb_build_object('ok', true, 'same', true); end if;
  if not adm then   -- правки директора записывает общий триггер admin_audit
    insert into public.admin_log(user_id, actor, action, tbl, row_id, title, changes) values (auth.uid(), who, 'update', 'places', n.id::text, n.name, ch);
    perform public._notify(null, true, 'Օբյեկտի տվյալները փոխվել են ✏️', who || '՝ ' || n.name, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_edit(uuid, text, text, text, text, text, numeric) from public, anon;
grant execute on function public.place_edit(uuid, text, text, text, text, text, numeric) to authenticated;
