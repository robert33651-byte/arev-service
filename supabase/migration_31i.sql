-- migration_31i: место у заявки (клиента) можно исправить. Директор и кассир — всегда, пока заявка не закрыта;
-- автор или держатель заявки — только если места ещё нет.
create or replace function public.lead_set_location(p_id uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; a record; had boolean;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into a from public._lead_actor(r);
  if a.who is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  had := r.lat is not null;
  if a.role = 'worker' and had then return jsonb_build_object('error', 'HAS_LOCATION'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.leads set lat = p_lat, lng = p_lng where id = p_id;
  perform public._lead_log(p_id, a.who, a.role, case when had then 'Տեղը քարտեզում փոխված է' else 'Տեղը նշված է քարտեզում' end);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lead_set_location(uuid, double precision, double precision) from public, anon;
grant execute on function public.lead_set_location(uuid, double precision, double precision) to authenticated;
notify pgrst, 'reload schema';
