
import { mock } from 'node:test'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const admin = privateKeyToAccount(generatePrivateKey());
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
const real = await import(root + '/lib/config.js');
mock.module(root + '/lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const ORIG = fs.readFileSync('/workspace/alienonape/bayc_rerig_test_3297/3297_backup.mml', 'utf8');
const LIVE_GLB = fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n');
const mem = new Map(); let n = 0; const put = (k, text) => mem.set(k, { text, etag: '"e' + (++n) + '"' });
put('Mml/3297.mml', ORIG); put('Mml/2.mml', fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'));
const { HttpError } = await import(root + '/lib/http.js');
mock.module(root + '/lib/s3.js', { namedExports: {
  getText: async (k) => (mem.has(k) ? { ...mem.get(k) } : null),
  listKeys: async (p) => [...mem.keys(), ...LIVE_GLB].filter((k) => k.startsWith(p)).map((key) => ({ key })),
  putBackup: async (k, text) => { put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { if (mem.get(k).etag !== ifMatch) throw new HttpError(409, 'changed'); put(k, text); return { etag: mem.get(k).etag, versionId: 'v' + n }; },
} });
const csp = JSON.parse(fs.readFileSync(root + '/vercel.json', 'utf8')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value.replace('; upgrade-insecure-requests', '');  // only difference vs prod: no https upgrade on http://127.0.0.1
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const mods = {}; const mod = async (m) => (mods[m] ||= await import(root + '/api/' + m + '.js'));
const KM = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
const server = http.createServer(async (rq, rs) => {
  try {
    const u = new URL(rq.url, 'http://127.0.0.1'); 
    if (u.pathname.startsWith('/api/')) {
      const m = await mod(u.pathname.slice(5)); const chunks = []; for await (const c of rq) chunks.push(c); const body = Buffer.concat(chunks);
      const fn = m[rq.method]; if (!fn) { rs.writeHead(405); return rs.end(); }
      const r = await fn(new Request('http://' + rq.headers.host + rq.url, { method: rq.method, headers: rq.headers, body: rq.method === 'GET' ? undefined : body }));
      const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; }); const sc = r.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc;
      rs.writeHead(r.status, h); return rs.end(Buffer.from(await r.arrayBuffer()));
    }
    let f = path.join(pub, path.normalize(u.pathname === '/' ? '/index.html' : u.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); return rs.end('nf'); }
    let data = fs.readFileSync(f); if (f.endsWith('/catalog.js') || f.endsWith('/rig_test.js') && false) data = Buffer.from(data.toString().replaceAll(KM, admin.address));
    rs.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-security-policy': csp }); rs.end(data);
  } catch (e) { console.log('SERVER ERR', e); rs.writeHead(500); rs.end(String(e)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port; process.env.AOA_EDITOR_ORIGINS = 'http://127.0.0.1:' + port;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-features=WebContentsForceDark'] });
let fails = 0; const ck = (c, m) => { if (c) console.log('  ok  ', m); else { fails++; console.log('  FAIL', m); } };
for (const mobile of [false, true]) {
  console.log(mobile ? '== ANDROID FOLD 412x900 dark' : '== DESKTOP 1280x860');
  const p = await browser.newPage(); await p.setViewport(mobile ? { width: 412, height: 900, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 860 });
  if (mobile) { await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; SM-F976U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'); }
  const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /Content Security|violat|Refused/i.test(t)) errs.push(m.type() + ' ' + t.slice(0, 220)); });
  p.on('requestfailed', (r) => errs.push('REQFAILED ' + r.url().slice(0, 100) + ' ' + (r.failure() || {}).errorText));
  await p.exposeFunction('__sign', async (hex) => admin.signMessage({ message: { raw: hex } }));
  await p.evaluateOnNewDocument((addr) => {
    const prov = { isMetaMask: true, request: async ({ method, params }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [addr]; if (method === 'personal_sign') return window.__sign(params[0]); if (method === 'eth_chainId') return '0x8173'; throw new Error('unsupported ' + method); }, on() {}, removeListener() {} };
    const info = { uuid: 'test-mm', name: 'MetaMask', icon: 'data:image/svg+xml;base64,PHN2Zy8+', rdns: 'io.metamask' };
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider: prov }) }));
    window.addEventListener('eip6963:requestProvider', announce); announce();
  }, admin.address);
  const shot = (name) => p.screenshot({ path: root + '/../minis_shots/' + (mobile ? 'm_' : 'd_') + name + '.png' });
  await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2' }); await sleep(800);
  if (await p.$('[data-a=login]')) await p.click('[data-a=login]'); await p.waitForSelector('.pickwrap', { timeout: 20000 }); ck(true, 'MetaMask (EIP-6963) sign-in works');
  const open = async (id) => { await p.evaluate((i) => { location.hash = '#aoa/' + i; }, id); await p.waitForSelector('.tokbar .h2', { timeout: 15000 }); await sleep(400); await p.waitForFunction((i) => document.querySelector('.tokbar .h2').textContent === '#' + i, {}, id); };
  const tabs = () => p.evaluate(() => [...document.querySelectorAll('.tabs button, .rail button[data-slot]')].map((b) => b.textContent.trim()).join('|'));
  const viewerInfo = async () => { await p.waitForFunction(() => window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar && window.__aoa.V.after.userData.avatar.children.length > 0, { timeout: 60000 }); await sleep(1500);
    return p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; let sk = 0, bones = new Set(), meshes = 0; g.traverse((o) => { if (o.isSkinnedMesh) { sk++; o.skeleton.bones.forEach((b) => bones.add(b.name)); } if (o.isMesh) meshes++; }); return { parts: g.children.length, sk, bones: bones.size, meshes }; }); };

  // A) #3297: RIG TEST is gone; all normal tabs + MINIS present
  await open('3297'); await sleep(500);
  let tb = await tabs(); console.log('   #3297 tabs:', tb);
  ck(!/RIG/.test(tb) && !(await p.$('[data-a=rigapply]')) && !(await p.$('[data-a=rigrestore]')) && !/BAYC RIG/.test(await p.evaluate(() => document.body.innerText)), 'RIG TEST tab / BAYC RIG UI is GONE on #3297');
  ck(/SKIN/.test(tb) && /CHEST INK/.test(tb) && /FACE INK/.test(tb) && /UNKNOWN/.test(tb) && /MINIS/.test(tb), 'SKIN..CHEST INK, FACE INK, UNKNOWN, MINIS tabs present');
  let vi = await viewerInfo(); ck(vi.sk >= 3 && vi.bones === 89, '#3297 original look previews in 3D (' + JSON.stringify(vi) + ')');
  await p.evaluate(() => document.querySelector('.tabs button[data-slot=tattoochest], .rail button[data-slot=tattoochest]').click()); await sleep(400);
  ck((await p.$$('.panel .card[data-trait=tattoochest]')).length > 5, 'CHEST INK options render');
  await p.evaluate(() => document.querySelector('.tabs button[data-slot=tattooface], .rail button[data-slot=tattooface]').click()); await sleep(400);
  ck((await p.$$('.panel .card[data-trait=tattooface]')).length > 5, 'FACE INK options render');
  await shot('1_3297_no_rig');
  // B) MINIS tab
  await p.evaluate(() => document.querySelector('.tabs button[data-slot=mini], .rail button[data-slot=mini]').click()); await sleep(500);
  const minis = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk]')].map((c) => c.dataset.unk));
  ck(minis.length === 27 && minis.every((m) => /^mini_alien_/.test(m)), 'MINIS tab lists 27 Minis (' + minis.length + ')');
  const unkCount = await (async () => { await p.evaluate(() => document.querySelector('.tabs button[data-slot=unknown], .rail button[data-slot=unknown]').click()); await sleep(300); const r = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk]')].map((c) => c.dataset.unk)); await p.evaluate(() => document.querySelector('.tabs button[data-slot=mini], .rail button[data-slot=mini]').click()); await sleep(300); return r; })();
  ck(unkCount.length > 0 && !unkCount.some((m) => /^mini_|bayc_rerig/.test(m)), 'UNKNOWN tab keeps Unknowns only (' + unkCount.length + ', no Minis/rig leftovers)');
  const imgsOk = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk] img')].every((i) => i.complete && i.naturalWidth > 0)); ck(imgsOk, 'all 27 Mini thumbnails load');
  await shot('2_minis_tab');
  const toCheck = mobile ? ['mini_alien_lava', 'mini_alien_ice'] : minis;
  let okLoads = 0;
  for (const m of toCheck) { await p.click('.panel .card[data-unk="' + m + '"]'); await sleep(300);
    await p.waitForFunction((m) => { const g = window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar; let ok = false; g && g.traverse((o) => { if (o.isSkinnedMesh && o.skeleton.bones.length === 89) ok = true; }); return ok && document.querySelector('.card.on[data-unk="' + m + '"]'); }, { timeout: 90000 }, m).catch(() => {});
    const v = await viewerInfo(); if (v.bones === 89 && v.sk >= 1) okLoads++; else console.log('   bad load', m, JSON.stringify(v));
    await p.click('.panel .card[data-unk="' + m + '"]'); await sleep(200); }
  ck(okLoads === toCheck.length, 'Minis load in the 3D viewer, 89-bone skinned (' + okLoads + '/' + toCheck.length + ')');
  // C) LOAD a Mini on #2 -> sign -> restore
  await open('2'); await p.evaluate(() => document.querySelector('.tabs button[data-slot=mini], .rail button[data-slot=mini]').click()); await sleep(400);
  await p.click('.panel .card[data-unk="mini_alien_crystal"]'); await sleep(500); await p.click('[data-a=loadunk]');
  await p.waitForSelector('.sheet [data-a=sign]', { timeout: 15000 }); await sleep(300);
  const title = await p.evaluate(() => document.querySelector('.sheet .hd .h2').textContent); ck(/LOAD MINI/.test(title), 'review title: ' + title);
  const diff = await p.evaluate(() => document.querySelector('.sheet .code').innerText); ck(diff.includes('unknowns_test/Glb/mini_alien_crystal.glb'), 'diff shows the Mini body');
  await shot('3_load_mini_review');
  const before2 = mem.get('Mml/2.mml').text;
  await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /MINI LOADED/.test(document.body.innerText), { timeout: 20000 });
  ck(mem.get('Mml/2.mml').text === '<m-character src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/mini_alien_crystal.glb" id="alienonape-2" name="Alien on Ape #2">\n</m-character>\n', 'SIGN & SAVE wrote the exact Mini MML (keymaster-signed)');
  await shot('4_mini_loaded'); await p.click('.sheet [data-a=close]'); await sleep(500);
  tb = await tabs(); ck(/MINIS/.test(tb) && /MINI LOADED/.test(await p.evaluate(() => document.body.innerText)), 'Mini-on token opens MINIS with RESTORE (' + tb + ')');
  await p.click('.panel [data-a=restore]'); await p.waitForSelector('.sheet [data-a=sign]', { timeout: 15000 }); await sleep(300);
  await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /RESTORED/.test(document.body.innerText), { timeout: 20000 });
  ck(mem.get('Mml/2.mml').text === before2, 'RESTORE ORIGINAL ALIEN put #2 back byte for byte'); await p.click('.sheet [data-a=close]'); await sleep(400);
  const scripts = await p.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\.js$/.test(e.name)).map((e) => e.name.split('/').pop()));
  ck(scripts.includes('wallet_mm.js') && !scripts.includes('rig_test.js'), 'MetaMask SDK wallet script loaded; rig_test.js not loaded');
  const realErrs = errs.filter((e) => !/favicon/.test(e)); ck(!realErrs.length, 'zero console/CSP/page errors' + (realErrs.length ? ': ' + realErrs.slice(0, 5).join(' | ') : ''));
  await p.close();
}
await browser.close(); server.close(); console.log(fails ? 'FAILS ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
