// GET ?ids=1,2,3 (max 48) -> tile info for AoA tokens (skin / Unknown loaded / 1/1). Read-only, session required.
import { handler, json, requireSession, issueCookie, rateLimit, HttpError } from '../lib/http.js';
import { tilesFor } from '../lib/tiles.js';
export const GET = handler(async (req) => {
  const s = requireSession(req); await rateLimit('tiles', s.sid, 400, 3600);
  const raw = String(new URL(req.url).searchParams.get('ids') || '');
  if (!/^\d{1,4}(,\d{1,4}){0,47}$/.test(raw)) throw new HttpError(400, 'bad ids');
  const ids = [...new Set(raw.split(',').map(Number))].filter((n) => n >= 1 && n <= 3333);
  return json(200, { tiles: await tilesFor(ids) }, { 'Set-Cookie': issueCookie(s) });
});
