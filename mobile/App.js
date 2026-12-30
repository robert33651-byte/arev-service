import * as ScreenCapture from 'expo-screen-capture';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { isNewOn } from './src/Stage17';
import { SafeAreaView, ScrollView, View, Text, Pressable, Keyboard, RefreshControl, Image, Alert, Linking, StatusBar as RNStatusBar, AppState, BackHandler, Modal, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Application from 'expo-application';
import { StatusBar } from 'expo-status-bar';
import { supabase, rpc, errText, phoneEmail, normPhone } from './src/supabase';
import { deviceId, getFix, officeWifiOk, distM, permStatus, askPermissions } from './src/device';
import { startTrack, stopTrack, flushTrack, flushAllTrack, reviveTrack } from './src/track';
import { CameraSheet, uploadPhoto, preparePhoto, uploadPrepared } from './src/photo';
import { pickImages } from './src/ReqPhotos';
import { UpdateBar, updateLabel } from './src/UpdateBar';
import { ObjectSelect } from './src/ObjectSelect';
import { cap, C, Btn, Card, H1, H2, Label, Muted, T, Field, Flag, Chip, Icon, Tile, Action, Row, Check, TabBar, Bg, Fade, Ring, FlashHost, flash, Skeleton, RoundBtn, GridTile, Tap } from './src/ui';
import { BottomBar, PlusSheet } from './src/ui3';
import { withEarly } from './src/early';
import { Icon3 } from './src/icons3';
import { WEB, WebShell, useWide } from './src/platform';
import { ReqSheet } from './src/ObjMoney';
import { setOffice, officeId } from './src/office';
import { ObjectsList, ObjectPage, MyObjects, loadObjData, placeTitle, deriveObjects, objWho, objSub } from './src/ObjectsScreen';
import { setupNotify, planReminders, notifyGranted } from './src/notify';
import { addToBox, flushBox, boxCount, boxDead, boxRetry, boxDrop, isNetErr } from './src/outbox';
import { pqFlush, pqCount, onPq } from './src/placeq';
import TasksScreen from './src/TasksScreen';
import RequestsScreen from './src/RequestsScreen';
import OrdersScreen from './src/OrdersScreen';
import AppealsScreen from './src/AppealsScreen';
import LeaveScreen from './src/LeaveScreen';
import LeadsScreen, { ClientsScreen } from './src/LeadsScreen';
import NewLead from './src/NewLead';
import { FuelCard } from './src/FuelCard';
import { tr, loc, getLang, setLang, loadLang, onLang } from './src/i18n';
import { startTalk, stopTalk, uploadTalk, requestTalkAi, talkRecording, TALK_MAX_MS, saveTalkPending, loadTalkPending, clearTalkPending } from './src/talk';
import { talkFgOn } from './src/talkfg';
import { registerPush, onTap, lastTap, signOutHere } from './src/tasks';
import { FileViewHost, openGallery } from './src/FileView';

const CATS = { inverter: 'Не работает инвертор', output: 'Упала выработка', panel: 'Повреждена панель', wiring: 'Проводка и разъёмы', battery: 'Аккумулятор', cleaning: 'Чистка панелей', checkup: 'Плановый техосмотр', expand: 'Расширение или чужая станция', other: 'Другое' };
const ST = { new: ['Новый', 'info'], assigned: ['Взят', 'info'], enroute: ['В пути', 'warn'], onsite: ['На месте', 'warn'], done: ['Выполнен', 'ok'], closed: ['Закрыт', 'note'], cancelled: ['Отменён', 'note'] };
const p2 = (n) => String(n).padStart(2, '0');
const hm = (ts) => { if (!ts) return '—'; const d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const dur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? m + tr(' мин') : Math.floor(m / 60) + tr(' ч ') + p2(m % 60) + tr(' мин'); };
const money = (n) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ֏');
const fDist = (m) => (m == null ? '—' : m < 1000 ? m + tr(' м') : (m / 1000).toFixed(1).replace('.', ',') + tr(' км'));
const ymd = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const MONTHS_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const initials = (n) => String(n || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
const mapsTo = (lat, lng, q) => Linking.openURL(lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q || ''));

const SECURE_VIEWS = ['cash', 'req', 'objexp', 'obj', 'clients', 'leadchat', 'lead', 'leadnew', 'leaddone', 'purchase', 'order', 'service'];
export default function App() {
  const [session, setSession] = useState(undefined);
  const [lang, setLangState] = useState(null);
  useEffect(() => {
    loadLang().then(setLangState);
    const off = onLang(setLangState);
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    // вход пропал (вышли с другого устройства, истёк): запись маршрута не должна идти дальше
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { if (!s) stopTrack().catch(() => {}); setSession(s || null); });
    return () => { sub.subscription.unsubscribe(); off(); };
  }, []);
  return (
    <SafeAreaView key={lang || 'x'} style={{ flex: 1, backgroundColor: '#c2d2ca', paddingTop: RNStatusBar.currentHeight || 0 }}>
      <Bg />
      <StatusBar style="dark" />
      <UpdateBar />
      {session === undefined || !lang ? <Splash /> : session ? <Main session={session} /> : <Auth />}
      <FlashHost />
      <FileViewHost />
    </SafeAreaView>
  );
}

function Splash() {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="sunny" size={24} color={C.sun} /></View>
        <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>Arev Service</Text>
      </View>
      <Skeleton />
    </View>
  );
}

function Header({ title, sub, right, onBack }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {onBack ? <RoundBtn icon="arrow-back" onPress={onBack} label={tr('Назад')} /> : (
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="sunny" size={24} color={C.sun} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 12.5 }} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

function Page({ children, onRefresh, refreshing }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[C.pine]} /> : undefined}>
      {children}
    </ScrollView>
  );
}

/* ---------------- вход и регистрация ---------------- */
function Auth() {
  const [mode, setMode] = useState('login');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (normPhone(phone).length < 11) return Alert.alert(tr('Телефон'), tr('Введите номер полностью, например +374 91 123456'));
    if (!/^\d{6,}$/.test(pin)) return Alert.alert(tr('PIN-код'), tr('PIN-код — минимум 6 цифр'));
    if (mode === 'reg' && pin !== pin2) return Alert.alert(tr('PIN-код'), tr('PIN-коды не совпадают'));
    setBusy(true);
    try {
      const email = phoneEmail(phone);
      const r = mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password: pin })
        : await supabase.auth.signUp({ email, password: pin });
      if (r.error) throw r.error;
      if (mode === 'reg' && !r.data.session) Alert.alert(tr('Почти готово'), tr('Аккаунт создан. Войдите с этим номером и PIN-кодом.'));
    } catch (e) {
      Alert.alert(tr('Не получилось'), errText(e));
    } finally { setBusy(false); }
  };
  return (
    <>
      <Header title="Arev Service" sub={tr('Приложение сотрудника')} />
      <Page>
        <H1>{mode === 'login' ? tr('Вход') : tr('Новый сотрудник')}</H1>
        <Muted>{mode === 'login' ? tr('Войдите по номеру телефона и PIN-коду.') : tr('Придумайте PIN-код из 6 цифр. Его нужно запомнить: им вы будете входить в приложение.')}</Muted>
        <Field label={tr('Телефон')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+374 91 123456" autoComplete="tel" />
        <Field label={tr('PIN-код')} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={12} placeholder="••••••" />
        {mode === 'reg' ? <Field label={tr('Повторите PIN-код')} value={pin2} onChangeText={setPin2} keyboardType="number-pad" secureTextEntry maxLength={12} /> : null}
        <Btn title={mode === 'login' ? tr('Войти') : tr('Создать аккаунт')} onPress={go} busy={busy} big />
        <Btn kind="ghost" title={mode === 'login' ? tr('Я новый сотрудник') : tr('У меня уже есть аккаунт')} onPress={() => setMode(mode === 'login' ? 'reg' : 'login')} />
        <Muted style={{ textAlign: 'center' }}>{tr('Забыли PIN-код? Обратитесь к руководителю.')}</Muted>
      </Page>
    </>
  );
}

// Вход по PIN для офисных сотрудников: сессия сохранена, но без PIN приложение не открывается
function PinGate({ session, name, onOk }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!/^\d{6,}$/.test(pin)) return Alert.alert(tr('PIN-код'), tr('PIN-код — минимум 6 цифр'));
    setBusy(true);
    try {
      const r = await supabase.auth.signInWithPassword({ email: session.user.email, password: pin });
      if (r.error) throw r.error;
      setPin(''); onOk();
    } catch (e) {
      const m = String((e && e.message) || '');
      Alert.alert(tr('Не получилось'), /invalid login|credentials/i.test(m) ? tr('Неверный PIN-код') : errText(e));
    } finally { setBusy(false); }
  };
  return (
    <>
      <Header title="Arev Service" sub={name || ''} />
      <Page>
        <H1>{tr('Введите PIN-код')}</H1>
        <Muted>{tr('Для офисных сотрудников PIN-код нужен при каждом входе в приложение.')}</Muted>
        <Field label={tr('PIN-код')} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={12} placeholder="••••••" autoFocus onSubmitEditing={go} />
        <Btn title={tr('Войти')} onPress={go} busy={busy} big />
        <Btn kind="ghost" title={tr('Выйти из аккаунта')} onPress={() => signOutHere()} />
      </Page>
    </>
  );
}

/* ---------------- основное приложение ---------------- */
const TAB_TITLE = { home: 'Arev Service', objects: 'Объекты', tasks: 'Задачи', day: 'Мой день', history: 'История', profile: 'Профиль' };
const SUB_TITLE = { leadnew: 'Новая заявка', leaddone: 'Замер сделан', clients: 'Клиенты', day: 'Мой день', history: 'История', service: 'Обслуживание', appeal: 'Директору', order: 'Обслуживание старого объекта', objexp: 'Расход на объект', shift: 'Рабочий день', fuel: 'Топливо', ticket: 'Заказ', purchase: 'Купил за свой счёт', take: 'Со склада', deliver: 'Сдать материал', work: 'Фото работ', talk: 'Разговор с клиентом', cash: 'Касса', req: 'Запрос денег', task: 'Задача', help: 'Как пользоваться', perms: 'Разрешения' };

