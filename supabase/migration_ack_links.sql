-- 1) Кассир записал объект/заказ на работника → работнику уведомление: подтвердить или оспорить (текстом или голосом).
-- 2) Кассир может изменить место объекта.
-- 3) У уведомлений появляется тема (link) — по нажатию приложение открывает нужный экран.
-- Можно запускать повторно.
alter table public.cash_expected add column if not exists ack_status text;     -- null | wait | ok | dispute
alter table public.cash_expected add column if not exists ack_at timestamptz;
alter table public.cash_expected add column if not exists ack_note text;
alter table public.cash_expected add column if not exists ack_voice text;

create or replace function public.obj_order_add(p_place uuid, p_amount numeric, p_cur text default 'AMD', p_kind text default 'cash',
  p_due date default null, p_staff uuid default null, p_what text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; adm boolean := public.is_admin(); e text; who text; pl public.places; amt int; rate numeric; src text; x public.cash_expected; bn text; sid uuid := p_staff;
begin
  if adm then who := public._actor_name(auth.uid());
  else
    s := public._staff();
    if not s.is_cashier then return jsonb_build_object('error', 'NOT_CASHIER'); end if;
    e := public._cash_guard(s, p_device); if e is not null then return jsonb_build_object('error', e); end if;
    who := s.name;
  end if;
  select * into pl from public.places where id = p_place;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_kind, 'any') not in ('cash','bank','any') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  -- кто принёс работу: сотрудник (в т.ч. сам кассир) или директор (он не сотрудник — пишем имя)
  if p_staff is not null and not exists(select 1 from public.staff where id = p_staff) then
    if exists(select 1 from public.admins where user_id = p_staff) then bn := public._actor_name(p_staff); sid := null;
    else return jsonb_build_object('error', 'BAD_STAFF'); end if;
  end if;
  src := left(pl.name || coalesce(' · ' || nullif(trim(coalesce(p_what, '')), ''), ''), 170);
  if p_cur = 'USD' then
    select usd_rate into rate from public.config where id = 1;
    if rate is null or rate <= 0 then return jsonb_build_object('error', 'NO_RATE'); end if;
    amt := round(p_amount * rate);
    src := src || ' · ' || trim(to_char(p_amount, 'FM999999990.##'), '.') || ' $';
  else amt := round(p_amount);
  end if;
  if amt <= 0 or amt > 100000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  insert into public.cash_expected(kind, amount, amount_total, source, due, by_name, staff_id, lat, lng, place_id, partner, origin, brought_name, ack_status)
  values (coalesce(p_kind, 'any'), amt, amt, src, p_due, who, sid, pl.lat, pl.lng, pl.id,
          null, case when adm then 'admin' else 'cashier' end, bn, case when sid is not null and sid is distinct from auth.uid() then 'wait' end)
  returning * into x;
  if x.ack_status = 'wait' then
    perform public._notify(sid, false, 'Հաստատեք պատվերը՝ ' || amt || ' ֏', who || '-ը գրանցել է օբյեկտ՝ ' || pl.name || '։ Հաստատեք կամ առարկեք մեկնաբանությամբ կամ ձայնային հաղորդագրությամբ։', null);
  end if;
  return to_jsonb(x);
end $$;

