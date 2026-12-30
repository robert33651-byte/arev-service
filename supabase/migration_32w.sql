-- 32w: ПЕРЕХОД Solar на новые 17 стадий. Меняет ДАННЫЕ: справочник стадий, живые объекты и заявки `ae`. Только после 32v, публикации сайта и обновления телефонов.
-- Старые стадии уезжают в firm='ae0' — их названия нужны истории. Сроков у новых стадий нет (запись 840).
do $$ begin if exists(select 1 from public.stage_defs where firm = 'ae0') then raise exception 'переход уже сделан'; end if; end $$;
update public.stage_defs set firm = 'ae0' where firm = 'ae';
insert into public.stage_defs(firm, idx, name, kind, role, grp, lim_days, per10) values
 ('ae', 20, 'Նոր հայտ', '', 'meas', null, 0, false), ('ae', 21, 'Չափագրում', 'meas', 'meas', null, 0, false), ('ae', 22, 'Գնառաջարկ և 3D մոդելավորում', 'offer', 'meas', null, 0, false),
 ('ae', 23, 'Պայմանագրային / վարկավորման փուլ', '', 'office', null, 0, false), ('ae', 24, 'ՀԷՑ ՏՊ դիմում', '', 'office', null, 0, false), ('ae', 25, 'Ֆինանսական մուտքի փուլ', 'fin', 'office', null, 0, false),
 ('ae', 26, 'Հաստատված օբյեկտի ձևավորում', '', 'office', null, 0, false), ('ae', 27, 'Նախնական այց', '', 'build', null, 0, false), ('ae', 28, 'Ամբողջական 3D մոդելավորում', '', 'design', null, 0, false),
 ('ae', 29, 'Նյութածախսի հաշվարկ', '', 'supply', null, 0, false), ('ae', 30, 'ՀԷՑ ՏՊ առկայություն', 'tp', 'office', null, 0, false), ('ae', 31, 'Ապրանքի մատակարարում', '', 'supply', null, 0, false),
 ('ae', 32, 'Շինարարական փուլ', 'build', 'build', null, 0, false), ('ae', 33, 'Որակի վերահսկում', 'qc', 'qc', null, 0, false), ('ae', 34, 'Ավարտական փաստաթղթեր', '', 'office', null, 0, false),
 ('ae', 35, 'Ֆիզիկական և ծրագրային միացում', '', 'build', null, 0, false), ('ae', 36, '100% ֆինանսավորում', 'money', 'office', null, 0, false);
create temp table _m(o int primary key, n int) on commit drop;   -- старая стадия объекта → новая
insert into _m values (0, 27), (1, 28), (2, 27), (3, 27), (4, 30), (5, 31), (6, 32), (7, 33), (8, 34), (9, 36);
insert into public.place_stage_log(place_id, from_stage, to_stage, done, by_name, note)
  select p.id, p.stage, case when p.stage_done then 36 else m.n end, coalesce(p.stage_done, false), 'Համակարգ', 'Անցում նոր փուլերին' from public.places p join _m m on m.o = p.stage where p.firm = 'ae' and not coalesce(p.hh, false);
update public.places p set stage = case when p.stage_done then 36 else m.n end,   -- stage_at не трогаем: сколько дней на месте — прежнее
       stages_early = coalesce((select jsonb_object_agg(m2.n::text, e.value) from jsonb_each(coalesce(p.stages_early, '{}'::jsonb)) e join _m m2 on m2.o::text = e.key where m2.n > m.n), '{}'::jsonb)
  from _m m where p.firm = 'ae' and not coalesce(p.hh, false) and m.o = p.stage;
-- заявки: нужен замер → 2-я стадия; дальше — по прежней отметке
-- «в банке», «ждёт подтверждения», «вернул на исправление» у Solar больше нет: заявка идёт по стадиям
update public.leads set stage = 'new', work_stage = case when need_meas then 21 when stage in ('bank', 'confirm') and coalesce(work_stage, 0) < 3 then 23 when work_stage is null or work_stage <= 2 then 22 when work_stage = 3 then 23 else 24 end, work_stage_at = coalesce(work_stage_at, touched_at, created_at)
  where firm = 'ae' and stage not in ('object', 'closed') and coalesce(work_stage, 0) < 20;
update public.leads set work_stage = 26 where firm = 'ae' and stage = 'object' and coalesce(work_stage, 0) < 20;
update public.cash_expected e set work_stage = (select n from _m where o = e.work_stage) where firm = 'ae' and place_id is null and status = 'open' and work_stage < 20;
