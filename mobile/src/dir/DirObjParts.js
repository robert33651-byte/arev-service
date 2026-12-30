// Части карточки объекта у директора, перенесённые с сайта 24.12: смена стадии, авторский надзор (три обхода),
// лист одной ожидаемой оплаты, правка данных объекта и новый объект.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Modal, ScrollView, Alert, SafeAreaView } from 'react-native';
import { supabase, rpc, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton, flash } from '../ui';
import { FIRM } from '../ui3';
import { EARLY, isEarly } from '../early';
import { stageName, no17, S0, S_OBJ } from '../Stage17';
import { tr } from '../i18n';
import { getFix } from '../device';
import { MapPicker } from '../MapPicker';
import { money } from './DirReqCard';
import { Sheet, Pill, DayGrid, dmy, ymd } from './Sheet';
import { sum } from './money';
import { sv, who1 } from './sv';
import { Thumbs } from '../Thumbs';

const p2 = (n) => String(n).padStart(2, '0');
const dm = (t) => { const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
const dt = (v) => { if (!v) return ''; const d = new Date(v); return dm(d) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const scopeKey = (p) => (p.hh || p.stage >= 100 ? 'hh' : p.firm);

// ---------- стадия ----------
// Список стадий объекта: выбрать → подтвердить → place_stage_set (то же, что «Պահպանել փուլը» на сайте)
export function StageSheet({ open, p, defs, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let on = true; setLog(null);
    supabase.from('place_stage_log').select('at,from_stage,to_stage,done,by_name,note').eq('place_id', p.id).order('at', { ascending: false }).limit(40)
      .then((q) => { if (on) setLog(q.error ? [] : (q.data || [])); });
    return () => { on = false; };
  }, [open, p.id]);
  if (!open) return null;
  const s17 = p.firm === 'ae' && scopeKey(p) === 'ae';
  // у Solar стадии 1–7 проходит заявка: объекту их не ставят
  const L = ((defs && defs[scopeKey(p)]) || []).filter((x) => !s17 || x.idx < S0 || x.idx > S_OBJ).sort((a, b) => a.idx - b.idx);
  const no = (i) => (i >= 100 ? i - 99 : s17 && i >= S0 ? no17(i) : i + 1);
  const nm = (i) => { const t = i == null ? '' : stageName(defs, { firm: p.firm, hh: p.hh }, i); return i == null ? '—' : t ? no(i) + '. ' + t : String(no(i)); };
  const set = (st, done, label) => Alert.alert(done ? tr('Отметить объект завершённым?') : st == null ? tr('Убрать стадию?') : tr('Поставить эту стадию?'), label || '', [{ text: tr('Отмена'), style: 'cancel' }, {
    text: tr('Сохранить'), onPress: async () => {
      setBusy(true);
      try { await rpc('place_stage_set', { p_place: p.id, p_stage: st, p_done: !!done, p_note: null, p_device: null }); flash(done ? tr('Объект отмечен завершённым') : st == null ? tr('Стадия убрана') : tr('Стадия сохранена')); onDone && onDone(); onClose(); }
      catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
      setBusy(false);
    },
  }]);
  let g = null;
  return (
    <Sheet open title={tr('Стадия объекта')} sub={String(p.client_name || '').trim() || p.name} onClose={onClose}>
      {!L.length ? <Muted>{p.firm ? tr('Стадии для этой фирмы в базе не заданы.') : tr('Сначала укажите фирму объекта.')}</Muted> : null}
      {L.map((x) => {
        const cur = !p.stage_done && p.stage === x.idx, head = x.grp && x.grp !== g ? x.grp : null;
        if (x.grp) g = x.grp;
        return (
          <View key={x.idx} style={{ gap: 6 }}>
            {head ? <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800', paddingTop: 4 }}>{String(head).toUpperCase()}</Text> : null}
            <Tap disabled={busy || cur} onPress={() => set(x.idx, false, no(x.idx) + '. ' + x.name)} accessibilityRole="button" accessibilityState={{ selected: cur }} style={{ minHeight: 48, borderRadius: 16, backgroundColor: cur ? C.pine : '#f3f6f5', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ width: 26, color: cur ? '#fff' : C.muted, fontWeight: '800', fontSize: 13.5 }}>{no(x.idx)}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: cur ? '#fff' : C.ink, fontWeight: '700', fontSize: 14 }}>{String(x.name || '')}</Text>
                {!cur && isEarly(p, x.idx) ? <View style={{ alignSelf: 'flex-start', backgroundColor: EARLY, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: '#08324a', fontSize: 11.5, fontWeight: '800' }}>{tr('Сделана заранее')}</Text></View> : null}
              </View>
              {x.lim_days ? <Text style={{ color: cur ? '#fff' : C.muted, fontSize: 12 }}>{x.lim_days} {tr('дн.')}</Text> : null}
            </Tap>
          </View>
        );
      })}
      {L.length ? <Pill kind={p.stage_done ? 'plain' : 'ok'} icon="checkmark-done" title={p.stage_done ? tr('Работа завершена') : tr('Объект завершён')} disabled={busy || !!p.stage_done} onPress={() => set(L[L.length - 1].idx, true, '')} /> : null}
      {p.stage != null && !p.stage_done ? <Pill kind="plain" title={tr('Убрать стадию')} disabled={busy} onPress={() => set(null, false, '')} /> : null}
      {log && log.length ? (
        <View style={{ gap: 4, paddingTop: 6 }}>
          <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800' }}>{tr('История стадий').toUpperCase()}</Text>
          {log.map((l, i) => (
            <View key={i} style={{ paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: '#edf1ef' }}>
              <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '700' }}>{nm(l.from_stage)} → {l.done ? tr('Работа завершена') : nm(l.to_stage)}</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>{[dt(l.at), who1(l.by_name), l.note ? '«' + l.note + '»' : ''].filter(Boolean).join(' · ')}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

// ---------- авторский надзор: три обхода ----------
export function Visits({ p, onChanged }) {
  const [V, setV] = useState(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(0);     // номер обхода, для которого выбирают день
  const [no, setNo] = useState('');
  const [busy, setBusy] = useState(false);
  const show = !!(p.hh || p.stage >= 100);
  const load = useCallback(async () => {
    const q = await supabase.from('place_visits').select('n,plan_on,plan_by,done_at,done_name,note').eq('place_id', p.id);
    setV(q.error ? [] : (q.data || []));
  }, [p.id]);
  useEffect(() => { if (show) load(); }, [show, load]);
  if (!show) return null;
  const v = (n) => (V || []).find((x) => x.n === n) || {};
  const nDone = [1, 2, 3].filter((n) => v(n).done_at).length, nx = [1, 2, 3].find((n) => !v(n).done_at);
  const td = ymd(Date.now()), at = p.stage === 103 && !p.stage_done;
  const act = async (fn, ok) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); flash(ok); await load(); onChanged && onChanged(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
  };
  const lateAny = [1, 2, 3].some((n) => !v(n).done_at && v(n).plan_on && v(n).plan_on < td);
  return (
    <>
      <Tap onPress={() => setOpen(true)} accessibilityRole="button" style={{ backgroundColor: '#fff', minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: C.line }}>
        <Icon name="walk-outline" size={20} color={lateAny ? C.bad : C.pine} />
        <Text style={{ flex: 1, color: lateAny ? C.bad : C.ink, fontWeight: '800', fontSize: 13.5 }}>{tr('Обходы')} · {V ? nDone : '…'}/3{p.stage === 104 && !p.stage_done ? ' · ' + tr('нужен результат') : ''}</Text>
        <Icon name="chevron-forward" size={17} color={C.muted} />
      </Tap>
      <Sheet open={open} title={tr('Обходы')} sub={(p.holder_name ? tr('ответственный') + ' ' + who1(p.holder_name) : tr('ответственный не назначен')) + ' · ' + nDone + '/3'} onClose={() => { setOpen(false); setPick(0); }}>
        {V == null ? <Skeleton rows={3} /> : [1, 2, 3].map((n) => {
          const x = v(n), dn = !!x.done_at, late = !dn && x.plan_on && x.plan_on < td;
          return (
            <View key={n} style={{ backgroundColor: '#f3f6f5', borderRadius: 18, padding: 12, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: dn ? C.ok : late ? C.bad : C.pine, alignItems: 'center', justifyContent: 'center' }}>{dn ? <Icon name="checkmark" size={18} color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '800' }}>{n}</Text>}</View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{tr('Обход')} {n}</Text>
                  <Text style={{ color: late ? C.bad : C.muted, fontSize: 12.5 }}>{dn ? [tr('сделан') + ' ' + dm(x.done_at), who1(x.done_name), x.note].filter(Boolean).join(' · ') : x.plan_on ? (late ? tr('опаздывает, был назначен на') : tr('назначен на')) + ' ' + dmy(x.plan_on) : tr('день не назначен')}</Text>
                </View>
              </View>
              {dn ? null : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Pill kind="plain" title={x.plan_on ? tr('Другой день') : tr('Назначить день')} disabled={busy} onPress={() => setPick(pick === n ? 0 : n)} />
                  {at && p.holder_id ? <Pill kind="plain" title={tr('Напомнить')} disabled={busy} onPress={() => act(() => rpc('place_visit_remind', { p_place: p.id, p_n: n, p_device: null }), tr('Напоминание отправлено'))} /> : null}
                  {at && n === nx ? <Pill kind="ok" title={tr('Отметить сделанным')} disabled={busy} onPress={() => Alert.alert(tr('Отметить обход сделанным?'), tr('Обход') + ' ' + n, [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Отметить'), onPress: () => act(() => rpc('place_visit_done', { p_place: p.id, p_n: n, p_path: null, p_note: null, p_device: null }), tr('Обход отмечен')) }])} /> : null}
                </View>
              )}
              {pick === n && !dn ? <DayGrid value={x.plan_on || null} n={45} onPick={(d) => { setPick(0); act(() => rpc('place_visit_plan', { p_place: p.id, p_n: n, p_date: d, p_device: null }), tr('День обхода назначен')); }} /> : null}
            </View>
          );
        })}
        {p.stage === 104 && !p.stage_done ? (
          <View style={{ backgroundColor: C.sunSoft, borderRadius: 18, padding: 12, gap: 8 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{tr('Соответствие')}</Text>
            <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Все три обхода сделаны. Отметьте результат.')}</Text>
            <Pill kind="ok" title={tr('Получено')} disabled={busy} onPress={() => act(() => rpc('place_hh_result', { p_place: p.id, p_ok: true, p_note: null, p_device: null }), tr('Соответствие получено'))} />
            <TextInput value={no} onChangeText={setNo} placeholder={tr('Причина отказа')} placeholderTextColor={C.muted} style={{ minHeight: 44, borderRadius: 14, backgroundColor: '#fff', paddingHorizontal: 12, fontSize: 14.5, color: C.ink }} />
            <Pill kind="bad" title={tr('Отказ')} disabled={busy} onPress={() => (no.trim() ? act(() => rpc('place_hh_result', { p_place: p.id, p_ok: false, p_note: no.trim(), p_device: null }), tr('Отказ записан')) : Alert.alert(tr('Внимание'), tr('Напишите причину отказа.')))} />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

// ---------- одна ожидаемая оплата ----------
export function ExpSheet({ e, D, pname, onClose, onObj }) {
  if (!e) return null;
  const L = (D.log || []).filter((l) => l.exp_id === e.id).sort((a, b) => b.t - a.t), got = sum(L);
  const left = e.status === 'open' ? +e.amount || 0 : 0, tot = Math.max(+e.amount_total || 0, left + got);
  const td = ymd(Date.now()), late = e.status === 'open' && e.due && e.due < td;
  const cell = (l, v, c) => (
    <View style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center' }}>
      <Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{l}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: c, fontSize: 14, fontWeight: '800' }}>{money(v)}</Text>
    </View>
  );
  const rows = [[tr('Объект'), pname], [tr('За что'), sv(e.source)], [tr('Партнёр'), e.partner], [tr('Способ'), e.kind === 'bank' ? tr('перевод') : e.kind === 'cash' ? tr('оплата') : ''], [tr('Срок'), e.due ? dmy(e.due) : ''], [tr('Фирма'), (FIRM[e.firm] || {}).name], [tr('Записал'), who1(e.by_name)], [tr('Дата'), dt(e.created_at || e.t)]].filter((r) => r[1]);
  return (
    <Sheet open title={pname || sv(e.source) || tr('Ожидаемая оплата')} sub={e.status === 'open' ? (late ? tr('срок оплаты прошёл') : tr('ожидается')) : tr('получено полностью')} onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: 6 }}>{cell(tr('Всего'), tot, C.ink)}{cell(tr('Получено'), got, C.ok)}{cell(tr('Осталось'), left, late ? C.bad : C.warn)}</View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: '#eef2f0', overflow: 'hidden' }}><View style={{ width: (tot > 0 ? Math.round((got / tot) * 100) : 0) + '%', height: 10, backgroundColor: C.ok }} /></View>
      <View style={{ backgroundColor: '#f3f6f5', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 4 }}>
        {rows.map(([l, v], i) => (
          <View key={l} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: '#e3e9e6' }}>
            <Text style={{ color: C.muted, fontSize: 13, width: 104 }}>{l}</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 13.5, fontWeight: '700' }}>{String(v)}</Text>
          </View>
        ))}
      </View>
      <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800' }}>{tr('История платежей').toUpperCase()}</Text>
      {L.length ? L.map((l) => (
        <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '700' }}>{dt(l.at)} · {l.how === 'bank' ? tr('перевод') : tr('оплата')}</Text>
            <Text style={{ color: C.muted, fontSize: 12 }}>{[tr('Принял') + ' ' + who1(l.by_name), l.note].filter(Boolean).join(' · ')}</Text>
          </View>
          <Text style={{ color: C.ok, fontSize: 14.5, fontWeight: '800' }}>+ {money(l.amount)}</Text>
        </View>
      )) : <Muted>{tr('Платежей ещё не было.')}</Muted>}
      {e.photo ? <Thumbs files={[{ path: e.photo, kind: 'photo', by: e.by_name, at: e.created_at }]} size={96} gap={6} /> : null}
      {onObj && e.place_id ? <Pill kind="plain" icon="open-outline" title={tr('Открыть объект')} onPress={() => { onClose(); onObj(e.place_id); }} /> : null}
      <Muted style={{ fontSize: 12 }}>{tr('Платёж принимает, меняет и отменяет кассир.')}</Muted>
    </Sheet>
  );
}

