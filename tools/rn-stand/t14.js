// «Топливо» у директора: справа весь счёт на сейчас, период мелко (запись 803)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 700) : '')); if (!c) bad++; };
 for (const W of [320, 390]) { const p = await b.newPage({ viewport: { width: W, height: 860 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript({ content: fs.readFileSync(__dirname + '/fixtures.js', 'utf8') });
  await p.addInitScript(() => { localStorage.setItem('rn:arev.lang', 'hy'); const n = Date.now(), I = (d) => new Date(n - d * 864e5).toISOString(), F = window.__FX;
   F.staff = [['s1', 'Արսեն Փորձյան', 4500], ['s2', 'Վիգեն Փորձյան', 6200], ['s3', 'Ստեփան Փորձյան', 8600]].map(([id, name, fuel_rate]) => ({ id, name, fuel_rate, kind: 'field', status: 'approved' })); F.vehicles = [];
   F.shifts = [{ id: 'h1', staff_id: 's2', start_at: I(1.4), end_at: I(1), start_odo: 100, end_odo: 180, gps_km: 10 }, { id: 'h2', staff_id: 's1', start_at: I(0.1), end_at: null, start_odo: 100 }]; F.cash_ledger = []; });
  await p.goto('file:///home/claude/rn-stand/out/i8.html'); await p.waitForTimeout(1200); await p.screenshot({ path: `out/s14_${W}.png` });
  const t = (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
  ok(W + ' долг и запас на сейчас', /Պետք է տալ հիմա 43 400/.test(t) && /Պաշար ունեն 8 600/.test(t) && t.indexOf('Վիգեն') < t.indexOf('Արսեն'), t);
  ok(W + ' период по одометру: 80 км, 4 960', /80 կմ, հասնում է 4 960/.test(t)); ok(W + ' без русских строк', !/[а-яё]{3}/i.test(t));
  ok(W + ' без сдвига и ошибок', (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && !errs.length, errs.join('|')); await p.close(); }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
