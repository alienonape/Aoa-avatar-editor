// POST {nonce, signature} -> verifies the SIWE signature (keymaster only, ApeChain 33139), issues the session cookie.
import { parseSiweMessage, validateSiweMessage } from 'viem/siwe';
import { verifyMessage } from 'viem';
import { handler, json, readJson, originOf, rateLimit, ip, HttpError, newSession, issueCookie, csrfFor } from '../lib/http.js';
import { KEYMASTER, CHAIN_ID } from '../lib/config.js';
import * as store from '../lib/store.js';
export const POST = handler(async (req) => {
  const origin = originOf(req); await rateLimit('login', ip(req), 8, 900);
  const b = await readJson(req, 1024);
  const nonce = String(b.nonce || ''), sig = String(b.signature || '');
  if (!/^[a-f0-9]{32}$/.test(nonce) || !/^0x[0-9a-fA-F]{130}$/.test(sig)) throw new HttpError(400, 'bad request');
  const rec = await store.take(`nonce:${nonce}`);                    // single use, even if verification fails
  if (!rec || rec.p !== 'login' || rec.origin !== origin) throw new HttpError(401, 'Sign-in request expired. Try again.');
  const m = parseSiweMessage(rec.message);
  if (!validateSiweMessage({ message: m, address: KEYMASTER, domain: new URL(origin).host, nonce, time: new Date() }) || m.chainId !== CHAIN_ID)
    throw new HttpError(401, 'Sign-in message invalid or expired');
  const ok = await verifyMessage({ address: KEYMASTER, message: rec.message, signature: sig }).catch(() => false);
  if (!ok) { console.warn('[editor] login rejected: signature not from keymaster', ip(req)); throw new HttpError(403, 'Signature is not from the keymaster wallet'); }
  const s = newSession(KEYMASTER);
  console.log('[editor] login ok', KEYMASTER, ip(req));
  return json(200, { ok: true, address: KEYMASTER, csrf: csrfFor(s) }, { 'Set-Cookie': issueCookie(s) });
});
