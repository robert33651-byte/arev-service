// Лента заметок объекта: сообщения, фото, файлы, голос. Отправка через очередь (placeq.js), статусы «отправлено / увидели».
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, Image, Modal, Alert, Linking, Pressable, Animated, PanResponder } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { WebView } from 'react-native-webview';
import { Audio } from 'expo-av';
import { supabase, errText } from './supabase';
import { openFile, PhotoGallery, fileKind } from './FileView';
import { StickerCard, StickerSheet, leadTitle } from './Stickers';
import { getFixSoft } from './device';
import { WebReply, useFileDrop } from './platform';
import { CameraSheet, preparePhoto } from './photo';
import { startTalk, stopTalk } from './talk';
import { pqAdd, pqAll, pqFlush, pqRemove, pqRetry, onPq } from './placeq';
import { C, Tap, Icon, Muted, Skeleton } from './ui';
import { Icon3 } from './icons3';
import { tr, loc } from './i18n';
import { mkQuote, splitQuote, QuoteBox } from './quote';
import { hy, feedPhrase } from './dir/hyname';

// Старые служебные строки писали армянское имя через дефис («Արսեն-ը ջնջեց»). Показываем по правилам: «Արսենը».
const CASE = { 'ը': 'nom', 'ն': 'nom', 'ին': 'dat', 'ից': 'abl' };
export const fixHy = (t) => feedPhrase(t).replace(/([Ա-Ֆա-ֆև]+)-(ը|ն|ին|ից)(?![Ա-Ֆա-ֆև])/g, (all, n, c) => hy(n, CASE[c]));

const p2 = (n) => String(n).padStart(2, '0');
const hm = (ts) => { const d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const mmss = (ms) => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + p2(t % 60); };
const sizeTxt = (b) => (!b ? '' : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB');
const MAX_MB = 25, MAX_REC_MS = 5 * 60 * 1000;

/* ---- ссылки на файлы в закрытом хранилище ---- */
const SIGN = new Map();
const signed = async (path) => {
  const c = SIGN.get(path);
  if (c && c.exp > Date.now()) return c.url;
  const r = await supabase.storage.from('photos').createSignedUrl(path, 3600);
  const url = r && r.data && r.data.signedUrl;
  if (url) SIGN.set(path, { url, exp: Date.now() + 50 * 60 * 1000 });
  return url || null;
};
function useSigned(path, skip) {
  const [u, setU] = useState(() => { const c = path && SIGN.get(path); return c && c.exp > Date.now() ? c.url : null; });
  useEffect(() => {
    if (!path || u || skip) return undefined;
    let off = false;
    signed(path).then((x) => { if (!off && x) setU(x); }).catch(() => {});
    return () => { off = true; };
  }, [path, skip]);
  return u;
}

/* ---- голосовое: проигрывание ---- */
let curSound = null;
function VoiceBubble({ m, local, me }) {
  const url = useSigned(m.path, !!local);
  const src = local || url;
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const ref = useRef(null);
  const total = (m.dur_s || 0) * 1000;
  useEffect(() => () => { const s = ref.current; if (s) { s.unloadAsync().catch(() => {}); if (curSound === s) curSound = null; } }, []);
  const toggle = async () => {
    try {
      if (ref.current && playing) { await ref.current.pauseAsync(); setPlaying(false); return; }
      if (ref.current) { await ref.current.playAsync(); setPlaying(true); return; }
      if (!src) return;
      if (curSound) { try { await curSound.unloadAsync(); } catch (e) {} curSound = null; }
      try { await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }); } catch (e) {}
      const { sound } = await Audio.Sound.createAsync({ uri: src }, { shouldPlay: true }, (s) => {
        if (!s || !s.isLoaded) return;
        setPos(s.positionMillis || 0);
        if (s.didJustFinish) { setPlaying(false); setPos(0); sound && sound.setPositionAsync(0).catch(() => {}); }
      });
      ref.current = sound; curSound = sound; setPlaying(true);
    } catch (e) { Alert.alert(tr('Не получилось'), tr('Не удалось воспроизвести запись.')); }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190 }}>
      <Tap onPress={toggle} accessibilityRole="button" accessibilityLabel={tr('Голосовое')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: me ? '#4f9d1a' : C.pine, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={playing ? 'pause' : 'play'} size={20} color="#fff" />
      </Tap>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(18,58,51,0.18)', overflow: 'hidden' }}>
          <View style={{ height: 5, width: (total ? Math.min(100, (pos / total) * 100) : 0) + '%', backgroundColor: C.pine }} />
        </View>
        <Text style={{ color: C.muted, fontSize: 12 }}>{mmss(playing || pos ? pos : total)}</Text>
      </View>
    </View>
  );
}

