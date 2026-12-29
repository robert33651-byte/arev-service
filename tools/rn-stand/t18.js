// постоянные расходы у директора: остаток после частичных оплат (запись 826)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c || x === undefined ? '' : ' · ' + String(x).slice(0, 900))); if (!c) bad++; };
 for (const W of [320, 390]) { const p = await b.newPage({ viewport: { width: W, height: 1250 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript({ content: fs.readFileSync(__dirname + '/fixtures.js', 'utf8') });
  await p.addInitScript(() => { localStorage.setItem('rn:arev.lang', 'hy'); const F = window.__FX; F.fixed_costs = [{ id: 'f1', name: 'Վարկ', amount: 100000, firm: 'ae', active: true }, { id: 'f2', name: 'Հարկեր', amount: 50000, firm: 'eb', active: true }];
   window.__RPCS.fixed_state = () => ({ month: 'x', rows: [{ id: 'f1', debt: 7000, paid: 30000, wait: 5000, left: 77000 }, { id: 'f2', debt: 0, paid: 50000, wait: 0, left: 0 }] }); window.__EXTRA = { dirApp: true }; });
  await p.goto('file:///home/claude/rn-stand/out/i5.html'); await p.waitForTimeout(1500); let t = await p.evaluate(() => document.body.innerText.replace(/\u00a0/g, ' ')); ok(W + ' плитка: осталось из общей', /77 000/.test(t) && /մնացել է 157 000 ֏-ից/.test(t), t); await p.screenshot({ path: `out/s18m_${W}.png` });
  const e = await p.$('text=/Ամենամսյա|ֆիքսված|մշտական/i'); if (e) await e.click(); await p.waitForTimeout(500); t = await p.evaluate(() => document.body.innerText.replace(/\u00a0/g, ' '));
  ok(W + ' одна сумма «Ընդամենը» сверху', (t.match(/(^|\n)Ընդամենը\n/g) || []).length === 0, t); ok(W + ' расшифровка строки', /ընդամենը 107 000[^\n]*նախորդ ամիսներից 7 000[^\n]*վճարված է 30 000[^\n]*հաստատման է սպասում 5 000/.test(t), t); ok(W + ' всего, оплачено, осталось сверху', /ընդամենը\s+157 000[^\n]*\s+վճարված է\s+80 000[^\n]*\s+մնացել է\s+77 000/.test(t), t); ok(W + ' без ошибок', !errs.length, errs.join('|')); await p.screenshot({ path: `out/s18_${W}.png` }); await p.close(); }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
