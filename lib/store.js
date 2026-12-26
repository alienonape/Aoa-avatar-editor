// Short-lived server-side state (nonces, pending signed actions, rate counters).
// Vercel Runtime Cache (regional KV, namespaced) with an in-process fallback for local tests.
import { getCache } from '@vercel/functions';
import crypto from 'node:crypto';
const mem = new Map();
let cache = null;
try { cache = process.env.VERCEL ? getCache({ namespace: 'aoa-editor-v1' }) : null; } catch { cache = null; }
const h = (k) => crypto.createHash('sha256').update(k).digest('hex');
export async function put(k, v, ttl) {
  const rec = { v, exp: Date.now() + ttl * 1000 };
  if (cache) await cache.set(h(k), rec, { ttl }); else mem.set(h(k), rec);
}
export async function get(k) {
  const rec = cache ? await cache.get(h(k)) : mem.get(h(k));
  if (!rec || rec.exp < Date.now()) return null; return rec.v;
}
export async function del(k) { if (cache) await cache.delete(h(k)); else mem.delete(h(k)); }
// single-use: read then delete before the caller acts on it
export async function take(k) { const v = await get(k); if (v) await del(k); return v; }
