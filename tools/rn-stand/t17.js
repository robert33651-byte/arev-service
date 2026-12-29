// недостающие документы клиента добавляет любой работник: из этапа объекта и из карточки клиента (запись 812)
const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined && !c ? ' · ' + String(x).slice(0, 500) : '')); if (!c) bad++; };
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); const F = window.__FX; Object.assign(F.places[0], { firm: 'ae', client_name: 'Իվան Փորձյան' }); window.DS = []; const D = { pass: { path: 'x/p.jpg' } };
  const K = ['pass', 'cert', 'email', 'phone1', 'phone2', 'copass', 'hec'];
  window.__RPCS.place_docs = () => [{ lead_id: 'L1', firm: 'ae', docs: { ...D }, missing: K.filter((k) => !D[k]).map((k) => ({ k })) }];
  window.__RPCS.lead_doc_set = (a) => { window.DS.push(a); D[a.p_key] = { v: a.p_value }; return { ok: true }; };
  window.__RPCS.lead_view = () => ({ id: 'L2', guest: true, client_name: 'Օտար Հաճախորդ', firm: 'ae', stage: 'new', need_meas: false, touched_at: new Date().toISOString(), created_at: new Date().toISOString(), holder_id: 'u-vigen', staff_id: 'u-vigen', photos: [], log: [], docs: { ...D } }); };
 const nav = async (p, l) => { await p.evaluate((l) => window.__NTAP({ notification: { request: { content: { data: { link: l } } } } }), l); await p.waitForTimeout(900); };
 const tap = (p, re) => p.evaluate((re) => { const e = [...document.querySelectorAll('[role=button],[role=tab]')].filter((e) => new RegExp(re).test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || ''))); if (!e.length) return 0; e[e.length - 1].click(); return e.length; }, re);
 for (const W of [320, 390]) { const p = await L.open(b, W, 800, setup); await nav(p, 'place:p1');
  const labs = await p.evaluate(() => [...document.querySelectorAll('[role=button]')].map((e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ')).join(' ; '));
  await tap(p, process.env.STG || '6/10|Փուլ|Շինապրանք'); await p.waitForTimeout(900); let t = (await L.txt(p)).replace(/\s+/g, ' ');
  ok(W + ' в объекте видно, что не хватает', /Պակասում|տվյալ/.test(t) && /6/.test(t), labs + ' || ' + t);
  const h = await tap(p, 'հաճախորդի տվյալ|Հաճախորդի տվյալ|ավելացնելու'); await p.waitForTimeout(600); t = (await L.txt(p)).replace(/\s+/g, ' ');
  ok(W + ' открывается форма документов тут же', h > 0 && /Պահպանել/.test(t), t); await p.screenshot({ path: `out/s17_${W}.png` });
  const inp = p.locator('input:visible, textarea:visible'); console.log('   полей', await inp.count(), await inp.evaluateAll((x) => x.map((e) => e.placeholder)));
  await p.locator('input:visible').first().fill('ivan@example.com'); await L.tap(p, 'Պահպանել'); await p.waitForTimeout(900);
  const d = await p.evaluate(() => window.DS); ok(W + ' сохранилось', d.length === 1 && d[0].p_id === 'L1' && d[0].p_key === 'email', JSON.stringify(d)); ok(W + ' без сдвига и ошибок', !(await L.overflow(p)).length && !p.errs.filter((e) => !/ERR_|fonts|Failed to load/.test(e)).length, p.errs.join('|'));
  t = (await L.txt(p)).replace(/\s+/g, ' '); ok(W + ' осталось на одно меньше', /5/.test(t), t);
  await p.close(); }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
