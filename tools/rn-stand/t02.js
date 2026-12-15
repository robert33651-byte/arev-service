const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + x : '')); if (!c) bad++; };
 for (const W of [320, 360, 390]) {
  const p = await L.open(b, W, 760, () => { localStorage.setItem('rn:arev.lang', 'hy'); });
  ok(W + ' home opens, no errors', p.errs.length === 0 && /Բարի օր/.test(await L.txt(p)), p.errs.join('|'));
  ok(W + ' home no overflow', (await L.overflow(p)).length === 0, JSON.stringify(await L.overflow(p)));
  await L.tap(p, 'Աշխատանքային օրվա սկիզբ'); await p.screenshot({ path: `/home/claude/rn-stand/out/s02_${W}_start.png` });
  const t = await L.txt(p); ok(W + ' start-day screen opens', /ցուցմունք|օդոմետր|Օդոմետր/.test(t), t.slice(0, 120).replace(/\n/g, ' | '));
  ok(W + ' start-day no overflow', (await L.overflow(p)).length === 0, JSON.stringify(await L.overflow(p)));
  await p.close();
  const q = await L.open(b, W, 760, () => { localStorage.setItem('rn:arev.lang', 'hy'); });
  const tabs = await q.evaluate(() => [...document.querySelectorAll('[role=button]')].slice(-3).map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  for (const i of [1, 2]) { await q.evaluate((i) => [...document.querySelectorAll('[role=button]')].slice(-3)[i].click(), i); await q.waitForTimeout(500);
    ok(W + ' tab ' + i + ' renders', (await L.txt(q)).length > 40 && q.errs.length === 0, q.errs.join('|')); ok(W + ' tab ' + i + ' no overflow', (await L.overflow(q)).length === 0, JSON.stringify(await L.overflow(q)));
    await q.screenshot({ path: `/home/claude/rn-stand/out/s02_${W}_tab${i}.png` }); }
  await q.close(); }
 console.log('FAILS', bad); await b.close(); })();
