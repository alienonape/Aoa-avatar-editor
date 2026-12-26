// POST {nonce, signature}: fresh keymaster signature over the exact prepared action, then
// backup -> conditional PutObject (If-Match) -> audit log. Single-use nonce.
import { verifyMessage } from 'viem';
import { handler, json, readJson, requireSession, issueCookie, rateLimit, HttpError, ip } from '../lib/http.js';
import { loadToken, describe, sha256 } from '../lib/editor.js';
import { parse, render } from '../lib/mml.js';
import { putBackup, putMml } from '../lib/s3.js';
import { KEYMASTER, UNLOCK_TTL_S, liveWrites, writeKeyConfigured } from '../lib/config.js';
import * as store from '../lib/store.js';
export const POST = handler(async (req) => {
  const s = requireSession(req, { write: true }); await rateLimit('commit', s.sid, 30, 3600); await rateLimit('commit-ip', ip(req), 40, 3600);
  const b = await readJson(req, 1024), nonce = String(b.nonce || ''), sig = String(b.signature || '');
  if (!/^[a-f0-9]{32}$/.test(nonce) || !/^0x[0-9a-fA-F]{130}$/.test(sig)) throw new HttpError(400, 'bad request');
  const rec = await store.take(`act:${nonce}`);
  if (!rec || rec.sid !== s.sid) throw new HttpError(401, 'Signature request expired. Prepare it again.');
  const ok = await verifyMessage({ address: KEYMASTER, message: rec.message, signature: sig }).catch(() => false);
  if (!ok) { console.warn('[editor] commit rejected: bad signature', rec.p, rec.key || rec.k); throw new HttpError(403, 'Signature is not from the keymaster wallet'); }
  const now = Math.floor(Date.now() / 1000);
  if (rec.p === 'unlock') {
    s.unl = [...s.unl.filter((u) => u.k !== rec.k), { k: rec.k, exp: now + UNLOCK_TTL_S }];
    console.log('[editor] audit', JSON.stringify({ op: 'unlock', k: rec.k, wallet: KEYMASTER, ip: ip(req), at: new Date().toISOString() }));
    return json(200, { ok: true, unlocked: rec.k }, { 'Set-Cookie': issueCookie(s) });
  }
  if (!writeKeyConfigured()) throw new HttpError(503, 'Write key not configured');
  if (rec.c === 'aoa' && !liveWrites()) throw new HttpError(403, 'Live AoA writes are switched off');
  const t = await loadToken(rec.c, rec.id), d = describe(t, s);
  if (t.obj.etag !== rec.etag || sha256(t.obj.text) !== rec.oldSha) throw new HttpError(409, 'File changed since preview. Reload and try again.');
  if (d.locked) throw new HttpError(423, '1/1 is locked');
  const p = parse(rec.newText, t.col, t.known); if (p.error || render(p.doc, t.col) !== rec.newText) throw new HttpError(422, 'New MML failed validation');
  await putBackup(rec.bkey, t.obj.text, { wallet: KEYMASTER, op: rec.p, 'prev-etag': String(t.obj.etag || '').replace(/"/g, ''), 'new-sha256': sha256(rec.newText) });
  const w = await putMml(t.key, rec.newText, t.obj.etag);
  s.unl = s.unl.filter((u) => u.k !== `${rec.c}:${rec.id}` && u.k !== `${rec.c}:${rec.id}:u1`);   // 1/1 (and 1/1-Unknowns) re-lock after a save
  await store.del(`tile:${rec.c}:${rec.id}`).catch(() => {});
  console.log('[editor] audit', JSON.stringify({ op: rec.p, key: t.key, backup: rec.bkey, summary: rec.summary, before: rec.oldSha, after: sha256(rec.newText), etag: w.etag, versionId: w.versionId, wallet: KEYMASTER, ip: ip(req), at: new Date().toISOString() }));
  return json(200, { ok: true, op: rec.p, key: t.key, backupKey: rec.bkey, etag: w.etag, versionId: w.versionId || null, summary: rec.summary }, { 'Set-Cookie': issueCookie(s) });
});
