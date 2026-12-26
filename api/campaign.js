// POST /api/campaign {step}: keymaster-only bulk edits (see lib/campaign.js).
//   preview {sel, action, fresh?} -> change list + skipped + message/nonce (nothing written)
//   start   {nonce, signature}    -> verifies ONE signature, writes the signed record, returns cid
//   run     {cid}                 -> processes the next chunk (backup-first, If-Match); call until done (resume-safe)
//   status  {cid}                 -> progress / results (resume after the phone closes)
import crypto from 'node:crypto';
import { handler, json, readJson, requireSession, issueCookie, rateLimit, HttpError } from '../lib/http.js';
import { plan, message, start, runNext, status, listHash, gate, newCid } from '../lib/campaign.js';
import { NONCE_TTL_S } from '../lib/config.js';
import * as store from '../lib/store.js';
export const POST = handler(async (req) => {
  const s = requireSession(req, { write: true }); const b = await readJson(req, 64 * 1024), step = String(b.step || '');
  const out = (body) => json(200, body, { 'Set-Cookie': issueCookie(s) });
  if (step === 'preview') {
    await rateLimit('camp-prev', s.sid, 60, 3600);
    const pl = await plan({ sel: b.sel, action: b.action, fresh: !!b.fresh });
    const blocked = await gate(), cid = newCid(), nonce = crypto.randomBytes(16).toString('hex'), exp = new Date(Date.now() + NONCE_TTL_S * 1000).toISOString();
    const plan_ = pl.rows.map(({ id, etag, before, after, src, ch }) => ({ id, etag, before, after, ...(src ? { src } : {}), ch })), hash = listHash(plan_);
    const sk = pl.skipped, skippedCounts = { oneofone: sk.oneofone, custom: sk.custom.length, noOriginal: sk.noOriginal.length, already: sk.already.length, notEditable: sk.notEditable.length, notWearing: sk.notWearing, changedSince: sk.changedSince.length };
    const res = { cid, action: pl.action, selText: pl.selText, indexAt: pl.indexAt, snap: pl.snap, tierSummary: pl.tierSummary, selected: pl.selected, count: plan_.length, hash,
      rows: pl.rows.map((r) => ({ id: r.id, ch: r.ch })),
      samples: [...new Set([0, Math.floor(pl.rows.length / 2), pl.rows.length - 1])].filter((i) => pl.rows[i] && pl.rows[i].z).map((i) => ({ id: pl.rows[i].id, before: pl.rows[i].s, after: pl.rows[i].z })),
      // 1/1s: count only, never which ids
      skipped: { oneofone: sk.oneofone, custom: sk.custom, noOriginal: sk.noOriginal, already: sk.already, notEditable: sk.notEditable, notWearing: sk.notWearing, changedSince: sk.changedSince }, blocked };
    if (!blocked && plan_.length) {
      const host = new URL(req.headers.get('origin')).host;
      res.message = message({ host, cid, nonce, exp, pl, hash }); res.nonce = nonce;
      await store.put(`camp:${nonce}`, { sid: s.sid, cid, action: pl.action, selText: pl.selText, snap: pl.snap, indexAt: pl.indexAt, skippedCounts, plan: plan_, hash, message: res.message }, NONCE_TTL_S);
    }
    return out(res);
  }
  if (step === 'start') {
    await rateLimit('camp-start', s.sid, 20, 3600);
    const nonce = String(b.nonce || ''), sig = String(b.signature || '');
    if (!/^[a-f0-9]{32}$/.test(nonce) || !/^0x[0-9a-fA-F]{130}$/.test(sig)) throw new HttpError(400, 'bad request');
    const rec = await store.take(`camp:${nonce}`); if (!rec || rec.sid !== s.sid) throw new HttpError(401, 'Signature request expired. Preview again.');
    return out(await start(rec, sig));
  }
  if (step === 'run') { await rateLimit('camp-run', s.sid, 600, 3600); return out(await runNext(String(b.cid || ''))); }
  if (step === 'status') { await rateLimit('camp-status', s.sid, 600, 3600); return out(await status(String(b.cid || ''))); }
  throw new HttpError(400, 'bad step');
});
