// CAMPAIGNS (bulk edits): one action on many live Alien on Ape tokens, ONE keymaster signature.
// preview  -> select tokens (trait / holder tier / wallets / token list / all, + stacked trait filter) from a cached
//             snapshot of the live MMLs, build the exact change list (id, before ETag, before MD5, after MD5) and its SHA-256.
// start    -> verify the signature over the summary + that SHA-256, write the signed record admin-backups/campaigns/<cid>.json.
// run      -> next chunk of CHUNK tokens: re-read, skip if changed since preview, backup to admin-backups/Mml/<id>/…_c<cid>.mml,
//             conditional PutObject (If-Match), then write admin-backups/campaigns/<cid>/chunk-NNNN.json. Resumable from S3 alone.
// undo     -> a new campaign (action 'undo') whose change list restores each token's pre-campaign backup (skips tokens changed since).
// 1/1s are ALWAYS skipped (counted, never listed). Unknown bodies are never loaded by a campaign. Marketplace sync: OFF.
import crypto from 'node:crypto';
import { verifyMessage } from 'viem';
import { getText, listKeys, putBackup, putMml, putJson } from './s3.js';
import { getCollection, parse, render, slotsOf, applyChanges, isUnkFile } from './mml.js';
import { knownFor, md5, sha256, backupsReadable, backupKey } from './editor.js';
import { holderSnapshot, selectTokens, holdersByWallet, normTiers } from './holders.js';
import { KEYMASTER, liveWrites, writeKeyConfigured } from './config.js';
import { HttpError } from './http.js';
import * as store from './store.js';

export const SUPPLY = 3333, CHUNK = 50, INDEX_TTL_S = 600, READ_CONC = 48, WRITE_CONC = 8;
const col = getCollection('aoa');
const recKey = (cid) => `admin-backups/campaigns/${cid}.json`;
const chunkKey = (cid, i) => `admin-backups/campaigns/${cid}/chunk-${String(i).padStart(4, '0')}.json`;
const validCid = (cid) => /^[a-f0-9]{8}$/.test(String(cid || ''));
export async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const j = i++; out[j] = await fn(items[j], j); } }));
  return out;
}
export const gate = async () => (!writeKeyConfigured() ? 'WRITE_KEY_PENDING' : !liveWrites() ? 'LIVE_WRITES_OFF' : !(await backupsReadable()).ok ? 'UNDO_UNAVAILABLE' : null);

// ---- live MML snapshot (trait data). kind: ok | oneofone | custom (Unknown body on it) | unparsed | missing ----
let memIdx = null;
export async function liveIndex({ fresh = false } = {}) {
  if (!fresh) { if (memIdx && memIdx.exp > Date.now()) return memIdx.v; const hit = await store.get('campidx:aoa'); if (hit) { memIdx = { v: hit, exp: Date.now() + 60e3 }; return hit; } }
  const { known } = await knownFor(col), items = {};
  await pool(Array.from({ length: SUPPLY }, (_, i) => i + 1), READ_CONC, async (id) => {
    const o = await getText(`Mml/${id}.mml`); if (!o) { items[id] = { k: 'missing' }; return; }
    const p = parse(o.text, col, known), m = md5(o.text);
    if (p.error) { items[id] = { k: 'unparsed', md5: m, etag: o.etag }; return; }
    items[id] = { k: isUnkFile(p.doc.char.file) ? 'custom' : col.isOneOfOne(p.doc) ? 'oneofone' : 'ok', md5: m, etag: o.etag, s: slotsOf(p.doc, col), text: o.text };
  });
  const v = { at: new Date().toISOString(), items };
  memIdx = { v, exp: Date.now() + INDEX_TTL_S * 1000 }; await store.put('campidx:aoa', v, INDEX_TTL_S).catch(() => {});
  return v;
}
export const dropIndex = async () => { memIdx = null; await store.del('campidx:aoa').catch(() => {}); };

