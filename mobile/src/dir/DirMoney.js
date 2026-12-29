// «Деньги» у директора: состояние фирмы, восемь окон как на сайте, запросы денег по всем объектам, деньги одного объекта.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Image, RefreshControl } from 'react-native';
import { supabase } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { FIRM, FirmLogo } from '../ui3';
import { tr } from '../i18n';
import { DirReqCard, money, isWait } from './DirReqCard';
import { loadMoney, calc, shares, objMoney, sum, firmResult, firmRows, monOf } from './money';
import { RecSheet, recOut, recIn, recCash } from './DirRec';
import { sv, who1 } from './sv';
import { useToTop } from './ToTop';
import { StaffPick } from './StaffPick';
import { DirGive } from './DirGive';
import { ExpSheet } from './DirObjParts';
import { HandSheet } from './DirDecide';
import { Partners } from './DirMore3';
import { Why, SpentMonth, NoObj, NoFirm, noObjList, noFirmCount } from './DirMore';
import { usePrefs, tileName, TileMenu } from './tiles';

const p2 = (n) => String(n).padStart(2, '0');
const dm = (t) => { const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
const dmStr = (s) => { const a = String(s || '').slice(0, 10).split('-'); return a.length === 3 ? a[2] + '.' + a[1] : ''; };
const sg = (n) => (n < 0 ? '− ' : '') + money(Math.abs(n));
const first = who1;   // имя — первым словом; служебное «кто» (офис, бригада) — целиком
const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12 };

// один общий кэш на приложение: деньги грузятся долго, перечитываем по кнопке и раз в минуту
let CACHE = null, BUSY = null;
export function useMoney() {
  const [D, setD] = useState(CACHE);
  const reload = useCallback(async () => {
    if (!BUSY) BUSY = loadMoney().then((x) => { CACHE = x; BUSY = null; return x; }, (e) => { BUSY = null; throw e; });
    try { setD(await BUSY); } catch (e) { setD((x) => x || { err: String((e && e.message) || e), cash: [], reqs: [], exp: [], places: [], log: [], debts: [], bank: [], fix: [], unpl: [] }); }
  }, []);
  useEffect(() => { if (!CACHE || Date.now() - CACHE.at > 60000) reload(); }, [reload]);
  return [D, reload];
}

function FirmSwitch({ on, onPick }) {
  const b = (k, inner) => (
    <Tap key={k || 'all'} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} accessibilityLabel={k ? FIRM[k].name : tr('Все')}
      style={{ flex: k === 'ae' ? 1.3 : k ? 1 : 0.8, height: 44, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: on === k ? C.sun : 'transparent', opacity: on === k ? 1 : 0.75 }}>{inner}</Tap>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 6, padding: 5, borderRadius: 24, backgroundColor: 'rgba(18,58,51,0.09)' }}>
      {b('', <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr('Все')}</Text>)}
      {b('ae', <FirmLogo firm="ae" />)}
      {b('eb', <FirmLogo firm="eb" />)}
    </View>
  );
}

const Head = ({ title, sub, onBack }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 2 }}>
    {onBack ? <Tap onPress={onBack} accessibilityLabel={tr('Назад')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow-back" size={21} color={C.pine} /></Tap> : <Icon3 name="coins" size={44} />}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: C.ink, fontSize: onBack ? 18 : 20, fontWeight: '800' }}>{title}</Text>
      {sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{sub}</Text> : null}
    </View>
  </View>
);
const Total = ({ label, value, color = C.ink }) => (
  <View style={[card, { flexDirection: 'row', alignItems: 'baseline', gap: 8 }]}>
    <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{label}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color, fontSize: 22, fontWeight: '800' }}>{value} ֏</Text>
  </View>
);
// строка списка: значок, название, подпись, сумма справа
function Line({ icon, title, sub, value, color = C.ink, onPress, last, bar, over }) {
  const inner = (
    <View style={{ paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: '#edf1ef', gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon ? <Icon3 name={icon} size={34} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{title}</Text>
          {sub ? <Text style={{ color: C.muted, fontSize: 12 }}>{sub}</Text> : null}
        </View>
        <Text style={{ color, fontSize: 14.5, fontWeight: '800' }}>{value}</Text>
        {onPress ? <Icon name="chevron-forward" size={16} color="#8a9893" /> : null}
      </View>
      {bar != null ? <View style={{ height: 8, borderRadius: 4, backgroundColor: '#eef2f0', overflow: 'hidden' }}><View style={{ width: Math.max(2, Math.min(100, bar)) + '%', height: 8, backgroundColor: over ? C.bad : C.sun }} /></View> : null}
    </View>
  );
  return onPress ? <Tap onPress={onPress} accessibilityRole="button">{inner}</Tap> : inner;
}
const Empty = ({ t }) => <Muted style={{ textAlign: 'center', padding: 18 }}>{t}</Muted>;

// доли компаний мелко под общей суммой; третья строка — то, что не отнесено ни к одной
function Split({ v, c, tiny }) {
  const L = [['Solar', v.a], ['Energo', v.b]].concat(Math.abs(v.c) >= 1 ? [[tr('Общ.'), v.c]] : []);
  return L.map(([t, x]) => (
    <View key={t} style={{ flexDirection: 'row', alignItems: 'baseline', gap: tiny ? 3 : 6, alignSelf: 'stretch' }}>
      <Text style={{ flex: tiny ? undefined : 1, color: C.muted, fontSize: tiny ? 9.5 : 11.5, fontWeight: '700' }}>{t}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flex: tiny ? 1 : undefined, textAlign: 'right', color: x < 0 ? C.bad : t === 'Solar' || t === 'Energo' ? c : C.muted, fontSize: tiny ? 10 : 12.5, fontWeight: '800' }}>{(x < 0 ? '− ' : '') + money(Math.abs(x)) + (tiny ? '' : ' ֏')}</Text>
    </View>
  ));
}
// восемь окон: номер, название (как на сайте), откуда берётся сумма
const WIN = [
  [1, 'В кассе останется', (m) => m.cash, 'ink'], [2, 'В банке', (m) => m.bank, 'ink'],
  [3, 'Ожидаемая оплата', (m) => m.s3, 'ok'], [4, 'Ожидаемый перевод', (m) => m.s4, 'ok'],
  [5, 'Остатки партнёров', (m) => m.part, 'bad'], [6, 'Расход по объектам', (m) => m.fore, 'bad'],
  [7, 'Ежемесячные постоянные', (m) => m.fixed, 'bad'], [8, 'Непредвиденные', (m) => m.unpl, 'bad'],
];
const COL = { ink: C.ink, ok: C.ok, bad: C.bad };

