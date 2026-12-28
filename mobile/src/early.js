// Стадии, сделанные заранее («Վաղաժամ կատարված», миграция 32o): отмечает кассир, в линии стадий они голубые.
// Читаются отдельно от объектов: если колонки ещё нет, список объектов всё равно загрузится.
import { supabase } from './supabase';

export const EARLY = '#35a7e6';
export const isEarly = (p, idx) => !!(p && p.stages_early && p.stages_early[idx]);
// следующая стадия с пропуском сделанных заранее (так же считает place_pass)
export const nextStage = (defs, p, idx) => defs.find((d) => d.idx > idx && !isEarly(p, d.idx));

export async function withEarly(places) {
  try {
    const r = await supabase.from('places').select('id,stages_early').neq('stages_early', '{}').limit(1000);
    if (r.error || !(r.data || []).length) return places;
    const m = {}; r.data.forEach((x) => { m[x.id] = x.stages_early; });
    return places.map((p) => (m[p.id] ? { ...p, stages_early: m[p.id] } : p));
  } catch (e) { return places; }
}
