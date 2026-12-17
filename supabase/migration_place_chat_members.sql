-- >>> migration_place_chat_members.sql
-- ===================================================================
-- Лента объекта («Նշումներ») видна только участникам объекта, директору и кассиру (решение директора 17.12).
-- Участник: нынешний или бывший ответственный, тот, кто завёл объект или привёл клиента, писал или снимал в ленте,
-- просил деньги по объекту, добавлял по нему работу или фото работ. Можно запускать повторно.
create or replace function public._place_member(p_place uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public._is_cashier()
      or (exists(select 1 from public.staff z where z.id = auth.uid() and z.status = 'approved')
          and (exists(select 1 from public.places p where p.id = p_place and (p.holder_id = auth.uid() or p.created_by = auth.uid()))
            or exists(select 1 from public.place_holder_log h where h.place_id = p_place and h.to_id = auth.uid())
            or exists(select 1 from public.place_msgs m where m.place_id = p_place and m.staff_id = auth.uid())
            or exists(select 1 from public.leads l where l.place_id = p_place and (l.staff_id = auth.uid() or l.holder_id = auth.uid()))
            or exists(select 1 from public.cash_requests r where r.place_id = p_place and r.requester_id = auth.uid())
            or exists(select 1 from public.cash_expected e where e.place_id = p_place and e.staff_id = auth.uid())
            or exists(select 1 from public.work_photos w where w.place_id = p_place and w.staff_id = auth.uid()))) $$;
revoke all on function public._place_member(uuid) from public, anon;
grant execute on function public._place_member(uuid) to authenticated;

drop policy if exists pm_read on public.place_msgs;
create policy pm_read on public.place_msgs for select to authenticated using (public._place_member(place_id));
drop policy if exists pr_read on public.place_reads;
create policy pr_read on public.place_reads for select to authenticated using (public._place_member(place_id));
do $$ begin
  drop policy if exists photos_read_place_msgs on storage.objects;
  create policy photos_read_place_msgs on storage.objects for select to authenticated
    using (bucket_id = 'photos' and exists(select 1 from public.place_msgs m where m.path = storage.objects.name and public._place_member(m.place_id)));
end $$;

-- кто участвовал в объекте — для шапки ленты в админке и кассе
create or replace function public.place_members(p_place uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public._is_cashier() then coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'holder', s.id = (select holder_id from public.places where id = p_place)) order by s.name)
      from public.staff s
     where s.id in (select holder_id from public.places where id = p_place union select created_by from public.places where id = p_place
                    union select to_id from public.place_holder_log where place_id = p_place
                    union select staff_id from public.place_msgs where place_id = p_place
                    union select staff_id from public.leads where place_id = p_place union select holder_id from public.leads where place_id = p_place
                    union select requester_id from public.cash_requests where place_id = p_place
                    union select staff_id from public.cash_expected where place_id = p_place
                    union select staff_id from public.work_photos where place_id = p_place)), '[]'::jsonb)
    else '[]'::jsonb end $$;
revoke all on function public.place_members(uuid) from public, anon;
grant execute on function public.place_members(uuid) to authenticated;
notify pgrst, 'reload schema';