function Window({ n, D, m, firm, ctx, onBack, onPrt }) {
  const tt = useToTop();
  const [rec, setRec] = useState(null);
  const [expW, setExpW] = useState(null);    // лист ожидаемой оплаты: откуда сумма
  const [who, setWho] = useState('');
  const w = WIN[n - 1], pn = (id) => { const p = (D.places || []).find((x) => x.id === id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  let total = w[2](m), body;
  // банк и партнёры ведутся двумя группами — «Արև» и «Սոլար» (как на сайте): заголовок с итогом у каждой
  const two = (L, isSolar, row, tot) => [['Արև', L.filter((x) => !isSolar(x))], ['Սոլար', L.filter(isSolar)]].filter((g) => g[1].length).map(([t, l], gi) => (
    <View key={t}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: gi ? 10 : 6, marginHorizontal: -5, paddingHorizontal: 10, minHeight: 40, borderRadius: 14, backgroundColor: '#eef3f0' }}>
        <Text style={{ flex: 1, color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{t}</Text>
        <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{tot(l)} ֏</Text>
      </View>
      {l.map((x, i) => row(x, i === l.length - 1))}
    </View>
  ));
  // общий вид: строки раскладываются по фирмам, у каждой свой итог
  const grp = (L, row) => {
    if (firm) return L.map((x, i) => row(x, i === L.length - 1));
    const G = [['ae', FIRM.ae.name], ['eb', FIRM.eb.name], ['', tr('Общее')]].map(([k, t]) => [k, t, L.filter((x) => (k ? x.firm === k : x.firm !== 'ae' && x.firm !== 'eb'))]).filter((g) => g[2].length);
    return G.map(([k, t, l], gi) => (
      <View key={'g' + k}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: gi ? 10 : 6, marginHorizontal: -5, paddingHorizontal: 10, minHeight: 40, borderRadius: 14, backgroundColor: '#eef3f0' }}>
          {FIRM[k] ? <Image source={FIRM[k].logo} style={{ width: k === 'ae' ? 62 : 24, height: 24, borderRadius: 6 }} resizeMode="contain" /> : null}
          <Text numberOfLines={1} style={{ flex: 1, color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{t}</Text>
          <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{money(sum(l))} ֏</Text>
        </View>
        {l.map((x, i) => row(x, i === l.length - 1))}
      </View>
    ));
  };
  if (n === 1) {
    const L = D.cash.filter((x) => !who || x.staff_id === who).slice(0, who ? 400 : 120);   // касса общая: записи всех фирм
    if (who) total = L.reduce((a, x) => a + (x.kind === 'topup' ? 1 : -1) * (+x.amount || 0), 0);
    body = L.length ? L.map((x, i) => <Line key={x.id} last={i === L.length - 1} icon={x.kind === 'topup' ? 'walletin' : 'coins'} title={String(x.purpose || x.partner || x.staff_name || (x.kind === 'topup' ? tr('Приход') : tr('Выдача')))} sub={[dm(x.t), first(x.staff_name), pn(x.place_id)].filter(Boolean).join(' · ')} value={(x.kind === 'topup' ? '+ ' : '− ') + money(x.amount)} color={x.kind === 'topup' ? C.ok : C.bad} onPress={() => setRec(recCash(x, pn))} />) : <Empty t={tr('Записей пока нет.')} />;
  } else if (n === 2) {
    const L = m.accs;
    body = L.length ? two(L, (x) => x.grp === 'solar', (x, last) => <Line key={x.id} last={last} icon="wallet" title={String(x.name || '')} sub={x.t ? [tr('обновлено') + ' ' + dm(x.t), first(x.updated_by)].filter(Boolean).join(' · ') : tr('остаток ещё не записан')} value={money(x.amount)} />, (l) => money(sum(l))) : <Empty t={tr('Банковские счета ещё не добавлены.')} />;
  } else if (n === 3 || n === 4) {
    const L = (n === 3 ? m.ec : m.eb).slice().sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
    const td = new Date().toISOString().slice(0, 10);
    body = L.length ? grp(L, (e, last) => <Line key={e.id} last={last} icon="house" title={pn(e.place_id) || String(e.source || '')} sub={[pn(e.place_id) ? String(e.source || '') : '', e.due ? (e.due < td ? tr('просрочено') + ' · ' : tr('до') + ' ') + dmStr(e.due) : ''].filter(Boolean).join(' · ')} value={money(e.amount)} color={e.due && e.due < td ? C.bad : C.ink} onPress={() => setExpW(e)} />) : <Empty t={tr('Ожидаемых поступлений нет.')} />;
  } else if (n === 5) {
    const L = D.debts;
    body = L.length ? two(L, (x) => x.g === 'Սոլար', (x, last) => <Line key={x.g + x.name} last={last} icon="handshake" title={x.name} sub={x.plan ? tr('запланирована оплата') + ' ' + money(x.plan) : ''} value={sg(x.debt)} color={x.debt > 0 ? C.bad : C.ok} />, (l) => sg(sum(l, (x) => x.debt))) : <Empty t={tr('Остатков по партнёрам нет.')} />;
  } else if (n === 6) {
    const L = m.fc.slice().sort((a, b) => b.amount - a.amount);
    body = L.length ? grp(L, (x, last) => <Line key={x.p.id} last={last} title={String(x.p.client_name || '').trim() || x.p.name} sub={tr('план') + ' ' + money(x.plan) + ' · ' + tr('потрачено') + ' ' + money(x.sp)} value={money(x.amount)} bar={x.plan ? (x.sp / x.plan) * 100 : 0} over={x.sp > x.plan} color={x.sp > x.plan ? C.bad : C.ink} onPress={() => ctx.openObj(x.p.id, null, 'omoney')} />) : <Empty t={tr('Прогноз расхода по объектам не задан.')} />;
  } else if (n === 7) {
    const L = m.fx;
    body = L.length ? grp(L, (x, last) => <Line key={x.id} last={last} icon="calendar" title={String(x.name || '')} sub={[tr('всего') + ' ' + money(x.tot), x.debt ? tr('с прошлых месяцев') + ' ' + money(x.debt) : '', x.got ? tr('оплачено') + ' ' + money(x.got) : '', x.wait ? tr('ждёт одобрения') + ' ' + money(x.wait) : ''].filter(Boolean).join(' · ')} value={money(x.amount)} color={x.amount ? C.bad : C.ok} />) : <Empty t={tr('Постоянных расходов нет.')} />;
  } else {
    const L = m.un;
    body = L.length ? grp(L, (x, last) => <Line key={x.id} last={last} icon="warn" title={String(x.name || '')} sub={[dm(x.t), first(x.by_name)].filter(Boolean).join(' · ')} value={money(x.amount)} />) : <Empty t={tr('Непредвиденных расходов нет.')} />;
  }
  return (
    <View style={{ flex: 1 }}>
    <ScrollView {...tt.props} contentContainerStyle={{ padding: 14, gap: 8 }}>
      <ExpSheet e={expW} D={D} pname={expW ? pn(expW.place_id) : ''} onClose={() => setExpW(null)} onObj={(id) => ctx.openObj(id, null, 'omoney')} />
      <RecSheet rec={rec} onClose={() => setRec(null)} onObj={(id) => ctx.openObj(id, null, 'omoney')} />
      <Head title={n + '. ' + tr(w[1])} sub={firm ? FIRM[firm].name : tr('Все фирмы')} onBack={onBack} />
      {n === 5 && firm ? <View style={[card, { backgroundColor: C.sunSoft }]}><Text style={{ color: C.warn, fontWeight: '700', fontSize: 13 }}>{tr('Остатки партнёров не делятся по фирмам. Они вычитаются только в общем виде; ниже — все партнёры.')}</Text></View> : n === 7 && m.fx.length ? null : <Total label={tr('Всего')} value={n === 5 || who ? sg(total) : money(total)} color={COL[w[3]]} />}
      {n === 1 ? <StaffPick wide staff={ctx.d.staff} value={who} onPick={setWho} /> : null}
      {n === 7 && m.fx.length ? <View style={[card, { flexDirection: 'row', gap: 8 }]}>
        {[['всего', m.fxT, C.ink], ['оплачено', m.fxG, C.ok], ['осталось', m.fixed, m.fixed ? C.bad : C.ok]].map(([t, v, c]) => (
          <View key={t} style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>{tr(t)}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: c, fontSize: 16, fontWeight: '800' }}>{money(v)}</Text>
          </View>
        ))}
      </View> : null}
      <View style={[card, { paddingVertical: 4 }]}>{body}</View>
      {n === 5 && onPrt ? <Tap onPress={onPrt} accessibilityRole="button" style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}><Icon3 name="handshake" size={34} /><View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{tr('Партнёры')}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{tr('справочник и поступления по каждому')}</Text></View><Icon name="chevron-forward" size={17} color="#8a9893" /></Tap> : null}
      {n === 6 ? <Muted style={{ paddingHorizontal: 4, fontSize: 12 }}>{tr('Красным — где потрачено больше запланированного.')}</Muted> : null}
    </ScrollView>
    {tt.btn}
    </View>
  );
}

