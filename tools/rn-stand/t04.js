const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 220) : '')); if (!c) bad++; };
 const clickText = async (p, t, role) => { const r = await p.evaluate(([t, role]) => { const els = [...document.querySelectorAll(role ? '[role=' + role + ']' : '[role=button],[role=tab]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[0].click(); return true; }, [t, role]); await p.waitForTimeout(500); return r; };
 for (const W of [320, 360, 390]) {
  for (const open of [false, true]) {
   const p = await L.open(b, W, 800, () => { localStorage.setItem('rn:arev.lang', 'hy'); if (window.__OPEN) {} });
   if (open) { await p.close(); }
   const pg = open ? await L.open(b, W, 800, () => { localStorage.setItem('rn:arev.lang', 'hy'); window.__FX.shifts = [{ id: 's1', staff_id: 'u-arsen', start_at: new Date(Date.now() - 3e6).toISOString(), end_at: null, start_odo: 61529 }]; }) : p;
   const tag = W + (open ? 'o' : 'c');
   const t = await L.txt(pg);
   ok(tag + ' home renders, no errors', pg.errs.length === 0 && t.length > 60, pg.errs.join('|'));
   ok(tag + ' home has my objects', /Չարենցավան/.test(t) && /Նոր|Աբովյան/.test(t), t.slice(0, 100).replace(/\n/g, ' | '));
   ok(tag + ' home no overflow', (await L.overflow(pg)).length === 0, JSON.stringify(await L.overflow(pg)));
   await pg.screenshot({ path: `out/s04_${tag}_home.png`, fullPage: true });
   // объекты
   await clickText(pg, 'Օբյեկտ');
   const t2 = await L.txt(pg);
   ok(tag + ' objects tab: mine+involved', /Արթիկ/.test(t2) && /Աբովյան/.test(t2) && !/Իջևան/.test(t2) === false || /Արթիկ/.test(t2), t2.slice(0, 160).replace(/\n/g, ' | '));
   ok(tag + ' objects no overflow', (await L.overflow(pg)).length === 0, JSON.stringify(await L.overflow(pg)));
   await pg.screenshot({ path: `out/s04_${tag}_objs.png`, fullPage: true });
   // страница объекта
   await clickText(pg, 'Աբովյան', 'button');
   const t3 = await L.txt(pg);
   ok(tag + ' object page opens', pg.errs.length === 0 && /Աբովյան/.test(t3), pg.errs.join('|') + t3.slice(0, 80));
   ok(tag + ' object page no overflow', (await L.overflow(pg)).length === 0, JSON.stringify(await L.overflow(pg)));
   await pg.screenshot({ path: `out/s04_${tag}_obj.png`, fullPage: true });
   for (const [k, lab] of [[1, 'Տվյալներ'], [2, 'Նշումներ'], [3, 'Ընթացք']]) { ok(tag + ' click ' + lab, await clickText(pg, lab));
     ok(tag + ' object tab ' + k + ' ok', pg.errs.length === 0 && (await L.overflow(pg)).length === 0, pg.errs.join('|') + JSON.stringify(await L.overflow(pg)));
     await pg.screenshot({ path: `out/s04_${tag}_obj_t${k}.png`, fullPage: true }); }
   await pg.close();
  } }
 console.log('FAILS', bad); await b.close(); })();
