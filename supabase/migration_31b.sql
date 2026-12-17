-- >>> migration_31b.sql
-- ===================================================================
-- Сборка 3.1, часть Б: клиенты у работника. Можно запускать повторно.
-- «Նոր հայտ» (клиент найден, замера ещё нет), замер по своей заявке, фирма и вид с первого шага,
-- обязательные данные Arev Energy (7 пунктов) с отметкой «сейчас нет», напоминания о зависших заявках.
alter table public.leads add column if not exists kind text not null default 'std';   -- std | hh (հեղինակային հսկողություն, только EnergoBuild)
alter table public.leads add column if not exists docs jsonb not null default '{}'::jsonb;   -- {pass:{path}|{no}, email:{v}, copass:{na:true} ...}
alter table public.leads add column if not exists found_by uuid references public.staff(id) on delete set null;   -- кто привёл клиента
alter table public.leads add column if not exists found_name text;
alter table public.leads add column if not exists touched_at timestamptz;   -- последнее движение по заявке (для напоминаний)
alter table public.leads add column if not exists stale_at timestamptz;     -- когда последний раз напомнили
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'leads_kind_chk') then
    alter table public.leads add constraint leads_kind_chk check (kind in ('std','hh'));
  end if;
end $$;

-- ключи обязательных данных: фото (p) или текст (t)
create or replace function public._lead_doc_keys() returns table(k text, typ text, ord int, label text)
language sql immutable as $$
  values ('pass','p',1,'Վարկառուի անձնագիր կամ նույնականացման քարտ'), ('cert','p',2,'Վկայական'), ('email','t',3,'Էլեկտրոնային փոստի հասցե'),
         ('phone1','t',4,'Հեռախոսահամար 1'), ('phone2','t',5,'Հեռախոսահամար 2'),
         ('copass','p',6,'Համավարկառուի անձնագիր կամ նույնականացման քարտ'), ('hec','t',7,'ՀԷՑ բաժանորդային կոդ') $$;

-- очистка присланных данных: только известные ключи; фото — только из своей папки; «нет созаёмщика» — только у созаёмщика
create or replace function public._lead_docs_clean(p_docs jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(d.k, x.v), '{}'::jsonb)
    from public._lead_doc_keys() d
    cross join lateral (select case
        when jsonb_typeof(p_docs -> d.k) <> 'object' then null
        when d.k = 'copass' and (p_docs -> d.k ->> 'na') = 'true' then jsonb_build_object('na', true)
        when d.typ = 'p' and (p_docs -> d.k ->> 'path') like auth.uid()::text || '/%' and length(p_docs -> d.k ->> 'path') < 300
          then jsonb_build_object('path', p_docs -> d.k ->> 'path')
        when d.typ = 't' and nullif(trim(p_docs -> d.k ->> 'v'), '') is not null then jsonb_build_object('v', left(trim(p_docs -> d.k ->> 'v'), 120))
        when nullif(trim(p_docs -> d.k ->> 'no'), '') is not null then jsonb_build_object('no', left(trim(p_docs -> d.k ->> 'no'), 200))
        else null end v) x
   where x.v is not null and jsonb_typeof(p_docs) = 'object' $$;
revoke all on function public._lead_docs_clean(jsonb) from public, anon, authenticated;

-- чего не хватает: только у Arev Energy; пункт закрыт, если есть значение/фото или «созаёмщика нет»
create or replace function public._lead_docs_missing(p_firm text, p_docs jsonb) returns jsonb
language sql immutable as $$
  select case when p_firm = 'ae' then coalesce((
    select jsonb_agg(jsonb_build_object('k', d.k, 'label', d.label, 'typ', d.typ, 'no', p_docs -> d.k ->> 'no') order by d.ord)
      from public._lead_doc_keys() d
     where not (coalesce(p_docs -> d.k, '{}'::jsonb) ? 'path' or coalesce(p_docs -> d.k, '{}'::jsonb) ? 'v' or coalesce(p_docs -> d.k, '{}'::jsonb) ? 'na')), '[]'::jsonb)
    else '[]'::jsonb end $$;

-- фото документов попадают и в общий список файлов заявки (их видят те же, кто видит заявку)
create or replace function public._lead_doc_photos(p_docs jsonb, p_by text) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', p_docs -> d.k ->> 'path', 'by', p_by, 'name', d.label, 'doc', d.k) order by d.ord), '[]'::jsonb)
    from public._lead_doc_keys() d where d.typ = 'p' and (p_docs -> d.k) ? 'path' $$;

