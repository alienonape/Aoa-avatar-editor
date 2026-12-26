
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const BASE = 'https://alienonape.s3.us-east-2.amazonaws.com/';
const MINIS = JSON.parse(fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/minis_map.json')).map((m) => m.slug);
const LIVE_GLB = fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n');
const T3297 = fs.readFileSync('/workspace/alienonape/bayc_rerig_test_3297/3297_backup.mml', 'utf8');
const mem = new Map(); let n = 0; const put = (k, text) => mem.set(k, { text, etag: '"e' + (++n) + '"' });
put('Mml/3297.mml', T3297); put('Mml/2.mml', fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'));
const { HttpError } = await import('../lib/http.js');
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => (mem.has(k) ? { ...mem.get(k) } : null),
  listKeys: async (p) => [...mem.keys(), ...LIVE_GLB].filter((k) => k.startsWith(p)).map((key) => ({ key })),
  putBackup: async (k, text) => { assert.ok(k.startsWith('admin-backups/Mml/')); put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { assert.match(k, /^Mml\/\d+\.mml$/); if (mem.get(k).etag !== ifMatch) throw new HttpError(409, 'changed'); put(k, text); return { etag: mem.get(k).etag }; },
} });
const A = async (m) => (await import('../api/' + m + '.js'));
const { POST: nonce } = await A('nonce'), { POST: login } = await A('login'), { POST: prepare } = await A('prepare'), { POST: commit } = await A('commit'), { GET: token } = await A('token');
let cookie, csrf;
const P = async (fn, path, body) => { const r = await fn(req('POST', path, { body, cookie, csrf })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const G = async (fn, path) => { const r = await fn(req('GET', path, { cookie })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
test('login', async () => { const [, nn] = await P(nonce, '/api/nonce', { address: admin.address });
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } })); assert.equal(r.status, 200); cookie = cookieOf(r); csrf = (await r.json()).csrf; });
test('all 27 Minis are in the live server allowlist (unknowns_test/Glb listing); rig leftovers and ink files are not; no RIG TEST fields', async () => {
  const [st, t] = await G(token, '/api/token?c=aoa&id=3297'); assert.equal(st, 200); assert.equal(t.editable, true);
  const names = t.options.unknowns.map((u) => u.name);
  for (const m of MINIS) assert.ok(names.includes(m), m);
  assert.equal(names.filter((x) => /^mini_alien_/.test(x)).length, 27);
  assert.ok(!names.some((x) => /_bayc_rerig/.test(x) || / /.test(x)));
  assert.ok(!('rigAvailable' in t) && !('rig' in t) && !('rigState' in t));
  assert.ok(t.options.unknowns.filter((u) => /^mini_/.test(u.name)).every((u) => !u.oneOfOne));
});
test('rig ops removed', async () => { for (const op of ['rigapply', 'rigrestore']) assert.equal((await P(prepare, '/api/prepare', { op, c: 'aoa', id: '3297' }))[0], 400); });
test('load a Mini on #2: exact live MML, keymaster sig, backup first, restore byte-for-byte', async () => {
  for (const body of ['mini_alien_nope', 'Mini Alien Acid', '../mini_alien_acid', 'alien_3297_bayc_rerig']) assert.equal((await P(prepare, '/api/prepare', { op: 'unknown', c: 'aoa', id: '2', body }))[0], 400, body);
  const orig = mem.get('Mml/2.mml').text;
  const [s, p] = await P(prepare, '/api/prepare', { op: 'unknown', c: 'aoa', id: '2', body: 'mini_alien_acid' }); assert.equal(s, 200); assert.equal(p.blocked, null); assert.ok(p.message);
  const evil = privateKeyToAccount(generatePrivateKey());
  assert.equal((await P(commit, '/api/commit', { nonce: p.nonce, signature: await evil.signMessage({ message: p.message }) }))[0], 403);
  const [s1, p1] = await P(prepare, '/api/prepare', { op: 'unknown', c: 'aoa', id: '2', body: 'mini_alien_acid' });
  const [s2, c2] = await P(commit, '/api/commit', { nonce: p1.nonce, signature: await admin.signMessage({ message: p1.message }) }); assert.equal(s2, 200, JSON.stringify(c2));
  assert.equal(mem.get('Mml/2.mml').text, '<m-character src="' + BASE + 'unknowns_test/Glb/mini_alien_acid.glb" id="alienonape-2" name="Alien on Ape #2">\n</m-character>\n');
  assert.equal(mem.get(c2.backupKey).text, orig);
  const [, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(t.unknown, 'mini_alien_acid');
  const [s3, p3] = await P(prepare, '/api/prepare', { op: 'restore', c: 'aoa', id: '2' }); assert.equal(s3, 200, JSON.stringify(p3));
  const [s4] = await P(commit, '/api/commit', { nonce: p3.nonce, signature: await admin.signMessage({ message: p3.message }) }); assert.equal(s4, 200);
  assert.equal(mem.get('Mml/2.mml').text, orig);
});