// галерея фото: страница в WebView — пальцами увеличивать, влево/вправо листать между фото
// картинка: и фото с камеры, и изображение, присланное «файлом»
export const isImgMsg = (m) => !!m && (m.kind === 'photo' || (m.kind === 'file' && fileKind(m.fname || m.path) === 'image'));
export function PhotoThumb({ m, local, onOpen }) {
  const url = useSigned(m.path, !!local);
  const src = local || url;
  return (
    <Tap onPress={() => src && onOpen(src)} accessibilityRole="button" accessibilityLabel={tr('Фото')} style={{ width: 210, height: 160, borderRadius: 14, backgroundColor: 'rgba(18,58,51,0.1)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {src ? <Image source={{ uri: src }} style={{ width: 210, height: 160 }} resizeMode="cover" /> : <Icon name="image-outline" size={30} color={C.muted} />}
    </Tap>
  );
}

export function FileRow({ m, local }) {
  const url = useSigned(m.path, true);
  const open = async () => { try { const u = local || url || (await signed(m.path)); if (u) openFile({ url: u, name: m.fname || m.path, title: m.fname }); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } };
  return (
    <Tap onPress={open} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(18,58,51,0.1)', alignItems: 'center', justifyContent: 'center' }}><Icon name="document-text" size={22} color={C.pine} /></View>
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{m.fname || tr('Файл')}</Text>
        {m.size_b ? <Text style={{ color: C.muted, fontSize: 12 }}>{sizeTxt(m.size_b)}</Text> : null}
      </View>
    </Tap>
  );
}

function Ticks({ state }) {
  if (state === 'pending') return <Icon name="time-outline" size={14} color={C.muted} />;
  if (state === 'seen') return <Icon name="checkmark-done" size={16} color={C.info} />;
  return <Icon name="checkmark" size={14} color={C.muted} />;
}


// что написать в цитате: текст или вид вложения
export const quoteText = (m) => (!m ? '' : m.kind === 'sticker' && m.ref_kind === 'lead' ? tr('Новая заявка') + ' · ' + leadTitle(m.body) : m.body && splitQuote(m.body).text ? splitQuote(m.body).text : m.kind === 'voice' ? tr('Голосовое') : m.kind === 'sticker' ? tr('Запрос денег') : isImgMsg(m) ? tr('Фото') : m.fname ? String(m.fname) : tr('Файл'));

// Сдвиг строки влево — ответить на неё (как в мессенджерах). Вертикальную прокрутку не перехватывает.
export function SwipeReply({ onReply, children }) {
  const x = useRef(new Animated.Value(0)).current;
  const cb = useRef(onReply); cb.current = onReply;
  // g — одно касание: откуда началось и ответили ли уже (жест ловят два пути, срабатывает один)
  const g = useRef({ x: 0, y: 0, on: false, done: false, dx: 0 }).current;
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 16, stiffness: 220 }).start();
  const fire = (dx) => { if (dx < -52 && cb.current && !g.done) { g.done = true; cb.current(); } back(); };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, s) => !!cb.current && s.dx < -8 && Math.abs(s.dx) > Math.abs(s.dy) * 1.3,
    onMoveShouldSetPanResponderCapture: (_e, s) => !!cb.current && s.dx < -10 && Math.abs(s.dx) > Math.abs(s.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, s) => x.setValue(Math.max(-84, Math.min(0, s.dx))),
    onPanResponderRelease: (_e, s) => fire(s.dx),
    onPanResponderTerminate: () => back(),
  })).current;
  // запасной путь: сами касания доходят до строки всегда, даже когда «перехват» жеста не достался (лист задания, окно поверх экрана)
  const touch = {
    onTouchStart: (e) => { const t = e.nativeEvent; g.x = t.pageX; g.y = t.pageY; g.on = e.nativeEvent.touches.length === 1; g.done = false; g.dx = 0; },
    onTouchMove: (e) => {
      if (!g.on || !cb.current) return;
      const t = e.nativeEvent, dx = t.pageX - g.x, dy = t.pageY - g.y;
      if (dx < -8 && Math.abs(dx) > Math.abs(dy) * 1.3) { g.dx = dx; x.setValue(Math.max(-84, Math.min(0, dx))); } else if (g.dx) { g.dx = 0; x.setValue(0); }
    },
    onTouchEnd: () => { if (!g.on) return; g.on = false; fire(g.dx); },
    onTouchCancel: () => { g.on = false; g.dx = 0; back(); },
  };
  if (!onReply) return children;
  if (WebReply) return <WebReply onReply={onReply} label={tr('Ответить')}>{children}</WebReply>;
  return (
    <View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', right: 6, top: 0, bottom: 0, justifyContent: 'center', opacity: x.interpolate({ inputRange: [-60, -15, 0], outputRange: [1, 0.2, 0] }), transform: [{ scale: x.interpolate({ inputRange: [-60, 0], outputRange: [1, 0.5], extrapolate: 'clamp' }) }] }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow-undo" size={18} color="#fff" /></View>
      </Animated.View>
      <Animated.View {...pan.panHandlers} {...touch} style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
    </View>
  );
}

