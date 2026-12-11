-- Стадии объектов: справочник стадий по фирмам, текущая стадия у объекта и история переходов.
-- Только добавления. Можно запускать повторно.
create table if not exists public.stage_defs(
  firm text not null check (firm in ('ae','eb')),
  idx int not null,
  name text not null,
  kind text,
  role text,
  grp text,
  lim_days int not null default 0,
  per10 boolean not null default false,
  primary key (firm, idx)
);
insert into public.stage_defs(firm, idx, name, kind, role, grp, lim_days, per10) values
('ae',0,'Չափագրում','meas','meas',null,2,false),
('ae',1,'3D մոդելավորում',null,'design',null,2,false),
('ae',2,'Գնառաջարկ','offer','meas',null,1,false),
('ae',3,'Վարկավորում կամ կանխավճար','fin','office',null,2,false),
('ae',4,'ՀԷՑ / տեխ. պայման',null,'office',null,2,false),
('ae',5,'Շինապրանքի առաքում',null,'supply',null,2,false),
('ae',6,'Շինարարական փուլ','build','build',null,3,true),
('ae',7,'Որակի վերահսկում','qc','qc',null,2,false),
('ae',8,'Ավարտական փուլ','final','office',null,0,false),
('ae',9,'Ֆինանսական փուլ','money','office',null,0,false),
('eb',0,'Չափագրում','meas','meas','Նախագծում',2,false),
('eb',1,'Տեխ. պայման','tp','office','Նախագծում',0,false),
('eb',2,'URBAN համաձայնություն',null,'office','Նախագծում',0,false),
('eb',3,'Պայմանագրային փուլ',null,'office','Նախագծում',1,false),
('eb',4,'Նախագիծ՝ ամբողջական',null,'design','Նախագծում',5,false),
('eb',5,'Գնառաջարկ / էսքիզ','offer','meas','Նախագծում',0,false),
('eb',6,'ՀԷՑ համաձայնություն',null,'office','Նախագծում',0,false),
('eb',7,'Նախագծման ավարտ',null,'design','Նախագծում',0,false),
('eb',8,'Շին. պրոցեսի մեկնարկ',null,'office','Շինարարություն',0,false),
('eb',9,'Տեխզննում և նոր օբյեկտի ձևավորում',null,'meas','Շինարարություն',0,false),
('eb',10,'Գնառաջարկ','offer','meas','Շինարարություն',0,false),
('eb',11,'Պայմանագիր','fin','office','Շինարարություն',0,false),
('eb',12,'Ապրանքի գնում',null,'supply','Շինարարություն',0,false),
('eb',13,'Շին. խմբի բանակցություն','crew','build','Շինարարություն',0,false),
('eb',14,'Շին. խմբի հրահանգավորում',null,'build','Շինարարություն',0,false),
('eb',15,'Շին. աշխատանքների սկիզբ','start','build','Շինարարություն',0,false),
('eb',16,'Հիմնական ապրանքի մատակարարում',null,'supply','Շինարարություն',0,false),
('eb',17,'Ընթացիկ առաքում','rep','supply','Շինարարություն',0,false),
('eb',18,'Ավարտ','qc','qc','Շինարարություն',0,false),
('eb',19,'7/9 արձանագրություն',null,'office','Հանձնում',0,false),
('eb',20,'Տեսչականի դիմում',null,'office','Հանձնում',0,false),
('eb',21,'Տեսչական կամ ԷլՏեխ','pick','office','Հանձնում',0,false),
('eb',22,'Տեսչական ստուգայց','insp','office','Հանձնում',0,false),
('eb',23,'Լարման տակ դնելու կարգադրություն',null,'office','Հանձնում',0,false),
('eb',24,'Հանձնված է','money','office','Հանձնում',0,false)
on conflict (firm, idx) do nothing;
alter table public.places add column if not exists stage int;
alter table public.places add column if not exists stage_at timestamptz;
alter table public.places add column if not exists stage_done boolean not null default false;
create table if not exists public.place_stage_log(
  id bigserial primary key,
  place_id uuid not null references public.places(id) on delete cascade,
  at timestamptz not null default now(),
  from_stage int,
  to_stage int,
  done boolean not null default false,
  by_name text,
  note text
);
create index if not exists place_stage_log_place on public.place_stage_log(place_id, at);
alter table public.stage_defs enable row level security;
alter table public.place_stage_log enable row level security;
do $$ begin
  drop policy if exists stage_defs_read on public.stage_defs;
  create policy stage_defs_read on public.stage_defs for select to authenticated using (true);
  drop policy if exists place_stage_log_read on public.place_stage_log;
  create policy place_stage_log_read on public.place_stage_log for select to authenticated using (public.is_admin() or public._is_cashier());
end $$;

-- поставить объект на стадию / снять со стадий (p_stage пусто) / отметить завершённым: директор или кассир
create or replace function public.place_stage_set(p_place uuid, p_stage int, p_done boolean default false, p_note text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.places; d boolean := coalesce(p_done, false);
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  select * into x from public.places where id = p_place for update;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_stage is not null then
    if x.firm is null or x.firm not in ('ae','eb') then return jsonb_build_object('error', 'NEED_FIRM'); end if;
    if not exists(select 1 from public.stage_defs where firm = x.firm and idx = p_stage) then return jsonb_build_object('error', 'BAD_STAGE'); end if;
  else d := false;
  end if;
  if x.stage is not distinct from p_stage and x.stage_done = d then return jsonb_build_object('ok', true, 'same', true); end if;
  insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note)
    values (x.id, x.stage, p_stage, d, a.who, nullif(left(trim(coalesce(p_note, '')), 300), ''));
  update public.places set stage = p_stage, stage_done = d,
         stage_at = case when x.stage is distinct from p_stage then now() else coalesce(stage_at, now()) end
   where id = x.id;
  return jsonb_build_object('ok', true);
end $$;
-- срок стадии в днях: директор или кассир
create or replace function public.stage_def_save(p_firm text, p_idx int, p_lim int, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if p_lim is null or p_lim < 0 or p_lim > 365 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  update public.stage_defs set lim_days = p_lim where firm = p_firm and idx = p_idx; get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.place_stage_set(uuid, int, boolean, text, text), public.stage_def_save(text, int, int, text) from public, anon;
grant execute on function public.place_stage_set(uuid, int, boolean, text, text), public.stage_def_save(text, int, int, text) to authenticated;
notify pgrst, 'reload schema';
