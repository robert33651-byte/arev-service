// стадии, сделанные заранее, и подписи компаний в приложениях (запись 784)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 300) : '')); if (!c) bad++; };
 const BL = 'rgb(53, 167, 230)', blue = (p) => p.evaluate((c) => [...document.querySelectorAll('div')].filter((e) => getComputedStyle(e).backgroundColor === c).length, BL);
 for (const W of [320, 390]) { const open = async (f) => { const p = await b.newPage({ viewport: { width: W, height: 950 } }); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.addInitScript({ content: fs.readFileSync(__dirname + '/fixtures.js', 'utf8') });
   if (f === 'i7.html') await p.addInitScript(() => { window.__EXTRA = { dirApp: true }; });
   await p.addInitScript(() => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.places[0].stages_early = { 6: { by: 'Թամարա' }, 8: { by: 'Թամարա' } }; }); await p.goto('file:///home/claude/rn-stand/out/' + f); await p.waitForTimeout(1500); return p; };
  const tap = (p, t) => p.evaluate((t) => { const e = [...document.querySelectorAll('[role=button],[role=tab],[role=radio]')].filter((e) => (e.innerText || '').replace(/\s+/g, ' ').includes(t)); if (!e.length) return 0; e[e.length - 1].click(); return 1; }, t).then(async (r) => { await p.waitForTimeout(700); return r; });
  const ov = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  let p = await open('index.html'); await tap(p, 'Օբյեկտներ'); let t = await p.evaluate(() => document.body.innerText);
  ok(W + ' работник: прежний логотип, без Solar и подписей', !/Solar|Սոլար|ՍՊԸ/.test(t) && await p.evaluate(() => !!document.querySelector('[aria-label="Arev Energy"]') && !document.querySelector('[aria-label*="Solar"]'))); ok(W + ' работник: две голубые точки у объекта', await blue(p) === 2, await blue(p)); ok(W + ' без сдвига и ошибок', await ov(p) <= 0 && !p.errs.length, p.errs.join('|')); await p.screenshot({ path: `out/s13_${W}_list.png` });
  await tap(p, 'Հաճախորդ Ա'); ok(W + ' страница объекта: голубые точки', await blue(p) === 2, await blue(p)); await p.screenshot({ path: `out/s13_${W}_obj.png` }); await p.close();
  p = await open('i7.html'); ok(W + ' директор: точка и пометка в списке стадий', await blue(p) === 2, await blue(p)); t = await p.evaluate(() => document.body.innerText); ok(W + ' пометка по-армянски', t.includes('Վաղաժամ կատարված է') && !p.errs.length && await ov(p) <= 0, p.errs.join('|')); await p.screenshot({ path: `out/s13_${W}_dir.png` }); await p.close(); }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
