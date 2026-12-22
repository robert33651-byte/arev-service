-- 31w: «Տնօրենի օբյեկտ» — отметка собственного объекта компании (офис, склад и т. п.).
-- У такого объекта нет этапов; задачи, запросы денег и файлы работают как у обычного. Можно запускать повторно.
alter table public.places add column if not exists dir_own boolean not null default false;
