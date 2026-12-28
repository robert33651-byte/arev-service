// Задания объекта у директора: список по группам, карточка задания перепиской, полоска «новое задание» над полем ввода ленты.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, Modal, Pressable, Image, Alert, Animated, PanResponder, useWindowDimensions } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton, flash } from '../ui';
import { cashBanner } from './DirReqCard';
import { Icon3 } from '../icons3';
import { CameraSheet, preparePhoto, uploadPrepared } from '../photo';
import { Thumbs } from '../Thumbs';
import { tr } from '../i18n';
import { hy } from './hyname';
import { SwipeReply } from '../NotesFeed';
import { mkQuote, splitQuote, QuoteBox, ReplyStrip } from '../quote';
import { StaffPick } from './StaffPick';
import { startVoice, stopVoice, uploadVoice, playVoice, signedUrls } from './voice';
import { PlusTiles, pickFiles, uploadRaw, isImg } from './files';
import { Sheet, DayGrid, Pill } from './Sheet';
import { KindRow } from '../Stickers';
import { isOffice, needKind } from '../office';

const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const first = (n) => String(n || '').split(' ')[0];
const money = (n) => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const dm = (s) => { const a = String(s || '').slice(0, 10).split('-'); return a.length === 3 ? a[2] + '.' + a[1] : ''; };
// срок словами и тон: просрочено — красным
export function dueOf(t) {
  if (t.status === 'done') return [dm(t.done_at || t.due || t.day), 'ok'];
  if (!t.due) return [tr('без срока'), 'note'];
  const d = String(t.due).slice(0, 10), today = ymd(Date.now());
  if (d === today) return [tr('сегодня'), 'note'];
  if (d === ymd(Date.now() + 864e5)) return [tr('завтра'), 'note'];
  if (d < today && t.status === 'new') { const n = Math.round((new Date(today) - new Date(d)) / 864e5); return [tr('просрочено') + ' · ' + n + ' ' + tr('дн.'), 'bad']; }
  return [dm(d), 'note'];
}
const TONE = { note: ['#eef2f0', C.muted], bad: [C.badSoft, C.bad], ok: [C.okSoft, C.ok], warn: [C.sunSoft, C.warn] };
const Chip = ({ t, tone = 'note' }) => (
  <View style={{ backgroundColor: TONE[tone][0], borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4 }}><Text style={{ color: TONE[tone][1], fontWeight: '800', fontSize: 12 }}>{t}</Text></View>
);

