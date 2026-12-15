const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 200) : '')); if (!c) bad++; };
 const clickText = async (p, t) => { const r = await p.evaluate((t) => { const els = [...document.querySelectorAll('[role=button],[role=tab]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[els.length - 1].click(); return true; }, t); await p.waitForTimeout(500); return r; };
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: new Date(Date.now() - 3e6).toISOString(), end_at: null, start_odo: 1 }]; });
  await p.evaluate(() => document.querySelector('[aria-label="Նոր"]').click()); await p.waitForTimeout(500);
  let t = await L.txt(p); ok(W + ' plus sheet opens', /Ի՞նչ անել/.test(t) && /Գումարի հայտ/.test(t) && /Նոր չափագրում/.test(t), t.slice(0, 120).replace(/\n/g, ' | '));
  await p.screenshot({ path: `out/s05_${W}_plus.png` });
  ok(W + ' plus: pick money request', await clickText(p, 'Գումարի հայտ')); t = await L.txt(p);
  ok(W + ' request screen opens, no errors', p.errs.length === 0 && t.length > 30, p.errs.join('|') + t.slice(0, 80).replace(/\n/g, ' '));
  ok(W + ' no overflow', (await L.overflow(p)).length === 0, JSON.stringify(await L.overflow(p)));
  await p.evaluate(() => document.querySelector('[aria-label]').click()); await p.waitForTimeout(300);
  await clickText(p, 'Ես'); t = await L.txt(p); ok(W + ' profile has my day / history', /Իմ օրը/.test(t) && /Պատմություն/.test(t), t.slice(0, 100).replace(/\n/g, ' | '));
  ok(W + ' open my day', await clickText(p, 'Իմ օրը')); t = await L.txt(p); ok(W + ' my day renders', p.errs.length === 0 && t.length > 40, p.errs.join('|'));
  await p.screenshot({ path: `out/s05_${W}_day.png` });
  await p.close();
  const q = await L.open(b, W, 800, () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: new Date(Date.now() - 3e6).toISOString(), end_at: null, start_odo: 1 }]; });
  ok(W + ' service tile', await clickText(q, 'Սպասարկում')); t = await L.txt(q); ok(W + ' service screen', q.errs.length === 0 && /Սպասարկման պատվերներ չկան/.test(t), t.slice(0, 100).replace(/\n/g, ' | '));
  await q.close(); }
 console.log('FAILS', bad); await b.close(); })();
