// Вторая часть переноса с сайта 24.12: участники ленты, документы клиента, сводка клиентов по работникам,
// регулярные задания, ответ голосом. Листы и экраны; правила — как на сайте.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Alert } from 'react-native';
import { supabase, rpc, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton, flash } from '../ui';
import { tr } from '../i18n';
import { Sheet, Pill } from './Sheet';
import { who1 } from './sv';
import { startVoice, stopVoice, uploadVoice } from './voice';
import { CameraSheet, uploadPhoto } from '../photo';
import { pickFiles, isImg } from './files';

const p2 = (n) => String(n).padStart(2, '0');
const dtm = (at) => { const d = new Date(at); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' · ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const inp = { minHeight: 46, borderRadius: 16, backgroundColor: '#f3f6f5', paddingHorizontal: 14, paddingVertical: 10, color: C.ink, fontSize: 15 };
const line = (last) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: '#edf1ef' });

// Кто участвует в ленте объекта и кто когда её читал (place_members, place_reads — как в чате сайта)
export function Members({ open, p, onClose }) {
  const [L, setL] = useState(null);
  useEffect(() => {
    if (!open || !p) return;
    setL(null);
    (async () => {
      const q = await Promise.all([supabase.rpc('place_members', { p_place: p.id }), supabase.from('place_reads').select('staff_name,seen_at').eq('place_id', p.id)]);
      const seen = {}; ((q[1] && q[1].data) || []).forEach((r) => { seen[String(r.staff_name || '')] = r.seen_at; });
      setL((Array.isArray(q[0] && q[0].data) ? q[0].data : []).map((m) => ({ ...m, seen: seen[String(m.name || '')] || null })));
    })();
  }, [open, p && p.id]);
  return (
    <Sheet open={open} title={tr('Участники ленты')} sub={tr('кто связан с объектом и когда читал ленту')} onClose={onClose}>
      {L == null ? <Skeleton rows={3} /> : !L.length ? <Muted style={{ textAlign: 'center', padding: 14 }}>{tr('Участников пока нет.')}</Muted> : L.map((m, i) => (
        <View key={m.id} style={line(i === L.length - 1)}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: m.holder ? C.pine : '#e3efe9', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: m.holder ? '#fff' : C.pine, fontWeight: '800', fontSize: 15 }}>{String(m.name || '?').slice(0, 1)}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{String(m.name || '—')}</Text>
            <Text style={{ color: m.seen ? C.muted : C.warn, fontSize: 12.5 }}>{[m.holder ? tr('объект у него на руках') : '', m.seen ? tr('читал') + ' ' + dtm(m.seen) : tr('ленту ещё не открывал')].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
      ))}
    </Sheet>
  );
}

