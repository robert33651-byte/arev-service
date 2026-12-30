// Новые 17 стадий Solar у работника: от новой заявки до архива, на настоящей (локальной) базе с 32v+32w. Сборка: build10.sh <mobile> out/app.js; база e2e: см. pg.js
const { chromium } = require('playwright'); const L = require('./lib'), PG = require('./pg');
const W = +process.argv[2] || 390, B1 = '00000000-0000-0000-0000-0000000000b1', B2 = B1.replace('b1', 'b2');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c || x === undefined ? '' : ' · ' + String(x).slice(0, 3000))); if (!c) bad++; };
 const open = async (uid) => { const p = await b.newPage({ viewport: { width: W, height: 844 } }); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await PG.attach(p, uid);
  await p.addInitScript({ content: require('fs').readFileSync('/home/claude/rn-stand/fixtures.js', 'utf8') });
  await p.addInitScript(([uid, T]) => { localStorage.setItem('rn:arev.lang', 'hy'); const me = window.__FX.staff[0]; window.__FX = JSON.parse(JSON.stringify(window.__FX).split('u-arsen').join(uid)); window.__UID = uid;
   const put = (T) => { Object.keys(T).forEach((k) => { window.__FX[k] = k === 'staff' ? T[k].map((s) => ({ ...me, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v != null)) })) : T[k]; }); }; put(T);
   for (const n of ['stage_card', 'step_set', 'step_del', 'stage_pass', 'place_people', 'lead_new_worker', 'lead_note', 'lead_form_set', 'lead_form_get', 'leads_board2', 'lead_view', 'place_pass', 'lead_doc_set', 'place_chain']) window.__RPCS[n] = async (a) => { const x = await window.__pg(n, a || {}); put(x.T); if (/_set|_pass|_del|_new/.test(n)) (window.CALLS = window.CALLS || []).push([n, a, x.r]); return x.r; }; }, [uid, PG.tables()]);
  await p.goto('file:///home/claude/rn-stand/out/index.html'); await p.waitForTimeout(1500); return p; };
 const lab = async (p, t, n = -1) => { const r = await p.evaluate(([t, n]) => { const V = [...document.querySelectorAll('[aria-label="' + t + '"]')].filter((e) => e.getBoundingClientRect().width); const e = V.at(n); if (!e) return false; e.click(); return true; }, [t, n]); await p.waitForTimeout(650); return r; };
 const tap = async (p, t) => { const r = await L.tap(p, t); await p.waitForTimeout(650); return r; }, tx = async (p) => (await L.txt(p)).replace(/\s+/g, ' ');
 const alertOk = tap, nav = async (p, l) => { await p.evaluate((l) => window.__NTAP({ notification: { request: { content: { data: { link: l } } } } }), l); await p.waitForTimeout(1100); };
 const pick = (p, name) => p.evaluate((name) => { window.__PICK = [{ uri: 'file:///x/' + name, name, mimeType: /pdf/.test(name) ? 'application/pdf' : 'image/jpeg', size: 9 }]; }, name);
 const file = async (p, what, name = 'f.pdf') => { await pick(p, name); const r = await lab(p, 'Ֆայլ: ' + what); await p.waitForTimeout(500); return r; };
 const shot = (p, n) => p.screenshot({ path: `out/s21_${W}_${n}.png` }), wide = async (p, n) => ok(n + ': без сдвига', !(await L.overflow(p)).length, (await L.overflow(p)).join(';'));
 const pass = async (p, who, btn = 'Փակել փուլը') => { await tap(p, btn); await lab(p, who); const r = await tap(p, btn); await p.waitForTimeout(900); return r; };
 let p = await open(B1), t;
 // 1. новая заявка
 await lab(p, 'Նոր'); t = await tx(p); if (!/Նոր հայտ/.test(t)) console.log(t.slice(0, 500)); await tap(p, 'Նոր հայտ'); await p.waitForTimeout(500);
 await p.fill('[aria-label="Անուն"]', 'Իվան Փորձյան'); await p.fill('[aria-label="Հեռախոսահամար"]', '091000000'); t = await tx(p); ok('до выбора компании про «откуда» не спрашивает', !/Որտեղի՞ց է հաճախորդը/.test(t));
 await lab(p, 'Solar Technologies'); t = await tx(p); ok('у Solar спрашивает, откуда пришёл', /Որտեղի՞ց է հաճախորդը/.test(t) && /Մնում է նշել.*որտեղից է հաճախորդը/.test(t), t); await wide(p, 'форма'); await p.fill('[aria-label="Հասցե"]', 'Աբովյան 5'); await lab(p, 'Ծանոթի միջոցով'); await shot(p, '1');
 await tap(p, 'Պահպանել հայտը'); await p.waitForTimeout(900); t = await tx(p); ok('сразу спрашивает, кто сделает замер', /Ո՞վ է չափագրելու/.test(t) && /Ես եմ շարունակելու/.test(t) && /Հայկուհի/.test(t), t); await shot(p, '2'); await lab(p, 'Ես եմ շարունակելու'); await tap(p, 'Փոխանցել չափագրման'); await p.waitForTimeout(1200);
 // 2. замер
 t = await tx(p); ok('клиент открыт на 2-й стадии', /2\/17 · Չափագրում/.test(t) && /Պակասում է՝ Չափագրման ձևաթուղթ/.test(t), t); await wide(p, 'клиент'); await shot(p, '3');
 const lid = PG.q('select id from leads'), st = (n) => { const r = PG.q('select coalesce((select stage from places limit 1),(select work_stage from leads limit 1))'); ok('в базе стадия ' + n, r === String(n + 19), r); };
 PG.rpc(B1, 'lead_form_set', { p_id: lid, p_form: { ph: 3, roofs: [{ l: '12', w: '7' }] } });
 await tap(p, 'Լրացնել'); t = await tx(p); ok('экран стадии: бланк есть, все 17 стадий внизу', /Հայտ № 1/i.test(t) && /Ծանոթի միջոցով/.test(t) && /17 100% ֆինանսավորում/.test(t), t); await wide(p, 'экран стадии'); await shot(p, '4');
 ok('завершить и оставить себе', await pass(p, 'Ես եմ շարունակելու')); st(3); t = await tx(p); ok('3-я открылась тут же', /3D պե՞տք է/.test(t) && /Հաճախորդի գինը|Գինը/.test(t), t);
 // 3. цена и 3D
 await lab(p, 'Պետք է'); t = await tx(p); ok('3D нужен → уведомление проектировщику', /Տեղյակ է պահվել՝ Հայկուհի/.test(t) && /3D-ի ֆայլը/.test(t), t); await file(p, '3D-ի ֆայլը', 'm.pdf');
 await p.fill('input[placeholder="0"]:visible', '900000'); await p.waitForTimeout(200); await tap(p, 'Պահպանել'); await p.waitForTimeout(500); await wide(p, '3-я'); await shot(p, '5'); await pass(p, 'Արսեն Փորձյան'); st(4); t = await tx(p); ok('передал другому — лист закрылся, у меня «у кого»', /4\/17/.test(t) && /Հիմա՝ Արսեն/.test(t) && !/3D պե՞տք է/.test(t), t);
 await tap(p, 'Բացել'); t = await tx(p); ok('чужая стадия: видно, но не завершить', /Փուլը փակում է նա/.test(t), t); await lab(p, '3. Գնառաջարկ և 3D մոդելավորում'); t = await tx(p); ok('история стадии по нажатию', /Վիգենը փակել է փուլը, փոխանցել է Արսենին/.test(t), t); ok('цена в стадиях не видна', !/900/.test(t)); await shot(p, '6'); ok('без ошибок', !p.errs.length, p.errs.join('|')); await p.close();
 // 4–6 у Арсена
 p = await open(B2); await nav(p, 'lead:' + lid); t = await tx(p); if (!/4\/17/.test(t)) { console.log('NAV', t.slice(0, 600)); }
 await tap(p, 'Լրացնել'); await lab(p, 'Վարկով'); await file(p, 'Պայմանագիրը կամ վարկի թուղթը'); await pass(p, 'Ես եմ շարունակելու'); st(5);
 await lab(p, 'Արդեն կա'); t = await tx(p); ok('ՏՊ уже есть → просит документ', /ՏՊ-ի թուղթը/.test(t)); await file(p, 'ՏՊ-ի թուղթը', 'tp.pdf'); await pass(p, 'Ես եմ շարունակելու'); st(6);
 await lab(p, 'Վարկը հաստատվել է'); await shot(p, '7'); t = await tx(p); ok('кнопка «сделать объектом»', /Դարձնել օբյեկտ/.test(t)); await pass(p, 'Ես եմ շարունակելու', 'Դարձնել օբյեկտ'); st(8); await p.waitForTimeout(900); t = await tx(p); ok('открылся объект на 8-й', /8\/17 · Նախնական այց/.test(t), t); await wide(p, 'объект'); await shot(p, '8');
 await tap(p, 'Լրացնել'); await lab(p, 'Խմբով'); await lab(p, 'Լուսանկարել: Այցի լուսանկարը'); await p.waitForTimeout(600); await p.mouse.click(W / 2, 782); await p.waitForTimeout(1300); await shot(p, '9'); await pass(p, 'Ես եմ շարունակելու'); st(9);
 await lab(p, 'Պետք չէ'); await pass(p, 'Ես եմ շարունակելու'); st(10); await p.locator('textarea:visible').first().fill('30 պանել'); await p.waitForTimeout(200); await tap(p, 'Պահպանել'); await p.waitForTimeout(400); t = await tx(p); await pass(p, 'Ես եմ շարունակելու'); st(12); ok('11-я пропущена: ՏՊ был на 5-й', true);
 await file(p, 'Պանելի պիտակը (լուսանկար)', 'l.jpg'); await shot(p, '10'); await pass(p, 'Ես եմ շարունակելու'); st(13); await file(p, 'Աշխատանքի լուսանկարը', 'a.jpg') || await file(p, 'Աշխատանքի լուսանկար', 'a.jpg'); await pass(p, 'Ես եմ շարունակելու'); st(14); await file(p, 'Ստուգման լուսանկարը', 'b.jpg'); await pass(p, 'Ես եմ շարունակելու'); st(15);
 await lab(p, 'Երկուսի'); await file(p, 'ՀԷՑ-ի փաստաթղթերը'); t = await tx(p); ok('ещё нужен банк', /Պակասում է՝ Բանկի փաստաթղթերը/.test(t), t); await shot(p, '11'); await file(p, 'Բանկի փաստաթղթերը'); await pass(p, 'Ես եմ շարունակելու'); st(16);
 for (const [l, v] of [['Ինվերտորի լոգինը', 'solar-1'], ['Ինվերտորի գաղտնաբառը', 'Abc 12']]) { await p.fill('[aria-label="' + l + '"]:visible', v); await p.waitForTimeout(150); await tap(p, 'Պահպանել'); await p.waitForTimeout(400); }
 await file(p, 'Ինվերտորի լուսանկարը', 'i.jpg'); await file(p, 'MPPT-ի string-երի լուսանկարը', 'm.jpg'); await file(p, 'Պատրաստի աշխատանքի լուսանկարը', 'z.jpg'); await wide(p, '16-я'); await shot(p, '12'); await pass(p, 'Ես եմ շարունակելու'); st(17);
 t = await tx(p); ok('деньги ещё не получены — не закрыть', /Հաճախորդը դեռ պարտք ունի/.test(t), t); await shot(p, '13'); PG.q("update cash_expected set status='received'"); await lab(p, 'Փակել'); await nav(p, 'place:' + PG.q('select id from places')); await tap(p, 'Լրացնել') || await tap(p, 'Ավարտել'); t = await tx(p); ok('деньги получены', /Հաճախորդը պարտք չունի/.test(t), t); await tap(p, 'Ավարտել աշխատանքը'); await tap(p, 'Ավարտել աշխատանքը'); await p.waitForTimeout(900);
 ok('объект завершён', PG.q('select stage_done from places') === 't'); ok('без ошибок', !p.errs.length, p.errs.join('|')); await shot(p, '14');
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
