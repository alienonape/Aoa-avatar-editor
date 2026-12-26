
import { mock } from 'node:test'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const admin = privateKeyToAccount(generatePrivateKey());
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
const real = await import(root + '/lib/config.js');
mock.module(root + '/lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const ORIG = fs.readFileSync('/workspace/alienonape/bayc_rerig_test_3297/3297_backup.mml', 'utf8');
const LIVE_GLB = [...fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n'), 'unknowns_test/Glb/ink_body_celestial_sigil.glb', 'unknowns_test/Glb/ink_body_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_celestial_sigil.glb', 'unknowns_test/Glb/ink_face_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_bold_blackwork.glb', 'unknowns_test/Glb/cheetah_coat_hq_v2.glb', 'unknowns_test/Glb/cheetah_coat_hq_v3.glb'];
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
const B = 'https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/';
const L = (f, c) => '  <m-model src="' + B + f + '.glb" class="' + c + '"></m-model>';
const SINGLE = 'ink face ape og black', FULL = 'ink_face_bold_blackwork', FULL2 = 'ink_face_celestial_sigil';
for (const mobile of [false, true]) {
  console.log(mobile ? '== ANDROID FOLD 412x900 dark' : '== DESKTOP 1280x860');
  put('Mml/2.mml', fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'));
  const orig2 = mem.get('Mml/2.mml').text;
  const p = await browser.newPage(); await p.setViewport(mobile ? { width: 412, height: 900, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 860 });
  if (mobile) { await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; SM-F976U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'); }
  p.on('dialog', async (d) => { await d.accept(); }); const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /Content Security|violat|Refused/i.test(t)) errs.push(m.type() + ' ' + t.slice(0, 220)); });
  p.on('requestfailed', (q) => errs.push('REQFAILED ' + q.url().slice(0, 100)));
  await p.exposeFunction('__sign', async (hex) => admin.signMessage({ message: { raw: hex } }));
  await p.evaluateOnNewDocument((addr) => {
    const prov = { isMetaMask: true, request: async ({ method, params }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [addr]; if (method === 'personal_sign') return window.__sign(params[0]); if (method === 'eth_chainId') return '0x8173'; throw new Error('unsupported ' + method); }, on() {}, removeListener() {} };
    const info = { uuid: 'test-mm', name: 'MetaMask', icon: 'data:image/svg+xml;base64,PHN2Zy8+', rdns: 'io.metamask' };
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider: prov }) }));
    window.addEventListener('eip6963:requestProvider', announce); announce();
  }, admin.address);
  const shot = (n) => p.screenshot({ path: root + '/../face_layer_shots/' + (mobile ? 'm_' : 'd_') + n + '.png' });
  await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2' }); await sleep(800);
  if (await p.$('[data-a=login]')) await p.click('[data-a=login]'); await p.waitForSelector('.pickwrap', { timeout: 20000 });
  const open = async (id) => { await p.evaluate((i) => { location.hash = '#aoa/' + i; }, id); await sleep(400); await p.waitForFunction((i) => { const h = document.querySelector('.tokbar .h2'); return h && h.textContent === '#' + i; }, { timeout: 15000 }, id); await sleep(600); };
  const tabBtn = (s) => p.evaluate((s) => document.querySelector('.tabs button[data-slot=' + s + '], .rail button[data-slot=' + s + ']').click(), s);
  const card = (v) => p.click('.panel .card[data-trait=tattooface][data-v="' + v + '"]');
  const faceMeshes = () => p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; const out = []; g.traverse((o) => { if (o.isMesh && /^Tattoo_Face_/.test(o.name)) { const m = Array.isArray(o.material) ? o.material[0] : o.material; out.push({ n: o.name, order: o.renderOrder, poly: !!m.polygonOffset, depthTest: m.depthTest }); } }); return out; });
  const waitFaces = async (n) => { await p.waitForFunction((n) => { const g = window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar; let k = 0; g && g.traverse((o) => { if (o.isMesh && /^Tattoo_Face_/.test(o.name)) k++; }); return k === n; }, { timeout: 90000 }, n).catch(() => {}); await sleep(1200); return faceMeshes(); };
  const active = () => p.evaluate(() => [...document.querySelectorAll('.panel .card[data-trait=tattooface].on')].map((c) => c.dataset.v));
  const sign = async () => { await p.click('[data-a=review]'); await p.waitForSelector('.sheet [data-a=sign]', { timeout: 15000 }); await sleep(300); const diff = await p.evaluate(() => document.querySelector('.sheet .code').innerText); await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /SAVED/.test(document.body.innerText), { timeout: 20000 }); await p.click('.sheet [data-a=close]'); await sleep(500); return diff; };
  const isSingle = (m) => /^Tattoo_Face_(APE|BTC|ETH|XRP)$/.test(m.n);

  await open('2'); await tabBtn('tattooface'); await sleep(400);
  ck((await p.$$('.panel .card[data-trait=tattooface]')).length === 24, 'FACE INK still lists 24 cards (No face tattoo + 20 single + 3 whole-face)');
  // 1) whole-face first, then single
  await card(FULL); let fm = await waitFaces(1); ck(fm.length === 1 && !isSingle(fm[0]), 'whole-face tat alone in 3D: ' + JSON.stringify(fm));
  await card(SINGLE.replace(/ /g, ' ')); fm = await waitFaces(2);
  let act = await active(); console.log('   active after whole+single:', JSON.stringify(act), JSON.stringify(fm));
  ck(fm.length === 2 && fm.some(isSingle) && fm.some((m) => !isSingle(m)), 'whole-face + single face tat BOTH loaded in the 3D scene');
  ck(act.includes(FULL) && act.includes(SINGLE), 'both cards show active in FACE INK');
  const sm = fm.find(isSingle), wm = fm.find((m) => !isSingle(m));
  ck(sm && wm && sm.order > wm.order && sm.poly && sm.depthTest, 'single face tat drawn over the whole-face layer (renderOrder + polygon offset, depth test kept)');
  await p.evaluate(() => { const V = window.__aoa.V; V.autoSpin = false; V.frame([0, 1.5, 0], 0.9, 0.9, 0.0); }); await sleep(800); await shot('1_combined');
  const d1 = await sign();
  const want = orig2.replace('</m-character>', L('ink+face+ape+og+black', 'tattooface') + '\n' + L(FULL, 'tattoofullface') + '\n</m-character>');
  ck(mem.get('Mml/2.mml').text === want, 'SIGN & SAVE wrote BOTH lines: single class="tattooface" + whole-face class="tattoofullface"');
  if (mem.get('Mml/2.mml').text !== want) console.log(mem.get('Mml/2.mml').text);
  // 2) reload parses both
  await open('2'); await tabBtn('tattooface'); fm = await waitFaces(2); act = await active();
  ck(fm.length === 2 && act.includes(FULL) && act.includes(SINGLE), 'reload: both layers re-parsed, both in 3D, both cards active ' + JSON.stringify(act));
  const tk = await p.evaluate(async () => (await (await fetch('/api/token?c=aoa&id=2')).json()));
  ck(tk.slots.tattooface === SINGLE && tk.slots.tattoofullface === FULL && tk.extra.length === 0, 'reload: API slots tattooface=' + tk.slots.tattooface + ', tattoofullface=' + tk.slots.tattoofullface + ', extra=' + JSON.stringify(tk.extra));
  // 3) remove only the single (tap active single again) -> whole-face stays, canonical legacy form
  await card(SINGLE); fm = await waitFaces(1); await sign();
  ck(fm.length === 1 && !isSingle(fm[0]) && mem.get('Mml/2.mml').text === orig2.replace('</m-character>', L(FULL, 'tattooface') + '\n</m-character>'), 'tap active single again removes only the single; whole-face stays (class tattooface, old format)');
  // 4) add single to legacy whole-face, then remove only the whole-face
  await open('2'); await tabBtn('tattooface'); await card(SINGLE); fm = await waitFaces(2); await sign();
  ck(fm.length === 2 && mem.get('Mml/2.mml').text === want, 'single added on top of a saved whole-face tat: both kept');
  await card(FULL); fm = await waitFaces(1); await sign();
  ck(fm.length === 1 && isSingle(fm[0]) && mem.get('Mml/2.mml').text === orig2.replace('</m-character>', L('ink+face+ape+og+black', 'tattooface') + '\n</m-character>'), 'tap active whole-face again removes only the whole-face; single stays');
  // 5) single first then whole-face, swap whole-face, then No face tattoo clears both
  await card(FULL2); fm = await waitFaces(2); await sign();
  ck(fm.length === 2 && mem.get('Mml/2.mml').text === orig2.replace('</m-character>', L('ink+face+ape+og+black', 'tattooface') + '\n' + L(FULL2, 'tattoofullface') + '\n</m-character>'), 'whole-face added on top of single: both saved');
  await card(FULL); fm = await waitFaces(2); act = await active(); await sign();
  ck(fm.length === 2 && act.includes(FULL) && !act.includes(FULL2) && act.includes(SINGLE) && mem.get('Mml/2.mml').text === want, 'swapping whole-face keeps the single');
  await card(''); fm = await waitFaces(0); await sign();
  ck(fm.length === 0 && mem.get('Mml/2.mml').text === orig2, 'No face tattoo clears both layers; MML back byte-for-byte');
  // 6) combined + coat v3 stack
  await tabBtn('tattooface'); await card(SINGLE); await card(FULL); fm = await waitFaces(2);
  await tabBtn('coat'); await sleep(300); await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v3]'); await sleep(6000);
  fm = await faceMeshes(); await sign();
  ck(fm.length === 2 && mem.get('Mml/2.mml').text === orig2.replace('</m-character>', L('ink+face+ape+og+black', 'tattooface') + '\n' + L(FULL, 'tattoofullface') + '\n' + L('cheetah_coat_hq_v3', 'coat') + '\n</m-character>'), 'combined face layers + Cheetah Coat HQ v3 saved together');
  await open('2'); fm = await waitFaces(2); ck(fm.length === 2, 'reload with coat v3: both face layers still in 3D');
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ck(ov <= 0, 'no horizontal overflow (' + ov + ')');
  const realErrs = errs.filter((e) => !/favicon/.test(e)); ck(!realErrs.length, 'zero console/CSP/page errors' + (realErrs.length ? ': ' + realErrs.slice(0, 5).join(' | ') : ''));
  await p.close();
}
await browser.close(); server.close(); console.log(fails ? 'FAILS ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
