// История объекта — то же, что «Օբյեկտի պատմություն» в админке на ПК: кто, когда и что сделал,
// собрано из разных таблиц (стадии с пояснениями, задания, фото работников, покупки, разговоры, файлы, комментарии к запросам).
import React from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { supabase } from '../supabase';
import { C, Icon, Muted, Skeleton } from '../ui';
import { Thumbs } from '../Thumbs';
import { stageName, no17, S0 } from '../Stage17';
import { tr } from '../i18n';
import { sv } from './sv';
import { useToTop } from './ToTop';

const p2 = (n) => String(n).padStart(2, '0');
const one = async (f) => { try { const r = await f(); return r.error ? [] : (r.data || []); } catch (e) { return []; } };
const ms = (v) => (v ? new Date(v).getTime() : 0);
const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };

export async function loadObjExtra(id, leadIds, reqIds) {
  const lk = leadIds && leadIds.length ? 'place_id.eq.' + id + ',lead_id.in.(' + leadIds.join(',') + ')' : 'place_id.eq.' + id;
  const [pl, sl, tk, ph, pu, tl, pf, rl] = await Promise.all([
    one(() => supabase.from('places').select('*').eq('id', id).limit(1)),
    one(() => supabase.from('place_stage_log').select('*').eq('place_id', id).order('at', { ascending: false }).limit(200)),
    one(() => supabase.from('tasks').select('id,staff_id,title,status,created_at,done_at,created_by,self_added').or(lk).order('created_at', { ascending: false }).limit(300)),
    one(() => supabase.from('work_photos').select('id,staff_id,at,kind,note,path').eq('place_id', id).order('at', { ascending: false }).limit(600)),
    one(() => supabase.from('purchases').select('id,staff_id,created_at,supplier,amount').eq('place_id', id).order('created_at', { ascending: false }).limit(300)),
    one(() => supabase.from('talks').select('id,staff_id,at').eq('place_id', id).order('at', { ascending: false }).limit(200)),
    one(() => supabase.from('place_files').select('id,path,name,by_name,created_at').eq('place_id', id).is('deleted_at', null).order('created_at', { ascending: false }).limit(300)),
    reqIds && reqIds.length ? one(() => supabase.from('cash_request_log').select('request_id,at,actor_name,kind,body').in('request_id', reqIds.slice(0, 100)).eq('kind', 'text').order('at', { ascending: false }).limit(300)) : Promise.resolve([]),
  ]);
  return { p: pl[0] || null, sl, tk, ph, pu, tl, pf, rl };
}

// файлы, которых нет в ленте: фото работников с объекта и файлы, приложенные в админке
export const extraFiles = (H) => (!H ? [] : H.ph.filter((x) => x.path).map((x) => ({ id: 'wp' + x.id, path: x.path, kind: 'photo', fname: '', by_name: '', at: x.at }))
  .concat(H.pf.filter((x) => x.path).map((x) => ({ id: 'pf' + x.id, path: x.path, kind: /\.(jpe?g|png|webp|heic|gif)$/i.test(x.name || x.path) ? 'photo' : 'file', fname: x.name || '', by_name: x.by_name || '', at: x.created_at }))));