// записи, из которых сложился результат фирмы: оплаты клиентов или расходы; каждая открывается
function FirmList({ D, firm, mon, what, ctx, onBack }) {
  const tt = useToTop();
  const [rec, setRec] = useState(null);
  const pn = (id) => { const p = (D.places || []).find((x) => x.id === id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  const [who, setWho] = useState('');
  const out = what === 'sp', L = firmRows(D, firm, mon, what).filter((x) => !who || !out || x.requester_id === who);
  const total = sum(L, (x) => (out ? +x.amount_approved || +x.amount_asked || 0 : +x.amount || 0));
  return (
    <View style={{ flex: 1 }}>
    <ScrollView {...tt.props} contentContainerStyle={{ padding: 14, gap: 8 }}>
      <RecSheet rec={rec} onClose={() => setRec(null)} onObj={(id) => ctx.openObj(id, null, 'omoney')} />
      <Head title={tr(out ? 'Потрачено' : 'Получено')} sub={FIRM[firm].name + ' · ' + (mon ? monLabel(mon) : tr('На сегодня'))} onBack={onBack} />
      <Total label={tr('Всего')} value={money(total)} color={out ? C.bad : C.ok} />
      {out ? <StaffPick wide staff={ctx.d.staff} value={who} onPick={setWho} /> : null}
      <View style={[card, { paddingVertical: 4 }]}>
        {L.length ? L.slice(0, 300).map((x, i) => (out
          ? <Line key={x.id} last={i === Math.min(L.length, 300) - 1} icon={x.cat === 'fuel' ? 'fuel' : x.cat === 'tool' ? 'wrench' : 'cart'} title={String(x.purpose || '').split(' · ')[0] || tr('Расход')} sub={[dm(x.pt), first(x.requester_name), pn(x.place_id)].filter(Boolean).join(' · ')} value={'− ' + money(+x.amount_approved || +x.amount_asked || 0)} color={C.bad} onPress={() => setRec(recOut(x, pn))} />
          : <Line key={x.id} last={i === Math.min(L.length, 300) - 1} icon="walletin" title={pn(x.place_id) || String(x.source || '') || tr('Оплата клиента')} sub={[dm(x.t), x.how === 'bank' ? tr('перевод') : tr('оплата'), first(x.by_name)].filter(Boolean).join(' · ')} value={'+ ' + money(x.amount)} color={C.ok} onPress={() => setRec(recIn(x, pn))} />
        )) : <Empty t={tr('Записей нет.')} />}
      </View>
    </ScrollView>
    {tt.btn}
    </View>
  );
}

// все запросы, ждущие решения, по всем объектам
// одобрено директором, кассир ещё не выдал: из чего сложилась плитка «Հաստատված է տրման»
const apprOf = (D) => ((D && D.reqs) || []).filter((r) => r.status === 'approved');
const apprSum = (L) => L.reduce((a, r) => a + (+r.amount_approved || +r.amount_asked || 0), 0);
function Approved({ D, ctx, onBack }) {
  const L = apprOf(D).slice().sort((a, b) => String(a.decided_at || a.created_at).localeCompare(String(b.decided_at || b.created_at)));
  const pn = (id) => { const p = (D.places || []).find((x) => x.id === id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 10, paddingBottom: 24, gap: 9 }}>
      <Head title={tr('Одобрено к выдаче')} sub={tr('Кассир ещё не выдал')} onBack={onBack} />
      <Total label={tr('Всего') + ' · ' + L.length} value={money(apprSum(L))} />
      <View style={card}>
        {L.length ? L.map((r, i) => (
          <Line key={r.id} last={i === L.length - 1} icon="coins" title={String(sv(r.requester_name) || '—')} sub={[pn(r.place_id), String(sv(r.purpose) || '').split(' · ')[0], tr('одобрено') + ' ' + dmStr(r.decided_at || r.created_at)].filter(Boolean).join(' · ')}
            value={money(+r.amount_approved || +r.amount_asked || 0) + ' ֏'} onPress={r.place_id ? () => ctx.openObj(r.place_id, null, 'omoney') : undefined} />
        )) : <Empty t={tr('Всё одобренное уже выдано.')} />}
      </View>
    </ScrollView>
  );
}

function Requests({ ctx, onBack, firm }) {
  const tt = useToTop();
  const [all, setAll] = useState(false);   // показать и запросы других фирм
  const [rows, setRows] = useState(null);
  const [plus, setPlus] = useState(null);
  const load = useCallback(async () => {
    const q = await supabase.from('cash_requests').select('id,place_id,firm,requester_id,requester_name,amount_asked,amount_approved,status,purpose,cat,created_at').in('status', ['new', 'forwarded', 'waiting']).order('created_at', { ascending: true }).limit(200);
    if (q.error) return setRows([]);
    const o = {}; (q.data || []).forEach((x) => { o[x.id] = { ...x, requester_name: sv(x.requester_name), purpose: sv(x.purpose), notes: [], photos: [], voice: 0 }; });
    const ids = Object.keys(o);
    if (ids.length) {
      const lg = await supabase.from('cash_request_log').select('request_id,kind,body,path,actor_role,actor_name,at').in('request_id', ids).in('kind', ['text', 'photo', 'voice']).order('at', { ascending: true }).limit(500);
      (lg.data || []).forEach((e) => { const r = o[e.request_id]; if (!r) return; if (e.kind === 'text' && e.body) r.notes.push({ t: String(e.body), by: e.actor_name || '', role: e.actor_role }); else if (e.kind === 'photo' && e.path) r.photos.push({ path: e.path, kind: 'photo', by: e.actor_name, at: e.at }); else if (e.kind === 'voice' && e.path) r.voice += 1; });
    }
    setRows(Object.values(o));
  }, []);
  useEffect(() => { load(); }, [load]);
  const pn = (id) => { const p = (ctx.d.places || []).find((x) => x.id === id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  // фирма запроса: своя, иначе фирма объекта
  const fOf = (r) => r.firm || ((ctx.d.places || []).find((x) => x.id === r.place_id) || {}).firm || '';
  const strict = firm && !all;
  const list = rows == null ? null : strict ? rows.filter((r) => fOf(r) === firm) : rows;
  const other = rows == null || !strict ? 0 : rows.length - list.length;
  return (
    <View style={{ flex: 1 }}>
    <ScrollView {...tt.props} contentContainerStyle={{ padding: 14, gap: 10 }} keyboardShouldPersistTaps="handled">
      <Head title={tr('Запросы денег')} sub={strict ? FIRM[firm].name : tr('все объекты')} onBack={onBack} />
      {other ? (
        <Tap onPress={() => setAll(true)} accessibilityRole="button" style={{ minHeight: 44, borderRadius: 16, backgroundColor: '#fde8e6', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, color: C.bad, fontWeight: '800', fontSize: 13 }}>{tr('В другой фирме ждут запросы') + ' · ' + other}</Text><Icon name="chevron-forward" size={16} color={C.bad} />
        </Tap>
      ) : null}
      {list == null ? <Skeleton rows={3} /> : !list.length ? <Empty t={tr('Запросов, ждущих решения, нет.')} /> : list.map((r) => (
        <View key={r.id} style={{ gap: 4 }}>
          {r.place_id ? (
            <Tap onPress={() => ctx.openObj(r.place_id, r.id, 'omoney')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, minHeight: 30 }}>
              <Icon3 name="house" size={22} /><Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 13 }}>{pn(r.place_id) || tr('Объект')}</Text><Icon name="chevron-forward" size={15} color="#8a9893" />
            </Tap>
          ) : <Text style={{ color: C.muted, fontWeight: '700', fontSize: 12.5, paddingHorizontal: 4 }}>{tr('Без объекта')}</Text>}
          {/* больше запрошенного одобряется в ленте объекта: там есть поле для задания */}
          <DirReqCard r={r} plus={plus} onOpen={r.place_id ? () => ctx.openObj(r.place_id, r.id, 'omoney') : null} onPlus={(v) => { if (v && r.place_id) ctx.openObj(r.place_id, r.id); else setPlus(null); }} onChanged={() => { load(); ctx.load(); }} />
        </View>
      ))}
    </ScrollView>
    {tt.btn}
    </View>
  );
}

