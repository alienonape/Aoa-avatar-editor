import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const BASE = 'https://alienonape.s3.us-east-2.amazonaws.com/';
const MINIS = JSON.parse(fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/minis_map.json')).map((m) => m.slug);
// live unknowns_test/Glb listing + the two new BODY INK files + a chest/face file (all of which must stay OUT of the body lists)
const LIVE_GLB = [...fs.readFileSync('/workspace/alienonape/minis_drive_2026-12-13/live_unk_glb.txt', 'utf8').trim().split('\n'),
  'unknowns_test/Glb/ink_body_celestial_sigil.glb', 'unknowns_test/Glb/ink_body_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink+chest+btc+og+black.glb', 'unknowns_test/Glb/ink+face+ape+slime.glb'];
const ORIG2 = fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8');
const mem = new Map(); let n = 0; const put = (k, text) => mem.set(k, { text, etag: '"e' + (++n) + '"' }); const order = [];
put('Mml/2.mml', ORIG2);
const { HttpError } = await import('../lib/http.js');
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => (mem.has(k) ? { ...mem.get(k) } : null),
  listKeys: async (p) => [...mem.keys(), ...LIVE_GLB].filter((k) => k.startsWith(p)).map((key) => ({ key })),
  putBackup: async (k, text) => { assert.ok(k.startsWith('admin-backups/Mml/')); order.push('backup'); put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { assert.match(k, /^Mml\/\d+\.mml$/); assert.equal(order.at(-1), 'backup', 'backup must be written BEFORE the live MML'); order.push('write'); if (mem.get(k).etag !== ifMatch) throw new HttpError(409, 'changed'); put(k, text); return { etag: mem.get(k).etag }; },
} });
const A = async (m) => (await import('../api/' + m + '.js'));
const { POST: nonce } = await A('nonce'), { POST: login } = await A('login'), { POST: prepare } = await A('prepare'), { POST: commit } = await A('commit'), { GET: token } = await A('token');
let cookie, csrf;
const P = async (fn, path, body) => { const r = await fn(req('POST', path, { body, cookie, csrf })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const G = async (fn, path) => { const r = await fn(req('GET', path, { cookie })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const S = (m) => '  <m-model src="' + BASE + 'unknowns_test/Glb/' + m + '.glb" class="tattoobody"></m-model>';
const save = async (changes, signer = admin) => { const [s, p] = await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes }); if (s !== 200) return [s, p];
  const [s2, c2] = await P(commit, '/api/commit', { nonce: p.nonce, signature: await signer.signMessage({ message: p.message }) }); return [s2, c2, p]; };
test('login', async () => { const [, nn] = await P(nonce, '/api/nonce', { address: admin.address });
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } })); assert.equal(r.status, 200); cookie = cookieOf(r); csrf = (await r.json()).csrf; });
test('tattoobody allowlist: exactly the two ink_body files; chest/face/other values and traversal are refused; chest/face lists unchanged', async () => {
  const { COLLECTIONS } = await import('../lib/mml.js'); const s = COLLECTIONS.aoa.slots;
  assert.deepEqual(s.tattoobody.values, ['ink_body_celestial_sigil', 'ink_body_scifi_metallic_glow']); assert.equal(s.tattoobody.nullable, true);
  assert.equal(s.tattoochest.values.length, 20); assert.equal(s.tattooface.values.length, 23); assert.ok(!s.tattoochest.values.some((v) => /body/.test(v)) && !s.tattooface.values.some((v) => /body/.test(v)));
  assert.equal(COLLECTIONS.aoa.slotPrefix.tattoobody, 'unknowns_test/Glb/');
  for (const bad of ['ink_body_nope', 'ink body celestial sigil', '../ink_body_celestial_sigil', 'ink chest btc og black', 'x', 'ink_body_celestial_sigil.glb', '']) assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattoobody: bad } }))[0], 400, bad);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattoochest: 'ink_body_celestial_sigil' } }))[0], 400);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattooface: 'ink_body_scifi_metallic_glow' } }))[0], 400);
});
test('ink_body_* (and chest/face ink) are NOT UNKNOWN / MINI bodies; all 27 Minis still listed; cannot be loaded as a body', async () => {
  const [st, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(st, 200);
  const names = t.options.unknowns.map((u) => u.name); assert.equal(names.filter((x) => /^mini_alien_/.test(x)).length, 27); for (const m of MINIS) assert.ok(names.includes(m), m);
  assert.ok(!names.some((x) => /^ink[_+ ]/.test(x)), 'no ink files in body list');
  for (const body of ['ink_body_celestial_sigil', 'ink_body_scifi_metallic_glow']) assert.equal((await P(prepare, '/api/prepare', { op: 'unknown', c: 'aoa', id: '2', body }))[0], 400, body);
  const { COLLECTIONS } = await import('../lib/mml.js');
  const unk = await import('../lib/editor.js'); const files = await unk.unkGlbFiles(); assert.ok(!files.some((f) => /^ink/.test(f)));
  const k = await unk.knownFor(COLLECTIONS.aoa); assert.ok(!k.known.has('@unk/ink_body_celestial_sigil'));
});
test('equip -> swap -> clear BODY INK on #2: exact MML, keymaster sig enforced, backup first, other traits + chest/face untouched', async () => {
  const evil = privateKeyToAccount(generatePrivateKey()); const before = mem.get('Mml/2.mml').text;
  const [bs, bp] = await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattoobody: 'ink_body_celestial_sigil' } }); assert.equal(bs, 200); assert.equal(bp.blocked, null);
  assert.equal((await P(commit, '/api/commit', { nonce: bp.nonce, signature: await evil.signMessage({ message: bp.message }) }))[0], 403); assert.equal(mem.get('Mml/2.mml').text, before, 'bad signer wrote nothing');
  order.length = 0;
  const [s1, c1] = await save({ tattoobody: 'ink_body_celestial_sigil' }); assert.equal(s1, 200, JSON.stringify(c1)); assert.deepEqual(order, ['backup', 'write']);
  assert.equal(mem.get('Mml/2.mml').text, before.replace('</m-character>', S('ink_body_celestial_sigil') + '\n</m-character>')); assert.equal(mem.get(c1.backupKey).text, before);
  // independent of chest + face: add both, body stays
  const [s2] = await save({ tattoochest: 'ink chest btc og black', tattooface: 'ink face ape slime' }); assert.equal(s2, 200);
  let m = mem.get('Mml/2.mml').text; assert.match(m, /class="tattoochest"/); assert.match(m, /class="tattooface"/); assert.match(m, /ink_body_celestial_sigil\.glb" class="tattoobody"/);
  assert.ok(m.indexOf('tattoochest') < m.indexOf('tattooface') && m.indexOf('tattooface') < m.indexOf('tattoobody'), 'canonical order');
  // swap body only
  const [s3, c3] = await save({ tattoobody: 'ink_body_scifi_metallic_glow' }); assert.equal(s3, 200); m = mem.get('Mml/2.mml').text;
  assert.ok(m.includes(S('ink_body_scifi_metallic_glow')) && !m.includes('celestial') && (m.match(/class="tattoobody"/g) || []).length === 1);
  assert.ok(m.includes('class="tattoochest"') && m.includes('class="tattooface"') && m.includes('Rose+gold.glb') && m.includes('orange+bandana') && m.includes('red+laser') && m.includes('Glb/x.glb'));
  assert.match(mem.get(c3.backupKey).text, /celestial/);
  // clear body only
  const [s4] = await save({ tattoobody: null }); assert.equal(s4, 200); m = mem.get('Mml/2.mml').text; assert.ok(!m.includes('tattoobody')); assert.ok(m.includes('tattoochest') && m.includes('tattooface'));
  // clear everything -> byte-identical to original
  assert.equal((await save({ tattoochest: null, tattooface: null }))[0], 200); assert.equal(mem.get('Mml/2.mml').text, before);
  // token API exposes the slot and a round trip parses
  assert.equal((await save({ tattoobody: 'ink_body_celestial_sigil' }))[0], 200); const [, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(t.editable, true); assert.equal(t.slots.tattoobody, 'ink_body_celestial_sigil'); assert.equal(t.extra.length, 0);
  assert.equal((await save({ tattoobody: null }))[0], 200); assert.equal(mem.get('Mml/2.mml').text, before);
  // unauthenticated write refused
  cookie = ''; assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattoobody: 'ink_body_celestial_sigil' } }))[0], 401);
});
