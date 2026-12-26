
import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), pub = path.join(root, 'public');
const csp = JSON.parse(fs.readFileSync(root + '/vercel.json', 'utf8')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value.replace('; upgrade-insecure-requests', '');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.png': 'image/png' };
let URL_ = process.env.URL_; let server;
if (!URL_) { server = http.createServer((rq, rs) => { const u = new URL(rq.url, 'http://x'); if (u.pathname.startsWith('/api/')) { rs.writeHead(200, { 'content-type': 'application/json' }); return rs.end('{"signedIn":false}'); }
  const f = path.join(pub, u.pathname === '/' ? '/index.html' : path.normalize(u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); return rs.end(); }
  rs.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-security-policy': csp }); rs.end(fs.readFileSync(f)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); URL_ = 'http://127.0.0.1:' + server.address().port + '/'; }
const UAS = { 'android-mobile': 'Mozilla/5.0 (Linux; Android 14; SM-F956U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  'android-tablet(no Mobile)': 'Mozilla/5.0 (Linux; Android 14; SM-F956U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'chrome-desktop-site(X11)': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' };
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
let fails = 0;
for (const [name, UA] of Object.entries(UAS)) for (const mode of (process.env.TAPMODES || 'early,late').split(',')) {
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage();
  await p.setViewport({ width: 840, height: 900, isMobile: true, hasTouch: true, deviceScaleFactor: 2.6 });
  await p.setUserAgent(UA);
  const t0 = Date.now(); const T = () => ((Date.now() - t0) / 1000).toFixed(2) + 's'; const log = [];
  p.on('console', (m) => { if (m.type() === 'error' || /Content Security|Refused/i.test(m.text())) log.push(T() + ' console.' + m.type() + ' ' + m.text().slice(0, 200)); }); p.on('pageerror', (e) => log.push(T() + ' PAGEERROR ' + e.message.slice(0, 200)));
  p.on('request', (r) => { if (/^(metamask:|https:\/\/metamask\.app\.link)/.test(r.url())) log.push(T() + ' APPNAV ' + r.url().slice(0, 70)); }); p.on('requestfailed', (r) => log.push(T() + ' REQFAILED ' + r.url().slice(0, 60) + ' ' + (r.failure() || {}).errorText));
  const cdp = await p.createCDPSession(); await cdp.send('Network.enable'); cdp.on('Network.webSocketCreated', (e) => log.push(T() + ' WS ' + e.url.slice(0, 70)));
  await p.goto(URL_, { waitUntil: 'networkidle2' });
  if (mode === 'late') await new Promise((r) => setTimeout(r, 3500)); else await new Promise((r) => setTimeout(r, 150));
  const pre = await p.evaluate(() => { const c = document.querySelector('[data-a=mmlink],[data-a=login],[data-a=mmapplink]'); return { tag: c.tagName, href: c.getAttribute('href') ? c.getAttribute('href').slice(0, 40) : null, app: !!document.querySelector('a.mmapp') && document.querySelector('a.mmapp').href }; });
  log.push(T() + ' CONNECT element before tap: ' + JSON.stringify(pre));
  const tc = Date.now(); await p.tap('[data-a=mmlink],[data-a=login],[data-a=mmapplink]');
  let barAt = null, href = null, state = '';
  for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 250)); const s = await p.evaluate(() => { const a = document.querySelector('.wcbar .btn.pri'), g = document.querySelector('.wcbar .btn.ghost'); return { a: a && a.href, g: g && g.href, btn: (document.querySelector('[data-a=login],[data-a=mmlink]') || {}).textContent, cancel: !!document.querySelector('[data-a=cancellogin]'), modal: !!document.querySelector('[class*=metamask-modal], #mm-modal, .sdk-modal, mm-modal') }; }).catch(() => ({ navigatedAway: true })); state = s; if (s.navigatedAway) break; if (s.a) { barAt = (Date.now() - tc) / 1000; href = s.a; break; } }
  log.push(T() + ' after tap: ' + JSON.stringify(state).slice(0, 400));
  const navLog = log.filter((l) => /APPNAV/.test(l));
  const ok = (pre.tag === 'A' && navLog.length) || (barAt !== null && barAt < 3);
  console.log('== ' + name + ' / tap ' + mode + ': ' + (ok ? 'OK' : 'FAIL') + ' bar=' + (barAt === null ? 'none' : barAt.toFixed(2) + 's ' + href.slice(0, 50)));
  console.log(log.map((l) => '   ' + l).join('\n'));
  if (!ok) fails++;
  await ctx.close();
}
await b.close(); server && server.close(); console.log(fails ? 'FAILS ' + fails : 'ALL OK');