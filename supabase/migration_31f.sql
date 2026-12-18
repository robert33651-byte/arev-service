-- migration_31f: клиент, который не становится объектом — «Մերժում» или «Երկարաձգել» (срок и причина).
-- Отказать или отложить может директор, кассир, автор заявки и тот, у кого она сейчас. Только добавления и замена функций.
alter table public.leads add column if not exists hold_until date;
alter table public.leads add column if not exists hold_reason text;
alter table public.leads add column if not exists hold_by text;
alter table public.leads add column if not exists hold_at timestamptz;
alter table public.leads add column if not exists hold_notified date;

create or replace function public._lead_actor(r public.leads, out who text, out role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif auth.uid() in (r.staff_id, r.holder_id, r.found_by) and exists(select 1 from public.staff s where s.id = auth.uid() and s.status = 'approved') then
    who := (select name from public.staff where id = auth.uid()); role := 'worker';
  end if;
end $$;
revoke all on function public._lead_actor(public.leads) from public, anon, authenticated;

-- «Երկարաձգել»: срок и причина обязательны; p_until = null — снять отсрочку
create or replace function public.lead_hold(p_id uuid, p_until date, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; a record; rs text := nullif(left(trim(coalesce(p_reason, '')), 300), ''); td date := (now() at time zone 'Asia/Yerevan')::date;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._lead_actor(r);
  if a.who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if p_until is null then
    if r.hold_until is null then return jsonb_build_object('ok', true, 'same', true); end if;
    update public.leads set hold_until = null, hold_reason = null, hold_by = null, hold_at = null, hold_notified = null, touched_at = now() where id = p_id;
    perform public._lead_log(p_id, a.who, a.role, 'Հետաձգումը հանված է');
    return jsonb_build_object('ok', true);
  end if;
  if p_until <= td or p_until > td + 730 then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if rs is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.leads set hold_until = p_until, hold_reason = rs, hold_by = a.who, hold_at = now(), hold_notified = null, touched_at = now() where id = p_id;
  perform public._lead_log(p_id, a.who, a.role, 'Երկարաձգվել է մինչև ' || to_char(p_until, 'DD.MM.YYYY') || ' · ' || rs);
  if a.role = 'worker' then
    perform public._notify_cashiers('Հայտը երկարաձգվել է', r.client_name || ' · մինչև ' || to_char(p_until, 'DD.MM') || ' · ' || a.who || '՝ ' || rs);
    perform public._notify(null, true, 'Հայտը երկարաձգվել է', r.client_name || ' · մինչև ' || to_char(p_until, 'DD.MM') || ' · ' || a.who || '՝ ' || rs, null);
  elsif coalesce(r.holder_id, r.staff_id) is not null then
    perform public._notify(coalesce(r.holder_id, r.staff_id), false, 'Հայտը երկարաձգվել է', r.client_name || ' · մինչև ' || to_char(p_until, 'DD.MM') || ' · ' || rs, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_hold(uuid, date, text) from public, anon;
grant execute on function public.lead_hold(uuid, date, text) to authenticated;

-- «Մերժում»: клиент не становится объектом, причина обязательна
create or replace function public.lead_reject(p_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; a record; rs text := nullif(left(trim(coalesce(p_reason, '')), 300), '');
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._lead_actor(r);
  if a.who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if rs is null then return jsonb_build_object('error', 'NEED_NOTE'); end if;
  update public.leads set stage = 'closed', closed_at = now(), closed_by = a.who, closed_reason = rs, hold_until = null, hold_reason = null where id = p_id;
  perform public._lead_log(p_id, a.who, a.role, 'Մերժում · ' || rs);
  if a.role = 'worker' then
    perform public._notify_cashiers('Հայտը մերժվել է', r.client_name || ' · ' || a.who || '՝ ' || rs);
    perform public._notify(null, true, 'Հայտը մերժվել է', r.client_name || ' · ' || a.who || '՝ ' || rs, null);
  elsif r.staff_id is not null then
    perform public._notify(r.staff_id, false, 'Հայտը մերժվել է', r.client_name || ' · ' || rs, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_reject(uuid, text) from public, anon;
grant execute on function public.lead_reject(uuid, text) to authenticated;

-- напоминания: отложенные заявки не тревожим до срока; когда срок наступил — напоминаем один раз
create or replace function public.lead_stale_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; ms jsonb; who uuid;
begin
  for r in select * from public.leads l where l.stage not in ('object','closed') and l.holder_id is not null
            and (l.hold_until is null or l.hold_until < (now() at time zone 'Asia/Yerevan')::date)
            and coalesce(l.touched_at, l.created_at) < now() - interval '3 days' and coalesce(l.stale_at, '-infinity') < now() - interval '20 hours' loop
    perform public._notify(r.holder_id, false, 'Հայտը 3 օր անշարժ է', r.client_name || ' · նշեք չափագրումը կամ փոխանցեք', null);
    update public.leads set stale_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select l.*, p.holder_id place_holder from public.leads l left join public.places p on p.id = l.place_id
            where l.firm = 'ae' and l.stage <> 'closed' and not l.need_meas and l.touched_at is not null and coalesce(l.stale_at, '-infinity') < now() - interval '3 days'
              and coalesce(l.touched_at, l.created_at) < now() - interval '1 day' loop
    ms := public._lead_docs_missing(r.firm, r.docs);
    if jsonb_array_length(ms) = 0 then continue; end if;
    who := coalesce(r.place_holder, r.staff_id);
    perform public._notify(who, false, 'Պակասում է փաստաթուղթ՝ ' || jsonb_array_length(ms), r.client_name || ' · ' || (select string_agg(x ->> 'label', ', ') from jsonb_array_elements(ms) x), null);
    update public.leads set stale_at = now() where id = r.id; n := n + 1;
  end loop;
  for r in select * from public.leads l where l.stage not in ('object','closed') and l.hold_until is not null
            and l.hold_until <= (now() at time zone 'Asia/Yerevan')::date and l.hold_notified is distinct from l.hold_until loop
    who := coalesce(r.holder_id, r.staff_id);
    if who is not null then perform public._notify(who, false, 'Հետաձգման ժամկետը լրացել է', r.client_name || coalesce(' · ' || r.hold_reason, ''), null); end if;
    perform public._notify_cashiers('Հետաձգման ժամկետը լրացել է', r.client_name || coalesce(' · ' || r.hold_reason, ''));
    update public.leads set hold_notified = r.hold_until where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
notify pgrst, 'reload schema';
