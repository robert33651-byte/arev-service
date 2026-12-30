// Бланк замера Solar (запись 836): поля, черновик, чертёж пальцем, отправка, просмотр в клиенте и объекте. Сборка: build10.sh <mobile>
const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c || x === undefined ? '' : ' · ' + String(x).slice(0, 500))); if (!c) bad++; };
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); const F = window.__FX, iso = (d) => new Date(Date.now() - d * 864e5).toISOString(); Object.assign(F.places[0], { firm: 'ae', client_name: 'Իվան Փորձյան' });
  F.leads = [{ id: 'L1', staff_id: 'u-arsen', holder_id: 'u-arsen', holder_name: 'Արսեն', client_name: 'Իվան Փորձյան', phone: '091 000000', address: 'Աբովյան 5', lat: 40.18, lng: 44.51, firm: 'ae', stage: 'new', need_meas: true, created_at: iso(1), log: [], photos: [], docs: { hec: { v: '7788' } } }];
  window.SET = []; window.M = []; window.FORM = null;
  window.__RPCS.lead_form_set = (a) => { window.SET.push(a); window.FORM = { ...a.p_form, by: 'Արսեն', at: '2026-12-30T10:00:00Z' }; return { ok: true }; };
  window.__RPCS.lead_form_get = (a) => ({ lead_id: 'L1', form: window.FORM, client_name: 'Իվան Փորձյան', phone: '091 000000', address: 'Աբովյան 5', lat: 40.18, lng: 44.51, hec: '7788' });
  window.__RPCS.leads_board2 = window.__RPCS.leads_board = () => F.leads.map((l) => ({ ...l, work_stage: null }));
  window.__RPCS.lead_meas_worker = (a) => { window.M.push(a); return { ok: true }; }; };
 const lab = async (p, t, n = 0) => { const r = await p.evaluate(([t, n]) => { const e = [...document.querySelectorAll('[aria-label="' + t + '"]')].at(n); if (!e) return false; e.click(); return true; }, [t, n]); await p.waitForTimeout(350); return r; };
 const tx = async (p) => (await L.txt(p)).replace(/\s+/g, ' '), nav = async (p, l) => { await p.evaluate((l) => window.__NTAP({ notification: { request: { content: { data: { link: l } } } } }), l); await p.waitForTimeout(900); };
 const fill = async (p, l, v, n = 0) => { await p.locator('[aria-label="' + l + '"]:visible').nth(n).fill(v); };
 const page = async (p) => { await lab(p, 'Հետ'); await lab(p, 'Հետ'); await p.evaluate(() => { const e = [...document.querySelectorAll('[role=tab],[role=button]')].filter((x) => /Օբյեկտներ/.test((x.getAttribute('aria-label') || '') + x.textContent)).at(-1); if (e) e.click(); }); await p.waitForTimeout(900); await L.tap(p, 'Հաճախորդներ'); await p.waitForTimeout(700); await L.tap(p, 'Իվան Փորձյան'); await p.waitForTimeout(900); };
 for (const W of [320, 390]) { let p = await L.open(b, W, 844, setup), t;
  await nav(p, 'lead:L1'); await L.tap(p, 'Չափագրումն արված է'); await p.waitForTimeout(700); t = await tx(p);
  ok(W + ' форма по порядку бланка', /Միացում.*Տանիք.*Խոչընդոտներ.*Հաղորդալարերի երկարություն.*DC կաբել.*AC կաբել.*Նշումներ.*Գծագիր.*Մնում է լրացնել/.test(t), t);
  ok(W + ' код ՀԷՑ уже подставлен, второй раз не спрашивается', await p.evaluate(() => { const e = [...document.querySelectorAll('input')].filter((x) => x.value === '7788'); return e.length === 1; }));
  await L.tap(p, '3 ֆազ'); await fill(p, 'Երկարություն', '12'); await fill(p, 'Լայնություն', '7,5'); await fill(p, 'Բարձրություն', '6'); await fill(p, 'Թեքման անկյուն', '15'); await p.waitForTimeout(200); ok(W + ' площадь', /90 մ²/.test(await tx(p)), await tx(p));
  await L.tap(p, 'Եվս մեկ տանիք'); await p.waitForTimeout(200); await fill(p, 'Երկարություն', '4', 1); await fill(p, 'Լայնություն', '3', 1); await p.waitForTimeout(150); ok(W + ' две крыши вместе', /102 մ²/.test(await tx(p)));
  await L.tap(p, 'Ավելացնել'); await p.waitForTimeout(250); await fill(p, 'Խոչընդոտ 1, Բարձրություն', '1,5'); await fill(p, 'Տեղադիրքը', 'Ծխնելույզ, հյուսիս'); await fill(p, 'DC կաբել', '18'); await fill(p, 'AC կաբել', '25'); await lab(p, 'Շանթարգելի հողանցում: չկա'); await fill(p, 'Նշումներ', 'Մուտքը բակից');
  await p.waitForTimeout(300); t = await tx(p); ok(W + ' осталось только заземление, чертёж по желанию', /Մնում է լրացնել՝ Փոխակերպչի հողանցում(?!,)/i.test(t) && /Գծագիր ըստ ցանկության/.test(t), (t.match(/Մնում է լրացնել.{0,120}/) || [t])[0]);
  ok(W + ' без сдвига', !(await L.overflow(p)).length, (await L.overflow(p)).join(';'));
  await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find((x) => x.childElementCount === 0 && x.textContent === 'Միացում'); e.scrollIntoView(); }); await p.waitForTimeout(200); await p.screenshot({ path: `out/s20_${W}_a.png` });
  await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find((x) => x.childElementCount === 0 && x.textContent === 'Խոչընդոտներ'); e.scrollIntoView(); }); await p.waitForTimeout(200); await p.screenshot({ path: `out/s20_${W}_b.png` });
  // чертёж пальцем
  await lab(p, 'Նկարել մատով'); await p.waitForTimeout(700); const fr = await p.locator('iframe').last().boundingBox(); const at = (x, y) => [fr.x + fr.width * x, fr.y + fr.height * y];
  const ln = async (P) => { await p.mouse.move(...at(...P[0])); await p.mouse.down(); for (const q of P.slice(1)) await p.mouse.move(...at(...q), { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(120); };
  await ln([[.2, .25], [.8, .25], [.8, .6], [.2, .6], [.2, .25]]); await ln([[.6, .3], [.7, .3], [.7, .38], [.6, .38], [.6, .3]]); await ln([[.2, .7], [.8, .9]]); await lab(p, 'Չեղարկել վերջին գիծը'); await p.screenshot({ path: `out/s20_${W}_c.png` });
  ok(W + ' чертёж сохранился', await L.tap(p, 'Պատրաստ է')); await p.waitForTimeout(700); t = await tx(p); ok(W + ' лист закрылся, чертёж в бланке', !!(await p.$('[aria-label="Հեռացնել գծագիրը"]')) && !/Գծագիր ըստ ցանկության/.test(t), (t.match(/Մնում է լրացնել.{0,120}/) || [t])[0]);
  // черновик переживает закрытие
  await nav(p, 'lead:L1'); await L.tap(p, 'Չափագրումն արված է'); await p.waitForTimeout(800); ok(W + ' черновик вернулся', await p.evaluate(() => [...document.querySelectorAll('input')].some((x) => x.value === '7,5')) && /102 մ²/.test(await tx(p)));
  // отправка
  await p.locator('input[placeholder="0"]:visible').first().fill('900000'); await L.tap(p, 'Ուղարկել չափագրումը'); await p.waitForTimeout(400); await L.tap(p, 'Ուղարկել'); await p.waitForTimeout(1200);
  const c = await p.evaluate(() => ({ S: window.SET, M: window.M, d: Object.keys(localStorage).filter((k) => /meas_draft/.test(k)).length })), f = c.S[0] && c.S[0].p_form;
  ok(W + ' бланк ушёл раньше замера и целиком', c.S.length === 1 && c.M.length === 1 && c.S[0].p_id === 'L1' && f.ph === 3 && f.roofs.length === 2 && f.roofs[0].w === '7,5' && f.obst[0].pos === 'Ծխնելույզ, հյուսիս' && f.cab.dc === '18' && f.cab.le === 'no' && /^u-arsen\/lead-.*\.png$/.test(f.sketch || ''), JSON.stringify(c));
  ok(W + ' код ՀԷՑ ушёл в документы', c.M[0] && c.M[0].p_docs.hec.v === '7788', JSON.stringify(c.M)); ok(W + ' черновик убран', c.d === 0, c.d);
  // просмотр: клиент и объект
  await p.evaluate(() => { window.__FX.leads[0].need_meas = false; }); await p.evaluate(() => window.__NTAP && 0); await page(p); ok(W + ' строка в клиенте', await lab(p, 'Չափագրման ձևաթուղթ')); await p.waitForTimeout(500); t = await tx(p); ok(W + ' просмотр', /12 մ × 7,5 մ.*Ծխնելույզ, հյուսիս.*18 մ.*չկա.*Լրացրել է՝ Արսեն, 30.12.26/.test(t), t); await p.screenshot({ path: `out/s20_${W}_v.png` }); ok(W + ' просмотр без сдвига', !(await L.overflow(p)).length, (await L.overflow(p)).join(';'));
  await L.tap(p, 'Ուղղել'); await p.waitForTimeout(400); await fill(p, 'Փոխակերպչի հողանցում', '9'); await L.tap(p, 'Պահպանել ձևաթուղթը'); await p.waitForTimeout(900); ok(W + ' правка сохраняет прежний чертёж', await p.evaluate(() => { const s = window.SET; return s.length === 2 && s[1].p_form.cab.ge === '9' && s[1].p_form.sketch === s[0].p_form.sketch; }), JSON.stringify(await p.evaluate(() => window.SET)));
  ok(W + ' заполнен полностью', /լրացված է/.test(await tx(p)));
  await nav(p, 'place:p1'); await p.evaluate(() => { const e = [...document.querySelectorAll('[role=button]')].find((x) => /Տվյալներ|Իվան Փորձյան/.test((x.getAttribute('aria-label') || '') + x.textContent)); if (e) e.click(); }); await p.waitForTimeout(800); ok(W + ' строка в сведениях объекта', await p.evaluate(() => !!document.querySelector('[aria-label="Չափագրման ձևաթուղթ"]')), (await tx(p)).slice(0, 300));
  ok(W + ' без ошибок', !p.errs.filter((e) => !/ERR_|fonts|Failed to load/.test(e)).length, p.errs.join('|')); await p.close();
  // EnergoBuild: бланка нет
  p = await L.open(b, W, 844, setup); await p.evaluate(() => { window.__FX.leads[0].firm = 'eb'; }); await nav(p, 'lead:L1'); await L.tap(p, 'Չափագրումն արված է'); await p.waitForTimeout(600); ok(W + ' у EnergoBuild всё по-старому', !/Տանիք Երկարություն|Հաղորդալարերի/.test(await tx(p))); await p.close(); }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
