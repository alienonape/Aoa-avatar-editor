// S3 access. Reads: restricted editor key when configured, else public HTTPS (bucket is public-read).
// Writes: ONLY the restricted editor key (AOA_EDITOR_S3_*). Never the uploader/admin key.
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { BUCKET, REGION, BASE, MAX_MML_BYTES, writeKeyConfigured } from './config.js';
import { HttpError } from './http.js';
let client = null;
function s3() {
  if (!writeKeyConfigured()) throw new HttpError(503, 'Write key not configured yet (restricted IAM key pending). Nothing was written.');
  if (!client) client = new S3Client({ region: REGION, credentials: { accessKeyId: process.env.AOA_EDITOR_S3_KEY_ID, secretAccessKey: process.env.AOA_EDITOR_S3_SECRET }, maxAttempts: 2 });
  return client;
}
const okKey = (k) => /^(Mml\/\d{1,4}\.mml|unknowns_test\/Mml\/[a-z0-9_]{1,64}\.mml|admin-backups\/[A-Za-z0-9_./-]{1,200}\.mml)$/.test(k) && !k.includes('..');
// Campaign records (bulk edits): admin-backups/campaigns/<cid>.json (signed record) + <cid>/chunk-NNNN.json (results), write-once (If-None-Match:*).
export const CAMPAIGN_KEY = /^admin-backups\/campaigns\/[a-f0-9]{8}(\.json|\/chunk-\d{4}\.json)$/;
const MAX_JSON_BYTES = 1 << 20;
// Same Content-Type as every original token MML in the bucket (Otherside loads these; keep them uniform).
const MML_CONTENT_TYPE = 'application/x-www-form-urlencoded';
const maxFor = (k) => (CAMPAIGN_KEY.test(k) ? MAX_JSON_BYTES : MAX_MML_BYTES);
async function publicGet(key) {
  const r = await fetch(BASE + key.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (r.status === 404 || r.status === 403) return null; if (!r.ok) throw new HttpError(502, 'S3 read failed');
  const text = await r.text(); if (text.length > maxFor(key)) throw new HttpError(422, 'MML too large');
  return { text, etag: r.headers.get('etag'), lastModified: r.headers.get('last-modified') };
}
export async function getText(key) {
  if (!okKey(key) && !CAMPAIGN_KEY.test(key)) throw new HttpError(400, 'bad key');
  if (!writeKeyConfigured()) return publicGet(key);
  // admin-backups/ is not public: undo/restore need s3:GetObject on admin-backups/* for the editor key (see iam-policy-aoa-editor-mml.json)
  if (key.startsWith('admin-backups/')) { try { return await keyGet(key); } catch (e) { if (e.status === 403 || e.status === 404) return publicGet(key); throw e; } }
  return keyGet(key);
}
async function keyGet(key) {
  try {
    const r = await s3().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const text = await r.Body.transformToString(); if (text.length > maxFor(key)) throw new HttpError(422, 'MML too large');
    return { text, etag: r.ETag, lastModified: r.LastModified && r.LastModified.toUTCString(), versionId: r.VersionId };
  } catch (e) { if (e.name === 'NoSuchKey') return null; if (e.status) throw e; if (e.name === 'AccessDenied') throw new HttpError(403, 'S3 read denied'); throw new HttpError(502, 'S3 read failed'); }
}
// Public ListObjectsV2 (bucket allows anonymous list). Returns keys under prefix.
export async function listKeys(prefix, max = 1000) {
  if (!/^(unknowns_test\/(Mml|Glb)\/|admin-backups\/[A-Za-z0-9_./-]{1,200}\/|admin-backups\/originals\/(Mml\/\d{1,4}|unknowns_test\/Mml\/[a-z0-9_]{1,64})\.mml)$/.test(prefix) || prefix.includes('..')) throw new HttpError(400, 'bad prefix');
  const keys = []; let token = '';
  for (let page = 0; page < 5 && keys.length < max; page++) {
    const u = `${BASE}?list-type=2&prefix=${encodeURIComponent(prefix)}&max-keys=1000${token ? '&continuation-token=' + encodeURIComponent(token) : ''}`;
    const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new HttpError(502, 'S3 list failed');
    const x = await r.text();
    for (const m of x.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const k = /<Key>([^<]*)<\/Key>/.exec(m[1]), lm = /<LastModified>([^<]*)</.exec(m[1]), sz = /<Size>(\d+)</.exec(m[1]), et = /<ETag>([^<]*)</.exec(m[1]);
      if (k) keys.push({ key: k[1].replace(/&amp;/g, '&'), lastModified: lm && lm[1], size: sz ? +sz[1] : 0, etag: et ? et[1].replace(/&quot;|"/g, '') : null });
    }
    const t = /<NextContinuationToken>([^<]*)</.exec(x); if (!t) break; token = t[1];
  }
  return keys;
}
export async function putBackup(key, text, meta) {
  return s3().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: text, IfNoneMatch: '*', ContentType: MML_CONTENT_TYPE, CacheControl: 'no-cache, max-age=0', Metadata: meta }));
}
export async function putJson(key, obj) {
  if (!CAMPAIGN_KEY.test(key)) throw new HttpError(400, 'bad key');
  const body = JSON.stringify(obj); if (body.length > MAX_JSON_BYTES) throw new HttpError(413, 'campaign record too large');
  return s3().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, IfNoneMatch: '*', ContentType: 'application/json', CacheControl: 'no-cache, max-age=0' }));
}
export async function putMml(key, text, ifMatch) {
  if (!okKey(key) || key.startsWith('admin-backups/')) throw new HttpError(400, 'bad key');
  if (!ifMatch) throw new HttpError(409, 'missing ETag');
  try {
    const r = await s3().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: text, IfMatch: ifMatch, ContentType: MML_CONTENT_TYPE, CacheControl: 'no-cache, max-age=0' }));
    return { etag: r.ETag, versionId: r.VersionId };
  } catch (e) { if (e.name === 'PreconditionFailed' || (e.$metadata && e.$metadata.httpStatusCode === 412)) throw new HttpError(409, 'File changed since preview. Reload and try again.'); throw e; }
}
