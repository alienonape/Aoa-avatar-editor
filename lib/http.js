import crypto from 'node:crypto';
import { origins, sessionSecret, SESSION_IDLE_S, SESSION_MAX_S, KEYMASTER } from './config.js';
import * as store from './store.js';

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const SEC = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'X-Robots-Tag': 'noindex, nofollow',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};
export function json(status, body, extra = {}) {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', ...SEC });
  for (const [k, v] of Object.entries(extra)) { if (Array.isArray(v)) v.forEach((x) => h.append(k, x)); else h.set(k, v); }
  return new Response(JSON.stringify(body), { status, headers: h });
}
export const ip = (req) => (req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0] || 'local').trim().slice(0, 64);

// ---- request guards ----
export function originOf(req) {
  const o = req.headers.get('origin');
  if (!o || !origins().includes(o)) throw new HttpError(403, 'bad origin');
  const sfs = req.headers.get('sec-fetch-site'); if (sfs && sfs !== 'same-origin') throw new HttpError(403, 'cross-site request');
  return o;
}
export async function readJson(req, max = 16384) {
  if (req.method !== 'POST') throw new HttpError(405, 'POST only');
  if (!/^application\/json(;|$)/i.test(req.headers.get('content-type') || '')) throw new HttpError(415, 'JSON only');
  const t = await req.text(); if (t.length > max) throw new HttpError(413, 'too large');
  let b; try { b = JSON.parse(t); } catch { throw new HttpError(400, 'bad JSON'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'bad body'); return b;
}
export async function rateLimit(bucket, key, max, windowS) {
  const w = Math.floor(Date.now() / 1000 / windowS), k = `rl:${bucket}:${key}:${w}`;
  const n = ((await store.get(k)) || 0) + 1; await store.put(k, n, windowS + 5);
  if (n > max) throw new HttpError(429, 'too many requests, slow down');
}

// ---- signed session cookie: __Host- prefix, HttpOnly, Secure, SameSite=Strict ----
const COOKIE = '__Host-aoa_editor';
const b64 = (s) => Buffer.from(s).toString('base64url');
const mac = (s) => crypto.createHmac('sha256', sessionSecret()).update(s).digest('base64url');
const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export function issueCookie(sess) {
  const p = b64(JSON.stringify(sess)), v = `${p}.${mac('s1.' + p)}`;
  return `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_IDLE_S}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
export function newSession(addr) { const now = Math.floor(Date.now() / 1000); return { a: addr, sid: crypto.randomBytes(16).toString('base64url'), iat: now, lst: now, unl: [] }; }
export function readSession(req) {
  const c = (req.headers.get('cookie') || '').split(/;\s*/).find((x) => x.startsWith(COOKIE + '='));
  if (!c) return null; const v = c.slice(COOKIE.length + 1), i = v.lastIndexOf('.'); if (i < 0) return null;
  const p = v.slice(0, i), sig = v.slice(i + 1); if (!eq(sig, mac('s1.' + p))) return null;
  let s; try { s = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch { return null; }
  const now = Math.floor(Date.now() / 1000);
  if (s.a !== KEYMASTER || now - s.iat > SESSION_MAX_S || now - s.lst > SESSION_IDLE_S) return null;
  s.unl = (s.unl || []).filter((u) => u.exp > now);
  return s;
}
export const csrfFor = (sess) => mac('csrf.' + sess.sid);
// Every authed API call: valid session (+ for POST: origin + CSRF header). Slides the idle window.
export function requireSession(req, { write = false } = {}) {
  if (write) originOf(req);
  const s = readSession(req); if (!s) throw new HttpError(401, 'not signed in');
  if (write) { const t = req.headers.get('x-aoa-csrf') || ''; if (!eq(t, csrfFor(s))) throw new HttpError(403, 'bad CSRF token'); }
  s.lst = Math.floor(Date.now() / 1000); return s;
}
export function handler(fn) {
  return async (req) => {
    try { return await fn(req); }
    catch (e) {
      const st = e.status || 500; if (st >= 500) console.error('[editor]', e && e.name, e && e.message);
      return json(st, { error: st >= 500 && !e.status ? 'server error' : e.message });
    }
  };
}
