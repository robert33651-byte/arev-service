-- 31u. ДОСТУП: все сотрудники видят все объекты и всех клиентов, пишут и прикрепляют файлы в любом объекте;
-- суммы и цены — только директор, кассир, ответственный за объект (и автор записи). Можно запускать повторно.

-- кто видит деньги по объекту
create or replace function public._place_money(p_place uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public._is_cashier()
      or exists(select 1 from public.places p where p.id = p_place and p.holder_id = auth.uid()) $$;
revoke all on function public._place_money(uuid) from public, anon;
grant execute on function public._place_money(uuid) to authenticated;

-- участник ленты: любой подтверждённый сотрудник (раньше — только причастные)
create or replace function public._place_member(p_place uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public._is_cashier()
      or exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved') $$;

-- лента: служебные строки с суммами видят только те, кто видит деньги
drop policy if exists pm_read on public.place_msgs;
create policy pm_read on public.place_msgs for select to authenticated
  using (public._place_member(place_id) and (kind <> 'sys' or coalesce(body, '') not like '%֏%' or public._place_money(place_id)));

-- кто пишет в ленту: ответственный как раньше; остальные подтверждённые сотрудники — тоже (роль «работник», с теми же проверками смены и места)
create or replace function public._place_actor_chat(p_place public.places, p_device text, p_mocked boolean, out who text, out role text, out uid uuid, out err text)
language plpgsql security definer set search_path = public as $$
declare s public.staff;
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin'; return; end if;
  select * into s from public.staff where id = auth.uid();
  if s.id is null or s.status <> 'approved' then err := 'NOT_APPROVED'; return; end if;
  if coalesce(s.is_cashier, false) then
    err := public._cash_guard(s, p_device); who := s.name; role := 'cashier'; uid := s.id; return;
  end if;
  err := public._guard(s, p_device, p_mocked); who := s.name; role := 'worker'; uid := s.id;
end $$;
revoke all on function public._place_actor_chat(public.places, text, boolean) from public, anon, authenticated;

create or replace function public.place_msg_send(p_place uuid, p_client uuid, p_kind text, p_body text default null, p_path text default null,
  p_name text default null, p_size bigint default null, p_dur int default null, p_tag text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; m public.place_msgs; t text; tg text;
begin
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_client is not null then
    select * into m from public.place_msgs where place_id = p_place and client_id = p_client;
    if m.id is not null then return to_jsonb(m); end if;
  end if;
  select * into a from public._place_actor_chat(x, p_device, false);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_kind not in ('text','file','voice','photo') then return jsonb_build_object('error', 'WRONG_KIND'); end if;
  if p_kind = 'photo' and a.role = 'worker' then return jsonb_build_object('error', 'WRONG_KIND'); end if;
  t := nullif(left(trim(coalesce(p_body, '')), 2000), '');
  if p_kind = 'text' and t is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if p_kind <> 'text' and not public._own_path(p_path) then return jsonb_build_object('error', 'NEED_FILE'); end if;
  tg := case when p_tag = 'qc' then 'qc' when p_tag = 'stage' and p_kind = 'file' and x.stage is not null and x.holder_id is not distinct from a.uid then 'stage' else null end;
  insert into public.place_msgs(place_id, client_id, staff_id, by_name, role, kind, body, path, fname, size_b, dur_s, stage, tag)
  values (x.id, p_client, a.uid, a.who, a.role, p_kind, t, case when p_kind <> 'text' then p_path end, left(p_name, 120), p_size,
          case when p_kind = 'voice' then least(greatest(coalesce(p_dur, 0), 0), 7200) end, x.stage, tg)
  returning * into m;
  if a.role <> 'worker' and x.holder_id is not null and x.holder_id is distinct from a.uid then
    perform public._notify_l(x.holder_id, 'Նոր նշում օբյեկտում', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  if tg = 'qc' and a.role = 'worker' then
    perform public._notify_cashiers_l('Որակի ստուգում՝ նոր նյութ', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  return to_jsonb(m);
end $$;

create or replace function public.place_photo_add(p_place uuid, p_client uuid, p_path text, p_tag text,
  p_lat double precision, p_lng double precision, p_acc real, p_mocked boolean, p_device text,
  p_taken_at timestamptz default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.places; a record; m public.place_msgs; e text; sh uuid; tk timestamptz; tg text;
begin
  select * into x from public.places where id = p_place;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_client is not null then
    select * into m from public.place_msgs where place_id = p_place and client_id = p_client;
    if m.id is not null then return to_jsonb(m); end if;
  end if;
  select * into a from public._place_actor_chat(x, p_device, p_mocked);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  tg := case when p_tag = 'qc' then 'qc' when x.holder_id is not distinct from a.uid or a.role <> 'worker' then 'stage' else null end;   -- фото не ответственного не засчитывается как фото этапа
  if a.role = 'worker' then
    e := public._check_photo(p_path); if e is not null then return jsonb_build_object('error', e); end if;
    if exists(select 1 from public.place_msgs where path = p_path) or exists(select 1 from public.work_photos where path = p_path) then
      return jsonb_build_object('error', 'PHOTO_USED');
    end if;
    tk := least(coalesce(p_taken_at, now()), now());
    if tk < now() - interval '48 hours' then return jsonb_build_object('error', 'PHOTO_TOO_OLD'); end if;
    select id into sh from public.shifts where staff_id = a.uid and start_at <= tk + interval '5 minutes' and (end_at is null or end_at >= tk) order by start_at desc limit 1;
    if sh is null then return jsonb_build_object('error', 'NO_OPEN_SHIFT'); end if;
    insert into public.work_photos(staff_id, path, kind, object, note, place_id, shift_id, lat, lng, acc, device, taken_at)
    values (a.uid, p_path, 'other', x.name, nullif(trim(p_note), ''), x.id, sh, p_lat, p_lng, p_acc, p_device, case when p_taken_at is not null then tk end);
  elsif not public._own_path(p_path) then return jsonb_build_object('error', 'NEED_FILE');
  end if;
  insert into public.place_msgs(place_id, client_id, staff_id, by_name, role, kind, body, path, stage, tag, lat, lng, taken_at)
  values (x.id, p_client, a.uid, a.who, a.role, 'photo', nullif(left(trim(coalesce(p_note, '')), 500), ''), p_path, x.stage, tg, p_lat, p_lng, tk)
  returning * into m;
  if tg = 'qc' and a.role = 'worker' then
    perform public._notify_cashiers_l('Որակի ստուգում՝ նոր նյութ', x.name || ' · ' || a.who, 'place:' || x.id);
  end if;
  return to_jsonb(m);
end $$;

revoke all on function public.place_msg_send(uuid, uuid, text, text, text, text, bigint, int, text, text), public.place_photo_add(uuid, uuid, text, text, double precision, double precision, real, boolean, text, timestamptz, text) from public, anon;
grant execute on function public.place_msg_send(uuid, uuid, text, text, text, text, bigint, int, text, text), public.place_photo_add(uuid, uuid, text, text, double precision, double precision, real, boolean, text, timestamptz, text) to authenticated;

-- «Новые клиенты» для всех: карточки без цен, оплаты и банка
create or replace function public.leads_board() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved') or public.is_admin() then coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'client_name', l.client_name, 'phone', l.phone, 'address', l.address, 'firm', l.firm, 'stage', l.stage,
             'need_meas', l.need_meas, 'need', l.need, 'holder_id', l.holder_id, 'holder_name', l.holder_name, 'staff_id', l.staff_id, 'staff_name', l.staff_name,
             'found_by', l.found_by, 'found_name', l.found_name, 'created_at', l.created_at, 'touched_at', l.touched_at, 'hold_until', l.hold_until, 'place_id', l.place_id) order by l.created_at desc)
      from (select * from public.leads where stage not in ('closed','object') order by created_at desc limit 200) l), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.leads_board() from public, anon;
grant execute on function public.leads_board() to authenticated;
notify pgrst, 'reload schema';
