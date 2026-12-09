-- Объекты: стадии работы и закрытые поля (09.12.2026).
-- Отдельная таблица, видна ТОЛЬКО администраторам: цена работы, расчёт со строителями,
-- группа, логин/пароль инвертора, текущая стадия. Таблица places читается всеми работниками,
-- поэтому эти данные в неё класть нельзя.
-- Стадии: 0 Չափագրում հայտ · 1 Նախագծային փուլ · 2 Բանկային կամ պայմանագրային փուլ · 3 ՀԷՑ փուլ
--         4 Առաքում · 5 Տեղադրում · 6 Բանկային · 7 = завершён
-- Можно запускать повторно.
create table if not exists public.place_admin(
  place_id uuid primary key references public.places(id) on delete cascade,
  stage int not null default 0 check (stage between 0 and 7),
  stage_log jsonb not null default '[]'::jsonb,
  price numeric(14,2),
  builders_ask numeric(14,2),
  builders_paid numeric(14,2),
  team text,
  inv_login text,
  inv_pass text,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.place_admin enable row level security;
do $$ begin
  drop policy if exists place_admin_all on public.place_admin;
  create policy place_admin_all on public.place_admin for all to authenticated using (public.is_admin()) with check (public.is_admin());
end $$;
grant select, insert, update, delete on public.place_admin to authenticated;
notify pgrst, 'reload schema';