function Main({ session }) {
  const uid = session.user.id;
  const [st, setSt] = useState({ loading: true });
  // офисные сотрудники вводят PIN при каждом входе: при запуске и после 5 минут в фоне
  const [unlocked, setUnlocked] = useState(false);
  const bgAt = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (a) => {
      if (a === 'active') { if (bgAt.current && Date.now() - bgAt.current > 5 * 60000) setUnlocked(false); bgAt.current = 0; }
      else if (!bgAt.current) bgAt.current = Date.now();
    });
    return () => sub.remove();
  }, []);
  const [tab, setTab] = useState('home');
  const [view, setView] = useState({ name: 'home' });
  const [refreshing, setRefreshing] = useState(false);
  const [boxN, setBoxN] = useState(0);
  const [boxBad, setBoxBad] = useState([]);   // фото, которые сервер не принял: лежат в телефоне, решает работник
  const [openTask, setOpenTask] = useState(null);
  // пока открыта клавиатура, нижнее меню убираем: оно закрывало список и поле ввода
  const [kbd, setKbd] = useState(false);
  useEffect(() => { const a = Keyboard.addListener('keyboardDidShow', () => setKbd(true)), b = Keyboard.addListener('keyboardDidHide', () => setKbd(false)); return () => { a.remove(); b.remove(); }; }, []);
  const [newTaskLead, setNewTaskLead] = useState(null);     // «Առաջադրանք» из карточки клиента: { id, client_name }
  const [newTaskPlace, setNewTaskPlace] = useState(null);   // «Առաջադրանք» из объекта: объект уже выбран
  const [plus, setPlus] = useState(false);
  const wide = useWide();   // широкий экран компьютера: меню слева, список объектов рядом с объектом
  const timer = useRef(null);
  const reauth = useRef(0);   // когда последний раз пробовали обновить вход (не чаще раза в 30 с)

  const load = useCallback(async () => {
    try {
      const d0 = new Date(); d0.setHours(0, 0, 0, 0);
      const [staffR, cfgR, shiftR, myR, poolR, buyR, wpR, plR, eqR, fuR, ntR, tlR, cashR, reqR, expR] = await Promise.all([
        supabase.from('staff').select('*').eq('id', uid).maybeSingle(),
        supabase.from('config').select('*').eq('id', 1).maybeSingle(),
        supabase.from('shifts').select('*').eq('staff_id', uid).order('start_at', { ascending: false }).limit(10),
        supabase.from('tickets').select('*').eq('staff_id', uid).order('created_at', { ascending: false }).limit(30),
        supabase.rpc('get_pool'),
        supabase.from('purchases').select('*').eq('staff_id', uid).in('status', ['bought', 'partial']).order('created_at'),
        supabase.from('work_photos').select('id,at,kind,object,note,path').eq('staff_id', uid).gte('at', d0.toISOString()).order('at', { ascending: false }),
        supabase.from('places').select('id,name,kind,lat,lng,radius,client_name,phone,address,power_kw,installed_at,note,firm,hh,stage,stage_at,stage_done,holder_id,holder_name,client_at,qc_at,qc_stage,dir_own').eq('active', true).order('name'),
        supabase.from('equipment').select('id,place_id,kind,model,serial,qty,warranty_until,note').order('created_at'),
        supabase.from('fuel').select('liters,amount,at').eq('staff_id', uid).gte('at', d0.toISOString()),
        supabase.rpc('my_tasks'),
        supabase.from('talks').select('id,at,object,duration_s,status').eq('staff_id', uid).gte('at', d0.toISOString()).order('at', { ascending: false }),
        supabase.from('cash_ledger').select('id,amount').eq('staff_id', uid).eq('status', 'pending').is('voided_at', null),
        supabase.from('cash_requests').select('id,amount_asked,amount_approved,purpose,status,origin,created_at').eq('requester_id', uid).order('created_at', { ascending: false }).limit(6),
        supabase.rpc('exp_my2'),
      ]);
      // нет связи: запрос не бросает ошибку, а возвращает её. Данные на экране не трогаем,
      // иначе работник без интернета попадал на анкету регистрации и терял открытый экран.
      if (staffR.error) {
        // сервер не принял вход (401): пробуем обновить; если вход отозван — честно на экран входа, а не вчерашние данные
        const em = String(staffR.error.message || '') + ' ' + String(staffR.error.code || '');
        if ((staffR.status === 401 || /JWT|PGRST30[12]/i.test(em)) && Date.now() - reauth.current > 30000) {
          reauth.current = Date.now();
          const rr = await supabase.auth.refreshSession();
          if (!rr.error && rr.data && rr.data.session) return load();
          if (rr.error && !/Network request failed|fetch/i.test(String(rr.error.message || ''))) { await supabase.auth.signOut({ scope: 'local' }); return; }
        }
        let snap = null;
        try { snap = JSON.parse((await AsyncStorage.getItem('arev.snap.' + uid)) || 'null'); } catch (e) {}
        if (snap) setOffice(snap.cfg);
        setSt((p) => (p.staff ? { ...p, loading: false, err: errText(staffR.error) } : { ...p, ...(snap || {}), loading: false, offline: !snap, err: errText(staffR.error) }));
        return;
      }
      const shifts = shiftR.data || [];
      const next = {
        offline: false,
        loading: false,
        staff: staffR.data || null,
        cfg: (setOffice(cfgR.data), cfgR.data || {}),
        shifts,
        open: shifts.find((x) => !x.end_at) || null,
        mine: myR.data || [],
        pool: poolR.data || [],
        buys: buyR.data || [],
        wph: wpR.data || [],
        places: plR.data || [],
        equip: eqR.data || [],
        tasks: [],   // задачи теперь только во вкладке «Задачи»
        nToday: (ntR.data || []).filter((t) => t.status === 'new' && (!t.due || String(t.due).slice(0, 10) <= ymd(new Date()))).length,
        fuelToday: fuR.data || [],
        talks: tlR.data || [],
        cashPend: cashR.error ? 0 : (cashR.data || []).length,
        // заказы и платежи клиентов, которые ждут подтверждения работника
        ackN: expR.error || !Array.isArray(expR.data) ? 0 : expR.data.reduce((a, e) => a + (e.ack_status === 'wait' ? 1 : 0) + (e.pays || []).filter((l) => l.ack_status === 'wait').length, 0),
        reqs: reqR.error ? [] : (reqR.data || []),
        nTasks: (ntR.data || []).filter((t) => t.status === 'new').length,
        tasks: Array.isArray(ntR.data) ? ntR.data : [],
        err: staffR.error ? errText(staffR.error) : null,
      };
      // объекты: справочник стадий, непрочитанное, где участвовал (если связи нет — остаётся прежнее)
      let od = null;
      try { od = await loadObjData(uid); } catch (e) {}
      // клиенты, которые ждут моего действия (заявка у меня, замера ещё не было)
      // объекты без точки на карте (неактивные, пока место не указано) видят все, как и остальные объекты
      try {
        const hr = await supabase.from('places').select('id,name,kind,lat,lng,radius,client_name,phone,address,power_kw,installed_at,note,firm,hh,stage,stage_at,stage_done,holder_id,holder_name,client_at,qc_at,qc_stage,dir_own').eq('active', false).or('lat.is.null,holder_id.eq.' + uid);
        if (!hr.error && hr.data && hr.data.length) { const have = new Set((next.places || []).map((x) => x.id)); next.places = (next.places || []).concat(hr.data.filter((x) => !have.has(x.id))); }
      } catch (e) {}
      next.places = await withEarly(next.places || []);
      let ml = null;
      try { const lr = await supabase.from('leads').select('id,stage').eq('holder_id', uid).eq('need_meas', true).limit(100); if (!lr.error) ml = (lr.data || []).filter((x) => x.stage !== 'closed' && x.stage !== 'object').length; } catch (e) {}
      setSt((p) => ({ ...next, obj: od && od.ok ? od : p.obj, myLeads: ml == null ? p.myLeads : ml }));
      if (next.staff) AsyncStorage.setItem('arev.snap.' + uid, JSON.stringify({ staff: next.staff, cfg: next.cfg, shifts: next.shifts.slice(0, 5), open: next.open, places: next.places, equip: next.equip, buys: next.buys })).catch(() => {});
      // смена закрыта (в том числе если ответ сервера о закрытии потерялся) — запись маршрута выключаем
      if (!next.open) stopTrack().catch(() => {});
      if (next.staff && next.staff.status === 'approved') {
        // офис, склад и поставщики — там напоминание «долго стоите без фото» не нужно
        const c = next.cfg;
        const known = [];
        if (c.office_lat != null) known.push({ lat: c.office_lat, lng: c.office_lng, r: Math.max(250, c.office_radius || 150) });
        if (c.warehouse_lat != null) known.push({ lat: c.warehouse_lat, lng: c.warehouse_lng, r: 250 });
        next.places.filter((p) => p.kind === 'warehouse' || p.kind === 'supplier').forEach((p) => known.push({ lat: p.lat, lng: p.lng, r: p.radius || 200 }));
        AsyncStorage.setItem('arev.known', JSON.stringify(known)).catch(() => {});
        planReminders({
          cfg: c, kind: next.staff.kind, open: next.open, buys: next.buys, wphCount: next.wph.length,
          startedToday: shifts.some((x) => new Date(x.start_at) >= d0),
          tasksLeft: next.nToday,
        });
      }
    } catch (e) {
      setSt((p) => ({ ...p, loading: false, err: errText(e) }));
    }
  }, [uid]);

  const syncBox = useCallback(async () => {
    try {
      const r = await flushBox(uid);
      const q = await pqFlush(uid);
      setBoxN(r.left + q.left);
      setBoxBad(await boxDead());
      if (r.sent || q.sent) load();
    } catch (e) {}
  }, [uid, load]);

  useEffect(() => {
    load();
    syncBox();
    Promise.all([boxCount(), pqCount()]).then(([a, b]) => setBoxN(a + b));
    const offPq = onPq(() => { Promise.all([boxCount(), pqCount()]).then(([a, b]) => setBoxN(a + b)); });
    timer.current = setInterval(load, 30000);
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') { load(); reviveTrack().catch(() => {}); flushTrack().catch(() => {}); syncBox(); } });
    const net = NetInfo.addEventListener((n) => { if (n.isConnected) syncBox(); });
    return () => { clearInterval(timer.current); sub.remove(); net(); offPq(); };
  }, [load, syncBox]);

  const approved = st.staff && st.staff.status === 'approved';
  useEffect(() => { if (approved) setupNotify(); }, [approved]);

  // push-уведомления о задачах: токен в базу, нажатие на уведомление открывает задачу
  useEffect(() => {
    if (!approved) return undefined;
    registerPush();
    // нажатие на уведомление открывает экран по его теме
    const SCREEN = { req: 'req', cash: 'cash', order: 'order', place: 'order', appeal: 'appeal', leave: 'leave', lead: 'clients', shift: 'shift' };
    const go = (d) => {
      if (!d) return;
      if (d.taskId) { setView({ name: 'home' }); setTab('tasks'); setOpenTask(d.taskId); }
      else if (d.link === 'task') { setView({ name: 'home' }); setTab('tasks'); }
      else if (/^place:/.test(String(d.link || ''))) { load(); setTab('objects'); setView({ name: 'obj', id: String(d.link).slice(6) }); }
      else if (/^lead:[0-9a-zA-Z-]{2,}/.test(String(d.link || ''))) { load(); setTab('objects'); setView({ name: 'leadchat', id: String(d.link).slice(5) }); }
      else if (SCREEN[String(d.link || '').split(':')[0]]) { setTab('home'); setView({ name: SCREEN[String(d.link).split(':')[0]] }); }
    };
    lastTap().then(async (d) => {
      if (!d) return;
      try { const seen = await AsyncStorage.getItem('arev.lastTap'); if (seen === d.key) return; await AsyncStorage.setItem('arev.lastTap', String(d.key)); } catch (e) {}
      go(d);
    });
    return onTap(go);
  }, [approved]);

  // если смена открыта, но запись маршрута остановилась (перезагрузка телефона) — включаем снова
  useEffect(() => { if (st.open && !(st.staff && st.staff.kind === 'office')) startTrack(); }, [st.open && st.open.id, st.staff && st.staff.kind]);

  // кнопка «назад» на телефоне возвращает на вкладку
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (view.from) { setView({ name: 'obj', id: view.from }); return true; }   // заявка открыта из объекта — назад в него
      if (view.name !== 'home') { setView({ name: 'home' }); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => h.remove();
  }, [view.name, view.from, tab]);

  const refresh = async () => { setRefreshing(true); await load(); await syncBox(); setRefreshing(false); };
  const nav = (name, p) => setView({ name, ...(p || {}) });
  const goBack = () => (view.from ? nav('obj', { id: view.from }) : nav('home'));
  // как в банковских приложениях: на экранах с деньгами, клиентами и документами снимок и запись экрана закрыты
  const secure = SECURE_VIEWS.includes(view.name) || (view.name === 'home' && tab === 'objects');
  useEffect(() => { try { if (secure) ScreenCapture.preventScreenCaptureAsync('arev').catch(() => {}); else ScreenCapture.allowScreenCaptureAsync('arev').catch(() => {}); } catch (e) {} }, [secure]);
  const goTab = (t) => { setTab(t); setView({ name: 'home' }); };
  const ctx = { uid, setOpenTask, setNewTaskPlace, setNewTaskLead, phone: String(session.user.email || '').split('@')[0], st, load, nav, goTab, refreshing, refresh, boxN, setBoxN, boxBad, setBoxBad, syncBox };

  if (st.loading) return <Splash />;
  if (!st.staff && st.offline) return <Offline ctx={ctx} />;
  if (!st.staff) return <Register ctx={ctx} />;
  if (st.staff.status !== 'approved') return <Waiting ctx={ctx} />;
  // PIN при каждом входе просили для входа через браузер (касса), в приложении экран PinGate выключен

  // компьютер: всё то же приложение внутри оболочки с меню; на телефоне экран возвращается как есть
  const sideOn = wide && ((view.name === 'home' && tab === 'objects') || (view.name === 'obj' && !view.form) || view.name === 'leadchat');
  const shell = (x) => (WebShell ? (
    <WebShell ctx={ctx} tab={tab} view={view} onTab={goTab} onPlus={() => setPlus(true)} badges={{ objects: deriveObjects(st, uid).mine.length || null, tasks: st.nTasks || null }}
      side={sideOn ? <ObjectsList ctx={{ ...ctx, sel: view.id }} /> : null}>
      {x}
      {wide ? <PlusSheet open={plus} onClose={() => setPlus(false)} items={plusItems(st, nav)} /> : null}
    </WebShell>) : x);

  if (view.name !== 'home') {
    let body = null;
    if (view.name === 'shift') body = <ShiftScreen ctx={ctx} />;
    else if (view.name === 'fuel') body = <FuelScreen ctx={ctx} />;
    else if (view.name === 'ticket') body = <TicketScreen ctx={ctx} id={view.id} pooled={view.pooled} />;
    else if (view.name === 'purchase') body = <PurchaseScreen ctx={ctx} ticket={view.ticket} task={view.task} placeId={view.place} />;
    else if (view.name === 'deliver') body = <DeliverScreen ctx={ctx} id={view.id} />;
    else if (view.name === 'work') body = <WorkScreen ctx={ctx} ticket={view.ticket} />;
    else if (view.name === 'task') body = <TaskScreen ctx={ctx} id={view.id} />;
    else if (view.name === 'cash') body = <CashScreen ctx={ctx} />;
    else if (view.name === 'req') body = <RequestsScreen fuel={!!view.fuel} ctx={ctx} />;
    else if (view.name === 'order') body = <OrdersScreen ctx={ctx} />;
    else if (view.name === 'objexp') body = <ObjExpScreen ctx={ctx} />;
    else if (view.name === 'appeal') body = <AppealsScreen ctx={ctx} />;
    else if (view.name === 'leave') body = <LeaveScreen ctx={ctx} />;
    else if (view.name === 'lead') body = <LeadsScreen ctx={ctx} />;
    else if (view.name === 'leadnew') body = <NewLead key={'n' + (view.from || '')} ctx={ctx} from={view.from ? (st.places || []).find((x) => x.id === view.from) : null} />;
    else if (view.name === 'leaddone') body = <LeadsScreen ctx={ctx} mode="done" lead={view.lead} />;
    else if (view.name === 'clients') body = <ClientsScreen ctx={ctx} />;
    else if (view.name === 'leadchat') body = <ClientsScreen ctx={ctx} only={view.id} onBack={goBack} />;
    else if (view.name === 'day') body = <MyDay ctx={ctx} />;
    else if (view.name === 'history') body = <History ctx={ctx} />;
    else if (view.name === 'service') body = <ServiceScreen ctx={ctx} />;
    else if (view.name === 'obj') body = <ObjectPage key={view.id + (view.form || '')} ctx={ctx} id={view.id} form0={view.form} onBack={() => nav('home')} />;
    else if (view.name === 'help') body = <Help ctx={ctx} />;
    else if (view.name === 'talk') body = <TalkScreen ctx={ctx} />;
    else if (view.name === 'perms') body = <Page><PermCard always office={st.staff.kind === 'office'} /><NotifyCard /></Page>;
    const objP = view.name === 'obj' ? (st.places || []).find((x) => x.id === view.id) : null;
    return shell(
      <>
        {objP || view.name === 'leadchat' || (view.name === 'ticket' && (st.mine || []).some((q) => q.id === view.id)) ? null : <Header title={tr(SUB_TITLE[view.name] || 'Arev Service')} sub={st.staff.name} onBack={goBack} />}
        <Fade k={view.name}>{body}</Fade>
      </>
    );
  }
  let body;
  if (tab === 'day') body = <MyDay ctx={ctx} />;
  else if (tab === 'history') body = <History ctx={ctx} />;
  else if (tab === 'profile') body = <Profile ctx={ctx} />;
  else if (tab === 'objects') body = sideOn ? null : <ObjectsList ctx={ctx} />;
  else if (tab === 'tasks') body = <TasksScreen userId={uid} embedded openTaskId={openTask} onOpenedTask={() => setOpenTask(null)} newForPlace={newTaskPlace} newForLead={newTaskLead} onNewOpened={() => { setNewTaskPlace(null); setNewTaskLead(null); }} places={st.places} onPurchase={(id) => nav('purchase', { task: id })} />;
  else body = <Home ctx={ctx} />;
  return shell(
    <>
      <Header title={tr(TAB_TITLE[tab])} sub={st.staff.name} right={st.cfg.office_phone ? (
        <RoundBtn icon="call" onPress={() => callOffice(st.cfg)} label={tr('Позвонить в офис')} />
      ) : null} />
      <Fade k={tab}>{body}</Fade>
      {kbd || wide ? null : <BottomBar tab={tab} onTab={goTab} onPlus={() => setPlus(true)} badges={{ objects: deriveObjects(st, uid).mine.length || null, tasks: st.nTasks || null }} />}
      {wide ? null : <PlusSheet open={plus} onClose={() => setPlus(false)} items={plusItems(st, nav)} />}
    </>
  );
}

// Меню «+»: семь действий, как в утверждённом прототипе
const plusItems = (st, nav) => [
  { i3: 'wallet', title: 'Запрос денег', onPress: () => nav('req') },
  { i3: 'cart', title: 'Купил за свой счёт', onPress: () => nav('purchase') },
  { i3: 'client', title: 'Новая заявка', onPress: () => nav('leadnew') },
  // с новыми стадиями Solar замер — вторая стадия заявки: отдельного входа мимо «Նոր հայտ» больше нет (запись 828)
  ...(isNewOn(st.obj) ? [] : [{ i3: 'tape', title: 'Новый ЧПГ', onPress: () => nav('lead') }]),
  { i3: 'wrench', title: 'Обслуживание старого объекта', onPress: () => nav('order') },
  { i3: 'box', title: 'Расход на объект', onPress: () => nav('objexp') },
  { i3: 'calendar', title: 'Отпроситься', onPress: () => nav('leave') },
  { i3: 'chat', title: 'Обращение к директору', onPress: () => nav('appeal') },
];

const callOffice = (cfg) => { if (cfg && cfg.office_phone) Linking.openURL('tel:' + String(cfg.office_phone).replace(/[^\d+]/g, '')); };

function NotifyCard() {
  const [ok, setOk] = useState(true);
  useEffect(() => { notifyGranted().then(setOk); }, []);
  if (ok) return null;
  return (
    <Card style={{ borderLeftWidth: 4, borderLeftColor: C.warn }}>
      <H2>{tr('Уведомления выключены')}</H2>
      {WEB ? null : <Muted>{tr('Без них приложение не напомнит начать рабочий день, сдать закупку или снять фото работ.')}</Muted>}
      {WEB ? <Muted>{tr('Разрешите их, чтобы видеть новое, даже когда открыта другая страница.')}</Muted> : null}
      {WEB ? <Btn kind="ghost" title={tr('Разрешить уведомления')} onPress={() => setupNotify().then(notifyGranted).then((x) => { setOk(x); if (!x) Alert.alert(tr('Уведомления выключены'), tr('Браузер их не разрешает. Нажмите на значок слева от адреса страницы и включите уведомления.')); })} />
        : <Btn kind="ghost" title={tr('Открыть настройки')} onPress={() => Linking.openSettings()} />}
    </Card>
  );
}

/* ---------------- разрешения ---------------- */
function PermCard({ always, office }) {
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const check = useCallback(() => { permStatus().then(setP); }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') check(); });
    return () => sub.remove();
  }, [check]);
  if (!p) return null;
  const allOk = p.loc && (office || p.bg) && p.cam && p.gps;
  const permOk = allOk;
  if (allOk && !always) return null;
  const row = (ok, text) => (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Text style={{ fontSize: 18, color: ok ? C.ok : C.bad, width: 22 }}>{ok ? '✓' : '✕'}</Text>
      <T style={{ flex: 1 }}>{text}</T>
    </View>
  );
  const ask = async () => {
    setBusy(true);
    try {
      const r = await askPermissions(office);
      setP(r);
      if (r.loc && !r.bg && !office) {
        Alert.alert(tr('Нужно «Разрешить всегда»'), tr('Откроются настройки приложения. Выберите «Разрешения» → «Местоположение» → «Разрешить в любом режиме» (или «Всегда»).'), [{ text: tr('Открыть настройки'), onPress: () => Linking.openSettings() }]);
      } else if (!r.loc || !r.cam) {
        Alert.alert(tr('Разрешения не выданы'), tr('Откройте настройки приложения и включите «Камеру» и «Местоположение».'), [{ text: tr('Открыть настройки'), onPress: () => Linking.openSettings() }, { text: tr('Позже') }]);
      }
    } finally { setBusy(false); }
  };
  return (
    <Card style={{ borderLeftWidth: 4, borderLeftColor: allOk ? C.ok : C.warn }}>
      <H2>{allOk ? tr('Разрешения выданы') : tr('Нужны разрешения')}</H2>
      {row(p.loc, tr('Местоположение'))}
      {office ? null : row(p.bg, tr('Местоположение «всегда» (для маршрута рабочего дня)'))}
      {row(p.cam, tr('Камера'))}
      {row(p.gps, tr('GPS включён на телефоне'))}
      {!permOk ? <Muted>{tr('Без них приложение не сможет отмечать приход, уход и выезды.')}</Muted> : null}
      {!permOk ? <Btn title={tr('Выдать разрешения')} onPress={ask} busy={busy} /> : null}
      {!permOk && p.loc ? <Btn kind="ghost" title={tr('Открыть настройки приложения')} onPress={() => Linking.openSettings()} /> : null}
    </Card>
  );
}

/* ---------------- анкета ---------------- */
function Register({ ctx }) {
  const [f, setF] = useState({ name: '', carModel: '', carPlate: '', fuel: 'petrol', norm: '', tank: '' });
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const phone = '+' + ctx.phone;
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const send = async () => {
    if (!f.name.trim()) return Alert.alert(tr('Анкета'), tr('Укажите имя и фамилию'));
    if (!f.carModel.trim() || !num(f.norm)) return Alert.alert(tr('Анкета'), tr('Укажите машину и расход на 100 км'));
    if (!ok) return Alert.alert(tr('Анкета'), tr('Нужно согласие'));
    setBusy(true);
    try {
      await rpc('register', { p_name: f.name, p_phone: phone, p_car_model: f.carModel, p_car_plate: f.carPlate, p_fuel_type: f.fuel, p_norm: num(f.norm), p_tank: num(f.tank), p_device: deviceId() });
      await askPermissions();
      await ctx.load();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Header title="Arev Service" sub={tr('Анкета сотрудника')} />
      <Page>
        <H1>{tr('Анкета сотрудника')}</H1>
        <Muted>{tr('Заполните один раз. Анкета привязывается к этому телефону. После проверки руководителем можно работать.')}</Muted>
        <Field label={tr('Имя и фамилия')} value={f.name} onChangeText={set('name')} />
        <Card>
          <Label>{tr('Машина')}</Label>
          <Field label={tr('Марка и модель')} value={f.carModel} onChangeText={set('carModel')} placeholder="Toyota Prius" />
          <Field label={tr('Номер')} value={f.carPlate} onChangeText={set('carPlate')} placeholder="35 XX 123" autoCapitalize="characters" />
          <FuelSeg value={f.fuel} onChange={set('fuel')} />
          <Field label={tr('Расход на 100 км, ') + (f.fuel === 'gas' ? tr('кг') : tr('л'))} value={f.norm} onChangeText={set('norm')} keyboardType="decimal-pad" />
          <Field label={tr('Объём бака, ') + (f.fuel === 'gas' ? tr('кг') : tr('л'))} value={f.tank} onChangeText={set('tank')} keyboardType="decimal-pad" />
        </Card>
        <Pressable onPress={() => setOk(!ok)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: C.pine, backgroundColor: ok ? C.pine : 'transparent', marginTop: 2 }} />
          <Muted style={{ flex: 1 }}>{tr('Согласен, что во время рабочего дня записывается моё местоположение, а фото одометра, чеков и работ сохраняются с координатами и временем и сверяются с выпиской по топливной карте.')}</Muted>
        </Pressable>
        <Btn title={tr('Отправить')} onPress={send} busy={busy} big />
        <Btn kind="ghost" title={tr('Выйти')} onPress={() => { stopTrack().catch(() => {}); signOutHere(); }} />
      </Page>
    </>
  );
}
const num = (v) => { const n = parseFloat(String(v || '').replace(',', '.')); return isFinite(n) && n > 0 ? n : null; };

