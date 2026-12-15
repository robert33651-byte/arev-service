const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + x : '')); if (!c) bad++; };
 const p = await L.open(b, 390, 780, () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__RPCS = window.__RPCS || {}; window.__RPCS.my_vehicles = () => []; window.__RPCS.start_shift = (a) => { window.__FX.shifts.push({ id: 'sh1', staff_id: 'u-arsen', start_at: new Date().toISOString(), end_at: null, start_odo: a.p_odo }); return { ok: true }; }; });
 await L.tap(p, 'Աշխատանքային օրվա սկիզբ');
 // 1) без фото и показаний — ошибка-окошко
 await L.tap(p, 'Աշխատանքային օրվա սկիզբ'); let a = await p.evaluate(() => window.__ALERT && window.__ALERT.title); ok('start without photo → alert', !!a, a);
 await p.evaluate(() => window.__alertPress(0)); await p.waitForTimeout(200);
 // 2) фото через камеру
 await L.tap(p, 'Լուսանկարել օդոմետրը'); await p.waitForTimeout(400);
 ok('camera sheet shown', await p.evaluate(() => !!document.querySelector('[data-rn=Camera]')));
 await p.screenshot({ path: '/home/claude/rn-stand/out/s03_cam.png' });
 const btns = await p.evaluate(() => [...document.querySelectorAll('[data-rn=Modal] [role=button]')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
 console.log('modal buttons', JSON.stringify(btns));
 await p.evaluate(() => [...document.querySelectorAll('[data-rn=Modal] [role=button]')][1].click()); await p.waitForTimeout(700);
 ok('photo uploaded to storage', await p.evaluate(() => (window.__UP||[]).length===1 && /^u-arsen\/odo-start-/.test(window.__UP[0].p)), await p.evaluate(()=>JSON.stringify(window.__UP)));
 await p.evaluate(() => { const i=document.querySelector('input'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,'12345'); i.dispatchEvent(new Event('input',{bubbles:true})); }); await p.waitForTimeout(200);
 await L.tap(p, 'Աշխատանքային օրվա սկիզբ'); await p.waitForTimeout(900);
 const r = await p.evaluate(() => window.__RPC.filter(x=>x.n==='start_shift').pop()); ok('start_shift called with odo', r && String(r.a.p_odo)==='12345', JSON.stringify(r&&r.a));
 await p.screenshot({ path: '/home/claude/rn-stand/out/s03_after.png' }); console.log(await L.txt(p).then(t=>t.slice(0,200).replace(/\n/g,' | ')));
 await p.close(); console.log('FAILS', bad); await b.close(); })();
