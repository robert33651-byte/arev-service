// История объекта «из рук в руки»: у кого объект был на каждой стадии, сколько держал и кому передал.
// Общий лист для приложения работников и директора. Читает place_chain (миграция 32f);
// пока функции нет в базе, директор и кассир читают таблицы напрямую.
import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, ScrollView } from 'react-native';
import { supabase } from './supabase';
import { C, Tap, Icon, Muted, Skeleton } from './ui';
import { tr } from './i18n';
import { hy } from './dir/hyname';

const p2 = (n) => String(n).padStart(2, '0');
const dm = (at) => { const d = new Date(at); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2); };
const first = (n) => String(n || '').trim().split(' ')[0] || '—';
const held = (ms) => { const d = Math.floor(ms / 864e5); if (d >= 1) return d + ' ' + tr('дн.'); const h = Math.floor(ms / 36e5); return h >= 1 ? h + ' ' + tr('ч') : tr('меньше часа'); };

async function loadChain(id) {
  try {
    const q = await supabase.rpc('place_chain', { p_place: id });
    if (!q.error && q.data && !q.data.error) return q.data;
  } catch (e) { /* функции ещё нет — ниже запасной путь */ }
  const [h, s] = await Promise.all([
    supabase.from('place_holder_log').select('at,from_name,to_name,by_name,by_role,note').eq('place_id', id).order('at'),
    supabase.from('place_stage_log').select('at,from_stage,to_stage,done,by_name,note').eq('place_id', id).order('at'),
  ]);
  return {
    hands: (h.data || []).map((x) => ({ at: x.at, from: x.from_name, to: x.to_name, by: x.by_name, role: x.by_role, note: x.note })),
    stages: (s.data || []).map((x) => ({ at: x.at, from: x.from_stage, to: x.to_stage, done: x.done, by: x.by_name, note: x.note })),
  };
}

// Собирает из двух журналов блоки по стадиям: в каждом — кто держал объект, с какого по какое число
export function buildChain(data, stageName, now = Date.now()) {
  const ev = [];
  (data.hands || []).forEach((h) => ev.push({ t: new Date(h.at).getTime(), k: 'h', x: h }));
  (data.stages || []).forEach((s) => ev.push({ t: new Date(s.at).getTime(), k: 's', x: s }));
  // «завершить стадию и передать» пишет обе записи в один миг: передача относится к завершённой стадии, поэтому идёт первой
  ev.sort((a, b) => (Math.abs(a.t - b.t) < 5000 && a.k !== b.k ? (a.k === 'h' ? -1 : 1) : a.t - b.t));
  const blocks = [];
  const h0 = (data.hands || [])[0], s0 = (data.stages || [])[0];
  let holder = h0 ? h0.from || null : null, stage = s0 && s0.from != null ? s0.from : null, since = data.created_at ? new Date(data.created_at).getTime() : (ev[0] ? ev[0].t : now);
  let cur = { stage, name: stage == null ? '' : stageName(stage), at: since, rows: [], by: null, note: null, done: false };
  const close = (t, to, x) => { if (holder ? (to || t - since > 60000) : (to && t - since > 60000)) cur.rows.push({ who: holder, from: since, till: t, to: to || null, by: x ? x.by : null, note: x ? x.note : null }); since = t; };
  ev.forEach((e) => {
    if (e.k === 'h') { close(e.t, e.x.to || '—', e.x); holder = e.x.to || null; }
    else {
      if (holder) close(e.t, null, null);
      if (cur.rows.length || cur.stage != null) blocks.push(cur);
      stage = e.x.to;
      cur = { stage, name: e.x.done ? tr('Работа завершена') : stage == null ? '' : stageName(stage), at: e.t, rows: [], by: e.x.by, note: e.x.note, done: !!e.x.done };
    }
  });
  if (holder) cur.rows.push({ who: holder, from: since, till: null, to: null, now: true, dur: now - since });
  if (cur.rows.length || cur.stage != null) blocks.push(cur);
  blocks.forEach((b) => b.rows.forEach((r) => { if (r.dur == null) r.dur = (r.till || now) - r.from; }));
  return blocks;
}

