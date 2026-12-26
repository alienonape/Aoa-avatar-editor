import crypto from 'node:crypto';
import { getCollection, parse, render, slotsOf, AOA_GLB, UNK_TAG, isUnkFile, unkOneOfOne } from './mml.js';
import { getText, listKeys } from './s3.js';
import { HttpError } from './http.js';
import * as store from './store.js';
import { isCoatFile } from '../public/coat_options.js';

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function cached(k, ttl, fn) { const v = await store.get(k); if (v) return v; const r = await fn(); await store.put(k, r, ttl); return r; }
export async function unkGlbFiles() {
  return cached('list:unk:glb', 60, async () => (await listKeys('unknowns_test/Glb/')).map((o) => o.key.slice('unknowns_test/Glb/'.length))
    .filter((f) => /^[A-Za-z0-9_.-]{1,80}\.glb$/.test(f)).map((f) => f.slice(0, -4)).filter((f) => !/_bayc_rerig/.test(f) && !/^ink[_+ ](chest|face|body)[_+ ]/.test(f) && !isCoatFile(f)));   // leftover BAYC re-rig test parts (test aborted) are not bodies
}
export async function unkIds() {
  return cached('list:unk:mml', 60, async () => (await listKeys('unknowns_test/Mml/')).map((o) => o.key.slice('unknowns_test/Mml/'.length))
    .filter((f) => /^[a-z0-9_]{1,64}\.mml$/.test(f)).map((f) => f.slice(0, -4)));
}
// Unknowns bodies are read live from the public unknowns_test/Glb/ listing (60 s cache), so new rigs (e.g. *_zerog) appear automatically.
export async function knownFor(col) {
  const f = await unkGlbFiles();
  if (col.key === 'aoa') return { known: new Set([...AOA_GLB, ...f.map((x) => UNK_TAG + x)]), runtime: { unknowns: f } };
  return { known: new Set(f), runtime: { body: f } };
}
export const unkUnlockKey = (col, id) => `${col.key}:${id}:u1`;

export function resolve(c, id) {
  const col = getCollection(String(c || '')); if (!col) throw new HttpError(400, 'unknown collection');
  id = String(id ?? '').trim().toLowerCase().replace(/^#/, '');
  if (!col.validId(id)) throw new HttpError(400, col.key === 'aoa' ? 'Token id must be 1–3333' : 'Bad test token id');
  if (col.key === 'aoa') id = String(+id);
  return { col, id, key: col.mmlKey(id) };
}
export async function loadToken(c, id) {
  const r = resolve(c, id);
  const obj = await getText(r.key); if (!obj) throw new HttpError(404, r.col.key === 'unk' ? 'Not found in unknowns_test/Mml/ (upload pending?)' : 'MML not found');
  const { known, runtime } = await knownFor(r.col);
  const p = parse(obj.text, r.col, known);
  return { ...r, obj, known, runtime, doc: p.doc || null, parseError: p.error || null };
}
export function describe(t, sess) {
  const { col, id, doc } = t, oneOfOne = doc ? col.isOneOfOne(doc, id) : false;
  const unlocked = !!(sess && sess.unl.find((u) => u.k === `${col.key}:${id}`));
  const unknown = doc && isUnkFile(doc.char.file) ? doc.char.file.slice(UNK_TAG.length) : null;
  return { collection: col.key, id, key: t.key, target: col.target, etag: t.obj.etag, lastModified: t.obj.lastModified, mml: t.obj.text, unknown,
    unk1of1Unlocked: col.key === 'aoa' && !!(sess && sess.unl.find((u) => u.k === unkUnlockKey(col, id))),
    editable: !!doc, parseError: t.parseError, slots: doc ? slotsOf(doc, col) : null, extra: doc ? doc.children.filter((c) => !Object.hasOwn(col.slots, c.slot)).map((c) => c.file) : [], oneOfOne, locked: oneOfOne && !unlocked,
    options: col.key === 'unk' ? { body: t.runtime.body || [] } : { unknowns: (t.runtime.unknowns || []).map((name) => ({ name, oneOfOne: unkOneOfOne(name) })) } };
}
export const backupPrefix = (t) => `admin-backups/${t.key.replace(/\.mml$/, '')}/`;
export function backupKey(t) {
  const ts = new Date().toISOString().replace(/\.\d+Z$/, 'Z').replace(/:/g, '-');
  return `${backupPrefix(t)}${ts}_${String(t.obj.etag || '').replace(/[^a-f0-9]/gi, '').slice(0, 8) || 'noetag'}.mml`;
}
export { render };
// ORIGINALS SNAPSHOT: admin-backups/originals/<live key> = the token's original minted MML (Unknowns test: first upload),
// written once by tools/originals_snapshot.mjs (MD5-verified against the oldest S3 version; If-None-Match:* so it is never overwritten).
export const originalKey = (t) => `admin-backups/originals/${t.key}`;
export const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
// Does a snapshot exist (public list, works before the GetObject permission lands) and is the live file already identical?
// state: 'available' | 'missing' | 'unknown' (list failed). Never throws.
export async function originalStatus(t) {
  const key = originalKey(t);
  try {
    const hit = (await listKeys(key, 1)).find((o) => o.key === key && o.size > 0);
    if (!hit) return { state: 'missing', key };
    return { state: 'available', key, atOriginal: !!(hit.etag && /^[a-f0-9]{32}$/.test(hit.etag) && hit.etag === md5(t.obj.text)) };
  } catch { return { state: 'unknown', key }; }
}
// Undo safety probe: every write is backed up first, but undo/restore can only work if the editor can READ admin-backups/.
// Live writes are refused (blocked: 'UNDO_UNAVAILABLE') until a real backup reads back. ok cached 10 min, failures 60 s.
export async function backupsReadable() {
  const hit = await store.get('cap:bkread'); if (hit) return hit;
  let v = { ok: true, why: 'no backups yet' };
  try {
    const keys = [...await listKeys('admin-backups/Mml/', 50), ...await listKeys('admin-backups/unknowns_test/', 50)].filter((o) => /\.mml$/.test(o.key) && o.size > 0);
    if (keys.length) { const k = keys[keys.length - 1].key, o = await getText(k); v = o && o.text ? { ok: true } : { ok: false, why: 'admin-backups/ not readable by the editor key' }; }
  } catch (e) { v = { ok: false, why: 'backup read check failed' }; }
  await store.put('cap:bkread', v, v.ok ? 600 : 60); return v;
}