// ---------- правка объекта и новый объект ----------
// Пишет в places так же, как сайт (ofsave): место на карте не обязательно, но без него остановки считаются неизвестным местом.
export function ObjEdit({ open, p, firm0, onClose, onDone }) {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [map, setMap] = useState(null);
  useEffect(() => {
    if (!open) return;
    setF(p ? { name: p.name || '', client: p.client_name || '', phone: p.phone || '', addr: p.address || '', kw: p.power_kw != null ? String(p.power_kw) : '', firm: p.firm || '', own: !!p.dir_own, note: p.note || '', lat: p.lat, lng: p.lng, rad: p.radius || 200 }
      : { name: '', client: '', phone: '', addr: '', kw: '', firm: firm0 || '', own: false, note: '', lat: null, lng: null, rad: 200 });
  }, [open, p && p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open || !f) return null;
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  const nv = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(x) ? x : null; };
  const openMap = async () => {
    if (f.lat != null) return setMap({ gps: false, start: { lat: f.lat, lng: f.lng } });
    try { const fx = await getFix(); setMap({ gps: true, start: fx }); } catch (e) { setMap({ gps: false, start: null }); }
  };
  const save = async () => {
    const name = f.name.trim();
    if (!name) return Alert.alert(tr('Внимание'), tr('Напишите название объекта.'));
    const row = { firm: f.firm || null, name, radius: Math.max(30, Math.min(3000, Math.round(+f.rad || 200))), lat: f.lat != null ? f.lat : null, lng: f.lat != null ? f.lng : null, note: f.note.trim() || null, client_name: f.client.trim() || null, phone: f.phone.trim() || null, address: f.addr.trim() || null, power_kw: nv(f.kw), dir_own: !!f.own };
    if (f.lat != null) row.active = true;
    setBusy(true);
    try {
      const q = p ? await supabase.from('places').update(row).eq('id', p.id) : await supabase.from('places').insert({ ...row, active: true, kind: 'client' });
      if (q.error) throw q.error;
      flash(p ? tr('Сохранено') : tr('Объект добавлен'));
      onDone && onDone(); onClose();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
  };
  const inp = { minHeight: 48, borderRadius: 16, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 15, color: C.ink };
  const lab = (t) => <Text style={{ color: C.muted, fontSize: 12.5, fontWeight: '700', paddingHorizontal: 4 }}>{t}</Text>;
  const fb = (k, t) => (
    <Tap key={k} onPress={() => set('firm')(k)} accessibilityRole="radio" accessibilityState={{ selected: f.firm === k }} style={{ flex: 1, minHeight: 44, borderRadius: 16, backgroundColor: f.firm === k ? C.pine : '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: f.firm === k ? '#fff' : C.ink, fontWeight: '800', fontSize: 13 }}>{t}</Text>
    </Tap>
  );
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#c2d2ca' }}>
        <View style={{ backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 8, gap: 4 }}>
          <Tap onPress={onClose} accessibilityLabel={tr('Назад')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
          <Text style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '800' }}>{p ? tr('Данные объекта') : tr('Новый объект')}</Text>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 8, paddingBottom: 30 }}>
          {lab(tr('Название объекта'))}
          <TextInput value={f.name} onChangeText={set('name')} style={inp} maxLength={120} />
          {lab(tr('Клиент'))}
          <TextInput value={f.client} onChangeText={set('client')} style={inp} maxLength={120} />
          {lab(tr('Телефон'))}
          <TextInput value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" style={inp} maxLength={40} />
          {lab(tr('Адрес'))}
          <TextInput value={f.addr} onChangeText={set('addr')} style={inp} maxLength={200} />
          {lab(tr('Фирма'))}
          <View style={{ flexDirection: 'row', gap: 6 }}>{fb('ae', FIRM.ae.name)}{fb('eb', FIRM.eb.name)}{fb('', tr('Не указана'))}</View>
          <Tap onPress={() => set('own')(!f.own)} accessibilityRole="checkbox" accessibilityState={{ checked: !!f.own }} style={{ minHeight: 52, borderRadius: 16, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name={f.own ? 'checkbox' : 'square-outline'} size={24} color={f.own ? C.pine : C.muted} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{tr('Наш объект')}</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>{tr('Офис, склад и подобное: стадий нет, задания, запросы денег и файлы работают как обычно.')}</Text>
            </View>
          </Tap>
          {lab(tr('Мощность') + ', ' + tr('кВт'))}
          <TextInput value={f.kw} onChangeText={set('kw')} keyboardType="decimal-pad" style={inp} maxLength={10} />
          {lab(tr('Место на карте'))}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Tap onPress={openMap} accessibilityRole="button" style={{ flex: 1, minHeight: 48, borderRadius: 16, backgroundColor: f.lat != null ? '#fff' : C.badSoft, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="location" size={20} color={f.lat != null ? C.pine : C.bad} />
              <Text style={{ flex: 1, color: f.lat != null ? C.ink : C.bad, fontWeight: '800', fontSize: 13.5 }}>{f.lat != null ? (+f.lat).toFixed(5) + ', ' + (+f.lng).toFixed(5) : tr('Место не указано') + ' · ' + tr('указать на карте')}</Text>
            </Tap>
            {f.lat != null ? <Tap onPress={() => setF((o) => ({ ...o, lat: null, lng: null }))} accessibilityLabel={tr('Убрать точку')} style={{ width: 48, minHeight: 48, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={22} color={C.muted} /></Tap> : null}
          </View>
          {lab(tr('Примечание'))}
          <TextInput value={f.note} onChangeText={set('note')} multiline style={[inp, { minHeight: 80, paddingVertical: 10, textAlignVertical: 'top' }]} maxLength={1000} />
          <Pill kind="ok" title={p ? tr('Сохранить') : tr('Добавить объект')} disabled={busy} onPress={save} />
        </ScrollView>
        <MapPicker open={!!map} gps={!!(map && map.gps)} start={map ? map.start : null} onClose={() => setMap(null)} onPick={(pt) => { setF((o) => ({ ...o, lat: pt.lat, lng: pt.lng })); setMap(null); }} />
      </SafeAreaView>
    </Modal>
  );
}
