// GET ?c=unk -> test token ids present in unknowns_test/Mml/ (session required).
import { handler, json, requireSession, issueCookie, HttpError } from '../lib/http.js';
import { unkIds } from '../lib/editor.js';
export const GET = handler(async (req) => {
  const s = requireSession(req); const c = new URL(req.url).searchParams.get('c');
  if (c !== 'unk') throw new HttpError(400, 'list only for unk');
  return json(200, { ids: await unkIds() }, { 'Set-Cookie': issueCookie(s) });
});
