// Настоящая сборка и настоящая библиотека входа; сеть подменена: вход на «kassa» → переход в office/ → данные → выход.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http'); const R = path.join(__dirname, '../../../admin');
const T = { html: 'text/html', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2', css: 'text/css' };
const srv = http.createServer((q, r) => { let f = R + decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; try { const b = fs.readFileSync(f); r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain' }); r.end(b); } catch (e) { r.writeHead(404); r.end(); } }).listen(8124);
const U = '10000000-0000-4000-8000-000000000001', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = b64({ alg: 'HS256' }) + '.' + b64({ sub: U, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.x';
(async () => {
  const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'ПЛОХО ') + n + (c || x === undefined ? '' : ' · ' + String(x).slice(0, 500))); if (!c) bad++; };
  const run = async (staff) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.errs = []; p.rpc = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.route(/cdn\.jsdelivr\.net.*supabase/, (r) => r.fulfill({ body: fs.readFileSync(path.join(__dirname, '../node_modules/@supabase/supabase-js/dist/umd/supabase.js')), contentType: 'text/javascript' }));
    await p.route(/supabase\.co/, async (r) => { const q = r.request(), u = new URL(q.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h });
      let d = []; const one = /vnd\.pgrst\.object/.test(q.headers().accept || '');
      if (/\/token/.test(u.pathname)) d = { access_token: jwt, refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: U, email: '37499000000@staff.arevservice.app' } };
      else if (/\/rpc\//.test(u.pathname)) { p.rpc.push(u.pathname.split('/').pop()); d = /my_notices|my_tasks|exp_my2|get_pool/.test(u.pathname) ? [] : null; }
      else if (/\/staff$/.test(u.pathname)) d = [staff]; else if (/\/config$/.test(u.pathname)) d = [{ id: 1, office_phone: '+37410000000' }];
      if (one) d = Array.isArray(d) ? d[0] || null : d;
      return r.fulfill({ status: 200, headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify(d) }); });
    await p.goto('http://localhost:8124/kassa/'); await p.waitForTimeout(900); return p;
  };
  const S = { id: U, name: 'Անի Փորձյան', phone: '37499000000', status: 'approved', kind: 'office', is_cashier: false, web_access: true };
  const login = async (p) => { const I = p.locator('input:visible'); await I.nth(0).fill('099000000'); await I.nth(1).fill('123456'); await I.nth(1).press('Enter'); await p.waitForTimeout(300); if (await p.getByText(/^Մուտք$|^Мут$|^Войти$/).count()) await p.getByText(/^Մուտք$|^Войти$/).last().click().catch(() => {}); await p.waitForTimeout(3500); };
  let p = await run(S); await login(p); let t = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  ok('офисный: после входа — всё приложение', /\/kassa\/office\/$/.test(p.url()) && /Անի/.test(t) && /Օբյեկտներ/.test(t), p.url() + ' ' + t); ok('второй раз входить не нужно, уведомления спрашиваются', p.rpc.includes('my_notices'), p.rpc.join()); ok('без ошибок', !p.errs.length, p.errs.join(' | '));
  await p.getByText('Ելք', { exact: true }).click(); await p.waitForTimeout(2000); ok('выход возвращает на вход', /\/kassa\/$/.test(p.url()) && (await p.locator('input:visible').count()) >= 2, p.url());
  p = await run({ ...S, is_cashier: true }); await login(p); ok('кассир остаётся в кассе', /\/kassa\/$/.test(p.url()), p.url()); ok('касса без ошибок', !p.errs.length, p.errs.join(' | '));
  p = await run({ ...S, kind: 'field' }); await login(p); ok('полевой работник — на прежней странице', /\/kassa\/$/.test(p.url()), p.url());
  p = await run(S); await p.goto('http://localhost:8124/kassa/office/'); await p.waitForTimeout(1500); ok('без входа office/ отправляет на вход', /\/kassa\/$/.test(p.url()), p.url());
  console.log(bad ? 'ПЛОХО ' + bad : 'всё хорошо'); await b.close(); srv.close();
})();
