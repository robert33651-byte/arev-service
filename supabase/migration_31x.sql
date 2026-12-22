-- 31x: задачу себе можно привязать к объекту или к клиенту (p_place / p_lead, оба необязательны).
-- Старые вызовы с четырьмя параметрами работают как раньше. Можно запускать повторно.
drop function if exists public.task_self_add(text, text, date, text);
drop function if exists public.task_self_add(text, text, date, text, uuid, uuid);
create function public.task_self_add(p_title text, p_note text default null, p_due date default null, p_priority text default 'normal',
                                     p_place uuid default null, p_lead uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.tasks; pl public.places; ld public.leads; ttl text := trim(coalesce(p_title, ''));
begin
  s := public._staff();
  if ttl = '' then return jsonb_build_object('error','NEED_TITLE'); end if;
  if p_place is not null then
    select * into pl from public.places where id = p_place;
    if pl.id is null then return jsonb_build_object('error','BAD_LINK'); end if;
  elsif p_lead is not null then
    select * into ld from public.leads where id = p_lead;
    if ld.id is null then return jsonb_build_object('error','BAD_LINK'); end if;
    if ld.place_id is not null then select * into pl from public.places where id = ld.place_id; end if;   -- клиент уже стал объектом — задача видна и в объекте
  end if;
  insert into public.tasks(staff_id, title, note, due, priority, created_by, self_added, place_id, lead_id, lat, lng)
  values (s.id, ttl, nullif(trim(p_note),''), p_due,
          case when p_priority in ('important','urgent') then p_priority else 'normal' end, s.id, true, pl.id, ld.id, pl.lat, pl.lng)
  returning * into r;
  if ld.id is not null then perform public._lead_log(ld.id, s.name, 'worker', 'Առաջադրանք իր համար · ' || ttl); end if;
  return to_jsonb(r);
end $$;
revoke all on function public.task_self_add(text, text, date, text, uuid, uuid) from public, anon;
grant execute on function public.task_self_add(text, text, date, text, uuid, uuid) to authenticated;
