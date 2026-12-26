-- 32j: об ответе узнаёт тот, на чьё сообщение ответили (лента объекта, переписка клиента, чат задания).
-- Одно событие — одно уведомление: если человеку уже ушло «Նոր նշում …» об этом же сообщении, второе не создаётся.
-- Заменяются place_msg_reply (32e), lead_note (31y) и obj_order_add (только склонение имени); остальное новое. Можно запускать повторно.

-- «Վիգենը պատասխանել է ձեզ». Имя администратора латиницей (из почты) не склоняем, пишем «Տնօրենը»
create or replace function public._reply_title(p_who text, p_role text) returns text
language sql immutable set search_path = public as $$
  select case when p_role = 'admin' and split_part(btrim(coalesce(p_who, '')), ' ', 1) !~ '[Ա-Ֆա-և]$' then 'Տնօրենը'
              else public._hy(split_part(btrim(coalesce(p_who, '')), ' ', 1), 'nom') end || ' պատասխանել է ձեզ' $$;

-- текст ответа без строки-цитаты «↪ Имя: …»; у вложения без подписи — его вид
create or replace function public._reply_text(p_body text, p_kind text) returns text
language sql immutable set search_path = public as $$
  select coalesce(nullif(left(btrim(regexp_replace(regexp_replace(coalesce(p_body, ''), '^↪ [^\n]*(\n|$)', ''), '\s+', ' ', 'g')), 100), ''),
                  case p_kind when 'photo' then 'Լուսանկար' when 'voice' then 'Ձայնային հաղորդագրություն' when 'file' then 'Ֆայլ' else '' end) $$;