// Обязательные документы клиента (только Arev Energy, после замера): что есть, чего не хватает, отметка «не нужно» и ввод текстовых
export const LDOC = [['pass', 'p', 'Паспорт или ID-карта заёмщика'], ['cert', 'p', 'Свидетельство'], ['email', 't', 'Электронная почта'], ['phone1', 't', 'Телефон 1'], ['phone2', 't', 'Телефон 2'], ['copass', 'p', 'Паспорт или ID-карта созаёмщика'], ['hec', 't', 'Абонентский код ЭСА']];
const has = (d) => !!(d && (d.path || d.v || d.na));
export const docsOn = (x) => !!x && x.firm === 'ae' && !x.need_meas && !!x.touched_at;
export const docsMiss = (x) => (docsOn(x) && x.stage !== 'closed' ? LDOC.filter(([k]) => !has((x.docs || {})[k])) : []);
export function LeadDocs({ open, x, uid, onClose, onChanged }) {
  const [val, setVal] = useState({});
  const [why, setWhy] = useState({});
  const [busy, setBusy] = useState('');
  const [cam, setCam] = useState('');       // ключ документа, для которого открыта камера
  if (!x) return null;
  const D = x.docs || {}, closed = x.stage === 'closed';
  const save = async (k, a, ok) => {
    if (busy) return;
    setBusy(k);
    try { await rpc('lead_doc_set', { p_id: x.id, p_key: k, ...a }); flash(ok); setVal((o) => ({ ...o, [k]: '' })); setWhy((o) => ({ ...o, [k]: '' })); if (onChanged) await onChanged(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy('');
  };
  // фото документа: файл кладётся в папку того, кто прикладывает (так требует база), потом отмечается у клиента
  const photo = async (k, uri) => {
    if (busy || !uri) return;
    setBusy(k);
    try { const up = await uploadPhoto(uri, uid, 'doc-' + k); await rpc('lead_doc_set', { p_id: x.id, p_key: k, p_path: up.path }); flash(tr('Фото приложено')); if (onChanged) await onChanged(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy('');
  };
  const fromFile = async (k) => { const A = await pickFiles(); const a = A.find((f) => isImg(f)); if (!a) { if (A.length) Alert.alert(tr('Внимание'), tr('Нужна фотография документа.')); return; } await photo(k, a.uri); };
  return (
    <>
      <Sheet open={open && !cam} title={tr('Документы клиента')} sub={tr('не хватает') + ' · ' + docsMiss(x).length + ' / ' + LDOC.length} onClose={onClose}>
        {LDOC.map(([k, t, name]) => { const d = D[k] || {}, ok = has(d), v = String(val[k] || '').trim(), w = String(why[k] || '').trim(); return (
          <View key={k} style={{ borderRadius: 18, backgroundColor: ok ? '#f3f6f5' : C.badSoft, padding: 12, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name={ok ? 'checkmark-circle' : 'alert-circle'} size={22} color={ok ? C.ok : C.bad} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{tr(name)}</Text>
                <Text style={{ color: C.muted, fontSize: 12.5 }}>{d.na ? tr('созаёмщика нет') : d.v ? String(d.v) : d.path ? tr('фото приложено') : d.no ? tr('сейчас нет') + ' · ' + String(d.no) : tr('нет')}</Text>
              </View>
            </View>
            {ok || closed ? null : (
              <>
                {t === 't' ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput value={val[k] || ''} onChangeText={(s) => setVal((o) => ({ ...o, [k]: s }))} placeholder={tr(name)} placeholderTextColor={C.muted} maxLength={120} style={[inp, { flex: 1, backgroundColor: '#fff' }]} />
                    <Pill kind="ok" title={tr('Сохранить')} disabled={!v || busy === k} onPress={() => save(k, { p_value: v }, tr('Сохранено'))} />
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pill flex kind="dark" icon="camera" title={tr('Сфотографировать')} disabled={busy === k} onPress={() => setCam(k)} />
                    <Pill flex kind="plain" icon="image-outline" title={tr('Из галереи')} disabled={busy === k} onPress={() => fromFile(k)} />
                  </View>
                )}
                {k === 'copass' ? <Pill kind="plain" title={tr('Созаёмщика нет')} disabled={busy === k} onPress={() => save(k, { p_na: true }, tr('Отмечено'))} /> : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput value={why[k] || ''} onChangeText={(s) => setWhy((o) => ({ ...o, [k]: s }))} placeholder={tr('Сейчас нет — почему')} placeholderTextColor={C.muted} maxLength={200} style={[inp, { flex: 1, backgroundColor: '#fff' }]} />
                    <Pill kind="plain" title={tr('Записать')} disabled={!w || busy === k} onPress={() => save(k, { p_no: w }, tr('Записано'))} />
                  </View>
                )}
                {busy === k ? <Muted style={{ fontSize: 12 }}>{tr('Сохраняю…')}</Muted> : null}
              </>
            )}
          </View>
        ); })}
      </Sheet>
      <CameraSheet visible={!!cam} title={tr('Фото документа')} onClose={() => setCam('')} onShot={async (uri) => { const k = cam; setCam(''); await photo(k, uri); }} />
    </>
  );
}

// Клиенты по работникам: сколько в работе, сколько стали объектом, сколько не состоялись (как «Ըստ աշխատակիցների» сайта)
export function LeadSum({ open, onClose, onPick }) {
  const [L, setL] = useState(null);
  useEffect(() => {
    if (!open) return;
    setL(null);
    (async () => {
      const q = await supabase.from('leads').select('staff_id,staff_name,stage').limit(5000);
      const by = {};
      ((q && q.data) || []).forEach((x) => { const k = x.staff_id || '-'; const g = by[k] || (by[k] = { k, n: x.staff_name || '—', all: 0, obj: 0, cl: 0 }); g.all += 1; if (x.stage === 'object') g.obj += 1; else if (x.stage === 'closed') g.cl += 1; });
      setL(Object.values(by).sort((a, b) => b.all - a.all));
    })();
  }, [open]);
  const cell = (l, v, c) => <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ color: c, fontSize: 17, fontWeight: '800' }}>{v}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{l}</Text></View>;
  return (
    <Sheet open={open} title={tr('Клиенты по работникам')} sub={tr('кто сколько привёл и чем закончилось')} onClose={onClose}>
      {L == null ? <Skeleton rows={3} /> : !L.length ? <Muted style={{ textAlign: 'center', padding: 14 }}>{tr('Клиентов пока нет.')}</Muted> : L.map((g) => (
        <Tap key={g.k} disabled={g.k === '-'} onPress={() => { onClose(); if (onPick) onPick(g.k); }} accessibilityRole="button" style={{ borderRadius: 18, backgroundColor: '#f3f6f5', padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '800' }}>{who1(g.n)}</Text><Text style={{ color: C.pine, fontSize: 15, fontWeight: '800' }}>{g.all}</Text></View>
          <View style={{ flexDirection: 'row', gap: 6 }}>{cell(tr('в работе'), g.all - g.obj - g.cl, C.ink)}{cell(tr('стали объектом'), g.obj, C.ok)}{cell(tr('не состоялись'), g.cl, C.bad)}</View>
        </Tap>
      ))}
    </Sheet>
  );
}

// Регулярные задания: по числам месяца система сама создаёт задание работнику (task_templates, tpl_generate)
export function Regular({ ctx }) {
  const [L, setL] = useState(null);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ w: '', t: '', d: '', l: '3' });
  const [busy, setBusy] = useState(false);
  const gen = useRef(false);
  const staff = ((ctx.d && ctx.d.staff) || []);
  const nm = (id) => { const s = staff.find((m) => m.id === id); return s ? who1(s.name) : '—'; };
  const load = useCallback(async () => {
    if (!gen.current) { gen.current = true; try { await supabase.rpc('tpl_generate'); } catch (e) {} }
    const q = await supabase.from('task_templates').select('*').order('created_at');
    setL(q.error ? [] : (q.data || []));
  }, []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn, ok) => {
    if (busy) return false;
    setBusy(true);
    let good = false;
    try { const r = await fn(); if (r && r.error) throw r.error; flash(ok); gen.current = false; await load(); good = true; }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
    return good;
  };
  const save = async () => {
    const title = f.t.trim(), days = Array.from(new Set(String(f.d).split(/[^\d]+/).map((s) => parseInt(s, 10)).filter((n) => n >= 1 && n <= 31))).sort((a, b) => a - b);
    if (!f.w) return Alert.alert(tr('Внимание'), tr('Выберите работника.'));
    if (!title) return Alert.alert(tr('Внимание'), tr('Напишите, что нужно сделать.'));
    if (!days.length) return Alert.alert(tr('Внимание'), tr('Укажите числа месяца, например: 1, 10, 20'));
    const lead = Math.min(15, Math.max(0, parseInt(f.l, 10) || 0));
    if (await run(() => supabase.from('task_templates').insert({ staff_id: f.w, title, days, lead_days: lead }), tr('Регулярное задание добавлено'))) { setAdd(false); setF({ w: '', t: '', d: '', l: '3' }); }
  };
  const del = (x) => Alert.alert(tr('Удалить регулярное задание?'), tr('Новые задания больше не будут создаваться, уже созданные останутся.') + '\n' + String(x.title || ''), [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Удалить'), style: 'destructive', onPress: () => run(() => supabase.from('task_templates').delete().eq('id', x.id), tr('Удалено')) }]);
  return (
    <View style={{ gap: 8 }}>
      <Tap onPress={() => setAdd(true)} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, backgroundColor: C.pine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="add" size={20} color="#fff" /><Text style={{ color: '#fff', fontWeight: '800', fontSize: 14.5 }}>{tr('Новое регулярное задание')}</Text></Tap>
      {L == null ? <Skeleton rows={3} /> : !L.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Регулярных заданий пока нет.')}</Muted> : L.map((x) => (
        <View key={x.id} style={{ backgroundColor: '#fff', borderRadius: 22, padding: 13, gap: 8, opacity: x.active ? 1 : 0.6 }}>
          <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{String(x.title || '')}</Text>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{[nm(x.staff_id), tr('числа месяца') + ': ' + (x.days || []).join(', '), tr('показать за') + ' ' + x.lead_days + ' ' + tr('дн. до срока')].join(' · ')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill flex kind={x.active ? 'plain' : 'ok'} title={x.active ? tr('Выключить') : tr('Включить')} disabled={busy} onPress={() => run(() => supabase.from('task_templates').update({ active: !x.active }).eq('id', x.id), x.active ? tr('Выключено') : tr('Включено'))} />
            <Pill flex kind="bad" title={tr('Удалить')} disabled={busy} onPress={() => del(x)} />
          </View>
        </View>
      ))}
      <Sheet open={add} title={tr('Новое регулярное задание')} sub={tr('система сама создаёт его по числам месяца')} onClose={() => setAdd(false)} foot={<Pill kind="ok" title={tr('Добавить')} disabled={busy} onPress={save} />}>
        <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800' }}>{tr('Кому')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {staff.map((m) => <Tap key={m.id} onPress={() => setF((o) => ({ ...o, w: m.id }))} accessibilityRole="button" accessibilityState={{ selected: f.w === m.id }} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: f.w === m.id ? C.pine : '#f3f6f5' }}><Text style={{ color: f.w === m.id ? '#fff' : C.ink, fontWeight: '800', fontSize: 13 }}>{who1(m.name)}</Text></Tap>)}
        </View>
        <TextInput value={f.t} onChangeText={(s) => setF((o) => ({ ...o, t: s }))} placeholder={tr('Что нужно сделать')} placeholderTextColor={C.muted} maxLength={200} style={inp} />
        <TextInput value={f.d} onChangeText={(s) => setF((o) => ({ ...o, d: s }))} placeholder={tr('Числа месяца, например: 1, 10, 20')} placeholderTextColor={C.muted} keyboardType="numbers-and-punctuation" maxLength={60} style={inp} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, color: C.ink, fontSize: 14 }}>{tr('За сколько дней до срока показать')}</Text>
          <TextInput value={f.l} onChangeText={(s) => setF((o) => ({ ...o, l: s.replace(/[^\d]/g, '') }))} keyboardType="number-pad" maxLength={2} style={[inp, { width: 70, textAlign: 'center' }]} />
        </View>
      </Sheet>
    </View>
  );
}