function FuelSeg({ value, onChange }) {
  const opts = [['petrol', tr('Бензин')], ['gas', tr('Метан')], ['lpg', tr('Пропан')], ['diesel', tr('Дизель')]];
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: C.ink }}>{tr('Топливо')}</Text>
      <View style={{ flexDirection: 'row', backgroundColor: C.surface2, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 3, gap: 3 }}>
        {opts.map((o) => (
          <Pressable key={o[0]} onPress={() => onChange(o[0])} style={{ flex: 1, paddingVertical: 9, borderRadius: 9, backgroundColor: value === o[0] ? C.surface : 'transparent', alignItems: 'center' }}>
            <Text style={{ fontSize: 13.5, color: value === o[0] ? C.ink : C.muted, fontWeight: value === o[0] ? '700' : '400' }}>{o[1]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Первый запуск без интернета: данных ещё нет, анкету показывать нельзя
function Offline({ ctx }) {
  return (
    <>
      <Header title="Arev Service" />
      <Page onRefresh={ctx.refresh} refreshing={ctx.refreshing}>
        <H1>{tr('Нет связи')}</H1>
        <Flag kind="warn">{tr('Не удалось загрузить данные. Проверьте интернет и попробуйте ещё раз.')}</Flag>
        <Btn title={tr('Попробовать ещё раз')} onPress={ctx.refresh} />
      </Page>
    </>
  );
}

function Waiting({ ctx }) {
  const s = ctx.st.staff;
  const txt = s.status === 'pending' ? tr('Руководитель проверит анкету. После подтверждения здесь появится кнопка «Начало рабочего дня».')
    : s.status === 'blocked' ? tr('Доступ приостановлен. ') + (s.note || tr('Свяжитесь с офисом.')) : tr('Анкета не одобрена. ') + (s.note || tr('Свяжитесь с офисом.'));
  return (
    <>
      <Header title="Arev Service" sub={s.name} />
      <Page onRefresh={ctx.refresh} refreshing={ctx.refreshing}>
        <H1>{s.status === 'pending' ? tr('Анкета на проверке') : tr('Нет доступа')}</H1>
        <Flag kind={s.status === 'pending' ? 'note' : 'warn'}>{txt}</Flag>
        {s.status === 'pending' ? <PermCard always office={s.kind === 'office'} /> : null}
        <Btn kind="ghost" title={tr('Проверить ещё раз')} onPress={ctx.refresh} />
        <Btn kind="ghost" title={tr('Выйти')} onPress={() => { stopTrack().catch(() => {}); signOutHere(); }} />
      </Page>
    </>
  );
}

/* ---------------- главный экран ---------------- */
function Home({ ctx }) {
  const { st, nav } = ctx;
  const sh = st.open;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);
  const first = String(st.staff.name).split(' ')[0];
  const greet = (() => { const h = new Date().getHours(); return h < 5 ? tr('Доброй ночи') : h < 12 ? tr('Доброе утро') : h < 18 ? tr('Добрый день') : tr('Добрый вечер'); })();
  const mine = st.mine.filter((t) => ['assigned', 'enroute', 'onsite'].includes(t.status));
  const tasks = st.tasks;
  const tLeft = tasks.filter((t) => t.status === 'new').length;
  const fuelL = st.fuelToday.reduce((a, r) => a + (+r.liters || 0), 0);
  const unit = st.staff.fuel_type === 'gas' ? tr('кг') : tr('л');
  const isOff = st.staff.kind === 'office';
  const myObj = (st.places || []).filter((x) => x.holder_id === ctx.uid && !x.stage_done).length;
  const narrowW = useWindowDimensions().width < 360;

  if (!sh) {
    const last = st.shifts.find((x) => x.end_at);
    const doneToday = last && new Date(last.start_at).toDateString() === new Date().toDateString();
    return (
      <Page onRefresh={ctx.refresh} refreshing={ctx.refreshing}>
        <PermCard office={isOff} />
        <NotifyCard />
        <BadPhotos ctx={ctx} />
        <View style={{ backgroundColor: C.pine, borderRadius: 28, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {isOff ? (
              <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: C.pine, fontWeight: '800', fontSize: 17 }}>{initials(st.staff.name)}</Text>
              </View>
            ) : (
              <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon3 name="car" size={56} /></View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.pineInk, fontSize: 21, fontWeight: '700' }}>{greet}, {first}</Text>
              <Text style={{ color: C.pineInk, opacity: 0.75 }}>{new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            </View>
          </View>
          {doneToday ? (
            <Text style={{ color: C.pineInk, opacity: 0.85 }}>{tr('Рабочий день на сегодня закончен в')}{' '}{hm(last.end_at)}{tr('. Хорошего вечера!')}</Text>
          ) : (
            <Text style={{ color: C.pineInk, opacity: 0.85 }}>{WEB ? tr('Придя на работу, нажмите «Начало рабочего дня». Время запишется автоматически.') : isOff ? tr('Придя на работу, нажмите «Начало рабочего дня». Время и место запишутся автоматически.') : tr('Начните рабочий день в офисе: сфотографируйте одометр и введите показания. Место и время запишутся автоматически.')}</Text>
          )}
          <Btn title={doneToday ? tr('Начать ещё один рабочий день') : tr('Начало рабочего дня')} onPress={() => nav('shift')} big />
        </View>
        {isOff ? null : <FuelCard ctx={ctx} />}
        <MyObjects ctx={ctx} limit={3} />
        {tasks.length ? <TaskList ctx={ctx} tasks={tasks} preview /> : null}
        {last ? (
          <Card>
            <Label>{tr('Прошлый рабочий день')}</Label>
            <Row icon="time" title={new Date(last.start_at).toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'long' }) + ', ' + hm(last.start_at) + '–' + hm(last.end_at)}
              sub={last.end_odo != null ? tr('Одометр ') + last.end_odo + tr(' км') + (last.start_odo != null && last.end_odo >= last.start_odo && !last.no_car && !last.ride_with ? ' · ' + tr('пробег') + ' ' + (last.end_odo - last.start_odo) + tr(' км') : '') : undefined} last />
          </Card>
        ) : null}
        <CallOffice cfg={st.cfg} />
      </Page>
    );
  }
  const mins = Math.max(0, Math.round((Date.now() - new Date(sh.start_at).getTime()) / 60000));
  const checks = [
    { done: true, text: tr('Рабочий день начат'), sub: tr('в ') + hm(sh.start_at) },
    tasks.length ? { done: !tLeft, text: tr('Задачи на сегодня'), sub: (tasks.length - tLeft) + tr(' из ') + tasks.length + tr(' выполнено') } : null,
    { done: false, text: isOff ? tr('Конец рабочего дня') : tr('Конец рабочего дня в офисе'), sub: isOff ? tr('отметьте, когда уходите') : tr('фото одометра') },
  ].filter(Boolean);
  return (
    <Page onRefresh={ctx.refresh} refreshing={ctx.refreshing}>
      <PermCard office={isOff} />
      <NotifyCard />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 28, paddingVertical: 14 }}>
        <Ring size={narrowW ? 104 : 132} part={mins / 480}>
          <Text style={{ color: C.ink, fontSize: 28, fontWeight: '800' }}>{Math.floor(mins / 60)}:{p2(mins % 60)}</Text>
          <Text style={{ color: C.muted, fontSize: 11 }}>{tr('в работе')}</Text>
        </Ring>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{greet}, {first}</Text>
          <Text style={{ color: C.ink, fontSize: narrowW ? 14.5 : 16, fontWeight: '700' }}>{tr('Рабочий день идёт · с')}{' '}{hm(sh.start_at)}</Text>
          {!isOff && sh.start_odo != null ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Одометр ')}{sh.start_odo}{tr(' км')}</Text> : null}
          {!isOff && sh.no_car ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Сегодня без машины')}</Text> : null}
          {st.nTasks ? (
            <Tap onPress={() => ctx.goTab('tasks')} style={{ alignSelf: 'flex-start', backgroundColor: C.sun, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ color: C.sunInk, fontSize: 12, fontWeight: '700' }}>{tr('Задачи')}: {st.nTasks}</Text>
            </Tap>
          ) : null}
        </View>
      </Card>
      {ctx.boxN ? <Flag kind="warn">{tr('Без интернета сохранено фото:')}{' '}{ctx.boxN}{tr('. Они отправятся сами, когда появится связь.')}</Flag> : null}
      <BadPhotos ctx={ctx} />
      <Btn kind="dark" title={tr('Конец рабочего дня')} onPress={() => nav('shift')} />
      {isOff ? null : <FuelCard ctx={ctx} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {isOff ? <QuickTile i3="house" title={tr('Объекты')} badge={myObj || null} onPress={() => ctx.goTab('objects')} /> : <QuickTile i3="fuel" title={tr('Топливо')} onPress={() => nav('fuel')} />}
        <QuickTile i3="handshake" title={tr('Клиенты')} badge={st.myLeads || null} onPress={() => nav('clients')} />
        <QuickTile i3="coins" title={tr('Деньги')} badge={(st.cashPend || 0) + (st.ackN || 0) || null} onPress={() => nav('cash')} />
        <QuickTile i3="wrench" title={tr('Обслуживание')} badge={mine.length + st.pool.length || null} onPress={() => nav('service')} />
      </View>
      <MyObjects ctx={ctx} limit={3} />
      {tasks.length ? <TaskList ctx={ctx} tasks={tasks} /> : null}
      <ReqCard ctx={ctx} />
      <CallOffice cfg={st.cfg} />
    </Page>
  );
}

function QuickTile({ i3, title, onPress, badge }) {
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={{ flexGrow: 1, flexShrink: 1, flexBasis: '45%', minHeight: 104, borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: 10 }}>
      <Icon3 name={i3} size={44} />
      <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '700', fontSize: 13.5, textAlign: 'center', lineHeight: 17 }}>{title}</Text>
      {badge ? <View style={{ position: 'absolute', top: 8, right: 8, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.sunInk, fontSize: 12, fontWeight: '800' }}>{badge}</Text></View> : null}
    </Tap>
  );
}

// «Расход на объект»: сначала выбрать объект, затем обычное окно запроса денег по объекту
function ObjExpScreen({ ctx }) {
  const { st, uid, nav } = ctx;
  const d = deriveObjects(st, uid);
  const seen = {};
  // объекты видят все сотрудники: сначала свои, потом остальные действующие
  const list = [...(d.mine || []), ...(d.live || [])].filter((p) => p && !seen[p.id] && (seen[p.id] = 1));
  const [pid, setPid] = useState(null);
  const [p, setP] = useState(null);
  const chosen = list.find((o) => o.id === pid) || null;
  return (
    <Page>
      <Card>
        <H2>{tr('На какой объект расход')}</H2>
        <ObjectSelect places={list} value={pid} onChange={setPid} uid={uid} />
        {list.length ? <Btn big title={tr('Попросить деньги')} onPress={() => setP(chosen)} disabled={!chosen} /> : <Muted>{tr('Объектов пока нет.')}</Muted>}
      </Card>
      <ReqSheet open={!!p} p={p || {}} onClose={() => setP(null)} onDone={() => nav('req')} />
    </Page>
  );
}

