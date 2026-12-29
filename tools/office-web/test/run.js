// Проверка рабочего места офиса на выдуманных данных: node test/run.js [папка_снимков]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http'), { execSync } = require('child_process');
const D = path.join(__dirname, '..'), RN = path.join(D, '../rn-stand'), SITE = '/tmp/ow', SH = process.argv[2] || '/tmp/ow_shots';
fs.mkdirSync(SH, { recursive: true }); fs.mkdirSync(SITE + '/kassa/office', { recursive: true }); fs.mkdirSync(SITE + '/icons', { recursive: true });
execSync('node build.mjs --fake ' + SITE + '/kassa/office', { cwd: D, env: { ...process.env, FAKE: path.join(RN, 'shim/supabase.js') }, stdio: 'pipe' });
fs.writeFileSync(SITE + '/config.js', 'window.AREV_CONFIG={}'); fs.writeFileSync(SITE + '/kassa/index.html', 'KASSA'); fs.copyFileSync(path.join(D, '../../admin/icons/arev-energy.png'), SITE + '/icons/arev-energy.png');
const T = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', css: 'text/css' };
const srv = http.createServer((q, r) => { let f = SITE + decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; try { const b = fs.readFileSync(f); r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain' }); r.end(b); } catch (e) { r.writeHead(404); r.end(); } }).listen(8123);
const fx = fs.readFileSync(RN + '/fixtures.js', 'utf8');
const setup = () => {
  const F = window.__FX; window.__UID = 'u-ani'; const now = new Date().toISOString();
  F.staff = [{ id: 'u-ani', name: 'Անի Փորձյան', phone: '37499333444', status: 'approved', kind: 'office', is_cashier: false, web_access: true, device_id: null }];
  F.shifts = [{ id: 's1', staff_id: 'u-ani', start_at: now, end_at: null }];
  Object.assign(F.places[0], { firm: 'ae', stage: 1, stage_at: now, holder_id: 'u-ani', holder_name: 'Անի Փորձյան', client_name: 'Իվան Փորձյան' });
  (F.stage_defs || []).forEach((d) => { if (d.firm === 'ae' && d.idx === 1) d.role = 'design'; });
  window.CALLS = []; const log = (n) => { const o = window.__RPCS[n]; window.__RPCS[n] = (a) => { window.CALLS.push([n, a]); return o ? o(a) : { ok: true }; }; };
  F.place_msgs = [{ id: '11111111-aaaa-4aaa-8aaa-000000000001', place_id: 'p1', staff_id: 'u-vig', by_name: 'Վիգեն Փորձյան', role: 'worker', kind: 'text', body: 'Չափերը կցել եմ, տանիքը 9 մետր է', at: now, stage: 1 },
    { id: '11111111-aaaa-4aaa-8aaa-000000000002', place_id: 'p1', staff_id: 'u-vig', by_name: 'Վիգեն Փորձյան', role: 'worker', kind: 'photo', path: 'u-vig/a.jpg', at: now, stage: 0 }];
  window.__RPCS.place_people = () => [{ id: 'u-ars', name: 'Արսեն Փորձյան' }, { id: 'u-vig', name: 'Վիգեն Փորձյան' }];
  window.__RPCS.place_msg_send = (a) => { const m = { id: a.p_client, client_id: a.p_client, place_id: a.p_place, staff_id: 'u-ani', by_name: 'Անի Փորձյան', role: 'worker', kind: a.p_kind, body: a.p_body, path: a.p_path, fname: a.p_name, size_b: a.p_size, tag: a.p_tag, at: new Date().toISOString(), stage: 1 }; F.place_msgs.push(m); return m; };
  window.NOTES = [{ id: 5, at: now, title: 'Օբյեկտը փոխանցվել է ձեզ', body: 'Աբովյան 12', link: 'place:p1', task_id: null }];
  window.__RPCS.my_notices = (a) => window.NOTES.filter((n) => a.p_after == null || n.id > a.p_after);
  ['place_msg_send', 'place_pass', 'web_shift', 'place_msg_reply'].forEach(log);
};
(async () => {
  const b = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'ПЛОХО ') + n + (c || x === undefined ? '' : ' · ' + String(x).slice(0, 400))); if (!c) bad++; };
  const open = async (W, H, more) => { const c = await b.newContext({ viewport: { width: W, height: H } }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
    await p.addInitScript({ content: fx }); await p.addInitScript(setup); if (more) await p.addInitScript(more); await p.goto('http://localhost:8123/kassa/office/'); await p.waitForTimeout(1500); return p; };
  const txt = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  // настоящее нажатие мышью: по надписи, а если её нет — по подписи для чтения вслух
  const tap = async (p, re) => { const R = new RegExp(re); let l = p.getByText(R).locator('visible=true'); if (!(await l.count())) l = p.getByLabel(R).locator('visible=true'); const n = await l.count(); if (n) await l.last().click({ timeout: 5000 }).catch((e) => console.log('   не нажалось', re, String(e).slice(0, 900))); await p.waitForTimeout(700); return n; };
  const over = (p) => p.evaluate(() => [...document.querySelectorAll('#root *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; }).length);
  const shot = (p, n) => p.screenshot({ path: SH + '/' + n + '.png' });
  for (const [W, H] of [[1440, 900], [1100, 760], [390, 800]]) {
    const p = await open(W, H); let t = await txt(p); const w = W + ' ';
    ok(w + 'главная открылась', /Անի/.test(t), t); await shot(p, W + '_home');
    await tap(p, 'Օբյեկտներ$'); t = await txt(p); ok(w + 'список объектов', /Իվան Փորձյան/.test(t), t); await shot(p, W + '_objects');
    await p.getByText('Իվան Փորձյան').first().click(); await p.waitForTimeout(900); t = await txt(p); ok(w + 'объект с лентой', /տանիքը 9 մետր/.test(t), t); await shot(p, W + '_obj');
    // сообщение по Enter
    const ta = p.locator('textarea').last(); await ta.fill('Սկսում եմ նախագիծը'); await ta.press('Enter'); await p.waitForTimeout(700);
    let c = await p.evaluate(() => window.CALLS); ok(w + 'Enter отправляет, устройство web', c.some((x) => x[0] === 'place_msg_send' && x[1].p_body === 'Սկսում եմ նախագիծը' && x[1].p_device === 'web'), JSON.stringify(c));
    // перетащить файл в ленту
    await p.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['x'.repeat(2000)], 'Սխեմա.dwg', { type: 'application/acad' })); for (const e of ['dragenter', 'dragover', 'drop']) window.dispatchEvent(new DragEvent(e, { dataTransfer: d, bubbles: true, cancelable: true })); });
    await p.waitForTimeout(900); c = await p.evaluate(() => window.CALLS); ok(w + 'файл перетаскиванием', c.some((x) => x[0] === 'place_msg_send' && x[1].p_name === 'Սխեմա.dwg' && x[1].p_tag == null), JSON.stringify(c));
    ok(w + 'файл виден в ленте', /Սխեմա\.dwg/.test(await txt(p)));
    // этап: приложить чертёж и передать
    const h = await tap(p, 'Ավարտել'); await p.waitForTimeout(500); t = await txt(p); await shot(p, W + '_stage'); ok(w + 'окно этапа', h > 0 && /նախագծի ֆայլ|Նախագծի ֆայլ|Կցել/.test(t), t);
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), p.getByText('Կցել նախագծի ֆայլը').last().click()]);
    if (fc) { await fc.setFiles({ name: 'Նախագիծ.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }); await p.waitForTimeout(1200); }
    c = await p.evaluate(() => window.CALLS); ok(w + 'чертёж приложен как файл этапа', c.some((x) => x[0] === 'place_msg_send' && x[1].p_name === 'Նախագիծ.pdf' && x[1].p_tag === 'stage'), JSON.stringify(c.map((x) => x[1].p_name)) + (fc ? '' : ' нет окна файла'));
    await tap(p, 'Փոխանցել հաջորդին'); await shot(p, W + '_pass'); await tap(p, 'Արսեն'); await shot(p, W + '_pass2'); await tap(p, 'Փոխանցել'); await p.waitForTimeout(600);
    c = await p.evaluate(() => window.CALLS); ok(w + 'этап передан', c.some((x) => x[0] === 'place_pass' && x[1].p_to === 'u-ars' && x[1].p_device === 'web'), JSON.stringify(c.slice(-2)) + (await txt(p)));
    ok(w + 'без сдвига', !(await over(p)), await over(p));
    ok(w + 'без ошибок', !p.errs.filter((e) => !/ERR_|404|useNativeDriver/.test(e)).length, p.errs.join(' | '));
    if (W === 1440) {
      const q = await open(W, H); await q.evaluate(() => window.NOTES.push({ id: 6, at: new Date().toISOString(), title: 'Նոր առաջադրանք', body: 'Պատրաստել գծագիր', link: 'place:p1', task_id: null }));
      await tap(q, '^Ծանուցումներ$'); t = await txt(q); ok('уведомления открываются', /փոխանցվել է ձեզ/.test(t), t); await shot(q, 'bell'); await tap(q, 'փոխանցվել է ձեզ'); t = await txt(q); ok('нажатие открывает объект', /տանիքը 9 մետր/.test(t), t);
      await q.waitForTimeout(31000); t = await txt(q); ok('новое уведомление всплывает само', /Պատրաստել գծագիր/.test(t), t); await shot(q, 'toast');
      await tap(q, 'Նոր$'); await shot(q, 'plus'); t = await txt(q); ok('меню «Նոր»', /հայտ/i.test(t), t); await q.keyboard.press('Escape'); await q.waitForTimeout(400);
      await tap(q, 'Առաջադրանքներ'); await shot(q, 'tasks'); await tap(q, 'Պրոֆիլ'); await shot(q, 'profile'); await tap(q, 'Այսօր'); await tap(q, 'օրվա ավարտ'); await shot(q, 'shift'); await tap(q, 'օրվա ավարտ');
      c = await q.evaluate(() => window.CALLS); ok('день закончен с компьютера', c.some((x) => x[0] === 'web_shift' && x[1].p_action === 'out'), JSON.stringify(c)); ok('без ошибок', !q.errs.filter((e) => !/ERR_|404/.test(e)).length, q.errs.join(' | '));
    }
    await p.context().close();
  }
  { // ответ мышью, просмотр фото, «назад» браузера, камера, голосовое, скачивание чертежа
    const q = await open(1440, 900, () => { window.__FX.place_msgs.push({ id: '11111111-aaaa-4aaa-8aaa-000000000003', place_id: 'p1', staff_id: 'u-vig', by_name: 'Վիգեն Փորձյան', role: 'worker', kind: 'file', path: 'u-vig/b.dwg', fname: 'Տանիք.dwg', at: new Date().toISOString(), stage: 0 }); });
    await tap(q, '^Օբյեկտներ$'); await tap(q, 'Իվան Փորձյան');
    await q.getByText('տանիքը 9 մետր է').last().hover(); await q.locator('.wrb').first().click(); await q.locator('textarea').last().fill('Լավ'); await q.getByText('տանիքը 9 մետր է').last().hover(); await q.waitForTimeout(200); await shot(q, 'reply'); await q.locator('textarea').last().press('Enter'); await q.waitForTimeout(800);
    let c = await q.evaluate(() => window.CALLS); ok('ответ на сообщение мышью', c.some((x) => x[0] === 'place_msg_reply' && x[1].p_to === '11111111-aaaa-4aaa-8aaa-000000000001'), JSON.stringify(c));
    const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 6000 }).catch(() => null), q.getByText('Տանիք.dwg').last().click({ force: true })]); ok('чертёж скачивается под своим именем', dl && dl.suggestedFilename() === 'Տանիք.dwg', dl && dl.suggestedFilename());
    { const b0 = await q.getByText('Տանիք.dwg').last().boundingBox(); await q.mouse.click(b0.x + 20, b0.y - 150); } await q.waitForTimeout(900); let g = await q.locator('.gal').count(); ok('фото открывается', g === 1); await shot(q, 'gallery'); await q.keyboard.press('Escape'); await q.waitForTimeout(500); ok('Esc закрывает фото', (await q.locator('.gal').count()) === 0);
    await q.getByLabel('Լուսանկարել').last().click(); await q.waitForTimeout(1500); await shot(q, 'camera'); await q.getByLabel('Լուսանկարել').last().click(); await q.waitForTimeout(2500);
    c = await q.evaluate(() => (window.__RPC || []).filter((x) => x.n === 'place_photo_add')); ok('снимок камерой уходит без места', c.length === 1 && c[0].a.p_device === 'web' && c[0].a.p_lat == null, JSON.stringify(c) + (await txt(q)).slice(-300));
    await q.getByLabel('Ձայնային').last().click().catch(() => {}); await q.waitForTimeout(2600); await shot(q, 'voice'); await q.getByLabel('Ուղարկել').last().click().catch(() => {}); await q.waitForTimeout(1500);
    c = await q.evaluate(() => window.CALLS); ok('голосовое записано', c.some((x) => x[0] === 'place_msg_send' && x[1].p_kind === 'voice' && x[1].p_dur >= 1), JSON.stringify(c.slice(-1)));
    await q.goBack().catch(() => {}); await q.waitForTimeout(700); ok('«назад» браузера выходит из объекта, а не со страницы', /office/.test(q.url()) && /Ընտրեք օբյեկտը/.test(await txt(q)), q.url());
    await tap(q, '^Հաճախորդներ$'); await shot(q, 'clients'); await tap(q, 'Նոր$'); await tap(q, 'Նոր հայտ'); await shot(q, 'newlead'); await tap(q, '^Առաջադրանքներ$'); await shot(q, 'tasks2');
    ok('без ошибок в этих экранах', !q.errs.filter((e) => !/ERR_|404/.test(e)).length, q.errs.join(' | ')); await q.context().close();
  }
  { // карта: рамка без доступа к входу, точка ставится, адрес отдаётся; PDF открывается на всю ширину
    const q = await open(1440, 900); const refs = [];
    const ext = []; await q.route(/unpkg|cdnjs/, (r) => { ext.push(r.request().url()); r.abort(); });
    await q.route(/tile\.openstreetmap/, async (r) => { refs.push((await r.request().allHeaders()).referer || ''); r.fulfill({ body: fs.readFileSync(SITE + '/icons/arev-energy.png'), contentType: 'image/png' }); });
    await tap(q, 'Նոր$'); await tap(q, 'Նոր հայտ'); await shot(q, 'newlead'); const m = await tap(q, 'քարտեզ|Քարտեզ'); await q.waitForTimeout(2500); await shot(q, 'map');
    ok('карта открылась и просит плитки', m > 0 && refs.length > 3, m + ' ' + refs.length); ok('карта представляется сайтом (иначе плитки не отдадут)', refs.length && /localhost/.test(refs[0]), refs[0]);
    ok('чужих скриптов нет', !ext.length, ext.join());
    { const fr = q.frames().find((f) => f !== q.mainFrame()); await fr.locator('#m').click({ position: { x: 300, y: 300 } }); await q.waitForTimeout(400); await tap(q, 'Հաստատել այս տեղը'); await shot(q, 'map2'); ok('точка с карты попала в форму', /40\.|Տեղը նշված|Փոխել/.test(await txt(q)), (await txt(q)).slice(0, 700)); }
    ok('карта без ошибок', !q.errs.filter((e) => !/ERR_|404/.test(e)).length, q.errs.join(' | ')); await q.context().close();
  }
  for (const [n, f] of [['полевой', () => { window.__FX.staff[0].kind = 'field'; }], ['кассир', () => { window.__FX.staff[0].is_cashier = true; }], ['без разрешения', () => { window.__FX.staff[0].web_access = false; }], ['без входа', () => { window.__NOSESSION = true; }]]) { const p = await open(1200, 800, f); ok(n + ' — на прежнюю страницу', /\/kassa\/$/.test(p.url()), p.url()); await p.context().close(); }
  console.log(bad ? 'ПЛОХО ' + bad : 'всё хорошо'); await b.close(); srv.close();
})();