// цитата сообщения, на которое ответили
function Quote({ q }) {
  if (!q) return null;
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: C.pine, backgroundColor: 'rgba(18,58,51,0.07)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 }}>
      <Text numberOfLines={1} style={{ color: C.pine, fontSize: 12, fontWeight: '800' }}>{String(q.by_name || '').split(' ')[0] || tr('Сообщение')}</Text>
      <Text numberOfLines={2} style={{ color: C.muted, fontSize: 13 }}>{quoteText(q)}</Text>
    </View>
  );
}

function Bubble({ m, me, state, local, onOpen, onRetry, onDelete, onLong, quote }) {
  const dead = state === 'dead';
  const tq = splitQuote(m.body);
  return (
    <Pressable onLongPress={onLong} delayLongPress={350} disabled={!onLong} accessibilityHint={onLong ? tr('Удерживайте, чтобы удалить у всех') : undefined} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: dead ? C.badSoft : me ? '#dcefd0' : '#fff', borderRadius: 18, padding: 10, gap: 6 }}>
      {!me ? <Text style={{ color: C.info, fontWeight: '800', fontSize: 12.5 }}>{m.by_name}</Text> : null}
      {quote ? <Quote q={quote} /> : null}
      {isImgMsg(m) ? <PhotoThumb m={m} local={local} onOpen={(u) => onOpen({ url: u, by: m.by_name, at: m.at, id: m.id, remote: !local })} /> : null}
      {m.kind === 'voice' ? <VoiceBubble m={m} local={local} me={me} /> : null}
      {m.kind === 'file' && !isImgMsg(m) ? <FileRow m={m} local={local} /> : null}
      {tq.q && !quote ? <QuoteBox q={tq.q} /> : null}
      {tq.text ? <Text style={{ color: C.ink, fontSize: 15 }}>{tq.text}</Text> : null}
      {dead ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: C.bad, fontSize: 12.5, fontWeight: '700' }}>{tr('Не отправлено')}{m.err ? ': ' + errText(m.err) : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Tap onPress={onRetry} accessibilityRole="button" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.pine, justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700' }}>{tr('Повторить')}</Text></Tap>
            <Tap onPress={onDelete} accessibilityRole="button" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#fff', justifyContent: 'center' }}><Text style={{ color: C.bad, fontWeight: '700' }}>{tr('Удалить')}</Text></Tap>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' }}>
        {state === 'pending' ? <Text style={{ color: C.muted, fontSize: 11 }}>{tr('Ждёт связи')}</Text> : null}
        {m.lat != null && m.lng != null ? (
          <Tap quiet hitSlop={10} onPress={() => Linking.openURL('https://www.google.com/maps?q=' + m.lat + ',' + m.lng).catch(() => {})} accessibilityRole="button" accessibilityLabel={tr('Где загружено')} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="location" size={13} color={C.info} />
          </Tap>
        ) : null}
        <Text style={{ color: C.muted, fontSize: 11 }}>{hm(m.at)}</Text>
        {me && !dead ? <Ticks state={state} /> : null}
      </View>
    </Pressable>
  );
}

