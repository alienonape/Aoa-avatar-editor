
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const mobile of [false, true]) { const p = await b.newPage(); await p.setViewport(mobile ? { width: 412, height: 900, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 860 });
  if (mobile) await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  const errs = []; p.on('pageerror', (e) => errs.push('PAGE ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' || /Content Security|Refused/i.test(m.text())) errs.push(m.text().slice(0, 200)); }); p.on('requestfailed', (r) => errs.push('REQ ' + r.url()));
  const resp = await p.goto('https://editor.alienonape.com/', { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 1500));
  const txt = await p.evaluate(() => document.body.innerText);
  const mods = await p.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name.split('/').pop()).filter((n) => /\.js$/.test(n)));
  console.log(mobile ? 'FOLD 412x900 dark' : 'DESKTOP', 'status', resp.status(), 'login shown', /METAMASK|SIGN IN|CONNECT/i.test(txt), 'KEYMASTER', /0xf563/i.test(txt) || txt.includes('KEYMASTER') || txt.includes('ADMIN'), 'rig mentions', /RIG TEST|BAYC/i.test(txt), 'rig_test.js loaded', mods.includes('rig_test.js'), 'catalog+app', mods.includes('app.js') && mods.includes('catalog.js'), 'errors', errs.length, errs.slice(0, 3).join(' | '));
  await p.screenshot({ path: '/workspace/alienonape/abduction_ink_editor_2026-12-13/body_shots/prod_' + (mobile ? 'm' : 'd') + '_login.png' }); await p.close(); }
await b.close();
