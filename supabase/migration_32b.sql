-- 32b: кто отвечает за отдел стадии (для приложения директора).
-- У стадии в stage_defs записан отдел (role), а не человек. Здесь хранится, какие сотрудники отвечают за отдел:
-- при просрочке стадии директор видит имя. Если за отдел отвечают несколько человек, показывается тот из них,
-- у кого объект сейчас на руках (places.holder_id). Имена в репозиторий не записываются: таблица заполняется в базе.
-- Можно запускать повторно. Функции не заменяются.
create table if not exists public.stage_role_staff(
  firm text not null default 'ae' check (firm in ('ae','eb','hh')),
  role text not null check (role in ('meas','design','office','supply','build','qc')),
  staff_id uuid not null references public.staff(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (firm, role, staff_id)
);
alter table public.stage_role_staff enable row level security;
drop policy if exists srs_read on public.stage_role_staff;
create policy srs_read on public.stage_role_staff for select to authenticated using (public._can_see_places());
drop policy if exists srs_admin on public.stage_role_staff;
create policy srs_admin on public.stage_role_staff for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.stage_role_staff from anon;
grant select, insert, update, delete on public.stage_role_staff to authenticated;
