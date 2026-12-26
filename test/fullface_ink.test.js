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
  'unknowns_test/Glb/ink_body_celestial_sigil.glb', 'unknowns_test/Glb/ink_body_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink+chest+btc+og+black.glb', 'unknowns_test/Glb/ink+face+ape+slime.glb', 'unknowns_test/Glb/ink_face_celestial_sigil.glb', 'unknowns_test/Glb/ink_face_scifi_metallic_glow.glb', 'unknowns_test/Glb/ink_face_bold_blackwork.glb'];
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

const SF = (m) => '  <m-model src="' + BASE + 'unknowns_test/Glb/' + m + '.glb" class="tattooface"></m-model>';
const FULL = ['ink_face_celestial_sigil', 'ink_face_scifi_metallic_glow', 'ink_face_bold_blackwork'];
test('login', async () => { const [, nn] = await P(nonce, '/api/nonce', { address: admin.address });
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } })); assert.equal(r.status, 200); cookie = cookieOf(r); csrf = (await r.json()).csrf; });
test('tattooface allowlist: 20 logo faces + the 3 full-face traits; body/chest lists unchanged; bad values refused', async () => {
  const { COLLECTIONS } = await import('../lib/mml.js'); const s = COLLECTIONS.aoa.slots;
  assert.equal(s.tattooface.values.length, 23); for (const f of FULL) assert.ok(s.tattooface.values.includes(f), f);
  assert.ok(s.tattooface.values.includes('ink face btc og black') && s.tattooface.values.includes('ink face ape plasma pink'), 'existing Face Ink kept');
  assert.equal(s.tattoochest.values.length, 20); assert.deepEqual(s.tattoobody.values, ['ink_body_celestial_sigil', 'ink_body_scifi_metallic_glow']);
  assert.ok(!s.tattoochest.values.some((v) => /^ink_face_/.test(v)) && !s.tattoobody.values.some((v) => /^ink_face_/.test(v)));
  for (const bad of ['ink_face_nope', 'ink face celestial sigil', '../ink_face_celestial_sigil', 'ink_face_celestial_sigil.glb', 'ink_body_celestial_sigil', '']) assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattooface: bad } }))[0], 400, bad);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattoobody: 'ink_face_celestial_sigil' } }))[0], 400);
  assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattoochest: 'ink_face_bold_blackwork' } }))[0], 400);
  const opts = await import('../public/tattoo_options.js'); assert.equal(opts.TATTOO_OPTIONS.tattooface.length, 23);
  for (const f of FULL) assert.ok(fs.existsSync(new URL('../public/thumbs/tattooface_' + f + '.png', import.meta.url)), 'thumb ' + f);
});
test('ink_face_* are NOT UNKNOWN / MINI bodies; 27 Minis listed; cannot be loaded as a body', async () => {
  const [st, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(st, 200);
  const names = t.options.unknowns.map((u) => u.name); assert.equal(names.filter((x) => /^mini_alien_/.test(x)).length, 27);
  assert.ok(!names.some((x) => /^ink[_+ ]/.test(x)), 'no ink files in body list');
  for (const body of FULL) assert.equal((await P(prepare, '/api/prepare', { op: 'unknown', c: 'aoa', id: '2', body }))[0], 400, body);
  const unk = await import('../lib/editor.js'); const files = await unk.unkGlbFiles(); assert.ok(!files.some((f) => /^ink/.test(f)));
});
test('equip each full face -> pair with matching BODY INK -> clear on #2: exact MML, keymaster sig enforced, backup first', async () => {
  const evil = privateKeyToAccount(generatePrivateKey()); const before = mem.get('Mml/2.mml').text;
  const [bs, bp] = await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattooface: 'ink_face_celestial_sigil' } }); assert.equal(bs, 200);
  assert.equal((await P(commit, '/api/commit', { nonce: bp.nonce, signature: await evil.signMessage({ message: bp.message }) }))[0], 403); assert.equal(mem.get('Mml/2.mml').text, before);
  for (const f of FULL) {
    order.length = 0; const [s1, c1] = await save({ tattooface: f }); assert.equal(s1, 200, JSON.stringify(c1)); assert.deepEqual(order, ['backup', 'write']);
    assert.equal(mem.get('Mml/2.mml').text, before.replace('</m-character>', SF(f) + '\n</m-character>'), f);
  }
  const [s2] = await save({ tattooface: 'ink_face_scifi_metallic_glow', tattoobody: 'ink_body_scifi_metallic_glow' }); assert.equal(s2, 200);
  let m = mem.get('Mml/2.mml').text; assert.ok(m.includes(SF('ink_face_scifi_metallic_glow')) && m.includes('ink_body_scifi_metallic_glow.glb" class="tattoobody"'));
  assert.ok(m.indexOf('tattooface') < m.indexOf('tattoobody') && (m.match(/class="tattooface"/g) || []).length === 1);
  const [s3] = await save({ tattooface: 'ink_face_celestial_sigil', tattoobody: 'ink_body_celestial_sigil' }); assert.equal(s3, 200); m = mem.get('Mml/2.mml').text;
  assert.ok(m.includes(SF('ink_face_celestial_sigil')) && m.includes('ink_body_celestial_sigil') && !m.includes('scifi'));
  const [, t] = await G(token, '/api/token?c=aoa&id=2'); assert.equal(t.slots.tattooface, 'ink_face_celestial_sigil'); assert.equal(t.slots.tattoobody, 'ink_body_celestial_sigil'); assert.equal(t.extra.length, 0);
  assert.equal((await save({ tattooface: 'ink face btc og black' }))[0], 200); assert.ok(mem.get('Mml/2.mml').text.includes('ink+face+btc+og+black.glb'), 'logo Face Ink still works');
  assert.equal((await save({ tattooface: null, tattoobody: null }))[0], 200); assert.equal(mem.get('Mml/2.mml').text, before, 'byte-identical after clear');
  cookie = ''; assert.equal((await P(prepare, '/api/prepare', { op: 'save', c: 'aoa', id: '2', changes: { tattooface: 'ink_face_bold_blackwork' } }))[0], 401);
});