-- ---------- замер сразу (как раньше) + фирма, вид, обязательные данные. Старое приложение (9 параметров) работает как прежде ----------
drop function if exists public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb);
create or replace function public.lead_add(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_equipment text, p_price int, p_photos jsonb default null, p_firm text default null, p_kind text default null, p_docs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; cl text; eq text; dc jsonb; kd text;
begin
  s := public._staff();
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if p_lat is not null and (p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then p_lat := null; p_lng := null; end if;
  if p_firm is not null and p_firm not in ('ae','eb') then return jsonb_build_object('error', 'BAD_FIRM'); end if;
  kd := case when p_kind = 'hh' and p_firm = 'eb' then 'hh' else 'std' end;
  dc := case when p_firm = 'ae' then public._lead_docs_clean(p_docs) else '{}'::jsonb end;
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, note, equipment, equipment0, price, price0, photos,
                           firm, kind, docs, found_by, found_name, touched_at)
  values (s.id, s.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          p_lat, p_lng, nullif(left(trim(coalesce(p_note, '')), 2000), ''), eq, eq, p_price, p_price,
          public._lead_files(p_photos, s.name) || public._lead_doc_photos(dc, s.name), p_firm, kd, dc, s.id, s.name, now())
  returning * into r;
  perform public._lead_log(r.id, s.name, 'worker', 'Չափագրումն ուղարկվել է');
  perform public._notify_cashiers('Նոր չափագրում՝ ' || s.name, cl || coalesce(' · ' || p_price || ' ֏', ''));
  perform public._notify(null, true, 'Նոր չափագրում՝ ' || s.name, cl || coalesce(' · ' || p_price || ' ֏', ''), null);
  return jsonb_build_object('id', r.id, 'missing', public._lead_docs_missing(r.firm, r.docs));
end $$;
revoke all on function public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb, text, text, jsonb) from public, anon;
grant execute on function public.lead_add(text, text, text, double precision, double precision, text, text, int, jsonb, text, text, jsonb) to authenticated;

