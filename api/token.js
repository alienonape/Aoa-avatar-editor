// GET ?c=aoa|unk&id=N -> current MML parsed into slots (session required).
import { handler, json, requireSession, issueCookie, rateLimit } from '../lib/http.js';
import { loadToken, describe, originalStatus } from '../lib/editor.js';
export const GET = handler(async (req) => {
  const s = requireSession(req); await rateLimit('read', s.sid, 600, 3600);
  const u = new URL(req.url); const t = await loadToken(u.searchParams.get('c'), u.searchParams.get('id'));
  return json(200, { ...describe(t, s), original: await originalStatus(t) }, { 'Set-Cookie': issueCookie(s) });
});