const RU_MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const monLabel = (m) => tr(RU_MON[+m.slice(5) - 1]) + ' ' + m.slice(0, 4);
const shiftMon = (m, k) => { const d = new Date(+m.slice(0, 4), +m.slice(5) - 1 + k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

export function DirMoney({ ctx, shown = true, nav, reset = 0 }) {
  const prefs = usePrefs();
  const [menu, setMenu] = useState(null);       // меню плитки по долгому нажатию
  const tt = useToTop();
  const curMon = monOf(Date.now());
  const [D, reload] = useMoney();
  const [firm, setFirm] = useState('');
  const [view, setView] = useState(null);       // null | 1..8 | 'reqs'
  const [mon, setMon] = useState(null);         // null — на данный момент; 'ГГГГ-ММ' — выбранный месяц
  const [give, setGive] = useState(false);      // лист «выдать из кассы»
  const [from, setFrom] = useState(null);       // откуда открыли окно: 'in' | 'out' | null
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // «назад» из окна возвращает к восьми окнам; порядок решает корень приложения
    if (!shown) return undefined;
    ctx.inner.current = () => { if (!view) return false; if (typeof view === 'number' && from) { setView(from); setFrom(null); } else setView(null); return true; };
    return () => { ctx.inner.current = null; };
  }, [view, shown, from]);
  useEffect(() => { if (nav && nav.to === 'money') { setFrom(null); if (nav.k === 'give') { setView(null); setGive(true); } else { setGive(false); setView(nav.k); } } }, [nav && nav.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // кнопка «Деньги» нижней панели: всегда главная раздела
  useEffect(() => { if (reset) { setView(null); setFrom(null); setGive(false); setMenu(null); if (tt.up) tt.up(); } }, [reset]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useMemo(() => (D && D.cash ? calc(D, firm) : null), [D, firm]);
  // общий вид: настоящие деньги компании (касса, банк, долги партнёрам, общие расходы).
  // Фирма: только её собственный результат — без кассы, банка, партнёров и общих расходов.
  const fr = useMemo(() => (D && D.cash && firm ? firmResult(D, firm, mon) : null), [D, firm, mon]);
  const all = useMemo(() => (D && D.cash ? calc(D, '') : null), [D]);
  if (view === 'reqs') return <Requests ctx={ctx} firm={firm} onBack={() => setView(null)} />;
  if (view === 'appr' && D) return <Approved D={D} ctx={ctx} onBack={() => setView(null)} />;
  if ((view === 'got' || view === 'sp') && D && firm) return <FirmList D={D} firm={firm} mon={mon} what={view} ctx={ctx} onBack={() => setView(null)} />;
  if (!D || !m || !all) return <View style={{ padding: 14, gap: 10 }}><Head title={tr('Деньги')} sub={tr('Все фирмы')} /><Skeleton rows={5} /></View>;
  // «Придёт» и «Уйдёт»: из каких окон сложилась цифра; строка открывает окно, «назад» из окна возвращает сюда
  if (view === 'in' || view === 'out') {
    const mm = firm ? m : all, W = WIN.filter((w) => (view === 'in' ? w[0] === 3 || w[0] === 4 : w[0] >= 5)), tot = view === 'in' ? mm.s34 : mm.exp;
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
        <Head title={tr(view === 'in' ? 'Придёт' : 'Уйдёт')} sub={firm ? FIRM[firm].name : tr('Вся компания')} onBack={() => setView(null)} />
        <Total label={tr('Всего')} value={money(tot)} color={view === 'in' ? C.ok : C.bad} />
        <View style={[card, { paddingVertical: 4 }]}>
          {W.map((w, i) => { const off = !!firm && w[0] === 5; return (
            <Tap key={w[0]} disabled={off} onPress={() => { setFrom(view); setView(w[0]); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, borderBottomWidth: i === W.length - 1 ? 0 : 1, borderBottomColor: '#edf1ef' }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{w[0] + '. ' + tr(w[1])}</Text>
                {w[0] === 7 && mm.fx.length ? <Text style={{ color: C.muted, fontSize: 12 }}>{tr('осталось') + ' · ' + tr('всего') + ' ' + money(mm.fxT) + ' · ' + tr('оплачено') + ' ' + money(mm.fxG)}</Text> : null}
              </View>
              <Text style={{ color: off ? C.muted : COL[w[3]], fontSize: 14.5, fontWeight: '800' }}>{off ? '—' : money(w[2](mm)) + ' ֏'}</Text>
              {off ? null : <Icon name="chevron-forward" size={16} color="#8a9893" />}
            </Tap>
          ); })}
        </View>
        {firm && view === 'out' ? <Text style={{ color: C.muted, fontSize: 12, paddingHorizontal: 4 }}>{tr('Остатки партнёров считаются только в общем виде.')}</Text> : null}
      </ScrollView>
    );
  }
  if (view === 'why') return <Why m={all} onBack={() => setView(null)} onWin={(n) => { setFrom('why'); setView(n); }} />;
  if (view === 'spent') return <SpentMonth D={D} ctx={ctx} onBack={() => setView(null)} />;
  if (view === 'noobj') return <NoObj D={D} onBack={() => setView(null)} />;
  if (view === 'nofirm') return <NoFirm D={D} ctx={ctx} reload={reload} onBack={() => setView(null)} />;
  if (view === 'prt') return <Partners ctx={ctx} D={D} onBack={() => { setView(from === 5 ? 5 : null); setFrom(null); }} />;
  if (view) return <Window n={view} D={D} m={m} firm={firm} ctx={ctx} onPrt={() => { setFrom(5); setView('prt'); }} onBack={() => { setView(from); setFrom(null); }} />;
  const wait = (ctx.d.reqs || []).length, share = firm ? null : shares(D, all);
  const cell = (l, v, c, go, k) => {
    const box = { flex: 1, backgroundColor: '#f3f6f5', borderRadius: 14, paddingVertical: 7, paddingHorizontal: 4, alignItems: 'center', minHeight: go ? 48 : 0, justifyContent: 'center' };
    const inner = (<>
      <Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{l}{go ? '  ›' : ''}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: c, fontSize: 13, fontWeight: '800' }}>{v}</Text>
      {k && share ? <Split v={share(k)} c={C.ink} tiny /> : null}
    </>);
    return go ? <Tap key={l} onPress={go} accessibilityRole="button" style={box}>{inner}</Tap> : <View key={l} style={box}>{inner}</View>;
  };
  return (
    <View style={{ flex: 1 }}>
    <ScrollView {...tt.props} contentContainerStyle={{ padding: 14, gap: 8 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await reload(); await ctx.load(); setBusy(false); }} />}>
      <Head title={tr('Деньги')} sub={firm ? FIRM[firm].name : tr('Вся компания')} />
      {D.err ? <Text style={{ color: C.bad, fontWeight: '700' }}>{D.err}</Text> : null}
      <FirmSwitch on={firm} onPick={setFirm} />
      {fr ? (
      <View style={[card, { gap: 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{tr('Получено − потрачено') + (!mon && fr.since ? ' · ' + tr('с {d}').replace('{d}', dm(fr.since)) : '')}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: fr.res < 0 ? C.bad : C.ok, fontSize: 24, fontWeight: '800' }}>{sg(fr.res)} ֏</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Tap onPress={() => setMon(null)} accessibilityRole="button" accessibilityState={{ selected: !mon }} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: !mon ? C.pine : '#f3f6f5' }}><Text style={{ color: !mon ? '#fff' : C.pine, fontWeight: '800', fontSize: 12.5 }}>{tr('На сегодня')}</Text></Tap>
          <View style={{ flex: 1, minHeight: 40, borderRadius: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: mon ? C.pine : '#f3f6f5' }}>
            <Tap onPress={() => setMon(shiftMon(mon || curMon, -1))} accessibilityLabel={tr('Предыдущий месяц')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={18} color={mon ? '#fff' : C.pine} /></Tap>
            <Tap onPress={() => setMon(mon || curMon)} accessibilityRole="button" accessibilityState={{ selected: !!mon }} style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: mon ? '#fff' : C.pine, fontWeight: '800', fontSize: 12.5 }}>{monLabel(mon || curMon)}</Text></Tap>
            <Tap disabled={(mon || curMon) >= curMon} onPress={() => setMon(shiftMon(mon || curMon, 1))} accessibilityLabel={tr('Следующий месяц')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: (mon || curMon) >= curMon ? 0.3 : 1 }}><Icon name="chevron-forward" size={18} color={mon ? '#fff' : C.pine} /></Tap>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {cell(tr('Получено'), '+ ' + money(fr.got), C.ok, () => setView('got'))}{cell(tr('Потрачено'), '− ' + money(fr.spent), C.bad, () => setView('sp'))}
        </View>
        {mon ? null : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {cell(tr('Придёт'), '+ ' + money(m.s34), C.ok, () => setView('in'))}{cell(tr('Уйдёт'), '− ' + money(m.exp), C.bad, () => setView('out'))}
        </View>
        )}
        <Text style={{ color: C.muted, fontSize: 11.5 }}>{tr('Только деньги этой фирмы. Касса, банк, партнёры и общие расходы — в общем виде.')}</Text>
        {fr.common || fr.noFirm ? <Text style={{ color: C.muted, fontSize: 11.5 }}>{tr('В эту цифру не вошло') + '՝ ' + [fr.common ? tr('общие расходы') + ' ' + money(fr.common) + ' ֏' : '', fr.noFirm ? tr('расходы без фирмы') + ' ' + money(fr.noFirm) + ' ֏' : ''].filter(Boolean).join(', ')}</Text> : null}
      </View>
      ) : (
      <View style={[card, { gap: 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{tr('Касса и банк')}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.ink, fontSize: 24, fontWeight: '800' }}>{money(all.have)} ֏</Text>
        </View>
        <Split v={share('have')} c={C.ink} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {cell(tr('Придёт'), '+ ' + money(all.s34), C.ok, () => setView('in'), 'in')}{cell(tr('Уйдёт'), '− ' + money(all.exp), C.bad, () => setView('out'), 'out')}{cell(tr('Всего останется'), sg(all.left), all.left < 0 ? C.bad : C.ink, null, 'left')}
        </View>
        {all.bankNo ? <Text style={{ color: C.muted, fontSize: 11.5 }}>{tr('Без денег в банке: остатки счетов не вписаны.')}</Text> : null}
      </View>
      )}
      <Tap onPress={() => setGive(true)} onLongPress={() => setMenu({ key: 'money:give', def: tr('Выдать из кассы') })} delayLongPress={350} accessibilityRole="button" accessibilityHint={tr('Удерживайте, чтобы настроить')} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <Icon3 name="wallet" size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{tileName(prefs, 'money:give', tr('Выдать из кассы'))}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>{tr('себе или работнику — сразу одобрено')}</Text>
        </View>
        <Icon name="chevron-forward" size={17} color="#8a9893" />
      </Tap>
      <DirGive ctx={ctx} visible={give} onClose={() => setGive(false)} onDone={reload} />
      <Tap onPress={() => setView('reqs')} onLongPress={() => setMenu({ key: 'money:reqs', def: tr('Запросы денег') })} delayLongPress={350} accessibilityRole="button" accessibilityHint={tr('Удерживайте, чтобы настроить')} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <Icon3 name="coins" size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{tileName(prefs, 'money:reqs', tr('Запросы денег'))}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>{wait ? tr('ждут вашего решения') + ' · ' + wait : tr('ждущих нет')}</Text>
        </View>
        {wait ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{wait}</Text></View> : null}
        <Icon name="chevron-forward" size={17} color="#8a9893" />
      </Tap>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[['why', 'folders', 'Откуда число', 0], ['spent', 'coins', 'За месяц', 0], ['noobj', 'house', 'Без объекта', noObjList(D).length], ['nofirm', 'warn', 'Без фирмы', noFirmCount(D, ctx.d)]].map(([k, ic, t, n]) => (
          <Tap key={k} onPress={() => setView(k)} onLongPress={() => setMenu({ key: 'money:' + k, def: tr(t) })} delayLongPress={350} accessibilityRole="button" accessibilityLabel={tileName(prefs, 'money:' + k, tr(t))} style={{ flex: 1, minHeight: 84, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 3, paddingVertical: 8 }}>
            <Icon3 name={ic} size={32} />
            <Text numberOfLines={2} style={{ color: C.pine, fontWeight: '800', fontSize: 11.5, alignSelf: 'stretch', textAlign: 'center' }}>{tileName(prefs, 'money:' + k, tr(t))}</Text>
            {n ? <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>{n}</Text></View> : null}
          </Tap>
        ))}
      </View>
      <TileMenu m={menu} onClose={() => setMenu(null)} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {WIN.map(([n, t, f, c]) => [(
          <Tap key={n} onPress={() => setView(n)} accessibilityRole="button" style={{ width: n === 8 && !firm ? '100%' : '48.9%', backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 11, paddingVertical: 10, gap: 2, minHeight: 78 }}>
            <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '700', minHeight: 30 }}><Text style={{ color: C.ink, fontWeight: '800' }}>{n} · </Text>{tr(t)}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: firm && (n === 1 || n === 2 || n === 5) ? C.muted : COL[c], fontSize: 16, fontWeight: '800' }}>{firm && (n === 1 || n === 2 || n === 5) ? '—' : n === 2 && all.bankNo ? tr('не заполнено') : n === 5 ? sg(f(m)) + ' ֏' : money(f(m)) + ' ֏'}</Text>
            {n === 1 && !firm && all.nowBox !== all.cash ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: C.muted, fontSize: 11.5, fontWeight: '600' }}>{tr('сейчас') + '՝ ' + money(all.nowBox) + ' ֏'}</Text> : null}
            {n === 7 && m.fx.length ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: C.muted, fontSize: 11.5, fontWeight: '600' }}>{tr('осталось') + ' ' + money(m.fxT) + ' ֏-ից'}</Text> : null}
            {firm || (n === 2 && all.bankNo) || !f(m) ? null : <Split v={share(n)} c={COL[c]} />}
          </Tap>
        ), n === 1 && !firm ? (
          // рядом с кассой: сколько одобрено и ещё не выдано; нажатие — список этих запросов
          <Tap key="appr" onPress={() => setView('appr')} accessibilityRole="button" style={{ width: '48.9%', backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 11, paddingVertical: 10, gap: 2, minHeight: 78 }}>
            <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '700', minHeight: 30 }}>{tr('Одобрено к выдаче')}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: apprOf(D).length ? C.sun : C.muted, fontSize: 16, fontWeight: '800' }}>{money(apprSum(apprOf(D))) + ' ֏'}</Text>
            {apprOf(D).length ? <Split v={share('appr')} c={C.ink} /> : null}
          </Tap>
        ) : null])}
      </View>
      {D.debtAsOf ? <Muted style={{ paddingHorizontal: 4, fontSize: 12 }}>{tr('Остатки партнёров на') + ' ' + dmStr(D.debtAsOf)}</Muted> : null}
    </ScrollView>
    {tt.btn}
    </View>
  );
}

