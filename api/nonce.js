// POST {address} -> EIP-4361 (SIWE) message for the keymaster to sign. Nonce stored server-side, single-use, 5 min.
import crypto from 'node:crypto';
import { createSiweMessage } from 'viem/siwe';
import { getAddress } from 'viem';
import { handler, json, readJson, originOf, rateLimit, ip, HttpError } from '../lib/http.js';
import { KEYMASTER, CHAIN_ID, NONCE_TTL_S } from '../lib/config.js';
import * as store from '../lib/store.js';
export const POST = handler(async (req) => {
  const origin = originOf(req); await rateLimit('nonce', ip(req), 20, 600);
  const b = await readJson(req, 512); let addr;
  try { addr = getAddress(String(b.address || '')); } catch { throw new HttpError(400, 'bad address'); }
  if (addr !== KEYMASTER) throw new HttpError(403, 'This wallet is not allowed. Only the keymaster wallet can sign in.');
  const nonce = crypto.randomBytes(16).toString('hex'), now = new Date();
  const message = createSiweMessage({ domain: new URL(origin).host, address: addr, statement: 'Sign in to the AoA Avatar Editor (admin). Session: 15 min idle, 2 h max.',
    uri: origin, version: '1', chainId: CHAIN_ID, nonce, issuedAt: now, expirationTime: new Date(now.getTime() + NONCE_TTL_S * 1000) });
  await store.put(`nonce:${nonce}`, { p: 'login', message, origin }, NONCE_TTL_S);
  return json(200, { nonce, message });
});
