// офис и стикер «Վառելիք» (работник), вид расхода в выдаче и задании (директор)
const { chromium } = require('playwright'); const L = require('./lib'); const fs = require('fs');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 260) : '')); if (!c) bad++; };
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.config[0].office_place = 'of'; window.__FX.places.forEach((x, i) => { x.firm = i ? 'eb' : 'ae'; });
  window.__FX.places.push({ id: 'of', name: 'Գրասենյակ', kind: 'client', firm: 'common', dir_own: true, active: true, lat: 40.18, lng: 44.51 }); window.C = [];
  window.__RPCS.req_create_obj = (a) => { window.C.push(a); return { id: 'n1', ...a }; }; };
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, setup);
  const nav = async (link) => { await p.evaluate((l) => window.__NTAP({ notification: { request: { content: { data: { link: l } } } } }), link); await p.waitForTimeout(900); };
  await nav('req:1'); let t = await L.txt(p); ok(W + ' экран запросов', /Վառելիք/.test(t), t.replace(/\n/g, ' | ').slice(0, 200)); await p.screenshot({ path: `out/s11_${W}_req.png` });
  const clicked = await L.tap(p, 'վառելիքի') || await L.tap(p, 'Վառելիք'); await p.waitForTimeout(700); t = await L.txt(p); ok(W + ' кнопка топлива открывает офис и стикер', clicked && /Գրասենյակ/.test(t) && /Ուղարկել/.test(t), t.replace(/\n/g, ' | ').slice(-220)); await p.screenshot({ path: `out/s11_${W}_fuel.png` });
  const inp = p.locator('input[aria-label], textarea[aria-label], input').filter({ visible: true }).first(); const boxes = await p.locator('input:visible,textarea:visible').all(); await boxes[boxes.length > 1 ? boxes.length - 2 : 0].fill('15000'); await p.waitForTimeout(200); await L.tap(p, 'Ուղարկել'); await p.waitForTimeout(500);
  const c = await p.evaluate(() => window.C); ok(W + ' запрос топлива ушёл в офис', c.length === 1 && c[0].p_cat === 'fuel' && c[0].p_place === 'of' && c[0].p_amount === 15000, JSON.stringify(c));
  ok(W + ' без сдвига', (await L.overflow(p)).length === 0, (await L.overflow(p)).join(';')); ok(W + ' без ошибок', !p.errs.filter((e) => !/ERR_|fonts|Failed to load/.test(e)).length, p.errs.join('|')); await p.close();
  const q = await L.open(b, W, 800, setup), go = async (id) => { await q.evaluate((l) => window.__NTAP({ notification: { request: { content: { data: { link: l } } } } }), 'place:' + id); await q.waitForTimeout(1000); };
  for (const [id, want] of [['of', 6], ['p1', 5]]) { await go(id); await q.evaluate(() => { const e = [...document.querySelectorAll('[role=button]')].find((x) => /ստիկեր/i.test(x.getAttribute('aria-label') || '')); e && e.click(); }); await q.waitForTimeout(500); const n = await q.evaluate(() => [...document.querySelectorAll('[role=button][aria-label]')].map((e) => e.getAttribute('aria-label')).filter((x) => /Վառելիք|խումբ|Մեխանիզմ|Մեքենա|նյութ|գումար|Լրացուցիչ|Հավելյալ/i.test(x))); ok(W + ' стикеры ' + id, /Վառելիք/.test(n.join()) === (id === 'of'), n.join(', ')); await q.screenshot({ path: `out/s11_${W}_panel_${id}.png` }); await q.keyboard.press('Escape'); await q.reload(); await q.waitForTimeout(1200); }
  await q.close();
  for (const m of ['give', 'task']) { const d = await b.newPage({ viewport: { width: W, height: 800 } }); const errs = []; d.on('pageerror', (e) => errs.push(e.message)); await d.addInitScript({ content: fs.readFileSync(__dirname + '/fixtures.js', 'utf8') }); await d.addInitScript(() => { localStorage.setItem('rn:arev.lang', 'hy'); window.C = []; window.__RPCS.req_admin_create2 = (a) => { window.C.push(a); return { id: 'r' }; }; window.__RPCS.cash_state = () => null; });
   await d.goto('file:///home/claude/rn-stand/out/i6.html#' + m); await d.waitForTimeout(900);
   if (m === 'give') { await L.tap(d, 'Ընտրել օբյեկտ'); await d.waitForTimeout(500); await d.screenshot({ path: `out/s11_${W}_pick.png` }); await d.evaluate(() => { const e = [...document.querySelectorAll('[aria-label]')].find((x) => /Անի/.test(x.getAttribute('aria-label'))); e && e.click(); }); await d.waitForTimeout(500); }
   await d.waitForTimeout(200); const r = await d.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'))); ok(W + ' ' + m + ': три вида', r.filter((x) => /^(Աշխատանք|Մեքենամեխանիզմ|Նյութեր)$/.test(x)).length === 3, r.join());
   await d.evaluate(() => { const e = [...document.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === 'Նյութեր'); e && e.click(); }); await d.waitForTimeout(300); await d.screenshot({ path: `out/s11_${W}_${m}.png` });
   ok(W + ' ' + m + ' без сдвига и ошибок', (await L.overflow(d)).length === 0 && !errs.length, (await L.overflow(d)).join(';') + errs.join('|')); await d.close(); }
 }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
