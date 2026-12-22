// Экран «Мои задачи» для сотрудника: всё, что раньше делал Telegram-бот.
// Подключение: в любом месте приложения  <TasksScreen userId={session.user.id} />
// Язык интерфейса: поменяйте TASKS_LANG ниже ('ru' или 'hy').
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, Pressable, TextInput, ScrollView, Modal, Image, ActivityIndicator, RefreshControl,
  KeyboardAvoidingView, Platform, Alert, AppState, StyleSheet, Linking, BackHandler,
} from 'react-native';
import { supabase, errText } from './supabase';
import { CameraSheet } from './photo';
import { getFix, distM } from './device';
import { C, Bg, Tap, buzz, Icon, emoIcon } from './ui';
import { tr, getLang } from './i18n';
import { openFile } from './FileView';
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

export default function TasksScreen({ userId, embedded, openTaskId, onOpenedTask, places, onPurchase }) {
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

  async function sendText() {
    const body = text.trim(); if (!body || busy) return;
    setBusy(true);
    try { await taskPost(openId, 'text', body, null); setText(''); await loadLog(openId); load(true); }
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
      else { await taskPost(openId, 'photo', text.trim() || null, path); setText(''); await loadLog(openId); load(true); }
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
      await taskPost(openId, 'voice', text.trim() || null, path); setText('');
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
    const title = form.title.trim(); if (!title || busy) return;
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
      setAddOpen(false); setForm({ title: '', note: '', due: '', priority: 'normal' }); setAddPlace(null); setAddLead(null); setAddFiles([]); await load(true);
      if (warn) Alert.alert(L.error, warn);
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
  const ofDay = tasks.filter((x) => !overdue.includes(x) && (String(x.due || '').slice(0, 10) === day || (day === today && (!x.due || x.status === 'report'))));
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
          const on = day === d.key; const n = tasks.filter((x) => String(x.due || '').slice(0, 10) === d.key).length;
          return (
            <Tap key={d.key} onPress={() => setDay(d.key)} accessibilityRole="button" style={[st.day, on && st.dayOn]}>
              <Text style={[st.dayN, on && { color: '#fff' }]}>{d.n}</Text>
              <Text style={[st.dayW, on && { color: '#fff' }]}>{d.w}</Text>
              {n ? <View style={[st.dayDot, on && { backgroundColor: P.sun }]} /> : null}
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
                {!!t.note && <Text style={st.muted} numberOfLines={2}>{t.note}</Text>}
                {!!placeOf(t) && <Text style={st.muted}>📍 {placeOf(t).name}</Text>}
                {!!leadOf(t) && <Text style={st.muted}>👤 {leadOf(t).client_name}</Text>}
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

      {/* ----- карточка задачи ----- */}
      <Modal visible={!!task} animationType="slide" onRequestClose={closeTask}>
        {task && (
          <KeyboardAvoidingView style={st.mroot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Bg />
            <View style={st.head}>
              <Pressable onPress={closeTask} hitSlop={10} accessibilityRole="button" accessibilityLabel={L.close} style={st.backBtn}><Text style={st.back}>‹ {L.close}</Text></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
              <Text style={st.h1}>{task.title}</Text>
              {task.money ? <Text style={{ color: '#2c8a57', fontWeight: '700', marginTop: 4 }}>{tr('Выдано на задачу')}: {Math.round(task.money).toLocaleString('ru-RU')} ֏</Text> : null}
              <View style={st.row}>
                {!!task.project && <Chip text={task.project} fg={P.ink} bg={P.line} />}
                {PRI[task.priority] && <Chip text={PRI[task.priority][0]} fg={PRI[task.priority][1]} bg={PRI[task.priority][2]} />}
                {!!seen && <Chip text={L.opened + ' ' + fdt(seen)} fg={P.ok} bg={P.okSoft} />}
              </View>
              {!!task.note && <View style={st.flag}><Text style={st.ink}>{task.note}</Text></View>}
              <Text style={st.muted}>{L.due}: {task.due ? fday(task.due) : L.noDue}{partner ? '  ·  ' + L.with + ' ' + partner : ''}</Text>
              {!!placeOf(task) && <Text style={st.muted}>📍 {L.place}: {placeOf(task).name}</Text>}
              {!!leadOf(task) && <Text style={st.muted}>👤 {tr('Клиент')}: {leadOf(task).client_name}</Text>}
              {task.status === 'report' && <View style={[st.flag, { backgroundColor: P.warnSoft }]}><Text style={{ color: P.warn }}>{L.waitReview}</Text></View>}
              {task.disc_status === 'open' && <View style={[st.flag, { backgroundColor: P.badSoft }]}><Text style={{ color: P.bad }}>{L.discOpen}</Text></View>}

              <Text style={st.label}>{L.history}</Text>
              {log.map((l) => <LogRow key={l.id} l={l} mine={uid && l.actor_id === uid} urls={urls} playing={playing} onPlay={play} onZoom={setZoom} />)}

              <TextInput style={st.input} value={text} onChangeText={setText} placeholder={L.msgHint} multiline submitBehavior="submit" returnKeyType="send" onSubmitEditing={sendText} accessibilityLabel={L.msgHint} />
              {recording && (
                <View style={[st.flag, { backgroundColor: P.badSoft, flexDirection: 'row', alignItems: 'center', gap: 10 }]} accessibilityLiveRegion="polite">
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: P.bad }} />
                  <Text style={{ color: P.bad, fontWeight: '800', fontSize: 18 }}>{L.rec} {Math.floor(recSec / 60)}:{p2(recSec % 60)}</Text>
                </View>
              )}
              <View style={st.row}>
                <Btn label={L.send} small onPress={sendText} disabled={!text.trim() || busy} />
                <Btn label={'📷 ' + L.photo} small kind="ghost" onPress={() => setCam('post')} disabled={busy} />
                <Btn label={'📎 ' + tr('Файл')} small kind="ghost" onPress={pickFile} disabled={busy} />
                <Btn label={recording ? L.stop + ' · ' + Math.floor(recSec / 60) + ':' + p2(recSec % 60) : '🎤 ' + L.voice} small kind={recording ? 'danger' : 'ghost'} onPress={toggleVoice} disabled={busy && !recording} />
              </View>
              {busy && <ActivityIndicator color={P.pine} />}
              {(task.place_id || task.lat != null) && <Btn label={L.route} kind="ghost" onPress={() => openRoute(task)} />}
              <View style={st.row}>
                <Btn label={task.place_id || task.lat != null ? L.changePlace : L.addPlace} small kind="ghost" onPress={() => setPlaceOpen(true)} disabled={busy} />
                {onPurchase && <Btn label={L.buy} small kind="ghost" onPress={() => { const id = task.id; closeTask(); onPurchase(id); }} disabled={busy} />}
              </View>
              {task.status === 'new' && <Btn label={L.done} kind="dark" onPress={() => setDoneOpen(true)} />}
            </ScrollView>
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

      {/* ----- задача себе ----- */}
      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <View style={st.scrim}><ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}><View style={st.sheet}>
          <Text style={st.h2}>{L.newTitle}</Text>
          <TextInput style={st.input} value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} placeholder={L.what} accessibilityLabel={L.what} />
          <TextInput style={st.input} value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} placeholder={L.noteLbl} accessibilityLabel={L.noteLbl} />
          <Text style={st.label}>{L.deadline}</Text>
          <View style={st.row}>
            {[[L.today, plusDays(0)], [L.d1, plusDays(1)], [L.d3, plusDays(3)], [L.noDl, '']].map(([lbl, v]) => (
              <Pressable key={lbl} onPress={() => setForm({ ...form, due: v })} accessibilityRole="button" style={[st.seg, form.due === v && st.segOn]}><Text style={[st.segT, form.due === v && { color: P.sunInk, fontWeight: '700' }]}>{lbl}</Text></Pressable>
            ))}
          </View>
          <Text style={st.label}>{L.priority}</Text>
          <View style={st.row}>
            {[[L.normal, 'normal'], [L.important, 'important'], [L.urgent, 'urgent']].map(([lbl, v]) => (
              <Pressable key={v} onPress={() => setForm({ ...form, priority: v })} accessibilityRole="button" style={[st.seg, form.priority === v && st.segOn]}><Text style={[st.segT, form.priority === v && { color: P.sunInk, fontWeight: '700' }]}>{lbl}</Text></Pressable>
            ))}
          </View>
          <Text style={st.label}>{tr('Объект или клиент')}</Text>
          <Pressable onPress={() => setPickPl(true)} accessibilityRole="button" style={[st.seg, addPlace && st.segOn, { alignSelf: 'stretch' }]}><Text style={[st.segT, addPlace && { color: P.sunInk, fontWeight: '700' }]} numberOfLines={1}>{addPlace ? '📍 ' + addPlace.name : tr('Выбрать объект (необязательно)')}</Text></Pressable>
          <Pressable onPress={() => setPickLd(true)} accessibilityRole="button" style={[st.seg, addLead && st.segOn, { alignSelf: 'stretch' }]}><Text style={[st.segT, addLead && { color: P.sunInk, fontWeight: '700' }]} numberOfLines={1}>{addLead ? '👤 ' + (addLead.client_name || '—') : tr('Выбрать клиента (необязательно)')}</Text></Pressable>
          <Text style={st.label}>{tr('Файлы')}</Text>
          {addFiles.map((f, i) => (
            <View key={i} style={[st.row, { alignItems: 'center' }]}>
              <Text style={[st.muted, { flex: 1 }]} numberOfLines={1}>📎 {f.name}</Text>
              <Pressable onPress={() => setAddFiles((cur) => cur.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={L.cancel} hitSlop={10}><Text style={{ fontSize: 18, color: P.bad }}>✕</Text></Pressable>
            </View>
          ))}
          <Btn label={'📎 ' + tr('Прикрепить файл')} small kind="ghost" onPress={addPickFile} disabled={busy} />
          <Text style={st.muted}>{L.selfNote}</Text>
          <Btn label={L.save} onPress={submitAdd} disabled={!form.title.trim() || busy} />
          <Btn label={L.cancel} kind="ghost" onPress={() => setAddOpen(false)} />
        </View></ScrollView></View>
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
          {addPlace ? <Btn label={tr('Без объекта')} kind="ghost" onPress={() => { setAddPlace(null); setPickPl(false); }} /> : null}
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
          {addLead ? <Btn label={tr('Без клиента')} kind="ghost" onPress={() => { setAddLead(null); setPickLd(false); }} /> : null}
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
  return (
    <View style={[st.bubble, mine ? st.bubbleMine : st.bubbleOther]}>
      <Text style={st.bubbleWho}>{who} · {fdt(l.at)}</Text>
      {l.kind === 'voice' && (
        <Pressable onPress={() => onPlay(l.path)} disabled={!url} accessibilityRole="button" accessibilityLabel={L.listen} style={st.play}>
          <Text style={st.playT}>{playing === l.path ? L.playing : L.listen}</Text>
        </Pressable>
      )}
      {l.kind === 'photo' && (url
        ? <Pressable onPress={() => onZoom(url)} accessibilityRole="imagebutton" accessibilityLabel={L.photo}><Image source={{ uri: url }} style={st.photo} /></Pressable>
        : <ActivityIndicator color={P.pine} />)}
      {l.kind === 'file' && (
        <Pressable onPress={() => url && openFile({ url, name: l.code || l.path, title: l.code })} disabled={!url} accessibilityRole="button" style={st.play}>
          <Text style={st.playT} numberOfLines={2}>{'📎 ' + (l.code || tr('Файл'))}</Text>
        </Pressable>
      )}
      {!!l.body && <Text style={st.ink}>{l.body}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: P.bg },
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
