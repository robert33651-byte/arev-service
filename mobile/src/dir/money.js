// Деньги фирмы для приложения директора. Загрузка и расчёт повторяют сайт (admin/v2: load() и M()),
// чтобы цифры на телефоне и на компьютере совпадали. Менять формулы — только вместе с сайтом.
import { supabase } from '../supabase';
import { sv } from './sv';

// листы файла партнёров: «Solar» = «Սոլար», «Arev» / «Արեվ» = «Արև» (то же правило на сайте)
export const dgn = (s) => (/^(s|ս|с)/i.test(String(s == null ? '' : s).trim()) ? 'Սոլար' : 'Արև');
const ms = (v) => (v ? new Date(v).getTime() : 0);
export const sum = (a, f) => (a || []).reduce((s, x) => s + (f ? f(x) : (+x.amount || 0)), 0);
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };

// постраничная загрузка: Supabase отдаёт не больше 1000 строк за раз
async function pages(make, max = 3000) {
  const out = [];
  for (let from = 0; from < max; from += 1000) {
    const r = await make().range(from, from + 999);
    if (r.error) return { error: r.error, data: out };
    out.push(...(r.data || []));
    if (!r.data || r.data.length < 1000) break;
  }
  return { data: out };
}
async function inChunks(table, col, ids, cols, order) {
  const out = [];
  for (let i = 0; i < ids.length; i += 150) {
    const r = await supabase.from(table).select(cols).in(col, ids.slice(i, i + 150)).order(order, { ascending: true }).limit(5000);
    if (!r.error) out.push(...(r.data || []));
  }
  return out;
}

