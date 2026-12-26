export const ORIGIN = 'https://editor.alienonape.com';
process.env.AOA_EDITOR_ORIGINS = ORIGIN;
process.env.AOA_EDITOR_SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
export function req(method, path, { body, cookie, csrf, origin = ORIGIN, ct = 'application/json', sfs } = {}) {
  const h = { host: 'editor.alienonape.com' }; if (origin) h.origin = origin; if (cookie) h.cookie = cookie; if (csrf) h['x-aoa-csrf'] = csrf; if (body !== undefined) h['content-type'] = ct; if (sfs) h['sec-fetch-site'] = sfs;
  return new Request(ORIGIN + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
}
export const cookieOf = (r) => (r.headers.getSetCookie()[0] || '').split(';')[0];