-- ---------- «Նոր հայտ»: работник сам нашёл клиента, замера ещё не было; клиент числится за ним ----------
create or replace function public.lead_new_worker(p_client text, p_phone text, p_address text, p_lat double precision, p_lng double precision,
  p_note text, p_firm text, p_kind text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; cl text; kd text;
begin
  s := public._staff();
  cl := nullif(left(trim(coalesce(p_client, '')), 120), '');
  if cl is null then return jsonb_build_object('error', 'NEED_CLIENT'); end if;
  if p_firm is null or p_firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
  if p_lat is not null and (p_lng is null or p_lat not between 38 and 42 or p_lng not between 43 and 47.5) then p_lat := null; p_lng := null; end if;
  kd := case when p_kind = 'hh' and p_firm = 'eb' then 'hh' else 'std' end;
  if exists(select 1 from public.leads where found_by = s.id and client_name = cl and created_at > now() - interval '2 minutes')
    then return jsonb_build_object('error', 'DUPLICATE'); end if;
  insert into public.leads(staff_id, staff_name, client_name, phone, address, lat, lng, note, need_meas, holder_id, holder_name, firm, kind,
                           found_by, found_name, touched_at)
  values (s.id, s.name, cl, nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_address, '')), 300), ''),
          p_lat, p_lng, nullif(left(trim(coalesce(p_note, '')), 2000), ''), true, s.id, s.name, p_firm, kd, s.id, s.name, now())
  returning * into r;
  perform public._lead_log(r.id, s.name, 'worker', 'Նոր հայտ · հաճախորդին գտել է՝ ' || s.name);
  perform public._notify_cashiers('Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''));
  perform public._notify(null, true, 'Նոր հայտ՝ ' || s.name, cl || coalesce(' · ' || r.address, ''), null);
  return jsonb_build_object('id', r.id);
end $$;
revoke all on function public.lead_new_worker(text, text, text, double precision, double precision, text, text, text) from public, anon;
grant execute on function public.lead_new_worker(text, text, text, double precision, double precision, text, text, text) to authenticated;

-- ---------- «Չափագրումն արված է»: тот, у кого заявка на замер, вносит результат; заявка уходит в офис ----------
create or replace function public.lead_meas_worker(p_id uuid, p_equipment text, p_price int, p_note text default null, p_photos jsonb default null, p_docs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leads; eq text; dc jsonb;
begin
  s := public._staff();
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if r.stage in ('object','closed') then return jsonb_build_object('error', 'CLOSED'); end if;
  if r.holder_id is distinct from s.id then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not r.need_meas then return jsonb_build_object('error', 'ALREADY_MEASURED'); end if;
  if p_price is not null and (p_price <= 0 or p_price > 100000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  eq := nullif(left(trim(coalesce(p_equipment, '')), 2000), '');
  if eq is null then return jsonb_build_object('error', 'NEED_EQUIPMENT'); end if;
  dc := case when r.firm = 'ae' then r.docs || public._lead_docs_clean(p_docs) else r.docs end;
  update public.leads set need_meas = false, holder_id = null, holder_name = null, staff_id = s.id, staff_name = s.name,
         equipment = eq, equipment0 = eq, price = coalesce(p_price, price), price0 = coalesce(p_price, price),
         note = coalesce(nullif(left(trim(coalesce(p_note, '')), 2000), ''), note),
         photos = photos || public._lead_files(p_photos, s.name) || public._lead_doc_photos(public._lead_docs_clean(p_docs), s.name),
         docs = dc, touched_at = now()
   where id = p_id returning * into r;
  perform public._lead_log(p_id, s.name, 'worker', 'Չափագրումն արված է' || coalesce(' · գինը՝ ' || p_price || ' ֏', ''));
  perform public._notify_cashiers('Չափագրումն արված է՝ ' || s.name, r.client_name || coalesce(' · ' || r.price || ' ֏', ''));
  perform public._notify(null, true, 'Չափագրումն արված է՝ ' || s.name, r.client_name || coalesce(' · ' || r.price || ' ֏', ''), null);
  return jsonb_build_object('ok', true, 'missing', public._lead_docs_missing(r.firm, r.docs));
end $$;
revoke all on function public.lead_meas_worker(uuid, text, int, text, jsonb, jsonb) from public, anon;
grant execute on function public.lead_meas_worker(uuid, text, int, text, jsonb, jsonb) to authenticated;

-- ---------- догрузить недостающее: замерщик, тот у кого заявка, ответственный за объект, кассир, директор. Работает и когда заявка стала объектом ----------
create or replace function public.lead_doc_set(p_id uuid, p_key text, p_value text default null, p_path text default null, p_no text default null, p_na boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leads; who text; role text; one jsonb; d record;
begin
  select * into r from public.leads where id = p_id for update;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if public.is_admin() then who := public._actor_name(auth.uid()); role := 'admin';
  elsif public._is_cashier() then who := (select name from public.staff where id = auth.uid()); role := 'cashier';
  elsif exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')
        and (r.staff_id = auth.uid() or r.holder_id = auth.uid() or r.found_by = auth.uid()
             or exists(select 1 from public.places p where p.id = r.place_id and p.holder_id = auth.uid()))
    then who := (select name from public.staff where id = auth.uid()); role := 'worker';
  else return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r.stage = 'closed' then return jsonb_build_object('error', 'CLOSED'); end if;
  select * into d from public._lead_doc_keys() x where x.k = p_key;
  if d.k is null then return jsonb_build_object('error', 'BAD_KEY'); end if;
  one := public._lead_docs_clean(jsonb_build_object(p_key, jsonb_strip_nulls(jsonb_build_object('v', p_value, 'path', p_path, 'no', p_no, 'na', case when p_na then true end)))) -> p_key;
  if one is null then return jsonb_build_object('error', case when d.typ = 'p' then 'NEED_FILE' else 'EMPTY' end); end if;
  update public.leads set docs = docs || jsonb_build_object(p_key, one),
         photos = case when one ? 'path' then photos || jsonb_build_array(jsonb_build_object('path', one ->> 'path', 'by', who, 'name', d.label, 'doc', d.k)) else photos end,
         touched_at = now()
   where id = p_id returning * into r;
  perform public._lead_log(p_id, who, role, case when one ? 'no' then 'Հիմա չկա՝ ' || d.label || ' · ' || (one ->> 'no')
                                                 when one ? 'na' then d.label || '՝ չկա' else 'Ավելացվել է՝ ' || d.label end);
  if r.place_id is not null and not (one ? 'no') then perform public._place_sys(r.place_id, 'Ավելացվել է փաստաթուղթ՝ ' || d.label || ' · ' || who, who, null); end if;
  return jsonb_build_object('ok', true, 'missing', public._lead_docs_missing(r.firm, r.docs));
end $$;
revoke all on function public.lead_doc_set(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.lead_doc_set(uuid, text, text, text, text, boolean) to authenticated;

-- обязательные данные объекта для участников (страница объекта у работника, чат в админке и кассе)
create or replace function public.place_docs(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public._place_member(p_place) then coalesce((
    select jsonb_agg(jsonb_build_object('lead_id', l.id, 'firm', l.firm, 'docs', l.docs, 'missing', public._lead_docs_missing(l.firm, l.docs)) order by l.created_at)
      from public.leads l where l.place_id = p_place and l.firm = 'ae' and l.touched_at is not null), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.place_docs(uuid) from public, anon;
grant execute on function public.place_docs(uuid) to authenticated;

-- ---------- напоминания: заявка у работника 3 дня без движения → ему, раз в сутки; недостающие документы → раз в 3 дня ----------
create or replace function public.lead_stale_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; ms jsonb; who uuid;
begin
  for r in select * from public.leads l where l.stage not in ('object','closed') and l.holder_id is not null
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
  return n;
end $$;
revoke all on function public.lead_stale_reminders() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'lead-stale-reminders';
    perform cron.schedule('lead-stale-reminders', '15 5 * * *', 'select public.lead_stale_reminders()');   -- 09:15 по Еревану
  end if;
end $$;
notify pgrst, 'reload schema';
