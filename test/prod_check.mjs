
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const m of [false, true]) {
  const p = await b.newPage(); await p.setViewport(m ? { width: 412, height: 900, isMobile: true, hasTouch: true } : { width: 1280, height: 860 }); if (m) await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (x) => { const t = x.text(); if (x.type() === 'error' || /Content Security|violat|Refused/i.test(t)) errs.push(x.type() + ' ' + t.slice(0, 200)); }); p.on('requestfailed', (r) => errs.push('REQFAILED ' + r.url().slice(0, 100)));
  const bad = []; p.on('response', (r) => { if (r.status() >= 400 && !/api\/session/.test(r.url())) bad.push(r.status() + ' ' + r.url().slice(0, 100)); });
  await p.goto('https://editor.alienonape.com/', { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 1500));
  const info = await p.evaluate(() => ({ login: !!document.querySelector('[data-a=login]'), title: document.title }));
  const mods = await p.evaluate(async () => { const r = {}; for (const f of ['app.js', 'catalog.js', 'rig_test.js']) r[f] = (await fetch('/' + f)).status; const x = await fetch('/api/prepare', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'rigapply', c: 'aoa', id: '3297' }) }); r.prepareNoSession = x.status; return r; });
  console.log(m ? 'MOBILE' : 'DESKTOP', JSON.stringify(info), JSON.stringify(mods), 'errors:', errs.length ? errs.join(' ; ') : 'none', 'bad responses:', bad.join(';') || 'none'); await p.close();
}
await b.close();