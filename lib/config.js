// AoA Avatar Editor v1 — server config. Admin wallet is HARD-CODED (keymaster only); env cannot add wallets.
export const KEYMASTER = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
export const CHAIN_ID = 33139; // ApeChain
export const BUCKET = 'alienonape';
export const REGION = 'us-east-2';
export const BASE = 'https://alienonape.s3.us-east-2.amazonaws.com/';
export const SESSION_IDLE_S = 15 * 60;
export const SESSION_MAX_S = 2 * 60 * 60;
export const NONCE_TTL_S = 5 * 60;
export const UNLOCK_TTL_S = 15 * 60;
export const MAX_MML_BYTES = 8192;

export function origins() {
  return (process.env.AOA_EDITOR_ORIGINS || 'https://editor.alienonape.com').split(',').map((s) => s.trim()).filter((s) => /^https:\/\/[a-z0-9.-]+$/.test(s) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(s));
}
export const liveWrites = () => process.env.AOA_LIVE_WRITES === '1';
export const writeKeyConfigured = () => !!(process.env.AOA_EDITOR_S3_KEY_ID && process.env.AOA_EDITOR_S3_SECRET);
export function sessionSecret() {
  const s = process.env.AOA_EDITOR_SESSION_SECRET || '';
  if (s.length < 32) throw Object.assign(new Error('server not configured'), { status: 503 });
  return s;
}
