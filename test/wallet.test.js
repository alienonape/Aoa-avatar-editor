// "My wallet": read-only ERC721Enumerable reads (mocked RPC client), session required, cached server-side.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, writeKeyConfigured: () => true } });
const viem = await import('viem'); const calls = [];
const HELD = [2513, 7, 2, 3333];
mock.module('viem', { namedExports: { ...viem, createPublicClient: () => ({
  readContract: async (a) => { calls.push(a.functionName); assert.equal(a.address, '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6'); assert.equal(a.args[0], admin.address); return BigInt(HELD.length); },
  multicall: async ({ contracts }) => { calls.push('multicall'); return contracts.map((c) => { assert.equal(c.functionName, 'tokenOfOwnerByIndex'); return BigInt(HELD[Number(c.args[1])]); }); },
}) } });
const mem = new Map([['Mml/2.mml', fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8')], ['Mml/7.mml', fs.readFileSync('/tmp/aoa_mml/7.mml', 'utf8')], ['Mml/2513.mml', fs.readFileSync('/tmp/aoa_mml/2513.mml', 'utf8')],
  ['Mml/3333.mml', '<m-character src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/unknown_regular_rigtest.glb" id="alienonape-3333" name="Alien on Ape #3333">\n</m-character>\n']]);
mock.module('../lib/s3.js', { namedExports: {
  getText: async (k) => (mem.has(k) ? { text: mem.get(k), etag: '"x"' } : null),
  listKeys: async (p) => ['unknowns_test/Glb/unknown_regular_rigtest.glb'].filter((k) => k.startsWith(p)).map((key) => ({ key })),
  putBackup: async () => { throw new Error('no writes'); }, putMml: async () => { throw new Error('no writes'); },
} });
const { GET: wallet } = await import('../api/wallet.js'), { GET: tiles } = await import('../api/tiles.js');
const { POST: nonce } = await import('../api/nonce.js'), { POST: login } = await import('../api/login.js');
let cookie;
test('wallet requires a session', async () => { assert.equal((await wallet(req('GET', '/api/wallet'))).status, 401); assert.equal((await tiles(req('GET', '/api/tiles?ids=1'))).status, 401); });
test('wallet lists held ids (sorted) with tile info, then serves from cache', async () => {
  const nn = await (await nonce(req('POST', '/api/nonce', { body: { address: admin.address } }))).json();
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } })); cookie = cookieOf(r);
  const w = await (await wallet(req('GET', '/api/wallet', { cookie }))).json();
  assert.deepEqual(w.ids, [2, 7, 2513, 3333]); assert.equal(w.balance, 4); assert.equal(w.chainId, 33139); assert.equal(w.cached, false);
  const t = Object.fromEntries(w.tiles.map((x) => [x.id, x]));
  assert.equal(t[2].skin, 'x'); assert.equal(t[2513].oneOfOne, true); assert.equal(t[3333].unknown, 'unknown_regular_rigtest');
  const w2 = await (await wallet(req('GET', '/api/wallet', { cookie }))).json(); assert.equal(w2.cached, true);
  assert.deepEqual(calls, ['balanceOf', 'multicall'], 'second call served from server cache');
  assert.ok(!JSON.stringify(w).toLowerCase().includes('0x3c10ff39'), 'never the other wallet');
});
test('tiles endpoint validates ids', async () => {
  assert.equal((await tiles(req('GET', '/api/tiles?ids=1,../2', { cookie }))).status, 400);
  assert.equal((await tiles(req('GET', '/api/tiles?ids=' + Array.from({ length: 49 }, (_, i) => i + 1).join(','), { cookie }))).status, 400);
  const j = await (await tiles(req('GET', '/api/tiles?ids=2,7', { cookie }))).json(); assert.equal(j.tiles.length, 2);
});
