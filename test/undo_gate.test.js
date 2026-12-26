// If the editor key cannot READ admin-backups/ (undo/restore would fail), every write is refused: blocked 'UNDO_UNAVAILABLE', no signable message.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => true, writeKeyConfigured: () => true } });
const T2 = fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'); let wrote = 0;
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => (k === 'Mml/2.mml' ? { text: T2, etag: '"e1"' } : null), // backups exist but read back as nothing
  listKeys: async (p) => (p === 'admin-backups/Mml/' ? [{ key: 'admin-backups/Mml/2/2026-10-30T00-00-00Z_x.mml', size: 300 }] : p === 'unknowns_test/Glb/' ? [{ key: 'unknowns_test/Glb/unknown_regular_rigtest.glb' }] : []),
  putBackup: async () => { wrote++; }, putMml: async () => { wrote++; } } });
const A = async (m) => import(`../api/${m}.js`);
const { POST: nonce } = await A('nonce'), { POST: login } = await A('login'), { POST: prepare } = await A('prepare');
test('undo unavailable -> writes refused', async () => {
  let r = await nonce(req('POST', '/api/nonce', { body: { address: admin.address } })); let cookie = cookieOf(r); const nn = await r.json();
  r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) }, cookie })); cookie = cookieOf(r); const { csrf } = await r.json();
  for (const body of [{ op: 'unknown', c: 'aoa', id: '2', body: 'unknown_regular_rigtest' }, { op: 'save', c: 'aoa', id: '2', changes: { headwear: null } }]) {
    const p = await prepare(req('POST', '/api/prepare', { body, cookie, csrf })); const j = await p.json();
    assert.equal(p.status, 200, JSON.stringify(j)); assert.equal(j.blocked, 'UNDO_UNAVAILABLE'); assert.equal(j.message, undefined); assert.equal(j.nonce, undefined); }
  assert.equal(wrote, 0);
});
