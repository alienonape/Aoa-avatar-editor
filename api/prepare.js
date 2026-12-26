// POST {op:'save'|'unknown'|'revert'|'restore'|'original'|'unlock', c, id, changes?, body?, backupKey?, scope?}
// original = RESET TO ORIGINAL: the token's minted MML from admin-backups/originals/<key> (see tools/originals_snapshot.mjs).
// unknown = put an Unknowns test body on an AoA token; restore = revert to the newest backup that is the original alien (no Unknown).
// Builds the new MML server-side from the allowlist, returns the diff + the exact text the wallet must sign.
// Nothing is written here.
import crypto from 'node:crypto';
import { handler, json, readJson, requireSession, issueCookie, rateLimit, HttpError } from '../lib/http.js';
import { loadToken, describe, sha256, backupPrefix, backupKey, unkUnlockKey, backupsReadable, originalKey, originalStatus } from '../lib/editor.js';
import { applyChanges, render, parse, lineDiff, slotsOf, withUnknown, isUnkFile, unkOneOfOne } from '../lib/mml.js';
import { getText, listKeys } from '../lib/s3.js';
import { KEYMASTER, NONCE_TTL_S, UNLOCK_TTL_S, liveWrites, writeKeyConfigured } from '../lib/config.js';
import * as store from '../lib/store.js';

