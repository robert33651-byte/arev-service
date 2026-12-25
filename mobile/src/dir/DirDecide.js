// «Решения» у директора: всё, что ждёт его слова, одним списком. Перенос экрана «Այսօր» сайта (decisions()).
// Запись в кассу задним числом сюда не перенесена: 24.12 решено, что она больше не нужна.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, RefreshControl, Alert, Linking } from 'react-native';
import { supabase, rpc, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton, flash } from '../ui';
import { Icon3 } from '../icons3';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { Thumbs } from '../Thumbs';
import { stageScope } from '../ObjectsScreen';
import { money } from './DirReqCard';
import { Sheet, Pill, dmy, ymd } from './Sheet';
import { sv, who1 } from './sv';
import { hy } from './hyname';
import { VoiceBtn } from './DirMore2';
import { usePrefs, tileName, ordered, TileMenu, Hint, SECTION } from './tiles';

const p2 = (n) => String(n).padStart(2, '0');
const dt = (v) => { if (!v) return ''; const d = new Date(v); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const hm5 = (v) => String(v || '').slice(0, 5);
const hm = (t) => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const card = { backgroundColor: '#fff', borderRadius: 22, padding: 13, gap: 8 };
const one = async (f) => { try { const r = await f(); return r.error ? [] : (r.data || []); } catch (e) { return []; } };

// Всё, что ждёт решения. Ошибка любой части не роняет остальные (таблицы может не быть на старой базе).
export async function loadDecide() {
  const td = ymd(Date.now());
  const d7 = new Date(Date.now() - 7 * 864e5).toISOString(), d30 = new Date(Date.now() - 30 * 864e5).toISOString(), d60 = new Date(Date.now() - 60 * 864e5).toISOString();
  const [lv, ap, dn, er, hd, due, ns, ci, sh, al, cf] = await Promise.all([
    one(() => supabase.from('leaves').select('id,staff_id,staff_name,day,t_from,t_to,reason,created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('appeals').select('id,created_at,staff_id,staff_name,kind,body,status,task_id').in('status', ['new', 'seen']).order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('dir_notes').select('id,created_at,by_name,title,note,due,priority,place_id,lead_id,lat,lng,status').in('status', ['new', 'seen']).order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('exp_edit_req').select('id,created_at,exp_id,total_old,left_old,total_new,left_new,note,by_name').eq('status', 'wait').order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('place_cash_hand').select('id,place_id,staff_id,staff_name,amount,how,note,at,status').eq('status', 'held').order('at', { ascending: true }).limit(200)),
    one(() => supabase.from('cash_expected').select('id,place_id,source,amount,due,kind,firm').eq('status', 'open').lt('due', td).order('due', { ascending: true }).limit(200)),
    one(() => supabase.from('staff').select('id,name,phone,kind,car_model,norm_claimed,norm_approved,fuel_type,created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(50)),
    one(() => supabase.from('cash_ledger').select('id,at,amount,staff_id,staff_name,purpose,note,status,dispute_note,place_id').eq('kind', 'issue').is('voided_at', null).in('status', ['pending', 'disputed']).gte('at', d60).order('at', { ascending: true }).limit(200)),
    one(() => supabase.from('shifts').select('id,staff_id,start_at,end_at,start_odo,end_odo,start_dist,start_lat,start_lng,start_photo,end_photo,no_car,ride_with').gte('start_at', d30).order('start_at', { ascending: false }).limit(2000)),
    one(() => supabase.from('alerts').select('id,staff_id,at,level,kind,message').eq('level', 'bad').gte('at', d7).order('at', { ascending: false }).limit(500)),
    (async () => { try { const r = await supabase.from('config').select('office_radius,cash_confirm_hours').eq('id', 1).maybeSingle(); return r.data || {}; } catch (e) { return {}; } })(),
  ]);
  // задания на приём и вопросы по заданиям сюда не входят: они уже есть в «Թիմ» → задания (решение пользователя 24.12)
  // выдачи: оспоренные — всегда; неподтверждённые — когда прошёл срок из настроек (как напоминание на сайте)
  const lim = (+cf.cash_confirm_hours || 24) * 36e5;
  // выдача на имя директора (получателя-работника нет) — сразу: подтвердить должен он сам
  const cash = ci.filter((x) => !x.staff_id || x.status === 'disputed' || Date.now() - new Date(x.at).getTime() > lim).map((x) => ({ ...x, staff_name: sv(x.staff_name), purpose: sv(x.purpose) }));
  // проверки фото одометра ИИ — только по дням последней недели
  const ai = {}, ph = [];
  sh.forEach((x) => { if (x.start_at >= d7) { if (x.start_photo) ph.push(x.start_photo); if (x.end_photo) ph.push(x.end_photo); } });
  for (let i = 0; i < ph.length; i += 100) (await one(() => supabase.from('ai_checks').select('photo,result').in('photo', ph.slice(i, i + 100)))).forEach((c) => { ai[c.photo] = c.result || {}; });
  const D = { lv, ap, dn, er, hd, due, ns, cash, days: badDays(sh, al, ai, +cf.office_radius || 150, d7), exp: {}, files: {}, at: Date.now() };
  const eids = er.map((x) => x.exp_id).filter(Boolean);
  if (eids.length) (await one(() => supabase.from('cash_expected').select('id,place_id,source,firm').in('id', eids))).forEach((e) => { D.exp[e.id] = e; });
  const aids = ap.map((x) => x.id);
  if (aids.length) (await one(() => supabase.from('appeal_log').select('appeal_id,kind,path,at,actor_name').in('appeal_id', aids).not('path', 'is', null).order('at', { ascending: true }).limit(300)))
    .forEach((l) => { (D.files[l.appeal_id] || (D.files[l.appeal_id] = [])).push({ path: l.path, kind: l.kind === 'photo' ? 'photo' : 'file', name: l.kind === 'voice' ? 'voice.m4a' : '', by: l.actor_name, at: l.at }); });
  return D;
}

// ---------- дни с серьёзными отклонениями ----------
// Те же правила, что на сайте в «Աշխ. օրեր» (shFlags, aiOdoF, alertHy), но только уровень «серьёзно».
// Тексты сразу по-армянски, как на сайте: часть из них собирается из сообщения системы.
const fDist = (m) => (m == null ? '—' : m < 1000 ? Math.round(m) + ' մ' : (m / 1000).toFixed(1).replace('.', ',') + ' կմ');
const num = (n) => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const d0 = (t) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
function alertHy(a) {
  const t = String(a.message || ''); let m;
  if (/другого телефона/.test(t)) return 'Գործողության փորձ այլ հեռախոսից';
  if (/Попытка отметки с подменой/.test(t)) return 'Նշվելու փորձ՝ տեղադրության կեղծումով';
  if ((m = t.match(/Утром одометр (-?\d+) км, а прошлым вечером был (-?\d+)/))) return 'Առավոտյան օդոմետրը ' + m[1] + ' կմ է, իսկ նախորդ երեկոյան ' + m[2] + ' կմ էր';
  if ((m = t.match(/В треке рабочего дня (\d+) точ/))) return 'Օրվա երթուղում ' + m[1] + ' կետ՝ տեղադրության կեղծումով';
  if ((m = t.match(/опозданием больше 6 часов \((\d+)/))) return 'Երթուղու կետերը եկել են 6 ժամից ավելի ուշացումով (' + m[1] + ' հատ)';
  if ((m = t.match(/Выдача (-?\d+) ֏ больше остатка кассы \((-?\d+)/))) return 'Տրամադրվել է ' + num(m[1]) + ', որը մեծ է դրամարկղի մնացորդից (' + num(m[2]) + ')';
  if ((m = t.match(/Не подтвердил\(а\) получение (-?\d+) ֏/))) return 'Չի հաստատել ' + num(m[1]) + ' ֏ ստացումը';
  if (/Кассовый PIN введён неверно/.test(t)) return 'Դրամարկղի PIN-ը 5 անգամ անընդմեջ սխալ է մուտքագրվել';
  return ({ device: 'Հեռախոսի հետ կապված տագնապ', mock: 'Տեղադրության կեղծման կասկած', odo: 'Օդոմետրի անհամապատասխանություն', late_track: 'Երթուղու կետերն ուշացել են', cash: 'Դրամարկղի տագնապ' })[a.kind] || 'Տագնապ';
}
export function badDays(shifts, alerts, ai, rad, fromIso) {
  const S = shifts.map((x) => ({ ...x, s: new Date(x.start_at).getTime(), e: x.end_at ? new Date(x.end_at).getTime() : 0 }));
  const A = alerts.map((a) => ({ ...a, t: new Date(a.at).getTime() })), out = [], used = new Set();
  const aiF = (x, w) => {
    const r = ai[x[w + '_photo']], odo = x[w + '_odo'], T = w === 'start' ? 'առավոտյան' : 'երեկոյան', f = [];
    if (!r || r.error) return f;
    if (r.isDashboard === false) f.push('ԱԲ․ ' + T + ' լուսանկարում վահանակ չկա');
    if (r.isScreen) f.push('ԱԲ․ ' + T + ' լուսանկարը նման է էկրանի կամ նկարի լուսանկարի');
    if (r.odo != null && odo != null && Math.abs(+r.odo - odo) > 2) f.push('ԱԲ․ ' + T + ' լուսանկարում ' + num(r.odo) + ' կմ է, մուտքագրված է ' + num(odo));
    return f;
  };
  S.filter((x) => x.start_at >= fromIso).forEach((x) => {
    const f = [];
    if (!x.no_car) {
      if (x.start_dist != null && x.start_dist > rad) f.push('Գալը նշվել է գրասենյակից ' + fDist(x.start_dist) + ' հեռու');
      const pv = S.filter((y) => y.staff_id === x.staff_id && y.e && y.e <= x.s).sort((a, b) => b.e - a.e)[0];
      if (pv && x.start_odo != null && pv.end_odo != null && x.start_odo < pv.end_odo) f.push('Առավոտյան օդոմետրը փոքր է նախորդ երեկոյանից (' + (x.start_odo - pv.end_odo) + ' կմ)');
      f.push(...aiF(x, 'start'));
      if (x.e) f.push(...aiF(x, 'end'));
    }
    const G = {};
    A.filter((a) => a.staff_id === x.staff_id && d0(a.t) === d0(x.s)).forEach((a) => { used.add(a.id); const t = alertHy(a); G[t] = (G[t] || 0) + 1; });
    Object.keys(G).forEach((t) => f.push('Համակարգ․ ' + t + (G[t] > 1 ? ' · × ' + G[t] : '')));
    if (f.length) out.push({ k: 's' + x.id, staff_id: x.staff_id, t: x.s, e: x.e, flags: f, loc: x.start_dist != null && x.start_dist > rad && x.start_lat != null ? [x.start_lat, x.start_lng] : null });
  });
  // тревоги системы в день, когда рабочий день не отмечен
  const O = {};
  A.filter((a) => !used.has(a.id) && a.staff_id).forEach((a) => { const k = a.staff_id + '|' + d0(a.t); (O[k] || (O[k] = { k: 'a' + k, staff_id: a.staff_id, t: a.t, e: 0, noShift: true, G: {} })).G[alertHy(a)] = 1; });
  Object.values(O).forEach((o) => out.push({ ...o, flags: Object.keys(o.G).map((t) => 'Համակարգ․ ' + t) }));
  return out.sort((a, b) => b.t - a.t);
}

// объекты, у которых просрочена стадия
export const lateObjs = (d) => (d.places || []).filter((p) => (p.kind === 'client' || !p.kind) && p.stage != null && !p.dir_own && !p.stage_done).map((p) => ({ p, sc: stageScope(d.defs, p) })).filter((x) => x.sc && x.sc.late);
// сколько всего ждёт решения — число на значке раздела
// числа по плиткам: ключ 'dec:<вид>' → сколько позиций (для плиток на главном экране)
export const decCounts = (D, d) => ({ 'dec:ci': D ? (D.cash || []).length : 0, 'dec:hd': D ? D.hd.length : 0, 'dec:er': D ? D.er.length : 0, 'dec:du': D ? D.due.length : 0, 'dec:ns': D ? (D.ns || []).length : 0, 'dec:dy': D ? (D.days || []).length : 0, 'dec:lv': D ? D.lv.length : 0, 'dec:ap': D ? D.ap.length : 0, 'dec:dn': D ? D.dn.length : 0, 'dec:lt': d ? lateObjs(d).length : 0 });
// дни с отклонениями в счёт идут только свежие (сегодня и вчера): отметить их «просмотренными» негде, иначе число не гасло бы неделю
export const decideCount = (D, d) => (D ? D.lv.length + D.ap.length + D.dn.length + D.er.length + D.hd.length + D.due.length + (D.ns || []).length + (D.cash || []).length + (D.days || []).filter((x) => Date.now() - x.t < 2 * 864e5).length : 0) + (d ? lateObjs(d).length : 0);

function Card({ i3, tone, title, sub, children, amount, amountColor }) {
  return (
    <View style={card}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Icon3 name={i3} size={38} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ color: tone === 'bad' ? C.bad : C.ink, fontSize: 14.5, fontWeight: '800' }}>{title}</Text>
          {sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{sub}</Text> : null}
        </View>
        {amount != null ? <Text style={{ color: amountColor || C.ink, fontSize: 15, fontWeight: '800' }}>{money(amount)} ֏</Text> : null}
      </View>
      {children}
    </View>
  );
}
const Row = ({ children }) => <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>;
const Head = ({ t, n }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 6 }}>
    <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 }}>{String(t).toUpperCase()}</Text>
    <View style={{ minWidth: 24, height: 22, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color: C.ink, fontSize: 12, fontWeight: '800' }}>{n}</Text></View>
  </View>
);
const inp = { minHeight: 44, borderRadius: 14, backgroundColor: '#f3f6f5', paddingHorizontal: 12, paddingVertical: 8, fontSize: 14.5, color: C.ink };

// Принять деньги клиента, которые лежат у работника: в счёт ожидаемой оплаты объекта или просто в кассу
export function HandSheet({ h, pname, onClose, onDone }) {
  const [open, setOpen] = useState(null);
  const [ex, setEx] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!h) return undefined;
    let on = true; setOpen(null); setEx(null);
    supabase.from('cash_expected').select('id,source,amount,due').eq('place_id', h.place_id).eq('status', 'open').order('created_at', { ascending: true }).limit(50)
      .then((q) => { if (!on) return; const L = q.error ? [] : (q.data || []); setOpen(L); setEx(L.length ? L[0].id : ''); });
    return () => { on = false; };
  }, [h && h.id]);
  if (!h) return null;
  const opts = (open || []).map((e) => ({ id: e.id, t: sv(e.source) || tr('оплата'), s: money(e.amount) + ' ֏' })).concat(h.how === 'cash' || !(open || []).length ? [{ id: '', t: tr('Без ожидаемой оплаты'), s: tr('просто в кассу') }] : []);
  const go = async () => {
    setBusy(true);
    try { await rpc('cash_hand_accept', { p_id: h.id, p_exp: ex || null, p_device: null }); flash(tr('Деньги приняты')); onDone && onDone(); onClose(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
  };
  return (
    <Sheet open title={money(h.amount) + ' ֏ · ' + who1(h.staff_name)} sub={[pname, h.how === 'bank' ? tr('клиент перевёл · проверить') : tr('ещё у работника'), dt(h.at)].filter(Boolean).join(' · ')} onClose={onClose}
      foot={<Pill title={tr('Принять в кассу')} kind="ok" disabled={busy || open == null} onPress={go} />}>
      {h.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(h.note)}</Text> : null}
      <Text style={{ color: C.muted, fontSize: 12.5, fontWeight: '700' }}>{tr('В счёт какой оплаты')}</Text>
      {open == null ? <Skeleton rows={2} /> : opts.map((o) => (
        <Tap key={o.id || 'none'} onPress={() => setEx(o.id)} accessibilityRole="radio" accessibilityState={{ selected: ex === o.id }} style={{ minHeight: 50, borderRadius: 16, borderWidth: 1.5, borderColor: ex === o.id ? C.pine : 'transparent', backgroundColor: ex === o.id ? '#e3efe9' : '#f3f6f5', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name={ex === o.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={ex === o.id ? C.pine : C.muted} />
          <Text style={{ flex: 1, color: C.ink, fontSize: 14, fontWeight: '700' }}>{o.t}</Text>
          <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700' }}>{o.s}</Text>
        </Tap>
      ))}
    </Sheet>
  );
}

export function DirDecide({ ctx, D, reload, shown, nav, reset = 0 }) {
  const d = ctx.d;
  const prefs = usePrefs();
  const [menu, setMenu] = useState(null);   // меню плитки по долгому нажатию
  const [txt, setTxt] = useState({});      // ответы на обращения
  const [busy, setBusy] = useState('');
  const [hand, setHand] = useState(null);
  const [flt, setFlt] = useState('');      // '' — главная раздела с плитками, иначе открытая плитка (вид позиции)
  useEffect(() => { if (nav && nav.to === 'dec') setFlt(nav.k); }, [nav && nav.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // кнопка «Решения» нижней панели: всегда главная раздела с плитками
  useEffect(() => { if (reset) { setFlt(''); setHand(null); setMenu(null); } }, [reset]);
  // «назад» из открытой плитки возвращает к плиткам
  useEffect(() => {
    if (!shown || !ctx.inner) return undefined;
    ctx.inner.current = () => { if (!flt) return false; setFlt(''); return true; };
    return () => { ctx.inner.current = null; };
  }, [flt, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { if (shown) reload(); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const pl = (id) => (d.places || []).find((x) => x.id === id);
  const pn = (id) => { const p = pl(id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  const sn = (id, name) => { const m = (d.staff || []).find((x) => x.id === id); return who1((m && m.name) || name || ''); };
  const act = useCallback(async (key, fn, ok) => {
    if (busy) return;
    setBusy(key);
    try { await fn(); flash(ok); await reload(); ctx.load(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy('');
  }, [busy, reload, ctx]);
  const ask = (title, text, yes, fn) => Alert.alert(title, text || '', [{ text: tr('Отмена'), style: 'cancel' }, { text: yes, onPress: fn }]);

  if (!D) return <View style={{ padding: 16 }}><Skeleton rows={5} /></View>;
  const late = lateObjs(d), td = ymd(Date.now());
  const NS = D.ns || [], CI = D.cash || [], DAYS = D.days || [];
  const total = D.er.length + D.hd.length + D.due.length + CI.length + NS.length + D.lv.length + D.ap.length + D.dn.length + DAYS.length + late.length;
  // десять плиток: каждая открывает свой список. Фильтров нет — плитка и есть отбор.
  const N = decCounts(D, d), DK = ['ci', 'hd', 'er', 'du', 'ns', 'dy', 'lv', 'ap', 'dn', 'lt'].map((k) => 'dec:' + k);
  const KINDS = ordered(prefs, 'dec', DK).map((key) => [key.slice(4), SECTION[key][0], tileName(prefs, key, tr(SECTION[key][1])), N[key], tr(SECTION[key][1])]);
  const cur = flt, curK = KINDS.find((k) => k[0] === cur);
  const show = (k) => cur === k;

  const appeal = (r) => {
    const ap = r.kind === 'approve', v = String(txt[r.id] || '').trim(), files = D.files[r.id] || [];
    const dec = (what, ok) => {
      if (what === 'changes' && !v) return Alert.alert(tr('Внимание'), tr('Напишите, что исправить.'));
      return act('ap' + r.id, async () => { await rpc('appeal_decide', { p_id: r.id, p_decision: what, p_note: v || null, p_voice: null }); setTxt((o) => ({ ...o, [r.id]: '' })); }, ok);
    };
    const say = () => (v ? act('ap' + r.id, async () => { await rpc('appeal_say', { p_id: r.id, p_body: v, p_voice: null, p_files: [] }); setTxt((o) => ({ ...o, [r.id]: '' })); }, tr('Ответ отправлен')) : Alert.alert(tr('Внимание'), tr('Напишите ответ.')));
    return (
      <Card key={'ap' + r.id} i3="chat" title={sn(r.staff_id, r.staff_name) + ' · ' + (ap ? tr('просьба одобрить') : tr('обращение'))} sub={dt(r.created_at)}>
        {r.body ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{String(r.body).slice(0, 1200)}</Text> : files.length ? null : <Muted>{tr('голосом или файлом')}</Muted>}
        {files.length ? <Thumbs files={files} size={72} gap={6} /> : null}
        <TextInput value={txt[r.id] || ''} onChangeText={(t) => setTxt((o) => ({ ...o, [r.id]: t }))} placeholder={tr('Ваш ответ (по желанию)')} placeholderTextColor={C.muted} multiline maxLength={1000} style={inp} />
        {ap ? (
          <Row>
            <Pill flex kind="ok" title={tr('Одобрить')} disabled={!!busy} onPress={() => dec('approved', tr('Одобрено'))} />
            <Pill flex kind="plain" title={tr('Исправить')} disabled={!!busy} onPress={() => dec('changes', tr('Отправлено на исправление'))} />
            <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить обращение?'), '', tr('Отклонить'), () => dec('rejected', tr('Отклонено')))} />
          </Row>
        ) : (
          <Row>
            <Pill flex title={tr('Ознакомлен')} disabled={!!busy} onPress={() => dec('noted', tr('Отмечено: вы ознакомлены'))} />
            <Pill flex kind="plain" title={tr('Только ответить')} disabled={!!busy} onPress={say} />
          </Row>
        )}
        <VoiceBtn uid={ctx.uid} disabled={!!busy} onSend={(path) => act('ap' + r.id, async () => { await rpc('appeal_say', { p_id: r.id, p_body: v || null, p_voice: path, p_files: [] }); setTxt((o) => ({ ...o, [r.id]: '' })); }, tr('Ответ отправлен'))} />
      </Card>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8, paddingBottom: 24 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); ctx.load(); setRefreshing(false); }} />}>
        {cur ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 4 }}>
            <Tap onPress={() => setFlt('')} accessibilityLabel={tr('Назад')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
            <Text style={{ flex: 1, color: C.ink, fontSize: 18, fontWeight: '800' }}>{curK ? curK[2] : ''}</Text>
            {curK && curK[3] ? <View style={{ minWidth: 28, height: 26, borderRadius: 13, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{curK[3]}</Text></View> : null}
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 4 }}>
              <Icon3 name="tasks" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>{tr('Решения')}</Text>
                <Text style={{ color: C.muted, fontSize: 12.5 }}>{total ? tr('Ждут вашего решения') + ' · ' + total : tr('Всё в порядке')}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
              {KINDS.map(([k, ic, t, n, def]) => (
                <Tap key={k} onPress={() => setFlt(k)} onLongPress={() => setMenu({ key: 'dec:' + k, def, list: 'dec', keys: DK })} delayLongPress={350} accessibilityRole="button" accessibilityLabel={t + ' ' + n} accessibilityHint={tr('Удерживайте, чтобы настроить')} style={{ width: '48.8%', minHeight: 104, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 10, opacity: n ? 1 : 0.55 }}>
                  <Icon3 name={ic} size={40} />
                  <Text numberOfLines={2} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{t}</Text>
                  {n ? <View style={{ position: 'absolute', top: 8, right: 8, minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{n}</Text></View>
                    : <View style={{ position: 'absolute', top: 8, right: 8 }}><Icon name="checkmark-circle" size={22} color={C.ok} /></View>}
                </Tap>
              ))}
            </View>
            <Hint />
          </>
        )}
        {cur && curK && !curK[3] ? <View style={[card, { alignItems: 'center', paddingVertical: 28 }]}><Icon name="checkmark-circle" size={44} color={C.ok} /><Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{tr('Всё в порядке')}</Text><Muted style={{ textAlign: 'center' }}>{tr('Здесь сейчас ничего нет.')}</Muted></View> : null}

        {show('ci') && CI.map((x) => {
          const dis = x.status === 'disputed';
          // деньги на имя директора: подтверждает он сам
          if (!x.staff_id) return (
            <Card key={'ci' + x.id} i3="coins" title={tr('Вам выдали из кассы')} sub={[pn(x.place_id), String(x.purpose || '').split(' · ')[0], tr('выдано') + ' ' + dt(x.at)].filter(Boolean).join(' · ')} amount={x.amount}>
              <Row>
                <Pill flex kind="ok" title={tr('Я получил')} disabled={!!busy} onPress={() => ask(tr('Подтвердить получение?'), money(x.amount) + ' ֏', tr('Подтвердить'), () => act('ci' + x.id, () => rpc('cash_admin_confirm', { p_id: x.id, p_note: '' }), tr('Получение подтверждено')))} />
              </Row>
            </Card>
          );
          return (
            <Card key={'ci' + x.id} i3="coins" tone={dis ? 'bad' : null} title={who1(x.staff_name) + ' · ' + (dis ? tr('оспорил выдачу') : tr('не подтвердил получение'))} sub={[pn(x.place_id), String(x.purpose || '').split(' · ')[0], tr('выдано') + ' ' + dt(x.at)].filter(Boolean).join(' · ')} amount={x.amount} amountColor={C.bad}>
              {dis && x.dispute_note ? <Text style={{ color: C.ink, fontSize: 14.5 }}>«{String(x.dispute_note)}»</Text> : null}
              <Row>
                <Pill flex kind="ok" title={tr('Подтвердить за него')} disabled={!!busy} onPress={() => ask(tr('Подтвердить получение вместо работника?'), who1(x.staff_name) + ' · ' + money(x.amount) + ' ֏\n' + tr('Останется пометка, что подтвердил директор.'), tr('Подтвердить'), () => act('ci' + x.id, () => rpc('cash_admin_confirm', { p_id: x.id, p_note: '' }), tr('Подтверждено вместо работника')))} />
                <Pill flex kind="plain" title={tr('Работник')} onPress={() => ctx.openPerson(x.staff_id)} />
              </Row>
            </Card>
          );
        })}
        {show('hd') && D.hd.map((h) => (
          <Card key={'hd' + h.id} i3="walletin" title={who1(h.staff_name) + ' · ' + tr('деньги клиента у работника')} sub={[pn(h.place_id), h.how === 'bank' ? tr('клиент перевёл · проверить') : tr('ещё у работника'), dt(h.at)].filter(Boolean).join(' · ')} amount={h.amount} amountColor={C.ok}>
            {h.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(h.note)}</Text> : null}
            <Row><Pill flex kind="ok" title={tr('Принять')} onPress={() => setHand(h)} /><Pill flex kind="plain" title={tr('Объект')} onPress={() => ctx.openObj(h.place_id, null, 'omoney')} /></Row>
          </Card>
        ))}
        {show('er') && D.er.map((r) => {
          const e = D.exp[r.exp_id] || {};
          const ch = [r.total_new !== r.total_old ? tr('договор') + ' ' + money(r.total_old) + ' → ' + money(r.total_new) : '', r.left_new !== r.left_old ? tr('осталось получить') + ' ' + money(r.left_old) + ' → ' + money(r.left_new) : ''].filter(Boolean).join('\n');
          return (
            <Card key={'er' + r.id} i3="folders" title={(pn(e.place_id) || sv(e.source) || tr('Заказ')) + ' · ' + tr('изменение суммы заказа')} sub={[tr('просит') + ' ' + who1(r.by_name || tr('касса')), dt(r.created_at)].join(' · ')}>
              <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{ch}</Text>
              {r.note ? <Text style={{ color: C.muted, fontSize: 13.5 }}>«{String(r.note)}»</Text> : null}
              <Row>
                <Pill flex kind="ok" title={tr('Одобрить')} disabled={!!busy} onPress={() => ask(tr('Изменить сумму заказа?'), ch, tr('Одобрить'), () => act('er' + r.id, () => rpc('exp_edit_decide', { p_id: r.id, p_ok: true, p_note: null }), tr('Одобрено · сумма изменена')))} />
                <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить изменение?'), '', tr('Отклонить'), () => act('er' + r.id, () => rpc('exp_edit_decide', { p_id: r.id, p_ok: false, p_note: null }), tr('Отклонено · сумма не изменилась')))} />
              </Row>
            </Card>
          );
        })}
        {show('du') && D.due.map((e) => (
          <Card key={'du' + e.id} i3="calendar" tone="bad" title={(pn(e.place_id) || sv(e.source) || '—') + ' · ' + tr('срок оплаты прошёл')} sub={[tr('срок') + ' ' + dmy(e.due), e.kind === 'bank' ? tr('перевод') : e.kind === 'cash' ? tr('оплата') : '', (FIRM[e.firm] || {}).name].filter(Boolean).join(' · ')} amount={e.amount}>
            {e.place_id ? <Row><Pill flex kind="plain" title={tr('Открыть объект')} onPress={() => ctx.openObj(e.place_id, null, 'omoney')} /></Row> : null}
          </Card>
        ))}

        {show('ns') && NS.map((m) => {
          const unit = m.fuel_type === 'gas' ? tr('кг') : tr('л'), v = String(txt['ns' + m.id] || '').trim();
          return (
            <Card key={'ns' + m.id} i3="helmet" title={String(m.name || '—') + ' · ' + tr('новый работник')} sub={[m.phone, m.kind === 'office' ? tr('офисный') : String(m.car_model || tr('машина не указана')), m.norm_claimed ? m.norm_claimed + ' ' + unit + '/100 ' + tr('км') : '', dt(m.created_at)].filter(Boolean).join(' · ')}>
              <TextInput value={txt['ns' + m.id] || ''} onChangeText={(t) => setTxt((o) => ({ ...o, ['ns' + m.id]: t }))} placeholder={tr('Причина отказа (работник её увидит)')} placeholderTextColor={C.muted} maxLength={300} style={inp} />
              <Row>
                <Pill flex kind="ok" title={tr('Принять')} disabled={!!busy} onPress={() => ask(tr('Принять работника?'), String(m.name || '') + (m.norm_claimed ? '\n' + tr('Заявленный расход будет подтверждён') + ': ' + m.norm_claimed + ' ' + unit + '/100 ' + tr('км') : ''), tr('Принять'), () => act('ns' + m.id, async () => { const q = await supabase.from('staff').update({ status: 'approved', approved_at: new Date().toISOString(), norm_approved: m.norm_approved || m.norm_claimed || null }).eq('id', m.id); if (q.error) throw q.error; }, tr('Работник принят')))} />
                <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить заявку работника?'), String(m.name || ''), tr('Отклонить'), () => act('ns' + m.id, async () => { const q = await supabase.from('staff').update({ status: 'rejected', note: v || null }).eq('id', m.id); if (q.error) throw q.error; }, tr('Заявка отклонена')))} />
              </Row>
            </Card>
          );
        })}
        {show('dy') && DAYS.map((x) => (
          <Card key={'dy' + x.k} i3="warn" tone="bad" title={sn(x.staff_id) + ' · ' + tr('серьёзное отклонение')} sub={[dmy(ymd(x.t)), x.noShift ? tr('рабочий день не отмечен') : hm(x.t) + ' – ' + (x.e ? hm(x.e) : tr('сейчас работает'))].join(' · ')}>
            {x.flags.map((f, i) => <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}><Icon name="alert-circle" size={17} color={C.bad} style={{ marginTop: 1 }} /><Text style={{ flex: 1, color: C.ink, fontSize: 14 }}>{f}</Text></View>)}
            <Row>
              <Pill flex kind="plain" title={tr('Открыть день')} onPress={() => ctx.openPerson(x.staff_id, 'day', ymd(x.t))} />
              {x.loc ? <Pill kind="plain" title={tr('Карта')} onPress={() => Linking.openURL('https://www.google.com/maps?q=' + x.loc[0] + ',' + x.loc[1])} /> : null}
            </Row>
          </Card>
        ))}
        {show('lv') && D.lv.map((r) => (
          <Card key={'lv' + r.id} i3="calendar" title={sn(r.staff_id, r.staff_name) + ' · ' + tr('отсутствие')} sub={[dmy(r.day), hm5(r.t_from) + '–' + hm5(r.t_to)].join(' · ')}>
            {r.reason ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{String(r.reason)}</Text> : null}
            <Row>
              <Pill flex kind="ok" title={tr('Разрешить')} disabled={!!busy} onPress={() => act('lv' + r.id, () => rpc('leave_decide', { p_id: r.id, p_ok: true, p_note: null }), tr('Разрешено · работник получит уведомление'))} />
              <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить отсутствие?'), hy(sn(r.staff_id, r.staff_name), 'dat') + ' · ' + dmy(r.day), tr('Отклонить'), () => act('lv' + r.id, () => rpc('leave_decide', { p_id: r.id, p_ok: false, p_note: null }), tr('Отклонено · работник получит уведомление')))} />
            </Row>
          </Card>
        ))}
        {show('ap') && D.ap.map(appeal)}
        {show('dn') && D.dn.map((r) => {
          const lateN = r.due && r.due < td;
          return (
            <Card key={'dn' + r.id} i3="chat" title={who1(r.by_name || tr('касса')) + ' · ' + tr('напоминание')} sub={[dt(r.created_at), r.due ? (lateN ? tr('срок прошёл') + ' ' : r.due === td ? tr('сегодня') + ' · ' : tr('до') + ' ') + dmy(r.due) : '', r.priority === 'urgent' ? tr('срочно') : '', r.status === 'seen' ? tr('вы видели') : ''].filter(Boolean).join(' · ')} tone={lateN || r.priority === 'urgent' ? 'bad' : null}>
              <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{String(r.title || '')}</Text>
              {r.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(r.note)}</Text> : null}
              <Row>
                {r.status === 'new' ? <Pill flex kind="plain" title={tr('Видел')} disabled={!!busy} onPress={() => act('dn' + r.id, () => rpc('dir_note_mark', { p_id: r.id, p_what: 'seen', p_note: null }), tr('Отмечено · касса увидит, что вы прочитали'))} /> : null}
                <Pill flex kind="ok" title={tr('Уже сделано')} disabled={!!busy} onPress={() => act('dn' + r.id, () => rpc('dir_note_mark', { p_id: r.id, p_what: 'done', p_note: null }), tr('Отмечено: сделано'))} />
                {r.place_id && pl(r.place_id) ? <Pill kind="plain" title={tr('Объект')} onPress={() => ctx.openObj(r.place_id)} /> : r.lat != null ? <Pill kind="plain" title={tr('Карта')} onPress={() => Linking.openURL('https://www.google.com/maps?q=' + r.lat + ',' + r.lng)} /> : null}
              </Row>
            </Card>
          );
        })}

        {show('lt') && late.map(({ p, sc }) => (
          <Card key={'lt' + p.id} i3="o_solar" tone="bad" title={(String(p.client_name || '').trim() || p.name) + ' · ' + tr('срок стадии прошёл')} sub={[String(sc.cur.name || ''), sc.daysIn + ' ' + tr('дн.') + (sc.lim ? ' / ' + sc.lim : ''), (FIRM[p.firm] || {}).name].filter(Boolean).join(' · ')}>
            <Row><Pill flex kind="plain" title={tr('Открыть объект')} onPress={() => ctx.openObj(p.id)} /></Row>
          </Card>
        ))}
      </ScrollView>
      <TileMenu m={menu} onClose={() => setMenu(null)} />
      <HandSheet h={hand} pname={hand ? pn(hand.place_id) : ''} onClose={() => setHand(null)} onDone={() => { reload(); ctx.load(); }} />
    </View>
  );
}
