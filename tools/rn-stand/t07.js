const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 260) : '')); if (!c) bad++; };
 const clickText = async (p, t) => { const r = await p.evaluate((t) => { const els = [...document.querySelectorAll('[role=button],[role=tab]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[els.length - 1].click(); return true; }, t); await p.waitForTimeout(500); return r; };
 const rpcs = (p, n) => p.evaluate((n) => window.__RPC.filter((x) => x.n === n).map((x) => x.a), n);
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: new Date(Date.now() - 3e6).toISOString(), end_at: null, start_odo: 1 }]; };
 const typeIn = (p, v, idx) => p.evaluate(([v, idx]) => { const i = [...document.querySelectorAll('input,textarea')][idx]; const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }, [v, idx]);
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, setup);
  await clickText(p, 'Աբովյան');
  let t = await L.txt(p);
  ok(W + ' todo: money section + existing request listed', /Գումարը օբյեկտի համար/.test(t) && /40[\s ]?000/.test(t) && /Նյութեր/.test(t), t.replace(/\n/g, ' | ').slice(0, 300));
  ok(W + ' qc card present', /Որակի և ծավալի ստուգում/.test(t));
  ok(W + ' no forbidden word', !/Կանխիկ/.test(t));
  await p.screenshot({ path: `out/s07_${W}_todo.png` });
  // запрос денег
  ok(W + ' open request sheet', await clickText(p, 'Խնդրել գումար')); t = await L.txt(p);
  ok(W + ' sheet shows 6 categories', ['Նյութեր', 'Մեքենամեխանիզմ', 'Շին. խումբ', 'Գործիք', 'Վառելիք', 'Այլ'].every((x) => t.includes(x)), t.slice(-300).replace(/\n/g, ' | '));
  ok(W + ' no pay-how before choosing machinery', !/Առձեռն/.test(t));
  await clickText(p, 'Մեքենամեխանիզմ'); t = await L.txt(p);
  ok(W + ' pay-how appears for machinery', /Առձեռն/.test(t) && /Փոխանցում/.test(t));
  await p.screenshot({ path: `out/s07_${W}_sheet.png` });
  // без суммы отправить нельзя
  const dis = await p.evaluate(() => { const e = [...document.querySelectorAll('[role=button]')].filter((x) => /Ուղարկել հայտը/.test(x.innerText)).pop(); return e ? (e.getAttribute('aria-disabled') || e.style.opacity) : 'none'; });
  ok(W + ' send disabled without amount', dis === 'true' || dis === '0.45', dis);
  const idxAmt = await p.evaluate(() => [...document.querySelectorAll('input,textarea')].findIndex((i) => /Գումար|֏/.test(i.getAttribute('aria-label') || i.placeholder || '')));
  await typeIn(p, '150 000 ֏', idxAmt); await p.waitForTimeout(200);
  await clickText(p, 'Փոխանցում'); await p.waitForTimeout(200);
  await clickText(p, 'Ուղարկել հայտը'); await p.waitForTimeout(900);
  const c = await rpcs(p, 'req_create_obj'); ok(W + ' req_create_obj args', c.length === 1 && c[0].p_cat === 'machinery' && c[0].p_amount === 150000 && c[0].p_how === 'transfer' && c[0].p_place === 'p1', JSON.stringify(c[0]));
  t = await L.txt(p); ok(W + ' new request in list (150 000, transfer)', /150[\s ]?000/.test(t) && /Փոխանցում/.test(t) && /Մեքենամեխանիզմ/.test(t), t.replace(/\n/g, ' | ').slice(0, 400));
  // категория без способа: способ уходит cash
  await clickText(p, 'Խնդրել գումար'); await clickText(p, 'Վառելիք');
  ok(W + ' no pay-how for fuel', !/Առձեռն/.test(await L.txt(p)));
  const idx2 = await p.evaluate(() => [...document.querySelectorAll('input,textarea')].findIndex((i) => /Գումար|֏/.test(i.getAttribute('aria-label') || i.placeholder || '')));
  await typeIn(p, '12000', idx2); await clickText(p, 'Ուղարկել հայտը'); await p.waitForTimeout(800);
  const c2 = (await rpcs(p, 'req_create_obj'))[1]; ok(W + ' fuel sent as cash', c2 && c2.p_cat === 'fuel' && c2.p_how === 'cash' && c2.p_amount === 12000, JSON.stringify(c2));
  // качество
  t = await L.txt(p);
  const disQ = await p.evaluate(() => { const e = [...document.querySelectorAll('[role=button]')].filter((x) => /Հաստատել որակը/.test(x.innerText)).pop(); return e ? (e.getAttribute('aria-disabled') || e.style.opacity) : 'none'; });
  ok(W + ' qc confirm disabled without material', disQ === 'true' || disQ === '0.45', disQ);
  await p.evaluate(() => { window.__PICK = [{ uri: 'file:///cache/akt.pdf', name: 'akt.pdf', mimeType: 'application/pdf', size: 20480 }]; });
  ok(W + ' qc file tap', await clickText(p, 'Ֆայլ')); await p.waitForTimeout(1000);
  const f = (await rpcs(p, 'place_msg_send')).find((x) => x.p_kind === 'file'); ok(W + ' qc file sent with tag qc', !!f && f.p_tag === 'qc', JSON.stringify(f));
  await p.waitForTimeout(500); // дождаться перезагрузки ленты
  await p.evaluate(() => { /* ускорить опрос */ });
  t = await L.txt(p); ok(W + ' qc shows attached count', /Կցված է: 1/.test(t), t.slice(0, 500).replace(/\n/g, ' | '));
  ok(W + ' qc photo via camera', await clickText(p, 'Լուսանկար')); await p.waitForTimeout(500);
  ok(W + ' camera opens', await p.evaluate(() => !!document.querySelector('[data-rn=Camera]')));
  await p.evaluate(() => [...document.querySelectorAll('[data-rn=Modal] [role=button]')][1].click()); await p.waitForTimeout(1200);
  const ph = (await rpcs(p, 'place_photo_add')).pop(); ok(W + ' qc photo tag qc with GPS', !!ph && ph.p_tag === 'qc' && ph.p_lat === 40.1811, JSON.stringify(ph));
  await p.screenshot({ path: `out/s07_${W}_qc.png` });
  ok(W + ' qc confirm', await clickText(p, 'Հաստատել որակը')); await p.waitForTimeout(900);
  ok(W + ' place_qc_ok called', (await rpcs(p, 'place_qc_ok')).length === 1);
  t = await L.txt(p); ok(W + ' qc done banner', /Որակը և ծավալը հաստատված են/.test(t), t.slice(0, 300).replace(/\n/g, ' | '));
  ok(W + ' no errors, no overflow', p.errs.length === 0 && (await L.overflow(p)).length === 0, p.errs.join('|') + JSON.stringify(await L.overflow(p)));
  await p.screenshot({ path: `out/s07_${W}_after.png` });
  // чужой объект: кнопки запроса нет
  await p.close();
  const q = await L.open(b, W, 800, setup); await q.evaluate(() => { window.__FX.places.forEach((x) => { if (x.id === 'p1') { x.holder_id = 'u-hayk'; x.holder_name = 'Հայկ'; } }); });
  await clickText(q, 'Օբյեկտներ'); await q.waitForTimeout(600);
  await q.close();
 }
 console.log('FAILS', bad); await b.close(); process.exit(bad ? 1 : 0); })();
