// Третья часть переноса с сайта 24.12: карта всех объектов, топливо по периодам, партнёры. Только просмотр.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, ScrollView } from 'react-native';
import { WebView } from 'react-native-webview';
import { supabase } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { stageScope } from '../ObjectsScreen';
import { money } from './DirReqCard';
import { sum } from './money';
import { who1 } from './sv';
import { Sheet } from './Sheet';
import { Back } from './DirMore';

const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const dm = (t) => { const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2); };
const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const ms = (v) => (v ? new Date(v).getTime() : 0);

/* ---------- карта всех объектов ---------- */
// состояние объекта: late — стадия просрочена, work — в работе, done — завершён, none — стадия не указана
export const ST = { late: ['#c23d2c', 'Просрочено'], work: ['#e9a11b', 'В работе'], done: ['#2c8a57', 'Завершён'], none: ['#8a9893', 'Без стадии'] };
export function objState(defs, p) {
  if (p.stage_done) return 'done';
  if (p.stage == null || p.dir_own) return 'none';
  const sc = stageScope(defs, p);
  return !sc ? 'none' : sc.late ? 'late' : 'work';
}
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"'\\]/g, '');
const page = (pts, fail) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0;background:#e6ece9}#e{display:none;position:absolute;inset:0;background:#f4f8f6;color:#123a33;font:15px sans-serif;align-items:center;justify-content:center;text-align:center;padding:20px}
.hit{width:36px;height:36px;display:flex;align-items:center;justify-content:center}.d{width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45)}.on .d{width:26px;height:26px;border-color:#123a33}</style></head>
<body><div id="m"></div><div id="e">${esc(fail)}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
function send(x){try{window.ReactNativeWebView.postMessage(JSON.stringify(x))}catch(e){}}
if(!window.L){document.getElementById('e').style.display='flex'}
else{
var P=${JSON.stringify(pts)},map=L.map('m',{zoomControl:true,attributionControl:false}).setView([40.18,44.51],11),cur=null;
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);
var B=[];P.forEach(function(p){var ic=L.divIcon({className:'',html:'<div class="hit"><div class="d" style="background:'+p.c+'"></div></div>',iconSize:[36,36],iconAnchor:[18,18]});
var mk=L.marker([p.lat,p.lng],{icon:ic}).addTo(map);mk.on('click',function(){if(cur)cur.getElement().classList.remove('on');cur=mk;mk.getElement().classList.add('on');send({id:p.id})});B.push([p.lat,p.lng])});
if(B.length>1)map.fitBounds(B,{padding:[36,36],maxZoom:15});else if(B.length)map.setView(B[0],14);
map.on('click',function(){if(cur)cur.getElement().classList.remove('on');cur=null;send({id:null})});
}
</script></body></html>`;

export function ObjMap({ ctx, onBack }) {
  const [only, setOnly] = useState('');     // отбор по состоянию — плиткой
  const [sel, setSel] = useState(null);
  const all = useMemo(() => (ctx.d.places || []).filter((p) => (p.kind === 'client' || !p.kind) && (p.firm === 'ae' || p.firm === 'eb' || p.dir_own)).map((p) => ({ p, st: objState(ctx.d.defs, p) })), [ctx.d.places, ctx.d.defs]);
  const withLoc = all.filter((x) => x.p.lat != null && x.p.lng != null), noLoc = all.length - withLoc.length;
  const shown = withLoc.filter((x) => !only || x.st === only);
  const html = useMemo(() => page(shown.map((x) => ({ id: x.p.id, lat: +x.p.lat, lng: +x.p.lng, c: ST[x.st][0] })), tr('Карта не загрузилась. Проверьте интернет.')), [only, withLoc.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const cur = sel ? all.find((x) => x.p.id === sel) : null, sc = cur && cur.p.stage != null && !cur.p.dir_own ? stageScope(ctx.d.defs, cur.p) : null;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 14, paddingBottom: 8, gap: 8 }}>
        <Back title={tr('Карта объектов')} sub={tr('на карте') + ' · ' + withLoc.length + (noLoc ? ' · ' + tr('без места') + ' · ' + noLoc : '')} onBack={onBack} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {Object.keys(ST).map((k) => { const n = withLoc.filter((x) => x.st === k).length, on = only === k; return (
            <Tap key={k} onPress={() => { setOnly(on ? '' : k); setSel(null); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 58, borderRadius: 16, backgroundColor: on ? C.pine : '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, gap: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: ST[k][0] }} /><Text style={{ color: on ? '#fff' : C.ink, fontSize: 16, fontWeight: '800' }}>{n}</Text></View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: on ? '#fff' : C.muted, fontSize: 11, fontWeight: '700' }}>{tr(ST[k][1])}</Text>
            </Tap>
          ); })}
        </View>
      </View>
      <View style={{ flex: 1, marginHorizontal: 14, marginBottom: 14, borderRadius: 22, overflow: 'hidden', backgroundColor: '#e6ece9' }}>
        <WebView key={only + '|' + withLoc.length} source={{ html }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled nestedScrollEnabled overScrollMode="never" style={{ flex: 1 }}
          onMessage={(e) => { try { const x = JSON.parse(e.nativeEvent.data); setSel(x && x.id ? x.id : null); } catch (er) {} }} />
        {cur ? (
          <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, backgroundColor: '#fff', borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 4 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: ST[cur.st][0] }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{String(cur.p.client_name || '').trim() || cur.p.name}</Text>
              <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{[(FIRM[cur.p.firm] || {}).name, cur.p.stage_done ? tr('Работа завершена') : sc ? sc.cur.name + ' · ' + sc.daysIn + ' ' + tr('дн.') + (sc.lim ? ' / ' + sc.lim : '') : tr('Стадия не указана'), cur.p.holder_name ? who1(cur.p.holder_name) : ''].filter(Boolean).join(' · ')}</Text>
            </View>
            <Tap onPress={() => ctx.openObj(cur.p.id)} accessibilityRole="button" style={{ minHeight: 42, borderRadius: 21, backgroundColor: C.pine, paddingHorizontal: 16, justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13.5 }}>{tr('Открыть')}</Text></Tap>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/* ---------- топливо по периодам (перенос fuelOf сайта) ---------- */
const FUEL_RE = /топлив|бензин|заправ|газ|дизел|пропан|метан|վառել|բենզ|լիցք|գազ|դիզել|պրոպան|մեթան|benzin|gaz|fuel/i;
// расчёт вынесен отдельно, чтобы проверять его без телефона. X = { cfg, veh, shifts, cash }
export function fuelOf(X, m, from, now = Date.now()) {
  const fPrice = (t) => +((X.cfg || {})['price_' + (t || 'petrol')]) || 0;
  const fRateM = (w) => +w.fuel_rate || ((+w.norm_approved && fPrice(w.fuel_type)) ? Math.round(+w.norm_approved * fPrice(w.fuel_type)) : 0);
  const fVeh = (id) => (id ? (X.veh || []).find((v) => v.id === id) || null : null);
  const fRateS = (w, z) => { const v = fVeh(z.vehicle_id); return v ? (+v.fuel_rate || ((+v.norm && fPrice(v.fuel_type)) ? Math.round(+v.norm * fPrice(v.fuel_type)) : 0) || fRateM(w)) : fRateM(w); };
  const fOdo = (z) => (z.ride_with ? null : z.e && z.end_odo != null && z.start_odo != null ? z.end_odo - z.start_odo : null);
  const fMiss = (z) => !z.ride_with && !z.no_car && !!z.e && !(fOdo(z) != null && fOdo(z) >= 0);
  const fKm = (z) => { if (z.ride_with || z.no_car) return 0; const o = fOdo(z); return o != null && o >= 0 ? o : 0; };   // только одометр
  const sh = (X.shifts || []).filter((z) => z.staff_id === m.id && z.s >= from), G = {};
  sh.forEach((z) => { const v = fVeh(z.vehicle_id), k = v ? v.id : '-', g = G[k] || (G[k] = { name: v ? v.name : (m.car_model || ''), km: 0, rate: fRateS(m, z), main: !v }); g.km += fKm(z); });
  const L = Object.values(G).filter((g) => g.km > 0 || g.main), rate = fRateM(m), base = sum(sh, fKm), multi = L.some((g) => !g.main);
  const due = multi ? (L.some((g) => g.rate) ? Math.round(sum(L, (g) => g.km * g.rate / 100)) : null) : (rate ? Math.round(base * rate / 100) : null);
  const got = sum((X.cash || []).filter((x) => x.kind === 'issue' && x.staff_id === m.id && x.t >= from && x.t < now + 864e5 && FUEL_RE.test(x.purpose || '')));
  const diff = due == null ? null : got - due, ok = diff != null && Math.abs(diff) <= Math.max(300, (due || 0) * 0.03);
  return { m, base, rate, due, got, diff, ok, miss: sh.filter(fMiss).length, open: sh.filter((z) => !z.e && !z.ride_with && !z.no_car).length, L, multi, days: new Set(sh.map((z) => ymd(z.s))).size };
}
export const fuelFrom = (per, now = Date.now()) => { const d = new Date(now); d.setHours(0, 0, 0, 0); const t0 = d.getTime(); if (per === 'today') return t0; if (per === 'week') return t0 - 6 * 864e5; d.setDate(1); return d.getTime(); };

const drm = (n) => money(n) + ' ֏';
// справа крупно — весь счёт на сейчас (fuel_bal_all, то же видит работник); цифры выбранного периода — только мелкой строкой
export function FuelPeriod({ ctx, bal }) {
  const [per, setPer] = useState('week');
  const [X, setX] = useState(null);
  useEffect(() => {
    let on = true;
    (async () => {
      const from = new Date(fuelFrom('month')).toISOString();
      const q = await Promise.all([
        supabase.from('config').select('*').eq('id', 1).maybeSingle(),
        supabase.from('vehicles').select('*').limit(300),
        supabase.from('shifts').select('id,staff_id,start_at,end_at,start_odo,end_odo,ride_with,no_car,vehicle_id').gte('start_at', from).limit(3000),
        supabase.from('cash_ledger').select('id,at,kind,amount,staff_id,purpose,voided_at').eq('kind', 'issue').gte('at', from).limit(3000),
        supabase.from('staff').select('id,name,kind,status,fuel_rate,norm_approved,fuel_type,car_model').eq('status', 'approved').order('name'),
      ]);
      if (!on) return;
      setX({ cfg: (q[0] && q[0].data) || {}, veh: q[1].error ? [] : (q[1].data || []), shifts: (q[2].data || []).map((z) => ({ ...z, s: ms(z.start_at), e: ms(z.end_at) })), cash: (q[3].data || []).filter((x) => !x.voided_at).map((x) => ({ ...x, t: ms(x.at) })), staff: q[4].data || [], err: q[2].error || q[4].error ? 1 : 0 });
    })();
    return () => { on = false; };
  }, []);
  if (!X) return <Skeleton rows={4} />;
  const from = fuelFrom(per), T = X.staff.filter((m) => m.kind !== 'office');
  const now1 = (id) => { const b = (bal || {})[id]; return !b ? { k: 'x' } : !b.from ? { k: 'no' } : !+b.rate && !+b.due ? { k: 'rate', b } : { k: +b.left < 0 ? 'due' : 'ok', v: +b.left || 0, b }; };
  const O = { due: 0, ok: 1, rate: 2, no: 3, x: 4 };
  const rows = T.map((m) => ({ ...fuelOf(X, m, from), n: now1(m.id) })).sort((a, b) => O[a.n.k] - O[b.n.k] || (a.n.v || 0) - (b.n.v || 0));
  const due = rows.filter((x) => x.n.k === 'due'), res = rows.filter((x) => x.n.k === 'ok' && x.n.v > 0);
  const top = (l, v, n, c) => <View style={{ flex: 1, backgroundColor: '#fff', borderRadius: 20, paddingVertical: 11, paddingHorizontal: 12, gap: 1 }}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.muted, fontSize: 12.5, fontWeight: '700' }}>{l}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: c, fontSize: 19, fontWeight: '800' }}>{v}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{n}</Text></View>;
  const PN = { today: 'Сегодня', week: 'За 7 дней', month: 'За этот месяц' }[per];
  const right = (n) => (n.k === 'due' || n.k === 'ok' ? [n.k === 'due' ? tr('нужно дать сейчас') : tr('есть запас'), drm(Math.abs(n.v)), n.k === 'due' ? C.bad : C.ok] : [n.k === 'rate' ? tr('ставка не указана') : n.k === 'no' ? tr('счёта ещё нет') : tr('не загрузилось'), '', C.warn]);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {top(tr('Нужно дать сейчас'), drm(sum(due, (x) => -x.n.v)), due.length ? tr('работников') + ' · ' + due.length : tr('никому'), due.length ? C.bad : C.ink)}
        {top(tr('Есть запас'), drm(sum(res, (x) => x.n.v)), tr('работников') + ' · ' + res.length, C.ok)}
      </View>
      {X.err ? <Text style={{ color: C.bad, fontSize: 12.5 }}>{tr('Часть данных не загрузилась.')}</Text> : null}
      <Text style={{ color: C.muted, fontSize: 12.5, paddingHorizontal: 4, paddingTop: 4 }}>{tr('Пробег и деньги за период')}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[['today', 'Сегодня'], ['week', '7 дней'], ['month', 'Этот месяц']].map(([k, t]) => (
          <Tap key={k} onPress={() => setPer(k)} accessibilityRole="button" accessibilityState={{ selected: per === k }} style={{ flex: 1, minHeight: 48, borderRadius: 18, backgroundColor: per === k ? C.pine : '#fff', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: per === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr(t)}</Text></Tap>
        ))}
      </View>
      {rows.map((x) => {
        const [l, v, c] = right(x.n), b = x.n.b;
        return (
          <Tap key={x.m.id} onPress={() => ctx.openPerson(x.m.id, 'sheet')} accessibilityRole="button" style={[card, { gap: 5 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, color: C.ink, fontSize: 16, fontWeight: '800' }}>{who1(x.m.name)}</Text>
              <View style={{ alignItems: 'flex-end' }}><Text style={{ color: v ? C.muted : c, fontSize: v ? 11.5 : 13, fontWeight: v ? '400' : '700' }}>{l}</Text>{v ? <Text style={{ color: c, fontSize: 18, fontWeight: '800' }}>{v}</Text> : null}</View>
            </View>
            {b ? <Text style={{ color: C.ink, fontSize: 12.5 }}>{dm(ms(b.from)).slice(0, 5) + '-' + tr('с этого дня') + ': ' + tr('получил') + ' ' + drm(+b.got || 0) + ', ' + tr('израсходовал') + ' ' + drm(+b.due || 0) + ' (' + Math.round(+b.km || 0) + ' ' + tr('км') + ')'}</Text> : x.n.k === 'no' ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Деньги на топливо ещё не выдавались')}</Text> : null}
            <Text style={{ color: C.muted, fontSize: 12 }}>{tr(PN) + ': ' + (Math.round(x.base * 10) / 10) + ' ' + tr('км') + (x.due != null ? ', ' + tr('положено') + ' ' + drm(x.due) : '') + ', ' + tr('получил') + ' ' + drm(x.got)}</Text>
            {x.multi ? <Text style={{ color: C.muted, fontSize: 12 }}>{x.L.map((g) => (g.name || tr('основная машина')) + ' · ' + (Math.round(g.km * 10) / 10) + ' ' + tr('км')).join('   ')}</Text> : null}
            {x.miss || x.open ? <Text style={{ color: C.warn, fontSize: 12, fontWeight: '700' }}>{[x.miss ? tr('дней без одометра') + ' · ' + x.miss : '', x.open ? tr('пробег открытого дня добавится вечером') : ''].filter(Boolean).join(' · ')}</Text> : null}
          </Tap>
        );
      })}
      {!rows.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Выездных работников нет.')}</Muted> : null}
      <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Число справа — весь счёт на сейчас: выдано на топливо минус пробег по одометру по ставке машины. То же число работник видит у себя.')}</Muted>
    </View>
  );
}

/* ---------- партнёры: справочник и поступления по партнёру ---------- */
export function Partners({ ctx, D, onBack }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  useEffect(() => { let on = true; supabase.from('partners').select('*').order('name').limit(3000).then((r) => { if (on) setRows(r.error ? [] : (r.data || [])); }); return () => { on = false; }; }, []);
  const tops = (D.cash || []).filter((x) => x.kind === 'topup');
  const ops = (p) => { const nm = String(p.name || '').trim().toLowerCase(); return tops.filter((x) => x.partner_id === p.id || (!x.partner_id && x.partner && String(x.partner).trim().toLowerCase() === nm)); };
  const qq = q.trim().toLowerCase();
  const L = (rows || []).map((p) => { const o = ops(p); return { p, o, sum: sum(o), last: o.reduce((a, x) => Math.max(a, x.t), 0) }; }).filter((r) => !qq || [r.p.name, r.p.phone, r.p.tax_id, r.p.note].join(' ').toLowerCase().includes(qq)).sort((a, b) => (b.last - a.last) || String(a.p.name).localeCompare(String(b.p.name)));
  const debt = open ? (D.debts || []).find((x) => String(x.name || '').trim().toLowerCase() === String(open.p.name || '').trim().toLowerCase()) : null;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 8 }}>
      <Back title={tr('Партнёры')} sub={rows ? tr('всего') + ' · ' + rows.length + ' · ' + tr('получено') + ' ' + money(sum(L, (r) => r.sum)) : ''} onBack={onBack} />
      <View style={{ minHeight: 46, borderRadius: 23, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('Имя, телефон или ՀՎՀՀ')} placeholderTextColor={C.muted} style={{ flex: 1, color: C.ink, fontSize: 15, paddingVertical: 8 }} />
      </View>
      {rows == null ? <Skeleton rows={4} /> : !L.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Партнёров не найдено.')}</Muted> : (
        <View style={[card, { paddingVertical: 4 }]}>
          {L.slice(0, 300).map((r, i) => (
            <Tap key={r.p.id} onPress={() => setOpen(r)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i === Math.min(L.length, 300) - 1 ? 0 : 1, borderBottomColor: '#edf1ef', opacity: r.p.active === false ? 0.55 : 1 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{String(r.p.name || '—')}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{r.o.length ? tr('поступлений') + ' · ' + r.o.length + ' · ' + tr('последнее') + ' ' + dm(r.last) : tr('поступлений ещё не было')}</Text>
              </View>
              <Text style={{ color: r.sum ? C.ok : C.muted, fontSize: 14.5, fontWeight: '800' }}>{r.sum ? money(r.sum) : '—'}</Text>
              <Icon name="chevron-forward" size={16} color="#8a9893" />
            </Tap>
          ))}
        </View>
      )}
      <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Добавить или изменить партнёра можно на компьютере.')}</Muted>
      <Sheet open={!!open} title={open ? String(open.p.name || '') : ''} sub={open ? [open.p.phone, open.p.tax_id ? 'ՀՎՀՀ ' + open.p.tax_id : ''].filter(Boolean).join(' · ') : ''} onClose={() => setOpen(null)}>
        {open ? (
          <>
            {open.p.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(open.p.note)}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 14, padding: 9, alignItems: 'center' }}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('получено всего')}</Text><Text style={{ color: C.ok, fontSize: 15, fontWeight: '800' }}>{money(open.sum)}</Text></View>
              {debt ? <View style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 14, padding: 9, alignItems: 'center' }}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('остаток')}</Text><Text style={{ color: debt.debt > 0 ? C.bad : C.ok, fontSize: 15, fontWeight: '800' }}>{money(Math.abs(debt.debt))}</Text></View> : null}
              {debt && debt.plan ? <View style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 14, padding: 9, alignItems: 'center' }}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('запланировано')}</Text><Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{money(debt.plan)}</Text></View> : null}
            </View>
            {!open.o.length ? <Muted style={{ textAlign: 'center', padding: 12 }}>{tr('поступлений ещё не было')}</Muted> : open.o.slice().sort((a, b) => b.t - a.t).slice(0, 200).map((x, i, A) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: i === A.length - 1 ? 0 : 1, borderBottomColor: '#edf1ef' }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: C.ink, fontSize: 14, fontWeight: '700' }}>{String(x.purpose || x.note || tr('Поступление'))}</Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{[dm(x.t), (FIRM[x.firm] || {}).name, who1(x.by_name)].filter(Boolean).join(' · ')}</Text>
                </View>
                <Text style={{ color: C.ok, fontSize: 14.5, fontWeight: '800' }}>+ {money(x.amount)}</Text>
              </View>
            ))}
          </>
        ) : null}
      </Sheet>
    </ScrollView>
  );
}
