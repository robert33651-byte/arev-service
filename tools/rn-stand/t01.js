const { chromium } = require('playwright'); const L = require('./lib');
(async () => { const b = await chromium.launch(); const p = await L.open(b, 390, 800, () => { localStorage.setItem('rn:arev.lang', 'hy'); });
  console.log('ERRS', p.errs.slice(0, 5)); console.log((await L.txt(p)).slice(0, 600)); await p.screenshot({ path: '/home/claude/rn-stand/out/s01.png' }); await b.close(); })();