-- p_to — номер сообщения ленты; для запроса, у которого в ленте нет стикера (его создала касса или директор), — номер самого запроса
create or replace function public.place_msg_reply(p_place uuid, p_client uuid, p_to uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare q public.place_msgs; m public.place_msgs; r public.cash_requests; x public.places; done boolean := false;
        who uuid; adm boolean := false; csh boolean := false; ttl text; bd text; lnk text;
begin
  if auth.uid() is null or not public._place_member(p_place) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_client is null or p_to is null then return jsonb_build_object('error', 'BAD_REF'); end if;
  select * into q from public.place_msgs where id = p_to and place_id = p_place and kind <> 'sys';
  if q.id is null then
    select * into r from public.cash_requests where id = p_to and place_id = p_place;
    if r.id is null then return jsonb_build_object('error', 'BAD_REF'); end if;
  end if;
  if q.id is not null then
    update public.place_msgs set reply_to = p_to
     where place_id = p_place and client_id = p_client and id <> p_to and reply_to is null and at > now() - interval '2 hours' returning * into m;
    done := m.id is not null;
  else
    select * into m from public.place_msgs where place_id = p_place and client_id = p_client and at > now() - interval '2 hours';
    done := m.id is not null;
  end if;
  if not done then return jsonb_build_object('ok', false); end if;
  -- уведомление только о своём сообщении: чужой номер отправки ничего не разошлёт
  if not (m.staff_id = auth.uid() or (m.staff_id is null and m.role = 'admin' and public.is_admin())) then return jsonb_build_object('ok', true); end if;
  if q.id is not null then who := q.staff_id; adm := q.staff_id is null and q.role = 'admin';
  else who := r.requester_id; csh := r.requester_id is null and r.origin = 'cashier'; adm := r.requester_id is null and r.origin = 'self'; end if;
  select * into x from public.places where id = p_place;
  ttl := public._reply_title(m.by_name, m.role); bd := x.name || coalesce(' · ' || nullif(public._reply_text(m.body, m.kind), ''), ''); lnk := 'place:' || p_place;
  if adm then
    if m.role <> 'admin' and not exists(select 1 from public.notify_queue where to_admins and title = ttl and body = bd and created_at > now() - interval '10 minutes') then
      insert into public.notify_queue(to_staff, to_admins, title, body, link) values (null, true, ttl, bd, lnk);
    end if;
  elsif csh then
    if m.role <> 'cashier' and not exists(select 1 from public.notify_queue where title = ttl and body = bd and created_at > now() - interval '10 minutes') then
      perform public._notify_cashiers_l(ttl, bd, lnk);
    end if;
  elsif who is not null and who is distinct from m.staff_id and exists(select 1 from public.staff where id = who and status = 'approved') then
    -- ответственному place_msg_send уже положил «Նոր նշում օբյեկտում»: если оно ещё не ушло, уточняем его, а не шлём второе
    update public.notify_queue set title = ttl, body = bd where to_staff = who and link = lnk and title = 'Նոր նշում օբյեկտում' and sent_at is null and created_at >= m.at - interval '5 seconds';
    if not found and not exists(select 1 from public.notify_queue where to_staff = who and link = lnk
         and ((title = 'Նոր նշում օբյեկտում' and created_at between m.at - interval '5 seconds' and m.at + interval '5 seconds')
           or (title = ttl and body = bd and created_at > now() - interval '10 minutes'))) then
      perform public._notify_l(who, ttl, bd, lnk);
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- чьё сообщение процитировано строкой «↪ Имя: начало»: совпадают имя и начало текста; иначе последнее сообщение этого человека
create or replace function public._quoted_uid(p_body text, p_log jsonb) returns uuid
language plpgsql immutable set search_path = public as $$
declare g text[]; nm text; tx text; u text;
begin
  g := regexp_match(coalesce(p_body, ''), '^↪ ([^:\n]{1,40}): ?([^\n]*)');
  if g is null then return null; end if;
  nm := btrim(g[1]); tx := btrim(regexp_replace(g[2], '…$', ''));
  select e->>'uid' into u from jsonb_array_elements(coalesce(p_log, '[]'::jsonb)) with ordinality t(e, n)
   where e->>'uid' is not null and split_part(btrim(coalesce(e->>'by', '')), ' ', 1) = nm
   order by (tx <> '' and position(tx in regexp_replace(coalesce(e->>'body', e->>'text', ''), '\s+', ' ', 'g')) > 0) desc, n desc limit 1;
  return u::uuid;
exception when others then return null;
end $$;

CREATE OR REPLACE FUNCTION public.lead_note(p_id uuid, p_text text, p_photos jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.leads; who text; role text; fl jsonb; t text; w uuid;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif r.staff_id = auth.uid() then who := r.staff_name; role := 'worker';
  elsif r.found_by = auth.uid() then who := coalesce(r.found_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  elsif r.holder_id = auth.uid() then who := coalesce(r.holder_name, (select name from public.staff where id = auth.uid())); role := 'worker';
  else   -- 31y: заметку по клиенту может оставить любой подтверждённый сотрудник (цены он по-прежнему не видит)
    select name into who from public.staff where id = auth.uid() and status = 'approved';
    if who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
    role := 'worker';
  end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  t := nullif(left(trim(coalesce(p_text, '')), 1000), '');
  fl := public._lead_files(p_photos, who);
  if t is null and jsonb_array_length(fl) = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  update public.leads set photos = photos || fl where id = p_id;
  -- сообщение чата заявки: текст и его файлы лежат вместе, чтобы лента показывала их как в объекте
  update public.leads set log = log || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', who, 'role', role, 'uid', auth.uid(), 'msg', true,
         'text', coalesce(t, '') || case when jsonb_array_length(fl) > 0 then case when t is null then '' else ' · ' end || '📎 ×' || jsonb_array_length(fl) else '' end,
         'body', t, 'files', case when jsonb_array_length(fl) > 0 then fl end))) where id = p_id;
  if role = 'worker' then
    perform public._notify_cashiers('Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''));
    perform public._notify(null, true, 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), null);
  else
    if coalesce(r.holder_id, r.staff_id) is not null and coalesce(r.holder_id, r.staff_id) is distinct from auth.uid() then
      perform public._notify_l(coalesce(r.holder_id, r.staff_id), 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), 'lead:' || r.id);
    end if;
    if role = 'admin' then perform public._notify_cashiers('Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), '')); end if;
    if role = 'cashier' then perform public._notify(null, true, 'Նոր նշում հայտում', r.client_name || ' · ' || who || coalesce('՝ ' || left(t, 80), ''), null); end if;
  end if;
  -- 32j: автор сообщения, на которое ответили, узнаёт об ответе; тем, кому выше уже отправлено, второе не шлём
  w := public._quoted_uid(t, r.log);
  if w is not null and w is distinct from auth.uid() and (role = 'worker' or w is distinct from coalesce(r.holder_id, r.staff_id))
     and exists(select 1 from public.staff where id = w and status = 'approved' and (role = 'cashier' or not coalesce(is_cashier, false))) then
    perform public._notify_l(w, public._reply_title(who, role), r.client_name || coalesce(' · ' || nullif(public._reply_text(t, case when jsonb_array_length(fl) > 0 then 'file' end), ''), ''), 'lead:' || r.id);
  end if;
  return jsonb_build_object('ok', true);
end $function$;

-- чат задания: директору сообщения работников приходят и так, работникам — ответы директора; не хватало ответа одного исполнителя другому
create or replace function public._task_reply_ping() returns trigger language plpgsql security definer set search_path = public as $$
declare w uuid; t public.tasks; lg jsonb;
begin
  if new.actor_role = 'admin' or new.body is null or left(new.body, 2) <> '↪ ' then return new; end if;
  select jsonb_agg(jsonb_build_object('uid', l.actor_id, 'by', l.actor_name, 'body', l.body) order by l.id) into lg
    from public.task_log l where l.task_id = new.task_id and l.id <> new.id and l.kind <> 'event';
  w := public._quoted_uid(new.body, lg);
  if w is null or w is not distinct from new.actor_id then return new; end if;
  select * into t from public.tasks where id = new.task_id;
  if w = t.staff_id or w = t.staff2_id then
    perform public._notify(w, false, public._reply_title(new.actor_name, new.actor_role), t.title || coalesce(' · ' || nullif(public._reply_text(new.body, new.kind), ''), ''), t.id);
  end if;
  return new;
exception when others then return new;   -- уведомление не должно мешать самому сообщению
end $$;
drop trigger if exists task_log_reply_ping on public.task_log;
create trigger task_log_reply_ping after insert on public.task_log for each row execute function public._task_reply_ping();

-- склонение: «Արսենը գրանցել է», а не «Արսեն-ը» (в остальном тело прежнее)
CREATE OR REPLACE FUNCTION public.obj_order_add(p_place uuid, p_amount numeric, p_cur text DEFAULT 'AMD'::text, p_kind text DEFAULT 'cash'::text, p_due date DEFAULT NULL::date, p_staff uuid DEFAULT NULL::uuid, p_what text DEFAULT NULL::text, p_device text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    perform public._notify(sid, false, 'Հաստատեք պատվերը՝ ' || amt || ' ֏', public._hy(who, 'nom') || ' գրանցել է օբյեկտ՝ ' || pl.name || '։ Հաստատեք կամ առարկեք մեկնաբանությամբ կամ ձայնային հաղորդագրությամբ։', null);
  end if;
  return to_jsonb(x);
end $function$;

revoke all on function public._reply_title(text, text), public._reply_text(text, text), public._quoted_uid(text, jsonb), public._task_reply_ping() from public, anon, authenticated;
revoke all on function public.place_msg_reply(uuid, uuid, uuid) from public, anon;
grant execute on function public.place_msg_reply(uuid, uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
