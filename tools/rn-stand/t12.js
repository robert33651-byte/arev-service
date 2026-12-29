// доли Arev / Energo под каждой общей суммой в приложении директора (запись 783)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); let bad = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? ' · ' + String(x).slice(0, 700) : '')); if (!c) bad++; };
 for (const W of [320, 390]) { const p = await b.newPage({ viewport: { width: W, height: 1250 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript({ content: fs.readFileSync(__dirname + '/fixtures.js', 'utf8') });
  await p.addInitScript(() => { localStorage.setItem('rn:arev.lang', 'hy'); const n = Date.now(), I = (d) => new Date(n - d * 864e5).toISOString(), F = window.__FX;
   F.cash_ledger = [{ id: 'c1', at: I(5), kind: 'topup', amount: 500000, firm: 'ae' }, { id: 'c2', at: I(1), kind: 'issue', amount: 18400, status: 'confirmed', firm: 'eb' }];
   F.cash_requests = [{ id: 'r4', status: 'approved', firm: 'ae', amount_approved: 30000, created_at: I(1) }, { id: 'r5', status: 'approved', firm: 'eb', amount_approved: 12000, created_at: I(1) }];
   F.cash_expected = [{ id: 'e1', status: 'open', kind: 'cash', amount: 400000, firm: 'ae', created_at: I(10) }, { id: 'e2', status: 'open', kind: 'cash', amount: 100000, firm: 'common', created_at: I(10) }, { id: 'e3', status: 'open', kind: 'bank', amount: 28480000, firm: 'eb', created_at: I(10) }];
   F.bank_accounts = [{ id: 'b1', name: 'Բանկ', balance: 900000, grp: 'arev', updated_at: I(1), active: true }, { id: 'b2', name: 'Բանկ 2', balance: 300000, grp: 'solar', updated_at: I(1), active: true }]; F.fixed_costs = [{ id: 'f1', name: 'Վարձ', amount: 100000, firm: 'ae', active: true }, { id: 'f2', name: 'Աշխ', amount: 8143000, firm: 'common', active: true }]; F.unplanned_costs = [{ id: 'u1', name: 'x', amount: 50000, firm: 'eb', state: 'open', created_at: I(2) }]; window.__RPCS.cash_balance = () => 439600; });
  await p.addInitScript(() => { window.__EXTRA = { dirApp: true }; });
  await p.goto('file:///home/claude/rn-stand/out/i5.html'); await p.waitForTimeout(1500); await p.screenshot({ path: `out/s12_${W}.png` });
  const t = (await p.evaluate(() => document.body.innerText)).replace(/\s*\n\s*/g, ' | '); ok(W + ' директор: Solar и подписи', /Սոլար Տեխնոլոջիս ՍՊԸ/.test(t) && /Արև Էներջի ՍՊԸ/.test(t)); ok(W + ' доли видны', (t.match(/Solar \|/g) || []).length >= 9, (t.match(/Solar \|/g) || []).length); if (W === 390) console.log(t.slice(0, 1700));
  ok(W + ' без сдвига и ошибок', (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && !errs.length, errs.join('|'));
  await p.evaluate(() => { const e = document.querySelector('[aria-label="Solar Technologies"]'); e && e.click(); }); await p.waitForTimeout(400); const u = (await p.evaluate(() => document.body.innerText)); ok(W + ' у выбранной компании долей нет', !/Energo\n/.test(u.replace('EnergoBuild', ''))); await p.close(); }
 console.log(bad ? 'FAIL ' + bad : 'всё хорошо'); await b.close(); })();