// ---------- деньги одного объекта (вкладка в объекте) ----------
export function DirObjMoney({ ctx, p, reqs, plus, onPlus, onChanged, focus }) {
  const tt = useToTop();
  const [D] = useMoney();
  const [flt, setFlt] = useState('all');   // all | in | out | req | wait
  const [expO, setExpO] = useState(null);  // открытая ожидаемая оплата
  const [hand, setHand] = useState(null);  // деньги клиента у работника: принять
  const hands = ((ctx.dec && ctx.dec.hd) || []).filter((h) => h.place_id === p.id);
  const [rec, setRec] = useState(null);
  const [who, setWho] = useState('');
  const pn1 = () => String(p.client_name || '').trim() || p.name;
  const pm = (D && D.places ? D.places.find((x) => x.id === p.id) : null) || p;   // план расхода лежит в денежном списке объектов
  const o = useMemo(() => (D && D.cash ? objMoney(D, { ...p, forecast: pm.forecast }) : null), [D, p, pm.forecast]);
  const cats = [[tr('Материалы'), pm.forecast_mat], [tr('Работа'), pm.forecast_work], [tr('Машины и механизмы'), pm.forecast_mech]].filter((x) => x[1] != null);
  const R = Object.values(reqs || {}).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const waitR = R.filter(isWait);
  const byWho = (r) => !who || r.requester_id === who;
  const seg = (k, t) => (
    <Tap key={k} onPress={() => setFlt(k)} accessibilityRole="button" accessibilityState={{ selected: flt === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: flt === k ? C.pine : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: flt === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 12.5 }}>{t}</Text>
    </Tap>
  );
  // плитка-итог: нажатие показывает ниже список, из которого сложилась цифра
  const cell = (l, v, c, k) => (
    <Tap key={l} disabled={!k} onPress={() => setFlt(flt === k ? 'all' : k)} accessibilityRole="button" accessibilityState={{ selected: flt === k }} style={{ flex: 1, minHeight: 52, backgroundColor: k && flt === k ? '#e3efe9' : '#f3f6f5', borderWidth: 1.5, borderColor: k && flt === k ? C.pine : 'transparent', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', opacity: 1 }}>
      <Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{l}{k ? '  ›' : ''}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: c, fontSize: 14, fontWeight: '800' }}>{v}</Text>
    </Tap>
  );
  if (!o) return <View style={{ padding: 14 }}><Skeleton rows={4} /></View>;
  const moves = [];
  if (flt !== 'out' && flt !== 'req' && !who) o.ins.forEach((l) => moves.push({ k: 'i' + l.id, t: l.t, icon: 'walletin', title: tr('Оплата клиента'), sub: [dm(l.t), l.how === 'bank' ? tr('перевод') : tr('оплата'), first(l.by_name)].filter(Boolean).join(' · '), value: '+ ' + money(l.amount), color: C.ok, rec: () => ({ ...recIn(l, pn1), placeId: null }) }));
  if (flt !== 'in' && flt !== 'req') o.outs.filter((r) => !who || r.requester_id === who).forEach((r) => moves.push({ k: 'o' + r.id, t: r.t, icon: r.cat === 'fuel' ? 'fuel' : r.cat === 'tool' ? 'wrench' : 'cart', title: String(r.purpose || '').split(' · ')[0] || tr('Расход'), sub: [dm(r.t), first(r.requester_name)].filter(Boolean).join(' · '), value: '− ' + money(+r.amount_approved || +r.amount_asked || 0), color: C.bad, rec: () => ({ ...recOut(r, pn1), placeId: null }) }));
  moves.sort((a, b) => b.t - a.t);
  const pct = o.total > 0 ? Math.round((o.got / o.total) * 100) : 0;
  return (
    <View style={{ flex: 1 }}>
    <ScrollView {...tt.props} contentContainerStyle={{ padding: 14, gap: 8 }} keyboardShouldPersistTaps="handled">
      <RecSheet rec={rec} onClose={() => setRec(null)} />
      <ExpSheet e={expO} D={D} pname={pn1()} onClose={() => setExpO(null)} />
      <HandSheet h={hand} pname={pn1()} onClose={() => setHand(null)} onDone={() => { ctx.loadDec && ctx.loadDec(); onChanged && onChanged(); }} />
      {hands.map((h) => (
        <View key={h.id} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.sunSoft }]}>
          <Icon3 name="walletin" size={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontSize: 14, fontWeight: '800' }}>{first(h.staff_name)} · {money(h.amount)} ֏</Text>
            <Text style={{ color: C.muted, fontSize: 12 }}>{h.how === 'bank' ? tr('клиент перевёл · проверить') : tr('ещё у работника')}</Text>
          </View>
          <Tap onPress={() => setHand(h)} accessibilityRole="button" style={{ minHeight: 40, borderRadius: 20, backgroundColor: C.ok, paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{tr('Принять')}</Text></Tap>
        </View>
      ))}
      <View style={[card, { gap: 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{tr('Получено и ожидается')}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>{money(o.total)} ֏</Text>
        </View>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: '#eef2f0', overflow: 'hidden' }}><View style={{ width: pct + '%', height: 10, backgroundColor: C.ok }} /></View>
        <View style={{ flexDirection: 'row', gap: 6 }}>{cell(tr('Получено'), money(o.got), C.ok, 'in')}{cell(tr('Ожидается'), money(o.wait), C.warn, o.open.length ? 'wait' : null)}{cell(tr('Потрачено'), money(o.spent), C.bad, 'out')}{cell(tr('Запросы'), String(R.filter(byWho).length), waitR.filter(byWho).length ? C.bad : C.ink, R.length ? 'req' : null)}</View>
        {o.plan != null ? <Text style={{ color: o.spent > o.plan ? C.bad : C.muted, fontSize: 12.5, fontWeight: o.spent > o.plan ? '800' : '500' }}>{tr('План расхода') + ' ' + money(o.plan) + ' ֏ · ' + (o.spent > o.plan ? tr('превышен на') + ' ' + money(o.spent - o.plan) : tr('осталось') + ' ' + money(o.plan - o.spent))}</Text> : null}
        {cats.length ? <View style={{ flexDirection: 'row', gap: 6 }}>{cats.map(([t, v]) => <View key={t} style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 6 }}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{t}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.ink, fontSize: 13, fontWeight: '800' }}>{money(v)}</Text></View>)}</View> : null}
      </View>
      {flt !== 'all' ? <Tap onPress={() => setFlt('all')} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 36, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="close" size={16} color={C.pine} /><Text style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{tr('Показать всё')}</Text></Tap> : null}
      <StaffPick wide staff={ctx.d.staff} value={who} onPick={setWho} />
      {who && flt !== 'req' ? <Total label={tr('Потратил')} value={money(sum(o.outs.filter((r) => r.requester_id === who), (r) => +r.amount_approved || +r.amount_asked || 0))} color={C.bad} /> : null}
      {(flt === 'all' ? waitR : flt === 'req' ? R : []).filter(byWho).map((r) => <DirReqCard key={r.id} r={r} plus={plus} onPlus={onPlus} onChanged={onChanged} hi={focus === r.id} />)}
      {flt === 'wait' ? (
        <View style={[card, { paddingVertical: 4 }]}>
          {o.open.map((e, i) => <Line key={e.id} last={i === o.open.length - 1} icon="calendar" title={String(e.source || '') || tr('Ожидаемая оплата')} sub={[e.due ? tr('до') + ' ' + dmStr(e.due) : '', e.kind === 'bank' ? tr('перевод') : e.kind === 'cash' ? tr('оплата') : ''].filter(Boolean).join(' · ')} value={money(e.amount)} color={e.due && e.due < new Date().toISOString().slice(0, 10) ? C.bad : C.ink} onPress={() => setExpO(e)} />)}
        </View>
      ) : flt === 'req' ? (R.filter(byWho).length ? null : <Empty t={tr('Запросов по объекту нет.')} />) : (
        <View style={[card, { paddingVertical: 4 }]}>
          {moves.length ? moves.slice(0, 150).map((x, i) => <Line key={x.k} last={i === Math.min(moves.length, 150) - 1} icon={x.icon} title={x.title} sub={x.sub} value={x.value} color={x.color} onPress={() => setRec(x.rec())} />) : <Empty t={tr('Движений денег пока нет.')} />}
        </View>
      )}
    </ScrollView>
    {tt.btn}
    </View>
  );
}
