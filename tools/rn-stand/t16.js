const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0;
 for (const [k, c, want] of [['office', false, false], ['office', true, true]]) {
  const q = await L.open(b, 390, 800, new Function(`localStorage.setItem('rn:arev.lang','hy'); const F=window.__FX; Object.assign(F.staff[0],{kind:'${k}',is_cashier:${c}}); window.PM=0; window.__RPCS.place_money=()=>{window.PM++; return {total:1000,left:300,n:1}};`));
  await q.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'place:p1' } } } } })); await q.waitForTimeout(1200);
  await q.evaluate(() => { const e = [...document.querySelectorAll('[aria-label]')].find((x) => /^(Տվյալներ|Տվյալները)/.test(x.getAttribute('aria-label'))); e && e.click(); }); await q.waitForTimeout(900);
  const t = await L.txt(q), n = await q.evaluate(() => window.PM), vis = /1 000 ֏/.test(t); const ok = vis === want; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', c ? 'кассир видит цену' : 'офис цены не видит', 'запросов', n, /Մասնակիցներ/.test(t) || /Հեռ|Զանգ/.test(t) ? 'окно данных открыто' : 'ОКНО НЕ ОТКРЫТО');
 } await b.close(); })();