// ---- actions ----
const lab = (v) => (v == null ? 'none' : v);
export function normAction(a) {
  a = a && typeof a === 'object' ? a : {}; const op = String(a.op || '');
  const slotOk = (s) => Object.hasOwn(col.slots, s);
  const valOk = (s, v) => (v === null ? !!col.slots[s].nullable : typeof v === 'string' && col.slots[s].values.includes(v));
  const v = (x) => (x === '' || x === undefined ? null : x);
  if (op === 'original') return { op };
  if (op === 'set') { const slot = String(a.slot || ''), value = v(a.value); if (!slotOk(slot) || !valOk(slot, value)) throw new HttpError(400, 'Trait value not allowed'); return { op, slot, value }; }
  if (op === 'swap') { const slot = String(a.slot || ''), from = v(a.from), to = v(a.to); if (!slotOk(slot) || !valOk(slot, from) || !valOk(slot, to) || from === to) throw new HttpError(400, 'Swap needs two different allowed values'); return { op, slot, from, to }; }
  if (op === 'undo') { if (!validCid(a.of)) throw new HttpError(400, 'bad campaign id'); return { op, of: a.of }; }
  throw new HttpError(400, 'bad action');
}
export const actionText = (a) => (a.op === 'original' ? 'RESET TO ORIGINAL' : a.op === 'set' ? `SET ${a.slot} -> ${lab(a.value)}` : a.op === 'swap' ? `SWAP ${a.slot}: ${lab(a.from)} -> ${lab(a.to)} (only where ${lab(a.from)} is present)` : `UNDO CAMPAIGN ${a.of}`);
const TIERN = { whale: 'Whale', mid: 'Mid', single: 'Single' };
export function selectionText(sel, snap) {
  const t = sel.by === 'tier' || sel.by === 'wallets' ? normTiers(sel.tiers) : null;
  let s = sel.by === 'all' ? 'All 1-3333' : sel.by === 'trait' ? `Trait ${sel.slot} = ${lab(sel.value === '' ? null : sel.value)}`
    : sel.by === 'tokens' ? 'Token list' : sel.by === 'wallets' ? 'Pasted wallets'
    : `Holder tier ${TIERN[sel.tier]} (${sel.tier === 'whale' ? `${t.whale}+` : sel.tier === 'mid' ? `${t.mid}-${t.whale - 1}` : `1-${t.mid - 1}`})`;
  if (sel.and && sel.and.slot) s += ` AND ${sel.and.slot} = ${lab(sel.and.value === '' ? null : sel.and.value)}`;
  if (snap) s += ` · ApeChain block ${snap.block} (${snap.blockTime})`;
  return s;
}
export const lineOf = (e) => [e.id, e.etag || '', e.before, e.after, e.src || ''].join('|');
export const listHash = (plan) => sha256(plan.map(lineOf).join('\n'));

async function readCampaign(cid) {
  if (!validCid(cid)) throw new HttpError(400, 'bad campaign id');
  const o = await getText(recKey(cid)); if (!o) throw new HttpError(404, 'Campaign record not found');
  let r; try { r = JSON.parse(o.text); } catch { throw new HttpError(422, 'Campaign record unreadable'); }
  return r;
}
async function readChunks(cid) {
  const keys = (await listKeys(`admin-backups/campaigns/${cid}/`, 200)).map((x) => x.key).filter((k) => /\/chunk-\d{4}\.json$/.test(k)).sort();
  const out = [];
  for (const k of keys) { const o = await getText(k); if (o) { try { out.push({ i: +/chunk-(\d{4})/.exec(k)[1], ...JSON.parse(o.text) }); } catch {} } }
  return out;
}

