
import { mock } from 'node:test'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const admin = privateKeyToAccount(generatePrivateKey());
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
const real = await import(root + '/lib/config.js');
mock.module(root + '/lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const ORIG = fs.readFileSync('/workspace/alienonape/bayc_rerig_test_3297/3297_backup.mml', 'utf8');
const LIVE_GLB = [...fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n'), 'unknowns_test/Glb/ink_body_celestial_sigil.glb', 'unknowns_test/Glb/ink_body_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_celestial_sigil.glb', 'unknowns_test/Glb/ink_face_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_bold_blackwork.glb', 'unknowns_test/Glb/cheetah_coat_hq_v2.glb'];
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

const OUT = process.env.OUT || (root + '/../fold_shots'); fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ck = (c, m) => { if (c) console.log('  ok  ', m); else { fails++; console.log('  FAIL', m); } };
const VPS = (process.env.VPS || '360x800,412x900,673x740,768x840,840x900,1024x768,1280x860').split(',').map((s) => s.split('x').map(Number));
const MMUA = 'Mozilla/5.0 (Linux; Android 14; SM-F956U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 MetaMaskMobile/7.40.0';
const ZOOM = Number(process.env.ZOOM || 1);
const measure = (p) => p.evaluate(() => {
  const W = window.innerWidth, H = window.innerHeight, r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
  // elements sticking outside the viewport that are not inside a horizontal scroller
  const bad = [];
  for (const e of document.querySelectorAll('#app *')) { const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue; let p = e.parentElement, inScroll = false; while (p && p.id !== 'app') { const cs = getComputedStyle(p); if (/auto|scroll|hidden/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) { inScroll = true; break; } p = p.parentElement; }
    if (!inScroll && (b.left < -0.5 || b.right > W + 0.5)) bad.push((e.className && e.className.baseVal === undefined ? e.tagName + '.' + String(e.className).split(' ')[0] : e.tagName) + '[' + Math.round(b.left) + ',' + Math.round(b.right) + ']'); }
  // text clipped by ellipsis/overflow in header/footer
  const clipped = [...document.querySelectorAll('.top *, .savebar *')].filter((e) => e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => e.textContent.trim().slice(0, 20));
  const tabs = document.querySelector('.tabs'); const first = tabs && tabs.querySelector('button');
  const view = r('.view');
  return { W, H, sw: document.documentElement.scrollWidth, bsw: document.body.scrollWidth, app: r('#app'), top: r('.top'), save: r('.savebar'), tabs: r('.tabs'), firstTab: first ? [Math.round(first.getBoundingClientRect().left), first.textContent.trim()] : null, tabsScroll: tabs ? [tabs.scrollLeft, tabs.scrollWidth, tabs.clientWidth] : null,
    view, viewPct: view ? Math.round(100 * view[3] / H) : null, grid: r('.tgrid'), card: r('.tgrid .card'), bad: bad.slice(0, 8), nbad: bad.length, clipped: clipped.slice(0, 6), login: r('.lcard'), mm: r('.mmbrowser') };
});
const results = {};
for (const mode of (process.env.MODES || 'chrome,mmbrowser').split(',')) for (const [w, h] of VPS) {
  const key = mode + '_' + w + 'x' + h; const mobile = w < 1024 || mode === 'mmbrowser';
  const ctx = await browser.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  if (mobile) await p.setUserAgent(mode === 'mmbrowser' ? MMUA : 'Mozilla/5.0 (Linux; Android 14; SM-F956U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
  const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /Content Security|violat|Refused/i.test(t)) errs.push(m.type() + ' ' + t.slice(0, 220)); });
  p.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errs.push('REQFAILED ' + r.url().slice(0, 100) + ' ' + (r.failure() || {}).errorText); });
  await p.exposeFunction('__sign', async (hex) => admin.signMessage({ message: { raw: hex } }));
  if (mode === 'mmbrowser') await p.evaluateOnNewDocument((addr) => {
    const prov = { isMetaMask: true, request: async ({ method, params }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [addr]; if (method === 'personal_sign') return window.__sign(params[0]); if (method === 'eth_chainId') return '0x8173'; throw new Error('unsupported ' + method); }, on() {}, removeListener() {} };
    window.ethereum = prov; const info = { uuid: 'test-mm', name: 'MetaMask', icon: 'data:image/svg+xml;base64,PHN2Zy8+', rdns: 'io.metamask' };
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider: prov }) }));
    window.addEventListener('eip6963:requestProvider', announce); announce();
  }, admin.address);
  if (ZOOM !== 1) await p.evaluateOnNewDocument((z) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:' + (z * 100) + '% !important}'; document.head.append(s); }); }, ZOOM);
  await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2' }); await sleep(700);
  const mL = await measure(p); await p.screenshot({ path: OUT + '/' + key + '_login.png' });
  const res = { login: mL };
  if (mode === 'mmbrowser') {
    await p.click('[data-a=login]'); await p.waitForSelector('.pickwrap', { timeout: 20000 });
    await sleep(500); res.pick = await measure(p); await p.screenshot({ path: OUT + '/' + key + '_pick.png' });
    await p.evaluate(() => { location.hash = '#aoa/3297'; }); await p.waitForFunction(() => document.querySelector('.tokbar .h2') && document.querySelector('.tokbar .h2').textContent === '#3297', { timeout: 20000 });
    await p.waitForFunction(() => window.__aoa && window.__aoa.V && window.__aoa.V.after.userData.avatar && window.__aoa.V.after.userData.avatar.children.length > 0, { timeout: 90000 });
    await p.evaluate(() => document.querySelector('.tabs button[data-slot=coat], .rail button[data-slot=coat]').click()); await sleep(400);
    await p.click('.card[data-trait=coat][data-v=cheetah_coat_hq_v2]');
    await p.waitForFunction(() => { let n = 0; window.__aoa.V.after.userData.avatar.traverse((o) => { if (o.isSkinnedMesh && /coat/i.test(o.name + (o.parent && o.parent.name))) n++; }); return true; }); await sleep(6000);
    res.ed = await measure(p); await p.screenshot({ path: OUT + '/' + key + '_editor.png' });
    // swipe the tab strip to the end and back
    res.tabEnd = await p.evaluate(() => { const t = document.querySelector('.tabs'); if (!t || t.offsetParent === null) return 'rail'; t.scrollLeft = 9999; const last = t.lastElementChild.getBoundingClientRect(); const ok = last.right <= t.getBoundingClientRect().right + 1; t.scrollLeft = 0; return ok; });
  }
  res.errs = errs; results[key] = res;
  const L = res.ed || res.login;
  console.log(key, JSON.stringify({ sw: [L.sw, L.W], loginSw: mL.sw, nbadLogin: mL.nbad, badLogin: mL.bad, ed: res.ed && { top: res.ed.top, save: res.ed.save, tabs: res.ed.tabs, firstTab: res.ed.firstTab, view: res.ed.view, viewPct: res.ed.viewPct, grid: res.ed.grid, card: res.ed.card, nbad: res.ed.nbad, bad: res.ed.bad, clipped: res.ed.clipped, tabEnd: res.tabEnd }, errs: errs.slice(0, 4) }));
  ck(mL.sw <= mL.W && mL.nbad === 0, key + ' login: no horizontal overflow');
  if (res.ed) { const e = res.ed;
    ck(e.sw <= e.W && e.nbad === 0, key + ' editor: scrollWidth ' + e.sw + ' <= ' + e.W + ' and nothing outside viewport');
    ck(e.top && e.top[0] >= 0 && e.top[0] + e.top[2] <= e.W, key + ' header inside viewport');
    ck(e.save && e.save[0] >= 0 && e.save[0] + e.save[2] <= e.W && e.save[1] + e.save[3] <= e.H + 1, key + ' footer inside viewport');
    ck(e.view && e.view[0] >= 0 && e.view[0] + e.view[2] <= e.W && e.view[1] >= 0 && e.view[1] + e.view[3] <= e.H && e.view[3] > 200, key + ' 3D viewer fully visible (' + e.view + ', ' + e.viewPct + '% of height)');
    ck(!e.clipped.length, key + ' header/footer text unclipped ' + e.clipped.join('|'));
    ck(res.tabEnd === 'rail' || (res.tabEnd === true && e.firstTab[1] === 'SKIN' && e.firstTab[0] >= 0), key + ' tab strip starts at SKIN, scrolls to MINIS');
    ck(e.grid && e.grid[1] < e.H, key + ' trait catalog visible');
  }
  ck(!errs.length, key + ' zero console/CSP errors ' + errs.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(OUT + '/metrics.json', JSON.stringify(results, null, 1));
await browser.close(); server.close(); console.log(fails ? 'FAILS ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
