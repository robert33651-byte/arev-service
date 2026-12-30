-- 32u (запись 836): бланк замера Solar («Ընդհանուր տեղեկություն») хранится в заявке по полям. Только новое, существующие функции не заменяются.
-- Заполняет любой подтверждённый работник, кассир или директор (права в объектах равные, запись 808); цен в бланке нет.
alter table public.leads add column if not exists meas_form jsonb;

create or replace function public._meas_num(v text, hi numeric) returns numeric language sql immutable set search_path to 'public' as $$
  select case when replace(trim(v), ',', '.') ~ '^[0-9]{1,5}(\.[0-9]{1,3})?$' then nullif(least(replace(trim(v), ',', '.')::numeric, hi), 0) end $$;

-- оставляет только известные поля бланка и разумные числа
create or replace function public._meas_clean(p jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare o jsonb := '{}'; a jsonb; e jsonb; r jsonb; k text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  if p ->> 'ph' in ('1', '3') then o := o || jsonb_build_object('ph', (p ->> 'ph')::int); end if;
  foreach k in array array['roofs', 'obst'] loop
    a := '[]';
    if jsonb_typeof(p -> k) = 'array' then
      for e in select x from jsonb_array_elements(p -> k) with ordinality t(x, n) where jsonb_typeof(x) = 'object' order by n limit 12 loop
        r := jsonb_strip_nulls(jsonb_build_object('l', public._meas_num(e ->> 'l', 1000), 'w', public._meas_num(e ->> 'w', 1000), 'h', public._meas_num(e ->> 'h', 300),
               'a', case when k = 'roofs' then case when trim(e ->> 'a') = '0' then 0 else public._meas_num(e ->> 'a', 90) end end,
               'pos', case when k = 'obst' then nullif(left(trim(coalesce(e ->> 'pos', '')), 200), '') end));
        if r <> '{}'::jsonb then a := a || jsonb_build_array(r); end if;
      end loop;
    end if;
    if jsonb_array_length(a) > 0 then o := o || jsonb_build_object(k, a); end if;
  end loop;
  if coalesce(p ->> 'obst_no', '') = 'true' and not (o ? 'obst') then o := o || '{"obst_no":true}'; end if;
  a := '{}';
  if jsonb_typeof(p -> 'cab') = 'object' then
    foreach k in array array['dc', 'ac', 'ge', 'le'] loop
      if p -> 'cab' ->> k = 'no' then a := a || jsonb_build_object(k, 'no');
      elsif public._meas_num(p -> 'cab' ->> k, 5000) is not null then a := a || jsonb_build_object(k, public._meas_num(p -> 'cab' ->> k, 5000)); end if;
    end loop;
  end if;
  if a <> '{}'::jsonb then o := o || jsonb_build_object('cab', a); end if;
  if nullif(trim(coalesce(p ->> 'note', '')), '') is not null then o := o || jsonb_build_object('note', left(trim(p ->> 'note'), 2000)); end if;
  if coalesce(p ->> 'sketch', '') ~ '^[0-9a-zA-Z._/-]+$' and length(p ->> 'sketch') < 300 and position('..' in p ->> 'sketch') = 0 then o := o || jsonb_build_object('sketch', p ->> 'sketch'); end if;
  return o;
end $$;

create or replace function public.lead_form_set(p_id uuid, p_form jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r public.leads; who text; role text; f jsonb; was boolean;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved') then who := (select name from public.staff where id = auth.uid()); role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.stage = 'closed' then return jsonb_build_object('error', 'CLOSED'); end if;
  f := public._meas_clean(p_form);
  if f is null or f = '{}'::jsonb then return jsonb_build_object('error', 'EMPTY'); end if;
  -- чертёж — только файл из своей папки либо тот, что уже был в бланке
  if f ? 'sketch' and split_part(f ->> 'sketch', '/', 1) <> auth.uid()::text and f ->> 'sketch' is distinct from r.meas_form ->> 'sketch' then return jsonb_build_object('error', 'BAD_FILE'); end if;
  was := r.meas_form is not null;
  if was and (r.meas_form - 'by' - 'at') = f then return jsonb_build_object('ok', true, 'same', true); end if;
  update public.leads set meas_form = f || jsonb_build_object('by', who, 'at', now()), touched_at = now(),
         photos = case when f ? 'sketch' and f ->> 'sketch' is distinct from r.meas_form ->> 'sketch'
                       then coalesce(photos, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('path', f ->> 'sketch', 'by', who, 'name', 'Գծագիր')) else photos end
   where id = p_id;
  perform public._lead_log(p_id, who, role, case when was then 'Չափագրման ձևաթուղթը փոփոխվել է' else 'Չափագրման ձևաթուղթը լրացվել է' end);
  if r.place_id is not null then perform public._place_sys(r.place_id, case when was then 'Չափագրման ձևաթուղթը փոփոխվել է · ' else 'Չափագրման ձևաթուղթը լրացվել է · ' end || who, who, null); end if;
  return jsonb_build_object('ok', true);
end $$;

-- бланк по заявке или по объекту, который из неё вырос
create or replace function public.lead_form_get(p_lead uuid default null, p_place uuid default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r public.leads;
begin
  if not (public.is_admin() or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_lead is not null then select * into r from public.leads where id = p_lead;
  elsif p_place is not null then select * into r from public.leads where place_id = p_place order by (meas_form is null), created_at desc limit 1; end if;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('lead_id', r.id, 'form', r.meas_form, 'client_name', r.client_name, 'phone', r.phone, 'address', r.address, 'lat', r.lat, 'lng', r.lng, 'hec', r.docs -> 'hec' ->> 'v');
end $$;

revoke all on function public._meas_num(text, numeric), public._meas_clean(jsonb), public.lead_form_set(uuid, jsonb), public.lead_form_get(uuid, uuid) from public, anon;
grant execute on function public.lead_form_set(uuid, jsonb), public.lead_form_get(uuid, uuid) to authenticated;
revoke execute on function public._meas_num(text, numeric), public._meas_clean(jsonb) from authenticated;
