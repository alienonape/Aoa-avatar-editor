
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import fs from 'node:fs';
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const z of [1, 1.3]) for (const [w, h] of [[360,800],[412,900],[673,740],[768,840],[840,900],[1024,768],[1280,860]]) {
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); const mob = w < 1024;
  await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 }); await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  if (mob) await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; SM-F956U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
  if (z !== 1) await p.evaluateOnNewDocument((z) => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:' + z * 100 + '%!important}'; document.head.append(s); }), z);
  const errs = []; p.on('console', (m) => { if (m.type() === 'error' || /Content Security|Refused/i.test(m.text())) errs.push(m.text().slice(0, 120)); }); p.on('pageerror', (e) => errs.push(e.message));
  const r = await p.goto('https://editor.alienonape.com/', { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 2500));
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, W: innerWidth, card: (() => { const b = document.querySelector('.lcard').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })(), connect: (document.querySelector('[data-a=mmlink],[data-a=login]') || {}).tagName, app: !!document.querySelector('a.mmapp') }));
  console.log('LIVE login z' + z + ' ' + w + 'x' + h, 'HTTP', r.status(), JSON.stringify(m), 'errors', errs.length, errs.slice(0, 2).join('|'));
  await p.screenshot({ path: OUT + '/live_login_z' + z + '_' + w + 'x' + h + '.png' }); await ctx.close();
}
await b.close();