// Строка истории словами, имена — в падеже: «Արսենը փոխանցել է Վիգենին», «Տնօրենը Արսենից փոխանցել է Վիգենին», «Հիմա Վիգենի մոտ է»
export function phrase(r) {
  const w = r.who ? first(r.who) : '', to = r.to && r.to !== '—' ? first(r.to) : '', by = r.by ? first(r.by) : '';
  if (r.now) return 'Հիմա ' + hy(w, 'gen') + ' մոտ է';
  if (r.to === '—') return (by && by !== w ? hy(by, 'nom') + ' ' + hy(w, 'abl') + ' վերցրել է օբյեկտը' : hy(w, 'gen') + ' մոտից օբյեկտը հանվել է');
  if (to && !w) return (by && by !== to ? hy(by, 'nomv') + ' ' : '') + 'օբյեկտը տվել է ' + hy(to, 'dat');
  if (to) return by && by !== w ? hy(by, 'nom') + ' ' + hy(w, 'abl') + ' փոխանցել է ' + hy(to, 'dat') : hy(w, 'nomv') + ' օբյեկտը փոխանցել է ' + hy(to, 'dat');
  return hy(w, 'gen') + ' մոտ էր';
}

export function ChainSheet({ open, p, stageName, onClose }) {
  const [B, setB] = useState(null);
  useEffect(() => {
    if (!open || !p) return undefined;
    let on = true;
    setB(null);
    loadChain(p.id).then((d) => { if (on) setB(buildChain(d || {}, stageName)); }).catch(() => { if (on) setB([]); });
    return () => { on = false; };
  }, [open, p && p.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }}>
        <Pressable onPress={onClose} accessibilityLabel={tr('Закрыть')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ maxHeight: '88%', backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#d5ddd9', marginBottom: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 16, paddingBottom: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{tr('История передач')}</Text>
              <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('кто кому передал объект — по стадиям')}</Text>
            </View>
            <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Закрыть')}><Icon name="close" size={24} color={C.muted} /></Tap>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 10 }}>
            {B == null ? <Skeleton rows={3} /> : !B.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Передач пока не было.')}</Muted> : B.map((b, i) => (
              <View key={i} style={{ borderRadius: 18, backgroundColor: '#f3f6f5', padding: 12, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                  <Text style={{ flex: 1, color: C.pine, fontSize: 14.5, fontWeight: '800' }}>{b.name || tr('Стадия не указана')}</Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{dm(b.at)}</Text>
                </View>
                {b.by || b.note ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{[b.by ? first(b.by) : '', b.note].filter(Boolean).join(' · ')}</Text> : null}
                {b.rows.map((r, j) => (
                  <View key={j} style={{ backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9, gap: 2, borderWidth: r.now ? 1.5 : 0, borderColor: C.sun }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                      <Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '800' }}>{phrase(r)}</Text>
                      <Text style={{ color: r.now ? C.warn : C.muted, fontSize: 12.5, fontWeight: '800', paddingTop: 2 }}>{held(r.dur)}</Text>
                    </View>
                    <Text style={{ color: C.muted, fontSize: 12 }}>{dm(r.from) + ' – ' + (r.now ? tr('сейчас') : dm(r.till))}</Text>
                    {r.note ? <Text style={{ color: C.ink, fontSize: 13 }}>{String(r.note)}</Text> : null}
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// Строка-кнопка «История передач ›» со своим листом — ставится где угодно
export function ChainLink({ p, stageName, style }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tap onPress={() => setOpen(true)} accessibilityRole="button" style={[{ minHeight: 40, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start' }, style]}>
        <Icon name="swap-horizontal" size={16} color={C.pine} />
        <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13 }}>{tr('История передач')}</Text>
        <Icon name="chevron-forward" size={15} color="#8a9893" />
      </Tap>
      <ChainSheet open={open} p={p} stageName={stageName} onClose={() => setOpen(false)} />
    </>
  );
}
