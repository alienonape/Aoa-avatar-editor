// RESET TO ORIGINAL: restores admin-backups/originals/<key> (the minted MML) in one signed write, backup-first, after many changes.
// Throwaway wallet as keymaster + IN-MEMORY S3 (no network writes).
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import crypto from 'node:crypto';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
let LIVE = true;
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => LIVE, writeKeyConfigured: () => true } });
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const mem = new Map(), puts = []; let BK_READ = false, ORIG_READ = true, n = 0;
const put = (k, text) => mem.set(k, { text, etag: `"e${++n}"` });
const T2 = fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'), T3 = fs.readFileSync('/tmp/aoa_mml/3.mml', 'utf8'), T5 = fs.readFileSync('/tmp/aoa_mml/5.mml', 'utf8');
const U = (f) => `<m-character src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/${f}.glb"></m-character>\n`;
put('Mml/2.mml', T2); put('Mml/3.mml', T3); put('Mml/5.mml', T5);
put('unknowns_test/Mml/unknown_regular_rigtest.mml', U('unknown_regular_rigtest')); put('unknowns_test/Mml/unknown_1of1_comet_ice_rigtest.mml', U('unknown_1of1_comet_ice_rigtest'));
put('admin-backups/Mml/5/2026-10-01T00-00-00Z_seed.mml', T5); // makes backupsReadable() actually probe a read
put('admin-backups/originals/Mml/2.mml', T2);
put('admin-backups/originals/unknowns_test/Mml/unknown_regular_rigtest.mml', U('unknown_regular_rigtest'));
put('admin-backups/originals/Mml/5.mml', T2); // an "original" whose id is #2 -> must be refused for #5
const { HttpError } = await import('../lib/http.js');
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => { if (!mem.has(k)) return null; if (k.startsWith('admin-backups/originals/') ? !ORIG_READ : k.startsWith('admin-backups/') && !BK_READ) return null; return { ...mem.get(k) }; },
  listKeys: async (p) => [...mem.keys(), 'unknowns_test/Glb/unknown_regular_rigtest.glb', 'unknowns_test/Glb/unknown_1of1_comet_ice_rigtest.glb'].filter((k) => k.startsWith(p))
    .map((key) => ({ key, size: mem.has(key) ? mem.get(key).text.length : 10, etag: mem.has(key) ? md5(mem.get(key).text) : null })),
  putBackup: async (k, text) => { assert.ok(k.startsWith('admin-backups/') && !k.startsWith('admin-backups/originals/')); assert.ok(!mem.has(k)); puts.push(['backup', k, text]); put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { assert.ok(/^(Mml|unknowns_test\/Mml)\/[^/]+\.mml$/.test(k)); if (mem.get(k).etag !== ifMatch) throw new HttpError(409, 'changed'); puts.push(['mml', k, text]); put(k, text); return { etag: mem.get(k).etag, versionId: 'v' + n }; },
} });
const store = await import('../lib/store.js');
const A = async (m) => (await import(`../api/${m}.js`));
const { POST: nonce } = await A('nonce'), { POST: login } = await A('login'), { POST: prepare } = await A('prepare'), { POST: commit } = await A('commit'), { GET: token } = await A('token');
let cookie, csrf;
const P = async (fn, path, body) => { const r = await fn(req('POST', path, { body, cookie, csrf })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const G = async (path) => { const r = await token(req('GET', path, { cookie })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const write = async (body) => { const [s, p] = await P(prepare, '/api/prepare', body); assert.equal(s, 200, JSON.stringify(p)); assert.equal(p.blocked, null, JSON.stringify(p));
  const [s2, r] = await P(commit, '/api/commit', { nonce: p.nonce, signature: await admin.signMessage({ message: p.message }) }); assert.equal(s2, 200, JSON.stringify(r)); return [p, r]; };

test('login', async () => {
  const [, nn] = await P(nonce, '/api/nonce', { address: admin.address });
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } }));
  cookie = cookieOf(r); csrf = (await r.json()).csrf; assert.ok(csrf);
});
test('UNDO_UNAVAILABLE: reset is refused (no signable message) while admin-backups/ is not readable', async () => {
  const [s, p] = await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } });
  assert.equal(s, 200); assert.equal(p.blocked, 'UNDO_UNAVAILABLE'); assert.equal(p.message, undefined); assert.equal(p.nonce, undefined);
  BK_READ = true; await store.del('cap:bkread');
});
test('token API reports the original status (available / missing / already original)', async () => {
  let [, t] = await G('/api/token?c=aoa&id=2'); assert.deepEqual(t.original, { state: 'available', key: 'admin-backups/originals/Mml/2.mml', atOriginal: true });
  [, t] = await G('/api/token?c=aoa&id=3'); assert.equal(t.original.state, 'missing');
  [, t] = await G('/api/token?c=unk&id=unknown_1of1_comet_ice_rigtest'); assert.equal(t.original.state, 'missing'); // UI hides the button
  [, t] = await G('/api/token?c=unk&id=unknown_regular_rigtest'); assert.equal(t.original.state, 'available');
  const [s, e] = await P(prepare, '/api/prepare', { op: 'original', c: 'aoa', id: '2' }); assert.equal(s, 409); assert.match(e.error, /already matches its original/);
});
test('many changes (2 saves + an Unknown) then ONE reset restores the original byte-for-byte, backup first', async () => {
  await write({ op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } });
  await write({ op: 'save', c: 'aoa', id: '2', changes: { headwear: null } });
  await write({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' });
  const before = mem.get('Mml/2.mml').text; assert.notEqual(before, T2); assert.match(before, /unknowns_test\/Glb\/unknown_regular_rigtest\.glb/);
  let [, t] = await G('/api/token?c=aoa&id=2'); assert.equal(t.original.atOriginal, false);
  puts.length = 0;
  const [p, r] = await write({ op: 'original', c: 'aoa', id: '2' });
  assert.match(p.message, /^AoA Avatar Editor — RESET TO ORIGINAL\n/); assert.match(p.message, /From original: admin-backups\/originals\/Mml\/2\.mml\n/);
  assert.match(p.message, /Backup first: admin-backups\/Mml\/2\//); assert.equal(p.summary[0].slot, 'body'); assert.equal(p.restoreFrom, 'admin-backups/originals/Mml/2.mml');
  assert.deepEqual(puts.map((x) => x[0]), ['backup', 'mml'], 'backup is written BEFORE the live MML');
  assert.equal(puts[0][2], before, 'the pre-reset look is what got backed up (so it can be undone)'); assert.equal(puts[1][1], 'Mml/2.mml');
  assert.equal(mem.get('Mml/2.mml').text, T2, 'live MML is the original, byte-identical'); assert.equal(r.op, 'original');
  assert.equal(mem.get('admin-backups/originals/Mml/2.mml').text, T2, 'the original snapshot itself is never written');
  [, t] = await G('/api/token?c=aoa&id=2'); assert.equal(t.original.atOriginal, true); assert.equal(t.unknown, null);
  // undo the reset (revert to the backup taken first) works, and reset again works
  await write({ op: 'revert', c: 'aoa', id: '2', backupKey: r.backupKey }); assert.equal(mem.get('Mml/2.mml').text, before);
  await write({ op: 'original', c: 'aoa', id: '2' }); assert.equal(mem.get('Mml/2.mml').text, T2);
});
test('no original stored -> friendly 404, nothing written', async () => {
  puts.length = 0; const [s, e] = await P(prepare, '/api/prepare', { op: 'original', c: 'aoa', id: '3' });
  assert.equal(s, 404); assert.match(e.error, /No saved original for #3 yet/); assert.match(e.error, /Nothing was written/); assert.equal(puts.length, 0);
});
test('original exists but is not readable (permission missing) -> friendly 503, nothing written', async () => {
  await write({ op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } }); puts.length = 0;
  ORIG_READ = false; const [s, e] = await P(prepare, '/api/prepare', { op: 'original', c: 'aoa', id: '2' }); ORIG_READ = true;
  assert.equal(s, 503); assert.match(e.error, /can't read it yet/); assert.match(e.error, /Nothing was written/); assert.equal(puts.length, 0);
});
test('an original for a different token is refused', async () => {
  const [s, e] = await P(prepare, '/api/prepare', { op: 'original', c: 'aoa', id: '5' }); assert.equal(s, 422); assert.match(e.error, /not for #5/);
});
test('live writes off -> reset blocked, and the gate is re-checked at commit', async () => {
  const [, ok] = await P(prepare, '/api/prepare', { op: 'original', c: 'aoa', id: '2' }); assert.equal(ok.blocked, null);
  LIVE = false;
  const [, p] = await P(prepare, '/api/prepare', { op: 'original', c: 'aoa', id: '2' }); assert.equal(p.blocked, 'LIVE_WRITES_OFF'); assert.equal(p.message, undefined);
  assert.equal((await P(commit, '/api/commit', { nonce: ok.nonce, signature: await admin.signMessage({ message: ok.message }) }))[0], 403);
  LIVE = true;
});
test('Unknowns test file resets to its first upload', async () => {
  await write({ op: 'save', c: 'unk', id: 'unknown_regular_rigtest', changes: { body: 'unknown_1of1_comet_ice_rigtest' } });
  assert.equal((await P(prepare, '/api/prepare', { op: 'original', c: 'unk', id: 'unknown_regular_rigtest' }))[0], 423, 'now a 1/1 -> locked like any other write');
  const [, ul] = await P(prepare, '/api/prepare', { op: 'unlock', c: 'unk', id: 'unknown_regular_rigtest' });
  assert.equal((await P(commit, '/api/commit', { nonce: ul.nonce, signature: await admin.signMessage({ message: ul.message }) }))[0], 200);
  await write({ op: 'original', c: 'unk', id: 'unknown_regular_rigtest' });
  assert.equal(mem.get('unknowns_test/Mml/unknown_regular_rigtest.mml').text, U('unknown_regular_rigtest'));
});
