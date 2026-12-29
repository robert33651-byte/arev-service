// Экран «Мои задачи» для сотрудника: всё, что раньше делал Telegram-бот.
// Подключение: в любом месте приложения  <TasksScreen userId={session.user.id} />
// Язык интерфейса: поменяйте TASKS_LANG ниже ('ru' или 'hy').
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, Pressable, TextInput, ScrollView, Modal, Image, ActivityIndicator, RefreshControl,
  KeyboardAvoidingView, Platform, Alert, AppState, StyleSheet, Linking, BackHandler,
} from 'react-native';
import { SwipeReply } from './NotesFeed';
import { mkQuote, splitQuote, QuoteBox, ReplyStrip } from './quote';
import { supabase, errText } from './supabase';
import { CameraSheet } from './photo';
import { getFix, distM } from './device';
import { C, Bg, Tap, buzz, Icon, emoIcon } from './ui';
import { tr, getLang } from './i18n';
import { FIRM } from './ui3';
import { Icon3 } from './icons3';
import { openFile, openGallery, fileKind } from './FileView';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import {
  myTasks, taskLog, signedUrls, taskSeen, taskReport, taskReportGeo, taskSetPlace, taskPost, taskSelfAdd, uploadTaskPhoto,
  startVoice, stopVoice, uploadVoice, playVoice,
} from './tasks';

export const TASKS_LANG = 'ru';

const TXT = {
  ru: {
    title: 'Мои задачи', add: '＋ Себе', empty: 'Открытых задач нет', loadErr: 'Не удалось загрузить задачи', due: 'Срок', noDue: 'без срока', overdue: 'просрочено',
    with: 'вместе с', waitReview: '⏳ Ожидает проверки менеджера', discOpen: '💬 Обсуждение открыто: ждите ответа менеджера',
    msgHint: 'Напишите сообщение…', send: 'Отправить', photo: 'Фото', voice: 'Голосовое', stop: '⏹ Стоп и отправить', done: '✅ Готово',
    doneTitle: 'Отметить как готовое', note: 'Комментарий (не обязательно)', sendDone: '✅ Отправить менеджеру', cancel: 'Отмена',
    newTitle: 'Новая задача для себя', what: 'Что нужно сделать', deadline: 'Срок', today: 'Сегодня', d1: '1 день', d3: '3 дня', noDl: 'Без срока',
    priority: 'Важность', normal: 'Обычная', important: 'Важно', urgent: 'Срочно', save: 'Добавить', history: 'История', manager: 'Менеджер',
    addPlace: '📍 Добавить место', changePlace: '📍 Изменить место', buy: '🛒 Закупка', placeTitle: 'Место для задачи', myPos: '📡 Моё текущее местоположение', placeSaved: 'Место добавлено', noPlaces: 'В списке пока нет мест',
    route: '🗺 Маршрут', place: 'Место', geoHint: 'Фото на месте сохранится с геолокацией для менеджера', fromPlace: 'м от места', geoErr: 'Отключите подмену местоположения и сфотографируйте снова.', rec: '● Запись', close: 'Закрыть', error: 'Ошибка', opened: '👀 открыто', listen: '▶ Слушать', playing: '⏸ Играет…', photoAdded: 'Фото добавлено', reportSent: 'Отправлено менеджеру',
    selfNote: 'Менеджер увидит, что вы добавили задачу сами', noteLbl: 'Заметка', youLbl: 'Вы',
    ev: { created: 'Задача создана', self_added: 'Добавлена сотрудником', assigned: (b) => tr('Назначено: ') + b, seen: '👀 Открыта', reported: '✅ Сообщено о готовности', confirmed: '✔ Принято менеджером', reopened: '↩ Возвращена в работу', reminder: '⏰ Напоминание', disc_open: '💬 Обсуждение открыто', disc_closed: '✔ Вопрос решён', due_changed: (b) => tr('Срок или важность изменены: ') + b, done_field: '✅ Выполнено на месте', status: (b) => tr('Статус: ') + b, purchase: (b) => tr('🛒 Закупка: ') + b, overdue: (b) => tr('⏰ Просрочено, срок ') + b, place_set: (b) => tr('📍 Место: ') + b },
  },
  hy: {
    title: 'Իմ առաջադրանքները', add: '＋ Ինձ', empty: 'Բաց առաջադրանքներ չկան', loadErr: 'Չհաջողվեց բեռնել առաջադրանքները', due: 'Ժամկետ', noDue: 'առանց ժամկետի', overdue: 'ժամկետանց',
    with: 'հետ', waitReview: '⏳ Սպասում է ղեկավարի ստուգմանը', discOpen: '💬 Քննարկումը բաց է. սպասեք ղեկավարի պատասխանին',
    msgHint: 'Գրեք հաղորդագրություն…', send: 'Ուղարկել', photo: 'Լուսանկար', voice: 'Ձայնային', stop: '⏹ Կանգնեցնել և ուղարկել', done: '✅ Կատարված է',
    doneTitle: 'Նշել որպես կատարված', note: 'Նշում (ոչ պարտադիր)', sendDone: '✅ Ուղարկել ղեկավարին', cancel: 'Չեղարկել',
    newTitle: 'Նոր առաջադրանք ինձ համար', what: 'Ի՞նչ անել', deadline: 'Ժամկետ', today: 'Այսօր', d1: '1 օր', d3: '3 օր', noDl: 'Առանց ժամկետի',
    priority: 'Կարևորություն', normal: 'Սովորական', important: 'Կարևոր', urgent: 'Հրատապ', save: 'Ավելացնել', history: 'Պատմություն', manager: 'Ղեկավար',
    addPlace: '📍 Ավելացնել վայր', changePlace: '📍 Փոխել վայրը', buy: '🛒 Գնում', placeTitle: 'Վայր առաջադրանքի համար', myPos: '📡 Իմ գտնվելու վայրը', placeSaved: 'Վայրը ավելացվեց', noPlaces: 'Վայրերի ցանկը դատարկ է',
    route: '🗺 Երթուղի', place: 'Վայր', geoHint: 'Տեղում արված լուսանկարը կպահվի տեղորոշման տվյալներով՝ ղեկավարի համար', fromPlace: 'մ հեռու վայրից', geoErr: 'Անջատեք կեղծ տեղորոշումը և նորից լուսանկարեք։', rec: '● Ձայնագրություն', close: 'Փակել', error: 'Սխալ', opened: '👀 բացվել է', listen: '▶ Լսել', playing: '⏸ Միացված է…', photoAdded: 'Լուսանկարը ավելացվեց', reportSent: 'Ուղարկվեց ղեկավարին',
    selfNote: 'Ղեկավարը կտեսնի, որ դուք ինքներդ եք ավելացրել', noteLbl: 'Նշում', youLbl: 'Դուք',
    ev: { created: 'Առաջադրանքը ստեղծվեց', self_added: 'Ավելացրել է աշխատակիցը', assigned: (b) => 'Նշանակվեց՝ ' + b, seen: '👀 Բացվեց', reported: '✅ Հայտնել է, որ կատարված է', confirmed: '✔ Ղեկավարն ընդունել է', reopened: '↩ Վերադարձվել է կատարման', reminder: '⏰ Հիշեցում', disc_open: '💬 Քննարկում բացվեց', disc_closed: '✔ Հարցը լուծվեց', due_changed: (b) => 'Ժամկետը կամ կարևորությունը փոխվեց՝ ' + b, done_field: '✅ Կատարվեց տեղում', status: (b) => 'Կարգավիճակ՝ ' + b, purchase: (b) => '🛒 Գնում՝ ' + b, overdue: (b) => '⏰ Ժամկետանց՝ ' + b, place_set: (b) => '📍 Վայր՝ ' + b },
  },
};
// язык берётся из общего переключателя приложения (Профиль)
const L = new Proxy({}, { get: (_, k) => (TXT[getLang()] || TXT.ru)[k] });

