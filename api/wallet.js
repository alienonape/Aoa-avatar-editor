// GET -> Alien on Ape token ids held by the signed-in wallet on ApeChain (read-only RPC, cached 2 min) + tile info.
import { handler, json, requireSession, issueCookie, rateLimit } from '../lib/http.js';
import { walletTokens } from '../lib/chain.js';
import { tilesFor } from '../lib/tiles.js';
export const GET = handler(async (req) => {
  const s = requireSession(req); await rateLimit('wallet', s.sid, 120, 3600);
  const w = await walletTokens(s.a);
  return json(200, { ...w, tiles: await tilesFor(w.ids) }, { 'Set-Cookie': issueCookie(s) });
});
