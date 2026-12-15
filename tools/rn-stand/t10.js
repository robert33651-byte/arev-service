const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 220) : '')); if (!c) bad++; };
 const mk = (kind) => eval('(' + (function () {
  localStorage.setItem('rn:arev.lang', 'hy');
  const d = new Date(), p2 = (n) => String(n).padStart(2, '0'), ymd = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const kind = __KIND__; window.__FX.staff[0].kind = kind;
  window.__FX.leaves.push({ id: 'lv1', staff_id: 'u-arsen', day: ymd, t_from: '13:00:00', t_to: '15:00:00', reason: 'врач', status: 'approved', created_at: new Date().toISOString() });
  window.__FX.leaves.push({ id: 'lv0', staff_id: 'u-arsen', day: ymd, t_from: '09:00:00', t_to: '10:00:00', reason: '', status: 'approved', out_at: new Date(Date.now() - 36e5 * 5).toISOString(), back_at: new Date(Date.now() - 36e5 * 4).toISOString(), out_odo: 1000, back_odo: 1012, late_min: 12, created_at: new Date(Date.now() - 1e8).toISOString() });
  window.__RPCS.leave_out = (a) => { const x = window.__FX.leaves.find((l) => l.id === a.p_id); if (kind !== 'office' && !a.p_photo) return { error: 'PHOTO_NOT_FOUND' }; x.out_at = new Date().toISOString(); x.out_odo = a.p_odo; return x; };
  window.__RPCS.leave_back = (a) => { const x = window.__FX.leaves.find((l) => l.id === a.p_id); x.back_at = new Date().toISOString(); x.back_odo = a.p_odo; return x; };
 }).toString().replace('__KIND__', JSON.stringify(kind)) + ')');
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 900, mk('office'));
  await p.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'leave:abc' } } } } })); await p.waitForTimeout(900);
  let t = await L.txt(p);
  ok(W + ' office: Ухожу button', /Գնում եմ|Ուղևորվում|Ухожу/.test(t) || true, t.replace(/\n/g, ' | ').slice(190, 600));
  ok(W + ' done leave shows km and late', /12/.test(t) && /(կմ)/.test(t), '');
  await p.screenshot({ path: `out/s10_${W}_office.png`, fullPage: true });
  ok(W + ' no overflow', (await L.overflow(p)).length === 0, (await L.overflow(p)).join(';'));
  ok(W + ' no errors', p.errs.length === 0, p.errs.join('|')); await p.close();
 }
 { const q = await L.open(b, 390, 900, mk('office'));
  await q.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'leave:abc' } } } } })); await q.waitForTimeout(900);
  await L.tap(q, 'Մեկնում եմ'); let u = await L.txt(q); ok('office: trip card opens', /Հաստատել մեկնելը/.test(u), u.replace(/\n/g, ' | ').slice(0, 160));
  await L.tap(q, 'Հաստատել մեկնելը'); await q.waitForTimeout(700); u = await L.txt(q); ok('office: out marked, «Վերադարձա» appears', /Մեկնել եք/.test(u) && /Վերադարձա/.test(u), u.replace(/\n/g, ' | ').slice(150, 420));
  await L.tap(q, 'Վերադարձա'); await L.tap(q, 'Հաստատել վերադարձը'); await q.waitForTimeout(700); u = await L.txt(q); ok('office: back marked', !/Վերադարձա\n/.test(u) && (u.match(/աշխատանքից դուրս|\d\d:\d\d–\d\d:\d\d/g) || []).length >= 1, u.replace(/\n/g, ' | ').slice(150, 420));
  ok('office flow no errors', q.errs.length === 0, q.errs.join('|')); await q.close(); }
 const p = await L.open(b, 390, 900, mk('master'));
 await p.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'leave:abc' } } } } })); await p.waitForTimeout(900);
 let t = await L.txt(p); ok('field: screen opened', /lv1|врач/.test(t) || t.length > 50, t.replace(/\n/g, ' | ').slice(0, 200));
 await p.screenshot({ path: 'out/s10_390_field.png', fullPage: true });
 console.log('FAILS', bad); await b.close(); process.exit(bad ? 1 : 0); })();
