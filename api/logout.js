import { handler, json, originOf, clearCookie } from '../lib/http.js';
export const POST = handler(async (req) => { originOf(req); return json(200, { ok: true }, { 'Set-Cookie': clearCookie() }); });
