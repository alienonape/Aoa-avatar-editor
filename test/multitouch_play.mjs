// Headless multi-touch test for TEST MODE joystick + JUMP.
// Run: node test/multitouch_play.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const fixture = path.join(root, 'test/fixtures/multitouch_play.html');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.png': 'image/png', '.glb': 'model/gltf-binary',
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = url === '/' || url === '/multitouch_play.html' ? fixture
        : path.join(pub, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found ' + url); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function loadPuppeteer() {
  const candidates = [
    '/workspace/unknowns_walkin_gift/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js',
    path.join(root, 'node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return (await import(pathToFileURL(c).href)).default;
  }
  throw new Error('puppeteer-core not found');
}

async function waitReady(page) {
  await page.waitForFunction(() => window.ready === true, { timeout: 15000 });
}

function snap(page) {
  return page.evaluate(() => ({
    input: { ...window.stubPG.input },
    jumps: window.stubPG.calls.length,
    last: window.stubPG.calls.at(-1) || null,
    keys: [...window.realPG.keys],
    realJumps: window.realPG.jumps,
    vy: window.realPG.vy,
    state: window.realPG.state,
  }));
}

function mid(box) { return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; }

// CDP: touchEnd/cancel list only the points that ended; start/move list all active points.
async function touches(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ id: p.id, x: p.x, y: p.y, force: 1 })) });
}

const assert = (cond, msg, extra) => {
  if (!cond) throw new Error(msg + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''));
};

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

const server = await serve();
const port = server.address().port;
const puppeteer = await loadPuppeteer();
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

const results = [];
try {
  // --- Mobile: Samsung-like phone viewport (Fold cover / Android Chrome) ---
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/multitouch_play.html`, { waitUntil: 'networkidle0', timeout: 20000 });
  await waitReady(page);
  const cdp = await page.createCDPSession();

  const joy = mid(await page.$eval('#joy', (el) => el.getBoundingClientRect().toJSON()));
  const jump = mid(await page.$eval('.jump', (el) => el.getBoundingClientRect().toJSON()));
  // Push the stick forward (up on screen = +y in playground input)
  const stick = { id: 0, x: joy.x, y: joy.y - 36 };
  const btn = { id: 1, x: jump.x, y: jump.y };

  await touches(cdp, 'touchStart', [stick]);
  await new Promise((r) => setTimeout(r, 80));
  let s = await snap(page);
  assert(s.input.y > 0.4, 'joystick hold should set forward input', s);
  assert(s.jumps === 0, 'holding the stick alone must not jump', s);
  results.push('mobile: joystick hold sets input, no jump');

  await touches(cdp, 'touchStart', [stick, btn]);
  await new Promise((r) => setTimeout(r, 80));
  s = await snap(page);
  assert(s.jumps === 1, 'jump tap while stick is held should jump once', s);
  assert(s.input.y > 0.4, 'jump tap must not cancel joystick input', s);
  assert(s.last && s.last.input.y > 0.4, 'jump should be recorded while moving', s);
  results.push('mobile: jump while stick held works; input stays');

  await touches(cdp, 'touchEnd', [btn]);
  await new Promise((r) => setTimeout(r, 80));
  s = await snap(page);
  assert(s.jumps === 1, 'releasing jump finger must not jump again or drop the first jump', s);
  assert(s.input.y > 0.4, 'releasing jump finger must not zero the stick', s);
  results.push('mobile: releasing jump finger keeps stick');

  // Double-tap flip: second tap while still holding the stick
  await touches(cdp, 'touchStart', [stick, btn]);
  await new Promise((r) => setTimeout(r, 80));
  s = await snap(page);
  assert(s.jumps === 2, 'second jump tap (double-tap flip) while moving should fire', s);
  assert(s.input.y > 0.4, 'double-tap must not cancel joystick input', s);
  results.push('mobile: double-tap flip while moving works');

  await touches(cdp, 'touchEnd', [btn]);
  await touches(cdp, 'touchEnd', [stick]);
  await new Promise((r) => setTimeout(r, 80));
  s = await snap(page);
  assert(s.input.x === 0 && s.input.y === 0, 'releasing the stick should zero input', s);
  assert(s.jumps === 2, 'releasing the stick should not jump', s);
  results.push('mobile: stick release zeros input');

  // Jump alone still works
  await touches(cdp, 'touchStart', [{ id: 2, ...btn }]);
  await new Promise((r) => setTimeout(r, 80));
  s = await snap(page);
  assert(s.jumps === 3, 'a single jump tap with no stick should still jump', s);
  await touches(cdp, 'touchEnd', [{ id: 2, ...btn }]);
  results.push('mobile: jump-only tap works');

  await page.close();

  // --- PC keyboard still works (desktop viewport, no touch) ---
  const desk = await browser.newPage();
  await desk.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  await desk.goto(`http://127.0.0.1:${port}/multitouch_play.html`, { waitUntil: 'networkidle0', timeout: 20000 });
  await waitReady(desk);
  await desk.evaluate(() => document.activeElement && document.activeElement.blur());

  await desk.keyboard.down('w');
  await desk.keyboard.down('d');
  s = await snap(desk);
  assert(s.keys.includes('w') && s.keys.includes('d'), 'WASD should be tracked', s);
  results.push('pc: WASD keys tracked');

  await desk.keyboard.press(' ');
  s = await snap(desk);
  assert(s.realJumps === 1, 'Space should jump while grounded', s);
  assert(s.vy === 5.2, 'first Space jump velocity should be unchanged', s);
  results.push('pc: Space jump while grounded');

  await desk.keyboard.press(' ');
  s = await snap(desk);
  assert(s.realJumps === 2, 'second Space should double-jump / flip', s);
  assert(s.vy === 5.6, 'flip jump velocity should be unchanged', s);
  results.push('pc: Space double-jump / flip');

  await desk.keyboard.up('w');
  await desk.keyboard.up('d');
  s = await snap(desk);
  assert(!s.keys.includes('w') && !s.keys.includes('d'), 'keyup should clear WASD', s);
  results.push('pc: keyup clears movement keys');

  await desk.close();
  console.log('PASS');
  for (const line of results) console.log(' -', line);
} catch (e) {
  console.error('FAIL', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