const label = (v) => (v == null ? 'none' : v);
export const POST = handler(async (req) => {
  const s = requireSession(req, { write: true }); await rateLimit('prepare', s.sid, 120, 3600);
  const b = await readJson(req, 4096), op = String(b.op || '');
  if (!['save', 'unknown', 'revert', 'restore', 'original', 'unlock'].includes(op)) throw new HttpError(400, 'bad op');
  const t = await loadToken(b.c, b.id), d = describe(t, s), host = new URL(req.headers.get('origin')).host;
  const nonce = crypto.randomBytes(16).toString('hex'), exp = new Date(Date.now() + NONCE_TTL_S * 1000).toISOString();
  const who = t.col.key === 'aoa' ? `Alien on Ape #${t.id}` : `The Unknowns (test) ${t.id}`;
  const tail = `Signer: ${KEYMASTER}\nNonce: ${nonce}\nExpires: ${exp}`;

  if (op === 'unlock') {
    const u1 = b.scope === 'unk1of1';
    if (u1 ? t.col.key !== 'aoa' : !d.oneOfOne) throw new HttpError(400, u1 ? 'Only for Alien on Ape tokens' : 'Not a 1/1');
    const message = u1 ? `AoA Avatar Editor — UNLOCK 1/1 UNKNOWNS\nDomain: ${host}\nToken: ${who} (this token only)\nAllows: loading a 1/1 Unknowns test body onto this token\nRe-locks: after the next save or in ${UNLOCK_TTL_S / 60} min\n${tail}`
      : `AoA Avatar Editor — UNLOCK 1/1\nDomain: ${host}\nToken: ${who} (this token only)\nRe-locks: after the next save or in ${UNLOCK_TTL_S / 60} min\n${tail}`;
    await store.put(`act:${nonce}`, { p: 'unlock', sid: s.sid, k: u1 ? unkUnlockKey(t.col, t.id) : `${t.col.key}:${t.id}`, message }, NONCE_TTL_S);
    return json(200, { nonce, message }, { 'Set-Cookie': issueCookie(s) });
  }
  if (!t.doc && (op === 'save' || op === 'unknown')) throw new HttpError(422, `This MML is not in the editable format (${t.parseError}).`);
  if (op === 'save' && isUnkFile(t.doc.char.file)) throw new HttpError(409, 'An Unknown is loaded on this token. Restore the original alien first.');
  if (d.locked) throw new HttpError(423, 'This 1/1 is locked. Unlock it first (wallet signs).');

  let newText, summary; const out0 = {};
  if (op === 'save') {
    let nd; try { nd = applyChanges(t.doc, t.col, b.changes, t.runtime); } catch (e) { throw new HttpError(400, e.message); }
    newText = render(nd, t.col); const a = slotsOf(t.doc, t.col), z = slotsOf(nd, t.col);
    summary = Object.keys(z).filter((k) => a[k] !== z[k]).map((k) => ({ slot: k, from: a[k], to: z[k] }));
  } else if (op === 'unknown') {
    if (t.col.key !== 'aoa') throw new HttpError(400, 'Load an Unknown is only for Alien on Ape tokens');
    const name = String(b.body || '');
    if (!(t.runtime.unknowns || []).includes(name)) throw new HttpError(400, 'Unknown body not in unknowns_test/Glb/');
    if (unkOneOfOne(name) && !d.unk1of1Unlocked) throw new HttpError(423, 'This is a 1/1 Unknown. Unlock 1/1 Unknowns for this token first (wallet signs).');
    const nd = withUnknown(t.doc, t.col, t.id, name, t.runtime.unknowns); newText = render(nd, t.col);
    summary = [{ slot: 'body', from: d.unknown ? 'Unknown ' + d.unknown : `Alien (${t.doc.char.file}${t.doc.children.length ? ' + ' + t.doc.children.map((c) => c.file).join(', ') : ''})`, to: 'Unknown ' + name }];
  } else if (op === 'original') {
    const ok = originalKey(t), name = t.col.key === 'aoa' ? `#${t.id}` : t.id;
    const bo = await getText(ok);
    if (!bo || !bo.text) {
      const st = await originalStatus(t), rd = st.state === 'available' ? await backupsReadable() : null;
      throw new HttpError(st.state === 'missing' ? 404 : 503, st.state === 'missing'
        ? `No saved original for ${name} yet, so it can't be reset from here. (Its original isn't in admin-backups/originals/ — the originals snapshot hasn't been uploaded, or this token's original couldn't be verified.) Nothing was written.`
        : `The original for ${name} is saved but the editor can't read it yet${rd && !rd.ok ? ' — read access to admin-backups/ is still being added' : ''}. Try again in a few minutes. Nothing was written.`);
    }
    const p = parse(bo.text, t.col, t.known); if (p.error) throw new HttpError(422, `Saved original failed validation (${p.error}). Nothing was written.`);
    newText = render(p.doc, t.col); if (newText !== bo.text) throw new HttpError(422, 'Saved original is not in canonical form. Nothing was written.');
    if (t.col.key === 'aoa') { const ida = (p.doc.char.attrs.find(([k]) => k === 'id') || [])[1]; if (ida !== `alienonape-${t.id}`) throw new HttpError(422, `Saved original is not for ${name}. Nothing was written.`); }
    if (newText === t.obj.text) throw new HttpError(409, `${name} already matches its original. Nothing to reset.`);
    const a = t.doc ? slotsOf(t.doc, t.col) : {}, z = slotsOf(p.doc, t.col);
    summary = Object.keys(z).filter((k) => a[k] !== z[k]).map((k) => ({ slot: k, from: a[k] ?? null, to: z[k] }));
    if (d.unknown && !isUnkFile(p.doc.char.file)) summary.unshift({ slot: 'body', from: 'Unknown ' + d.unknown, to: `Alien (${p.doc.char.file}${p.doc.children.length ? ' + ' + p.doc.children.map((c) => c.file).join(', ') : ''})` });
    b.backupKey = ok; out0.restoreFrom = ok;
  } else {
    if (op === 'restore') { // newest backup whose MML is an alien (no Unknown body) = the original before Unknowns were loaded
      const pre = backupPrefix(t), items = (await listKeys(pre)).filter((o) => o.key.endsWith('.mml')).sort((x, y) => (x.key < y.key ? 1 : -1)).slice(0, 25);
      let found = null;
      for (const it of items) { const bo = await getText(it.key); if (!bo) continue; const p = parse(bo.text, t.col, t.known); if (!p.error && !isUnkFile(p.doc.char.file)) { found = it.key; break; } }
      if (!found) throw new HttpError(404, 'No original-alien backup found for this token');
      b.backupKey = found;
    }
    const bk = String(b.backupKey || ''), pre = backupPrefix(t);
    if (!bk.startsWith(pre) || !/^[A-Za-z0-9_-]{1,40}\.mml$/.test(bk.slice(pre.length))) throw new HttpError(400, 'bad backup key');
    const bo = await getText(bk); if (!bo) throw new HttpError(404, 'Backup not readable: the editor key needs s3:GetObject on admin-backups/*. Nothing was written.');
    const p = parse(bo.text, t.col, t.known); if (p.error) throw new HttpError(422, `Backup failed validation: ${p.error}`);
    newText = render(p.doc, t.col); if (newText !== bo.text) throw new HttpError(422, 'Backup not canonical');
    const a = t.doc ? slotsOf(t.doc, t.col) : {}, z = slotsOf(p.doc, t.col);
    summary = Object.keys(z).filter((k) => a[k] !== z[k]).map((k) => ({ slot: k, from: a[k] ?? null, to: z[k] }));
    b.backupKey = bk; out0.restoreFrom = bk;
  }
  if (newText === t.obj.text) throw new HttpError(400, 'No change');
  const diff = lineDiff(t.obj.text.replace(/\n$/, ''), newText.replace(/\n$/, ''));
  const blocked = !writeKeyConfigured() ? 'WRITE_KEY_PENDING' : t.col.key === 'aoa' && !liveWrites() ? 'LIVE_WRITES_OFF' : !(await backupsReadable()).ok ? 'UNDO_UNAVAILABLE' : null;
  const out = { ...out0, op, collection: t.col.key, id: t.id, key: t.key, target: t.col.target, diff, summary, newSha: sha256(newText), backupPrefix: backupPrefix(t), blocked };
  if (!blocked) {
    const bkey = backupKey(t);
    out.message = `AoA Avatar Editor — ${({ save: 'SAVE', unknown: 'LOAD UNKNOWN', revert: 'REVERT', restore: 'RESTORE ORIGINAL', original: 'RESET TO ORIGINAL' })[op]}\nDomain: ${host}\nTarget: ${t.col.target} ${t.key}\nToken: ${who}\n` +
      `Change: ${summary.map((x) => `${x.slot}: ${label(x.from)} -> ${label(x.to)}`).join('; ') || (op === 'original' ? 'reset to original' : 'restore backup')}\n` +
      (op === 'revert' || op === 'restore' ? `From backup: ${b.backupKey}\n` : op === 'original' ? `From original: ${b.backupKey}\n` : '') + `Current ETag: ${t.obj.etag}\nNew MML SHA-256: ${out.newSha}\nBackup first: ${bkey}\n${tail}`;
    out.nonce = nonce;
    await store.put(`act:${nonce}`, { p: op, sid: s.sid, c: t.col.key, id: t.id, key: t.key, etag: t.obj.etag, oldSha: sha256(t.obj.text), newText, bkey, summary, message: out.message }, NONCE_TTL_S);
  }
  return json(200, out, { 'Set-Cookie': issueCookie(s) });
});