const P = {
  bg: 'transparent', card: 'rgba(255,255,255,0.58)', solid: '#ffffff', glass: 'rgba(255,255,255,0.9)', ink: '#10302a', muted: '#3d5550', line: 'rgba(18,58,51,0.14)', pine: (C && C.pine) || '#123a33', sun: (C && C.sun) || '#e9a11b', sunInk: (C && C.sunInk) || '#2e1f00',
  ok: '#2c8a57', okSoft: '#e1f2e8', warn: '#b86d06', warnSoft: '#fbeedb', bad: '#c23d2c', badSoft: '#fbe4e0', info: '#2c67a6', infoSoft: '#e2ecf7', mute: 'rgba(255,255,255,0.5)',
};

const p2 = (n) => String(n).padStart(2, '0');
const fdt = (iso) => { if (!iso) return ''; const d = new Date(iso); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const fday = (s) => { if (!s) return ''; const a = String(s).slice(0, 10).split('-'); return a[2] + '.' + a[1] + '.' + a[0]; };
const ymd = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const plusDays = (n) => ymd(Date.now() + n * 864e5);
const isOver = (t) => t.due && String(t.due).slice(0, 10) < ymd(Date.now());
const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const DAYS = () => Array.from({ length: 5 }, (_, i) => { const d = new Date(Date.now() + i * 864e5); return { key: ymd(d), n: d.getDate(), w: tr(WD[d.getDay()]) }; });
const PRI = new Proxy({}, { get: (_, k) => ({ urgent: [L.urgent, P.bad, P.badSoft], important: [L.important, P.warn, P.warnSoft] })[k] });

function Chip({ text, fg, bg }) {
  return <View style={[st.chip, { backgroundColor: bg }]}><Text style={[st.chipT, { color: fg }]}>{text}</Text></View>;
}
function Btn({ label, onPress, kind, disabled, small }) {
  const k = kind === 'ghost' ? st.btnGhost : kind === 'danger' ? st.btnDanger : kind === 'dark' ? st.btnDark : st.btnPrimary;
  const kt = kind === 'ghost' ? st.btnGhostT : kind === 'danger' ? st.btnDangerT : kind === 'dark' ? st.btnDarkT : st.btnPrimaryT;
  return (
    <Tap onPress={onPress} disabled={disabled} accessibilityRole="button" style={[st.btn, small && st.btnSm, k]}>
      {(() => { const e = emoIcon(label); return e.icon ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name={e.icon} size={small ? 17 : 19} color={StyleSheet.flatten(kt).color} /><Text style={[st.btnT, kt, { flexShrink: 1 }]}>{e.title}</Text></View>
      ) : <Text style={[st.btnT, kt]}>{label}</Text>; })()}
    </Tap>
  );
}