export async function loadMoney() {
  const now = Date.now(), iso = (t) => new Date(t).toISOString();
  const q = await Promise.all([
    pages(() => supabase.from('cash_ledger').select('id,at,kind,amount,staff_id,staff_name,by_name,purpose,note,voided_at,partner,partner_id,firm,place_id,status,dispute_note').gte('at', iso(now - 400 * 864e5)).order('at', { ascending: false }), 6000),
    pages(() => supabase.from('cash_requests').select('id,place_id,requester_id,requester_name,amount_asked,amount_approved,status,purpose,cat,pay_how,firm,created_at,decided_at,decided_by,paid_at').order('created_at', { ascending: false }), 3000),
    pages(() => supabase.from('cash_expected').select('id,created_at,kind,amount,amount_total,source,due,by_name,status,place_id,partner,firm,photo').neq('status', 'cancelled').order('created_at', { ascending: false }), 6000),
    pages(() => supabase.from('places').select('id,name,client_name,kind,firm,active,lat,stage_done,dir_own,forecast,forecast_mat,forecast_work,forecast_mech').order('name')),
    supabase.rpc('cash_balance'),
    supabase.from('debt_uploads').select('id,as_of,uploaded_at').order('uploaded_at', { ascending: false }).limit(300),
    supabase.from('debt_pays').select('firm,name,amount,paid_on,created_at').order('paid_on', { ascending: false }).range(0, 19999),
    supabase.from('bank_accounts').select('id,name,firm,balance,active,updated_at,updated_by,grp').order('created_at', { ascending: true }).limit(100),
    supabase.from('fixed_costs').select('id,name,amount,firm,active,skip_month').order('created_at', { ascending: true }).limit(300),
    supabase.from('unplanned_costs').select('id,name,amount,firm,created_at,by_name').eq('state', 'open').order('created_at', { ascending: false }).limit(300),
  ]);
  const bad = q.slice(0, 4).find((r) => r && r.error);
  const D = { err: bad ? String(bad.error.message || 'error') : '' };
  D.cash = (q[0].data || []).filter((x) => !x.voided_at).map((x) => ({ ...x, t: ms(x.at) }));
  D.reqs = (q[1].data || []).map((x) => ({ ...x, t: ms(x.created_at), requester_name: sv(x.requester_name), purpose: sv(x.purpose) }));
  D.exp = (q[2].data || []).map((x) => ({ ...x, t: ms(x.created_at), source: sv(x.source) }));
  D.cash = D.cash.map((x) => ({ ...x, note: sv(x.note), purpose: sv(x.purpose), staff_name: sv(x.staff_name), partner: sv(x.partner) }));
  D.places = (q[3].data || []).filter((x) => x.active !== false || x.lat == null);
  // «наш объект»: ожидаемый приход в 1 ֏ служит только заполнителем и в суммы не входит
  const own = new Set(D.places.filter((x) => x.dir_own).map((x) => x.id));
  const ph = new Set(D.exp.filter((e) => e.status === 'open' && own.has(e.place_id) && +e.amount <= 1).map((e) => e.id));
  if (ph.size) D.exp = D.exp.filter((e) => !ph.has(e.id));
  D.bal = !q[4].error && q[4].data != null ? Number(q[4].data) : null;
  D.bank = q[7] && !q[7].error ? (q[7].data || []).filter((x) => x.active !== false).map((x) => ({ ...x, amount: +x.balance || 0, t: ms(x.updated_at) })) : null;
  D.fix = q[8] && !q[8].error ? (q[8].data || []).filter((x) => x.active !== false).map((x) => { const sk = !!x.skip_month && x.skip_month === ymd(now).slice(0, 7); return { ...x, full: +x.amount || 0, skip: sk, amount: sk ? 0 : +x.amount || 0 }; }) : null;
  // 32t: частичные оплаты — считаем только то, что осталось заплатить (как на сайте)
  if (D.fix) { try { const fs = await supabase.rpc('fixed_state'); if (!fs.error && fs.data && Array.isArray(fs.data.rows)) { const B = {}; fs.data.rows.forEach((r) => { B[r.id] = r; }); D.fix.forEach((x) => { const s = B[x.id]; if (s) Object.assign(x, { paid: +s.paid || 0, debt: +s.debt || 0, wait: +s.wait || 0, amount: +s.left || 0, skip: !+s.left }); }); } } catch (e) { /* функции ещё нет — вся сумма */ } }
  // tot — вся сумма к оплате в этом месяце (с долгом прошлых), got — оплачено, amount — осталось (запись 827, как на сайте)
  if (D.fix) D.fix.forEach((x) => { x.tot = x.full + (x.debt || 0); x.got = x.tot - x.amount; });
  D.unpl = q[9] && !q[9].error ? (q[9].data || []).map((x) => ({ ...x, amount: +x.amount || 0, t: ms(x.created_at) })) : null;
  // приходы по ожидаемым платежам
  const ef = {}; D.exp.forEach((e) => { ef[e.id] = e; });
  D.log = (await inChunks('cash_expected_log', 'exp_id', D.exp.map((x) => x.id), 'id,exp_id,at,amount,by_name,how,note', 'at')).filter((l) => l.how !== 'edit')
    .map((l) => { const e = ef[l.exp_id] || {}; return { ...l, t: ms(l.at), firm: e.firm || null, place_id: e.place_id || null, source: e.source || '' }; });
  // остаток по партнёрам: последний загруженный файл минус платежи, записанные после него
  D.debts = []; D.debtAsOf = '';
  if (!q[5].error && (q[5].data || []).length) {
    const U = q[5].data.slice().sort((a, b) => (a.as_of < b.as_of ? -1 : a.as_of > b.as_of ? 1 : (a.uploaded_at < b.uploaded_at ? -1 : 1))), td = ymd(now);
    let last = null; U.forEach((u) => { if (u.as_of <= td) last = u; });
    if (last) {
      const r = await supabase.from('debt_rows').select('firm,name,amount,plan,gone').eq('upload_id', last.id).order('id').range(0, 9999);
      const M = {}, key = (x) => dgn(x.firm) + '|' + String(x.name || '').trim();
      (r.data || []).forEach((x) => { if (x.gone) return; const k = key(x), m = M[k] || (M[k] = { g: dgn(x.firm), name: String(x.name || '').trim(), debt: 0, plan: 0 }); m.debt += +x.amount || 0; m.plan += +x.plan || 0; });
      (q[6].error ? [] : (q[6].data || [])).forEach((p) => { const m = M[key(p)]; if (m && p.paid_on <= td && p.created_at > last.uploaded_at) m.debt -= +p.amount || 0; });
      D.debts = Object.values(M).filter((m) => Math.round(m.debt) !== 0).sort((a, b) => b.debt - a.debt); D.debtAsOf = last.as_of;
    }
  }
  D.at = now;
  return D;
}

