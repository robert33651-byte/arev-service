// Приложение директора: настоящие экраны вместо «рамки» вокруг сайта.
// Устройство согласовано 23.12.2026, см. docs/direktor-app.md. Всё строится вокруг объекта.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SafeAreaView, View, Text, TextInput, Keyboard, AppState, BackHandler, StatusBar as RNStatusBar } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as LocalAuthentication from 'expo-local-authentication';
import { supabase, errText } from '../supabase';
import { withEarly } from '../early';
import { C, Bg, Tap, Icon, Btn, Muted, FlashHost, BannerHost, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { FileViewHost } from '../FileView';
import { UpdateBar } from '../UpdateBar';
import { tr, loadLang } from '../i18n';
import { setOffice } from '../office';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { registerPush, signOutHere } from '../tasks';
import { ObjMap } from './DirMore3';
import { DirObjects } from './DirObjects';
import { DirObject } from './DirObject';
import { DirLead } from './DirLead';
import { DirDecide, loadDecide, decideCount, decCounts } from './DirDecide';
import { DirTeam, DirPerson } from './DirTeam';
import { sv } from './sv';
import { DirMoney } from './DirMoney';

const PLACE_COLS = 'id,name,kind,lat,lng,client_name,phone,address,firm,hh,stage,stage_at,stage_done,holder_id,holder_name,dir_own,active';
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const LEAD_COLS = 'id,client_name,address,phone,firm,stage,need_meas,holder_id,staff_id,created_at,place_id,hold_until,hold_reason,hold_by,hold_at,closed_reason,closed_by,closed_at';
const REQ_WAIT = ['new', 'forwarded', 'waiting'];   // запрос ждёт решения директора

// Все данные главного экрана одним заходом. Ошибка любой части не роняет остальные.
async function loadAll() {
  const [pl, ld, rq, sf, df, tk, rs, cf] = await Promise.all([
    supabase.from('places').select(PLACE_COLS).order('name'),
    supabase.from('leads').select(LEAD_COLS).neq('stage', 'object').order('created_at', { ascending: false }).limit(500),
    supabase.from('cash_requests').select('id,place_id,requester_id,requester_name,amount_asked,amount_approved,status,purpose,cat,created_at').in('status', REQ_WAIT).order('created_at', { ascending: false }).limit(300),
    supabase.from('staff').select('id,name,kind,status,is_cashier,phone').eq('status', 'approved').order('name'),
    supabase.from('stage_defs').select('firm,idx,name,grp,lim_days,role,kind').order('idx'),
    supabase.from('tasks').select('id,place_id,staff_id,due').eq('status', 'new').is('archived_at', null).lt('due', today()).not('place_id', 'is', null).limit(500),
    supabase.from('stage_role_staff').select('firm,role,staff_id').limit(500),   // таблицы может ещё не быть (миграция 32b) — тогда пусто
    supabase.from('config').select('*').eq('id', 1).maybeSingle(),
  ]);
  setOffice(cf && cf.data);
  const roles = {};
  ((rs && !rs.error && rs.data) || []).forEach((x) => { const f = roles[x.firm] || (roles[x.firm] = {}); (f[x.role] || (f[x.role] = [])).push(x.staff_id); });
  const defs = { ae: [], ae0: [], eb: [], hh: [] };
  (df.data || []).forEach((x) => { if (defs[x.firm]) defs[x.firm].push(x); });
  return {
    places: await withEarly(pl.data || []), leads: ld.data || [], reqs: (rq.data || []).map((x) => ({ ...x, requester_name: sv(x.requester_name), purpose: sv(x.purpose) })), staff: sf.data || [], defs, late: tk.data || [], roles,
    err: pl.error ? errText(pl.error) : '',
  };
}

const TABS = [['obj', 'Объекты', 'home'], ['team', 'Команда', 'people'], ['money', 'Деньги', 'wallet'], ['alerts', 'Решения', 'checkmark-done']];

function DirBar({ tab, onTab, badges }) {
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12 }}>
      <View style={{ minHeight: 64, borderRadius: 32, backgroundColor: C.pine, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}>
        {TABS.map(([k, l, ic]) => {
          const on = tab === k, b = badges[k];
          return (
            <Tap key={k} onPress={() => onTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tr(l)} style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <View>
                <Icon name={on ? ic : ic + '-outline'} size={24} color={on ? '#fff' : 'rgba(232,241,237,0.72)'} />
                {b ? <View style={{ position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text style={{ color: '#fff', fontSize: 10.5, fontWeight: '800' }}>{b}</Text></View> : null}
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 11, fontWeight: on ? '800' : '600', color: on ? '#fff' : 'rgba(232,241,237,0.72)', alignSelf: 'stretch', textAlign: 'center' }}>{tr(l)}</Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

function Gate({ title, text, children }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Icon3 name="o_solar" size={72} />
        <Text style={{ color: C.ink, fontSize: 24, fontWeight: '800', textAlign: 'center' }}>{title}</Text>
        {text ? <Muted style={{ textAlign: 'center' }}>{text}</Muted> : null}
      </View>
      {children}
    </View>
  );
}

function Login() {
  const [em, setEm] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    if (!em.trim() || !pw) return setErr(tr('Введите почту и пароль.'));
    setBusy(true); setErr('');
    try {
      const r = await supabase.auth.signInWithPassword({ email: em.trim(), password: pw });
      if (r.error) setErr(tr('Не удалось войти. Проверьте почту и пароль.'));
    } catch (e) { setErr(errText(e)); }
    setBusy(false);
  };
  const inp = { minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 16, fontSize: 16, color: C.ink };
  return (
    <Gate title="Arev Service" text={tr('Вход для директора')}>
      <TextInput value={em} onChangeText={setEm} placeholder={tr('Почта')} placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" style={inp} />
      <TextInput value={pw} onChangeText={setPw} placeholder={tr('Пароль')} placeholderTextColor={C.muted} secureTextEntry style={inp} onSubmitEditing={go} />
      {err ? <Text style={{ color: C.bad, fontWeight: '700', textAlign: 'center' }}>{err}</Text> : null}
      <Btn title={tr('Войти')} kind="dark" big busy={busy} onPress={go} />
    </Gate>
  );
}

export default function DirApp() {
  const [lang, setLang] = useState(null);
  const [session, setSession] = useState(undefined);   // undefined — ещё узнаём
  const [admin, setAdmin] = useState(null);             // null — проверяем
  const [locked, setLocked] = useState(true);
  const [lockMsg, setLockMsg] = useState('');
  const [d, setD] = useState(null);
  const [dec, setDec] = useState(null);                 // всё, что ждёт решения директора (раздел «Решения»)
  const [tab, setTab] = useState('obj');
  // открытые поверх раздела экраны стопкой: «назад» снимает ровно один верхний.
  // Экраны под ним не закрываются, а прячутся, поэтому их фильтры, вкладки и место в списке сохраняются.
  const [stack, setStack] = useState([]);              // [{ k, id, focus, tab } | { k, lead }]
  const [seen, setSeen] = useState({ obj: true });      // разделы, в которые уже заходили
  const inner = useRef(null);                           // «назад» внутри раздела (например, закрыть окно денег)
  const nk = useRef(0);
  const push = (x) => setStack((s) => s.concat([{ ...x, k: 's' + (nk.current += 1) }]));
  const pop = () => setStack((s) => s.slice(0, -1));
  const goTab = (t) => { setSeen((o) => (o[t] ? o : { ...o, [t]: true })); setTab(t); };
  // нажатие на кнопку нижней панели всегда ведёт на главную раздела: и повторное, и возврат из другого раздела
  const [rs, setRs] = useState({ obj: 0, team: 0, money: 0, alerts: 0 });
  const barTab = (t) => { goTab(t); setRs((o) => ({ ...o, [t]: (o[t] || 0) + 1 })); };
  const [nav, setNav] = useState(null);                 // переход с плитки главного экрана: { to: 'dec' | 'team', k, n }
  const [mapSig, setMapSig] = useState(0);              // «кто где сейчас» с главного экрана: открыть раздел команды сразу на карте
  const [kbd, setKbd] = useState(false);
  const bgAt = useRef(0);

  useEffect(() => { loadLang().then((l) => setLang(l || 'hy')); }, []);
  useEffect(() => {
    supabase.auth.getSession().then((r) => setSession((r.data && r.data.session) || null), () => setSession(null));
    const sub = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => { try { sub.data.subscription.unsubscribe(); } catch (e) {} };
  }, []);
  const uid = session && session.user ? session.user.id : null;

  useEffect(() => {
    if (!uid) { setAdmin(null); setD(null); return; }
    supabase.rpc('is_admin').then((r) => setAdmin(r.error ? false : !!r.data), () => setAdmin(false));
  }, [uid]);

  // Защита экрана: отпечаток или PIN телефона при запуске и после 5 минут в фоне
  const unlock = useCallback(async () => {
    setLockMsg('');
    try {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) { setLocked(false); return; }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Arev Service', cancelLabel: tr('Отмена'), disableDeviceFallback: false });
      if (r.success) setLocked(false); else setLockMsg(tr('Не удалось подтвердить личность. Нажмите «Войти» и повторите.'));
    } catch (e) { setLocked(false); }
  }, []);
  useEffect(() => { unlock(); }, [unlock]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') { if (!bgAt.current) bgAt.current = Date.now(); return; }
      if (bgAt.current && Date.now() - bgAt.current > 5 * 60 * 1000) { setLocked(true); unlock(); }
      bgAt.current = 0;
    });
    return () => sub.remove();
  }, [unlock]);

  const load = useCallback(async () => { try { setD(await loadAll()); } catch (e) { setD((x) => x || { places: [], leads: [], reqs: [], staff: [], defs: {}, late: [], err: errText(e) }); } }, []);
  const loadDec = useCallback(async () => { try { setDec(await loadDecide()); } catch (e) { setDec((x) => x || { lv: [], ap: [], dn: [], er: [], hd: [], due: [], exp: {}, files: {}, at: Date.now() }); } }, []);
  useEffect(() => {
    if (!admin) return undefined;
    load(); loadDec();
    const t = setInterval(() => { load(); loadDec(); }, 30000);
    return () => clearInterval(t);
  }, [admin, load, loadDec]);

  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setKbd(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setKbd(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { pop(); return true; }
      if (inner.current && inner.current()) return true;
      if (tab !== 'obj') { setTab('obj'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, tab]);

  // Push-уведомления директору. Работают только в сборке, собранной с google-services.json, где есть пакет
  // am.arevservice.director; в остальных сборках ничего не спрашиваем и не регистрируем.
  const pushOn = !!(Constants.expoConfig && Constants.expoConfig.android && Constants.expoConfig.android.googleServicesFile);
  const goRef = useRef(null);
  useEffect(() => {
    if (!pushOn || !admin || !uid) return undefined;
    registerPush().catch(() => {});
    // нажатие на уведомление: объект открывается сразу, остальное ведёт в «Решения»
    const open = (x) => { if (!x || !goRef.current) return; const l = String(x.link || ''); if (l.indexOf('place:') === 0) goRef.current('obj:' + l.slice(6)); else goRef.current('tab:alerts'); };
    Notifications.getLastNotificationResponseAsync().then((r) => open(r && r.notification && r.notification.request.content.data)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r && r.notification && r.notification.request.content.data));
    return () => sub.remove();
  }, [pushOn, admin, uid]);

  const ctx = { uid, d: d || { places: [], leads: [], reqs: [], staff: [], defs: {}, late: [] }, load, openObj: (id, focus, tab) => push({ id, focus: focus || null, tab: tab || null }), openLead: (l) => push({ lead: l }), openPerson: (id, tab, day) => push({ person: id, tab: tab || null, day: day || null }), inner, goMoney: () => goTab('money'), loadDec, dec, decCounts: decCounts(dec, d), go: (key) => { const [to, k] = String(key).split(':'); if (to === 'obj') push({ id: k, focus: null, tab: null }); else if (to === 'dec') { goTab('alerts'); setNav({ to, k, n: Date.now() }); } else if (to === 'team') { goTab('team'); setNav({ to, k, n: Date.now() }); } else if (to === 'money') { goTab('money'); setNav({ to, k, n: Date.now() }); } else if (to === 'scr' && k === 'omap') push({ omap: true }); else if (to === 'tab') goTab(k); }, openMap: () => { goTab('team'); setMapSig((n) => n + 1); }, st: { open: true }, syncBox: null };
  goRef.current = ctx.go;
  const signOut = () => signOutHere();

  let body;
  if (session === undefined || lang == null) body = <View style={{ padding: 16 }}><Skeleton rows={4} /></View>;
  else if (!session) body = <Login />;
  else if (locked) body = <Gate title="Arev Service" text={lockMsg || tr('Подтвердите вход отпечатком или PIN телефона.')}><Btn title={tr('Войти')} kind="dark" big onPress={unlock} /></Gate>;
  else if (admin == null) body = <View style={{ padding: 16 }}><Skeleton rows={4} /></View>;
  else if (!admin) body = <Gate title={tr('Вход закрыт')} text={tr('Это приложение только для директора.')}><Btn title={tr('Выйти и войти под другой почтой')} kind="plain" onPress={signOut} /></Gate>;
  else {
    const waitObj = new Set((ctx.d.reqs || []).filter((r) => r.place_id).map((r) => r.place_id)).size;
    body = (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, display: stack.length ? 'none' : 'flex' }}>
          <View style={{ flex: 1, display: tab === 'obj' ? 'flex' : 'none' }}><DirObjects ctx={ctx} loading={!d} onSignOut={signOut} reset={rs.obj} /></View>
          {seen.money ? <View style={{ flex: 1, display: tab === 'money' ? 'flex' : 'none' }}><DirMoney ctx={ctx} shown={tab === 'money' && !stack.length} nav={nav} reset={rs.money} /></View> : null}
          {seen.team ? <View style={{ flex: 1, display: tab === 'team' ? 'flex' : 'none' }}><DirTeam ctx={ctx} shown={tab === 'team' && !stack.length} mapSig={mapSig} nav={nav} reset={rs.team} /></View> : null}
          {seen.alerts ? <View style={{ flex: 1, display: tab === 'alerts' ? 'flex' : 'none' }}><DirDecide ctx={ctx} D={dec} reload={loadDec} shown={tab === 'alerts' && !stack.length} nav={nav} reset={rs.alerts} /></View> : null}
        </View>
        {stack.map((x, i) => (
          <View key={x.k} style={{ flex: 1, display: i === stack.length - 1 ? 'flex' : 'none' }}>
            {x.omap ? <ObjMap ctx={ctx} onBack={pop} /> : x.person ? <DirPerson ctx={ctx} id={x.person} tab0={x.tab} day0={x.day} onBack={pop} top={i === stack.length - 1} /> : x.lead ? <DirLead ctx={ctx} lead={x.lead} onBack={pop} /> : <DirObject ctx={ctx} id={x.id} focus={x.focus} tab0={x.tab} onBack={pop} top={i === stack.length - 1} />}
          </View>
        ))}
        {kbd || stack.length ? null : <DirBar tab={tab} onTab={barTab} badges={{ obj: waitObj || 0, money: (ctx.d.reqs || []).length || 0, alerts: decideCount(dec, d) || 0 }} />}
      </View>
    );
  }
  return (
    <SafeAreaView key={lang || 'x'} style={{ flex: 1, backgroundColor: '#c2d2ca', paddingTop: RNStatusBar.currentHeight || 0 }}>
      <Bg />
      <StatusBar style="dark" />
      <UpdateBar />
      {body}
      <FlashHost />
      <BannerHost />
      <FileViewHost />
    </SafeAreaView>
  );
}
