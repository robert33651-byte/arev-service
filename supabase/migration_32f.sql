-- 32f: история объекта «из рук в руки» по стадиям — для работников и директора.
-- Таблицы place_holder_log и place_stage_log читают только директор и кассир; эта функция отдаёт
-- те же записи всем, кто видит объекты (подтверждённые сотрудники). Денег в записях нет.
-- place_chain — новая функция. Заменяется одна существующая: place_msg_delete (ниже). Можно запускать повторно.
create or replace function public.place_chain(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier() or public._can_see_places() then jsonb_build_object(
    'created_at', (select created_at from public.places where id = p_place),
    'hands', coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'from', h.from_name, 'to', h.to_name, 'by', h.by_name, 'role', h.by_role, 'note', h.note) order by h.at, h.id)
                         from public.place_holder_log h where h.place_id = p_place), '[]'::jsonb),
    'stages', coalesce((select jsonb_agg(jsonb_build_object('at', s.at, 'from', s.from_stage, 'to', s.to_stage, 'done', s.done, 'by', s.by_name, 'note', s.note) order by s.at, s.id)
                          from public.place_stage_log s where s.place_id = p_place), '[]'::jsonb))
  else jsonb_build_object('error', 'FORBIDDEN') end $$;
revoke all on function public.place_chain(uuid) from public, anon;
grant execute on function public.place_chain(uuid) to authenticated;

-- Склонение имени в строке «… ջնջեց …»: было «Արսեն-ը» через дефис, стало по правилам (_hy): «Արսենը», «Աննան».
-- Тело функции — как в 31m, изменена одна строка.
create or replace function public.place_msg_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.place_msgs; x public.places; what text;
begin
  select * into m from public.place_msgs where id = p_id for update;
  if m.id is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if m.staff_id is distinct from auth.uid() or m.role = 'system' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into x from public.places where id = m.place_id;
  -- стадия сообщения уже пройдена или закрыта — удалять нельзя
  if m.stage is distinct from x.stage or coalesce(x.stage_done, false) then return jsonb_build_object('error', 'STAGE_CLOSED'); end if;
  what := case m.kind when 'photo' then 'լուսանկարը' when 'file' then 'ֆայլը' when 'voice' then 'ձայնային հաղորդագրությունը' else 'հաղորդագրությունը' end;
  if m.path is not null then delete from public.work_photos where path = m.path and staff_id = m.staff_id; end if;
  delete from public.place_msgs where id = m.id;
  perform public._place_sys(m.place_id, public._hy(m.by_name, 'nom') || ' ջնջեց ' || what, m.by_name, m.stage);
  return jsonb_build_object('ok', true, 'path', m.path);
end $$;
revoke all on function public.place_msg_delete(uuid) from public, anon;
grant execute on function public.place_msg_delete(uuid) to authenticated;
notify pgrst, 'reload schema';