export default function TasksScreen({ userId, embedded, openTaskId, onOpenedTask, places, onPurchase, newForPlace, newForLead, onNewOpened }) {
  const [uid, setUid] = useState(userId || null);
  const [tasks, setTasks] = useState([]);
  const [day, setDay] = useState(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState(null);
  const [log, setLog] = useState([]);
  const [urls, setUrls] = useState({});
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);            // секунды идущей записи
  const [playing, setPlaying] = useState(null);
  const [cam, setCam] = useState(null);                 // 'post' | 'report' | null
  const [doneOpen, setDoneOpen] = useState(false);
  const [doneNote, setDoneNote] = useState('');
  const [donePhoto, setDonePhoto] = useState(null);     // {path, uri}
  const [addOpen, setAddOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [form, setForm] = useState({ title: '', note: '', due: '', priority: 'normal' });
  const [zoom, setZoom] = useState(null);
  const [addPlace, setAddPlace] = useState(null);     // объект для новой задачи себе
  const [addFiles, setAddFiles] = useState([]);       // файлы для новой задачи себе: {uri,name,mime,size}
  const [pickPl, setPickPl] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [rq, setRq] = useState(null);           // сообщение, на которое отвечаем: { by, text }
  const qp = () => (rq ? mkQuote(rq.by, rq.text) : '');
  const [infoOpen, setInfoOpen] = useState(false);
  const [newCl, setNewCl] = useState(null);           // короткая форма нового клиента для задачи себе
  const feedRef = useRef(null);
  const [addLead, setAddLead] = useState(null);       // клиент для новой задачи себе
  const [pickLd, setPickLd] = useState(false);
  const [leads, setLeads] = useState([]);             // клиенты (без цен) для выбора и для подписи в задаче
  useEffect(() => { let on = true; supabase.rpc('leads_board').then((r) => { if (on && !r.error && Array.isArray(r.data)) setLeads(r.data); }, () => {}); return () => { on = false; }; }, []);
  const leadOf = (t) => (t && t.lead_id && !t.place_id ? leads.find((l) => l.id === t.lead_id) || null : null);
  const stopPlay = useRef(null);
  useEffect(() => {
    if (!recording) { setRecSec(0); return undefined; }
    const t0 = Date.now();
    const i = setInterval(() => setRecSec(Math.floor((Date.now() - t0) / 1000)), 250);
    return () => clearInterval(i);
  }, [recording]);
  const openRef = useRef(null);
  openRef.current = openId;

  useEffect(() => { if (!userId) supabase.auth.getSession().then(({ data }) => { if (data && data.session) setUid(data.session.user.id); }); }, [userId]);

  const load = useCallback(async (quiet) => {
    try { setErr(''); const r = await myTasks(); setTasks(r); }
    catch (e) { if (!quiet) setErr(L.loadErr + ': ' + errText(e)); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  const loadLog = useCallback(async (id) => {
    try {
      const rows = await taskLog(id);
      if (openRef.current !== id) return;
      setLog(rows);
      const need = rows.map((x) => x.path).filter(Boolean);
      if (need.length) { const u = await signedUrls(need); setUrls((o) => ({ ...o, ...u })); }
    } catch (e) { /* без связи оставляем прежнюю переписку */ }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => { load(true); if (openRef.current) loadLog(openRef.current); }, 30000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { load(true); if (openRef.current) loadLog(openRef.current); } });
    return () => { clearInterval(t); sub && sub.remove && sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fail = (e) => Alert.alert(L.error, errText(e));
  const savePlace = async (placeId) => {
    if (!openId || busy) return;
    setBusy(true);
    try {
      let fix = null;
      if (!placeId) { fix = await getFix(); if (fix.mocked) { Alert.alert(L.error, L.geoErr); return; } }
      await taskSetPlace(openId, placeId, fix);
      setPlaceOpen(false);
      await load(true); await loadLog(openId);
      Alert.alert(L.placeSaved);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const placeOf = (t) => (places || []).find((p) => p.id === t.place_id) || null;
  const openRoute = (t) => {
    const pl = placeOf(t);
    Linking.openURL(t.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + t.lat + ',' + t.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((pl && pl.name) || t.title)).catch(() => {});
  };
  // открыть задачу по нажатию на уведомление (приходит из главного экрана)
  useEffect(() => { if (openTaskId && !loading) { openTask(openTaskId); if (onOpenedTask) onOpenedTask(); } }, [openTaskId, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!newForPlace) return; const pl = (places || []).find((x) => x.id === newForPlace); if (pl) { setAddPlace(pl); setAddLead(null); setAddOpen(true); } if (onNewOpened) onNewOpened(); }, [newForPlace]);
  useEffect(() => { if (!newForLead) return; setAddLead(newForLead); setAddPlace(null); setAddOpen(true); if (onNewOpened) onNewOpened(); }, [newForLead]); // eslint-disable-line react-hooks/exhaustive-deps
  const task = tasks.find((x) => x.id === openId) || null;
  // менеджер принял задачу, пока она открыта: она пропала из списка, закрываем карточку
  useEffect(() => { if (openId && !loading && !task) { setOpenId(null); openRef.current = null; } }, [openId, loading, task]);
  // кнопка «Назад» на телефоне: сначала закрыть окно отчёта, затем открытую задачу
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (doneOpen) { setDoneOpen(false); return true; }
      if (openId) { setOpenId(null); openRef.current = null; return true; }
      return false;
    });
    return () => h.remove();
  }, [openId, doneOpen]);

  async function openTask(id) {
    setOpenId(id); openRef.current = id; setLog([]); setText(''); setDonePhoto(null); setDoneNote('');
    loadLog(id);
    try {
      await taskSeen(id);   // 👀 фиксируется один раз на сервере
      load(true);
    } catch (e) { /* не критично: повторится при следующем открытии */ }
  }
  function closeTask() {
    if (recording) { setRecording(false); stopVoice().catch(() => {}); }
    if (stopPlay.current) { stopPlay.current(); stopPlay.current = null; setPlaying(null); }
    setOpenId(null); openRef.current = null; load(true);
  }

  // просьба продлить срок: обычное сообщение в чате задания с новой датой; решает директор
  function askMore() {
    if (!task) return;
    const p = (n) => String(n).padStart(2, '0'), t0 = new Date(); t0.setHours(12, 0, 0, 0);
    const base = task.due && new Date(task.due + 'T12:00:00') > t0 ? new Date(task.due + 'T12:00:00') : t0;
    const ask = async (n) => {
      const d = new Date(base.getTime() + n * 864e5), label = p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
      setBusy(true);
      try { await taskPost(openId, 'text', tr('Прошу продлить срок до') + ' ' + label + '.', null); await loadLog(openId); load(true); Alert.alert(tr('Просьба отправлена'), tr('Напишите ниже причину — так решение придёт быстрее.')); }
      catch (e) { fail(e); } finally { setBusy(false); }
    };
    Alert.alert(tr('На сколько продлить?'), String(task.title || ''), [{ text: '+ 1 ' + tr('день'), onPress: () => ask(1) }, { text: '+ 3 ' + tr('дня'), onPress: () => ask(3) }, { text: '+ 7 ' + tr('дней'), onPress: () => ask(7) }], { cancelable: true });
  }
  async function sendText() {
    const body = text.trim(); if (!body || busy) return;
    setBusy(true);
    try { await taskPost(openId, 'text', qp() + body, null); setText(''); setRq(null); await loadLog(openId); load(true); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function onShot(uri) {
    const purpose = cam; setCam(null);
    setBusy(true);
    try {
      let fix = null;
      if (purpose === 'report' && task && (task.place_id || task.lat != null)) {
        fix = await getFix();
        if (fix.mocked) { Alert.alert(L.error, L.geoErr); return; }
      }
      const path = await uploadTaskPhoto(uri, uid);
      if (purpose === 'report') { setDonePhoto({ path, uri, fix, dist: fix && task.lat != null ? distM(fix, { lat: task.lat, lng: task.lng }) : null }); }
      else { await taskPost(openId, 'photo', (qp() + text.trim()) || null, path); setText(''); setRq(null); await loadLog(openId); load(true); }
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  // 📎 файл к заданию (любой формат до 25 МБ): картинка уходит как фото, остальное — как файл с именем
  async function pickFile() {
    if (busy) return;
    try {
      const d = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: false, copyToCacheDirectory: true });
      if (d.canceled || !d.assets || !d.assets[0]) return;
      const a = d.assets[0];
      if (a.size && a.size > 25 * 1024 * 1024) { Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ')); return; }
      setBusy(true);
      const m = /\.([a-z0-9]{1,5})$/i.exec(a.name || ''); const ext = m ? m[1].toLowerCase() : 'bin';
      const b64 = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
      const path = uid + '/task-' + Date.now() + '.' + ext;
      const up = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: a.mimeType || 'application/octet-stream', upsert: false });
      if (up.error) throw up.error;
      const r = await supabase.rpc('task_post_file', { p_id: openId, p_path: path, p_name: a.name || ('file.' + ext), p_body: text.trim() || null });
      if (r.error) throw r.error; if (r.data && r.data.error) throw new Error(r.data.error);
      setText(''); await loadLog(openId); load(true);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function toggleVoice() {
    if (busy && !recording) return;
    if (!recording) {
      try { await startVoice(); setRecording(true); } catch (e) { fail(e); }
      return;
    }
    setRecording(false); setBusy(true);
    try {
      const rec = await stopVoice();
      if (!rec) return;
      const path = await uploadVoice(rec.uri, uid);
      await taskPost(openId, 'voice', (qp() + text.trim()) || null, path); setText(''); setRq(null);
      await loadLog(openId); load(true);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function play(path) {
    const url = urls[path]; if (!url) return;
    if (stopPlay.current) { stopPlay.current(); stopPlay.current = null; }
    if (playing === path) { setPlaying(null); return; }
    try { setPlaying(path); stopPlay.current = await playVoice(url, () => setPlaying(null)); } catch (e) { setPlaying(null); fail(e); }
  }
  async function submitDone() {
    if (busy) return;
    setBusy(true);
    try {
      if (donePhoto && donePhoto.fix) await taskReportGeo(openId, donePhoto.path, donePhoto.fix, doneNote.trim() || null);
      else await taskReport(openId, donePhoto ? donePhoto.path : null, doneNote.trim() || null);
      setDoneOpen(false); setDonePhoto(null); setDoneNote('');
      await load(true); await loadLog(openId);
      Alert.alert(L.reportSent);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function submitAdd() {
    const title = form.title.trim(); if (!title || busy || !(addPlace || addLead)) return;
    setBusy(true);
    try {
      const made = await taskSelfAdd(title, form.note.trim() || null, form.due || null, form.priority, addPlace ? addPlace.id : null, addLead ? addLead.id : null);
      if (made && made.error) throw new Error(made.error);
      const nid = made && made.id; let warn = '';
      if (nid) {
        for (const f of addFiles) {
          try {
            const m = /\.([a-z0-9]{1,5})$/i.exec(f.name || ''); const ext = m ? m[1].toLowerCase() : 'bin';
            const b64 = await FileSystem.readAsStringAsync(f.uri, { encoding: FileSystem.EncodingType.Base64 });
            const path = uid + '/task-' + Date.now() + '-' + Math.floor(Math.random() * 1000) + '.' + ext;
            const up = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: f.mime || 'application/octet-stream', upsert: false });
            if (up.error) throw up.error;
            const r = await supabase.rpc('task_post_file', { p_id: nid, p_path: path, p_name: f.name || ('file.' + ext), p_body: null });
            if (r.error) throw r.error; if (r.data && r.data.error) throw new Error(r.data.error);
          } catch (e) { warn = errText(e); }
        }
      }
      setAddOpen(false); setForm({ title: '', note: '', due: '', priority: 'normal' }); setAddPlace(null); setAddLead(null); setAddFiles([]); setNewCl(null); await load(true);
      if (warn) Alert.alert(L.error, warn);
      if (nid) openTask(nid);   // созданная задача открывается как обычная
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function makeClient() {
    if (busy || !newCl || !newCl.name.trim() || !newCl.firm) return;
    setBusy(true);
    try {
      const r = await supabase.rpc('lead_new_worker', { p_client: newCl.name.trim(), p_phone: newCl.phone.trim() || null, p_address: null, p_lat: null, p_lng: null, p_note: null, p_firm: newCl.firm, p_kind: null, p_need: null });
      if (r.error) throw r.error;
      if (r.data && r.data.error) throw new Error(r.data.error === 'DUPLICATE' ? tr('Такой клиент уже есть. Выберите его из списка.') : r.data.error);
      const lead = { id: r.data.id, client_name: newCl.name.trim() };
      setLeads((cur) => [lead].concat(cur)); setAddLead(lead); setAddPlace(null); setNewCl(null);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function addPickFile() {
    if (busy) return;
    try {
      const d = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (d.canceled || !d.assets || !d.assets.length) return;
      const ok = []; let big = false;
      d.assets.forEach((a) => { if (a.size && a.size > 25 * 1024 * 1024) big = true; else ok.push({ uri: a.uri, name: a.name, mime: a.mimeType, size: a.size }); });
      if (big) Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ'));
      setAddFiles((cur) => cur.concat(ok).slice(0, 10));
    } catch (e) { fail(e); }
  }

  const mine1 = task && uid && task.staff_id === uid;
  const partner = task ? (mine1 ? task.name2 : task.name1) : '';
  const seen = task ? (mine1 ? task.seen_at : task.seen2_at) : null;

  // полоска дней: выбранный день + просроченные всегда сверху
  const today = ymd(Date.now());
  const overdue = tasks.filter((x) => isOver(x) && x.status === 'new');
  // задача видна на каждом дне от дня получения до дня срока; без срока — только во «Все»
  const fromOf = (x) => (x.created_at ? ymd(new Date(x.created_at)) : today);
  const onDay = (x, k) => !!x.due && fromOf(x) <= k && k <= String(x.due).slice(0, 10);
  const ofDay = tasks.filter((x) => !overdue.includes(x) && onDay(x, day));
  const nOver = day === 'all' ? 0 : overdue.length;
  const shown = day === 'all' ? tasks : overdue.concat(ofDay);

  return (
    <View style={st.root}>
      <View style={st.head}>
        {embedded ? <View style={{ flex: 1 }} /> : <Text style={st.h1}>{L.title}{tasks.length ? ' · ' + tasks.length : ''}</Text>}
        <Btn label={L.add} small onPress={() => setAddOpen(true)} />
      </View>
      <View style={st.days}>
        <Tap onPress={() => setDay('all')} accessibilityRole="button" style={[st.day, day === 'all' && st.dayOn]}>
          <Text style={[st.dayN, { fontSize: 13 }, day === 'all' && { color: '#fff' }]}>{tr('Все')}</Text>
          <Text style={[st.dayW, day === 'all' && { color: '#fff' }]}>{tasks.length}</Text>
        </Tap>
        {DAYS().map((d) => {
          const on = day === d.key; const n = tasks.filter((x) => !overdue.includes(x) && onDay(x, d.key)).length;
          const late = d.key === today && overdue.length > 0;
          // цвет самого дня: красноватый — есть просроченное, жёлтый — есть дела
          const tint = on ? null : late ? { backgroundColor: P.badSoft, borderColor: P.badSoft } : n ? { backgroundColor: P.warnSoft, borderColor: P.warnSoft } : null;
          const fg = on ? '#fff' : late ? P.bad : n ? P.warn : null;
          return (
            <Tap key={d.key} onPress={() => setDay(d.key)} accessibilityRole="button" accessibilityLabel={d.n + ' ' + d.w + (n ? ', ' + n : '')} style={[st.day, tint, on && st.dayOn]}>
              <Text style={[st.dayN, fg && { color: fg }]}>{d.n}</Text>
              <Text style={[st.dayW, fg && { color: fg }]}>{d.w}</Text>
            </Tap>
          );
        })}
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={P.pine} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
          {!!err && <View style={[st.flag, { backgroundColor: P.badSoft }]}><Text style={{ color: P.bad }}>{err}</Text></View>}
          {!shown.length && !err && <Text style={st.empty}>{tasks.length ? tr('На этот день задач нет') : L.empty}</Text>}
          {shown.map((t, i) => {
            const m1 = uid && t.staff_id === uid; const pr = PRI[t.priority]; const other = m1 ? t.name2 : t.name1; const sn = m1 ? t.seen_at : t.seen2_at;
            const tab = isOver(t) && t.status === 'new' ? [L.overdue, P.bad, '#fff'] : t.status === 'report' ? [tr('На проверке'), P.ok, '#fff'] : !sn && t.status === 'new' ? [tr('Новая'), P.pine, '#fff'] : [tr('В работе'), P.sun, P.sunInk];
            const capT = day !== 'all' && i === 0 && nOver ? tr('Просрочено · видно в любой день') : day !== 'all' && i === nOver ? (day === today ? tr('Сегодня') : fday(day)) : null;
            return (
              <View key={t.id}>
              {capT ? <Text style={st.capT}>{capT}</Text> : null}
              <View style={{ flexDirection: 'row' }}><Text style={[st.tab, { backgroundColor: tab[1], color: tab[2] }]}>{tab[0]}</Text></View>
              <Pressable onPress={() => { buzz(); openTask(t.id); }} accessibilityRole="button" accessibilityLabel={t.title} style={[st.card, { borderTopLeftRadius: 0 }]}>
                <Text style={st.cardT}>{t.title}</Text>
                {!!placeOf(t) && <Text style={st.muted} numberOfLines={1}>{placeOf(t).name}</Text>}
                {!!leadOf(t) && <Text style={st.muted} numberOfLines={1}>{leadOf(t).client_name}</Text>}
                {t.due ? (() => { const a = new Date(fromOf(t)).getTime(), b = new Date(String(t.due).slice(0, 10)).getTime() + 864e5, k = Math.max(0.06, Math.min(1, (Date.now() - a) / Math.max(1, b - a))); const col = isOver(t) ? P.bad : t.priority === 'urgent' || t.priority === 'important' ? P.warn : P.sun; return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: P.ink }}>{fday(fromOf(t)).slice(0, 5)}</Text>
                    <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: P.line, overflow: 'hidden' }}><View style={{ width: (k * 100) + '%', height: 6, borderRadius: 3, backgroundColor: col }} /></View>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: isOver(t) ? P.bad : P.ink }}>{fday(t.due).slice(0, 5)}</Text>
                  </View>); })() : null}
                <View style={st.row}>
                  {!!t.project && <Chip text={t.project} fg={P.ink} bg={P.line} />}
                  {pr && <Chip text={pr[0]} fg={pr[1]} bg={pr[2]} />}
                  {t.status === 'report' && <Chip text={L.waitReview} fg={P.warn} bg={P.warnSoft} />}
                  {t.disc_status === 'open' && <Chip text="💬" fg={P.bad} bg={P.badSoft} />}
                  {!sn && t.status === 'new' && <Chip text="NEW" fg={P.info} bg={P.infoSoft} />}
                </View>
                <Text style={[st.muted, isOver(t) && { color: P.bad, fontWeight: '700' }]}>
                  {L.due}: {t.due ? fday(t.due) + (isOver(t) ? ' · ' + L.overdue : '') : L.noDue}{other ? '  ·  ' + L.with + ' ' + other : ''}
                </Text>
              </Pressable>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* ----- карточка задачи: тот же вид, что у «Заметок» объекта ----- */}
      <Modal visible={!!task} animationType="slide" onRequestClose={closeTask}>
        {task && (
          <KeyboardAvoidingView style={st.mroot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Bg />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#fff', paddingHorizontal: 4, paddingTop: 10, paddingBottom: 6 }}>
              <Tap onPress={closeTask} accessibilityRole="button" accessibilityLabel={L.close} style={st.hib}><Icon name="chevron-back" size={26} color={P.ink} /></Tap>
              <View style={{ width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: '#eef3f0' }}><Icon3 name="tasks" size={42} /></View>
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text numberOfLines={1} style={{ color: P.ink, fontWeight: '800', fontSize: 16.5 }}>{task.title}</Text>
                <Text numberOfLines={1} style={{ color: P.muted, fontSize: 12.5 }}>{[placeOf(task) ? placeOf(task).name : leadOf(task) ? leadOf(task).client_name : '', partner ? L.with + ' ' + partner : ''].filter(Boolean).join(' · ') || (task.self_added || task.by_self ? tr('добавлено мной') : tr('от руководителя'))}</Text>
              </View>
              {(task.place_id || task.lat != null) ? <Tap onPress={() => openRoute(task)} accessibilityRole="button" accessibilityLabel={L.route} style={st.hib}><Icon name="location" size={22} color={P.pine} /></Tap> : null}
              <Tap onPress={() => setInfoOpen(true)} accessibilityRole="button" accessibilityLabel={L.history} style={st.hib}><Icon name="information-circle-outline" size={24} color={P.pine} /></Tap>
            </View>
            <View style={{ backgroundColor: '#fff', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: P.line }}>
              <View style={[st.row, { alignItems: 'center' }]}>
                {PRI[task.priority] && <Chip text={PRI[task.priority][0]} fg={PRI[task.priority][1]} bg={PRI[task.priority][2]} />}
                <Chip text={task.due ? L.due + ' ' + fday(task.due).slice(0, 5) : L.noDue} fg={isOver(task) ? P.bad : P.ink} bg={isOver(task) ? P.badSoft : P.line} />
                {task.status === 'new' ? <Tap onPress={askMore} accessibilityRole="button" accessibilityLabel={tr('Продлить срок')} style={{ minHeight: 30, justifyContent: 'center' }}><Chip text={tr('Продлить срок')} fg="#2c67a6" bg="#e3edf7" /></Tap> : null}
                {!!task.project && <Chip text={task.project} fg={P.ink} bg={P.line} />}
                {task.money ? <Chip text={Math.round(task.money).toLocaleString('ru-RU') + ' ֏'} fg={P.ok} bg={P.okSoft} /> : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, color: task.status === 'report' ? P.warn : task.disc_status === 'open' ? P.bad : P.ink, fontWeight: '800', fontSize: 14.5 }}>{task.status === 'report' ? L.waitReview : task.disc_status === 'open' ? L.discOpen : isOver(task) ? L.overdue : tr('В работе')}</Text>
                {task.status === 'new' ? <Tap onPress={() => setDoneOpen(true)} accessibilityRole="button" accessibilityLabel={L.done} style={{ minHeight: 42, paddingHorizontal: 16, borderRadius: 21, backgroundColor: P.pine, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="checkmark" size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '800', fontSize: 14.5 }}>{emoIcon(L.done).title}</Text></Tap> : null}
              </View>
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }} ref={feedRef} onContentSizeChange={() => { try { feedRef.current && feedRef.current.scrollToEnd({ animated: false }); } catch (e) {} }}>
              {!!task.note && <View style={[st.bubble, st.bubbleOther]}><Text style={st.ink}>{task.note}</Text></View>}
              {log.filter((l) => l.kind !== 'event').map((l) => <SwipeReply key={l.id} onReply={() => setRq({ by: uid && l.actor_id === uid ? L.youLbl : (l.actor_role === 'admin' ? L.manager : l.actor_name), text: splitQuote(l.body).text || (l.kind === 'voice' ? L.voice : l.kind === 'photo' ? L.photo : tr('Файл')) })}><LogRow l={l} mine={uid && l.actor_id === uid} urls={urls} playing={playing} onPlay={play} onZoom={(u) => { const list = log.filter((x) => x.path && (x.kind === 'photo' || (x.kind === 'file' && fileKind(x.code || x.path) === 'image')) && urls[x.path]).map((x) => ({ url: urls[x.path], by: x.actor_name, at: x.at })); const i = list.findIndex((x) => x.url === u); if (i >= 0) openGallery(list, i); else setZoom(u); }} /></SwipeReply>)}
              {busy && <ActivityIndicator color={P.pine} />}
            </ScrollView>
            {rq ? <ReplyStrip by={rq.by} text={rq.text} onClose={() => setRq(null)} /> : null}
            <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              {recording ? (
                <>
                  <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }} accessibilityLiveRegion="polite">
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: P.bad }} />
                    <Text style={{ color: P.bad, fontWeight: '800', fontSize: 16 }}>{L.rec} {Math.floor(recSec / 60)}:{p2(recSec % 60)}</Text>
                  </View>
                  <Tap onPress={toggleVoice} accessibilityRole="button" accessibilityLabel={L.stop} style={[st.hib2, { backgroundColor: P.pine }]}><Icon name="send" size={20} color="#fff" /></Tap>
                </>
              ) : (
                <>
                  <Tap onPress={() => setPlusOpen(true)} accessibilityRole="button" accessibilityLabel={tr('Добавить')} style={[st.hib2, { backgroundColor: 'rgba(18,58,51,0.09)' }]}><Icon name="add" size={27} color={P.pine} /></Tap>
                  <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
                    <TextInput value={text} onChangeText={setText} onWebEnter={() => { if (text.trim() && !busy) sendText(); }} multiline placeholder={L.msgHint} placeholderTextColor={P.muted} accessibilityLabel={L.msgHint} style={{ color: P.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
                  </View>
                  {text.trim() ? (
                    <Tap onPress={sendText} disabled={busy} accessibilityRole="button" accessibilityLabel={L.send} style={[st.hib2, { backgroundColor: P.pine }]}><Icon name="send" size={20} color="#fff" /></Tap>
                  ) : (
                    <>
                      <Tap onPress={() => setCam('post')} disabled={busy} accessibilityRole="button" accessibilityLabel={L.photo} style={{ width: 44, height: 46, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={24} color={P.pine} /></Tap>
                      <Tap onPress={toggleVoice} disabled={busy} accessibilityRole="button" accessibilityLabel={L.voice} style={[st.hib2, { backgroundColor: P.pine }]}><Icon name="mic" size={22} color="#fff" /></Tap>
                    </>
                  )}
                </>
              )}
            </View>
            <Modal visible={infoOpen} transparent animationType="slide" onRequestClose={() => setInfoOpen(false)}>
              <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setInfoOpen(false)}>
                <Pressable onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 22, gap: 8, maxHeight: '70%' }}>
                  <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(18,58,51,0.2)' }} />
                  <Text style={st.h2}>{L.history}</Text>
                  <ScrollView>
                    {log.filter((l) => l.kind === 'event').map((l) => { const f = L.ev[l.code]; const label = typeof f === 'function' ? f(l.body || '') : (f || l.code || ''); return (
                      <View key={l.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: P.line }}>
                        <Text style={{ width: 86, color: P.muted, fontSize: 12.5 }}>{fdt(l.at)}</Text>
                        <Text style={{ flex: 1, color: P.ink, fontSize: 14 }}>{label}{l.actor_role !== 'system' && l.code !== 'created' ? ' · ' + l.actor_name : ''}</Text>
                      </View>); })}
                    {!!seen && <Text style={{ color: P.ok, fontSize: 13, paddingTop: 8 }}>{L.opened + ' ' + fdt(seen)}</Text>}
                  </ScrollView>
                </Pressable>
              </Pressable>
            </Modal>
            <Modal visible={plusOpen} transparent animationType="slide" onRequestClose={() => setPlusOpen(false)}>
              <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setPlusOpen(false)}>
                <Pressable onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22, gap: 10 }}>
                  <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(18,58,51,0.2)' }} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[['folders', tr('Файл, фото'), () => { setPlusOpen(false); pickFile(); }],
                      task.status === 'new' ? ['calendar', tr('Продлить срок'), () => { setPlusOpen(false); askMore(); }] : null,
                      onPurchase ? ['cart', L.buy, () => { const id = task.id; setPlusOpen(false); closeTask(); onPurchase(id); }] : null,
                      ['pin', task.place_id || task.lat != null ? L.changePlace : L.addPlace, () => { setPlusOpen(false); setPlaceOpen(true); }]].filter(Boolean).map(([ic3, t, fn]) => (
                      <Tap key={ic3} onPress={fn} accessibilityRole="button" accessibilityLabel={emoIcon(t).title} style={{ flex: 1, minHeight: 96, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 5, padding: 6 }}>
                        <Icon3 name={ic3} size={40} />
                        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: P.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{emoIcon(t).title}</Text>
                      </Tap>))}
                  </View>
                </Pressable>
              </Pressable>
            </Modal>
          </KeyboardAvoidingView>
        )}
      </Modal>

      {/* ----- место для задачи ----- */}
      <Modal visible={placeOpen} transparent animationType="fade" onRequestClose={() => setPlaceOpen(false)}>
        <View style={st.scrim}><View style={[st.sheet, { maxHeight: '80%' }]}>
          <Text style={st.h2}>{L.placeTitle}</Text>
          <Btn label={L.myPos} kind="dark" onPress={() => savePlace(null)} disabled={busy} />
          <ScrollView style={{ maxHeight: 320 }}>
            {(places || []).length === 0 && <Text style={st.muted}>{L.noPlaces}</Text>}
            {(places || []).map((p) => (
              <Pressable key={p.id} onPress={() => savePlace(p.id)} accessibilityRole="button" style={[st.seg, { marginBottom: 6 }]}><Text style={st.segT}>📍 {p.name}</Text></Pressable>
            ))}
          </ScrollView>
          <Btn label={L.cancel} kind="ghost" onPress={() => setPlaceOpen(false)} />
        </View></View>
      </Modal>

      {/* ----- «Готово» ----- */}
      <Modal visible={doneOpen} transparent animationType="fade" onRequestClose={() => setDoneOpen(false)}>
        <View style={st.scrim}><View style={st.sheet}>
          <Text style={st.h2}>{L.doneTitle}</Text>
          <TextInput style={st.input} value={doneNote} onChangeText={setDoneNote} placeholder={L.note} multiline accessibilityLabel={L.note} />
          <View style={st.row}>
            <Btn label={'📷 ' + L.photo} small kind="ghost" onPress={() => setCam('report')} disabled={busy} />
            {donePhoto && <Image source={{ uri: donePhoto.uri }} style={st.thumb} accessibilityLabel={L.photoAdded} />}
          </View>
          {task && (task.place_id || task.lat != null) && <Text style={st.muted}>📍 {L.geoHint}{donePhoto && donePhoto.dist != null ? ' · ' + donePhoto.dist + ' ' + L.fromPlace : ''}</Text>}
          <Btn label={L.sendDone} onPress={submitDone} disabled={busy} />
          <Btn label={L.cancel} kind="ghost" onPress={() => setDoneOpen(false)} />
        </View></View>
      </Modal>

      {/* ----- задача себе: как чат; сначала объект или клиент (обязательно), потом текст ----- */}
      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <KeyboardAvoidingView style={st.mroot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Bg />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#fff', paddingHorizontal: 4, paddingTop: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: P.line }}>
            <Tap onPress={() => setAddOpen(false)} accessibilityRole="button" accessibilityLabel={L.close} style={st.hib}><Icon name="chevron-back" size={26} color={P.ink} /></Tap>
            <View style={{ width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: '#eef3f0' }}><Icon3 name={addLead ? 'client' : addPlace ? 'house' : 'tasks'} size={42} /></View>
            <Tap onPress={() => { if (addPlace || addLead) { setAddPlace(null); setAddLead(null); } }} accessibilityRole="button" style={{ flex: 1, marginLeft: 8, minHeight: 44, justifyContent: 'center' }}>
              <Text numberOfLines={1} style={{ color: P.ink, fontWeight: '800', fontSize: 16.5 }}>{addPlace ? addPlace.name : addLead ? (addLead.client_name || '—') : L.newTitle}</Text>
              <Text numberOfLines={1} style={{ color: P.muted, fontSize: 12.5 }}>{addPlace || addLead ? tr('Нажмите, чтобы выбрать другое') : tr('Сначала выберите объект или клиента')}</Text>
            </Tap>
          </View>
          {!(addPlace || addLead) ? (
            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {[['house', tr('Выбрать объект'), () => setPickPl(true)], ['client', tr('Выбрать клиента'), () => setPickLd(true)], ['o_newclient', tr('Новый клиент'), () => setNewCl(newCl ? null : { name: '', phone: '', firm: '' })]].map(([ic3, t, fn]) => (
                  <Tap key={ic3} onPress={fn} accessibilityRole="button" accessibilityLabel={t} style={{ flex: 1, minHeight: 108, borderRadius: 22, backgroundColor: ic3 === 'o_newclient' && newCl ? P.warnSoft : '#fff', borderWidth: 1, borderColor: P.glass, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 }}>
                    <Icon3 name={ic3} size={44} />
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: P.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{t}</Text>
                  </Tap>))}
              </View>
              {newCl ? (
                <View style={[st.sheet, { borderRadius: 22 }]}>
                  <TextInput style={st.input} value={newCl.name} onChangeText={(v) => setNewCl({ ...newCl, name: v })} placeholder={tr('Имя клиента')} placeholderTextColor={P.muted} accessibilityLabel={tr('Имя клиента')} />
                  <TextInput style={st.input} value={newCl.phone} onChangeText={(v) => setNewCl({ ...newCl, phone: v })} placeholder={tr('Телефон')} placeholderTextColor={P.muted} keyboardType="phone-pad" accessibilityLabel={tr('Телефон')} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[['ae', FIRM.ae.name], ['eb', 'EnergoBuild']].map(([k, t]) => (
                      <Pressable key={k} onPress={() => setNewCl({ ...newCl, firm: k })} accessibilityRole="radio" accessibilityState={{ selected: newCl.firm === k }} style={[st.seg, { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' }, newCl.firm === k && st.segOn]}><Text style={[st.segT, newCl.firm === k && { color: P.sunInk, fontWeight: '700' }]}>{t}</Text></Pressable>))}
                  </View>
                  <Btn label={tr('Создать клиента')} onPress={makeClient} disabled={!newCl.name.trim() || !newCl.firm || busy} />
                </View>
              ) : null}
              {busy && <ActivityIndicator color={P.pine} />}
            </ScrollView>
          ) : (
            <>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }} keyboardShouldPersistTaps="handled">
                <Text style={{ alignSelf: 'center', color: P.muted, fontSize: 12.5, backgroundColor: 'rgba(18,58,51,0.09)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, overflow: 'hidden', textAlign: 'center' }}>{L.selfNote}</Text>
                {addFiles.map((f, i) => (
                  <View key={i} style={[st.bubble, st.bubbleMine, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                    <Icon name="document-attach" size={18} color={P.pine} />
                    <Text style={[st.ink, { flexShrink: 1 }]} numberOfLines={1}>{f.name}</Text>
                    <Pressable onPress={() => setAddFiles((cur) => cur.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={L.cancel} hitSlop={10}><Icon name="close-circle" size={20} color={P.bad} /></Pressable>
                  </View>))}
                {busy && <ActivityIndicator color={P.pine} />}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 6 }}>
                <Pressable onPress={() => { const o = ['', plusDays(0), plusDays(1), plusDays(3)]; setForm({ ...form, due: o[(o.indexOf(form.due) + 1) % o.length] }); }} accessibilityRole="button" style={[st.seg, { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff' }]}>
                  <Icon name="calendar" size={16} color={P.pine} /><Text style={st.segT} numberOfLines={1}>{form.due === '' ? L.noDl : form.due === plusDays(0) ? L.today : fday(form.due).slice(0, 5)}</Text>
                </Pressable>
                <Pressable onPress={() => { const o = ['normal', 'important', 'urgent']; setForm({ ...form, priority: o[(o.indexOf(form.priority) + 1) % 3] }); }} accessibilityRole="button" style={[st.seg, { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: form.priority === 'urgent' ? P.badSoft : form.priority === 'important' ? P.warnSoft : '#fff' }]}>
                  <Icon name="flag" size={16} color={form.priority === 'urgent' ? P.bad : form.priority === 'important' ? P.warn : P.pine} /><Text style={st.segT} numberOfLines={1}>{form.priority === 'urgent' ? L.urgent : form.priority === 'important' ? L.important : L.normal}</Text>
                </Pressable>
              </View>
              <View style={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <Tap onPress={addPickFile} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Прикрепить файл')} style={[st.hib2, { backgroundColor: 'rgba(18,58,51,0.09)' }]}><Icon name="add" size={27} color={P.pine} /></Tap>
                <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
                  <TextInput value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} multiline autoFocus placeholder={L.what} placeholderTextColor={P.muted} accessibilityLabel={L.what} style={{ color: P.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
                </View>
                <Tap onPress={submitAdd} disabled={!form.title.trim() || busy} accessibilityRole="button" accessibilityLabel={L.save} style={[st.hib2, { backgroundColor: P.pine, opacity: form.title.trim() ? 1 : 0.4 }]}><Icon name="send" size={20} color="#fff" /></Tap>
              </View>
            </>
          )}
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={pickPl} transparent animationType="fade" onRequestClose={() => setPickPl(false)}>
        <View style={st.scrim}><View style={[st.sheet, { maxHeight: '80%' }]}>
          <Text style={st.h2}>{L.placeTitle}</Text>
          <ScrollView style={{ maxHeight: 360 }}>
            {(places || []).length === 0 && <Text style={st.muted}>{L.noPlaces}</Text>}
            {(places || []).map((p) => (
              <Pressable key={p.id} onPress={() => { setAddPlace(p); setAddLead(null); setPickPl(false); }} accessibilityRole="button" style={[st.seg, { marginBottom: 6 }]}><Text style={st.segT}>📍 {p.name}</Text></Pressable>
            ))}
          </ScrollView>
          <Btn label={L.cancel} kind="ghost" onPress={() => setPickPl(false)} />
        </View></View>
      </Modal>

      <Modal visible={pickLd} transparent animationType="fade" onRequestClose={() => setPickLd(false)}>
        <View style={st.scrim}><View style={[st.sheet, { maxHeight: '80%' }]}>
          <Text style={st.h2}>{tr('Клиент')}</Text>
          <ScrollView style={{ maxHeight: 360 }}>
            {leads.length === 0 && <Text style={st.muted}>{tr('Клиентов пока нет')}</Text>}
            {leads.map((l) => (
              <Pressable key={l.id} onPress={() => { setAddLead(l); setAddPlace(null); setPickLd(false); }} accessibilityRole="button" style={[st.seg, { marginBottom: 6 }]}><Text style={st.segT} numberOfLines={2}>👤 {l.client_name || '—'}{l.address ? ' · ' + l.address : ''}</Text></Pressable>
            ))}
          </ScrollView>
          <Btn label={L.cancel} kind="ghost" onPress={() => setPickLd(false)} />
        </View></View>
      </Modal>

      <Modal visible={!!zoom} transparent animationType="fade" onRequestClose={() => setZoom(null)}>
        <Pressable style={[st.scrim, { backgroundColor: '#000' }]} onPress={() => setZoom(null)} accessibilityLabel={L.close}>
          {!!zoom && <Image source={{ uri: zoom }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />}
        </Pressable>
      </Modal>

      <CameraSheet visible={!!cam} title={L.photo} onClose={() => setCam(null)} onShot={onShot} />
    </View>
  );
}

function LogRow({ l, mine, urls, playing, onPlay, onZoom }) {
  if (l.kind === 'event') {
    const f = L.ev[l.code];
    const label = typeof f === 'function' ? f(l.body || '') : (f || l.code || '');
    return <Text style={st.event}>{fdt(l.at)} · {label}{l.actor_role !== 'system' && l.code !== 'created' ? ' · ' + l.actor_name : ''}</Text>;
  }
  const who = mine ? L.youLbl : (l.actor_role === 'admin' ? L.manager : l.actor_name);
  const url = l.path ? urls[l.path] : null;
  const tq = splitQuote(l.body);
  return (
    <View style={[st.bubble, mine ? st.bubbleMine : st.bubbleOther]}>
      <Text style={st.bubbleWho}>{who} · {fdt(l.at)}</Text>
      {tq.q ? <QuoteBox q={tq.q} /> : null}
      {l.kind === 'voice' && (
        <Pressable onPress={() => onPlay(l.path)} disabled={!url} accessibilityRole="button" accessibilityLabel={L.listen} style={st.play}>
          <Text style={st.playT}>{playing === l.path ? L.playing : L.listen}</Text>
        </Pressable>
      )}
      {l.kind === 'photo' && (url
        ? <Pressable onPress={() => onZoom(url)} accessibilityRole="imagebutton" accessibilityLabel={L.photo}><Image source={{ uri: url }} style={st.photo} /></Pressable>
        : <ActivityIndicator color={P.pine} />)}
      {l.kind === 'file' && fileKind(l.code || l.path) === 'image' && (url
        ? <Pressable onPress={() => onZoom(url)} accessibilityRole="imagebutton" accessibilityLabel={L.photo}><Image source={{ uri: url }} style={st.photo} /></Pressable>
        : <ActivityIndicator color={P.pine} />)}
      {l.kind === 'file' && fileKind(l.code || l.path) !== 'image' && (
        <Pressable onPress={() => url && openFile({ url, name: l.code || l.path, title: l.code })} disabled={!url} accessibilityRole="button" style={st.play}>
          <Text style={st.playT} numberOfLines={2}>{'📎 ' + (l.code || tr('Файл'))}</Text>
        </Pressable>
      )}
      {!!tq.text && <Text style={st.ink}>{tq.text}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: P.bg },
  hib: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hib2: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  mroot: { flex: 1, backgroundColor: '#c2d2ca' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  days: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingBottom: 4 },
  day: { flex: 1, height: 68, borderRadius: 34, backgroundColor: P.card, borderWidth: 1, borderColor: P.glass, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: P.pine, borderColor: P.pine, height: 78, borderRadius: 39 },
  dayN: { fontSize: 18, fontWeight: '800', color: P.ink },
  dayW: { fontSize: 11.5, fontWeight: '600', color: P.muted },
  dayDot: { position: 'absolute', bottom: 7, width: 6, height: 6, borderRadius: 3, backgroundColor: P.pine },
  tab: { fontSize: 11.5, fontWeight: '700', paddingHorizontal: 12, paddingTop: 5, paddingBottom: 3, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  capT: { fontSize: 12.5, fontWeight: '700', color: P.muted, marginBottom: 6 },
  backBtn: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: P.card, borderWidth: 1, borderColor: P.glass, justifyContent: 'center' },
  h1: { fontSize: 20, fontWeight: '700', color: P.ink },
  h2: { fontSize: 18, fontWeight: '700', color: P.ink },
  back: { color: P.pine, fontSize: 15, fontWeight: '700' },
  card: { backgroundColor: P.card, borderRadius: 20, borderWidth: 1, borderColor: P.glass, padding: 14, gap: 8 },
  cardT: { fontSize: 16, fontWeight: '700', color: P.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  muted: { color: P.muted, fontSize: 13 },
  ink: { color: P.ink, fontSize: 15 },
  empty: { textAlign: 'center', color: P.muted, marginTop: 40, fontSize: 15 },
  label: { fontSize: 12.5, fontWeight: '700', color: P.muted, marginTop: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  chipT: { fontSize: 12, fontWeight: '700' },
  flag: { borderRadius: 16, padding: 12, backgroundColor: P.mute },
  event: { color: P.muted, fontSize: 12.5 },
  bubble: { borderRadius: 14, padding: 10, gap: 6, maxWidth: '88%' },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: P.okSoft },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: P.glass },
  bubbleWho: { fontSize: 11.5, color: P.muted, fontWeight: '600' },
  photo: { width: 200, height: 200, borderRadius: 10, backgroundColor: P.mute },
  thumb: { width: 56, height: 56, borderRadius: 8 },
  play: { backgroundColor: P.infoSoft, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
  playT: { color: P.info, fontWeight: '700' },
  input: { backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: P.line, borderRadius: 16, padding: 12, fontSize: 16, minHeight: 48, color: P.ink },
  btn: { borderRadius: 24, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  btnSm: { paddingVertical: 8, paddingHorizontal: 14, minHeight: 44, borderRadius: 22 },
  btnT: { fontWeight: '800', fontSize: 15 },
  btnPrimary: { backgroundColor: P.sun }, btnPrimaryT: { color: P.sunInk },
  btnDark: { backgroundColor: P.pine }, btnDarkT: { color: '#fff' },
  btnGhost: { backgroundColor: 'rgba(255,255,255,0.6)', borderWidth: 1.5, borderColor: P.pine }, btnGhostT: { color: P.pine },
  btnDanger: { backgroundColor: P.badSoft }, btnDangerT: { color: P.bad },
  scrim: { flex: 1, backgroundColor: 'rgba(5,15,12,0.55)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: P.solid, borderRadius: 24, padding: 18, gap: 12 },
  seg: { borderWidth: 1, borderColor: P.line, borderRadius: 20, paddingVertical: 9, paddingHorizontal: 14, backgroundColor: 'rgba(18,58,51,0.05)' },
  segOn: { backgroundColor: P.sun, borderColor: P.sun },
  segT: { color: P.ink, fontSize: 14 },
});
