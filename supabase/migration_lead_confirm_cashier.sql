-- Кассир (Тамара) сама подтверждает заявку на замер и делает из неё объект — не дожидаясь замерщика.
-- Замерщику (если это не она) приходит уведомление, он становится ответственным за объект. Можно запускать повторно.
create or replace function public.lead_confirm(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; adm boolean := public.is_admin(); pid uuid; nm text; nt text; bank int; rest int;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if adm then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage <> 'confirm' then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  if not coalesce(p_ok, false) then
    if nt is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
    update public.leads set stage = 'fix', fix_note = nt where id = p_id;
    perform public._lead_log(p_id, who, role, '↩️ Չի համապատասխանում՝ ' || nt);
    perform public._notify_cashiers('Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt);
    perform public._notify(null, true, 'Հայտը վերադարձվել է՝ ուղղման', r.client_name || ' · ' || who || '՝ ' || nt, null);
    return jsonb_build_object('ok', true, 'stage', 'fix');
  end if;
  if r.price is null or r.price <= 0 then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  nm := r.client_name;
  insert into public.places(name, kind, lat, lng, radius, client_name, phone, address, note, active, created_by, created_by_name, origin)
  values (nm, 'client', r.lat, r.lng, 200, r.client_name, r.phone, r.address, left(coalesce(r.equipment, ''), 500), r.lat is not null, r.staff_id, r.staff_name, 'worker')
  returning id into pid;
  if r.staff_id is not null and exists(select 1 from public.staff z where z.id = r.staff_id and z.status = 'approved' and not coalesce(z.is_cashier, false)) then
    update public.places set holder_id = r.staff_id, holder_name = r.staff_name, holder_at = now() where id = pid;
    insert into public.place_holder_log(place_id, from_name, to_id, to_name, by_name, by_role, note) values (pid, null, r.staff_id, r.staff_name, who, role, 'замерщик');
    perform public._place_sys(pid, 'Պատասխանատու՝ ' || r.staff_name || ' (չափագրող)', who, null);
    if r.staff_id is distinct from auth.uid() then
      perform public._notify_l(r.staff_id, 'Օբյեկտը ձեզ է վերագրված', nm, 'place:' || pid);
    end if;
  end if;
  if coalesce(r.credit, false) then
    bank := least(coalesce(r.bank_amount, r.price), r.price); rest := r.price - bank;
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('bank', bank, bank, left(nm || coalesce(' · ' || r.bank_name, ''), 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    if rest > 0 then
      insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
      values ('any', rest, rest, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
    end if;
  else
    insert into public.cash_expected(kind, amount, amount_total, source, by_name, staff_id, lat, lng, place_id, origin)
    values ('any', r.price, r.price, left(nm, 170), who, r.staff_id, r.lat, r.lng, pid, 'lead');
  end if;
  update public.leads set stage = 'object', confirm_at = now(), confirm_by = who, place_id = pid where id = p_id;
  perform public._lead_log(p_id, who, role, '✅ Հաստատված է. դարձել է օբյեկտ');
  perform public._notify_cashiers('Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who);
  perform public._notify(null, true, 'Նոր օբյեկտ՝ ' || nm, r.price || ' ֏ · հաստատել է՝ ' || who, null);
  return jsonb_build_object('ok', true, 'stage', 'object', 'place_id', pid);
end $$;
notify pgrst, 'reload schema';