// ---------- новое задание: полоска над полем ввода ----------
// draft: { staff, due: 'ГГГГ-ММ-ДД' | null (без срока), photos: [{ uri, base64 }] }
const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
export const dueLabel = (due) => (!due ? tr('Без срока') : due === ymd(Date.now()) ? tr('Сегодня') : due === ymd(Date.now() + 864e5) ? tr('Завтра') : dm(due));
export function TaskBar({ ctx, draft, setDraft, onClose, p, lead }) {
  const [pick, setPick] = useState(false);
  const [cam, setCam] = useState(false);
  const [whenOpen, setWhenOpen] = useState(false);
  const days = Array.from({ length: 14 }, (_x, i) => { const ms = Date.now() + i * 864e5, d = new Date(ms); return { v: ymd(ms), t: i === 0 ? tr('Сегодня') : i === 1 ? tr('Завтра') : tr(WD[d.getDay()]) + ' · ' + p2(d.getDate()) + '.' + p2(d.getMonth() + 1) }; });
  const who = (ctx.d.staff || []).find((s) => s.id === draft.staff);
  const addImg = async (uri) => { try { const im = await preparePhoto(uri); setDraft((d) => (d ? { ...d, photos: (d.photos || []).concat([im]).slice(0, 6) } : d)); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } };
  const gallery = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['image/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      for (const a of r.assets.slice(0, 6)) await addImg(a.uri);
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const box = { flex: 1, minHeight: 44, borderRadius: 14, backgroundColor: '#f3f6f5', paddingHorizontal: 10, justifyContent: 'center' };
  const sm = { width: 44, height: 44, borderRadius: 14, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: C.sun }} />
        <Text style={{ flex: 1, color: '#8a5a00', fontWeight: '800', fontSize: 13 }}>{tr('Новое задание')}</Text>
        <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Отмена')}><Icon name="close" size={22} color={C.muted} /></Tap>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Tap onPress={() => setPick(true)} accessibilityRole="button" style={box}>
          <Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{tr('Кому')}</Text>
          <Text numberOfLines={1} style={{ color: who ? C.ink : C.warn, fontSize: 13.5, fontWeight: '800' }}>{who ? first(who.name) : tr('выберите')} ▾</Text>
        </Tap>
        <Tap onPress={() => setWhenOpen(true)} accessibilityRole="button" style={box}>
          <Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{tr('Когда')}</Text>
          <Text numberOfLines={1} style={{ color: C.ink, fontSize: 13.5, fontWeight: '800' }}>{dueLabel(draft.due)} ▾</Text>
        </Tap>
        <Tap onPress={() => setCam(true)} accessibilityLabel={tr('Сфотографировать')} style={sm}><Icon name="camera" size={22} color={C.pine} /></Tap>
        <Tap onPress={gallery} accessibilityLabel={tr('Из галереи')} style={sm}><Icon name="images" size={21} color={C.pine} /></Tap>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 14, backgroundColor: '#f3f6f5', paddingHorizontal: 10 }}>
        <Icon name="cash-outline" size={19} color={draft.sum ? C.pine : C.muted} />
        <TextInput value={draft.sum ? money(draft.sum) : ''} onChangeText={(v) => setDraft((d) => (d ? { ...d, sum: Math.min(parseInt(String(v).replace(/\D/g, ''), 10) || 0, 100000000) } : d))} keyboardType="number-pad" placeholder={tr('Деньги на задание — если нужны')} placeholderTextColor={C.muted} style={{ flex: 1, color: C.ink, fontSize: 14.5, fontWeight: '700', paddingVertical: 6 }} />
        {draft.sum ? <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>֏</Text> : null}
      </View>
      {draft.sum ? <KindRow small p={moneyPlace(p, lead, ctx.d.places)} value={draft.kind} onChange={(k) => setDraft((d) => (d ? { ...d, kind: k } : d))} /> : null}
      {draft.photos && draft.photos.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 2 }}>
          {draft.photos.map((im, i) => (
            <View key={i} style={{ width: 54, height: 54 }}>
              <Image source={{ uri: im.uri }} style={{ width: 54, height: 54, borderRadius: 12 }} />
              <Tap onPress={() => setDraft((d) => ({ ...d, photos: d.photos.filter((_x, k) => k !== i) }))} hitSlop={8} accessibilityLabel={tr('Убрать')} style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={13} color="#fff" /></Tap>
            </View>
          ))}
        </View>
      ) : null}
      <CameraSheet visible={cam} title={tr('Фото к заданию')} onClose={() => setCam(false)} onShot={async (uri) => { setCam(false); await addImg(uri); }} />
      <Modal visible={whenOpen} transparent animationType="slide" onRequestClose={() => setWhenOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setWhenOpen(false)}>
          <View onStartShouldSetResponder={() => true} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, maxHeight: '75%' }}>
            <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800', paddingBottom: 8 }}>{tr('Срок задания')}</Text>
            <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {days.concat([{ v: null, t: tr('Без срока') }]).map((x) => {
                const on = (draft.due || null) === x.v;
                return (
                  <Tap key={String(x.v)} onPress={() => { setDraft((d) => ({ ...d, due: x.v })); setWhenOpen(false); }} accessibilityRole="button" style={{ width: '31.5%', minHeight: 50, borderRadius: 16, backgroundColor: on ? C.pine : '#f3f6f5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? '#fff' : C.ink, fontSize: 13.5, fontWeight: '800' }}>{x.t}</Text>
                  </Tap>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
      <Modal visible={pick} transparent animationType="slide" onRequestClose={() => setPick(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setPick(false)}>
          <View onStartShouldSetResponder={() => true} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, maxHeight: '70%' }}>
            <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800', paddingBottom: 8 }}>{tr('Кому дать задание')}</Text>
            <ScrollView contentContainerStyle={{ gap: 6 }}>
              {(ctx.d.staff || []).map((s) => (
                <Tap key={s.id} onPress={() => { setDraft((d) => ({ ...d, staff: s.id })); setPick(false); }} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 16, backgroundColor: draft.staff === s.id ? C.okSoft : '#f3f6f5', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 }}>
                  <Text style={{ flex: 1, color: C.ink, fontSize: 15.5, fontWeight: '700' }}>{String(s.name || '—')}</Text>
                  {draft.staff === s.id ? <Icon name="checkmark-circle" size={22} color={C.ok} /> : null}
                </Tap>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

// Создать задание по объекту. Вложения — фото; загрузка каждого отдельно, неудачные считаем и говорим честно.
// p — объект, lead — клиент (хотя бы одно из двух)
// у клиента ещё нет объекта — деньги идут через офис
export const moneyPlace = (p, lead, places) => p || (places || []).find((x) => lead && x.id === lead.place_id) || (places || []).find(isOffice) || null;
export async function createTask({ uid, p, lead, draft, title, places }) {
  const src = p || lead || {};
  if (!draft.staff) throw new Error(tr('Выберите, кому дать задание.'));
  const due = draft.due || null;
  const c = [src.client_name, src.phone].filter(Boolean).join(' · ');
  const note = [c ? '👤 ' + c : '', src.address ? '📍 ' + src.address : ''].filter(Boolean).join('\n') || null;
  const row = { staff_id: draft.staff, staff2_id: null, day: ymd(Date.now()), due, priority: 'normal', created_by: uid, place_id: p ? p.id : (lead && lead.place_id) || null, lead_id: lead ? lead.id : null, title, note, lat: src.lat != null ? src.lat : null, lng: src.lat != null ? src.lng : null, ord: 0 };
  let r, warn = '';
  if (draft.sum > 0) {
    // задание с деньгами: база сама ставит задание работнику и одобренную выдачу кассиру (req_admin_create)
    const pay = moneyPlace(p, lead, places);
    if (!pay) throw new Error(tr('Выберите объект.'));
    const q = await supabase.rpc('req_admin_create2', { p_staff: draft.staff, p_amount: draft.sum, p_purpose: title, p_place: pay.id, p_cat: draft.kind || null, p_note: null, p_voice: null });
    if (q.error) throw q.error;
    if (q.data && q.data.error) throw new Error(tr(GIVE_ERR[q.data.error] || q.data.error));
    const tid = q.data && q.data.task_id;
    if (!tid) throw new Error('task');
    r = { data: { id: tid } };
    const u = await supabase.from('tasks').update({ due, note, place_id: row.place_id, lead_id: row.lead_id, lat: row.lat, lng: row.lng }).eq('id', tid);
    if (u.error) warn = tr('Задание дано, но срок в нём не записался.');
    cashBanner(tr('Одобрено') + ' · ' + money(draft.sum) + ' ֏').catch(() => {});
  } else {
    r = await supabase.from('tasks').insert(row).select('id').single();
    if (r.error || !r.data) throw (r.error || new Error('insert'));
  }
  let bad = 0;
  for (const im of draft.photos || []) {
    try {
      const up = await uploadPrepared(im, uid, 'task-photo-' + Math.floor(Math.random() * 1000));
      const q = await supabase.rpc('task_reply', { p_id: r.data.id, p_kind: 'photo', p_body: null, p_path: up.path });
      if (q.error || (q.data && q.data.error)) throw new Error('reply');
    } catch (e) { bad += 1; }
  }
  return { id: r.data.id, bad, warn, sum: draft.sum || 0 };
}

const GIVE_ERR = { BAD_RECIPIENT: 'Кассиру деньги выдать нельзя: выберите другого работника.', BAD_AMOUNT: 'Проверьте сумму.', NEED_PURPOSE: 'Напишите, что сделать.', NEED_PLACE: 'Выберите объект.', NEED_KIND: 'Выберите вид расхода.', FUEL_OFFICE: 'Топливо оформляется только через офис.', NOT_FOUND: 'Объект не найден.', FORBIDDEN: 'Нет доступа.' };

// Перед заданием с деньгами — подтверждение: это сразу одобренная выдача из кассы
export function askMoney(draft, staff, title, pay) {
  if (!(draft && draft.sum > 0)) return Promise.resolve(true);
  if (needKind(pay) && !draft.kind) { flash(tr('Выберите вид расхода.')); return Promise.resolve(false); }
  const w = (staff || []).find((x) => x.id === draft.staff);
  return new Promise((res) => Alert.alert(tr('Выдать') + ' ' + money(draft.sum) + ' ֏ ' + (w ? hy(first(w.name), 'dat') : '—') + '՞', title + '\n\n' + tr('Кассир увидит одобренную выдачу.'), [{ text: tr('Отмена'), style: 'cancel', onPress: () => res(false) }, { text: tr('Выдать'), onPress: () => res(true) }], { cancelable: true, onDismiss: () => res(false) }));
}

// ---------- карточка задания: лист снизу, переписка, приём отчёта ----------
export function TaskSheet({ t, name, onClose, onChanged, ctx }) {
  const [log, setLog] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [plus, setPlus] = useState(false);
  const [cam, setCam] = useState(false);
  const [rq, setRq] = useState(null);           // сообщение, на которое отвечаем: { by, text }
  const [who, setWho] = useState(false);        // выбор исполнителя: true — основной, 2 — второй
  const [ex, setEx] = useState({});             // второй исполнитель и важность: в списках этих полей нет
  const [dueS, setDueS] = useState(false);      // лист выбора срока
  useEffect(() => { let on = true; if (t && t.id) supabase.from('tasks').select('staff2_id,priority').eq('id', t.id).maybeSingle().then((q) => { if (on && q && q.data) setEx(q.data); }); return () => { on = false; }; }, [t && t.id]);
  const qp = () => (rq ? mkQuote(rq.by, rq.text) : '');   // цитата первой строкой текста
  const [rec, setRec] = useState(0);            // идёт запись голосового: время начала
  const [sec, setSec] = useState(0);
  const [playing, setPlaying] = useState(null);
  const stopPlay = useRef(null);
  useEffect(() => { if (!rec) return undefined; const h = setInterval(() => setSec(Math.floor((Date.now() - rec) / 1000)), 500); return () => clearInterval(h); }, [rec]);
  useEffect(() => () => { stopVoice().catch(() => {}); if (stopPlay.current) { try { stopPlay.current(); } catch (e) {} } }, []);
  const W = useWindowDimensions().width;
  const ty = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => { ty.setValue(Math.max(0, g.dy)); },
    onPanResponderRelease: (_e, g) => { if (g.dy > 90 || g.vy > 0.8) closeRef.current && closeRef.current(); else Animated.spring(ty, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start(); },
    onPanResponderTerminate: () => { Animated.spring(ty, { toValue: 0, useNativeDriver: true }).start(); },
  })).current;
  const load = useCallback(async () => {
    if (!t) return;
    const r = await supabase.from('task_log').select('id,at,actor_name,actor_role,kind,code,body,path').eq('task_id', t.id).order('at', { ascending: true }).limit(200);
    if (!r.error) setLog(r.data || []);
  }, [t && t.id]);
  useEffect(() => { ty.setValue(0); setLog(null); setText(''); load(); }, [load]);
  if (!t) return null;
  const act = async (fn, okText) => {
    if (busy) return;
    setBusy(true);
    try { const x = await fn(); if (x.error) throw x.error; if (x.data && x.data.error) throw new Error(x.data.error); if (okText) flash(okText); await load(); onChanged && onChanged(); return true; } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); return false; } finally { setBusy(false); }
  };
  // вложение от директора: фото с камеры или из галереи (документы и голос база от директора пока не принимает)
  const sendImg = async (uri) => {
    if (busy) return; setBusy(true);
    try {
      const im = await preparePhoto(uri), uid = ctx && ctx.uid;
      if (!uid) throw new Error('uid');
      const up = await uploadPrepared(im, uid, 'task-photo-' + Math.floor(Math.random() * 1000));
      const q = await supabase.rpc('task_reply', { p_id: t.id, p_kind: 'photo', p_body: qp() || null, p_path: up.path });
      if (q.error) throw q.error; if (q.data && q.data.error) throw new Error(q.data.error);
      setRq(null); await load(); onChanged && onChanged();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  // «Файл»: картинка уходит как фото, документ — как файл (для документа нужна функция task_reply_file, миграция 32d)
  const fromFiles = async () => {
    setPlus(false);
    try {
      const A = await pickFiles();
      for (const a of A) {
        if (isImg(a)) { await sendImg(a.uri); continue; }
        setBusy(true);
        try {
          const up = await uploadRaw(a, ctx && ctx.uid, 'task');
          const q = await supabase.rpc('task_reply_file', { p_id: t.id, p_path: up.path, p_name: up.name, p_body: qp() || null });
          if (q.error) { const miss = /task_reply_file|PGRST202|404/.test(String(q.error.code || '') + ' ' + String(q.error.message || '')); throw (miss ? new Error(tr('Документы к заданию заработают после обновления базы. Фото уже можно.')) : q.error); }
          if (q.data && q.data.error) throw new Error(q.data.error);
          await load(); onChanged && onChanged();
        } finally { setBusy(false); }
      }
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  // голосовое: нажал — пишет, нажал ещё раз — отправил; крестик — отмена
  const recStart = async () => {
    try { if (stopPlay.current) { try { stopPlay.current(); } catch (e) {} setPlaying(null); } await startVoice(); setSec(0); setRec(Date.now()); }
    catch (e) { Alert.alert(tr('Не получилось'), String(e && e.message) === 'MIC_DENIED' ? tr('Разрешите приложению доступ к микрофону.') : errText(e)); }
  };
  const recCancel = async () => { setRec(0); try { await stopVoice(); } catch (e) {} };
  const recSend = async () => {
    setRec(0); setBusy(true);
    try {
      const v = await stopVoice();
      if (!v) return;
      const path = await uploadVoice(v.uri, ctx && ctx.uid);
      const q = await supabase.rpc('task_reply', { p_id: t.id, p_kind: 'voice', p_body: (qp() + text.trim()) || null, p_path: path });
      if (q.error) throw q.error;
      if (q.data && q.data.error) throw new Error(q.data.error);
      setText(''); setRq(null); await load(); onChanged && onChanged();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const play = async (path) => {
    if (stopPlay.current) { try { stopPlay.current(); } catch (e) {} stopPlay.current = null; }
    if (playing === path) return setPlaying(null);
    try {
      const u = (await signedUrls([path]))[path];
      if (!u) throw new Error(tr('Файл не открылся.'));
      setPlaying(path); stopPlay.current = await playVoice(u, () => setPlaying(null));
    } catch (e) { setPlaying(null); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  // объект или клиент задания — в одно нажатие
  const lead = t && !t.place_id && t.lead_id && ctx ? (ctx.d.leads || []).find((x) => x.id === t.lead_id) : null;
  const place = t && t.place_id && ctx ? (ctx.d.places || []).find((x) => x.id === t.place_id) : null;
  const goObj = () => { onClose(); if (place) ctx.openObj(place.id); else if (lead) ctx.openLead(lead); };
  const send = async () => { const b = text.trim(); if (!b) return; if (await act(() => supabase.rpc('task_reply', { p_id: t.id, p_kind: 'text', p_body: qp() + b, p_path: null }))) { setText(''); setRq(null); } };
  const accept = () => Alert.alert(tr('Принять отчёт?'), String(t.title || ''), [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Принять'), onPress: async () => { if (await act(() => supabase.rpc('task_confirm', { p_id: t.id }), tr('Принято'))) onClose(); } }]);
  const back = async () => { const n = text.trim(); if (!n) return flash(tr('Напишите, что переделать, и нажмите «Вернуть».')); if (await act(() => supabase.rpc('task_reopen', { p_id: t.id, p_note: n }), tr('Возвращено'))) { setText(''); onClose(); } };
  // сменить исполнителя и отменить задание — как на сайте (tedok, tcancel): прямо в таблице заданий
  const open = t.status !== 'done' && t.status !== 'cancelled';
  const reassign = (s) => { setWho(false); if (s.id === t.staff_id) return; Alert.alert(tr('Передать задание?'), String(s.name || '') + '\n' + String(t.title || ''), [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Передать'), onPress: async () => { if (await act(() => supabase.from('tasks').update({ staff_id: s.id, seen_at: null }).eq('id', t.id), tr('Исполнитель изменён'))) onClose(); } }]); };
  const cancelTask = () => Alert.alert(tr('Отменить задание?'), tr('Работник больше не увидит его.') + '\n' + String(t.title || ''), [{ text: tr('Нет'), style: 'cancel' }, { text: tr('Отменить задание'), style: 'destructive', onPress: async () => { if (await act(() => supabase.from('tasks').update({ status: 'cancelled' }).eq('id', t.id), tr('Задание отменено'))) onClose(); } }]);
  const second = async (id) => { setWho(false); if ((ex.staff2_id || null) === id) return; if (id && id === t.staff_id) return flash(tr('Второй исполнитель должен отличаться от первого.')); if (await act(() => supabase.from('tasks').update({ staff2_id: id, seen2_at: null }).eq('id', t.id), id ? tr('Второй исполнитель добавлен') : tr('Второй исполнитель убран'))) setEx((o) => ({ ...o, staff2_id: id })); };
  const imp = ex.priority === 'important' || ex.priority === 'urgent';
  const toggleImp = async () => { const v = imp ? 'normal' : 'important'; if (await act(() => supabase.from('tasks').update({ priority: v }).eq('id', t.id), imp ? tr('Пометка «важное» снята') : tr('Отмечено как важное'))) setEx((o) => ({ ...o, priority: v })); };
  const setDue = async (v) => { setDueS(false); if ((String(t.due || '').slice(0, 10) || null) === v) return; if (await act(() => supabase.from('tasks').update({ due: v }).eq('id', t.id), v ? tr('Срок изменён') : tr('Срок снят'))) { t.due = v; load(); } };
  const name2 = ex.staff2_id && ctx ? String(((ctx.d.staff || []).find((m) => m.id === ex.staff2_id) || {}).name || '').split(' ')[0] : '';
  const [d, tone] = dueOf(t);
  const cell = Math.floor((W - 32 - 24 - 8) / 3);
  const rows = (log || []).filter((e) => e.kind !== 'event' && (e.body || e.path));
  // просьба работника продлить срок: последнее его сообщение со словом «продлить» и датой
  const ext = (() => {
    if (t.status !== 'new') return null;
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const e = rows[i]; if (e.actor_role === 'admin') return null;
      const m = /(?:երկարաձգ|продлить)[^\d]*(\d{2})\.(\d{2})\.(\d{4})/i.exec(String(e.body || ''));
      if (m) { const d2 = m[3] + '-' + m[2] + '-' + m[1]; return !t.due || d2 > String(t.due) ? { due: d2, label: m[1] + '.' + m[2] } : null; }
    }
    return null;
  })();
  const extend = () => Alert.alert(tr('Продлить срок до') + ' ' + ext.label + '?', String(t.title || ''), [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Продлить'), onPress: async () => {
    if (await act(() => supabase.from('tasks').update({ due: ext.due }).eq('id', t.id), tr('Срок продлён'))) { await supabase.rpc('task_reply', { p_id: t.id, p_kind: 'text', p_body: tr('Срок продлён до') + ' ' + ext.label + '.', p_path: null }); t.due = ext.due; load(); }
  } }]);
  const when = (at) => { const x = new Date(at); return p2(x.getDate()) + '.' + p2(x.getMonth() + 1) + ' · ' + p2(x.getHours()) + ':' + p2(x.getMinutes()); };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }}>
        {/* подложка — сосед листа, а не родитель: иначе лист забирает касание и сдвиг-ответ у сообщений не срабатывает */}
        <Pressable onPress={onClose} accessibilityLabel={tr('Закрыть')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <Animated.View style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingBottom: 12, height: '88%', transform: [{ translateY: ty }] }}>
          <View {...pan.panHandlers}>
            <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 12 }}><View style={{ width: 48, height: 5, borderRadius: 3, backgroundColor: '#c3cdc9' }} /></View>
            <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{String(t.title || '')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 8, paddingBottom: 10 }}>
              {place || lead ? <Tap onPress={goObj} accessibilityRole="button" style={{ minHeight: 30, borderRadius: 15, backgroundColor: C.pine, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' }}><Text numberOfLines={1} style={{ flexShrink: 1, color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{place ? String(place.client_name || '').trim() || place.name : String(lead.client_name || '')}</Text><Icon name="chevron-forward" size={14} color="#fff" /></Tap> : null}
              {open && ctx ? <Tap onPress={() => setWho(true)} accessibilityRole="button" accessibilityLabel={tr('Сменить исполнителя')} style={{ minHeight: 30, borderRadius: 15, backgroundColor: '#e3efe9', paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{name || '—'}</Text><Icon name="swap-horizontal" size={14} color={C.pine} /></Tap> : <Chip t={name || '—'} />}
              {open && ctx ? <Tap onPress={() => setWho(2)} accessibilityRole="button" accessibilityLabel={tr('Второй исполнитель')} style={{ minHeight: 30, borderRadius: 15, backgroundColor: '#f3f6f5', paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name={name2 ? 'people' : 'person-add-outline'} size={14} color={C.pine} /><Text style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{name2 || tr('второй')}</Text></Tap> : name2 ? <Chip t={name2} /> : null}
              {open ? <Tap onPress={() => setDueS(true)} accessibilityRole="button" accessibilityLabel={tr('Изменить срок')} style={{ flexDirection: 'row', alignItems: 'center' }}><Chip t={d + '  ✎'} tone={tone} /></Tap> : <Chip t={d} tone={tone} />}
              {open ? <Tap onPress={toggleImp} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: imp }} style={{ minHeight: 30, borderRadius: 15, backgroundColor: imp ? C.sunSoft : '#f3f6f5', paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name={imp ? 'star' : 'star-outline'} size={14} color={imp ? C.warn : C.muted} /><Text style={{ color: imp ? C.warn : C.muted, fontWeight: '800', fontSize: 12.5 }}>{tr('важное')}</Text></Tap> : imp ? <Chip t={tr('важное')} tone="warn" /> : null}
              <Chip t={t.status === 'report' ? tr('Ждёт приёма') : t.status === 'done' ? tr('Сделано') : tr('В работе')} tone={t.status === 'report' ? 'warn' : t.status === 'done' ? 'ok' : 'note'} />
              {open ? <Tap onPress={cancelTask} disabled={busy} accessibilityRole="button" style={{ minHeight: 30, borderRadius: 15, backgroundColor: C.badSoft, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="close" size={14} color={C.bad} /><Text style={{ color: C.bad, fontWeight: '800', fontSize: 12.5 }}>{tr('Отменить')}</Text></Tap> : null}
            </View>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
            {log == null ? <Skeleton rows={2} /> : !rows.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Переписки по заданию пока нет.')}</Muted> : rows.map((e) => {
              const me = e.actor_role === 'admin', tq = splitQuote(e.body);
              const what = tq.text || (e.kind === 'voice' ? tr('Голосовое') : e.kind === 'photo' ? tr('Фото') : String(e.code || tr('Файл')));
              return (
                <SwipeReply key={e.id} onReply={t.status !== 'done' ? () => setRq({ by: me ? tr('Вы') : e.actor_name, text: what }) : null}>
                <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '100%', backgroundColor: me ? '#dcefd0' : '#f3f6f5', borderRadius: 18, padding: 10, gap: 6 }}>
                  {tq.q ? <QuoteBox q={tq.q} /> : null}
                  {me ? null : <Text style={{ color: C.info, fontSize: 12.5, fontWeight: '800' }}>{String(e.actor_name || '')}</Text>}
                  {tq.text ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{tq.text}</Text> : null}
                  {e.path && e.kind !== 'voice' ? <Thumbs files={[{ path: e.path, kind: e.kind === 'photo' ? 'photo' : 'file', name: e.kind === 'photo' ? '' : String(e.code || e.body || ''), fname: e.kind === 'photo' ? '' : String(e.code || e.body || ''), by: e.actor_name, at: e.at }]} size={cell} /> : null}
                  {e.path && e.kind === 'voice' ? <Tap onPress={() => play(e.path)} accessibilityRole="button" accessibilityLabel={tr('Голосовое')} style={{ minHeight: 44, minWidth: 170, borderRadius: 22, backgroundColor: 'rgba(18,58,51,0.09)', paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name={playing === e.path ? 'stop' : 'play'} size={17} color="#fff" /></View><Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '700', paddingRight: 8 }}>{playing === e.path ? tr('Играет…') : tr('Голосовое')}</Text></Tap> : null}
                  <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{when(e.at)}</Text>
                </View>
                </SwipeReply>
              );
            })}
          </ScrollView>
          {t.status !== 'done' ? (
            <View style={{ gap: 8, paddingTop: 8 }}>
              {plus ? (
                <PlusTiles items={[['camera', tr('Фото'), () => { setPlus(false); setCam(true); }], ['folders', tr('Файл'), fromFiles]]} />
              ) : null}
              <CameraSheet visible={cam} title={tr('Фото к заданию')} onClose={() => setCam(false)} onShot={async (uri) => { setCam(false); await sendImg(uri); }} />
              {rq ? <ReplyStrip plain by={rq.by} text={rq.text} onClose={() => setRq(null)} /> : null}
              {rec ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Tap onPress={recCancel} accessibilityRole="button" accessibilityLabel={tr('Отмена')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={21} color={C.bad} /></Tap>
                  <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fde8e6', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.bad }} />
                    <Text numberOfLines={1} style={{ flex: 1, color: C.bad, fontSize: 14.5, fontWeight: '800' }}>{tr('Идёт запись') + ' · ' + Math.floor(sec / 60) + ':' + p2(sec % 60)}</Text>
                  </View>
                  <Tap onPress={recSend} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
                </View>
              ) : (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <Tap disabled={busy} onPress={() => setPlus(!plus)} accessibilityRole="button" accessibilityLabel={tr('Добавить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: plus ? C.pine : 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}><Icon name={plus ? 'close' : 'add'} size={26} color={plus ? '#fff' : C.pine} /></Tap>
                <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#f3f6f5', justifyContent: 'center', paddingHorizontal: 14 }}>
                  <TextInput value={text} onChangeText={setText} multiline placeholder={tr('Написать…')} placeholderTextColor={C.muted} style={{ color: C.ink, fontSize: 15, maxHeight: 96, paddingVertical: 8 }} />
                </View>
                <Tap disabled={busy} onPress={() => { setPlus(false); setCam(true); }} accessibilityRole="button" accessibilityLabel={tr('Сфотографировать')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={22} color={C.pine} /></Tap>
                {text.trim() ? <Tap disabled={busy || !text.trim()} onPress={send} accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap> : <Tap disabled={busy} onPress={recStart} accessibilityRole="button" accessibilityLabel={tr('Голосовое')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={22} color="#fff" /></Tap>}
              </View>
              )}
              {ext ? <Tap disabled={busy} onPress={extend} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 23, backgroundColor: C.sunSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.warn, fontWeight: '800', fontSize: 14 }}>{tr('Продлить срок до') + ' ' + ext.label}</Text></Tap> : null}
              {t.status === 'report' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Tap disabled={busy} onPress={back} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 23, borderWidth: 1.5, borderColor: '#c9d4d0', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.pine, fontWeight: '800', fontSize: 14 }}>{tr('Вернуть')}</Text></Tap>
                  <Tap disabled={busy} onPress={accept} accessibilityRole="button" style={{ flex: 1.2, minHeight: 46, borderRadius: 23, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{tr('Принять')}</Text></Tap>
                </View>
              ) : null}
            </View>
          ) : null}
        </Animated.View>
      </View>
      <Sheet open={dueS} title={tr('Срок задания')} sub={String(t.title || '')} onClose={() => setDueS(false)} foot={<Pill kind="plain" title={tr('Без срока')} onPress={() => setDue(null)} />}>
        <DayGrid value={String(t.due || '').slice(0, 10)} onPick={setDue} n={45} />
      </Sheet>
      <Modal visible={!!who} transparent animationType="slide" onRequestClose={() => setWho(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }}>
          <Pressable onPress={() => setWho(false)} accessibilityLabel={tr('Закрыть')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, maxHeight: '70%' }}>
            <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800', paddingBottom: 8 }}>{who === 2 ? tr('Второй исполнитель') : tr('Кому передать задание')}</Text>
            {who === 2 && ex.staff2_id ? <Tap onPress={() => second(null)} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 16, backgroundColor: C.badSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}><Text style={{ color: C.bad, fontWeight: '800', fontSize: 14 }}>{tr('Убрать второго исполнителя')}</Text></Tap> : null}
            <ScrollView contentContainerStyle={{ gap: 6 }}>
              {((ctx && ctx.d.staff) || []).map((m) => (
                <Tap key={m.id} onPress={() => (who === 2 ? second(m.id) : reassign(m))} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 16, backgroundColor: (who === 2 ? ex.staff2_id : t.staff_id) === m.id ? C.okSoft : '#f3f6f5', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
                  <Text style={{ flex: 1, color: C.ink, fontSize: 15.5, fontWeight: '700' }}>{String(m.name || '—')}</Text>
                  {(who === 2 ? ex.staff2_id : t.staff_id) === m.id ? <Icon name="checkmark-circle" size={22} color={C.ok} /> : null}
                </Tap>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

// ---------- вкладка «Задания» объекта ----------
export function DirTasks({ ctx, p, lead, sig, onCount }) {
  const col = lead ? 'lead_id' : 'place_id', key = lead ? lead.id : p.id;
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => {
    const r = await supabase.from('tasks').select('id,staff_id,title,status,due,day,done_at,created_at,archived_at').eq(col, key).order('created_at', { ascending: false }).limit(200);
    if (!r.error) { setList(r.data || []); onCount && onCount((r.data || []).filter((t) => t.status === 'report' && !t.archived_at).length); }
  }, [col, key]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load, sig]);
  return <TaskGroups ctx={ctx} list={list} onChanged={load} empty={lead ? tr('По этому клиенту заданий пока нет.') : tr('По этому объекту заданий пока нет.')} />;
}

// Список заданий группами (ждут приёма, в работе, сделанные) с фильтром по работнику; задание открывается листом-перепиской.
// pn(t) — название объекта или клиента на карточке (для общего списка по всем объектам).
export function TaskGroups({ ctx, list, onChanged, empty, pn, head }) {
  const [open, setOpen] = useState(null);
  const [who, setWho] = useState('');
  const nm = (id) => first(((ctx.d.staff || []).find((s) => s.id === id) || {}).name);
  const td = ymd(new Date());
  const L = (list || []).filter((t) => !t.archived_at && t.status !== 'cancelled' && (!who || t.staff_id === who));
  const late = (t) => t.status === 'new' && t.due && String(t.due) < td;
  const G = [['report', 'Ждут вашего приёма', C.warn], ['new', 'В работе', C.muted], ['done', 'Сделанные', C.muted]];
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
        {head || null}
        {list && list.length ? <StaffPick wide staff={ctx.d.staff} value={who} onPick={setWho} /> : null}
        {list == null ? <Skeleton rows={3} /> : !L.length ? (
          <View style={{ alignItems: 'center', padding: 24, gap: 8 }}><Icon3 name="tasks" size={56} /><Muted style={{ textAlign: 'center' }}>{who ? tr('У этого работника заданий здесь нет.') : empty}</Muted></View>
        ) : G.map(([st, title, col]) => {
          const X = L.filter((t) => t.status === st).sort((a, b) => (late(b) ? 1 : 0) - (late(a) ? 1 : 0)).slice(0, st === 'done' ? 20 : 100);
          if (!X.length) return null;
          return (
            <View key={st} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingTop: 4 }}>
                <Text style={{ color: col, fontWeight: '800', fontSize: 12 }}>{tr(title).toUpperCase()}</Text><Chip t={String(X.length)} />
              </View>
              {X.map((t) => { const [d, tone] = dueOf(t), place = pn ? pn(t) : ''; return (
                <Tap key={t.id} onPress={() => setOpen(t)} accessibilityRole="button" style={{ backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12, gap: 7 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                    <Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '800' }}>{String(t.title || '').split('\n')[0]}</Text>
                    <Icon name="chevron-forward" size={18} color="#8a9893" />
                  </View>
                  {place ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{place}</Text> : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Chip t={nm(t.staff_id) || '—'} /><Chip t={d} tone={st === 'report' ? 'warn' : tone} /></View>
                </Tap>
              ); })}
            </View>
          );
        })}
      </ScrollView>
      <TaskSheet ctx={ctx} t={open} name={open ? nm(open.staff_id) : ''} onClose={() => setOpen(null)} onChanged={onChanged} />
    </View>
  );
}

// ---------- вкладка «Файлы» объекта: всё, что присылали в ленту ----------
export function DirFiles({ msgs }) {
  const [tab, setTab] = useState('img');
  const W = useWindowDimensions().width;
  const F = (msgs || []).filter((m) => m.path && (m.kind === 'photo' || m.kind === 'file')).map((m) => ({ path: m.path, name: m.fname || '', kind: m.kind, by: m.by_name, at: m.at })).reverse();
  const isImg = (f) => f.kind === 'photo' || /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name || f.path);
  const imgs = F.filter(isImg), docs = F.filter((f) => !isImg(f));
  const cell = Math.floor((W - 28 - 16) / 3);
  const seg = (k, t) => (
    <Tap key={k} onPress={() => setTab(k)} accessibilityRole="button" accessibilityState={{ selected: tab === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: tab === k ? C.pine : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: tab === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 13 }}>{t}</Text>
    </Tap>
  );
  const X = tab === 'img' ? imgs : docs;
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22, backgroundColor: 'rgba(18,58,51,0.09)' }}>
        {seg('img', tr('Фотографии') + ' · ' + imgs.length)}{seg('doc', tr('Документы') + ' · ' + docs.length)}
      </View>
      {msgs == null ? <Skeleton rows={2} /> : X.length ? <Thumbs files={X} size={cell} gap={8} /> : (
        <View style={{ alignItems: 'center', padding: 24, gap: 8 }}><Icon3 name="folders" size={56} /><Muted style={{ textAlign: 'center' }}>{tr('Файлов пока нет.')}</Muted></View>
      )}
    </ScrollView>
  );
}
