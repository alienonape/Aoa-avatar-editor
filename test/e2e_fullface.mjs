
import { mock } from 'node:test'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const admin = privateKeyToAccount(generatePrivateKey());
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
const real = await import(root + '/lib/config.js');
mock.module(root + '/lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const ORIG = fs.readFileSync('/workspace/alienonape/bayc_rerig_test_3297/3297_backup.mml', 'utf8');
const LIVE_GLB = [...fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n'), 'unknowns_test/Glb/ink_body_celestial_sigil.glb', 'unknowns_test/Glb/ink_body_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_celestial_sigil.glb', 'unknowns_test/Glb/ink_face_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_bold_blackwork.glb'];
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
  p.on('dialog', async (d) => { console.log('   DIALOG', d.type(), d.message()); await d.accept(); }); const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /Content Security|violat|Refused/i.test(t)) errs.push(m.type() + ' ' + t.slice(0, 220)); });
  p.on('requestfailed', (r) => errs.push('REQFAILED ' + r.url().slice(0, 100) + ' ' + (r.failure() || {}).errorText));
  await p.exposeFunction('__sign', async (hex) => admin.signMessage({ message: { raw: hex } }));
  await p.evaluateOnNewDocument((addr) => {
    const prov = { isMetaMask: true, request: async ({ method, params }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [addr]; if (method === 'personal_sign') return window.__sign(params[0]); if (method === 'eth_chainId') return '0x8173'; throw new Error('unsupported ' + method); }, on() {}, removeListener() {} };
    const info = { uuid: 'test-mm', name: 'MetaMask', icon: 'data:image/svg+xml;base64,PHN2Zy8+', rdns: 'io.metamask' };
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider: prov }) }));
    window.addEventListener('eip6963:requestProvider', announce); announce();
  }, admin.address);
  const shot = (name) => p.screenshot({ path: root + '/../face_shots/' + (mobile ? 'm_' : 'd_') + name + '.png' });
  await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2' }); await sleep(800);
  if (await p.$('[data-a=login]')) await p.click('[data-a=login]'); await p.waitForSelector('.pickwrap', { timeout: 20000 }); ck(true, 'MetaMask (EIP-6963) sign-in works');
  const open = async (id) => { await p.evaluate((i) => { location.hash = '#aoa/' + i; }, id); await p.waitForSelector('.tokbar .h2', { timeout: 15000 }); await sleep(400); await p.waitForFunction((i) => document.querySelector('.tokbar .h2').textContent === '#' + i, {}, id); };
  const tabs = () => p.evaluate(() => [...document.querySelectorAll('.tabs button, .rail button[data-slot]')].map((b) => b.textContent.trim()).join('|'));
  const viewerInfo = async () => { await p.waitForFunction(() => window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar && window.__aoa.V.after.userData.avatar.children.length > 0, { timeout: 60000 }); await sleep(1500);
    return p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; let sk = 0, bones = new Set(), meshes = 0; g.traverse((o) => { if (o.isSkinnedMesh) { sk++; o.skeleton.bones.forEach((b) => bones.add(b.name)); } if (o.isMesh) meshes++; }); return { parts: g.children.length, sk, bones: bones.size, meshes }; }); };

  const THUMBS = process.env.THUMBS === '1' && !mobile;
  const tabBtn = (s) => p.evaluate((s) => document.querySelector('.tabs button[data-slot=' + s + '], .rail button[data-slot=' + s + ']').click(), s);
  const bodyMeshes = () => p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; const out = []; g.traverse((o) => { if (o.isSkinnedMesh && /Tattoo_FullBody/.test(o.name)) out.push({ n: o.name, bones: o.skeleton.bones.length }); }); return out; });
  const waitBody = async (name) => { await p.waitForFunction((name) => { const g = window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar; let ok = false; g && g.traverse((o) => { if (o.isSkinnedMesh && o.name.startsWith(name)) ok = true; }); return ok; }, { timeout: 90000 }, name).catch(async (e) => { console.log('   WAIT FAIL', name, JSON.stringify(await p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; const o = []; g.traverse((x) => { if (x.isMesh) o.push(x.name + (x.isSkinnedMesh ? '*' : '')); }); return o; })), errs.slice(-5).join(' | ')); throw e; }); await sleep(1500); };
  // A) tabs
  await open('3297'); await sleep(500);
  let tb = await tabs(); console.log('   #3297 tabs:', tb);
  ck(/SKIN/.test(tb) && /CHEST INK/.test(tb) && /FACE INK/.test(tb) && /BODY INK/.test(tb) && /UNKNOWN/.test(tb) && /MINIS/.test(tb), 'tabs: ... CHEST INK | FACE INK | BODY INK | UNKNOWN | MINIS');
  ck(tb.indexOf('CHEST INK') < tb.indexOf('FACE INK') && tb.indexOf('FACE INK') < tb.indexOf('BODY INK'), 'BODY INK sits right after CHEST INK and FACE INK');
  ck(!/RIG/.test(tb) && !/BAYC RIG/.test(await p.evaluate(() => document.body.innerText)), 'RIG TEST still removed');
  let vi = await viewerInfo(); ck(vi.sk >= 3 && vi.bones === 89, '#3297 previews in 3D (' + JSON.stringify(vi) + ')');
  await tabBtn('tattoochest'); await sleep(300); ck((await p.$$('.panel .card[data-trait=tattoochest]')).length === 21, 'CHEST INK: 20 options + none (unchanged)');
  await tabBtn('tattoobody'); await sleep(300); ck((await p.$$('.panel .card[data-trait=tattoobody]')).length === 3, 'BODY INK: none + 2 bodysuits (unchanged)');
  await tabBtn('tattooface'); await sleep(500);
  const fcards = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-trait=tattooface]')].map((c) => c.dataset.v));
  const FULL = [['ink_face_celestial_sigil', 'Tattoo_Face_CelestialSigil', 'ink_body_celestial_sigil', 'Tattoo_FullBody_OG_Black'], ['ink_face_scifi_metallic_glow', 'Tattoo_Face_SciFiMetallicGlow', 'ink_body_scifi_metallic_glow', 'Tattoo_FullBody_SciFi_Glow'], ['ink_face_bold_blackwork', 'Tattoo_Face_BoldBlackwork', null, null]];
  ck(fcards.length === 24 && fcards[0] === '' && FULL.every(([f]) => fcards.includes(f)) && fcards.includes('ink face btc og black') && fcards.includes('ink face ape plasma pink'), 'FACE INK: none + 20 logo faces + 3 full faces (' + fcards.length + ')');
  await shot('1_face_tab');
  const inkMeshes = (re) => p.evaluate((re) => { const g = window.__aoa.V.after.userData.avatar; const out = []; g.traverse((o) => { if (o.isSkinnedMesh && new RegExp(re).test(o.name)) out.push({ n: o.name, bones: o.skeleton.bones.length, mat: (o.material && o.material.name) || '' }); }); return out; }, re);
  for (const [f, mesh, body, bmesh] of FULL) {
    await tabBtn('tattooface'); await sleep(300);
    await p.click('.panel .card[data-trait=tattooface][data-v=' + f + ']'); await waitBody(mesh); vi = await viewerInfo();
    let fm = await inkMeshes('^Tattoo_Face_'); ck(fm.length >= 1 && fm.every((x) => x.bones === 89 && x.n.startsWith(mesh)) && vi.bones === 89, f + ' previews on the Alien in 3D, 89-bone skinned (' + JSON.stringify(fm) + ')');
    const imgOk = await p.evaluate((f) => { const i = document.querySelector('.panel .card[data-trait=tattooface][data-v=' + f + '] img'); return !i || (i.complete && i.naturalWidth > 0); }, f); ck(imgOk, f + ' thumbnail loads');
    await shot('2_preview_' + f);
    if (body) {
      await tabBtn('tattoobody'); await sleep(300); await p.click('.panel .card[data-trait=tattoobody][data-v=' + body + ']'); await waitBody(bmesh);
      fm = await inkMeshes('^Tattoo_Face_'); const bm = await inkMeshes('^Tattoo_FullBody'); vi = await viewerInfo();
      ck(fm.length >= 1 && fm.every((x) => x.n.startsWith(mesh) && x.bones === 89) && bm.length >= 1 && bm.every((x) => x.n.startsWith(bmesh) && x.bones === 89), f + ' pairs with matching BODY INK ' + body + ' (both stacked, 89 bones)');
      await shot('3_pair_' + f);
      await p.click('.panel .card[data-trait=tattoobody][data-v=""]'); await sleep(800); ck((await inkMeshes('^Tattoo_FullBody')).length === 0 && (await inkMeshes('^Tattoo_Face_')).length >= 1, 'clearing BODY INK keeps ' + f);
    }
  }
  await tabBtn('tattooface'); await sleep(300); await p.click('.panel .card[data-trait=tattooface][data-v=""]'); await sleep(800); ck((await inkMeshes('^Tattoo_Face_')).length === 0, 'No face tattoo clears the preview');
  // C) save / swap / clear FACE INK on #2 (keymaster-signed, backup first)
  await shot('5_before_open2'); console.log('   pre-open2 text:', (await p.evaluate(() => document.body.innerText)).replace(/\n/g, ' | ').match(/.{0,120}(CHANGE|REVIEW|PENDING).{0,200}/i)?.[0]);
  await open('2'); await tabBtn('tattooface'); await sleep(400);
  const orig2 = mem.get('Mml/2.mml').text; const SRC = (f) => '  <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/' + f + '.glb" class="tattooface"></m-model>';
  const sign = async () => { await p.click('[data-a=review]'); await p.waitForSelector('.sheet [data-a=sign]', { timeout: 15000 }); await sleep(300); const diff = await p.evaluate(() => document.querySelector('.sheet .code').innerText); await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /SAVED/.test(document.body.innerText), { timeout: 20000 }); await p.click('.sheet [data-a=close]'); await sleep(500); return diff; };
  const nb = [...mem.keys()].filter((k) => k.startsWith('admin-backups/')).length;
  await p.click('.panel .card[data-trait=tattooface][data-v=ink_face_scifi_metallic_glow]'); await sleep(500);
  const d1 = await sign(); ck(d1.includes('ink_face_scifi_metallic_glow.glb') && d1.includes('class="tattooface"'), 'review diff shows the tattooface line');
  ck(mem.get('Mml/2.mml').text === orig2.replace('</m-character>', SRC('ink_face_scifi_metallic_glow') + '\n</m-character>'), 'SIGN & SAVE wrote the exact <m-model ... class="tattooface"> line (keymaster-signed)');
  ck([...mem.keys()].filter((k) => k.startsWith('admin-backups/')).length === nb + 1 && [...mem.entries()].some(([k, v]) => k.startsWith('admin-backups/') && v.text === orig2), 'automatic backup of the previous MML written');
  await shot('4_equipped');
  await p.click('.panel .card[data-trait=tattooface][data-v=ink_face_bold_blackwork]'); await sleep(400); await sign();
  let m2 = mem.get('Mml/2.mml').text; ck(m2.includes(SRC('ink_face_bold_blackwork')) && !m2.includes('scifi') && (m2.match(/tattooface/g) || []).length === 1 && m2.includes('Rose+gold') && m2.includes('red+laser'), 'swap replaced only the face tattoo');
  await p.click('.panel .card[data-trait=tattooface][data-v=""]'); await sleep(400); await sign();
  ck(mem.get('Mml/2.mml').text === orig2, 'clear restored the MML byte-for-byte');
  // D) MINIS + UNKNOWN unaffected
  await tabBtn('mini'); await sleep(500);
  const minis = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk]')].map((c) => c.dataset.unk)); ck(minis.length === 27 && minis.every((m) => /^mini_alien_/.test(m)), 'MINIS tab still lists 27 (' + minis.length + ')');
  await tabBtn('unknown'); await sleep(500);
  const unks = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk]')].map((c) => c.dataset.unk)); ck(unks.length > 0 && !unks.some((x) => /^mini_|^ink|bayc_rerig/.test(x)), 'UNKNOWN tab has no Minis / ink_* / rig leftovers (' + unks.length + ')');
  const scripts = await p.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\.js$/.test(e.name)).map((e) => e.name.split('/').pop()));
  ck(scripts.includes('wallet_mm.js') && !scripts.includes('rig_test.js'), 'MetaMask SDK wallet script loaded; no rig_test.js');
  const realErrs = errs.filter((e) => !/favicon/.test(e)); ck(!realErrs.length, 'zero console/CSP/page errors' + (realErrs.length ? ': ' + realErrs.slice(0, 5).join(' | ') : ''));
  await p.close();
}
await browser.close(); server.close(); console.log(fails ? 'FAILS ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
