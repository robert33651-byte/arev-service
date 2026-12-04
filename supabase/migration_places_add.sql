-- Объекты добавляют не только директор: кассир с компьютера, позже — работники из приложения.
-- Всё попадает в тот же список мест (places), который уже использует админка.
-- Кассир добавляет без уведомления; объект от работника — директору приходит уведомление «Նոր օբյեկտ».
-- Можно запускать повторно.
alter table public.places add column if not exists created_by uuid references public.staff(id) on delete set null;
alter table public.places add column if not exists created_by_name text;
alter table public.places add column if not exists origin text not null default 'admin';

create or replace function public.place_add(p_name text, p_lat double precision, p_lng double precision,
  p_client_name text default null, p_phone text default null, p_address text default null, p_note text default null,
  p_kind text default 'client', p_radius int default 200, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; adm boolean := public.is_admin(); near record; pl public.places; who text; org text;
begin
  if not adm then s := public._staff(); end if;
  if coalesce(trim(p_name), '') = '' then return jsonb_build_object('error', 'NEED_NAME'); end if;
  if p_lat is null or p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5 then
    return jsonb_build_object('error', 'BAD_LOCATION');   -- координаты не в Армении: скорее всего, перепутаны или вставлены не те цифры
  end if;
  if p_kind not in ('client','supplier','warehouse','other') then p_kind := 'client'; end if;
  -- рядом уже есть объект — не плодим дубли, если не подтвердили явно
  if not p_force then
    select p.name, round(public.dist_m(p_lat, p_lng, p.lat, p.lng)) as d into near
      from public.places p where p.active and public.dist_m(p_lat, p_lng, p.lat, p.lng) < 60
     order by public.dist_m(p_lat, p_lng, p.lat, p.lng) limit 1;
    if near.name is not null then return jsonb_build_object('error', 'NEAR', 'name', near.name, 'dist', near.d); end if;
  end if;
  who := case when adm then public._actor_name(auth.uid()) else s.name end;
  org := case when adm then 'admin' when s.is_cashier then 'cashier' else 'worker' end;
  insert into public.places(name, kind, lat, lng, radius, note, client_name, phone, address, created_by, created_by_name, origin)
  values (left(trim(p_name), 120), p_kind, p_lat, p_lng, greatest(30, least(3000, coalesce(p_radius, 200))),
          nullif(left(trim(coalesce(p_note, '')), 500), ''), nullif(left(trim(coalesce(p_client_name, '')), 120), ''),
          nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 200), ''),
          case when adm then null else s.id end, who, org)
  returning * into pl;
  if org = 'worker' then
    perform public._notify(null, true, 'Նոր օբյեկտ 📍', who || '՝ ' || pl.name, null);
  end if;
  return jsonb_build_object('id', pl.id, 'name', pl.name);
end $$;
revoke all on function public.place_add from public, anon;
grant execute on function public.place_add to authenticated;
