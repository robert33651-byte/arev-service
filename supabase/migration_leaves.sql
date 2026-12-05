-- Отпроситься на несколько часов (офисные сотрудники, с компьютера): просьба → директор разрешает или отказывает.
-- Можно запускать повторно.
create table if not exists public.leaves (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  staff_name text,
  day date not null,
  t_from time not null,
  t_to time not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','refused','cancelled')),
  decided_by text, decided_at timestamptz, decide_note text,
  created_at timestamptz not null default now()
);
create index if not exists leaves_staff on public.leaves(staff_id, day);
alter table public.leaves enable row level security;
do $$ begin
  drop policy if exists leaves_read on public.leaves;
  create policy leaves_read on public.leaves for select to authenticated using (public.is_admin() or staff_id = auth.uid());
end $$;

create or replace function public.leave_add(p_day date, p_from time, p_to time, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves; today date := (now() at time zone 'Asia/Yerevan')::date;
begin
  s := public._staff();
  if s.kind <> 'office' then return jsonb_build_object('error', 'NOT_OFFICE'); end if;
  if p_day is null or p_from is null or p_to is null then return jsonb_build_object('error', 'EMPTY'); end if;
  if p_day < today or p_day > today + 60 then return jsonb_build_object('error', 'BAD_DAY'); end if;
  if p_to <= p_from then return jsonb_build_object('error', 'BAD_TIME'); end if;
  if exists(select 1 from public.leaves where staff_id = s.id and day = p_day and status in ('pending','approved') and t_from < p_to and t_to > p_from)
    then return jsonb_build_object('error', 'OVERLAP'); end if;
  insert into public.leaves(staff_id, staff_name, day, t_from, t_to, reason)
  values (s.id, s.name, p_day, p_from, p_to, nullif(left(trim(coalesce(p_reason, '')), 300), '')) returning * into r;
  perform public._notify(null, true, 'Բացակայության խնդրանք՝ ' || s.name,
    to_char(p_day, 'DD.MM') || ', ' || to_char(p_from, 'HH24:MI') || '–' || to_char(p_to, 'HH24:MI') || coalesce(' · ' || r.reason, ''), null);
  return to_jsonb(r);
end $$;

create or replace function public.leave_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.staff; r public.leaves;
begin
  s := public._staff();
  update public.leaves set status = 'cancelled' where id = p_id and staff_id = s.id and status in ('pending','approved') returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._notify(null, true, 'Բացակայության խնդրանքը չեղարկվել է', s.name || ' · ' || to_char(r.day, 'DD.MM') || ', ' || to_char(r.t_from, 'HH24:MI') || '–' || to_char(r.t_to, 'HH24:MI'), null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.leave_decide(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leaves;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'NOT_ADMIN'); end if;
  update public.leaves set status = case when p_ok then 'approved' else 'refused' end, decided_by = public._actor_name(auth.uid()),
         decided_at = now(), decide_note = nullif(left(trim(coalesce(p_note, '')), 300), '')
   where id = p_id and status in ('pending','approved','refused') returning * into r;
  if r.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._notify(r.staff_id, false,
    case when p_ok then 'Բացակայությունը թույլատրված է ✅' else 'Բացակայությունը մերժված է' end,
    to_char(r.day, 'DD.MM') || ', ' || to_char(r.t_from, 'HH24:MI') || '–' || to_char(r.t_to, 'HH24:MI') || coalesce(' · ' || r.decide_note, ''), null);
  return to_jsonb(r);
end $$;
revoke all on function public.leave_add(date, time, time, text), public.leave_cancel(uuid), public.leave_decide(uuid, boolean, text) from public, anon;
grant execute on function public.leave_add(date, time, time, text), public.leave_cancel(uuid), public.leave_decide(uuid, boolean, text) to authenticated;
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'leaves') then
    alter publication supabase_realtime add table public.leaves;
  end if;
exception when others then null; end $$;
notify pgrst, 'reload schema';
