const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 700) : '')); if (!c) bad++; };
 const clickText = async (p, t) => { const r = await p.evaluate((t) => { const els = [...document.querySelectorAll('[role=button],[role=tab],[role=radio]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[els.length - 1].click(); return true; }, t); await p.waitForTimeout(500); return r; };
 const clickLabel = async (p, t) => { const r = await p.evaluate((t) => { const e = document.querySelector('[aria-label="' + t + '"]'); if (!e) return false; e.click(); return true; }, t); await p.waitForTimeout(400); return r; };
 const fill = async (p, ph, v) => { await p.fill('input[placeholder="' + ph + '"],textarea[placeholder="' + ph + '"]', v); };
 const alertT = (p) => p.evaluate(() => { const a = window.__ALERT; return a ? a.title + ' | ' + (a.msg || '') : ''; });
 const press = async (p, i) => { await p.evaluate((i) => window.__alertPress(i), i); await p.waitForTimeout(500); };
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); const n = Date.now(), iso = (t) => new Date(t).toISOString(); const d1 = new Date(); d1.setDate(1); d1.setHours(9, 0, 0, 0); const t1 = Math.min(d1.getTime() + 36e5, n - 72e5);
  window.__FX.staff[0].fuel_rate = 3000;
  window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: iso(n - 3e6), end_at: null, start_odo: 1100 }, { id: 's0', staff_id: 'u-arsen', start_at: iso(t1), end_at: iso(t1 + 36e5), start_odo: 1000, end_odo: 1100, gps_km: 120 }];
  window.__FX.cash_ledger = [{ id: 'c1', staff_id: 'u-arsen', kind: 'issue', amount: window.__FUELGOT || 5000, purpose: 'Վառելիք', at: iso(n - 36e5), status: 'confirmed', voided_at: null }, { id: 'c2', staff_id: 'u-arsen', kind: 'issue', amount: 70000, purpose: 'Նյութեր', at: iso(n - 36e5), status: 'confirmed', voided_at: null }];
  window.__FX.vehicles = []; window.__PICK = [{ uri: 'file:///doc.pdf', name: 'Պայմանագիր.pdf', mimeType: 'application/pdf', size: 20480 }]; };
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, setup); let t = (await L.txt(p)).replace(/[  ]/g, ' ').replace(/\s+/g, ' ');
  ok(W + ' home: fuel reserve (100 km by odometer × 3000/100 = 3000; got 5000)', /Վառելիք · այս ամիս/.test(t) && /Պաշար \+ 2 000 ֏/.test(t) && /Ստացել եմ վառելիքի համար 5 000 ֏/.test(t) && /100 կմ 3 000 ֏/.test(t), t.slice(0, 400));
  ok(W + ' home no overflow', (await L.overflow(p)).length === 0, JSON.stringify(await L.overflow(p)));
  await p.screenshot({ path: `out/s08_${W}_home.png`, fullPage: true });
  ok(W + ' bottom bar uses Material icons', await p.evaluate(() => !!document.querySelector('[data-icon="home-variant"]') && !!document.querySelector('[data-icon="home-city-outline"]') && !!document.querySelector('[data-icon="clipboard-check-outline"]')));
  ok(W + ' open new measurement', await clickText(p, 'Նոր չափագրում')); await p.waitForTimeout(600); t = await L.txt(p);
  ok(W + ' form fields', ['Անուն *', 'Հեռախոսահամար *', 'Հասցե *', 'Տեսակ *', 'Արժեք, ֏ *', 'Կայանի նկարագիր', 'Այլ աշխատանքներ', 'Ես հիմա օբյեկտում եմ', 'Ընտրել տեղը քարտեզի վրա', 'Լուսանկարել', 'Ֆայլ', 'Ձայնային'].every((k) => t.replace(/\s+/g, ' ').includes(k)) && !/40\.18/.test(t), t.replace(/\n/g, ' | ').slice(0, 500));
  ok(W + ' send empty → asks for 5 fields', await clickText(p, 'Ուղարկել չափագրումը') && /Լրացրեք պարտադիր դաշտերը \| անունը, հեռախոսահամարը, հասցեն, տեսակը, արժեքը/.test(await alertT(p)), await alertT(p)); await press(p, 0);
  await fill(p, 'Հաճախորդի անուն, ազգանուն', 'Կարեն Պետրոսյան'); await fill(p, '0xx xx xx xx', '091 12 34 56'); await fill(p, 'քաղաք / գյուղ, փողոց, տուն', 'Աբովյան 5'); await fill(p, 'հզորություն, վահանակներ, ինվերտոր, տանիք…', '10 կՎտ'); await fill(p, 'օր.՝ մալուխի անցկացում, վահանակի փոխարինում', 'մալուխ');
  ok(W + ' pick type', await clickText(p, 'Արևային կայան'));
  await clickText(p, 'Ուղարկել չափագրումը'); ok(W + ' only price missing', /\| արժեքը$/.test(await alertT(p)), await alertT(p)); await press(p, 0);
  await fill(p, '0', '2500000');
  // «я сейчас на объекте» → карта на GPS, подтверждение
  ok(W + ' I am here', await clickText(p, 'Ես հիմա օբյեկտում եմ')); await p.waitForTimeout(500); t = await L.txt(p);
  ok(W + ' picker: title, gps step, confirm', /Որտե՞ղ է օբյեկտը/.test(t) && /ձեր հիմիկվա տեղում/.test(t) && /Հաստատել այս տեղը/.test(t) && await p.evaluate(() => /leaflet/.test(window.__WV.source.html) && /Օբյեկտն այստեղ է/.test(window.__WV.source.html)), t.replace(/\n/g, ' | ').slice(0, 200));
  await p.evaluate(() => window.__WV.onMessage({ nativeEvent: { data: JSON.stringify({ lat: 40.2, lng: 44.6 }) } })); await p.waitForTimeout(300); await p.screenshot({ path: `out/s08_${W}_map.png` });
  ok(W + ' confirm place', await clickText(p, 'Հաստատել այս տեղը')); t = await L.txt(p); ok(W + ' place set, mini map, change button', /Տեղը նշված է/.test(t) && /Փոխել տեղը/.test(t) && !/Ես հիմա օբյեկտում եմ/.test(t));
  // фото, файл, голосовое
  ok(W + ' camera opens', await clickText(p, 'Լուսանկարել')); await p.waitForTimeout(400);
  ok(W + ' shutter', await p.evaluate(() => { const e = [...document.querySelectorAll('[aria-label="Լուսանկարել"]')]; if (e.length < 2) return false; e[e.length - 1].click(); return true; })); await p.waitForTimeout(1200);
  const nPh = await p.evaluate(() => document.querySelectorAll('img[aria-label^="Լուսանկար"],img[alt^="Լուսանկար"]').length);
  ok(W + ' photo thumbnail', nPh >= 1 || /Հեռացնել լուսանկարը/.test(await p.evaluate(() => document.body.innerHTML)), nPh);
  ok(W + ' file picked', await clickText(p, 'Ֆայլ') && /Պայմանագիր\.pdf/.test(await L.txt(p)) && /20 KB/.test(await L.txt(p)));
  ok(W + ' start voice', await clickText(p, 'Ձայնային')); await p.waitForTimeout(1400); t = await L.txt(p); ok(W + ' recording bar', /Ձայնագրվում է/.test(t) && true, t.replace(/\n/g, ' | ').slice(-300));
  await clickText(p, 'Ուղարկել չափագրումը'); ok(W + ' cannot send while recording', /ավարտեք ձայնագրությունը/.test(await alertT(p)), await alertT(p)); await press(p, 0);
  ok(W + ' finish voice', await clickLabel(p, 'Ավարտել և կցել')); t = await L.txt(p); ok(W + ' voice bubble', /0:0[1-3]/.test(t) && await p.evaluate(() => !!document.querySelector('[aria-label="Լսել"]')), t.replace(/\n/g, ' | ').slice(-260));
  ok(W + ' form no overflow', (await L.overflow(p)).length === 0, JSON.stringify(await L.overflow(p)));
  await p.screenshot({ path: `out/s08_${W}_form.png`, fullPage: true });
  await p.evaluate(() => { window.__RPCLOG = []; const o = window.__RPCS.lead_add; window.__RPCS.lead_add = (a) => { window.__LEAD = a; return o ? o(a) : { id: 'x' }; }; });
  await clickText(p, 'Ուղարկել չափագրումը'); ok(W + ' confirm dialog', /Ուղարկե՞լ չափագրումը/.test(await alertT(p)) && /Արևային կայան · 2 500 000 ֏/.test(await alertT(p)), await alertT(p)); await press(p, 1); await p.waitForTimeout(900);
  const a = await p.evaluate(() => JSON.stringify(window.__LEAD || null));
  const A = JSON.parse(a) || {};
  ok(W + ' lead_add args', A.p_client === 'Կարեն Պետրոսյան' && A.p_price === 2500000 && A.p_lat === 40.2 && A.p_equipment === '10 կՎտ' && /Տեսակ: Արևային կայան\nԱյլ աշխատանքներ: մալուխ/.test(A.p_note) && (A.p_photos || []).length === 3 && A.p_photos.some((x) => x.name === 'Պայմանագիր.pdf') && A.p_photos.some((x) => /^Ձայնային.* 0:0\d\.m4a$/.test(x.name || '')), a);
  ok(W + ' no errors', p.errs.length === 0, p.errs.join('|'));
  await p.close();
 }
 { const p = await L.open(b, 390, 800, eval('(' + setup.toString().replace("const n = Date.now()", "window.__FUELGOT = 1000; const n = Date.now()") + ')')); const t = (await L.txt(p)).replace(/[  ]/g, ' ').replace(/\s+/g, ' ');
  ok('overspend shown', /Գերածախս − 2 000 ֏/.test(t) && /ծախսել եք ավելի/.test(t), t.slice(0, 300)); await p.close(); }
 console.log('FAILS', bad); await b.close(); process.exit(bad ? 1 : 0); })();
