const { chromium } = require('playwright'); const fs = require('fs');
exports.open = async (b, W, H, setup) => {
  const p = await b.newPage({ viewport: { width: W, height: H || 800 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.addInitScript({ content: fs.readFileSync('/home/claude/rn-stand/fixtures.js', 'utf8') });
  if (setup) await p.addInitScript(setup);
  await p.goto('file:///home/claude/rn-stand/out/index.html'); await p.waitForTimeout(1200); p.errs = errs; return p;
};
exports.txt = (p) => p.evaluate(() => document.body.innerText);
exports.tap = async (p, text) => { const ok = await p.evaluate((t) => { const els = [...document.querySelectorAll('[role=button]')].filter((e) => e.innerText && e.innerText.replace(/\s+/g, ' ').includes(t)); if (!els.length) return false; els[els.length - 1].click(); return true; }, text); await p.waitForTimeout(350); return ok; };
exports.overflow = (p) => p.evaluate(() => { const w = innerWidth; return [...document.querySelectorAll('#root *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1); }).slice(0, 5).map((e) => e.tagName + ' ' + (e.innerText || '').slice(0, 24).replace(/\n/g, ' ') + ' ' + Math.round(e.getBoundingClientRect().right)); });
