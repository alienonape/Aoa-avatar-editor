
import { mock } from 'node:test'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const admin = privateKeyToAccount(generatePrivateKey());
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
const real = await import(root + '/lib/config.js');
mock.module(root + '/lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const D = '/workspace/alienonape/bayc_rerig_test_3297/', RIG = fs.readFileSync(D + '3297_bayc_rerig.mml', 'utf8'), ORIG = fs.readFileSync(D + '3297_backup.mml', 'utf8');
const RIGGLB = ['alien_3297_bayc_rerig', 'GOchain_bayc_rerig', 'red_bandana_bayc_rerig', 'ink_chest_ape_bio_cyan_bayc_rerig', 'ink_face_xrp_bio_cyan_bayc_rerig'];
const mem = new Map(); let n = 0; const put = (k, text) => mem.set(k, { text, etag: '"e' + (++n) + '"' });
put('Mml/3297.mml', ORIG); put('Mml/2.mml', fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'));
const { HttpError } = await import(root + '/lib/http.js');
mock.module(root + '/lib/s3.js', { namedExports: {
  getText: async (k) => (mem.has(k) ? { ...mem.get(k) } : null),
  listKeys: async (p) => [...mem.keys(), ...RIGGLB.map((u) => 'unknowns_test/Glb/' + u + '.glb')].filter((k) => k.startsWith(p)).map((key) => ({ key })),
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
  const shot = (name) => p.screenshot({ path: root + '/../rig_shots/' + (mobile ? 'm_' : 'd_') + name + '.png' });
  await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2' }); await sleep(800);
  if (await p.$('[data-a=login]')) await p.click('[data-a=login]'); await p.waitForSelector('.pickwrap', { timeout: 20000 }); ck(true, 'MetaMask (EIP-6963) sign-in works');
  const open = async (id) => { await p.evaluate((i) => { location.hash = '#aoa/' + i; }, id); await p.waitForSelector('.tokbar .h2', { timeout: 15000 }); await sleep(400); await p.waitForFunction((i) => document.querySelector('.tokbar .h2').textContent === '#' + i, {}, id); };
  const tabs = () => p.evaluate(() => [...document.querySelectorAll('.tabs button, .rail button[data-slot]')].map((b) => b.textContent.trim()).join('|'));
  const viewerInfo = async () => { await p.waitForFunction(() => window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar && window.__aoa.V.after.userData.avatar.children.length > 0, { timeout: 60000 }); await sleep(1500);
    return p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; let sk = 0, bones = new Set(), meshes = 0; g.traverse((o) => { if (o.isSkinnedMesh) { sk++; o.skeleton.bones.forEach((b) => bones.add(b.name)); } if (o.isMesh) meshes++; }); return { parts: g.children.length, sk, bones: bones.size, meshes }; }); };
  // 1) original #3297
  await open('3297'); await sleep(500);
  let tb = await tabs(); console.log('   tabs:', tb);
  ck(/^RIG TEST/.test(tb) && /CHEST INK/.test(tb) && /FACE INK/.test(tb), 'RIG TEST tab first; CHEST INK + FACE INK tabs still there');
  ck(await p.$('[data-a=rigapply]') && await p.$('[data-a=rigrestore]'), 'APPLY BAYC RIG + RESTORE ORIGINAL buttons render');
  ck(await p.evaluate(() => document.querySelector('[data-a=rigrestore]').disabled && !document.querySelector('[data-a=rigapply]').disabled), 'on original: RESTORE disabled, APPLY enabled');
  let vi = await viewerInfo(); console.log('   original preview:', JSON.stringify(vi)); ck(vi.sk >= 5, 'original look previews in 3D');
  await shot('1_original_rig_tab');
  // 2) APPLY
  await p.click('[data-a=rigapply]'); await p.waitForSelector('.sheet [data-a=sign]', { timeout: 15000 }); await sleep(300);
  vi = await viewerInfo(); console.log('   rig preview:', JSON.stringify(vi)); ck(vi.parts === 5 && vi.bones === 87, 'live 3D preview = 5 BAYC-rigged parts on the 87-bone skeleton (' + JSON.stringify(vi) + ')');
  const title = await p.evaluate(() => document.querySelector('.sheet .hd .h2').textContent); ck(/APPLY BAYC RIG \(#3297\)/.test(title), 'review title: ' + title);
  const diff = await p.evaluate(() => document.querySelector('.sheet .code').innerText); ck(diff.includes('alien_3297_bayc_rerig') && !diff.includes('Hacked'), 'diff shows the BAYC body');
  await shot('2_apply_review'); await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /BAYC RIG APPLIED/.test(document.body.innerText), { timeout: 20000 });
  ck(mem.get('Mml/3297.mml').text === RIG, 'SIGN & SAVE wrote EXACT 3297_bayc_rerig.mml'); await shot('3_apply_success');
  await p.click('.sheet [data-a=close]'); await sleep(500); tb = await tabs(); ck(tb === 'RIG TEST' || /^RIG TEST(\|RIG TEST)?$/.test(tb), 'rig live: only RIG TEST tab (' + tb + ')');
  ck(await p.evaluate(() => document.querySelector('[data-a=rigapply]').disabled && !document.querySelector('[data-a=rigrestore]').disabled), 'rig live: APPLY disabled, RESTORE enabled'); await shot('4_rig_live');
  // 3) reload page, loads the saved rig MML
  await p.reload({ waitUntil: 'networkidle2' }); await p.waitForSelector('.tokbar .h2', { timeout: 20000 }).catch(() => {}); 
  if (!(await p.$('.tokbar .h2'))) { await p.waitForSelector('.pickwrap'); await open('3297'); } else await sleep(500);
  tb = await tabs(); ck(/RIG TEST/.test(tb) && !/CHEST INK/.test(tb), 'saved rig #3297 reloads without breaking (' + tb + ')');
  vi = await viewerInfo(); ck(vi.parts === 5 && vi.bones === 87, 'saved rig previews (' + JSON.stringify(vi) + ')'); await shot('5_reloaded_rig');
  // 4) RESTORE
  await p.click('[data-a=rigrestore]'); await p.waitForSelector('.sheet [data-a=sign]'); await sleep(300); vi = await viewerInfo(); ck(vi.sk >= 5 && vi.bones === 89, 'restore preview = original 89-bone alien (' + JSON.stringify(vi) + ')');
  await shot('6_restore_review'); await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /ORIGINAL RESTORED/.test(document.body.innerText), { timeout: 20000 });
  ck(mem.get('Mml/3297.mml').text === ORIG, 'SIGN & SAVE restored EXACT 3297_backup.mml'); await p.click('.sheet [data-a=close]'); await sleep(500);
  tb = await tabs(); ck(/CHEST INK/.test(tb) && /FACE INK/.test(tb), 'after restore all tabs are back (' + tb + ')');
  // 5) CHEST INK tab still works and other tokens have no rig tab
  await p.evaluate(() => document.querySelector('.tabs button[data-slot=tattoochest], .rail button[data-slot=tattoochest]').click()); await sleep(400);
  ck((await p.$$('.card[data-trait]')).length >= 21, 'CHEST INK grid renders ' + (await p.$$('.card[data-trait]')).length + ' cards');
  await open('2'); tb = await tabs(); ck(!/RIG TEST/.test(tb), 'token #2: no RIG TEST tab (' + tb + ')');
  console.log('   console/CSP/page errors:', errs.length ? errs.join(' ; ') : 'none'); ck(errs.length === 0, 'zero console/CSP/page errors');
  await p.close();
}
await browser.close(); server.close(); console.log(fails ? 'E2E FAIL ' + fails : 'E2E PASS'); process.exit(fails ? 1 : 0);
