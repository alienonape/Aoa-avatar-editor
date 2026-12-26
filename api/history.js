// GET ?c=&id= -> backups in admin-backups/<key>/ newest first (session required).
import { handler, json, requireSession, issueCookie } from '../lib/http.js';
import { resolve, backupPrefix } from '../lib/editor.js';
import { listKeys } from '../lib/s3.js';
export const GET = handler(async (req) => {
  const s = requireSession(req); const u = new URL(req.url); const r = resolve(u.searchParams.get('c'), u.searchParams.get('id'));
  const items = (await listKeys(backupPrefix(r))).filter((o) => o.key.endsWith('.mml')).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, 100);
  return json(200, { prefix: backupPrefix(r), items }, { 'Set-Cookie': issueCookie(s) });
});