-- работник: подтвердить или оспорить заказ, записанный на него кассиром
create or replace function public.exp_ack(p_id uuid, p_ok boolean, p_note text default null, p_voice text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; x public.cash_expected; nt text; vc text;
begin
  s := public._staff();
  select * into x from public.cash_expected where id = p_id and staff_id = s.id and ack_status in ('wait','dispute') for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  nt := nullif(left(trim(coalesce(p_note, '')), 500), '');
  vc := case when p_voice like s.id::text || '/%' then p_voice end;
  if not coalesce(p_ok, false) and nt is null and vc is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.cash_expected set ack_status = case when p_ok then 'ok' else 'dispute' end, ack_at = now(), ack_note = nt, ack_voice = vc where id = x.id;
  perform public._notify_cashiers(case when p_ok then 'Պատվերը հաստատվել է ✅' else 'Պատվերը վիճարկվել է ⚠️' end,
    s.name || ' · ' || x.source || ' · ' || coalesce(x.amount_total, x.amount) || ' ֏' || coalesce(' · ' || nt, case when vc is not null then ' · 🎤' else '' end));
  perform public._notify(null, true, case when p_ok then 'Պատվերը հաստատվել է ✅' else 'Պատվերը վիճարկվել է ⚠️' end,
    s.name || ' · ' || x.source || ' · ' || coalesce(x.amount_total, x.amount) || ' ֏' || coalesce(' · ' || nt, case when vc is not null then ' · 🎤' else '' end), null);
  return jsonb_build_object('ok', true);
end $$;

-- заказы работника для приложения (новая версия: со статусом подтверждения)
create or replace function public.exp_my2() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb) from (
    select e.id, e.created_at, e.kind, e.amount, coalesce(e.amount_total, e.amount) amount_total, e.source, e.status, e.due, e.photo, e.lat, e.lng,
           coalesce(e.origin, 'worker') origin, e.by_name, e.ack_status, e.ack_note, e.ack_voice
      from public.cash_expected e where e.staff_id = auth.uid() and e.created_at > now() - interval '90 days'
     order by e.created_at desc limit 100) q
$$;

-- голосовое к спору слышат кассир и директор
create or replace function public._exp_voice_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.cash_expected e where e.ack_voice = p_name and (public._is_cashier() or public.is_admin())) $$;
revoke all on function public._exp_voice_ok(text) from public, anon;
grant execute on function public._exp_voice_ok(text) to authenticated;
do $$ begin
  drop policy if exists photos_read_expvoice on storage.objects;
  create policy photos_read_expvoice on storage.objects for select to authenticated
    using (bucket_id = 'photos' and public._exp_voice_ok(name));
end $$;

-- кассир / директор: изменить место объекта (и заказов этого объекта)
create or replace function public.place_move(p_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pl public.places; who text;
begin
  if public.is_admin() then who := public._actor_name(auth.uid());
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid());
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.places set lat = p_lat, lng = p_lng, active = true where id = p_id returning * into pl;
  if pl.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  update public.cash_expected set lat = p_lat, lng = p_lng where place_id = p_id and status = 'open';
  perform public._notify(null, true, 'Օբյեկտի վայրը փոխվել է 📍', who || '՝ ' || pl.name, null);
  return jsonb_build_object('ok', true, 'name', pl.name);
end $$;
revoke all on function public.exp_ack(uuid, boolean, text, text), public.exp_my2(), public.place_move(uuid, double precision, double precision) from public, anon;
grant execute on function public.exp_ack(uuid, boolean, text, text), public.exp_my2(), public.place_move(uuid, double precision, double precision) to authenticated;

-- тема уведомления: приложение по ней открывает нужный экран
alter table public.notify_queue add column if not exists link text;
create or replace function public._notify_link() returns trigger language plpgsql as $$
declare t text := coalesce(new.title, '');
begin
  if new.link is not null then return new; end if;
  new.link := case
    when new.task_id is not null then 'task'
    when t ~* '(չափագր|Հայտը վերադարձ|Հայտը չկայ|Հաստատեք գինը|Նոր օբյեկտ՝)' then 'lead'
    when t ~* 'Բացակայ' then 'leave'
    when t ~* '(Обращение|Տնօրենի պատասխանը|Դիմում)' then 'appeal'
    when t ~* '(պատվեր|Սպասվող մուտք)' then 'order'
    when t ~* 'օբյեկտ' then 'place'
    when t ~* 'մեքենա' then 'vehicle'
    when t ~* 'Ավարտեք աշխատանքային' then 'shift'
    when t ~* '(запрос|кассир просит|выдать|к выдаче|купил за свои|директор выделил|հայտ)' then 'req'
    when t ~* '(выдали|выдач|приход|запись за|не подтвердил|Մուտք)' then 'cash'
    when t ~* '(задач|առաջադրանք)' then 'task'
    else null end;
  return new;
end $$;
drop trigger if exists notify_link on public.notify_queue;
create trigger notify_link before insert on public.notify_queue for each row execute function public._notify_link();
notify pgrst, 'reload schema';
