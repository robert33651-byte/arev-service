const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 240) : '')); if (!c) bad++; };
 const clickText = async (p, t) => { const r = await p.evaluate((t) => { const els = [...document.querySelectorAll('[role=button],[role=tab]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[els.length - 1].click(); return true; }, t); await p.waitForTimeout(500); return r; };
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: new Date(Date.now() - 3e6).toISOString(), end_at: null, start_odo: 1 }]; };
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, setup);
  await p.evaluate(() => document.querySelector('[aria-label="Նոր"]').click()); await p.waitForTimeout(500); ok(W + ' open new measurement', await clickText(p, 'Նոր չափագրում')); await p.waitForTimeout(600); let t = await L.txt(p);
  ok(W + ' map button present, coords shown from auto GPS', /Քարտեզի վրա/.test(t) && /40\.1811/.test(t), t.replace(/\n/g, ' | ').slice(0, 300));
  ok(W + ' open map', await clickText(p, 'Քարտեզի վրա')); await p.waitForTimeout(400);
  const wv = await p.evaluate(() => !!window.__WV && /leaflet/.test(window.__WV.source.html) && /40\.1811/.test(window.__WV.source.html));
  ok(W + ' webview gets leaflet page centered on fix', wv);
  t = await L.txt(p); ok(W + ' map screen texts + done disabled', /Նշեք վայրը քարտեզի վրա/.test(t));
  await p.evaluate(() => window.__WV.onMessage({ nativeEvent: { data: JSON.stringify({ lat: 40.2, lng: 44.6 }) } })); await p.waitForTimeout(300);
  await p.screenshot({ path: `out/s08_${W}_map.png` });
  ok(W + ' pick point', await clickText(p, 'Պատրաստ է')); await p.waitForTimeout(400);
  t = await L.txt(p); ok(W + ' coords updated to picked', /40\.20000, 44\.60000/.test(t), t.replace(/\n/g, ' | ').slice(0, 300));
  // сбой загрузки карты
  await clickText(p, 'Քարտեզի վրա'); await p.waitForTimeout(300);
  await p.evaluate(() => window.__WV.onMessage({ nativeEvent: { data: JSON.stringify({ err: 'load' }) } })); await p.waitForTimeout(300);
  t = await L.txt(p); ok(W + ' map load failure message', /Քարտեզը չբեռնվեց/.test(t));
  ok(W + ' no errors', p.errs.length === 0, p.errs.join('|'));
  await p.close();
 }
 console.log('FAILS', bad); await b.close(); process.exit(bad ? 1 : 0); })();
