-- 31r: запрос по объекту с оплатой «перевод» не уходит на подтверждение, а записывается в план расходов объекта (статус 'noted').
alter table public.cash_requests drop constraint if exists cash_requests_status_check;
alter table public.cash_requests add constraint cash_requests_status_check
  check (status in ('new','forwarded','waiting','approved','rejected','paid','cancelled','noted'));

create or replace function public.req_create_obj(p_place uuid, p_cat text, p_amount int, p_how text default 'cash', p_note text default null,
  p_device text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; e text; x public.places; r public.cash_requests; lbl text; how text;
begin
  select * into s from public.staff where id = auth.uid();
  if s.id is null or s.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  if coalesce(s.is_cashier, false) then return jsonb_build_object('error', 'CASHIER_CANNOT'); end if;
  e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  lbl := case p_cat when 'materials' then 'Նյութեր' when 'machinery' then 'Մեքենամեխանիզմ' when 'crew' then 'Շին. խումբ'
                    when 'tool' then 'Գործիք' when 'fuel' then 'Վառելիք' when 'other' then 'Այլ' end;
  if lbl is null then return jsonb_build_object('error', 'BAD_KIND'); end if;
  how := case when p_how = 'transfer' then 'transfer' else 'cash' end;
  if p_voice is not null then e := public._check_photo(p_voice); if e is not null then return jsonb_build_object('error', e); end if; end if;
  insert into public.cash_requests(requester_id, requester_name, origin, amount_asked, purpose, place_id, firm, cat, pay_how, status)
  values (s.id, s.name, 'worker', p_amount, left(lbl || ' · ' || x.name, 200), x.id, x.firm, p_cat, how, case when how = 'transfer' then 'noted' else 'new' end) returning * into r;
  perform public._req_log(r.id, s.id, 'worker', 'event', 'created', p_amount::text, null);
  if coalesce(trim(p_note), '') <> '' then perform public._req_log(r.id, s.id, 'worker', 'text', null, left(trim(p_note), 500), null); end if;
  if p_voice is not null then perform public._req_log(r.id, s.id, 'worker', 'voice', null, null, p_voice); end if;
  perform public._place_sys(x.id, 'Գումարի հայտ՝ ' || p_amount || ' ֏ · ' || lbl || ' · ' || s.name, s.name, x.stage);
  -- перевод: только запись в плане расходов объекта, директору и кассе на подтверждение не уходит
  if how <> 'transfer' then
    perform public._notify_cashiers_l('Запрос денег: ' || s.name || ', ' || p_amount || ' ֏', lbl || ' · ' || x.name, 'req:' || r.id);
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.place_reqs(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._can_see_places() then coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'amount_asked', r.amount_asked, 'amount_approved', r.amount_approved,
           'cat', r.cat, 'pay_how', r.pay_how, 'status', case when r.status = 'noted' then 'Записано в план объекта' else r.status end, 'by', r.requester_name, 'mine', r.requester_id = auth.uid(), 'at', r.created_at, 'purpose', r.purpose) order by r.created_at desc)
      from (select * from public.cash_requests where place_id = p_place order by created_at desc limit 50) r), '[]'::jsonb) else '[]'::jsonb end $$;

revoke all on function public.req_create_obj(uuid, text, int, text, text, text, text), public.place_reqs(uuid) from public, anon;
grant execute on function public.req_create_obj(uuid, text, int, text, text, text, text), public.place_reqs(uuid) to authenticated;

-- уже висящие запросы переводом (по объекту, от работника) становятся записью в плане
update public.cash_requests set status = 'noted'
 where pay_how = 'transfer' and origin = 'worker' and place_id is not null and status in ('new','forwarded','waiting');