// служебная строка ленты: передача стадии — тёмной карточкой, остальное — светлой плашкой
function SysRow({ m }) {
  const t = fixHy(m.body);
  const pass = /փոխանցվել է|Փուլն ավարտված|Աշխատանքն ավարտված/.test(t);
  if (pass) {
    const parts = t.split(' · ');
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(18,58,51,0.2)' }} />
        <View style={{ maxWidth: '82%', backgroundColor: C.pine, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Icon name="checkmark" size={12} color="#fff" /></View>
            <Text style={{ flexShrink: 1, color: '#fff', fontWeight: '800', fontSize: 13.5 }}>{parts[0]}</Text>
          </View>
          {parts.slice(1).map((x, i) => <Text key={i} style={{ color: '#cfe0d9', fontSize: 12.5 }}>{x}</Text>)}
          <Text style={{ color: '#cfe0d9', fontSize: 11 }}>{m.by_name && m.by_name !== 'Համակարգ' ? m.by_name + ' · ' : ''}{hm(m.at)}</Text>
        </View>
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(18,58,51,0.2)' }} />
      </View>
    );
  }
  return <View style={{ alignSelf: 'center', maxWidth: '92%', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ textAlign: 'center', color: C.ink, fontSize: 12.5, fontWeight: '600' }}>{t}{' · '}{hm(m.at)}</Text></View>;
}

// renderSticker, replyBar, onReplyText, free — только для приложения директора; у работников не передаются
export function NotesFeed({ ctx, place, canWrite, msgs, reads, reload, onSeen, extra, camSig, stk, onStickers, renderSticker, replyBar, onReplyText, free, onLead }) {
  const { uid, st } = ctx;
  const [pend, setPend] = useState([]);
  const [text, setText] = useState('');
  const [cam, setCam] = useState(false);
  const [rec, setRec] = useState(null);
  const [view, setView] = useState(null);
  const [plus, setPlus] = useState(false);
  const [sticker, setSticker] = useState(null);
  const [reply, setReply] = useState(null);     // сообщение, на которое отвечаем (сдвиг влево)
  const sc = useRef(null);
  const loadPend = useCallback(async () => { setPend((await pqAll()).filter((x) => x.place === place.id)); }, [place.id]);
  useEffect(() => { loadPend(); return onPq(loadPend); }, [loadPend]);
  useEffect(() => () => { stopTalk().catch(() => {}); }, []);
  const n = (msgs || []).length + pend.length;
  useEffect(() => { if (msgs && onSeen) onSeen(); }, [n]);

  const flush = async () => { try { const r = await pqFlush(uid); if (r.sent) await reload(); } catch (e) {} ctx.syncBox && ctx.syncBox(); };
  const add = async (item) => {
    const virt = !!(reply && reply.virt), rid = reply && reply.id ? (virt ? reply.ref_id || null : reply.id) : null;   // у запроса без стикера — номер запроса: об ответе узнаёт его автор (32j)
    if (virt) { item = { ...item, body: mkQuote(reply.by_name, quoteText(reply)) + (item.body || '') }; setReply(null); }
    try { await pqAdd({ place: place.id, ...item, reply: rid }); } catch (e) { return Alert.alert(tr('Не получилось'), tr('Не удалось сохранить. Попробуйте ещё раз.')); }
    if (rid) setReply(null);
    flush();
  };

  const send = () => { const t = text.trim(); if (!t) return; setText(''); if (onReplyText) return onReplyText(t); add({ kind: 'text', body: t }); };

  const pickFile = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      await addFiles(r.assets);
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const addFiles = async (assets) => {
    for (const a of assets.slice(0, 5)) {
      if (a.size && a.size > MAX_MB * 1024 * 1024) { Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ')); continue; }
      await add({ kind: 'file', uri: a.uri, fname: a.name, mime: a.mimeType, size: a.size });
    }
  };
  useFileDrop(canWrite ? addFiles : null);

  const openCam = () => {
    if (!free && !st.open) return Alert.alert(tr('Рабочий день'), tr('Сначала отметьте начало рабочего дня.'));
    setCam(true);
  };
  const onShot = async (uri) => {
    try {
      if (free) { const im = await preparePhoto(uri); setCam(false); await add({ kind: 'file', uri: im.uri, fname: 'photo-' + Date.now() + '.jpg', mime: 'image/jpeg' }); return; }
      const fix = await getFixSoft();
      let takenAt = Date.now();
      if (fix.t && fix.t > 1704067200000) takenAt = Math.round(fix.t); // время от GPS, а не от часов телефона
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      const img = await preparePhoto(uri);
      setCam(false);
      await add({ kind: 'photo', uri: img.uri, mime: 'image/jpeg', fix, takenAt, tag: 'stage' });
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };

  // сигнал снаружи (кнопка «Завершить» в полоске стадии): открыть камеру
  useEffect(() => { if (camSig) openCam(); }, [camSig]);
  // «удалить у всех»: своё сообщение, пока стадия не закрыта
  // работник удаляет только своё и пока стадия не сменилась; директор (free) — любое ошибочное сообщение, фото или файл
  const canDel = (m) => (free ? ['text', 'photo', 'file', 'voice'].includes(m.kind) && m.role !== 'system' && !m.lead && /^[0-9a-f]{8}-/.test(String(m.id)) : m.staff_id === uid && m.stage === place.stage && !place.stage_done);
  const askDel = (m) => Alert.alert(tr('Удалить у всех?'), tr('Сообщение исчезнет у всех участников. Вернуть его будет нельзя.'), [
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('Удалить'), style: 'destructive', onPress: async () => {
      try {
        const r = await supabase.rpc(free ? 'place_msg_delete_admin' : 'place_msg_delete', { p_id: m.id });
        if (r.error) throw r.error; if (r.data && r.data.error) throw new Error(r.data.error);
        if (m.path) { try { await supabase.storage.from('photos').remove([m.path]); } catch (e) {} }
        await reload();
      } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    } },
  ]);

  const startRec = async () => {
    try { setRec({ ms: 0 }); await startTalk((ms) => { setRec({ ms }); if (ms >= MAX_REC_MS) finishRec(true); }); }
    catch (e) { setRec(null); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const finishRec = async (send) => {
    const r = await stopTalk().catch(() => null);
    setRec(null);
    if (!send || !r) return;
    if (r.ms < 1000) return Alert.alert(tr('Запись слишком короткая.'));
    await add({ kind: 'voice', uri: r.uri, dur: r.ms / 1000, mime: 'audio/mp4', fname: 'voice.m4a' });
  };

  // сервер + очередь
  const srv = (msgs || []);
  const have = {}; srv.forEach((m) => { if (m.client_id) have[m.client_id] = 1; });
  const items = srv.map((m) => ({ m, kind: 'srv' }));
  pend.filter((x) => !have[x.id]).forEach((x) => items.push({ kind: 'pend', m: { id: x.id, kind: x.kind, body: x.body, fname: x.fname, size_b: x.size, dur_s: x.dur, at: new Date(x.ts).toISOString(), staff_id: uid, by_name: '', err: x.err, reply_to: x.reply || null }, local: x.uri, dead: !!x.dead, q: x }));
  const others = (reads || []).filter((r) => r.staff_id !== uid);
  const seenBy = (m) => others.some((r) => new Date(r.seen_at) >= new Date(m.at));
  // открыть фото: с сервера — галереей (листать и увеличивать), ещё не отправленное — просто картинкой
  const openPhoto = async (v) => {
    if (!v.remote) return setView(v);
    const ph = items.filter((it) => it.kind === 'srv' && isImgMsg(it.m) && it.m.path);
    const list = [];
    await Promise.all(ph.map(async (it, k) => { try { const u = await signed(it.m.path); if (u) list[k] = { url: u, by: it.m.by_name, at: it.m.at, id: it.m.id }; } catch (e) {} }));
    const ok = list.filter(Boolean);
    const at = ok.findIndex((x) => x.id === v.id);
    if (!ok.length || at < 0) return setView(v);
    setView({ list: ok, index: at });
  };
  const byId = {}; (msgs || []).forEach((x) => { byId[x.id] = x; });
  let lastDay = '';
  const rows = [];
  items.forEach((it) => {
    const m = it.m;
    const day = new Date(m.at).toDateString();
    if (day !== lastDay) { lastDay = day; rows.push(<Text key={'d' + day} style={{ alignSelf: 'center', color: C.muted, fontSize: 12.5, fontWeight: '700', paddingVertical: 4 }}>{new Date(m.at).toLocaleDateString(loc(), { day: 'numeric', month: 'long' })}</Text>); }
    if (m.kind === 'sys') { rows.push(<SysRow key={m.id} m={m} />); return; }
    // отвечать можно на то, что уже есть на сервере (не на ещё не отправленное и не на строки без своего номера в ленте)
    const real = /^[0-9a-f]{8}-/.test(String(m.id));
    const canR = canWrite && it.kind === 'srv' && !m.lead;
    const onR = canR ? () => setReply(real ? m : { ...m, virt: true, body: m.qtext || m.body }) : null;
    if (m.kind === 'sticker' && renderSticker) { const n = renderSticker(m); if (n) { rows.push(<SwipeReply key={'s' + m.id} onReply={onR}>{n}</SwipeReply>); return; } }
    if (m.kind === 'sticker') { rows.push(<SwipeReply key={m.id} onReply={onR}><StickerCard m={m} me={m.staff_id === uid} st={stk && stk[m.id] && stk[m.id].st} cat={stk && stk[m.id] && stk[m.id].cat} onOpen={() => setSticker(m)} /></SwipeReply>); return; }
    const me = m.staff_id === uid;
    const state = it.kind === 'pend' ? (it.dead ? 'dead' : 'pending') : me && seenBy(m) ? 'seen' : 'sent';
    rows.push(<SwipeReply key={m.id} onReply={onR}><Bubble m={m} me={me} state={state} local={it.local} quote={m.reply_to ? byId[m.reply_to] || null : null} onOpen={openPhoto} onRetry={() => pqRetry(m.id).then(flush)} onDelete={() => pqRemove(m.id)} onLong={it.kind === 'srv' && canDel(m) ? () => askDel(m) : null} /></SwipeReply>);
  });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={sc} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 12, flexGrow: 1, justifyContent: rows.length ? 'flex-end' : 'center' }}
        onContentSizeChange={() => sc.current && sc.current.scrollToEnd({ animated: false })}>
        {msgs == null ? <Skeleton rows={3} /> : !rows.length ? (
          <View style={{ alignItems: 'center', gap: 4, padding: 20 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Заметок пока нет')}</Text>
            <Muted style={{ textAlign: 'center' }}>{tr('Здесь будут фото, файлы и сообщения по объекту.')}</Muted>
          </View>
        ) : rows}
      </ScrollView>
      {canWrite && replyBar ? replyBar : null}
      {canWrite && !replyBar && reply ? (
        <View style={{ backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="arrow-undo" size={18} color={C.pine} />
          <View style={{ flex: 1, minWidth: 0, borderLeftWidth: 3, borderLeftColor: C.pine, paddingLeft: 8 }}>
            <Text numberOfLines={1} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{tr('Ответ')}{reply.nop ? ' · ' + String(reply.by_name || '') : ' ' + hy(String(reply.by_name || '').split(' ')[0], 'dat')}</Text>
            <Text numberOfLines={1} style={{ color: C.muted, fontSize: 13 }}>{quoteText(reply)}</Text>
          </View>
          <Tap onPress={() => setReply(null)} hitSlop={10} accessibilityLabel={tr('Отмена')}><Icon name="close" size={22} color={C.muted} /></Tap>
        </View>
      ) : null}
      {canWrite ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          {rec ? (
            <>
              <Tap onPress={() => finishRec(false)} accessibilityRole="button" accessibilityLabel={tr('Отмена')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={22} color={C.bad} /></Tap>
              <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: C.bad }} />
                <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{mmss(rec.ms)}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }}>{tr('Запись…')}</Text>
              </View>
              <Tap onPress={() => finishRec(true)} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
            </>
          ) : (
            <>
              <Tap onPress={() => setPlus(true)} accessibilityRole="button" accessibilityLabel={tr('Добавить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}><Icon name="add" size={27} color={C.pine} /></Tap>
              <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
                <TextInput value={text} onChangeText={setText} onWebEnter={send} multiline placeholder={tr('Написать заметку…')} placeholderTextColor={C.muted} style={{ color: C.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
              </View>
              {text.trim() ? (
                <Tap onPress={send} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
              ) : (
                <>
                  {onStickers ? <Tap onPress={onStickers} accessibilityRole="button" accessibilityLabel={tr('Стикеры')} style={{ width: 44, height: 46, alignItems: 'center', justifyContent: 'center' }}><Icon name="m:sticker-emoji" size={26} color={C.pine} /></Tap> : null}
                  <Tap onPress={openCam} accessibilityRole="button" accessibilityLabel={tr('Сфотографировать')} style={{ width: 44, height: 46, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={24} color={C.pine} /></Tap>
                  <Tap onPress={startRec} accessibilityRole="button" accessibilityLabel={tr('Голосовое')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={22} color="#fff" /></Tap>
                </>
              )}
            </>
          )}
        </View>
      ) : (
        <View style={{ padding: 12, backgroundColor: 'rgba(255,255,255,0.7)' }}><Muted style={{ textAlign: 'center' }}>{tr('Писать может только ответственный за объект.')}</Muted></View>
      )}
      <StickerSheet m={sticker} cat={sticker && stk && stk[sticker.id] && stk[sticker.id].cat} onClose={() => setSticker(null)} onChanged={reload} onLead={onLead} />
      <CameraSheet visible={cam} title={tr('Фото работы')} onClose={() => setCam(false)} onShot={onShot} />
      <Modal visible={plus} transparent animationType="slide" onRequestClose={() => setPlus(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setPlus(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22, gap: 4 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(18,58,51,0.2)', marginBottom: 6 }} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            {[{ i3: 'folders', title: tr('Файл, фото'), onPress: pickFile }].concat(extra || []).map((a, i) => (
              <Tap key={i} onPress={() => { setPlus(false); setTimeout(a.onPress, 250); }} accessibilityRole="button" accessibilityLabel={a.title} style={{ flex: 1, minHeight: 100, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 5, padding: 6 }}>
                <Icon3 name={a.i3 || 'doc'} size={42} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{a.title}</Text>
              </Tap>
            ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={!!view} transparent animationType="fade" onRequestClose={() => setView(null)}>
        {view && view.list ? <PhotoGallery view={view} onClose={() => setView(null)} /> : (
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }} onPress={() => setView(null)}>
            {view ? <Image source={{ uri: view.url }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
            {view ? <Text style={{ color: '#fff', textAlign: 'center', paddingTop: 10 }}>{view.by} · {hm(view.at)}</Text> : null}
            <View style={{ position: 'absolute', top: 40, right: 16, width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} color="#fff" /></View>
          </Pressable>
        )}
      </Modal>
    </View>
  );
}