// ---- preview: selection -> exact change list ----
export async function plan({ sel, action, fresh = false }) {
  action = normAction(action); sel = sel && typeof sel === 'object' ? sel : {};
  const idx = await liveIndex({ fresh }), items = idx.items;
  const skipped = { oneofone: 0, custom: [], noOriginal: [], already: [], notEditable: [], notWearing: 0, changedSince: [] };
  const rows = []; let snap = null, selected = 0, tierSummary = null;

  if (action.op === 'undo') {
    const rec = await readCampaign(action.of); if (rec.action.op === 'undo') throw new HttpError(400, 'An undo campaign cannot be undone from here (use per-token history).');
    const done = (await readChunks(action.of)).flatMap((c) => c.results).filter((r) => (r.st === 'written' || r.st === 'already') && r.bk);
    selected = done.length;
    const cur = await pool(done, READ_CONC, async (r) => ({ r, o: await getText(`Mml/${r.id}.mml`) }));
    for (const { r, o } of cur) {
      if (!o || md5(o.text) !== r.after) { skipped.changedSince.push(r.id); continue; }
      rows.push({ id: r.id, etag: o.etag, before: r.after, after: r.before, src: r.bk, ch: r.ch ? r.ch.map(([s, a, b]) => [s, b, a]) : [] });
    }
    rows.sort((a, b) => a.id - b.id);
    return { action, sel: { by: 'undo', of: action.of }, selText: `Tokens written by campaign ${action.of}`, indexAt: idx.at, selected, rows, skipped, snap: null };
  }

  if (!['all', 'trait', 'tier', 'wallets', 'tokens'].includes(sel.by)) throw new HttpError(400, 'Pick how to select tokens');
  if (sel.by === 'tier' || sel.by === 'wallets') { snap = await holderSnapshot(); tierSummary = holdersByWallet(snap, sel.tiers).summary; }
  const ids = selectTokens(sel, { snap, slotsOf: (id) => (items[id] && items[id].s) || null });
  selected = ids.length;
  const cands = [];
  for (const id of ids) {
    const it = items[id];
    if (!it || it.k === 'missing' || it.k === 'unparsed') { skipped.notEditable.push(id); continue; }
    if (it.k === 'oneofone') { skipped.oneofone++; continue; }
    if (it.k === 'custom') { skipped.custom.push(id); continue; }
    if (action.op === 'swap' && (it.s[action.slot] ?? null) !== action.from) { skipped.notWearing++; continue; }
    cands.push(id);
  }
  const { known } = await knownFor(col);
  const built = await pool(cands, READ_CONC, async (id) => {
    const it = items[id], doc = parse(it.text, col, known).doc;
    if (action.op === 'original') {
      const o = await getText(`admin-backups/originals/Mml/${id}.mml`); if (!o || !o.text) return { id, skip: 'noOriginal' };
      const p = parse(o.text, col, known); if (p.error || render(p.doc, col) !== o.text) return { id, skip: 'noOriginal' };
      if ((p.doc.char.attrs.find(([k]) => k === 'id') || [])[1] !== `alienonape-${id}`) return { id, skip: 'noOriginal' };
      if (col.isOneOfOne(p.doc) || isUnkFile(p.doc.char.file)) return { id, skip: 'oneofone' };
      return { id, newText: o.text, z: slotsOf(p.doc, col) };
    }
    const nd = applyChanges(doc, col, { [action.slot]: action.op === 'set' ? action.value : action.to });
    return { id, newText: render(nd, col), z: slotsOf(nd, col) };
  });
  for (const b of built) {
    if (b.skip === 'oneofone') { skipped.oneofone++; continue; }
    if (b.skip) { skipped[b.skip].push(b.id); continue; }
    const it = items[b.id], after = md5(b.newText);
    if (after === it.md5) { skipped.already.push(b.id); continue; }
    rows.push({ id: b.id, etag: it.etag, before: it.md5, after, s: it.s, z: b.z, ch: Object.keys(b.z).filter((k) => (it.s[k] ?? null) !== (b.z[k] ?? null)).map((k) => [k, it.s[k] ?? null, b.z[k] ?? null]) });
  }
  return { action, sel, selText: selectionText(sel, snap), indexAt: idx.at, selected, rows, skipped, tierSummary,
    snap: snap && { chainId: snap.chainId, contract: snap.contract, block: snap.block, blockTime: snap.blockTime, at: snap.at, cached: !!snap.cached } };
}
export function message({ host, cid, nonce, exp, pl, hash }) {
  const sk = pl.skipped, ids = pl.rows.map((r) => r.id);
  return `AoA Avatar Editor — CAMPAIGN\nDomain: ${host}\nCampaign: ${cid}\nAction: ${actionText(pl.action)}\nSelection: ${pl.selText}\n` +
    `Target: LIVE Mml/ · ${ids.length} token${ids.length === 1 ? '' : 's'}${ids.length ? ` (#${ids[0]}…#${ids[ids.length - 1]})` : ''}\n` +
    `Skipped: 1/1 ${sk.oneofone}, custom body ${sk.custom.length}, no saved original ${sk.noOriginal.length}, already ${sk.already.length}, not editable ${sk.notEditable.length}${pl.action.op === 'undo' ? `, changed since campaign ${sk.changedSince.length}` : ''}\n` +
    `Change list SHA-256: ${hash}\nBackup first: admin-backups/Mml/<id>/…_c${cid}.mml\nRecord: admin-backups/campaigns/${cid}.json\nMarketplace sync: OFF\nSigner: ${KEYMASTER}\nNonce: ${nonce}\nExpires: ${exp}`;
}
// Recheck a stored/signed record: signature from the keymaster over the message, message carries the SHA-256 of the list.
export async function verifyRecord(r) {
  const h = listHash(r.plan);
  if (h !== r.hash || !r.message.includes(`\nChange list SHA-256: ${h}\n`) || !r.message.includes(`\nCampaign: ${r.cid}\n`)) throw new HttpError(409, 'Change list does not match the signed SHA-256. Refused; nothing written.');
  const ok = await verifyMessage({ address: KEYMASTER, message: r.message, signature: r.signature }).catch(() => false);
  if (!ok) throw new HttpError(403, 'Campaign signature is not from the keymaster wallet');
}
export async function start(rec, signature) {
  const r = { v: 1, cid: rec.cid, action: rec.action, selText: rec.selText, snap: rec.snap, indexAt: rec.indexAt, skipped: rec.skippedCounts, hash: rec.hash, message: rec.message, signature, by: KEYMASTER, createdAt: new Date().toISOString(), chunk: CHUNK,
    plan: rec.plan };
  await verifyRecord(r);
  const g = await gate(); if (g) throw new HttpError(403, `Writes are blocked (${g}). Nothing was written.`);
  try { await putJson(recKey(r.cid), r); } catch (e) { if (e.status === 409 || e.name === 'PreconditionFailed' || (e.$metadata && e.$metadata.httpStatusCode === 412)) throw new HttpError(409, 'Campaign already started'); throw e; }
  return { cid: r.cid, total: r.plan.length, chunks: Math.ceil(r.plan.length / CHUNK) };
}
export async function status(cid) {
  const r = await readCampaign(cid), chunks = await readChunks(cid), n = Math.ceil(r.plan.length / CHUNK);
  const res = chunks.flatMap((c) => c.results), cnt = { written: 0, already: 0, changed: 0, oneofone: 0, error: 0 };
  for (const x of res) cnt[x.st] = (cnt[x.st] || 0) + 1;
  return { cid, action: r.action, selText: r.selText, snap: r.snap, createdAt: r.createdAt, total: r.plan.length, chunks: n, chunksDone: chunks.length, done: chunks.length >= n, counts: cnt, skipped: r.skipped,
    changed: res.filter((x) => x.st === 'changed').map((x) => x.id), errors: res.filter((x) => x.st === 'error').map((x) => x.id), written: res.filter((x) => x.st === 'written' || x.st === 'already').map((x) => x.id) };
}
// Process the next missing chunk. Safe to call again after a crash: already-applied tokens are detected by MD5 (st 'already').
export async function runNext(cid, { onlyChunk = null } = {}) {
  const r = await readCampaign(cid); await verifyRecord(r);
  const g = await gate(); if (g) throw new HttpError(403, `Writes are blocked (${g}). Nothing was written.`);
  const n = Math.ceil(r.plan.length / CHUNK), have = new Set((await listKeys(`admin-backups/campaigns/${cid}/`, 200)).map((x) => x.key));
  let i = onlyChunk ?? 0; while (i < n && have.has(chunkKey(cid, i))) i++;
  if (i >= n) return { ...(await status(cid)), chunk: null };
  const lockK = `camplock:${cid}:${i}`; if (await store.get(lockK)) throw new HttpError(409, 'This chunk is already running. Try again in a moment.');
  await store.put(lockK, 1, 60);
  try {
    const { known } = await knownFor(col), a = r.action;
    const results = await pool(r.plan.slice(i * CHUNK, (i + 1) * CHUNK), WRITE_CONC, async (e) => {
      const key = `Mml/${e.id}.mml`;
      try {
        const o = await getText(key); if (!o) return { id: e.id, st: 'changed' };
        const cur = md5(o.text);
        if (cur === e.after) { // applied by an earlier interrupted run -> find its backup
          const bk = ((await listKeys(`admin-backups/Mml/${e.id}/`, 1000)).find((x) => x.key.endsWith(`_c${cid}.mml`)) || {}).key || null;
          return { id: e.id, st: 'already', before: e.before, after: e.after, bk, ch: e.ch };
        }
        if (cur !== e.before) return { id: e.id, st: 'changed' };
        const p = parse(o.text, col, known); if (p.error) return { id: e.id, st: 'changed' };
        if (col.isOneOfOne(p.doc) || isUnkFile(p.doc.char.file)) return { id: e.id, st: 'oneofone' };
        let newText;
        if (a.op === 'original' || a.op === 'undo') {
          const src = a.op === 'undo' ? e.src : `admin-backups/originals/Mml/${e.id}.mml`;
          if (a.op === 'undo' && !/^admin-backups\/Mml\/\d{1,4}\/[A-Za-z0-9_-]{1,40}\.mml$/.test(String(src))) return { id: e.id, st: 'error' };
          const b = await getText(src); if (!b) return { id: e.id, st: 'error' };
          const q = parse(b.text, col, known); if (q.error || render(q.doc, col) !== b.text || col.isOneOfOne(q.doc) || isUnkFile(q.doc.char.file)) return { id: e.id, st: 'error' };
          newText = b.text;
        } else newText = render(applyChanges(p.doc, col, { [a.slot]: a.op === 'set' ? a.value : a.to }), col);
        if (md5(newText) !== e.after) return { id: e.id, st: 'changed' };
        const bk = backupKey({ key, obj: o }).replace(/\.mml$/, `_c${cid}.mml`);
        await putBackup(bk, o.text, { wallet: KEYMASTER, op: 'campaign', campaign: cid, 'prev-etag': String(o.etag || '').replace(/"/g, ''), 'new-sha256': sha256(newText) });
        try { await putMml(key, newText, o.etag); } catch (err) { if (err.status === 409) return { id: e.id, st: 'changed', bk }; throw err; }
        await store.del(`tile:aoa:${e.id}`).catch(() => {});
        return { id: e.id, st: 'written', before: e.before, after: e.after, bk, ch: e.ch };
      } catch (err) { console.error('[editor] campaign token', cid, e.id, err && err.message); return { id: e.id, st: 'error' }; }
    });
    await putJson(chunkKey(cid, i), { cid, chunk: i, at: new Date().toISOString(), results });
    console.log('[editor] audit', JSON.stringify({ op: 'campaign', cid, chunk: i, of: n, written: results.filter((x) => x.st === 'written').length, wallet: KEYMASTER, at: new Date().toISOString() }));
    await dropIndex();
    return { ...(await status(cid)), chunk: i };
  } finally { await store.del(lockK).catch(() => {}); }
}
export const newCid = () => crypto.randomBytes(4).toString('hex');
