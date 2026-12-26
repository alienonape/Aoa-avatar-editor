import { handler, json, readSession, csrfFor, issueCookie } from '../lib/http.js';
import { liveWrites, writeKeyConfigured, SESSION_IDLE_S, SESSION_MAX_S } from '../lib/config.js';
export const GET = handler(async (req) => {
  const s = readSession(req); const cfg = { liveWrites: liveWrites(), writeKey: writeKeyConfigured(), idle: SESSION_IDLE_S, max: SESSION_MAX_S, metadataSync: false };
  if (!s) return json(200, { signedIn: false, ...cfg });
  s.lst = Math.floor(Date.now() / 1000);
  return json(200, { signedIn: true, address: s.a, csrf: csrfFor(s), expiresAt: (s.iat + SESSION_MAX_S) * 1000, unlocked: s.unl.map((u) => u.k), ...cfg }, { 'Set-Cookie': issueCookie(s) });
});
