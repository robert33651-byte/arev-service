-- migration_31l: у каждого файла в ленте объекта записано, откуда он загружен:
--   camera — снят камерой приложения на месте (есть время съёмки и точка);
--   phone  — выбран из файлов / галереи телефона (точка — где был телефон в момент загрузки, если известна);
--   web    — загружен с компьютера (касса, админка).
-- Только добавления: колонка, триггер, одна новая функция.
alter table public.place_msgs add column if not exists src text;
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'place_msgs_src_chk') then
    alter table public.place_msgs add constraint place_msgs_src_chk check (src is null or src in ('camera','phone','web'));
  end if;
end $$;
create or replace function public._place_msg_src() returns trigger language plpgsql as $$
begin
  if new.src is null and new.path is not null then
    new.src := case when new.role in ('cashier','admin') then 'web' when new.kind = 'photo' then 'camera' else 'phone' end;
  end if;
  return new;
end $$;
drop trigger if exists place_msg_src on public.place_msgs;
create trigger place_msg_src before insert on public.place_msgs for each row execute function public._place_msg_src();
update public.place_msgs set src = case when role in ('cashier','admin') then 'web' when kind = 'photo' then 'camera' else 'phone' end
 where src is null and path is not null;

-- телефон сообщает, где он был, когда загружал файл из галереи (только своё сообщение, только если точки ещё нет)
create or replace function public.place_msg_loc(p_place uuid, p_client uuid, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return jsonb_build_object('error', 'BAD_LOCATION'); end if;
  update public.place_msgs set lat = p_lat, lng = p_lng
   where place_id = p_place and client_id = p_client and staff_id = auth.uid() and lat is null and at > now() - interval '2 hours';
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.place_msg_loc(uuid, uuid, double precision, double precision) from public, anon;
grant execute on function public.place_msg_loc(uuid, uuid, double precision, double precision) to authenticated;
notify pgrst, 'reload schema';
