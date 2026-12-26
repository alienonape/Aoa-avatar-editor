// Per-token tile info for the pick screen (skin, Unknown loaded, 1/1) from the live MML (read-only, cached 2 min).
import { loadToken } from './editor.js';
import { isUnkFile, UNK_TAG } from './mml.js';
import * as store from './store.js';
export async function tileInfo(id) {
  const k = `tile:aoa:${id}`, hit = await store.get(k); if (hit) return hit;
  let v;
  try {
    const t = await loadToken('aoa', String(id)), d = t.doc;
    v = !d ? { id, err: 'not editable' } : isUnkFile(d.char.file) ? { id, unknown: d.char.file.slice(UNK_TAG.length) }
      : { id, skin: d.char.file, oneOfOne: t.col.isOneOfOne(d, String(id)) };
  } catch (e) { v = { id, err: e.status === 404 ? 'no MML' : 'read failed' }; }
  if (!v.err || v.err !== 'read failed') await store.put(k, v, 120);
  return v;
}
export async function tilesFor(ids, conc = 12) {
  const out = new Array(ids.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(conc, ids.length) }, async () => { while (i < ids.length) { const j = i++; out[j] = await tileInfo(ids[j]); } }));
  return out;
}
