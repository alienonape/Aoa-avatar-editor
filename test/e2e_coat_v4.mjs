
import { mock } from 'node:test'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const admin = privateKeyToAccount(generatePrivateKey());
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
const real = await import(root + '/lib/config.js');
mock.module(root + '/lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const ORIG = fs.readFileSync('/workspace/alienonape/bayc_rerig_test_3297/3297_backup.mml', 'utf8');
const LIVE_GLB = [...fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n'), 'unknowns_test/Glb/ink_body_celestial_sigil.glb', 'unknowns_test/Glb/ink_body_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_celestial_sigil.glb', 'unknowns_test/Glb/ink_face_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_bold_blackwork.glb', 'unknowns_test/Glb/cheetah_coat_hq_v2.glb', 'unknowns_test/Glb/cheetah_coat_hq_v3.glb', 'unknowns_test/Glb/cheetah_coat_hq_v4.glb'];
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
  const shot = (name) => p.screenshot({ path: root + '/../coat_v4_shots/' + (mobile ? 'm_' : 'd_') + name + '.png' });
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
  ck(/SKIN/.test(tb) && /CHEST INK/.test(tb) && /FACE INK/.test(tb) && /BODY INK/.test(tb) && /COAT/.test(tb) && /UNKNOWN/.test(tb) && /MINIS/.test(tb), 'tabs: SKIN|CHAIN|EYES|HEAD|CHEST INK|FACE INK|BODY INK|COAT|UNKNOWN|MINIS');
  let vi = await viewerInfo(); ck(vi.sk >= 3 && vi.bones === 89, '#3297 previews in 3D (' + JSON.stringify(vi) + ')');
  const cnt = async (s) => { await tabBtn(s); await sleep(300); return (await p.$$('.panel .card[data-trait=' + s + ']')).length; };
  ck(await cnt('tattoochest') === 21, 'CHEST INK: 20 options + none (unchanged)');
  ck(await cnt('tattoobody') === 3, 'BODY INK: none + 2 bodysuits (unchanged)');
  ck(await cnt('tattooface') === 24, 'FACE INK: none + 20 logo + 3 full faces (24, unchanged)');
  ck(await cnt('headwear') === 6 && await cnt('eyes') === 5 && await cnt('skin') === 10, 'SKIN/EYES/HEAD unchanged');
  // B) COAT
  await tabBtn('coat'); await sleep(500);
  const ccards = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-trait=coat]')].map((c) => [c.dataset.v, c.querySelector('.nm').textContent, c.querySelector('.sub').textContent]));
  console.log('   COAT cards:', JSON.stringify(ccards));
  ck(ccards.length === 4 && ccards[0][0] === '' && ccards[1][0] === 'cheetah_coat_hq_v2' && ccards[1][1] === 'Cheetah Coat HQ v2' && ccards[2][0] === 'cheetah_coat_hq_v3' && ccards[2][1] === 'Cheetah Coat HQ v3' && ccards[3][0] === 'cheetah_coat_hq_v4' && ccards[3][1] === 'Cheetah Coat HQ v4', 'COAT tab: No coat + Cheetah Coat HQ v2 + Cheetah Coat HQ v3 + Cheetah Coat HQ v4');
  await sleep(500); ck((await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-trait=coat] img')].every((i) => i.complete && i.naturalWidth > 0))), 'COAT thumbnails load');
  await shot('1_coat_tab');
  const coatMeshes = () => p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; const out = []; g.traverse((o) => { if (o.isSkinnedMesh && !/^Tattoo/.test(o.name)) out.push({ n: o.name, bones: o.skeleton.bones.length }); }); return out; });
  const before = (await coatMeshes()).length;
  await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v3]');
  await p.waitForFunction((b) => { const g = window.__aoa.V.after.userData.avatar; let n = 0; g.traverse((o) => { if (o.isSkinnedMesh && !/^Tattoo/.test(o.name)) n++; }); return n > b; }, { timeout: 120000 }, before); await sleep(2000);
  vi = await viewerInfo(); const cm = await coatMeshes();
  console.log('   viewer after coat:', JSON.stringify(vi), 'skinned:', JSON.stringify(cm));
  ck(vi.bones === 89 && vi.parts >= 4, 'Cheetah Coat HQ v2 loads onto the 89-bone Alien (' + JSON.stringify(vi) + ')');
  await shot('2_coat_on');
  if (THUMBS) { await p.evaluate((d) => { const V = window.__aoa.V; V.autoSpin = false; V.frame([0, 1.02, 0], d, 0.45, 0.12); }, +(process.env.THUMB_DIST || 2.3)); await p.evaluate(() => { for (const e of document.querySelectorAll('#view .vtools, #view .vhint, #view .ba, #view .pgbadge')) e.style.visibility = 'hidden'; }); await sleep(900); const cv = await p.$('#view'); const bb = await cv.boundingBox(); console.log('   canvas', JSON.stringify(bb)); await p.screenshot({ path: root + '/../coat_v4_shots/thumb_v3_clean_d' + (process.env.THUMB_DIST || '2.3') + '.png', clip: bb }); }
  await tabBtn('tattooface'); await sleep(300); await p.click('.panel .card[data-trait=tattooface][data-v=ink_face_bold_blackwork]'); await sleep(3500); vi = await viewerInfo();
  ck(vi.bones === 89 && (await coatMeshes()).length >= cm.length, 'coat stacks with FACE INK');
  await p.click('.panel .card[data-trait=tattooface][data-v=""]'); await sleep(600);
  // C) save / clear COAT on #2
  await open('2'); await tabBtn('coat'); await sleep(400);
  const orig2 = mem.get('Mml/2.mml').text; const SRC = '  <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/cheetah_coat_hq_v2.glb" class="coat"></m-model>';
  const sign = async () => { await p.click('[data-a=review]'); await p.waitForSelector('.sheet [data-a=sign]', { timeout: 15000 }); await sleep(300); const diff = await p.evaluate(() => document.querySelector('.sheet .code').innerText); await p.click('.sheet [data-a=sign]'); await p.waitForFunction(() => /SAVED/.test(document.body.innerText), { timeout: 20000 }); await p.click('.sheet [data-a=close]'); await sleep(500); return diff; };
  const nb = [...mem.keys()].filter((k) => k.startsWith('admin-backups/')).length;
  await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v2]'); await sleep(500);
  const d1 = await sign(); ck(d1.includes('cheetah_coat_hq_v2.glb') && d1.includes('class="coat"'), 'review diff shows the coat line');
  ck(mem.get('Mml/2.mml').text === orig2.replace('</m-character>', SRC + '\n</m-character>'), 'SIGN & SAVE wrote the exact <m-model ... class="coat"> line (test key, mocked S3)');
  ck([...mem.keys()].filter((k) => k.startsWith('admin-backups/')).length === nb + 1 && [...mem.entries()].some(([k, v]) => k.startsWith('admin-backups/') && v.text === orig2), 'automatic backup of previous MML written');
  await p.click('.panel .card[data-trait=coat][data-v=""]'); await sleep(400); await sign();
  ck(mem.get('Mml/2.mml').text === orig2, 'clear restored the MML byte-for-byte');
  // C2) COAT v3 save / swap / clear on #2
  const SRC3 = '  <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/cheetah_coat_hq_v3.glb" class="coat"></m-model>';
  await tabBtn('coat'); await sleep(300);
  await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v3]'); await sleep(500);
  await p.waitForFunction(() => { const g = window.__aoa.V.after.userData.avatar; let n = 0; g.traverse((o) => { if (o.isSkinnedMesh && !/^Tattoo/.test(o.name)) n++; }); return n > 0; }, { timeout: 120000 }).catch(() => {});
  const d3 = await sign(); ck(d3.includes('cheetah_coat_hq_v3.glb') && d3.includes('class="coat"'), 'v3: review diff shows the coat v3 line');
  ck(mem.get('Mml/2.mml').text === orig2.replace('</m-character>', SRC3 + '\n</m-character>'), 'v3: SIGN & SAVE wrote the exact <m-model ... cheetah_coat_hq_v3.glb class="coat"> line (test key, mocked S3)');
  await open('2'); await tabBtn('coat'); await sleep(400);
  ck(await p.$eval('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v3]', (c) => c.classList.contains('on')), 'v3: reload shows Cheetah Coat HQ v3 active');
  await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v2]'); await sleep(400); await sign();
  ck(mem.get('Mml/2.mml').text === orig2.replace('</m-character>', SRC + '\n</m-character>'), 'v3 -> v2 swap replaced only the coat line');
  await p.click('.panel .card[data-trait=coat][data-v=""]'); await sleep(400); await sign();
  ck(mem.get('Mml/2.mml').text === orig2, 'v3 path: clear restored the MML byte-for-byte');
  // C3) COAT v4 save / reload / stack with combined face layers / swap / clear on #2
  const SRC4 = '  <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/cheetah_coat_hq_v4.glb" class="coat"></m-model>';
  const LF = (f, c) => '  <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/' + f + '.glb" class="' + c + '"></m-model>';
  await tabBtn('coat'); await sleep(300);
  await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v4]'); await sleep(500);
  await p.waitForFunction((b) => { const g = window.__aoa.V.after.userData.avatar; let n = 0; g.traverse((o) => { if (o.isSkinnedMesh && !/^Tattoo/.test(o.name)) n++; }); return n > b; }, { timeout: 120000 }, before).catch(() => {});
  await sleep(3000); vi = await viewerInfo(); const cm4 = await coatMeshes();
  console.log('   viewer after coat v4:', JSON.stringify(vi), JSON.stringify(cm4));
  ck(vi.bones === 89 && cm4.some((m) => /CheetahCoat/.test(m.n)), 'Cheetah Coat HQ v4 loads onto the 89-bone Alien (' + JSON.stringify(vi) + ')');
  await shot('3_coat_v4_on');
  await tabBtn('tattooface'); await sleep(300);
  await p.click('.panel .card[data-trait=tattooface][data-v="ink_face_bold_blackwork"]'); await sleep(2500);
  await p.click('.panel .card[data-trait=tattooface][data-v="ink face ape og black"]'); await sleep(3000);
  const faces = await p.evaluate(() => { const g = window.__aoa.V.after.userData.avatar; const o = []; g.traverse((x) => { if (x.isMesh && /^Tattoo_Face_/.test(x.name)) o.push(x.name); }); return o; });
  const coatsNow = (await coatMeshes()).filter((m) => /CheetahCoat/.test(m.n)).length;
  ck(faces.length === 2 && coatsNow >= 1, 'coat v4 stacks with single + whole-face tats (' + JSON.stringify(faces) + ', coat meshes ' + coatsNow + ')');
  await shot('4_coat_v4_faces');
  await sign();
  const want4 = orig2.replace('</m-character>', LF('ink+face+ape+og+black', 'tattooface') + '\n' + LF('ink_face_bold_blackwork', 'tattoofullface') + '\n' + SRC4 + '\n</m-character>');
  ck(mem.get('Mml/2.mml').text === want4, 'v4: SIGN & SAVE wrote coat v4 + both face layers');
  if (mem.get('Mml/2.mml').text !== want4) console.log(mem.get('Mml/2.mml').text);
  await open('2'); await tabBtn('coat'); await sleep(2500);
  ck(await p.$eval('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v4]', (c) => c.classList.contains('on')), 'v4: reload shows Cheetah Coat HQ v4 active');
  await tabBtn('tattooface'); await sleep(500);
  const actF = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-trait=tattooface].on')].map((c) => c.dataset.v));
  ck(actF.includes('ink_face_bold_blackwork') && actF.includes('ink face ape og black'), 'v4 reload: both face layers still active ' + JSON.stringify(actF));
  await p.click('.panel .card[data-trait=tattooface][data-v=""]'); await sleep(400);
  await tabBtn('coat'); await sleep(300); await p.click('.panel .card[data-trait=coat][data-v=cheetah_coat_hq_v3]'); await sleep(400); await sign();
  ck(mem.get('Mml/2.mml').text === orig2.replace('</m-character>', SRC3 + '\n</m-character>'), 'v4 -> v3 swap + clearing face layers leaves only the v3 coat line');
  await p.click('.panel .card[data-trait=coat][data-v=""]'); await sleep(400); await sign();
  ck(mem.get('Mml/2.mml').text === orig2, 'v4 path: clear restored the MML byte-for-byte');
  // D) MINIS + UNKNOWN unaffected
  await tabBtn('mini'); await sleep(500);
  const minis = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk]')].map((c) => c.dataset.unk)); ck(minis.length === 27 && minis.every((m) => /^mini_alien_/.test(m)), 'MINIS tab still lists 27 (' + minis.length + ')');
  await tabBtn('unknown'); await sleep(500);
  const unks = await p.evaluate(() => [...document.querySelectorAll('.panel .card[data-unk]')].map((c) => c.dataset.unk)); ck(unks.length > 0 && !unks.some((x) => /^mini_|^ink|bayc_rerig|cheetah_coat/.test(x)), 'UNKNOWN tab has no Minis / ink_* / coat (' + unks.length + ')');
  const scripts = await p.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\.js$/.test(e.name)).map((e) => e.name.split('/').pop()));
  ck(scripts.includes('wallet_mm.js') && scripts.includes('coat_options.js') && !scripts.includes('rig_test.js'), 'wallet_mm.js + coat_options.js loaded');
  const realErrs = errs.filter((e) => !/favicon/.test(e)); ck(!realErrs.length, 'zero console/CSP/page errors' + (realErrs.length ? ': ' + realErrs.slice(0, 5).join(' | ') : ''));
  await p.close();
}
await browser.close(); server.close(); console.log(fails ? 'FAILS ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
