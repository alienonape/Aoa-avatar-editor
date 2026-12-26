// Full flow with a THROWAWAY wallet standing in for the keymaster and an IN-MEMORY S3 (no network writes).
// Proves: session, CSRF, fresh signature per write, wrong-wallet commit -> 403, backup-before-write, If-Match, undo, 1/1 lock, live gate.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey()), evil = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
let LIVE = false;
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => LIVE, writeKeyConfigured: () => true } });
const mem = new Map(), puts = [];
const T2 = fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'), T2513 = fs.readFileSync('/tmp/aoa_mml/2513.mml', 'utf8');
const U = (f) => `<m-character src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/${f}.glb"></m-character>\n`;
let n = 0; const put = (k, text) => mem.set(k, { text, etag: `"e${++n}"` });
put('Mml/2.mml', T2); put('Mml/2513.mml', T2513); put('unknowns_test/Mml/unknown_regular_rigtest.mml', U('unknown_regular_rigtest')); put('unknowns_test/Mml/unknown_1of1_comet_ice_rigtest.mml', U('unknown_1of1_comet_ice_rigtest'));
const { HttpError } = await import('../lib/http.js');
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => (mem.has(k) ? { ...mem.get(k) } : null),
  listKeys: async (p) => [...mem.keys(), 'unknowns_test/Glb/unknown_regular_rigtest.glb', 'unknowns_test/Glb/unknown_1of1_comet_ice_rigtest.glb'].filter((k) => k.startsWith(p)).map((key) => ({ key })),
  putBackup: async (k, text) => { assert.ok(k.startsWith('admin-backups/')); assert.ok(!mem.has(k)); puts.push(['backup', k]); put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { if (mem.get(k).etag !== ifMatch) throw new HttpError(409, 'changed'); puts.push(['mml', k]); put(k, text); return { etag: mem.get(k).etag, versionId: 'v' + n }; },
} });
const A = async (m) => (await import(`../api/${m}.js`));
const { POST: nonce } = await A('nonce'), { POST: login } = await A('login'), { POST: prepare } = await A('prepare'), { POST: commit } = await A('commit'), { GET: token } = await A('token'), { GET: history } = await A('history');
let cookie, csrf;
const P = async (fn, path, body, o = {}) => { const r = await fn(req('POST', path, { body, cookie, csrf, ...o })); const c = cookieOf(r); if (c && !o.keep) cookie = c; return [r.status, await r.json()]; };
const G = async (fn, path) => { const r = await fn(req('GET', path, { cookie })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };

test('login with the (stand-in) admin wallet issues a strict session cookie', async () => {
  const [, nn] = await P(nonce, '/api/nonce', { address: admin.address });
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } }));
  assert.equal(r.status, 200); const sc = r.headers.getSetCookie()[0];
  for (const f of ['__Host-aoa_editor=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=900']) assert.ok(sc.includes(f), f);
  cookie = cookieOf(r); csrf = (await r.json()).csrf;
});
test('read token + save requires CSRF and a fresh signature; wrong wallet commit -> 403', async () => {
  const [st, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(st, 200); assert.equal(t.slots.eyes, 'red laser'); assert.equal(t.locked, false);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } }, { csrf: 'bad' }))[0], 403);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { eyes: '<script>' } }))[0], 400);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } }, { origin: 'https://evil.example' }))[0], 403);
  const [s1, p] = await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } });
  assert.equal(s1, 200); assert.equal(p.blocked, 'LIVE_WRITES_OFF'); assert.equal(p.message, undefined, 'no signable message while live writes are off');
});
test('unknowns test collection: save -> backup first -> undo', async () => {
  const [, p] = await P(prepare, '/api/prepare', { op: 'save', c: 'unk', id: 'unknown_regular_rigtest', changes: { body: 'unknown_1of1_comet_ice_rigtest' } });
  assert.equal(p.blocked, null); assert.match(p.message, /Target: TEST unknowns_test\/Mml\/unknown_regular_rigtest\.mml/);
  assert.equal((await P(commit, '/api/commit', { nonce: p.nonce, signature: await evil.signMessage({ message: p.message }) }))[0], 403, 'wrong wallet');
  const [, p2] = await P(prepare, '/api/prepare', { op: 'save', c: 'unk', id: 'unknown_regular_rigtest', changes: { body: 'unknown_1of1_comet_ice_rigtest' } });
  assert.equal((await P(commit, '/api/commit', { nonce: p2.nonce, signature: await admin.signMessage({ message: p2.message }) }, { csrf: '' }))[0], 403, 'missing CSRF');
  const [, p3] = await P(prepare, '/api/prepare', { op: 'save', c: 'unk', id: 'unknown_regular_rigtest', changes: { body: 'unknown_1of1_comet_ice_rigtest' } });
  const sig = await admin.signMessage({ message: p3.message });
  const [s, r] = await P(commit, '/api/commit', { nonce: p3.nonce, signature: sig }); assert.equal(s, 200, JSON.stringify(r));
  assert.deepEqual(puts.map((x) => x[0]), ['backup', 'mml']); assert.ok(puts[0][1].startsWith('admin-backups/unknowns_test/Mml/unknown_regular_rigtest/'));
  assert.equal(mem.get(r.backupKey).text, U('unknown_regular_rigtest')); assert.equal(mem.get('unknowns_test/Mml/unknown_regular_rigtest.mml').text, U('unknown_1of1_comet_ice_rigtest'));
  assert.equal((await P(commit, '/api/commit', { nonce: p3.nonce, signature: sig }))[0], 401, 'replay rejected');
  assert.ok(!puts.some((x) => x[1].startsWith('Mml/')), 'never wrote live Mml/');
  const [, h] = await G(history, '/api/history?c=unk&id=unknown_regular_rigtest'); assert.equal(h.items.length, 1);
  // now the file is a 1/1 body -> locked; undo needs unlock first
  assert.equal((await P(prepare, '/api/prepare', { op: 'revert', c: 'unk', id: 'unknown_regular_rigtest', backupKey: r.backupKey }))[0], 423);
  const [, ul] = await P(prepare, '/api/prepare', { op: 'unlock', c: 'unk', id: 'unknown_regular_rigtest' });
  assert.equal((await P(commit, '/api/commit', { nonce: ul.nonce, signature: await admin.signMessage({ message: ul.message }) }))[0], 200);
  const [, pu] = await P(prepare, '/api/prepare', { op: 'revert', c: 'unk', id: 'unknown_regular_rigtest', backupKey: r.backupKey });
  assert.equal((await P(commit, '/api/commit', { nonce: pu.nonce, signature: await admin.signMessage({ message: pu.message }) }))[0], 200);
  assert.equal(mem.get('unknowns_test/Mml/unknown_regular_rigtest.mml').text, U('unknown_regular_rigtest'), 'restored');
  assert.equal((await P(prepare, '/api/prepare', { op: 'revert', c: 'unk', id: 'unknown_regular_rigtest', backupKey: 'admin-backups/Mml/2/x.mml' }))[0], 400, 'foreign backup key');
});
test('1/1 locked by default (AoA #2513 and Unknowns 1of1)', async () => {
  const [, t] = await G(token, '/api/token?c=aoa&id=2513'); assert.equal(t.oneOfOne, true); assert.equal(t.locked, true);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2513', changes: { skin: 'x' } }))[0], 423);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'unk', id: 'unknown_1of1_comet_ice_rigtest', changes: { body: 'unknown_regular_rigtest' } }))[0], 423);
});
test('live AoA save works only when the live gate is on (still in-memory)', async () => {
  LIVE = true;
  const [, p] = await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } }); assert.equal(p.blocked, null);
  LIVE = false;
  assert.equal((await P(commit, '/api/commit', { nonce: p.nonce, signature: await admin.signMessage({ message: p.message }) }))[0], 403, 'gate re-checked at commit');
});
test('ids and inputs validated', async () => {
  for (const q of ['c=aoa&id=0', 'c=aoa&id=3334', 'c=aoa&id=../1', 'c=x&id=1', 'c=unk&id=../../Glb/x']) assert.equal((await G(token, '/api/token?' + q))[0], 400, q);
  assert.equal((await P(prepare, '/api/prepare', 'x'.repeat(5000)))[0], 413);
});