const sg1 = (x) => (x.kind === 'topup' ? +x.amount || 0 : -(+x.amount || 0));
const reqResv = (L) => sum(L.filter((r) => r.status === 'approved'), (r) => +r.amount_approved || +r.amount_asked || 0);
export const spent = (D, id) => sum(D.reqs.filter((r) => r.place_id === id && r.status === 'paid'), (r) => +r.amount_approved || +r.amount_asked || 0);
export const objsAll = (D) => D.places.filter((p) => p.kind === 'client' || !p.kind);
// прогноз расхода по объекту: запланировано минус уже потрачено (завершённые объекты не считаются)
export const fcRows = (D) => objsAll(D).filter((p) => p.forecast != null && !p.stage_done).map((p) => { const sp = spent(D, p.id); return { p, firm: p.firm, plan: +p.forecast, sp, amount: Math.max(0, +p.forecast - sp) }; });

// то же, что M() на сайте; firm — '' | 'ae' | 'eb'.
// Отличие от сайта (решение 23.12): остатки партнёров не делятся по фирмам, поэтому вычитаются только в общем виде;
// когда выбрана фирма, они в расчёт не входят (на сайте пока вычитаются целиком в каждом виде).
export function calc(D, firm) {
  const fok = (x) => !firm || x.firm === firm;
  const cashAll = D.bal != null ? D.bal : sum(D.cash, sg1) - reqResv(D.reqs);
  // касса одна на обе фирмы: крупные расходы записаны как общие, поэтому деление по фирме давало бессмысленные числа
  const cash = cashAll;
  // число кассира (in_box в cash_state): касса без вычета одобренного и выданного, но ещё не подтверждённого
  const nowBox = cashAll + reqResv(D.reqs) + sum(D.cash.filter((x) => x.kind === 'issue' && x.status === 'pending' && !x.voided_at));
  const accs = D.bank || [], bank = sum(accs), bankNo = !bank && !accs.some((x) => x.t);   // остатки ни разу не вписаны — это не ноль
  const open = D.exp.filter((e) => e.status === 'open'), E = (k) => open.filter((e) => e.kind === k && fok(e));
  const ec = E('cash'), eb = E('bank'), ea = E('any');
  const pa = firm ? 0 : sum(D.debts.filter((x) => x.g !== 'Սոլար'), (x) => x.debt), ps = firm ? 0 : sum(D.debts.filter((x) => x.g === 'Սոլար'), (x) => x.debt);
  const un = (D.unpl || []).filter(fok), unpl = sum(un);
  const fx = (D.fix || []).filter(fok), fc = fcRows(D).filter(fok), fixed = sum(fx), fore = sum(fc);
  const s3 = sum(ec), s4 = sum(eb);
  return { firm: firm || '', fok, cash, cashAll, nowBox, accs, bank, bankNo, have: cash + bank, ec, eb, ea, s3, s4, s34: s3 + s4, pa, ps, part: pa + ps, fx, fc, fixed, fore, un, unpl,
    exp: pa + ps + fixed + fore + unpl, fxT: sum(fx, (x) => x.tot), fxG: sum(fx, (x) => x.got), left: cash + bank + s3 + s4 - (pa + ps) - fore - fixed - unpl };
}

// доли компаний в кассе — то же, что csh5() новой админки: внесено − выдано − одобрено − половина общих трат; две доли дают всю кассу
export function cashShare(D, cashAll) {
  const own = (f) => sum(D.cash.filter((x) => x.firm === f), sg1) - reqResv(D.reqs.filter((r) => r.firm === f));
  const a = own('ae'), b = own('eb'), c = cashAll - a - b, h = Math.round(c / 2);
  return { ae: a + h, eb: b + (c - h) };
}