export function buildHist(H, ctx, p) {
  if (!H) return null;
  const a = [];
  const nm = (id) => { const m = (ctx.d.staff || []).find((s) => s.id === id); return m ? String(m.name || '') : ''; };
  const sn = (i) => { if (i == null) return '—'; const d = stageName(ctx.d.defs, { firm: p.firm, hh: p.hh || p.kind === 'hh' }, i), n = i >= 100 ? i - 99 : p.firm === 'ae' && i >= S0 ? no17(i) : i + 1; return d ? n + '. ' + d : String(n); };
  const add = (t, by, icon, text, o) => { if (t) a.push({ t, by: sv(by || ''), icon, text, ...(o || {}) }); };
  const P = H.p || p;
  add(ms(P.created_at), P.created_by_name || (P.origin === 'admin' ? tr('Директор') : ''), 'sunny-outline', tr('Объект добавлен'));
  if (P.holder_at && P.holder_name) add(ms(P.holder_at), '', 'people-outline', tr('Назначен ответственный') + ': ' + P.holder_name);
  H.pf.forEach((f) => add(ms(f.created_at), f.by_name, 'document-attach-outline', tr('Приложен файл') + ' · ' + (f.name || tr('Файл')), { files: [{ path: f.path, name: f.name || '' }] }));
  H.sl.forEach((x) => add(ms(x.at), x.by_name, 'flag-outline', (x.done ? tr('Объект отмечен завершённым') : tr('Стадия') + ': ' + sn(x.from_stage) + ' → ' + sn(x.to_stage)), { note: x.note }));
  H.tk.forEach((x) => {
    add(ms(x.created_at), x.self_added ? nm(x.staff_id) : (nm(x.created_by) || tr('Директор')), 'clipboard-outline', tr('Задание') + ' · ' + String(x.title || '') + (x.self_added ? '' : ' · ' + tr('исполнитель') + ': ' + (nm(x.staff_id) || '—')));
    if (x.done_at && x.status === 'done') add(ms(x.done_at), nm(x.staff_id), 'checkmark-circle-outline', tr('Задание выполнено') + ' · ' + String(x.title || ''), { ok: true });
  });
  // фото работников: одной записью на человека и день, с подписями
  const G = {};
  H.ph.forEach((x) => { const k = x.staff_id + '|' + dayKey(x.at); const g = G[k] || (G[k] = { t: 0, s: x.staff_id, files: [], notes: [] }); g.t = Math.max(g.t, ms(x.at)); if (x.path) g.files.push({ path: x.path, kind: 'photo', by: nm(x.staff_id), at: x.at }); if (x.note && !g.notes.includes(x.note)) g.notes.push(String(x.note)); });
  Object.values(G).forEach((g) => add(g.t, nm(g.s), 'camera-outline', tr('Фото с объекта') + ' · ' + g.files.length, { files: g.files, note: g.notes.join('\n') }));
  H.pu.forEach((x) => add(ms(x.created_at), nm(x.staff_id), 'cart-outline', tr('Покупка') + ' · ' + String(x.supplier || '') + (x.amount ? ' · ' + String(Math.round(+x.amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏' : '')));
  H.tl.forEach((x) => add(ms(x.at), nm(x.staff_id), 'mic-outline', tr('Записан разговор с клиентом')));
  H.rl.filter((x) => x.body).forEach((x) => add(ms(x.at), x.actor_name, 'chatbubble-ellipses-outline', tr('Комментарий к запросу денег'), { note: String(x.body).slice(0, 300) }));
  return a.sort((x, y) => y.t - x.t);
}

export function DirHist({ ctx, p, H }) {
  const tt = useToTop();
  const W = useWindowDimensions().width;
  const L = buildHist(H, ctx, p);
  const cell = Math.floor((W - 28 - 24 - 46 - 16) / 3);
  let last = '';
  const when = (t) => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const dayT = (t) => { const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear(); };
  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...tt.props} contentContainerStyle={{ padding: 14, gap: 8 }}>
        {L == null ? <Skeleton rows={4} /> : !L.length ? <Muted style={{ textAlign: 'center', padding: 24 }}>{tr('Истории пока нет.')}</Muted> : L.map((e, i) => {
          const d = dayT(e.t), showDay = d !== last; last = d;
          return (
            <View key={i} style={{ gap: 8 }}>
              {showDay ? <View style={{ alignSelf: 'center', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ color: C.muted, fontSize: 12 }}>{d}</Text></View> : null}
              <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12, flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: e.ok ? '#e3f3e6' : '#eef4f1', alignItems: 'center', justifyContent: 'center' }}><Icon name={e.icon} size={18} color={e.ok ? C.ok : C.pine} /></View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{e.text}</Text>
                  {e.note ? <Text style={{ color: C.ink, fontSize: 14, backgroundColor: '#f3f6f5', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, overflow: 'hidden' }}>{e.note}</Text> : null}
                  {e.files && e.files.length ? <Thumbs files={e.files.slice(0, 12)} size={cell} gap={4} /> : null}
                  <Text style={{ color: C.muted, fontSize: 12 }}>{[String(e.by || '').split(' ')[0], when(e.t)].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
      {tt.btn}
    </View>
  );
}
