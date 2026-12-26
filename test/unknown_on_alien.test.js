// "Load an Unknown" on a live AoA token, fully IN-MEMORY (no network writes): throwaway admin wallet, mocked S3.
// Proves: dynamic Unknowns list (new *_zerog rig shows up), live MML format, backup-before-write, fresh signature,
// 1/1 locks (#2513 + 1of1 Unknowns), restore/undo byte-for-byte, never Glb/ or metadata/, no delete.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey()), evil = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
let LIVE = false;
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => LIVE, writeKeyConfigured: () => true } });
const BASE = 'https://alienonape.s3.us-east-2.amazonaws.com/';
const T2 = fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'), T2513 = fs.readFileSync('/tmp/aoa_mml/2513.mml', 'utf8'), T7 = fs.readFileSync('/tmp/aoa_mml/7.mml', 'utf8');
const UNK = [...fs.readdirSync('/workspace/alienonape/unknown_odk_2026-10-29/unknowns_test_upload/Mml').map((f) => f.replace(/\.mml$/, '')), 'unknown_regular_zerog'];
const mem = new Map(), puts = []; let n = 0; const put = (k, text) => mem.set(k, { text, etag: `"e${++n}"` });
put('Mml/2.mml', T2); put('Mml/2513.mml', T2513); put('Mml/7.mml', T7); put('unknowns_test/Mml/unknown_regular_rigtest.mml', fs.readFileSync('/tmp/unk_mml/unknown_regular_rigtest.mml', 'utf8'));
const { HttpError } = await import('../lib/http.js');
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => { assert.ok(!/^(Glb|metadata)\//.test(k)); return mem.has(k) ? { ...mem.get(k) } : null; },
  listKeys: async (p) => [...mem.keys(), ...UNK.map((u) => `unknowns_test/Glb/${u}.glb`)].filter((k) => k.startsWith(p)).map((key) => ({ key })),
  putBackup: async (k, text) => { assert.ok(k.startsWith('admin-backups/Mml/')); assert.ok(!mem.has(k), 'backup never overwrites'); puts.push(['backup', k, text]); put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { assert.match(k, /^Mml\/\d+\.mml$/); if (mem.get(k).etag !== ifMatch) throw new HttpError(409, 'changed'); puts.push(['mml', k, text]); put(k, text); return { etag: mem.get(k).etag, versionId: 'v' + n }; },
} });
const A = async (m) => (await import(`../api/${m}.js`));
const { POST: nonce } = await A('nonce'), { POST: login } = await A('login'), { POST: prepare } = await A('prepare'), { POST: commit } = await A('commit'), { GET: token } = await A('token');
let cookie, csrf;
const P = async (fn, path, body, o = {}) => { const r = await fn(req('POST', path, { body, cookie, csrf, ...o })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const G = async (fn, path) => { const r = await fn(req('GET', path, { cookie })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const signCommit = async (p, who = admin) => P(commit, '/api/commit', { nonce: p.nonce, signature: await who.signMessage({ message: p.message }) });
const prep = (b) => P(prepare, '/api/prepare', b);
const want = (id, u) => `<m-character src="${BASE}unknowns_test/Glb/${u}.glb" id="alienonape-${id}" name="Alien on Ape #${id}">\n</m-character>\n`;

test('login (stand-in admin)', async () => {
  const [, nn] = await P(nonce, '/api/nonce', { address: admin.address });
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } }));
  assert.equal(r.status, 200); cookie = cookieOf(r); csrf = (await r.json()).csrf;
});
test('Unknowns list is read dynamically from unknowns_test/Glb/ (11 + a new zerog rig)', async () => {
  const [st, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(st, 200);
  assert.equal(t.unknown, null); const names = t.options.unknowns.map((u) => u.name);
  assert.equal(names.length, 12); assert.ok(names.includes('unknown_regular_zerog') && names.includes('unknown_regular_rigtest'));
  assert.equal(t.options.unknowns.filter((u) => u.oneOfOne).length, 10);
});
test('live gate off -> no signable message; bad bodies rejected', async () => {
  const [s, p] = await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' }); assert.equal(s, 200); assert.equal(p.blocked, 'LIVE_WRITES_OFF'); assert.equal(p.message, undefined);
  LIVE = true;
  for (const body of ['../Glb/x', 'unknown_nope', '', 'x" onload="1', 'Gold']) assert.equal((await prep({ op: 'unknown', c: 'aoa', id: '2', body }))[0], 400, body);
  assert.equal((await prep({ op: 'unknown', c: 'unk', id: 'unknown_regular_rigtest', body: 'unknown_regular_rigtest' }))[0], 400, 'only AoA tokens');
  assert.equal((await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' }, ))[0], 200);
});
let firstBackup;
test('load Unknown on #2: fresh signature, backup first, exact live MML format', async () => {
  const [, p] = await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' });
  assert.equal(p.blocked, null); assert.match(p.message, /LOAD UNKNOWN\nDomain: editor\.alienonape\.com\nTarget: LIVE Mml\/2\.mml/); assert.match(p.message, /Backup first: admin-backups\/Mml\/2\//);
  assert.equal((await signCommit(p, evil))[0], 403, 'wrong wallet');
  const [, p2] = await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' });
  const [s, r] = await signCommit(p2); assert.equal(s, 200, JSON.stringify(r));
  assert.deepEqual(puts.map((x) => x[0]), ['backup', 'mml']); assert.equal(puts[0][2], T2, 'backup = original bytes');
  assert.equal(mem.get('Mml/2.mml').text, want(2, 'unknown_regular_rigtest'));
  assert.equal((await signCommit(p2))[0], 401, 'replay rejected'); firstBackup = r.backupKey;
  const [, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(t.unknown, 'unknown_regular_rigtest'); assert.equal(t.locked, false); assert.equal(t.editable, true);
  assert.equal((await prep({ op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } }))[0], 409, 'no trait edits while an Unknown is on');
});
test('1of1 Unknowns stay locked until explicitly unlocked for this token; re-lock after save', async () => {
  assert.equal((await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_1of1_comet_ice_rigtest' }))[0], 423);
  const [, ul] = await prep({ op: 'unlock', c: 'aoa', id: '2', scope: 'unk1of1' }); assert.match(ul.message, /UNLOCK 1\/1 UNKNOWNS/);
  assert.equal((await signCommit(ul))[0], 200);
  const [, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(t.unk1of1Unlocked, true);
  assert.equal((await G(token, '/api/token?c=aoa&id=7'))[1].unk1of1Unlocked, false, 'unlock is per token');
  const [, p] = await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_1of1_comet_ice_rigtest' }); assert.equal((await signCommit(p))[0], 200);
  assert.equal(mem.get('Mml/2.mml').text, want(2, 'unknown_1of1_comet_ice_rigtest'));
  assert.equal((await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_1of1_quasar_core_rigtest' }))[0], 423, 're-locked after save');
});
test('RESTORE ORIGINAL picks the alien backup (not the newer Unknown backup) and is byte-identical', async () => {
  const [s, p] = await prep({ op: 'restore', c: 'aoa', id: '2' }); assert.equal(s, 200, JSON.stringify(p));
  assert.equal(p.restoreFrom, firstBackup); assert.match(p.message, /RESTORE ORIGINAL/);
  const before = puts.length; assert.equal((await signCommit(p))[0], 200);
  assert.equal(puts[before][0], 'backup', 'restore is backed up too'); assert.equal(mem.get('Mml/2.mml').text, T2, 'byte-for-byte original');
  assert.equal((await G(token, '/api/token?c=aoa&id=2'))[1].unknown, null);
});
test('UNDO right after loading (revert to that backup) is byte-identical too (#7, zerog rig)', async () => {
  const [, p] = await prep({ op: 'unknown', c: 'aoa', id: '7', body: 'unknown_regular_zerog' }); const [, r] = await signCommit(p);
  assert.equal(mem.get('Mml/7.mml').text, want(7, 'unknown_regular_zerog'));
  const [, u] = await prep({ op: 'revert', c: 'aoa', id: '7', backupKey: r.backupKey }); assert.equal((await signCommit(u))[0], 200);
  assert.equal(mem.get('Mml/7.mml').text, T7);
});
test('#2513 (1/1) is locked: needs unlock before an Unknown can go on; restore is exact', async () => {
  assert.equal((await prep({ op: 'unknown', c: 'aoa', id: '2513', body: 'unknown_regular_rigtest' }))[0], 423);
  const [, ul] = await prep({ op: 'unlock', c: 'aoa', id: '2513' }); assert.equal((await signCommit(ul))[0], 200);
  const [, p] = await prep({ op: 'unknown', c: 'aoa', id: '2513', body: 'unknown_regular_rigtest' }); assert.equal((await signCommit(p))[0], 200);
  assert.equal(mem.get('Mml/2513.mml').text, want(2513, 'unknown_regular_rigtest'));
  const [, rs] = await prep({ op: 'restore', c: 'aoa', id: '2513' }); assert.equal((await signCommit(rs))[0], 200);
  assert.equal(mem.get('Mml/2513.mml').text, T2513);
  assert.equal((await G(token, '/api/token?c=aoa&id=2513'))[1].locked, true, 'back to locked 1/1');
});
test('live gate re-checked at commit; nothing outside Mml/ + admin-backups/', async () => {
  const [, p] = await prep({ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' }); LIVE = false;
  assert.equal((await signCommit(p))[0], 403); LIVE = true;
  for (const [, k] of puts) assert.match(k, /^(Mml\/\d+\.mml|admin-backups\/Mml\/\d+\/[\w-]+\.mml)$/);
});