// доли компаний под каждой общей суммой (как sh5 новой админки): партнёры и банк — по своему листу (Arev — «Սոլար», Energo — «Արև»),
// остальное по отметке компании; c — то, что не отнесено ни к одной. key — номер окна 1…8 | 'appr' | 'have' | 'in' | 'out' | 'left'
export function shares(D, all) {
  const cs = cashShare(D, all.cash), one = (f) => {
    const m = calc(D, f), sol = f === 'ae';
    const bank = sum(all.accs.filter((x) => (x.grp === 'solar') === sol)), part = sol ? all.ps : all.pa;
    const o = { 1: cs[f], 2: bank, 3: m.s3, 4: m.s4, 5: part, 6: m.fore, 7: m.fixed, 8: m.unpl, appr: reqResv(D.reqs.filter((r) => r.firm === f)) };
    o.have = o[1] + o[2]; o.in = o[3] + o[4]; o.out = o[5] + o[6] + o[7] + o[8]; o.left = o.have + o.in - o.out; return o;
  };
  const a = one('ae'), b = one('eb'), t = { 1: all.cash, 2: all.bank, 3: all.s3, 4: all.s4, 5: all.part, 6: all.fore, 7: all.fixed, 8: all.unpl, appr: reqResv(D.reqs), have: all.have, in: all.s34, out: all.exp, left: all.left };
  return (k) => ({ a: a[k], b: b[k], c: t[k] - a[k] - b[k] });
}

// результат фирмы: только её собственные деньги — получено от клиентов и потрачено по её запросам.
// Общие расходы, касса, банк и долги партнёрам сюда не входят: они считаются только в общем виде.
// mon — null (всё на данный момент) или 'ГГГГ-ММ' (только этот месяц: оплаты клиентов по дате прихода, расходы по дате выдачи).
export const monOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
// записи, из которых складывается результат: what = 'got' (оплаты клиентов) | 'sp' (оплаченные запросы), новые сверху
export function firmRows(D, firm, mon, what) {
  const inM = (t) => !mon || (t && monOf(t) === mon);
  if (what === 'got') return D.log.filter((l) => l.firm === firm && inM(l.t)).sort((a, b) => b.t - a.t);
  return D.reqs.filter((r) => r.firm === firm && r.status === 'paid').map((r) => ({ ...r, pt: ms(r.paid_at || r.decided_at || r.created_at) })).filter((r) => inM(r.pt)).sort((a, b) => b.pt - a.pt);
}
export function firmResult(D, firm, mon) {
  const got = sum(firmRows(D, firm, mon, 'got'));
  const sp = sum(firmRows(D, firm, mon, 'sp'), (r) => +r.amount_approved || +r.amount_asked || 0);
  // с какого дня вообще есть записи этой фирмы и что в её цифру не входит (общие расходы и запросы без фирмы)
  const ts = [...firmRows(D, firm, mon, 'got').map((l) => l.t), ...firmRows(D, firm, mon, 'sp').map((r) => r.pt)].filter((x) => x > 0);
  const out = (k) => sum(D.reqs.filter((r) => r.status === 'paid' && (k ? r.firm === k : !r.firm) && (!mon || monOf(ms(r.paid_at || r.decided_at || r.created_at)) === mon)), (r) => +r.amount_approved || +r.amount_asked || 0);
  return { got, spent: sp, res: got - sp, since: ts.length ? Math.min(...ts) : 0, common: out('common'), noFirm: out('') };
}

// деньги одного объекта: ожидается, получено, потрачено, план
export function objMoney(D, p) {
  const E = D.exp.filter((e) => e.place_id === p.id), open = E.filter((e) => e.status === 'open');
  const ins = D.log.filter((l) => l.place_id === p.id).sort((a, b) => b.t - a.t);
  const got = sum(ins), wait = sum(open), sp = spent(D, p.id);
  const outs = D.reqs.filter((r) => r.place_id === p.id && r.status === 'paid').sort((a, b) => b.t - a.t);
  return { open, wait, got, total: got + wait, spent: sp, plan: p.forecast != null ? +p.forecast : null, ins, outs };
}
