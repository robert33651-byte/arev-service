-- Файлы объекта (договор, проект, акты, фото): прикрепляет кассир или директор, видят оба.
create table if not exists public.place_files(
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  path text not null,
  name text,
  by_id uuid,
  by_name text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text
);
create index if not exists place_files_place on public.place_files(place_id);
alter table public.place_files enable row level security;
drop policy if exists place_files_read on public.place_files;
create policy place_files_read on public.place_files for select to authenticated
  using (public.is_admin() or public._is_cashier());

create or replace function public.place_file_add(p_place uuid, p_path text, p_name text default null, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; uid uuid := auth.uid(); x public.place_files;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  if not exists(select 1 from public.places where id = p_place) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_path is null or p_path not like uid::text || '/%' then return jsonb_build_object('error', 'BAD_PATH'); end if;
  if (select count(*) from public.place_files where place_id = p_place and deleted_at is null) >= 60 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  insert into public.place_files(place_id, path, name, by_id, by_name)
  values (p_place, p_path, nullif(left(trim(coalesce(p_name, '')), 160), ''), uid, a.who) returning * into x;
  return to_jsonb(x);
end $$;

create or replace function public.place_file_del(p_id uuid, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; x public.place_files;
begin
  select * into a from public._bank_actor(p_device);
  if a.err is not null then return jsonb_build_object('error', a.err); end if;
  update public.place_files set deleted_at = now(), deleted_by = a.who where id = p_id and deleted_at is null returning * into x;
  if x.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.place_file_add(uuid, text, text, text) from public, anon;
grant execute on function public.place_file_add(uuid, text, text, text) to authenticated;
revoke all on function public.place_file_del(uuid, text) from public, anon;
grant execute on function public.place_file_del(uuid, text) to authenticated;

-- сам файл в хранилище читают директор и кассир (пока файл не удалён из объекта)
do $$ begin
  drop policy if exists photos_read_place on storage.objects;
  create policy photos_read_place on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(
      select 1 from public.place_files f
       where f.path = storage.objects.name and f.deleted_at is null
         and (public.is_admin() or public._is_cashier())));
end $$;
notify pgrst, 'reload schema';