// Кнопка «ответить голосом»: нажал — запись, ещё раз — отправка; крестик отменяет
export function VoiceBtn({ uid, onSend, disabled }) {
  const [rec, setRec] = useState(0);
  const [sec, setSec] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!rec) return undefined; const i = setInterval(() => setSec(Math.floor((Date.now() - rec) / 1000)), 500); return () => clearInterval(i); }, [rec]);
  useEffect(() => () => { stopVoice().catch(() => {}); }, []);
  const start = async () => { try { await startVoice(); setSec(0); setRec(Date.now()); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } };
  const cancel = async () => { setRec(0); try { await stopVoice(); } catch (e) {} };
  const send = async () => {
    setBusy(true); setRec(0);
    try { const v = await stopVoice(); if (!v || !v.uri) throw new Error(tr('Запись не получилась.')); const path = await uploadVoice(v.uri, uid); await onSend(path); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
  };
  if (!rec) return <Tap onPress={start} disabled={!!disabled || busy} accessibilityRole="button" accessibilityLabel={tr('Ответить голосом')} style={{ minHeight: 44, borderRadius: 22, backgroundColor: '#f3f6f5', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: disabled || busy ? 0.5 : 1 }}><Icon name="mic" size={18} color={C.pine} /><Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{busy ? tr('Отправляю…') : tr('Ответить голосом')}</Text></Tap>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Tap onPress={cancel} accessibilityLabel={tr('Отмена')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.badSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={20} color={C.bad} /></Tap>
      <View style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: C.badSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="mic" size={18} color={C.bad} /><Text style={{ color: C.bad, fontWeight: '800', fontSize: 14 }}>{Math.floor(sec / 60) + ':' + p2(sec % 60)}</Text></View>
      <Tap onPress={send} accessibilityRole="button" style={{ minHeight: 44, borderRadius: 22, backgroundColor: C.ok, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="send" size={16} color="#fff" /><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13.5 }}>{tr('Отправить')}</Text></Tap>
    </View>
  );
}
