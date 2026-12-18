-- migration_31d: EnergoBuild — новая стадия «Ներկայացնել դիմում տեսչական մարմին» перед «7/9 արձանագրություն».
-- Стадии с 20-й (idx 19) сдвигаются на одну; вместе с ними сдвигается номер стадии у объектов, заявок, ожидаемых платежей и в истории.
-- Дорожка «Հեղինակային հսկողություն» (ключ 'hh', номера 100+) не затрагивается. Выполняется один раз: повторный запуск ничего не меняет.
do $$
declare n_def int; n_pl int; n_ld int; n_ex int; n_log int; n_msg int;
begin
  if exists(select 1 from public.stage_defs where firm = 'eb' and name = 'Ներկայացնել դիմում տեսչական մարմին') then
    raise notice 'already applied'; return;
  end if;
  if not exists(select 1 from public.stage_defs where firm = 'eb' and idx = 19 and name = '7/9 արձանագրություն') then
    raise exception 'UNEXPECTED_STAGES: на 20-м месте EnergoBuild не «7/9 արձանագրություն»';
  end if;
  -- справочник: сначала в сторону, потом на место (первичный ключ firm+idx)
  update public.stage_defs set idx = idx + 1000 where firm = 'eb' and idx between 19 and 99;
  update public.stage_defs set idx = idx - 999 where firm = 'eb' and idx >= 1000;
  get diagnostics n_def = row_count;
  insert into public.stage_defs(firm, idx, name, kind, role, grp, lim_days, per10)
  values ('eb', 19, 'Ներկայացնել դիմում տեսչական մարմին', null, 'office', 'Հանձնում', 0, false);
  -- данные
  update public.place_msgs m set stage = m.stage + 1 from public.places p where p.id = m.place_id and p.firm = 'eb' and m.stage between 19 and 99;
  get diagnostics n_msg = row_count;
  update public.place_stage_log l set from_stage = case when l.from_stage between 19 and 99 then l.from_stage + 1 else l.from_stage end,
                                      to_stage = case when l.to_stage between 19 and 99 then l.to_stage + 1 else l.to_stage end
    from public.places p where p.id = l.place_id and p.firm = 'eb' and (l.from_stage between 19 and 99 or l.to_stage between 19 and 99);
  get diagnostics n_log = row_count;
  update public.places set qc_stage = qc_stage + 1 where firm = 'eb' and qc_stage between 19 and 99;
  update public.places set stage = stage + 1 where firm = 'eb' and stage between 19 and 99;
  get diagnostics n_pl = row_count;
  update public.leads set work_stage = work_stage + 1 where firm = 'eb' and work_stage between 19 and 99;
  get diagnostics n_ld = row_count;
  update public.cash_expected set work_stage = work_stage + 1 where firm = 'eb' and work_stage between 19 and 99;
  get diagnostics n_ex = row_count;
  raise notice 'shifted: defs=% places=% leads=% expected=% stage_log=% msgs=%', n_def, n_pl, n_ld, n_ex, n_log, n_msg;
end $$;
notify pgrst, 'reload schema';
