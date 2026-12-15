const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 200) : '')); if (!c) bad++; };
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); };
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, setup);
  await p.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'place:p1' } } } } })); await p.waitForTimeout(900);
  let t = await L.txt(p); ok(W + ' place:<id> opens object page', /Աբովյան 12/.test(t) && /Անելիք/.test(t) && /Նշումներ/.test(t), t.replace(/\n/g, ' | ').slice(0, 160));
  await p.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'req:abc' } } } } })); await p.waitForTimeout(700);
  t = await L.txt(p); ok(W + ' req:<id> opens requests', /հայտ/i.test(t) && !/Անելիք/.test(t), t.replace(/\n/g, ' | ').slice(0, 160));
  await p.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'lead:xyz' } } } } })); await p.waitForTimeout(700);
  t = await L.txt(p); ok(W + ' lead:<id> opens measurements', /Նոր չափագրում/.test(t), t.replace(/\n/g, ' | ').slice(0, 160));
  await p.evaluate(() => window.__NTAP({ notification: { request: { content: { data: { link: 'req' } } } } })); await p.waitForTimeout(700);
  t = await L.txt(p); ok(W + ' old plain link still works', /հայտ/i.test(t));
  ok(W + ' no errors', p.errs.length === 0, p.errs.join('|')); await p.close();
 }
 console.log('FAILS', bad); await b.close(); process.exit(bad ? 1 : 0); })();