// Заказы на обслуживание станций: мои и новые (раньше были на главной)
function ServiceScreen({ ctx }) {
  const { st, nav } = ctx;
  const mine = st.mine.filter((t) => ['assigned', 'enroute', 'onsite'].includes(t.status));
  return (
    <Page onRefresh={ctx.refresh} refreshing={ctx.refreshing}>
      {!mine.length && !st.pool.length ? <Card><T style={{ fontWeight: '700' }}>{tr('Заказов на обслуживание нет')}</T></Card> : null}
      {st.pool.length ? <H2>{tr('Новые заказы (')}{st.pool.length})</H2> : null}
      {st.pool.map((t) => (
        <Pressable key={t.id} onPress={() => nav('ticket', { id: t.id, pooled: t })}>
          <Card style={{ borderWidth: 2, borderColor: C.sun }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T style={{ fontWeight: '700', flex: 1 }}>{tr(CATS[t.category] || t.category)}</T><View style={{ flexDirection: 'row', gap: 6 }}>{t.urgent ? <Chip kind="bad">{tr('срочно')}</Chip> : null}<Chip kind="warn">{tr('Новый')}</Chip></View></View>
            <Muted>{t.address}</Muted>
            {t.est_min ? <T>{money(t.est_min)} – {money(t.est_max)}</T> : null}
          </Card>
        </Pressable>
      ))}
      {mine.length ? <H2>{mine.length > 1 ? tr('Мои заказы') : tr('Мой заказ')}</H2> : null}
      {mine.map((t) => (
        <Pressable key={t.id} onPress={() => nav('ticket', { id: t.id })}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Label>{t.num}{t.urgent ? tr(' · срочно') : ''}</Label><Chip kind={ST[t.status][1]}>{tr(ST[t.status][0])}</Chip></View>
            <T style={{ fontWeight: '700' }}>{tr(CATS[t.category] || t.category)}</T>
            <Muted>{t.address}</Muted>
            <T>{t.client_name} · {t.client_phone}</T>
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}

const REQ_ST = { new: ['У кассира', 'info'], forwarded: ['У директора', 'warn'], waiting: ['Директор просит подождать', 'warn'], approved: ['Одобрено: получите наличными у кассира', 'ok'], rejected: ['Отклонено директором', 'bad'], paid: ['Деньги выданы', 'ok'], cancelled: ['Отменено', 'note'] };
function ReqCard({ ctx }) {
  const rs = (ctx.st.reqs || []).slice(0, 3);
  if (!rs.length) return null;
  return (
    <Card>
      <H2>{tr('Мои запросы денег')}</H2>
      {rs.map((r) => {
        const s = REQ_ST[r.status] || [r.status, 'note'];
        const a = r.amount_approved && r.amount_approved !== r.amount_asked ? r.amount_approved : r.amount_asked;
        return (
          <Pressable key={r.id} onPress={() => ctx.nav('req')} style={{ paddingVertical: 6, gap: 3 }}>
            <T>{money(a)} · {r.purpose}</T>
            <Chip kind={s[1]}>{tr(s[0])}</Chip>
          </Pressable>
        );
      })}
      <Btn title={tr('Все запросы и история')} kind="ghost" onPress={() => ctx.nav('req')} />
    </Card>
  );
}

function CallOffice({ cfg }) {
  if (!cfg || !cfg.office_phone) return null;
  return (
    <Pressable onPress={() => callOffice(cfg)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10 }}>
      <Icon name="call" size={18} color={C.info} />
      <Text style={{ color: C.info, fontSize: 15, fontWeight: '600' }}>{tr('Позвонить в офис')}</Text>
    </Pressable>
  );
}

/* ---------------- задачи на день ---------------- */
function TaskList({ ctx, tasks, preview }) {
  const { st, nav } = ctx;
  const done = tasks.filter((t) => t.status === 'done').length;
  const placeName = (t) => { const p = st.places.find((x) => x.id === t.place_id); return p ? p.name : ''; };
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <H2>{tr('Задачи на сегодня')}</H2>
        <Chip kind={done === tasks.length ? 'ok' : 'info'}>{done}{' '}{tr('из')}{' '}{tasks.length}</Chip>
      </View>
      {tasks.map((t, i) => (
        <View key={t.id} style={{ gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? 10 : 0 }}>
          <Pressable onPress={() => { ctx.setOpenTask(t.id); ctx.goTab('tasks'); }} accessibilityRole="button" accessibilityLabel={tr('Задание') + ': ' + t.title} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', minHeight: 44 }}>
            <Icon name={t.status === 'done' ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={t.status === 'done' ? C.ok : C.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '700', color: t.status === 'done' ? C.muted : C.ink }}>{t.title}</Text>
              {placeName(t) ? <Text numberOfLines={1} style={{ color: C.muted, fontSize: 13.5 }}>{placeName(t)}</Text> : null}
              {t.status === 'done' ? <Text style={{ color: C.ok, fontSize: 13 }}>{tr('Выполнено в')}{' '}{hm(t.done_at)}</Text> : null}
            </View>
            <Icon name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
          {t.status === 'new' && !preview ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn kind="ghost" icon="navigate" title={tr('Маршрут')} onPress={() => mapsTo(t.lat, t.lng, placeName(t) || t.title)} style={{ flex: 1, paddingHorizontal: 8 }} />
              <Btn kind="dark" icon="checkmark" title={tr('Выполнено')} onPress={() => nav('task', { id: t.id })} style={{ flex: 1.5, paddingHorizontal: 8 }} />
            </View>
          ) : null}
        </View>
      ))}
      {preview ? <Muted>{tr('Отмечать задачи можно после начала рабочего дня.')}</Muted> : null}
    </Card>
  );
}

function TaskScreen({ ctx, id }) {
  const { st, uid, load, nav } = ctx;
  const t = st.tasks.find((x) => x.id === id);
  const [cam, setCam] = useState(false);
  const [shot, setShot] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!t) return <Page><Muted>{tr('Задача не найдена или уже выполнена.')}</Muted><Btn kind="ghost" title={tr('На главную')} onPress={() => nav('home')} /></Page>;
  const place = st.places.find((x) => x.id === t.place_id);
  const target = t.lat != null ? { lat: t.lat, lng: t.lng } : null;
  const lim = (place && place.radius) || st.cfg.client_radius || 200;
  const onShot = async (uri) => {
    try {
      const fix = await getFix();
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      const up = await uploadPhoto(uri, uid, 'task');
      setShot({ ...up, fix, dist: distM(fix, target) }); setCam(false);
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const submit = async () => {
    setBusy(true);
    try {
      const fx = shot ? shot.fix : await getFix();
      if (fx.mocked) { setBusy(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      await rpc('complete_task', { p_id: t.id, p_photo: shot ? shot.path : null, p_lat: fx.lat, p_lng: fx.lng, p_acc: fx.acc, p_mocked: fx.mocked, p_device: deviceId(), p_note: note });
      AsyncStorage.setItem('arev.lastWork', String(Date.now())).catch(() => {});
      await load();
      nav('home');
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const far = shot && shot.dist != null && shot.dist > lim;
  return (
    <Page>
      <Label>{tr('Задача на сегодня')}</Label>
      <H1>{t.title}</H1>
      <Card>
        {place ? <Row icon="location" title={place.name} sub={t.note || undefined} last /> : t.note ? <T>{t.note}</T> : null}
        <Btn kind="ghost" title={tr('Маршрут в Google Maps')} onPress={() => mapsTo(t.lat, t.lng, (place && place.name) || t.title)} />
      </Card>
      <Card>
        <T style={{ fontWeight: '700' }}>{tr('Фото (по желанию)')}</T>
        {shot ? <Image source={{ uri: shot.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }} /> : null}
        {shot ? (shot.dist == null ? <Flag kind="note">{tr('Координаты сохранены')}</Flag> : far ? <Flag kind="bad">{fDist(shot.dist)}{' '}{tr('от точки задачи. Отметка будет записана с отклонением.')}</Flag> : <Flag kind="ok">{tr('На месте ·')}{' '}{fDist(shot.dist)}</Flag>) : null}
        <Btn kind="ghost" title={shot ? tr('Переснять') : tr('Прикрепить фото')} onPress={() => setCam(true)} />
        <Field label={tr('Комментарий (не обязательно)')} value={note} onChangeText={setNote} placeholder={tr('Почистил 24 панели')} />
      </Card>
      <Btn title={tr('Задача выполнена')} big busy={busy} onPress={submit} />
      <CameraSheet visible={cam} title={tr('Работа выполнена')} onClose={() => setCam(false)} onShot={onShot} />
    </Page>
  );
}

/* ---------------- начало и конец смены ---------------- */
function ShiftScreen({ ctx }) {
  const { st, uid, load, nav } = ctx;
  const sh = st.open;
  const ending = !!sh;
  const isOff = st.staff.kind === 'office';
  const [cam, setCam] = useState(false);
  const [shot, setShot] = useState(null); // {path, uri, fix, dist}
  const [odo, setOdo] = useState('');
  const [busy, setBusy] = useState(false);
  const [ofix, setOfix] = useState(null); // офисный сотрудник: {fix, dist}
  const [locBusy, setLocBusy] = useState(false);
  // без машины: начало — по выбору работника, конец — если день так начат (сам или директором)
  const openSh = sh;
  const [noCar, setNoCar] = useState(!!(ending && openSh && openSh.no_car));
  const loc = isOff || noCar;   // день отмечается только временем и местом, без одометра
  const office = st.cfg.office_lat != null ? { lat: st.cfg.office_lat, lng: st.cfg.office_lng } : null;
  const radius = st.cfg.office_radius || 150;
  const prev0 = (st.shifts.find((x) => x.end_at && x.end_odo != null) || {}).end_odo;
  // машины: основная (id = null) + дополнительные; выбор — только в начале дня
  const [cars, setCars] = useState(null);
  const [car, setCar] = useState(null);
  const [addCar, setAddCar] = useState(false);
  const [cName, setCName] = useState('');
  const [cPlate, setCPlate] = useState('');
  const [cFuel, setCFuel] = useState('petrol');
  const loadCars = async () => { try { const r = await rpc('my_vehicles'); if (Array.isArray(r)) setCars(r); } catch (e) { setCars(null); } };
  useEffect(() => { if (!isOff && !ending) loadCars(); }, []);
  const curCar = cars ? cars.find((x) => (x.id || null) === car) : null;
  const prev = cars ? (curCar ? curCar.last_odo : null) : prev0;
  const saveCar = async () => {
    if (!cName.trim()) return Alert.alert(tr('Машина'), tr('Впишите марку и модель'));
    setBusy(true);
    try { const r = await rpc('my_vehicle_add', { p_name: cName.trim(), p_plate: cPlate.trim() || null, p_fuel: cFuel, p_norm: null }); setAddCar(false); setCName(''); setCPlate(''); await loadCars(); if (r && r.id) setCar(r.id); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };

  // офисному сотруднику фото не нужно: определяем место и отмечаем время
  const locate = async () => {
    setLocBusy(true);
    try {
      const fix = await getFix();
      if (fix.mocked) { setOfix(null); return Alert.alert(tr('Подмена местоположения'), tr('На телефоне включена подмена местоположения. Отключите её в настройках и попробуйте снова.')); }
      setOfix({ fix, dist: distM(fix, office) });
    } catch (e) { setOfix(null); Alert.alert(tr('Не получилось'), errText(e)); } finally { setLocBusy(false); }
  };
  useEffect(() => { if (loc && !WEB) locate(); }, [noCar]);

  const onShot = async (uri) => {
    try {
      const fix = await getFix();
      if (fix.mocked) {
        setCam(false);
        return Alert.alert(tr('Подмена местоположения'), tr('На телефоне включена подмена местоположения. Отключите её в настройках и сфотографируйте снова.'));
      }
      const up = await uploadPhoto(uri, uid, ending ? 'odo-end' : 'odo-start');
      setShot({ ...up, fix, dist: distM(fix, office) });
      setCam(false);
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  // с компьютера: только время, место не определяется (как на прежней странице)
  const webMark = async () => {
    setBusy(true);
    try { await rpc('web_shift', { p_action: ending ? 'out' : 'in' }); await load(); flash(ending ? tr('Рабочий день закончен') : tr('Рабочий день начат')); nav('home'); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const submit = async (force) => {
    const v = parseInt(String(odo).replace(/\D/g, ''), 10);
    if (loc) { if (!ofix) return Alert.alert(tr('Место'), tr('Сначала определите местоположение')); }
    else {
      if (!shot) return Alert.alert(tr('Фото'), tr('Сфотографируйте одометр'));
      if (!v) return Alert.alert(tr('Одометр'), tr('Введите показания одометра'));
    }
    setBusy(true);
    try {
      const wifi = await officeWifiOk(st.cfg.office_wifi);
      const src = loc ? ofix : shot;
      const args = { p_odo: loc ? null : v, p_photo: loc ? null : shot.path, p_lat: src.fix.lat, p_lng: src.fix.lng, p_acc: src.fix.acc, p_mocked: src.fix.mocked, p_wifi_ok: wifi, p_device: deviceId() };
      if (!loc && !ending && car) args.p_vehicle = car;
      const nc = { p_lat: args.p_lat, p_lng: args.p_lng, p_acc: args.p_acc, p_mocked: args.p_mocked, p_wifi_ok: wifi, p_device: args.p_device };
      if (isOff) { await rpc(ending ? 'end_shift' : 'start_shift', args); }
      else if (noCar && ending) { await flushAllTrack(); await rpc('end_shift_nocar', nc); await stopTrack(); }
      else if (noCar) { await rpc('start_shift_nocar', nc); await startTrack(); }
      else if (ending) { await flushAllTrack(); await rpc('end_shift', args); await stopTrack(); }
      else {
        await rpc('start_shift', args);
        const ok = await startTrack();
        if (!ok) Alert.alert(tr('Разрешите местоположение «Всегда»'), tr('Без этого маршрут рабочего дня не записывается, и руководитель это увидит. Откройте настройки приложения → Разрешения → Местоположение → «Разрешить всегда».'), [{ text: tr('Открыть настройки'), onPress: () => Linking.openSettings() }, { text: tr('Позже') }]);
      }
      await load();
      flash(ending ? tr('Рабочий день закончен') : tr('Рабочий день начат'));
      nav('home');
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  if (WEB) {
    return (
      <Page>
        <H1>{ending ? tr('Конец рабочего дня') : tr('Начало рабочего дня')}</H1>
        <Card><T style={{ fontWeight: '700' }}>{tr('Время запишется в момент нажатия кнопки.')}</T></Card>
        <Btn title={ending ? tr('Конец рабочего дня') : tr('Начало рабочего дня')} kind={ending ? 'dark' : 'primary'} onPress={webMark} busy={busy} big />
      </Page>
    );
  }
  if (loc) {
    const d = ofix && ofix.dist;
    const farO = d != null && d > radius;
    return (
      <Page>
        <H1>{ending ? tr('Конец рабочего дня') : tr('Начало рабочего дня')}</H1>
        {noCar ? (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon3 name="walk" size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontWeight: '700' }}>{tr('Сегодня без машины')}</T>
                <Muted>{tr('Одометр не нужен, топливо за этот день не считается. Директор увидит, что день без машины.')}</Muted>
              </View>
            </View>
            {ending ? null : <Btn kind="ghost" title={tr('Я на машине')} onPress={() => setNoCar(false)} />}
          </Card>
        ) : null}
        <Card>
          <T style={{ fontWeight: '700' }}>{tr('Ваше местоположение')}</T>
          <Muted>{tr('Время и место запишутся в момент нажатия кнопки.')}</Muted>
          {locBusy ? <Flag kind="note">{tr('Определяю местоположение…')}</Flag> : !ofix ? <Flag kind="warn">{tr('Местоположение не определено')}</Flag> : d == null ? <Flag kind="note">{tr('Координаты сохранены')}</Flag> : farO ? <Flag kind="bad">{fDist(d)}{' '}{tr('от офиса. Отметка будет записана с отклонением.')}</Flag> : <Flag kind="ok">{tr('В офисе ·')}{' '}{fDist(d)}</Flag>}
          <Btn kind="ghost" title={tr('Обновить местоположение')} onPress={locate} busy={locBusy} />
        </Card>
        <Btn title={ending ? tr('Конец рабочего дня') : tr('Начало рабочего дня')} kind={ending ? 'dark' : 'primary'} onPress={submit} busy={busy} big />
      </Page>
    );
  }
  const far = shot && shot.dist != null && shot.dist > radius;
  return (
    <Page>
      <H1>{ending ? tr('Конец рабочего дня') : tr('Начало рабочего дня')}</H1>
      {ending ? null : (
        <Tap onPress={() => setNoCar(true)} accessibilityRole="button" accessibilityLabel={tr('Сегодня без машины')} style={{ minHeight: 64, borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 }}>
          <Icon3 name="walk" size={40} />
          <View style={{ flex: 1 }}><Text style={{ color: C.ink, fontWeight: '700', fontSize: 15.5 }}>{tr('Сегодня без машины')}</Text><Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('нажмите, если приехали не на своей машине')}</Text></View>
          <Icon name="chevron-forward" size={20} color={C.muted} />
        </Tap>
      )}
      {!ending && cars ? (
        <Card>
          <T style={{ fontWeight: '700' }}>{tr('На какой машине сегодня')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cars.map((x) => { const on = (x.id || null) === car; return (
              <Pressable key={x.id || 'main'} onPress={() => setCar(x.id || null)} accessibilityRole="button" style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: on ? C.pine : C.surface2, borderWidth: 1, borderColor: on ? C.pine : C.line }}>
                <Text style={{ color: on ? C.pineInk : C.ink, fontWeight: '700' }}>{x.name}</Text>
                {x.plate ? <Text style={{ color: on ? C.pineInk : C.muted, fontSize: 12 }}>{x.plate}</Text> : null}
              </Pressable>); })}
          </View>
          {addCar ? (
            <View style={{ gap: 8 }}>
              <Field label={tr('Марка и модель')} value={cName} onChangeText={setCName} maxLength={80} />
              <Field label={tr('Номер')} value={cPlate} onChangeText={setCPlate} maxLength={20} autoCapitalize="characters" />
              <Label>{tr('Топливо')}</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[['petrol', 'Бензин'], ['lpg', 'Пропан'], ['gas', 'Метан'], ['diesel', 'Дизель']].map(([k, l]) => (
                  <Pressable key={k} onPress={() => setCFuel(k)} accessibilityRole="button" style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: cFuel === k ? C.pine : C.surface2, borderWidth: 1, borderColor: cFuel === k ? C.pine : C.line }}>
                    <Text style={{ color: cFuel === k ? C.pineInk : C.ink, fontWeight: '600' }}>{tr(l)}</Text>
                  </Pressable>))}
              </View>
              <Btn title={tr('Сохранить машину')} kind="dark" onPress={saveCar} busy={busy} />
              <Btn title={tr('Отмена')} kind="ghost" onPress={() => setAddCar(false)} />
            </View>
          ) : <Btn title={tr('＋ Добавить машину')} kind="ghost" onPress={() => setAddCar(true)} />}
        </Card>
      ) : null}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon3 name="speedo" size={38} /><T style={{ fontWeight: '700', flex: 1 }}>{tr('1. Фото одометра')}</T></View>
        <Muted>{ending ? tr('Сфотографируйте одометр в офисе. Если в офис не возвращаетесь, закончите рабочий день там, где вы сейчас: место будет видно руководителю на карте.') : tr('Сфотографируйте одометр у офиса.')}{' '}{tr('Место и время запишутся вместе с фото.')}</Muted>
        {shot ? <Image source={{ uri: shot.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }} /> : null}
        {shot ? (shot.dist == null ? <Flag kind="note">{tr('Координаты сохранены')}</Flag> : far ? <Flag kind="bad">{fDist(shot.dist)}{' '}{tr('от офиса. Отметка будет записана с отклонением.')}</Flag> : <Flag kind="ok">{tr('В офисе ·')}{' '}{fDist(shot.dist)}</Flag>) : null}
        <Btn kind={shot ? 'ghost' : 'dark'} title={shot ? tr('Переснять') : tr('Сфотографировать одометр')} onPress={() => setCam(true)} />
      </Card>
      <Card>
        <Field label={tr('2. Показания одометра, км')} value={odo} onChangeText={setOdo} keyboardType="number-pad" placeholder={String(ending ? sh.start_odo : prev || '')} />
        {ending ? <Muted>{tr('Утром было')}{' '}{sh.start_odo}{' '}{tr('км.')}</Muted> : prev ? <Muted>{tr('Прошлым вечером было')}{' '}{prev}{' '}{tr('км.')}</Muted> : null}
      </Card>
      <Btn title={ending ? tr('Конец рабочего дня') : tr('Начало рабочего дня')} kind={ending ? 'dark' : 'primary'} onPress={submit} busy={busy} big />
      <CameraSheet visible={cam} title={tr('Одометр')} onClose={() => setCam(false)} onShot={onShot} />
    </Page>
  );
}

/* ---------------- заправка ---------------- */
function FuelScreen({ ctx }) {
  const { st, uid, load, nav } = ctx;
  const [cam, setCam] = useState(false);
  const [shot, setShot] = useState(null);
  const [liters, setLiters] = useState('');
  const [sum, setSum] = useState('');
  const [busy, setBusy] = useState(false);
  const [rcpt, setRcpt] = useState(false);   // чек показываем только по кнопке
  const unit = st.staff.fuel_type === 'gas' ? tr('кг') : tr('л');
  const onShot = async (uri) => {
    try {
      const fix = await getFix();
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      const up = await uploadPhoto(uri, uid, 'receipt');
      setShot({ ...up, fix }); setCam(false);
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const submit = async () => {
    const l = num(liters), a = parseInt(String(sum).replace(/\D/g, ''), 10);
    if (!shot) return Alert.alert(tr('Чек'), tr('Сфотографируйте чек'));
    if (!l) return Alert.alert(tr('Объём'), tr('Укажите, сколько залито'));
    if (!a) return Alert.alert(tr('Сумма'), tr('Укажите сумму из чека'));
    const save = async () => {
      setBusy(true);
      try {
        await rpc('add_fuel', { p_liters: l, p_amount: a, p_photo: shot.path, p_lat: shot.fix.lat, p_lng: shot.fix.lng, p_acc: shot.fix.acc, p_mocked: shot.fix.mocked, p_device: deviceId() });
        await load(); nav('home');
      } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
    };
    if (st.staff.tank && l > st.staff.tank * 1.05) {
      return Alert.alert(tr('Больше, чем бак'), tr('Указано ') + l + ' ' + unit + tr(', а бак ') + st.staff.tank + tr('. Проверьте цифры. Если всё верно, заправка будет отмечена для руководителя.'), [{ text: tr('Исправить') }, { text: tr('Сохранить'), onPress: save }]);
    }
    save();
  };
  if (!rcpt) return (
    <Page>
      <Card>
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <Icon3 name="fuel" size={72} />
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19, textAlign: 'center' }}>{tr('Нужны деньги на топливо?')}</Text>
        </View>
        <Btn big title={tr('Запросить деньги на топливо')} onPress={() => (officeId() ? nav('obj', { id: officeId(), form: 'fuel' }) : nav('req', { fuel: 1 }))} />
      </Card>
      <Btn kind="ghost" icon="receipt-outline" title={tr('Добавить чек заправки')} onPress={() => setRcpt(true)} />
    </Page>
  );
  return (
    <Page>
      <H1>{tr('Заправка')}</H1>
      <Muted>{tr('Каждая заправка сверяется с выпиской по топливной карте и с рабочим пробегом.')}</Muted>
      <Card>
        <T style={{ fontWeight: '700' }}>{tr('1. Фото чека')}</T>
        {shot ? <Image source={{ uri: shot.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 10 }} /> : null}
        <Btn kind={shot ? 'ghost' : 'dark'} title={shot ? tr('Переснять') : tr('Сфотографировать чек')} onPress={() => setCam(true)} />
      </Card>
      <Card>
        <T style={{ fontWeight: '700' }}>{tr('2. Как в чеке')}</T>
        <Field label={st.staff.fuel_type === 'gas' ? tr('Килограммов') : tr('Литров')} value={liters} onChangeText={setLiters} keyboardType="decimal-pad" />
        <Field label={tr('Сумма, ֏')} value={sum} onChangeText={setSum} keyboardType="number-pad" />
      </Card>
      <Btn title={tr('Сохранить заправку')} onPress={submit} busy={busy} big />
      <CameraSheet visible={cam} title={tr('Чек')} onClose={() => setCam(false)} onShot={onShot} />
    </Page>
  );
}

/* ---------------- касса ---------------- */
function CashScreen({ ctx }) {
  const { st, uid, load } = ctx;
  const cashier = !!st.staff.is_cashier;
  const [rows, setRows] = useState([]);
  const [bal, setBal] = useState(null);
  const [people, setPeople] = useState([]);
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState(null);
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [tAmt, setTAmt] = useState('');
  const [tSrc, setTSrc] = useState('');
  const [dispute, setDispute] = useState(null);
  const [dnote, setDnote] = useState('');
  const [mo, setMo] = useState(0);
  const refresh = useCallback(async () => {
    const now = new Date();
    const m0 = new Date(now.getFullYear(), now.getMonth() + mo, 1), m1 = new Date(now.getFullYear(), now.getMonth() + mo + 1, 1);
    const { data } = await supabase.from('cash_ledger').select('*').eq('kind', 'issue').gte('at', m0.toISOString()).lt('at', m1.toISOString()).order('at', { ascending: false }).limit(300);
    setRows(data || []);
    if (cashier) {
      try { setBal(await rpc('cash_balance')); setPeople((await rpc('cash_people')) || []); } catch (e) {}
    }
    load();
  }, [cashier, mo]);
  useEffect(() => { refresh(); }, [refresh]);
  const act = async (fn, okMsg) => {
    setBusy(true);
    try { await fn(); if (okMsg) flash(okMsg); await refresh(); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const mineIn = rows.filter((r) => r.staff_id === uid && !r.voided_at);
  const pend = mineIn.filter((r) => r.status === 'pending');
  const sum = parseInt(String(amount).replace(/\D/g, ''), 10) || 0;
  const issue = () => {
    if (!who) return Alert.alert(tr('Кому'), tr('Выберите сотрудника или «Офис»'));
    if (!sum) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    if (!purpose.trim()) return Alert.alert(tr('За что'), tr('Впишите, за что выданы деньги'));
    Alert.alert(tr('Отправить директору на подтверждение?'), (who.office ? tr('Офис') : who.name) + '\n' + money(sum) + '\n' + purpose.trim(), [
      { text: tr('Отмена'), style: 'cancel' },
      { text: tr('Отправить'), onPress: () => act(async () => {
        await rpc('req_cashier_create', { p_staff: who.office ? null : who.id, p_amount: sum, p_purpose: purpose.trim(), p_note: null, p_device: deviceId() });
        setWho(null); setAmount(''); setPurpose('');
      }, tr('Отправлено директору. Выдать можно после его одобрения.')) },
    ]);
  };
  const topup = () => {
    const a = parseInt(String(tAmt).replace(/\D/g, ''), 10) || 0;
    if (!a) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    if (!tSrc.trim()) return Alert.alert(tr('Откуда деньги'), tr('Впишите, откуда деньги'));
    Alert.alert(tr('Внести в кассу?'), money(a) + '\n' + tSrc.trim(), [
      { text: tr('Отмена'), style: 'cancel' },
      { text: tr('Внести'), onPress: () => act(async () => { await rpc('cash_topup', { p_amount: a, p_note: tSrc.trim(), p_device: deviceId() }); setTAmt(''); setTSrc(''); }, tr('Приход записан')) },
    ]);
  };
  const confirm = (r) => act(() => rpc('cash_confirm', { p_id: r.id, p_ok: true, p_note: null, p_device: deviceId() }), tr('Получение подтверждено'));
  const sendDispute = (r) => {
    if (!dnote.trim()) return Alert.alert(tr('Комментарий'), tr('Напишите, что не так'));
    act(async () => { await rpc('cash_confirm', { p_id: r.id, p_ok: false, p_note: dnote.trim(), p_device: deviceId() }); setDispute(null); setDnote(''); }, tr('Руководитель увидит ваше замечание'));
  };
  const voidIt = (r) => Alert.alert(tr('Отменить выдачу?'), (r.staff_name || '') + ' · ' + money(r.amount), [
    { text: tr('Нет'), style: 'cancel' },
    { text: tr('Отменить выдачу'), style: 'destructive', onPress: () => act(() => rpc('cash_void', { p_id: r.id, p_reason: 'Отменена кассиром' })) },
  ]);
  const mDate = new Date(new Date().getFullYear(), new Date().getMonth() + mo, 1);
  const mTitle = tr(MONTHS[mDate.getMonth()]) + ' ' + mDate.getFullYear();
  const gotSum = mineIn.filter((r) => r.status === 'confirmed').reduce((a, r) => a + r.amount, 0);
  const waitSum = mineIn.filter((r) => r.status === 'pending').reduce((a, r) => a + r.amount, 0);
  const outSum = rows.filter((r) => !r.voided_at).reduce((a, r) => a + r.amount, 0);
  const monthBar = (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => setMo(mo - 1)} hitSlop={12}><Icon name="chevron-back" /></Pressable>
        <T style={{ fontWeight: '700' }}>{mTitle}</T>
        <Pressable onPress={() => mo < 0 && setMo(mo + 1)} hitSlop={12}><Icon name="chevron-forward" color={mo < 0 ? C.ink : C.muted} /></Pressable>
      </View>
      <H1>{money(cashier ? outSum : gotSum)}</H1>
      <Muted>{cashier ? tr('выдано за месяц') : tr('получено за месяц')}{!cashier && waitSum ? ' · ' + tr('ждёт подтверждения: ') + money(waitSum) : ''}</Muted>
    </Card>
  );
  const stChip = (r) => (r.voided_at ? <Chip kind="note">{tr('Отменена')}</Chip> : r.status === 'confirmed' ? <Chip kind="ok">{tr('Получено')}</Chip> : r.status === 'disputed' ? <Chip kind="bad">{tr('Не получил')}</Chip> : <Chip kind="warn">{tr('Ждёт подтверждения')}</Chip>);
  const dt = (ts) => { const d = new Date(ts); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' ' + hm(ts); };
  return (
    <Page onRefresh={refresh} refreshing={false}>
      {st.ackN ? <Action icon="briefcase" kind="primary" title={tr('Ждут вашего подтверждения') + ': ' + st.ackN} sub={tr('заказы и платежи клиентов')} onPress={() => ctx.nav('order')} /> : null}
      {pend.length ? pend.map((r) => (
        <Card key={r.id}>
          <T style={{ fontWeight: '700', fontSize: 17 }}>{tr('Вам выдали ') + money(r.amount)}</T>
          <Muted>{tr(r.purpose || '') + (r.note ? ' · ' + r.note : '') + ' · ' + dt(r.at)}</Muted>
          {dispute === r.id ? (
            <>
              <Field label={tr('Что не так?')} value={dnote} onChangeText={setDnote} multiline />
              <Btn title={tr('Отправить замечание')} kind="danger" busy={busy} onPress={() => sendDispute(r)} />
              <Btn title={tr('Назад')} kind="ghost" onPress={() => setDispute(null)} />
            </>
          ) : (
            <>
              <Btn title={tr('Получил(а)')} busy={busy} onPress={() => confirm(r)} big />
              <Btn title={tr('Не получил(а) / сумма другая')} kind="ghost" onPress={() => { setDispute(r.id); setDnote(''); }} />
            </>
          )}
        </Card>
      )) : null}

      {cashier ? (
        <>
          <Card>
            <Label>{tr('Остаток в кассе')}</Label>
            <H1>{money(bal)}</H1>
            {bal != null && bal < 0 ? <Flag kind="bad">{tr('Выдано больше, чем внесено. Попросите руководителя внести пополнение.')}</Flag> : null}
          </Card>
          <Card>
            <T style={{ fontWeight: '700' }}>{tr('Выдать наличные')}</T>
            <Label>{tr('Кому')}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[{ id: '__office', name: tr('Офис'), office: true }].concat(people).map((p) => (
                <Pressable key={p.id} onPress={() => setWho(p)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: who && who.id === p.id ? C.pine : C.surface2 }}>
                  <Text style={{ color: who && who.id === p.id ? C.pineInk : C.ink, fontWeight: '600' }}>{p.name}</Text>
                </Pressable>
              ))}
            </View>
            <Field label={tr('Сумма, ֏')} value={amount} onChangeText={setAmount} keyboardType="number-pad" />
            <Field label={tr('За что выданы деньги')} value={purpose} onChangeText={setPurpose} placeholder={tr('впишите вручную')} maxLength={200} />
            <Btn title={tr('Выдать')} busy={busy} onPress={issue} big />
          </Card>
          <Card>
            <T style={{ fontWeight: '700' }}>{tr('Приход денег в кассу')}</T>
            <Field label={tr('Сумма, ֏')} value={tAmt} onChangeText={setTAmt} keyboardType="number-pad" />
            <Field label={tr('Откуда деньги')} value={tSrc} onChangeText={setTSrc} placeholder={tr('впишите вручную')} maxLength={300} />
            <Btn title={tr('Внести в кассу')} kind="dark" busy={busy} onPress={topup} />
          </Card>
          {monthBar}
          <H2>{tr('Выдачи за месяц')}</H2>
          {rows.length ? rows.map((r) => (
            <Card key={r.id}>
              <T style={{ fontWeight: '700' }}>{(r.staff_name || '—') + ' · ' + money(r.amount)}</T>
              <Muted>{tr(r.purpose || '') + (r.note ? ' · ' + r.note : '') + ' · ' + dt(r.at)}</Muted>
              {stChip(r)}
              {!r.voided_at && (r.status === 'pending' || !r.staff_id) && r.cashier_id === uid ? <Btn title={tr('Отменить выдачу')} kind="ghost" onPress={() => voidIt(r)} /> : null}
            </Card>
          )) : <Muted>{tr('Выдач пока нет')}</Muted>}
        </>
      ) : (
        <>
          {monthBar}
          <H2>{tr('Мои получения')}</H2>
          {mineIn.length ? mineIn.map((r) => (
            <Card key={r.id}>
              <T style={{ fontWeight: '700' }}>{money(r.amount)}</T>
              <Muted>{tr(r.purpose || '') + ' · ' + dt(r.at)}</Muted>
              {stChip(r)}
            </Card>
          )) : <Muted>{tr('В этом месяце ничего не выдавали')}</Muted>}
        </>
      )}
    </Page>
  );
}

/* ---------------- заказ ---------------- */
function TicketScreen({ ctx, id, pooled }) {
  const { st, uid, load, nav } = ctx;
  const t = st.mine.find((x) => x.id === id);
  const [photos, setPhotos] = useState([]);
  const [cam, setCam] = useState(null); // 'before' | 'after'
  const [fin, setFin] = useState(false);      // лист «Завершить заказ»
  const [zoom, setZoom] = useState(null);
  const [purl, setPurl] = useState({});
  const feedRef = useRef(null);
  const [price, setPrice] = useState(t && t.est_min ? String(Math.round((t.est_min + t.est_max) / 2000) * 1000) : '');
  const [work, setWork] = useState('');
  const [busy, setBusy] = useState(false);
  const loadPhotos = useCallback(async () => {
    if (!t) return;
    const { data } = await supabase.from('ticket_photos').select('kind,path,at').eq('ticket_id', t.id).order('at');
    setPhotos(data || []);
    const need = (data || []).map((q) => q.path).filter(Boolean);
    if (need.length) { try { const u = await supabase.storage.from('photos').createSignedUrls(need, 3600); const o = {}; (u.data || []).forEach((q) => { if (q.signedUrl) o[q.path] = q.signedUrl; }); setPurl(o); } catch (e) {} }
  }, [t && t.id]);
  useEffect(() => { loadPhotos(); }, [loadPhotos]);

  const act = async (fn) => { setBusy(true); try { await fn(); await load(); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); } };

  if (!t && pooled) {
    return (
      <Page>
        <Label>{pooled.num}</Label>
        <H1>{tr(CATS[pooled.category] || pooled.category)}</H1>
        <Card>
          <T>{pooled.address}</T>
          {pooled.descr ? <Muted>{pooled.descr}</Muted> : null}
          {pooled.err_code ? <T>{tr('Код ошибки:')}{' '}{pooled.err_code}</T> : null}
          {pooled.est_min ? <T>{tr('Оценка клиенту:')}{' '}{money(pooled.est_min)} – {money(pooled.est_max)}</T> : null}
          <Muted>{tr('Имя и телефон клиента откроются, когда вы возьмёте заказ.')}</Muted>
        </Card>
        <Btn title={tr('Беру заказ')} big busy={busy} onPress={() => act(async () => { await rpc('take_ticket', { p_id: pooled.id, p_device: deviceId() }); nav('ticket', { id: pooled.id }); })} />
      </Page>
    );
  }
  if (!t) return <Page><Muted>{tr('Заказ не найден. Возможно, его уже взял другой сотрудник.')}</Muted><Btn kind="ghost" title={tr('На главную')} onPress={() => nav('home')} /></Page>;

  const step = (name, extra) => act(async () => {
    const fix = await getFix();
    if (fix.mocked) throw new Error('MOCK_LOCATION');
    if (name === 'onsite' && t.lat != null) {
      const d = distM(fix, { lat: t.lat, lng: t.lng });
      const lim = st.cfg.client_radius || 200;
      if (d != null && d > lim) {
        const go = await new Promise((res) => Alert.alert(tr('Вы далеко от объекта'), tr('До точки клиента ') + fDist(d) + tr('. Отметка будет записана с отклонением.'), [{ text: tr('Я ещё еду'), onPress: () => res(false) }, { text: tr('Отметить'), onPress: () => res(true) }]));
        if (!go) return;
      }
    }
    await rpc('ticket_step', { p_id: t.id, p_step: name, p_lat: fix.lat, p_lng: fix.lng, p_mocked: fix.mocked, p_device: deviceId(), ...(extra || {}) });
    if (name === 'done') nav('home');
  });
  const onShot = async (uri) => {
    const kind = cam;
    try {
      const fix = await getFix();
      if (fix.mocked) throw new Error('MOCK_LOCATION');
      const up = await uploadPhoto(uri, uid, kind);
      await rpc('add_ticket_photo', { p_id: t.id, p_kind: kind, p_path: up.path, p_lat: fix.lat, p_lng: fix.lng, p_mocked: fix.mocked, p_device: deviceId() });
      setCam(null); await loadPhotos();
    } catch (e) { setCam(null); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const nb = photos.filter((p) => p.kind === 'before').length, na = photos.filter((p) => p.kind === 'after').length;
  const mapUrl = t.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + t.lat + ',' + t.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t.address);
  // 3.2: заказ на обслуживание как чат — шапка с клиентом, полоска статуса с главной кнопкой, лента событий и фото
  const ib = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  const main = t.status === 'assigned' ? [tr('Выехал к клиенту'), () => step('enroute')] : t.status === 'enroute' ? [tr('Я на месте'), () => step('onsite')] : t.status === 'onsite' ? [tr('Завершить'), () => setFin(true)] : null;
  const ev = (key, text) => <View key={key} style={{ alignSelf: 'center', maxWidth: '94%', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ textAlign: 'center', color: C.ink, fontSize: 12.5, fontWeight: '600' }}>{text}</Text></View>;
  const shots = (kind, title) => { const L = photos.filter((x) => x.kind === kind); if (!L.length) return null; return (
    <View key={kind} style={{ alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: '#dcefd0', borderRadius: 18, padding: 10, gap: 6 }}>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: 13 }}>{title}{' · '}{L.length}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{L.map((x, i) => (purl[x.path] ? <Pressable key={i} onPress={() => { const G = L.filter((y) => purl[y.path]).map((y) => ({ url: purl[y.path], path: y.path })); openGallery(G, Math.max(0, G.findIndex((y) => y.path === x.path))); }} accessibilityRole="imagebutton" accessibilityLabel={title}><Image source={{ uri: purl[x.path] }} style={{ width: 92, height: 92, borderRadius: 12, backgroundColor: '#cfe0d9' }} /></Pressable> : <View key={i} style={{ width: 92, height: 92, borderRadius: 12, backgroundColor: '#cfe0d9' }} />))}</View>
      <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{hm(L[L.length - 1].at)}</Text>
    </View>); };
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#fff', paddingHorizontal: 4, paddingTop: 10, paddingBottom: 6 }}>
        <Tap onPress={() => nav('home')} accessibilityRole="button" accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.ink} /></Tap>
        <View accessible={false} style={{ width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: '#eef3f0', marginRight: 8 }}><Icon3 name="o_service" size={42} /></View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 16.5 }}>{t.client_name || t.num}</Text>
          <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{t.address}</Text>
        </View>
        {t.client_phone ? <Tap onPress={() => Linking.openURL('tel:' + String(t.client_phone).replace(/[^\d+]/g, ''))} accessibilityRole="button" accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call" size={22} color={C.pine} /></Tap> : null}
        <Tap onPress={() => Linking.openURL(mapUrl)} accessibilityRole="button" accessibilityLabel={tr('Маршрут в Google Maps')} style={ib}><Icon name="location" size={22} color={C.pine} /></Tap>
      </View>
      <View style={{ backgroundColor: '#fff', paddingHorizontal: 14, paddingTop: 6, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{tr(CATS[t.category] || t.category)}</Text>
          <Text numberOfLines={1} style={{ color: t.urgent ? C.bad : C.muted, fontSize: 12.5, fontWeight: '600' }}>{t.num}{' · '}{tr(ST[t.status][0])}{t.urgent ? tr(' · срочно') : ''}</Text>
        </View>
        {main ? <Tap onPress={busy ? undefined : main[1]} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}><Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 14 }}>{main[0]}</Text></Tap> : null}
      </View>
      <ScrollView ref={feedRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 12, flexGrow: 1, justifyContent: 'flex-end' }} onContentSizeChange={() => feedRef.current && feedRef.current.scrollToEnd({ animated: false })}>
        {t.descr || t.err_code || t.est_min ? (
          <View style={{ alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: '#fff', borderRadius: 18, padding: 10, gap: 3 }}>
            <Text style={{ color: C.info, fontWeight: '800', fontSize: 12.5 }}>{tr('Заявка клиента')}</Text>
            {t.descr ? <Text style={{ color: C.ink, fontSize: 15 }}>{t.descr}</Text> : null}
            {t.err_code ? <Text style={{ color: C.ink, fontSize: 14 }}>{tr('Код ошибки:')}{' '}{t.err_code}</Text> : null}
            {t.est_min ? <Text style={{ color: C.muted, fontSize: 13 }}>{tr('Оценка клиенту:')}{' '}{money(t.est_min)} – {money(t.est_max)}</Text> : null}
          </View>) : null}
        {t.assigned_at ? ev('a', tr('Заказ взят') + ' · ' + hm(t.assigned_at)) : null}
        {t.enroute_at ? ev('e', tr('Выехал к клиенту') + ' · ' + hm(t.enroute_at)) : null}
        {t.onsite_at ? ev('o', tr('На месте') + ' · ' + hm(t.onsite_at) + (t.onsite_dist != null && t.onsite_dist > 200 ? ' · ' + fDist(t.onsite_dist) + ' ' + tr('от точки клиента') : '')) : null}
        {shots('before', tr('Фото до работы'))}
        {['assigned', 'enroute', 'onsite'].includes(t.status) ? <TicketBuys ctx={ctx} t={t} /> : null}
        {shots('after', tr('Фото после работы'))}
        {t.status === 'done' || t.status === 'closed' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(18,58,51,0.2)' }} />
            <View style={{ maxWidth: '82%', backgroundColor: C.pine, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, gap: 3 }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13.5 }}>{tr('Работа сделана')}{' · '}{money(t.price)}</Text>
              {t.work ? <Text style={{ color: '#cfe0d9', fontSize: 12.5 }}>{t.work}</Text> : null}
              <Text style={{ color: '#cfe0d9', fontSize: 11.5 }}>{t.status === 'closed' ? tr('Клиент подтвердил') : tr('Ждём подтверждения')}{t.done_at ? ' · ' + hm(t.done_at) : ''}</Text>
            </View>
            <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(18,58,51,0.2)' }} />
          </View>) : null}
      </ScrollView>
      {t.status === 'onsite' ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', gap: 8 }}>
          <Btn style={{ flex: 1 }} kind="ghost" icon="camera" title={tr('Фото до') + (nb ? ' · ' + nb : '')} onPress={() => setCam('before')} />
          <Btn style={{ flex: 1 }} kind="ghost" icon="camera" title={tr('Фото после') + (na ? ' · ' + na : '')} onPress={() => setCam('after')} />
        </View>) : null}
      {t.status === 'assigned' ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)' }}>
          <Btn kind="ghost" title={tr('Отказаться от заказа')} onPress={() => Alert.alert(tr('Отказаться?'), tr('Заказ вернётся в общий список, отказ увидит руководитель.'), [{ text: tr('Нет') }, { text: tr('Отказаться'), onPress: () => act(async () => { await rpc('refuse_ticket', { p_id: t.id }); nav('home'); }) }])} />
        </View>) : null}
      {t.status === 'enroute' ? <View style={{ padding: 10, backgroundColor: 'rgba(255,255,255,0.7)' }}><Muted style={{ textAlign: 'center' }}>{tr('В пути с')}{' '}{hm(t.enroute_at)}{tr('. Отметка сработает рядом с объектом.')}</Muted></View> : null}
      <Modal visible={fin} transparent animationType="slide" onRequestClose={() => setFin(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setFin(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 16, paddingBottom: 22, gap: 10 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Завершить заказ')}</Text>
            <Muted>{tr('Фото до работы:')}{' '}{nb}{' · '}{tr('Фото после работы:')}{' '}{na}</Muted>
            <Field label={tr('Сумма, ֏')} value={price} onChangeText={setPrice} keyboardType="number-pad" />
            <Field label={tr('Что сделано (коротко)')} value={work} onChangeText={setWork} multiline placeholder={tr('Заменил 2 коннектора MC4')} />
            <Btn title={tr('Завершить')} big busy={busy} onPress={() => { setFin(false); step('done', { p_price: parseInt(String(price).replace(/\D/g, ''), 10) || 0, p_work: work }); }} />
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={!!zoom} transparent animationType="fade" onRequestClose={() => setZoom(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }} onPress={() => setZoom(null)}>
          {zoom ? <Image source={{ uri: zoom }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
      <CameraSheet visible={!!cam} title={cam === 'before' ? tr('Фото до') : tr('Фото после')} onClose={() => setCam(null)} onShot={onShot} />
    </View>
  );
}

/* ---------------- закупки ---------------- */
const lineText = (l) => l.name + ' — ' + l.qty + (l.unit ? ' ' + l.unit : '');
const buyWhere = (b, mine) => {
  if (b.status === 'partial') return tr('Остаток → на склад');
  if (b.dest === 'ticket') { const t = (mine || []).find((x) => x.id === b.ticket_id); return tr('На объект') + (t ? ' · ' + t.num : ''); }
  if (b.dest === 'site') return (b.source === 'warehouse' ? tr('Со склада → ') : tr('На объект · ')) + (b.site || '');
  return tr('На склад');
};

// список несданного товара на главном экране
function BuyList({ ctx, items }) {
  if (!items || !items.length) return null;
  const maxH = ctx.st.cfg.purchase_max_hours || 24;
  return (
    <>
      <H2>{tr('Не сдано (')}{items.length})</H2>
      {items.map((b) => {
        const late = Date.now() - new Date(b.created_at).getTime() > maxH * 3600000;
        const lines = b.status === 'partial' ? (b.left_lines || []).filter((l) => l.qty > 0) : b.lines || [];
        return (
          <Pressable key={b.id} onPress={() => ctx.nav('deliver', { id: b.id })}>
            <Card style={{ borderLeftWidth: 4, borderLeftColor: late ? C.bad : C.sun }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Label>{buyWhere(b, ctx.st.mine)}</Label>
                {late ? <Chip kind="bad">{tr('просрочено')}</Chip> : <Chip kind="warn">{hm(b.created_at)}</Chip>}
              </View>
              <T style={{ fontWeight: '700' }}>{b.source === 'warehouse' ? tr('Материал со склада') : b.supplier + ' · ' + money(b.amount)}</T>
              <Muted>{lines.map(lineText).join(', ')}</Muted>
            </Card>
          </Pressable>
        );
      })}
    </>
  );
}

// материалы внутри заказа
function TicketBuys({ ctx, t }) {
  const items = ctx.st.buys.filter((b) => b.ticket_id === t.id && b.status === 'bought');
  return (
    <Card>
      <T style={{ fontWeight: '700' }}>{tr('Материал для заказа')}</T>
      {items.length ? items.map((b) => (
        <Pressable key={b.id} onPress={() => ctx.nav('deliver', { id: b.id })} style={{ paddingVertical: 4 }}>
          <T>{b.supplier} · {money(b.amount)}</T>
          <Muted>{(b.lines || []).map(lineText).join(', ')}</Muted>
          <Text style={{ color: C.info }}>{t.status === 'onsite' ? tr('Отметить на объекте →') : tr('Отметить можно будет на объекте')}</Text>
        </Pressable>
      )) : <Muted>{tr('Если докупаете что-то для этой работы, запишите покупку здесь. Без отметки на объекте заказ не закроется.')}</Muted>}
      <Btn kind="ghost" title={tr('Докупил материал')} onPress={() => ctx.nav('purchase', { ticket: t.id })} />
    </Card>
  );
}

function PurchaseScreen({ ctx, task, placeId }) {
  // «Купил за свои»: фото чека или товара, что купил и сумма → запрос на возврат уходит кассиру, чек проверяется
  const { uid, load, nav } = ctx;
  const [what, setWhat] = useState('');
  const [supplier, setSupplier] = useState('');
  const [sum, setSum] = useState('');
  const [cam, setCam] = useState(false);
  const [shot, setShot] = useState(null);
  const [busy, setBusy] = useState(false);
  const tk = task ? (ctx.st.tasks || []).find((x) => x.id === task) : null;
  const tkPlace = (tk && tk.place_id) || placeId ? (ctx.st.places || []).find((x) => x.id === ((tk && tk.place_id) || placeId)) || null : null;   // покупка из задания: объект уже известен
  const [place, setPlace] = useState(tkPlace ? tkPlace.id : null);   // объект, на который куплено (обязательно)
  const objs = (ctx.st.places || []).filter((x) => x.active !== false && !x.stage_done).sort((a, b) => (b.holder_id === uid) - (a.holder_id === uid));
  const onShot = async (uri) => {
    try {
      const fix = await getFix();
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      const up = await uploadPhoto(uri, uid, 'buy');
      setShot({ ...up, fix }); setCam(false);
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  // фото чека из галереи: без места и времени съёмки, кассир видит пометку
  const fromGallery = async () => {
    if (busy) return;
    try {
      const got = await pickImages(1);
      if (!got.length) return;
      setBusy(true);
      const up = await uploadPhoto(got[0].uri, uid, 'buy');
      setShot({ ...up, fix: { lat: null, lng: null, acc: null, mocked: false }, gallery: true });
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const submit = async () => {
    const a = parseInt(String(sum).replace(/\D/g, ''), 10);
    if (!what.trim()) return Alert.alert(tr('Что купили'), tr('Впишите, что купили'));
    if (!a) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    if (!place) return Alert.alert(tr('Объект'), tr('Выберите объект, на который куплено'));
    if (!shot) return Alert.alert(tr('Фото'), tr('Сфотографируйте чек или сам товар'));
    setBusy(true);
    try {
      await rpc('req_reimb', { p_amount: a, p_what: what.trim() + (shot.gallery ? ' · ' + tr('фото из галереи') : ''), p_supplier: supplier.trim() || null, p_photo: shot.path, p_lat: shot.fix.lat, p_lng: shot.fix.lng, p_acc: shot.fix.acc, p_mocked: shot.fix.mocked, p_device: deviceId(), p_place: place });
      await load();
      Alert.alert(tr('Запрос отправлен кассиру'), tr('Деньги вернёт кассир после решения директора.'));
      if (task) { ctx.setOpenTask(task); ctx.goTab('tasks'); } else nav('req');
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1 }}>
    <Page>
      <H1>{tr('Купил за свои')}</H1>
      <Muted>{tr('Купили что-то нужное для работы на свои деньги? Сфотографируйте чек или товар, и кассир вернёт деньги.')}</Muted>
      <Card>
        <Field label={tr('Что купили')} value={what} onChangeText={setWhat} placeholder={tr('Кабель солнечный 6 мм²')} maxLength={200} />
        <Field label={tr('Сумма, ֏')} value={sum} onChangeText={setSum} keyboardType="number-pad" />
        <Field label={tr('Где купили (не обязательно)')} value={supplier} onChangeText={setSupplier} placeholder={tr('Электротовары, ул. ...')} />
      </Card>
      <Card>
        <T style={{ fontWeight: '700' }}>{tr('На какой объект куплено')}</T>
        <ObjectSelect places={objs} value={place} onChange={setPlace} uid={uid} note={tk && tkPlace && place === tkPlace.id ? tr('по заданию') + ': ' + tk.title : ''} />
        {!objs.length ? <Muted>{tr('Нет объектов. Сначала нужен объект.')}</Muted> : null}
      </Card>
      <Card>
        <T style={{ fontWeight: '700' }}>{tr('Фото чека или товара')}</T>
        {shot ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image source={{ uri: shot.uri }} style={{ width: 84, height: 84, borderRadius: 16 }} resizeMode="cover" />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: C.ok, fontWeight: '800', fontSize: 14.5 }}>{'✓ '}{tr('Фото прикреплено')}</Text>
              {shot.gallery ? <Muted>{tr('Фото из галереи: место и время съёмки не записаны.')}</Muted> : null}
            </View>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tap onPress={() => setCam(true)} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Сфотографировать')} style={{ flex: 1, minHeight: 86, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 }}>
            <Icon3 name="camera" size={38} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{shot ? tr('Переснять') : tr('Сфотографировать')}</Text>
          </Tap>
          <Tap onPress={fromGallery} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Из галереи')} style={{ flex: 1, minHeight: 86, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 }}>
            <Icon3 name="folders" size={38} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{tr('Из галереи')}</Text>
          </Tap>
        </View>
      </Card>
      <CameraSheet visible={cam} title={tr('Чек или товар')} onClose={() => setCam(false)} onShot={onShot} />
    </Page>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
        <Btn title={tr('Отправить кассиру')} onPress={submit} busy={busy} big />
      </View>
    </View>
  );
}

function DeliverScreen({ ctx, id }) {
  const { st, uid, load, nav } = ctx;
  const b = st.buys.find((x) => x.id === id);
  const t = b && b.dest === 'ticket' && b.status === 'bought' ? st.mine.find((x) => x.id === b.ticket_id) : null;
  const toObject = !!(b && (b.dest === 'ticket' || b.dest === 'site') && b.status === 'bought');
  const ready = toObject && (b.dest === 'site' || (t && t.status === 'onsite'));
  const [used, setUsed] = useState(() => (b ? (b.lines || []).map((l) => String(l.qty)) : []));
  const [cam, setCam] = useState(false);
  const [shot, setShot] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!b) return <Page><Muted>{tr('Закупка уже сдана.')}</Muted><Btn kind="ghost" title={tr('На главную')} onPress={() => nav('home')} /></Page>;
  const target = toObject
    ? (t && t.lat != null ? { lat: t.lat, lng: t.lng } : null)
    : st.cfg.warehouse_lat != null ? { lat: st.cfg.warehouse_lat, lng: st.cfg.warehouse_lng }
    : st.cfg.office_lat != null ? { lat: st.cfg.office_lat, lng: st.cfg.office_lng } : null;
  const lim = toObject ? st.cfg.client_radius || 200 : st.cfg.office_radius || 150;
  const lines = b.status === 'partial' ? (b.left_lines || []).filter((l) => l.qty > 0) : b.lines || [];
  const onShot = async (uri) => {
    try {
      const fix = await getFix();
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      const up = await uploadPhoto(uri, uid, toObject ? 'buy-site' : 'buy-store');
      setShot({ ...up, fix, dist: distM(fix, target) }); setCam(false);
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const submit = async () => {
    if (!shot) return Alert.alert(tr('Фото'), toObject ? tr('Сфотографируйте материал на объекте') : tr('Сфотографируйте товар на складе'));
    let pUsed = null;
    if (toObject) {
      pUsed = used.map((v) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : -1; });
      if (pUsed.some((n, i) => n < 0 || n > Number(b.lines[i].qty))) return Alert.alert(tr('Использовано'), tr('Количество должно быть от 0 до купленного'));
    }
    setBusy(true);
    try {
      const r = await rpc('deliver_purchase', { p_id: b.id, p_photo: shot.path, p_lat: shot.fix.lat, p_lng: shot.fix.lng, p_acc: shot.fix.acc, p_mocked: shot.fix.mocked, p_device: deviceId(), p_used: pUsed });
      await load();
      if (r && r.status === 'partial') Alert.alert(tr('Остаток'), tr('Неиспользованный материал нужно сдать на склад. Он остался в списке «Не сдано».'));
      if (b.dest === 'ticket' && toObject) nav('ticket', { id: b.ticket_id }); else nav('home');
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const far = shot && shot.dist != null && shot.dist > lim;
  return (
    <Page>
      <Label>{buyWhere(b, st.mine)}</Label>
      <H1>{toObject ? tr('Материал на объекте') : tr('Сдать на склад')}</H1>
      <Card>
        <T style={{ fontWeight: '700' }}>{b.source === 'warehouse' ? tr('Материал со склада') : b.supplier + ' · ' + money(b.amount)}</T>
        <Muted>{b.source === 'warehouse' ? tr('Взято') : tr('Куплено')} {new Date(b.created_at).toLocaleDateString(loc())}{' '}{tr('в')}{' '}{hm(b.created_at)}</Muted>
        {!toObject ? lines.map((l, i) => <T key={i}>{lineText(l)}</T>) : null}
      </Card>
      {toObject ? (
        ready ? (
          <Card>
            <T style={{ fontWeight: '700' }}>{tr('Сколько использовано на объекте')}</T>
            <Muted>{tr('Что осталось, нужно будет сдать на склад.')}</Muted>
            {b.lines.map((l, i) => (
              <Field key={i} label={l.name + (b.source === 'warehouse' ? tr(' (взято ') : tr(' (куплено ')) + l.qty + (l.unit ? ' ' + l.unit : '') + ')'} value={used[i]}
                onChangeText={(v) => setUsed((p) => p.map((x, j) => (j === i ? v : x)))} keyboardType="decimal-pad" />
            ))}
          </Card>
        ) : <Flag kind="warn">{tr('Отметить материал можно, когда по заказу')}{' '}{t ? t.num : ''}{' '}{tr('нажато «Я на месте».')}</Flag>
      ) : null}
      {!toObject || ready ? <>
        <Card>
          <T style={{ fontWeight: '700' }}>{toObject ? tr('Фото материала на объекте') : tr('Фото товара на складе')}</T>
          <Muted>{toObject ? tr('Снимите установленный или разложенный материал так, чтобы было видно место.') : tr('Снимите товар на складе. Руководитель сверит количество при приёмке.')}</Muted>
          {shot ? <Image source={{ uri: shot.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }} /> : null}
          {shot ? (shot.dist == null ? <Flag kind="note">{tr('Координаты сохранены')}</Flag> : far ? <Flag kind="bad">{fDist(shot.dist)}{' '}{tr('от')}{' '}{toObject ? tr('объекта') : tr('склада')}{tr('. Отметка будет записана с отклонением.')}</Flag> : <Flag kind="ok">{tr('На месте ·')}{' '}{fDist(shot.dist)}</Flag>) : null}
          <Btn kind={shot ? 'ghost' : 'dark'} title={shot ? tr('Переснять') : tr('Сфотографировать')} onPress={() => setCam(true)} />
        </Card>
        <Btn title={toObject ? tr('Отметить на объекте') : tr('Сдано на склад')} onPress={submit} busy={busy} big />
      </> : null}
      <CameraSheet visible={cam} title={toObject ? tr('Материал на объекте') : tr('Товар на складе')} onClose={() => setCam(false)} onShot={onShot} />
    </Page>
  );
}

/* ---------------- выбор объекта из списка руководителя ---------------- */
function PlacePick({ places, value, onPick }) {
  const q = String(value || '').trim().toLowerCase();
  const list = (places || []).filter((p) => p.kind !== 'warehouse' && p.name.toLowerCase() !== q && (!q || p.name.toLowerCase().includes(q))).slice(0, 6);
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {list.map((p) => (
        <Pressable key={p.id} onPress={() => onPick(p.name)} style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 999, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line }}>
          <Text style={{ color: C.ink, fontSize: 14 }}>{p.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// карточка объекта: клиент, адрес, что установлено
const EQ_RU = { panel: 'Панели', inverter: 'Инвертор', battery: 'Аккумулятор', mount: 'Крепёж', meter: 'Счётчик', other: 'Другое' };
function ObjectCard({ ctx, name }) {
  const { st } = ctx;
  const q = String(name || '').trim().toLowerCase();
  const p = q ? (st.places || []).find((x) => x.name.trim().toLowerCase() === q) : null;
  if (!p || p.kind !== 'client') return null;
  const eq = (st.equip || []).filter((e) => e.place_id === p.id);
  const info = [p.client_name, p.address].filter(Boolean).join(' · ');
  return (
    <Card style={{ borderLeftWidth: 4, borderLeftColor: C.info }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="business" size={18} color={C.info} />
        <T style={{ fontWeight: '700', flex: 1 }}>{p.name}</T>
        {p.phone ? (
          <Pressable onPress={() => Linking.openURL('tel:' + String(p.phone).replace(/[^\d+]/g, ''))} hitSlop={8} accessibilityLabel={tr('Позвонить клиенту')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="call" size={16} color={C.info} /><Text style={{ color: C.info, fontWeight: '600' }}>{tr('Позвонить')}</Text>
          </Pressable>
        ) : null}
      </View>
      {info ? <Muted>{info}</Muted> : null}
      {p.power_kw != null ? <Muted>{tr('Станция')} {String(p.power_kw).replace('.', ',')} {tr('кВт')}{p.installed_at ? ' · ' + tr('монтаж') + ' ' + new Date(p.installed_at).toLocaleDateString(loc()) : ''}</Muted> : null}
      {eq.length ? (
        <View style={{ gap: 2 }}>
          <Label>{tr('Что установлено')}</Label>
          {eq.map((e) => (
            <Text key={e.id} style={{ fontSize: 14, color: C.ink }}>
              {tr(EQ_RU[e.kind] || e.kind)}: {e.model}{e.qty > 1 ? ' × ' + e.qty : ''}{e.serial ? ' · № ' + e.serial : ''}
              {e.warranty_until && new Date(e.warranty_until) < new Date() ? <Text style={{ color: C.warn }}> · {tr('гарантия истекла')}</Text> : null}
            </Text>
          ))}
        </View>
      ) : null}
      {p.note ? <Muted>{p.note}</Muted> : null}
    </Card>
  );
}

/* ---------------- фото работ ---------------- */
const KINDS = [['before', 'До работы'], ['after', 'После работы'], ['other', 'Другое']];
// Фото, которые сервер не принял после 8 попыток. Раньше они молча стирались; теперь работник видит причину и решает сам.
function BadPhotos({ ctx }) {
  const L = ctx.boxBad || [];
  const [busy, setBusy] = useState(false);
  if (!L.length) return null;
  const again = async () => { setBusy(true); try { await boxRetry(); await ctx.syncBox(); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } setBusy(false); };
  const drop = () => Alert.alert(tr('Удалить эти фото из телефона?'), tr('Вернуть их будет нельзя.'), [
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('Удалить'), style: 'destructive', onPress: async () => { try { await boxDrop(); ctx.setBoxBad(await boxDead()); } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } } },
  ]);
  return (
    <Card>
      <T style={{ fontWeight: '700' }}>{tr('Фото не приняты:')}{' '}{L.length}</T>
      <Muted>{errText(L[0].err)}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {L.slice(0, 6).map((x) => <Image key={x.id} source={{ uri: x.uri }} style={{ width: 72, height: 72, borderRadius: 8 }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Btn kind="dark" title={tr('Отправить снова')} disabled={busy} onPress={again} /></View>
        <View style={{ flex: 1 }}><Btn kind="ghost" title={tr('Удалить')} disabled={busy} onPress={drop} /></View>
      </View>
    </Card>
  );
}

function WorkScreen({ ctx, ticket }) {
  const { st, uid, load } = ctx;
  const tk = ticket ? st.mine.find((x) => x.id === ticket) : null;
  const [object, setObject] = useState(tk ? tk.client_name + ', ' + tk.address : (st.wph[0] && st.wph[0].object) || '');
  const [kind, setKind] = useState('before');
  const [note, setNote] = useState('');
  const [cam, setCam] = useState(false);
  const [mine, setMine] = useState([]); // снятые сейчас: {uri, kind}
  const open = () => {
    if (!object.trim()) return Alert.alert(tr('Объект'), tr('Укажите объект: имя клиента или адрес'));
    setCam(true);
  };
  const onShot = async (uri) => {
    let img = null, fix = null;
    let takenAt = Date.now();
    try {
      fix = await getFix();
      // время снимка берём от точки GPS, а не с часов телефона: часы можно перевести вручную
      if (fix.t && fix.t > 1704067200000) takenAt = Math.round(fix.t);
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      img = await preparePhoto(uri);
      AsyncStorage.setItem('arev.lastWork', String(takenAt)).catch(() => {});
      const net = await NetInfo.fetch();
      if (net.isConnected === false) throw new Error('Network request failed');
      const up = await uploadPrepared(img, uid, 'work-' + kind);
      await rpc('add_work_photo', { p_path: up.path, p_kind: kind, p_object: object, p_note: note, p_lat: fix.lat, p_lng: fix.lng, p_acc: fix.acc, p_mocked: fix.mocked, p_device: deviceId(), p_ticket: tk ? tk.id : null });
      setMine((p) => [{ uri: up.uri, kind }, ...p]);
      setCam(false); load();
    } catch (e) {
      setCam(false);
      if (img && fix && isNetErr(e)) {
        // нет связи: сохраняем в телефоне, отправится само
        try {
          const n = await addToBox({ uri: img.uri, kind, object, note, ticket: tk ? tk.id : null, fix, takenAt });
          ctx.setBoxN(n);
          setMine((p) => [{ uri: img.uri, kind, offline: true }, ...p]);
          Alert.alert(tr('Сохранено без интернета'), tr('Фото сохранено в телефоне и отправится само, когда появится связь. Время и место съёмки записаны.'));
        } catch (x) { Alert.alert(tr('Не получилось'), tr('Нет интернета, и фото не удалось сохранить. Попробуйте ещё раз.')); }
      } else Alert.alert(tr('Не получилось'), errText(e));
    }
  };
  const today = st.wph.filter((p) => !object.trim() || p.object === object.trim());
  return (
    <Page>
      <H1>{tr('Фото работ')}</H1>
      <Muted>{tr('Снимайте каждую работу до и после. Место и время записываются автоматически, фото из галереи не принимаются.')}</Muted>
      <BadPhotos ctx={ctx} />
      <Card>
        <Field label={tr('Объект: клиент или адрес')} value={object} onChangeText={setObject} placeholder={tr('Ашот, Абовян, ул. ...')} />
        <PlacePick places={st.places} value={object} onPick={setObject} />
      </Card>
      <ObjectCard ctx={ctx} name={object} />
      <Card>
        <Label>{tr('Что на фото')}</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {KINDS.map(([k, l]) => <Btn key={k} kind={kind === k ? 'dark' : 'ghost'} title={tr(l)} onPress={() => setKind(k)} />)}
        </View>
        <Field label={tr('Комментарий (не обязательно)')} value={note} onChangeText={setNote} placeholder={tr('Заменил 2 коннектора МС4')} />
      </Card>
      <Btn title={tr('Сфотографировать')} big onPress={open} />
      {mine.length ? (
        <Card>
          <T style={{ fontWeight: '700' }}>{tr('Снято сейчас:')}{' '}{mine.length}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {mine.map((p, i) => (
              <View key={i}>
                <Image source={{ uri: p.uri }} style={{ width: 96, height: 96, borderRadius: 8 }} />
                {p.offline ? <View style={{ position: 'absolute', right: 4, bottom: 4, backgroundColor: C.warn, borderRadius: 10, padding: 3 }}><Icon name="cloud-offline" size={14} color="#fff" /></View> : null}
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      <Muted style={{ textAlign: 'center' }}>{tr('За сегодня')}{' '}{object.trim() ? tr('по этому объекту ') : ''}{tr('загружено:')}{' '}{today.length}</Muted>
      <CameraSheet visible={cam} title={tr(KINDS.find((x) => x[0] === kind)[1])} onClose={() => setCam(false)} onShot={onShot} />
    </Page>
  );
}

/* ---------------- разговор с клиентом ---------------- */
const mmss = (ms) => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + p2(t % 60); };
const TALK_ST = { new: ['Отправлено', 'note'], processing: ['Готовится отчёт', 'info'], done: ['Отчёт готов', 'ok'], error: ['Ошибка обработки', 'bad'] };
function TalkScreen({ ctx }) {
  const { st, uid, load } = ctx;
  const [object, setObject] = useState((st.wph[0] && st.wph[0].object) || '');
  const [consent, setConsent] = useState(false);
  const [rec, setRec] = useState(false);
  const [ms, setMs] = useState(0);
  const [file, setFile] = useState(null); // {uri, ms}
  const [busy, setBusy] = useState(false);
  const meta = useRef({ object, consent });
  meta.current = { object, consent };
  // неотправленная запись с прошлого раза (вышли с экрана, пропала связь, закрыли приложение)
  useEffect(() => {
    loadTalkPending().then((p) => { if (p && !talkRecording()) { setFile({ uri: p.uri, ms: p.ms || 0 }); if (p.object) setObject(p.object); setConsent(!!p.consent); } });
    // ушли с экрана во время записи — останавливаем и сохраняем, а не выбрасываем
    return () => { if (talkRecording()) stopTalk().then((r) => { if (r) return saveTalkPending(r.uri, { ms: r.ms, ...meta.current }); }).catch(() => {}); };
  }, []);
  useEffect(() => { if (rec && ms >= TALK_MAX_MS) stop(); }, [ms, rec]);
  // «тёмный экран»: телефон можно убрать в карман, не блокируя (при блокировке Android отключает микрофон)
  const [dark, setDark] = useState(false);
  useEffect(() => { if (!rec) setDark(false); }, [rec]);
  // экран всё же заблокировали или ушли из приложения — честно сказать, сколько могло не записаться
  useEffect(() => {
    if (!rec || talkFgOn()) return; // со службой «идёт запись» блокировка экрана записи не мешает
    let t0 = 0;
    const sub = AppState.addEventListener('change', (a) => {
      if (a !== 'active') { if (!t0) t0 = Date.now(); return; }
      if (!t0) return;
      const sec = Math.round((Date.now() - t0) / 1000); t0 = 0;
      if (sec >= 3) { setDark(false); Alert.alert(tr('Экран был выключен'), tr('Пока экран выключен, телефон не даёт записывать звук. Могло не записаться') + ': ' + mmss(sec * 1000) + '.\n' + tr('Чтобы убрать телефон в карман, нажмите «Тёмный экран» — запись продолжится.')); }
    });
    return () => sub.remove();
  }, [rec]);
  const start = async () => {
    if (!object.trim()) return Alert.alert(tr('Объект'), tr('Укажите объект: имя клиента или адрес'));
    if (!consent) return Alert.alert(tr('Согласие клиента'), tr('Сначала предупредите клиента, что разговор записывается, и отметьте его согласие.'));
    if (!st.open) return Alert.alert(tr('Рабочий день'), tr('Записывать разговор можно только во время рабочего дня.'));
    try { setFile(null); setMs(0); await startTalk(setMs); setRec(true); }
    catch (e) { Alert.alert(tr('Не получилось'), String(e && e.message) === 'MIC_DENIED' ? tr('Разрешите доступ к микрофону в настройках телефона.') : errText(e)); }
  };
  const stop = async () => {
    setRec(false);
    try { const r = await stopTalk(); if (r) { const it = await saveTalkPending(r.uri, { ms: r.ms || ms, object, consent }); setFile({ uri: it.uri, ms: r.ms || ms }); } } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const send = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const fix = await getFix();
      if (fix.mocked) throw new Error('MOCK_LOCATION');
      const path = await uploadTalk(file.uri, uid);
      const r = await rpc('add_talk', { p_path: path, p_object: object, p_duration: Math.round(file.ms / 1000), p_consent: consent, p_lat: fix.lat, p_lng: fix.lng, p_acc: fix.acc, p_mocked: fix.mocked, p_device: deviceId() });
      if (r && r.id) requestTalkAi(r.id);
      await clearTalkPending();
      setFile(null); setMs(0); setConsent(false);
      await load();
      flash(tr('Запись отправлена'));
    } catch (e) {
      Alert.alert(tr('Не получилось'), isNetErr(e) ? tr('Нет интернета. Запись сохранена в телефоне — откройте «Разговор» и нажмите «Отправить», когда появится связь.') : errText(e));
    } finally { setBusy(false); }
  };
  return (
    <Page>
      <H1>{tr('Разговор с клиентом')}</H1>
      <Muted>{tr('Запишите разговор на объекте: что случилось, что сделали, о чём договорились. Руководитель получит краткий отчёт.')}</Muted>
      <Card>
        <Field label={tr('Объект: клиент или адрес')} value={object} onChangeText={setObject} placeholder={tr('Ашот, Абовян, ул. ...')} editable={!rec} />
        <PlacePick places={st.places} value={object} onPick={setObject} />
      </Card>
      <ObjectCard ctx={ctx} name={object} />
      <Card style={{ borderLeftWidth: 4, borderLeftColor: consent ? C.ok : C.warn }}>
        <T style={{ fontWeight: '700' }}>{tr('Согласие клиента')}</T>
        <Muted>{tr('Скажите клиенту перед записью:')}</Muted>
        <Text style={{ fontSize: 16, color: C.ink, fontStyle: 'italic' }}>«Մեր զրույցը ձայնագրվում է սպասարկման որակի համար։ Համաձա՞յն եք»</Text>
        <Pressable onPress={() => !rec && setConsent(!consent)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 }} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
          <Icon name={consent ? 'checkbox' : 'square-outline'} size={26} color={consent ? C.ok : C.muted} />
          <Text style={{ flex: 1, fontSize: 15, color: C.ink }}>{tr('Клиент предупреждён и согласен на запись')}</Text>
        </Pressable>
      </Card>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <Pressable onPress={rec ? stop : start} disabled={busy} accessibilityLabel={rec ? tr('Остановить запись') : tr('Начать запись')}
          style={({ pressed }) => ({ width: 112, height: 112, borderRadius: 56, backgroundColor: rec ? C.bad : C.pine, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1, borderWidth: 6, borderColor: rec ? C.badSoft : C.surface2 })}>
          <Icon name={rec ? 'stop' : 'mic'} size={46} color="#fff" />
        </Pressable>
        <Text style={{ fontSize: 28, fontWeight: '800', color: rec ? C.bad : C.ink }}>{mmss(rec ? ms : file ? file.ms : 0)}</Text>
        <Muted>{rec ? (talkFgOn() ? tr('Идёт запись. Экран можно заблокировать — запись продолжится.') : tr('Идёт запись. Держите телефон рядом и не блокируйте экран: сам он не погаснет.')) : file ? tr('Запись готова') : tr('Нажмите, чтобы начать запись')}</Muted>
      </View>
      {rec && !talkFgOn() ? <Btn kind="ghost" title={tr('Тёмный экран — убрать в карман')} onPress={() => setDark(true)} /> : null}
      <Modal visible={dark && rec} animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
        <RNStatusBar hidden />
        <Pressable onLongPress={() => setDark(false)} delayLongPress={1500} accessibilityRole="button" accessibilityLabel={tr('Удерживайте 2 секунды, чтобы открыть экран')}
          style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }}>
          <Icon name="mic" size={30} color="#3a3a3a" />
          <Text style={{ color: '#4a4a4a', fontSize: 34, fontWeight: '800' }}>{mmss(ms)}</Text>
          <Text style={{ color: '#3f3f3f', fontSize: 15, textAlign: 'center' }}>{tr('Идёт запись. Кнопку питания не нажимайте.')}</Text>
          <Text style={{ color: '#3f3f3f', fontSize: 15, textAlign: 'center' }}>{tr('Удерживайте 2 секунды, чтобы открыть экран')}</Text>
        </Pressable>
      </Modal>
      {file && !rec ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn kind="ghost" title={tr('Записать заново')} onPress={() => Alert.alert(tr('Удалить запись?'), tr('Текущая запись не будет отправлена.'), [{ text: tr('Нет') }, { text: tr('Удалить'), onPress: () => { clearTalkPending(); setFile(null); setMs(0); } }])} style={{ flex: 1 }} />
          <Btn title={tr('Отправить')} busy={busy} onPress={send} style={{ flex: 1 }} />
        </View>
      ) : null}
      {(st.talks || []).length ? (
        <Card>
          <Label>{tr('Сегодня записано')}</Label>
          {st.talks.map((x, i) => (
            <Row key={x.id} icon="mic" title={(x.object || '—') + ' · ' + hm(x.at)} sub={Math.max(1, Math.round((x.duration_s || 0) / 60)) + tr(' мин')}
              right={<Chip kind={(TALK_ST[x.status] || TALK_ST.new)[1]}>{tr((TALK_ST[x.status] || TALK_ST.new)[0])}</Chip>} last={i === st.talks.length - 1} />
          ))}
        </Card>
      ) : null}
    </Page>
  );
}

/* ---------------- мой день ---------------- */
const KIND_RU = { before: 'до работы', after: 'после работы', other: 'работа' };
function MyDay({ ctx }) {
  const { st, uid } = ctx;
  const [ev, setEv] = useState(null);
  const [urls, setUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const [big, setBig] = useState(null);
  const get = useCallback(async () => {
    setBusy(true);
    try {
      const d0 = new Date(); d0.setHours(0, 0, 0, 0);
      const iso = d0.toISOString();
      const [wp, bu, fu, tk] = await Promise.all([
        supabase.from('work_photos').select('*').eq('staff_id', uid).gte('at', iso).order('at'),
        supabase.from('purchases').select('*').eq('staff_id', uid).or('created_at.gte.' + iso + ',delivered_at.gte.' + iso + ',left_at.gte.' + iso),
        supabase.from('fuel').select('*').eq('staff_id', uid).gte('at', iso),
        supabase.from('tasks').select('*').eq('staff_id', uid).eq('status', 'done').gte('done_at', iso),
      ]);
      const out = [];
      const add = (at, icon, color, title, sub, photo) => { if (at && new Date(at) >= d0) out.push({ at: new Date(at).getTime(), icon, color, title, sub, photo }); };
      st.shifts.forEach((x) => {
        add(x.start_at, 'play-circle', C.pine, tr('Начало рабочего дня'), x.start_odo != null ? tr('Одометр ') + x.start_odo + tr(' км') : undefined);
        if (x.end_at) add(x.end_at, 'stop-circle', C.pine, tr('Конец рабочего дня'), x.end_odo != null ? tr('Одометр ') + x.end_odo + tr(' км') : undefined);
      });
      (wp.data || []).forEach((w) => add(w.at, 'camera', C.ok, tr('Фото работ · ') + tr(KIND_RU[w.kind]), [w.object, w.note].filter(Boolean).join(' · '), w.path));
      (bu.data || []).forEach((b) => {
        const what = (b.lines || []).map(lineText).join(', ');
        add(b.created_at, b.source === 'warehouse' ? 'archive' : 'cart', C.info, b.source === 'warehouse' ? tr('Взял со склада') : tr('Закупка · ') + b.supplier, what + (b.source === 'warehouse' ? '' : ' · ' + money(b.amount)), b.photo);
        if (b.delivered_at) add(b.delivered_at, 'checkmark-done', C.info, b.dest === 'warehouse' ? tr('Сдал на склад') : tr('Материал на объекте'), what, b.delivered_photo);
        if (b.left_at) add(b.left_at, 'return-down-back', C.info, tr('Остаток сдан на склад'), '', b.left_photo);
      });
      (fu.data || []).forEach((r) => add(r.at, 'water', '#8a4fd8', tr('Заправка'), String(r.liters).replace('.', ',') + (st.staff.fuel_type === 'gas' ? tr(' кг') : tr(' л')) + ' · ' + money(r.amount), r.photo));
      (tk.data || []).forEach((t) => add(t.done_at, 'checkbox', C.ok, tr('Задача выполнена'), t.title));
      (st.talks || []).forEach((x) => add(x.at, 'mic', C.info, tr('Разговор с клиентом'), (x.object || '') + ' · ' + Math.max(1, Math.round((x.duration_s || 0) / 60)) + tr(' мин')));
      out.sort((a, b) => a.at - b.at);
      setEv(out);
      const paths = out.map((e) => e.photo).filter(Boolean);
      if (paths.length) {
        const r = await supabase.storage.from('photos').createSignedUrls(paths, 3600);
        const m = {}; (r.data || []).forEach((x) => { if (x.signedUrl) m[x.path] = x.signedUrl; });
        setUrls(m);
      }
    } catch (e) { setEv((p) => p || []); } finally { setBusy(false); }
  }, [uid, st.shifts]);
  useEffect(() => { get(); }, [get]);
  const today = st.shifts.filter((x) => new Date(x.start_at).toDateString() === new Date().toDateString());
  const mins = today.reduce((a, x) => a + ((x.end_at ? new Date(x.end_at) : new Date()) - new Date(x.start_at)) / 60000, 0);
  const n = (ic) => (ev || []).filter((e) => e.icon === ic).length;
  return (
    <Page onRefresh={get} refreshing={busy}>
      <Text style={{ fontSize: 15, color: C.muted }}>{new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile icon="time" value={mins ? Math.floor(mins / 60) + ':' + p2(Math.round(mins % 60)) : '—'} label={tr('на работе')} />
        <Tile icon="camera" value={n('camera')} label={tr('фото работ')} tone={n('camera') ? 'ok' : 'note'} />
        <Tile icon="cart" value={n('cart') + n('archive')} label={tr('закупки и склад')} />
        <Tile icon="water" value={n('water')} label={tr('заправки')} />
      </View>
      {ctx.boxN ? <Flag kind="warn">{tr('Ждут отправки:')}{' '}{ctx.boxN}{' '}{tr('фото. В ленте появятся после отправки.')}</Flag> : null}
      <Card>
        <H2>{tr('Лента дня')}</H2>
        {ev == null ? <Muted>{tr('Загружаю…')}</Muted> : !ev.length ? <Muted>{tr('Сегодня пока ничего не отмечено.')}</Muted> : ev.map((e, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ alignItems: 'center', width: 40 }}>
              <Text style={{ fontSize: 12.5, color: C.muted, fontWeight: '600' }}>{hm(e.at)}</Text>
              <View style={{ width: 2, flex: 1, backgroundColor: i < ev.length - 1 ? C.line : 'transparent', marginTop: 4 }} />
            </View>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={e.icon} size={18} color={e.color} />
            </View>
            <View style={{ flex: 1, paddingBottom: 14, gap: 4 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{e.title}</Text>
              {e.sub ? <Text style={{ fontSize: 13, color: C.muted }}>{e.sub}</Text> : null}
              {e.photo && urls[e.photo] ? (
                <Pressable onPress={() => openGallery([{ url: urls[e.photo], by: e.title || '' }], 0)} accessibilityRole="imagebutton">
                  <Image source={{ uri: urls[e.photo] }} style={{ width: 120, height: 90, borderRadius: 8, backgroundColor: C.surface2 }} />
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}
      </Card>
      <Muted style={{ textAlign: 'center' }}>{tr('Руководитель видит этот же день в своей программе.')}</Muted>
      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable onPress={() => setBig(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', alignItems: 'center', justifyContent: 'center' }}>
          {big ? <Image source={{ uri: big }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </Page>
  );
}

/* ---------------- история ---------------- */
function History({ ctx }) {
  const { uid } = ctx;
  const [m, setM] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(new Date().getDate());
  const [busy, setBusy] = useState(false);
  const get = useCallback(async () => {
    setBusy(true);
    try {
      const a = m.toISOString(), b = new Date(m.getFullYear(), m.getMonth() + 1, 1).toISOString();
      const [sh, wp, bu, fu, tk] = await Promise.all([
        supabase.from('shifts').select('*').eq('staff_id', uid).gte('start_at', a).lt('start_at', b).order('start_at'),
        supabase.from('work_photos').select('at').eq('staff_id', uid).gte('at', a).lt('at', b).limit(5000),
        supabase.from('purchases').select('created_at,amount,source,status').eq('staff_id', uid).gte('created_at', a).lt('created_at', b),
        supabase.from('fuel').select('at,liters,amount').eq('staff_id', uid).gte('at', a).lt('at', b),
        supabase.from('tasks').select('day,status').eq('staff_id', uid).gte('day', ymd(m)).lt('day', ymd(new Date(m.getFullYear(), m.getMonth() + 1, 1))),
      ]);
      setData({ sh: sh.data || [], wp: wp.data || [], bu: bu.data || [], fu: fu.data || [], tk: tk.data || [] });
    } catch (e) { setData({ sh: [], wp: [], bu: [], fu: [], tk: [] }); } finally { setBusy(false); }
  }, [m, uid]);
  useEffect(() => { setData(null); get(); }, [get]);
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const off = (m.getDay() + 6) % 7;
  const now = new Date();
  const isCur = m.getFullYear() === now.getFullYear() && m.getMonth() === now.getMonth();
  const dayOf = (ts) => new Date(ts).getDate();
  const D = {};
  for (let d = 1; d <= days; d++) D[d] = { min: 0, km: 0, sh: [], ph: 0, bu: 0, fl: 0, fs: 0, tk: 0, td: 0 };
  if (data) {
    data.sh.forEach((x) => { const d = D[dayOf(x.start_at)]; d.sh.push(x); d.min += ((x.end_at ? new Date(x.end_at) : new Date()) - new Date(x.start_at)) / 60000; if (x.end_odo != null && x.start_odo != null && x.end_odo >= x.start_odo && !x.no_car && !x.ride_with) d.km += x.end_odo - x.start_odo; });
    data.wp.forEach((x) => { D[dayOf(x.at)].ph++; });
    data.bu.forEach((x) => { D[dayOf(x.created_at)].bu++; });
    data.fu.forEach((x) => { const d = D[dayOf(x.at)]; d.fl += +x.liters || 0; d.fs += +x.amount || 0; });
    data.tk.forEach((x) => { const d = D[+String(x.day).slice(8, 10)]; if (d) { d.tk++; if (x.status === 'done') d.td++; } });
  }
  const tot = Object.values(D).reduce((a, d) => ({ sh: a.sh + d.sh.length, min: a.min + d.min, km: a.km + d.km, ph: a.ph + d.ph }), { sh: 0, min: 0, km: 0, ph: 0 });
  const cells = [];
  for (let i = 0; i < off; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  const S = D[sel] || null;
  const hh = (min) => Math.floor(min / 60) + tr(' ч ') + p2(Math.round(min % 60)) + tr(' мин');
  return (
    <Page onRefresh={get} refreshing={busy}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => { setM(new Date(m.getFullYear(), m.getMonth() - 1, 1)); setSel(1); }} hitSlop={12} style={{ padding: 6 }} accessibilityLabel={tr('Предыдущий месяц')}><Icon name="chevron-back" size={24} color={C.pine} /></Pressable>
        <Text style={{ fontSize: 19, fontWeight: '700', color: C.ink }}>{tr(MONTHS[m.getMonth()])} {m.getFullYear()}</Text>
        <Pressable disabled={isCur} onPress={() => { setM(new Date(m.getFullYear(), m.getMonth() + 1, 1)); setSel(1); }} hitSlop={12} style={{ padding: 6, opacity: isCur ? 0.3 : 1 }} accessibilityLabel={tr('Следующий месяц')}><Icon name="chevron-forward" size={24} color={C.pine} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile icon="calendar" value={tot.sh} label={tr('раб. дней')} />
        <Tile icon="time" value={Math.round(tot.min / 60)} label={tr('часов')} />
        <Tile icon="navigate" value={Math.round(tot.km)} label={tr('км по одометру')} />
        <Tile icon="camera" value={tot.ph} label={tr('фото работ')} />
      </View>
      <Card style={{ padding: 10 }}>
        <View style={{ flexDirection: 'row' }}>
          {[tr('Пн'), tr('Вт'), tr('Ср'), tr('Чт'), tr('Пт'), tr('Сб'), tr('Вс')].map((w) => <Text key={w} style={{ width: '14.285%', textAlign: 'center', fontSize: 12, color: C.muted, fontWeight: '700' }}>{w}</Text>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={{ width: '14.285%', aspectRatio: 1 }} />;
            const x = D[d];
            const has = x.sh.length > 0;
            const isToday = isCur && d === now.getDate();
            const future = isCur && d > now.getDate();
            return (
              <Pressable key={i} onPress={() => setSel(d)} style={{ width: '14.285%', aspectRatio: 1, padding: 2 }}>
                <View style={{ flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: has ? C.okSoft : 'transparent', borderWidth: sel === d ? 2 : isToday ? 1 : 0, borderColor: sel === d ? C.sun : C.pine, opacity: future ? 0.4 : 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: has ? '700' : '400', color: has ? C.ok : C.ink }}>{d}</Text>
                  {has ? <Text style={{ fontSize: 10, color: C.ok }}>{Math.round(x.min / 60)}{' '}{tr('ч')}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
      {data && S ? (
        <Card>
          <H2>{sel} {tr(MONTHS_G[m.getMonth()])}</H2>
          {!S.sh.length ? <Muted>{tr('Рабочего дня не было.')}</Muted> : (
            <>
              {S.sh.map((x) => <Row key={x.id} icon="time" title={hm(x.start_at) + ' – ' + (x.end_at ? hm(x.end_at) : tr('идёт'))} sub={x.start_odo != null ? tr('Одометр ') + x.start_odo + (x.end_odo ? ' → ' + x.end_odo : '') : undefined} />)}
              <Row icon="hourglass" title={hh(S.min)} sub={cap(tr('на работе'))} />
              {ctx.st.staff.kind === 'office' ? null : <Row icon="navigate" title={S.km + ' ' + tr('км по одометру')} />}
              {ctx.st.staff.kind === 'office' ? null : <Row icon="camera" title={tr('Фото работ: ') + S.ph} />}
              {S.tk ? <Row icon="checkbox" title={tr('Задачи: ') + S.td + tr(' из ') + S.tk} /> : null}
              {S.bu ? <Row icon="cart" title={tr('Закупки и склад: ') + S.bu} /> : null}
              {ctx.st.staff.kind === 'office' ? <Row icon="hourglass" title={tr('Рабочих дней: ') + S.sh.length} last /> : <Row icon="water" title={S.fl ? tr('Заправка: ') + (Math.round(S.fl * 10) / 10).toString().replace('.', ',') + ' · ' + money(S.fs) : tr('Заправок не было')} last />}
            </>
          )}
        </Card>
      ) : null}
    </Page>
  );
}

/* ---------------- помощь ---------------- */
function Help({ ctx }) {
  const isOff = ctx.st.staff.kind === 'office';
  const items = (isOff ? [
    ['play-circle', tr('Начало рабочего дня'), tr('Придя на работу, нажмите «Начало рабочего дня». Время и место запишутся автоматически, фото не нужно.')],
    ['checkbox', tr('Задачи'), tr('Задачи на день ставит руководитель. Нажмите «Выполнено», когда задача сделана.')],
    ['mic', tr('Разговор'), tr('Предупредите собеседника, что разговор записывается, отметьте его согласие и нажмите запись. Отчёт по разговору получит руководитель.')],
    ['stop-circle', tr('Конец рабочего дня'), tr('Уходя, нажмите «Конец рабочего дня».')],
    ['notifications', tr('Напоминания'), tr('Приложение напомнит отметить начало и конец рабочего дня.')],
    ['shield-checkmark', tr('Что записывается'), tr('Только время и место отметок прихода и ухода. Маршрут не записывается.')],
  ] : [
    ['play-circle', tr('Начало рабочего дня'), tr('Утром в офисе нажмите «Начало рабочего дня», сфотографируйте одометр и введите показания. Включится запись маршрута — это уведомление «Идёт рабочий день».')],
    ['wallet', tr('Открыть запрос'), tr('Нужны деньги на заправку, материал или инструмент — откройте запрос: сумма и на что. Запрос идёт кассиру, решение принимает директор, деньги выдаёт кассир.')],
    ['receipt', tr('Купил за свои'), tr('Купили нужное на свои деньги — сфотографируйте чек или товар, впишите что купили и сумму. Кассир вернёт деньги.')],
    ['camera', tr('Фото работ'), tr('Фото работы можно приложить по желанию — к задаче, заказу или отдельно.')],
    ['checkbox', tr('Задачи'), tr('Задачи ставит руководитель. Нажмите «Выполнено», когда задача сделана. Фото или файл можно приложить.')],
    ['mic', tr('Разговор с клиентом'), tr('Предупредите клиента, что разговор записывается, отметьте его согласие и нажмите запись. Отчёт по разговору получит руководитель.')],
    ['stop-circle', tr('Конец рабочего дня'), tr('Вечером в офисе нажмите «Конец рабочего дня» и сфотографируйте одометр.')],
    ['notifications', tr('Напоминания'), tr('Приложение напомнит начать и закончить рабочий день.')],
    ['shield-checkmark', tr('Что записывается'), tr('Только во время рабочего дня: маршрут, время и место отметок. Вне рабочего дня местоположение не записывается.')],
]);
  return (
    <Page>
      <Card>
        {items.map(([ic, t, d], i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: i < items.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}><Icon name={ic} size={20} color={C.pine} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '700', color: C.ink }}>{t}</Text>
              <Text style={{ fontSize: 14, color: C.muted, lineHeight: 19 }}>{d}</Text>
            </View>
          </View>
        ))}
      </Card>
      <CallOffice cfg={ctx.st.cfg} />
    </Page>
  );
}

/* ---------------- язык ---------------- */
function LangRow({ last }) {
  const cur = getLang();
  const opt = (k, label) => (
    <Pressable key={k} onPress={() => setLang(k)} accessibilityRole="radio" accessibilityState={{ selected: cur === k }}
      style={{ flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center', backgroundColor: cur === k ? C.pine : 'transparent' }}>
      <Text style={{ fontSize: 14.5, fontWeight: '700', color: cur === k ? C.pineInk : C.ink }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}><Icon name="language" size={18} color={C.pine} /></View>
      <Text style={{ fontSize: 15, color: C.ink, fontWeight: '600', flex: 1 }}>{tr('Язык')}</Text>
      <View style={{ flexDirection: 'row', backgroundColor: C.surface2, borderRadius: 11, padding: 3, gap: 3, width: 190 }}>
        {opt('hy', 'Հայերեն')}
        {opt('ru', 'Русский')}
      </View>
    </View>
  );
}

/* ---------------- профиль ---------------- */
function Profile({ ctx }) {
  const { st, load } = ctx;
  const s = st.staff;
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ carModel: s.car_model || '', carPlate: s.car_plate || '', fuel: s.fuel_type || 'petrol', norm: String(s.norm_claimed || ''), tank: String(s.tank || '') });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const unit = s.fuel_type === 'gas' ? tr('кг') : tr('л');
  const save = async () => {
    setBusy(true);
    try { await rpc('update_car', { p_car_model: f.carModel, p_car_plate: f.carPlate, p_fuel_type: f.fuel, p_norm: num(f.norm), p_tank: num(f.tank) }); await load(); setEdit(false); Alert.alert(tr('Сохранено'), tr('Новый расход начнёт учитываться после утверждения руководителем.')); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  return (
    <Page onRefresh={ctx.refresh} refreshing={ctx.refreshing}>
      <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
        <View style={{ width: 88, height: 88, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon3 name="helmet" size={64} /></View>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.ink }}>{s.name}</Text>
        <Muted>+{String(s.phone).replace(/\D/g, '')}</Muted>
      </View>
      <Card style={{ paddingVertical: 4 }}>
        {st.cfg.office_phone ? <Row icon="call" title={tr('Позвонить в офис')} sub={st.cfg.office_phone} onPress={() => callOffice(st.cfg)} /> : null}
        <Row icon="calendar" title={tr('Мой день')} onPress={() => ctx.nav('day')} />
        <Row icon="time" title={tr('История')} onPress={() => ctx.nav('history')} />
        <Row icon="help-circle" title={tr('Как пользоваться')} onPress={() => ctx.nav('help')} />
        <Row icon="shield-checkmark" title={tr('Разрешения и уведомления')} onPress={() => ctx.nav('perms')} />
        <LangRow last />
      </Card>
      {s.kind === 'office' ? null : !edit ? (
        <Card>
          <Label>{tr('Машина')}</Label>
          <T style={{ fontWeight: '700' }}>{s.car_model || tr('не указана')}{s.car_plate ? ' · ' + s.car_plate : ''}</T>
          <Muted>{tr('Расход:')}{' '}{s.norm_approved ? s.norm_approved + ' ' + unit + tr('/100 км, утверждён') : tr('ждёт утверждения')}{s.norm_claimed && s.norm_approved && +s.norm_claimed !== +s.norm_approved ? tr(' · вы указали ') + s.norm_claimed + tr(', ждёт утверждения') : ''}</Muted>
          <Btn kind="ghost" title={tr('Изменить машину')} onPress={() => setEdit(true)} />
        </Card>
      ) : (
        <Card>
          <Field label={tr('Марка и модель')} value={f.carModel} onChangeText={set('carModel')} />
          <Field label={tr('Номер')} value={f.carPlate} onChangeText={set('carPlate')} autoCapitalize="characters" />
          <FuelSeg value={f.fuel} onChange={set('fuel')} />
          <Field label={tr('Расход на 100 км')} value={f.norm} onChangeText={set('norm')} keyboardType="decimal-pad" />
          <Field label={tr('Объём бака')} value={f.tank} onChangeText={set('tank')} keyboardType="decimal-pad" />
          <Btn title={tr('Сохранить')} onPress={save} busy={busy} />
        </Card>
      )}
      <Card>
        <Label>{tr('Последние рабочие дни')}</Label>
        {st.shifts.length ? st.shifts.map((x) => (
          <View key={x.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T>{new Date(x.start_at).toLocaleDateString(loc())}</T>
            <Muted>{hm(x.start_at)}–{x.end_at ? hm(x.end_at) : '…'}{x.end_odo && x.start_odo != null ? ' · ' + (x.end_odo - x.start_odo) + tr(' км') : ''}</Muted>
          </View>
        )) : <Muted>{tr('Рабочих дней пока нет.')}</Muted>}
      </Card>
      {!st.open ? <Btn kind="ghost" title={tr('Выйти из аккаунта')} onPress={() => signOutHere()} /> : <Muted style={{ textAlign: 'center' }}>{tr('Выйти можно после окончания рабочего дня.')}</Muted>}
      <Muted style={{ textAlign: 'center', fontSize: 12 }}>{tr('Arev Service · версия')}{' '}{Application.nativeApplicationVersion || '—'}{updateLabel() ? ' · ' + tr('обновление от') + ' ' + updateLabel() : ''}</Muted>
    </Page>
  );
}
