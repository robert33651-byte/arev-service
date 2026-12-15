const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 240) : '')); if (!c) bad++; };
 const clickText = async (p, t) => { const r = await p.evaluate((t) => { const els = [...document.querySelectorAll('[role=button],[role=tab]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[els.length - 1].click(); return true; }, t); await p.waitForTimeout(500); return r; };
 const clickLabel = async (p, l) => { const r = await p.evaluate((l) => { const e = document.querySelector('[aria-label="' + l + '"]'); if (!e) return false; e.click(); return true; }, l); await p.waitForTimeout(500); return r; };
 const rpcs = (p, n) => p.evaluate((n) => window.__RPC.filter((x) => x.n === n).map((x) => x.a), n);
 const setup = () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: new Date(Date.now() - 3e6).toISOString(), end_at: null, start_odo: 1 }]; };
 for (const W of [320, 390]) {
  const p = await L.open(b, W, 800, setup);
  await clickText(p, 'Աբովյան'); await clickText(p, 'Նշումներ');
  let t = await L.txt(p);
  ok(W + ' feed shows cashier text + system line', /Գնացեք վաղը առավոտյան/.test(t) && /Փոխանցվել է/.test(t), t.slice(0, 160).replace(/\n/g, ' | '));
  ok(W + ' composer visible for holder', await p.evaluate(() => !!document.querySelector('textarea,input')));
  ok(W + ' place_seen called', (await rpcs(p, 'place_seen')).length > 0);
  // текст
  await p.evaluate(() => { const i = document.querySelector('textarea,input'); const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, 'Տեղադրումը ավարտված է'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(300);
  ok(W + ' send button appears', await clickLabel(p, 'Ուղարկել'));
  await p.waitForTimeout(600);
  let c = await rpcs(p, 'place_msg_send'); ok(W + ' text sent once with client id', c.length === 1 && c[0].p_kind === 'text' && /^[0-9a-f-]{36}$/.test(c[0].p_client) && c[0].p_body === 'Տեղադրումը ավարտված է', JSON.stringify(c[0]));
  t = await L.txt(p); ok(W + ' text shown in feed', /Տեղադրումը ավարտված է/.test(t));
  await p.screenshot({ path: `out/s06_${W}_feed.png` });
  // без сети
  await p.evaluate(() => { window.__OFFLINE = true; const i = document.querySelector('textarea,input'); const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, 'Առանց ինտերնետ'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(300); await clickLabel(p, 'Ուղարկել'); await p.waitForTimeout(800);
  t = await L.txt(p); ok(W + ' offline: message waits (pending)', /Առանց ինտերնետ/.test(t) && /Սպասում է կապի/.test(t), t.slice(-160).replace(/\n/g, ' | '));
  await p.screenshot({ path: `out/s06_${W}_offline.png` });
  await p.evaluate(() => { window.__OFFLINE = false; (window.__NET || []).forEach((f) => f({ isConnected: true })); }); await p.waitForTimeout(1500);
  c = await rpcs(p, 'place_msg_send'); const off = c.filter((x) => x.p_body === 'Առանց ինտերնետ');
  const srv = await p.evaluate(() => window.__FX.place_msgs.filter((m) => m.body === 'Առանց ինտերնետ').length);
  ok(W + ' back online: delivered exactly once', srv === 1 && off.length >= 1 && new Set(off.map((x) => x.p_client)).size === 1, 'srv=' + srv + ' calls=' + off.length);
  t = await L.txt(p); ok(W + ' pending label gone', !/Սպասում է կապի/.test(t));
  // файл
  await p.evaluate(() => { window.__PICK = [{ uri: 'file:///cache/akt.pdf', name: 'akt.pdf', mimeType: 'application/pdf', size: 20480 }]; });
  await clickLabel(p, 'Ֆայլ հեռախոսից'); await p.waitForTimeout(900);
  c = await rpcs(p, 'place_msg_send'); const fl = c.find((x) => x.p_kind === 'file'); ok(W + ' file sent', !!fl && /^u-arsen\/pm-/.test(fl.p_path) && fl.p_name === 'akt.pdf', JSON.stringify(fl));
  t = await L.txt(p); ok(W + ' file shown', /akt\.pdf/.test(t));
  // голос
  await clickLabel(p, 'Ձայնային հաղորդագրություն'); await p.waitForTimeout(1400);
  t = await L.txt(p); ok(W + ' recording indicator', /Ձայնագրում/.test(t), t.slice(-80).replace(/\n/g, ' | '));
  await clickLabel(p, 'Ուղարկել'); await p.waitForTimeout(900);
  c = await rpcs(p, 'place_msg_send'); const vo = c.find((x) => x.p_kind === 'voice'); ok(W + ' voice sent with duration', !!vo && vo.p_dur >= 1 && /\.m4a$/.test(vo.p_path), JSON.stringify(vo));
  // фото через камеру
  await clickLabel(p, 'Լուսանկարել'); await p.waitForTimeout(500);
  ok(W + ' camera opens', await p.evaluate(() => !!document.querySelector('[data-rn=Camera]')));
  await p.evaluate(() => [...document.querySelectorAll('[data-rn=Modal] [role=button]')][1].click()); await p.waitForTimeout(1200);
  const ph = (await rpcs(p, 'place_photo_add'))[0]; ok(W + ' photo sent with GPS and stage tag', !!ph && ph.p_tag === 'stage' && ph.p_lat === 40.1811 && ph.p_mocked === false && /^u-arsen\/pm-/.test(ph.p_path), JSON.stringify(ph));
  ok(W + ' no errors, no overflow', p.errs.length === 0 && (await L.overflow(p)).length === 0, p.errs.join('|') + JSON.stringify(await L.overflow(p)));
  await p.screenshot({ path: `out/s06_${W}_feed2.png` });
  // передача
  await clickText(p, 'Անելիք'); await p.waitForTimeout(500);
  t = await L.txt(p); ok(W + ' todo: photo present, pass button enabled', /փուլի լուսանկարը կա/.test(t), t.slice(0, 200).replace(/\n/g, ' | '));
  await p.screenshot({ path: `out/s06_${W}_todo.png` });
  ok(W + ' pass opens sheet', await clickText(p, 'Փոխանցել հաջորդին')); t = await L.txt(p);
  ok(W + ' sheet lists colleagues (not me)', /Հայկ Սարգսյան/.test(t) && /Վիգեն/.test(t) && !/Ո՞ւմ փոխանցել[\s\S]*Արսեն Ղազարյան[\s\S]*Հայկ/.test(t), t.slice(-300).replace(/\n/g, ' | '));
  await p.screenshot({ path: `out/s06_${W}_pass.png` });
  await clickText(p, 'Հայկ Սարգսյան'); await p.waitForTimeout(300);
  const btns = await p.evaluate(() => [...document.querySelectorAll('[role=button]')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter((x) => /Փոխանցել հաջորդին/.test(x)));
  await p.evaluate(() => { const bs = [...document.querySelectorAll('[role=button]')].filter((e) => /Փոխանցել հաջորդին/.test(e.innerText)); bs[bs.length - 1].click(); }); await p.waitForTimeout(900);
  const pa = (await rpcs(p, 'place_pass'))[0]; ok(W + ' place_pass called for Hayk', !!pa && pa.p_to === 'u-hayk' && pa.p_place === 'p1', JSON.stringify(pa));
  t = await L.txt(p); ok(W + ' back to objects; p1 now view-only', /Օբյեկտներ/.test(t) && p.errs.length === 0, t.slice(0, 120).replace(/\n/g, ' | '));
  await p.close();
  // чужой объект: писать нельзя
  const q = await L.open(b, W, 800, setup);
  await clickText(q, 'Օբյեկտներ'); await clickText(q, 'Արթիկ'); await clickText(q, 'Նշումներ'); t = await L.txt(q);
  ok(W + ' not holder: no composer, hint shown', !(await q.evaluate(() => !!document.querySelector('textarea,input'))) && /Գրել կարող է միայն/.test(t) && /Դուք միայն դիտում եք/.test(t), t.slice(0, 160).replace(/\n/g, ' | '));
  await q.screenshot({ path: `out/s06_${W}_viewonly.png` });
  await q.close();
  // без фото: кнопка передачи отключена
  const r = await L.open(b, W, 800, () => { setup(); window.__FX.places.find((x) => x.id === 'p5').stage = 3; });
  await clickText(r, 'Չարենցավան'); t = await L.txt(r);
  ok(W + ' no photo: hint, no pass call on tap', /պարտադիր է փոխանցելուց առաջ/.test(t) && /Կոճակը կակտիվանա/.test(t));
  await clickText(r, 'Փոխանցել հաջորդին'); await r.waitForTimeout(300);
  ok(W + ' disabled pass button does nothing', (await rpcs(r, 'place_pass')).length === 0 && !/Ո՞ւմ փոխանցել/.test(await L.txt(r)));
  await r.close(); }
 console.log('FAILS', bad); await b.close(); })();
