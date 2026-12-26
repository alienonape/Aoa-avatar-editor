// Uses the REAL config (keymaster hard-coded). A throwaway wallet must be rejected everywhere.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const { POST: nonce } = await import('../api/nonce.js'); const { POST: login } = await import('../api/login.js');
const { POST: prepare } = await import('../api/prepare.js'); const { POST: commit } = await import('../api/commit.js');
const { GET: token } = await import('../api/token.js'); const { GET: session } = await import('../api/session.js');
const KM = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
const evil = privateKeyToAccount(generatePrivateKey());

test('throwaway wallet cannot get a nonce', async () => {
  const r = await nonce(req('POST', '/api/nonce', { body: { address: evil.address } })); assert.equal(r.status, 403);
});
test('throwaway wallet signing the keymaster SIWE message is rejected (403) and the nonce is burned', async () => {
  const n = await (await nonce(req('POST', '/api/nonce', { body: { address: KM } }))).json();
  assert.match(n.message, /^editor\.alienonape\.com wants you to sign in with your Ethereum account:\n0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3\n/);
  assert.match(n.message, /Chain ID: 33139/);
  const signature = await evil.signMessage({ message: n.message });
  const r = await login(req('POST', '/api/login', { body: { nonce: n.nonce, signature } })); assert.equal(r.status, 403); assert.equal(r.headers.getSetCookie().length, 0);
  const again = await login(req('POST', '/api/login', { body: { nonce: n.nonce, signature } })); assert.equal(again.status, 401, 'nonce single-use');
});
test('origin, content-type and cross-site checks on login', async () => {
  assert.equal((await nonce(req('POST', '/api/nonce', { body: { address: KM }, origin: 'https://evil.example' }))).status, 403);
  assert.equal((await nonce(req('POST', '/api/nonce', { body: { address: KM }, origin: null }))).status, 403);
  assert.equal((await nonce(req('POST', '/api/nonce', { body: 'address=x', ct: 'application/x-www-form-urlencoded' }))).status, 415);
  assert.equal((await nonce(req('POST', '/api/nonce', { body: { address: KM }, sfs: 'cross-site' }))).status, 403);
});
test('unauthenticated reads/writes -> 401', async () => {
  assert.equal((await token(req('GET', '/api/token?c=aoa&id=2'))).status, 401);
  assert.equal((await prepare(req('POST', '/api/prepare', { body: { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } } }))).status, 401);
  assert.equal((await commit(req('POST', '/api/commit', { body: { nonce: 'a'.repeat(32), signature: '0x' + '1'.repeat(130) } }))).status, 401);
  assert.equal((await (await session(req('GET', '/api/session'))).json()).signedIn, false);
});
test('forged / tampered cookies -> 401', async () => {
  const fake = Buffer.from(JSON.stringify({ a: KM, sid: 'x', iat: Math.floor(Date.now() / 1000), lst: Math.floor(Date.now() / 1000), unl: [] })).toString('base64url');
  for (const c of [`__Host-aoa_editor=${fake}.AAAA`, `__Host-aoa_editor=${fake}`, '__Host-aoa_editor=garbage'])
    assert.equal((await prepare(req('POST', '/api/prepare', { cookie: c, csrf: 'x', body: { op: 'save', c: 'aoa', id: '2', changes: { eyes: 'gold glow' } } }))).status, 401);
});
