// «Թիմ» у директора: загрузка и расчёты. Правила те же, что на сайте (admin/v2): расстояние, отсев выбросов GPS,
// остановки (точки подряд в 200 м не короче config.stop_min), километры по точкам, километры по одометру.
import { supabase } from '../supabase';

const ms = (v) => (v ? new Date(v).getTime() : 0);
const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
export const d0 = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const hm = (t) => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
export const monOf = (t) => ymd(t).slice(0, 7);

export function distM(a, b) {
  const R = 6371000, t = Math.PI / 180, dLa = (b.lat - a.lat) * t, dLo = (b.lng - a.lng) * t;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// точка внутри радиуса объекта (+50 м) — объект; в 250 м от офиса — офис; в 250 м от адреса клиента — клиент; иначе неизвестное место
export function placeAt(T, p) {
  let best = null, bd = 1e9;
  (T.places || []).forEach((x) => { if (x.lat == null) return; const d = distM(p, x); if (d <= (+x.radius || 200) + 50 && d < bd) { bd = d; best = x; } });
  if (best) return { id: best.id, t: String(best.client_name || '').trim() || best.name, known: true };
  const c = T.cfg || {};
  if (c.office_lat != null && distM(p, { lat: c.office_lat, lng: c.office_lng }) <= 250) return { office: true, t: '', known: true };
  // адрес клиента, который ещё не стал объектом (замер, переговоры), — тоже известное место
  let bl = null, ld = 1e9;
  (T.leads || []).forEach((x) => { const d = distM(p, x); if (d <= 250 && d < ld) { ld = d; bl = x; } });
  if (bl) return { lead: bl.id, t: String(bl.client_name || '').trim(), known: true };
  return { t: '', known: false };
}
// где человек сейчас: на объекте, в офисе или вне объектов (тогда ближайший объект и расстояние)
export function whereIs(T, p) {
  if (!p) return null;
  const pl = placeAt(T, p);
  if (pl.known) return { on: true, ...pl };
  let best = null, bd = 1e12;
  (T.places || []).forEach((x) => { if (x.lat == null) return; const d = distM(p, x); if (d < bd) { bd = d; best = x; } });
  return { on: false, near: best ? String(best.client_name || '').trim() || best.name : '', id: best ? best.id : null, d: best ? bd : null };
}
// выбросы GPS: точка, до которой пришлось бы «лететь» быстрее 45 м/с, отбрасывается (если не три подряд)
export function despike(P) {
  if (P.length < 3) return P;
  const out = [P[0]]; let skip = 0;
  for (let i = 1; i < P.length; i += 1) { const a = out[out.length - 1], b = P[i], dt = Math.max((b.t - a.t) / 1000, 1); if (distM(a, b) / dt > 45 && skip < 3) { skip += 1; continue; } skip = 0; out.push(b); }
  return out;
}
export function cleanPts(rows, a, b) {
  let pts = (rows || []).map((p) => ({ lat: +p.lat, lng: +p.lng, acc: p.acc, mocked: p.mocked, t: ms(p.device_at || p.at) }))
    .filter((p) => p.t >= a && p.t < b && isFinite(p.lat) && isFinite(p.lng)).sort((x, y) => x.t - y.t);
  const good = pts.filter((p) => p.acc == null || p.acc <= 150);
  if (good.length >= pts.length * 0.5) pts = good;
  return despike(pts);
}
export function stopsOf(T, p, dayEnd, now) {
  const out = [], minMs = (+((T.cfg || {}).stop_min) || 20) * 60000; let i = 0;
  while (i < p.length) {
    const anc = p[i]; let j = i;
    while (j + 1 < p.length && distM(anc, p[j + 1]) <= 200) j += 1;
    const nx = p[j + 1];
    const end = nx ? Math.max(p[j].t, nx.t - (distM(p[j], nx) / 11) * 1000) : Math.max(p[j].t, Math.min(dayEnd, now));
    if (end - anc.t >= minMs) out.push({ t: anc.t, end, dur: end - anc.t, lat: anc.lat, lng: anc.lng, place: placeAt(T, anc) });
    i = j + 1;
  }
  return out;
}
// поездки дня: от начала дня или от конца остановки до следующей остановки; в конце — путь после последней остановки
export function tripsOf(pts, st) {
  const out = []; let a = pts.length ? pts[0].t : 0;
  const add = (t0, t1, from, to, before) => { const P = pts.filter((p) => p.t >= t0 && p.t <= t1), km = kmOf(P); if (P.length > 1 && km >= 0.3) out.push({ t0: P[0].t, t1: P[P.length - 1].t, km, from, to, before }); };
  st.forEach((s, i) => { add(a, s.t, i ? st[i - 1].place : null, s.place, i); a = s.end; });
  if (pts.length) add(a, pts[pts.length - 1].t + 1, st.length ? st[st.length - 1].place : null, null, st.length);
  return out;
}
export function kmOf(pts) { let m = 0; for (let i = 1; i < pts.length; i += 1) { const d = distM(pts[i - 1], pts[i]); if (d >= 15) m += d; } return Math.round(m / 100) / 10; }
// день работника по точкам: километры и остановки; если день закрыт, последняя остановка не тянется до «сейчас»
export function daySum(T, pts, day, staffId, now = Date.now()) {
  let b = new Date(day + 'T00:00:00').getTime() + 864e5;
  const sh = (T.shifts || []).filter((x) => x.staff_id === staffId && ymd(x.s) === day);
  if (sh.length && sh.every((x) => x.e)) b = Math.min(b, Math.max(...sh.map((x) => x.e)));
  return { km: kmOf(pts), st: stopsOf(T, pts, b, now) };
}
// километры смены по одометру; пассажир и «без машины» — без километров
export const odoKm = (s) => (s.ride_with || s.no_car ? null : s.end_odo != null && s.start_odo != null ? s.end_odo - s.start_odo : null);
export const shiftMs = (s, now = Date.now()) => (s.e || now) - s.s;
// опоздание: начало позже начала рабочего дня плюс допуск (в субботу — своё начало)
export function lateMin(T, s) {
  const c = T.cfg || {}, d = new Date(s.s), sat = d.getDay() === 6;
  const st = String((sat ? c.sat_start : c.work_start) || '09:30').split(':'), lim = (+st[0]) * 60 + (+st[1] || 0) + (+c.grace_min || 0);
  const m = d.getHours() * 60 + d.getMinutes();
  return m > lim ? m - (lim - (+c.grace_min || 0)) : 0;
}
// состояние на сегодня: не начал / работает с … / закончил в …
export function statOf(T, id, now = Date.now()) {
  const t0 = d0(now), L = (T.shifts || []).filter((s) => s.staff_id === id && s.s >= t0).sort((a, b) => a.s - b.s);
  if (!L.length) return { k: 'none', ms: 0, sh: null };
  const open = L.find((s) => !s.e), tot = L.reduce((a, s) => a + shiftMs(s, now), 0);
  return { k: open ? 'work' : 'done', ms: tot, sh: open || L[L.length - 1], first: L[0] };
}
// табель за месяц: строка на рабочий день
export function monthRows(T, id, mon, now = Date.now()) {
  const days = {};
  (T.shifts || []).filter((s) => s.staff_id === id && monOf(s.s) === mon).forEach((s) => {
    const k = ymd(s.s), r = days[k] || (days[k] = { day: k, s: s.s, e: s.e, open: false, ms: 0, km: null, late: 0 });
    r.s = Math.min(r.s, s.s); if (!s.e) r.open = true; else r.e = Math.max(r.e || 0, s.e);
    r.ms += shiftMs(s, now); const k2 = odoKm(s); if (k2 != null) r.km = (r.km || 0) + k2;
  });
  const rows = Object.values(days).sort((a, b) => b.s - a.s);
  rows.forEach((r) => { r.late = lateMin(T, { s: r.s }); });
  // среднее время прихода (минуты от полуночи) и в скольких днях есть показания одометра
  const avgStart = rows.length ? rows.reduce((a, r) => { const d = new Date(r.s); return a + d.getHours() * 60 + d.getMinutes(); }, 0) / rows.length : 0;
  return { rows, days: rows.length, ms: rows.reduce((a, r) => a + r.ms, 0), km: rows.reduce((a, r) => a + (r.km || 0), 0), kmDays: rows.filter((r) => r.km != null && r.km > 0).length, late: rows.filter((r) => r.late > 0).length, avgStart };
}
export const durT = (v, tr) => { const m = Math.max(0, Math.round(v / 60000)); return m >= 60 ? Math.floor(m / 60) + ' ' + tr('ч') + (m % 60 ? ' ' + p2(m % 60) + ' ' + tr('мин.') : '') : m + ' ' + tr('мин.'); };

// ---------- загрузка ----------
export async function loadTeam() {
  const from = new Date(); from.setDate(1); from.setHours(0, 0, 0, 0); from.setMonth(from.getMonth() - 2);
  const q = await Promise.all([
    supabase.from('config').select('office_lat,office_lng,stop_min,work_start,sat_start,grace_min').eq('id', 1).maybeSingle(),
    supabase.from('staff').select('id,name,phone,kind,status,is_cashier').eq('status', 'approved').order('name'),
    supabase.from('shifts').select('id,staff_id,start_at,end_at,start_odo,end_odo,ride_with,no_car').gte('start_at', from.toISOString()).order('start_at', { ascending: false }).limit(3000),
    supabase.rpc('last_positions'),
    supabase.from('places').select('id,name,client_name,lat,lng,radius,firm,kind,stage_done').not('lat', 'is', null).limit(1000),
    supabase.from('leads').select('id,client_name,lat,lng,stage').not('lat', 'is', null).neq('stage', 'object').neq('stage', 'closed').limit(500),
    supabase.from('tasks').select('id,staff_id,title,status,due,day,done_at,created_at,place_id,lead_id').is('archived_at', null).gte('created_at', from.toISOString()).order('created_at', { ascending: false }).limit(2000),
    supabase.rpc('fuel_bal_all'),   // запас по топливу: то же число, что работник видит у себя
  ]);
  const fuel = {}; (Array.isArray(q[7].data) ? q[7].data : []).forEach((x) => { fuel[x.staff_id] = x; });
  const bad = [q[1], q[2]].find((r) => r.error);
  return {
    err: bad ? String(bad.error.message || 'error') : '', at: Date.now(),
    cfg: (q[0] && q[0].data) || {}, staff: q[1].data || [],
    shifts: (q[2].data || []).map((x) => ({ ...x, s: ms(x.start_at), e: ms(x.end_at) })),
    pos: Array.isArray(q[3].data) ? q[3].data.map((x) => ({ ...x, lat: +x.lat, lng: +x.lng, t: ms(x.at) })) : [],
    places: q[4].error ? [] : (q[4].data || []), tasks: q[6].error ? [] : (q[6].data || []),
    fuel,
    leads: q[5].error ? [] : (q[5].data || []).map((x) => ({ ...x, lat: +x.lat, lng: +x.lng })).filter((x) => isFinite(x.lat) && isFinite(x.lng)),
  };
}
export async function loadTrack(id, day) {
  const a = new Date(day + 'T00:00:00').getTime(), b = a + 864e5; let rows = [];
  for (let from = 0; from < 30000; from += 1000) {
    const r = await supabase.from('track_points').select('id,at,device_at,lat,lng,acc,mocked').eq('staff_id', id).gte('at', new Date(a - 36e5).toISOString()).lt('at', new Date(b + 36e5).toISOString()).order('id').range(from, from + 999);
    if (r.error) return { pts: [], err: String(r.error.message || 'error') };
    rows = rows.concat(r.data || []); if ((r.data || []).length < 1000) break;
  }
  return { pts: cleanPts(rows, a, b), err: '', mocked: rows.some((p) => p.mocked) };
}
