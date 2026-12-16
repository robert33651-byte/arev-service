-- Касса: при добавлении нового клиента можно сразу указать место на карте (точка переходит в объект, когда клиент им становится).
-- Старая функция с 9 параметрами заменяется: прежние вызовы без места продолжают работать. Можно запускать повторно.
drop function if exists public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text);
create or replace function public.lead_add_cashier(p_client text, p_phone text, p_address text, p_equipment text, p_price int, p_note text,
  p_staff uuid, p_need_meas boolean default false, p_firm text default null,
  p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare who text; role text; st public.staff; r public.leads; cl text; eq text; nm boolean := coalesce(p_need_meas, false);
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  else return jsonb_build_object('error', 'NOT_CASHIER'); end if;
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  select * into st from public.staff where id = p_staff and status = 'approved';
  if st.id is null then return jsonb_build_object('error', 'NEED_STAFF'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if not nm and p_price is null then return jsonb_build_object('error', 'NEED_PRICE'); end if;
  if p_firm is not null and p_firm not in ('ae','eb') then p_firm := null; end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  insert into public.leads(staff_id, staff_name, client_name, phone, address, note, equipment, equipment0, price, price0,
                           need_meas, holder_id, holder_name, added_by, firm, lat, lng)
  values (st.id, st.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price,
          nm, case when nm then st.id end, case when nm then st.name end, who, p_firm, p_lat, p_lng)
  returning * into r;
  perform public._lead_log(r.id, who, role, case when nm then 'Հաճախորդն ավելացվել է · չափագրման հայտը փոխանցվել է՝ ' || st.name
                                                 else 'Հաճախորդն ավելացվել է · չափագրել է՝ ' || st.name end);
  if nm then
    perform public._notify(st.id, false, 'Նոր չափագրման հայտ',
      cl || coalesce(' · ' || nullif(trim(coalesce(p_address, '')), ''), '') || coalesce(' · ' || nullif(trim(coalesce(p_phone, '')), ''), ''), null);
  end if;
  return jsonb_build_object('id', r.id);
end $$;
revoke all on function public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text, double precision, double precision) from public, anon;
grant execute on function public.lead_add_cashier(text, text, text, text, int, text, uuid, boolean, text, double precision, double precision) to authenticated;
notify pgrst, 'reload schema';
