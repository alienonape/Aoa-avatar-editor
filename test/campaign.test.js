// CAMPAIGNS: 3,333-token chunked bulk edit with ONE signature, resume after a crash, conflict skip, undo campaign,
// 1/1 skip (count only), no-original skip, hash mismatch refused, gates block. IN-MEMORY S3, mocked chain, throwaway keymaster.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import crypto from 'node:crypto';
import { req, cookieOf } from './helpers.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
const admin = privateKeyToAccount(generatePrivateKey());
const real = await import('../lib/config.js');
let LIVE = true;
mock.module('../lib/config.js', { namedExports: { ...real, KEYMASTER: admin.address, liveWrites: () => LIVE, writeKeyConfigured: () => true } });
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const ORIG = '/workspace/alienonape/originals_snapshot_dryrun';
const mem = new Map(); let n = 0, CRASH_CHUNK = null, mmlPuts = 0;
const put = (k, text) => mem.set(k, { text, etag: `"e${++n}"` });
const seed = (k) => {
  if (mem.has(k)) return mem.get(k); let m, f = null;
  if ((m = /^Mml\/(\d+)\.mml$/.exec(k))) f = `/tmp/aoa_mml/${m[1]}.mml`;
  else if ((m = /^admin-backups\/originals\/(Mml\/\d+\.mml)$/.exec(k))) f = `${ORIG}/${m[1]}`;
  if (!f || !fs.existsSync(f)) return null; put(k, fs.readFileSync(f, 'utf8')); return mem.get(k);
};
const { HttpError } = await import('../lib/http.js');
const realS3 = await import('../lib/s3.js');
mock.module('../lib/s3.js', { namedExports: {
  CAMPAIGN_KEY: realS3.CAMPAIGN_KEY,
  getText: async (k) => { const o = seed(k); return o ? { ...o } : null; },
  listKeys: async (p) => [...mem.keys(), 'unknowns_test/Glb/unknown_regular_rigtest.glb'].filter((k) => k.startsWith(p)).sort().map((key) => ({ key, size: 10, etag: mem.has(key) ? md5(mem.get(key).text) : null })),
  putBackup: async (k, text) => { assert.ok(/^admin-backups\/Mml\/\d+\/[A-Za-z0-9_-]{1,40}\.mml$/.test(k), k); if (mem.has(k)) throw new HttpError(409, 'exists'); put(k, text); return {}; },
  putMml: async (k, text, ifMatch) => { assert.ok(/^Mml\/\d+\.mml$/.test(k)); if (seed(k).etag !== ifMatch) throw new HttpError(409, 'changed'); put(k, text); mmlPuts++; return { etag: mem.get(k).etag }; },
  putJson: async (k, obj) => { assert.ok(realS3.CAMPAIGN_KEY.test(k), k); if (mem.has(k)) throw new HttpError(409, 'exists');
    if (CRASH_CHUNK && k.endsWith(CRASH_CHUNK)) { CRASH_CHUNK = null; throw new Error('simulated crash: phone closed / function killed'); } put(k, JSON.stringify(obj)); return {}; },
} });
// mocked chain: wallet A holds 1..12 (whale), B holds 13..15 (mid), everyone else single
const realH = await import('../lib/holders.js');
const owners = {}; for (let i = 1; i <= 3333; i++) owners[i] = i <= 12 ? '0x' + 'a'.repeat(40) : i <= 15 ? '0x' + 'b'.repeat(40) : '0x' + String(i).padStart(40, '0');
const { getAddress } = await import('viem'); for (const k in owners) owners[k] = getAddress(owners[k]);
mock.module('../lib/holders.js', { namedExports: { ...realH, holderSnapshot: async () => ({ chainId: 33139, contract: '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6', block: 123456, blockTime: '2026-10-30T07:00:00.000Z', at: '2026-10-30T07:00:05.000Z', owners, missing: [] }) } });
const store = await import('../lib/store.js');
const { getCollection, parse, AOA_GLB } = await import('../lib/mml.js');
const col = getCollection('aoa');
const ONE = []; for (let i = 1; i <= 3333; i++) { const p = parse(fs.readFileSync(`/tmp/aoa_mml/${i}.mml`, 'utf8'), col, AOA_GLB); if (p.doc && col.isOneOfOne(p.doc)) ONE.push(i); }
const { POST: nonce } = await import('../api/nonce.js'), { POST: login } = await import('../api/login.js'), { POST: camp } = await import('../api/campaign.js');
let cookie, csrf;
const C = async (body) => { const r = await camp(req('POST', '/api/campaign', { body, cookie, csrf })); const c = cookieOf(r); if (c) cookie = c; return [r.status, await r.json()]; };
const preview = async (sel, action, extra = {}) => { const [s, p] = await C({ step: 'preview', sel, action, ...extra }); assert.equal(s, 200, JSON.stringify(p).slice(0, 300)); return p; };
const startC = async (p) => { const [s, r] = await C({ step: 'start', nonce: p.nonce, signature: await admin.signMessage({ message: p.message }) }); assert.equal(s, 200, JSON.stringify(r)); return r; };
const runAll = async (cid) => { let r, calls = 0; do { const [s, x] = await C({ step: 'run', cid }); assert.equal(s, 200, JSON.stringify(x)); r = x; calls++; } while (!r.done); return [r, calls]; };
const noOneOfOneIds = (p) => { const ids = new Set([...p.rows.map((r) => r.id), ...Object.values(p.skipped).filter(Array.isArray).flat()]); for (const id of ONE) assert.ok(!ids.has(id), `1/1 id leaked`); };
const live = (id) => seed(`Mml/${id}.mml`).text;
let C1, P1, CONFLICT;

test('login (throwaway keymaster)', async () => {
  const nn = await (await nonce(req('POST', '/api/nonce', { body: { address: admin.address } }))).json();
  const r = await login(req('POST', '/api/login', { body: { nonce: nn.nonce, signature: await admin.signMessage({ message: nn.message }) } }));
  cookie = cookieOf(r); csrf = (await r.json()).csrf; assert.ok(csrf); assert.ok(ONE.length > 0);
});
test('gates block: live writes off -> preview works but there is nothing to sign', async () => {
  LIVE = false; const p = await preview({ by: 'all' }, { op: 'set', slot: 'eyes', value: 'gold glow' });
  assert.equal(p.blocked, 'LIVE_WRITES_OFF'); assert.equal(p.message, undefined); assert.equal(p.nonce, undefined); assert.ok(p.count > 2500); LIVE = true;
});
test('preview ALL 3,333: set eyes -> gold glow; 1/1s skipped as a count only; exact change list hash', async () => {
  P1 = await preview({ by: 'all' }, { op: 'set', slot: 'eyes', value: 'gold glow' });
  assert.equal(P1.selected, 3333); assert.equal(P1.skipped.oneofone, ONE.length); noOneOfOneIds(P1);
  assert.equal(P1.count + P1.skipped.oneofone + P1.skipped.already.length + P1.skipped.custom.length + P1.skipped.notEditable.length, 3333);
  assert.ok(P1.rows.every((r) => r.ch.length === 1 && r.ch[0][0] === 'eyes' && r.ch[0][2] === 'gold glow'));
  assert.match(P1.message, /CAMPAIGN[\s\S]*Action: SET eyes -> gold glow[\s\S]*Change list SHA-256: [a-f0-9]{64}/); assert.ok(P1.message.includes(P1.hash));
  assert.match(P1.message, /Marketplace sync: OFF/);
});
test('hash mismatch is refused: a tampered signed record never writes', async () => {
  const p = await preview({ by: 'tokens', tokens: '30-32' }, { op: 'set', slot: 'headwear', value: 'buckle hat' });
  const s = await startC(p); const k = `admin-backups/campaigns/${s.cid}.json`, rec = JSON.parse(mem.get(k).text);
  rec.plan[0].after = 'f'.repeat(32); mem.set(k, { text: JSON.stringify(rec), etag: '"x"' });
  const before = mmlPuts, [st, e] = await C({ step: 'run', cid: s.cid }); assert.equal(st, 409); assert.match(e.error, /SHA-256/); assert.equal(mmlPuts, before);
  const [st2] = await C({ step: 'start', nonce: p.nonce, signature: await admin.signMessage({ message: p.message }) }); assert.equal(st2, 401); // single use
});
test('wrong signer / edited message refused', async () => {
  const p = await preview({ by: 'tokens', tokens: '33' }, { op: 'set', slot: 'headwear', value: 'buckle hat' });
  const other = privateKeyToAccount(generatePrivateKey());
  const [st, e] = await C({ step: 'start', nonce: p.nonce, signature: await other.signMessage({ message: p.message }) }); assert.equal(st, 403, JSON.stringify(e));
});
test('run ALL in chunks of 50 with ONE signature; conflict skipped; crash mid-way resumes safely', async () => {
  const conflictId = CONFLICT = P1.rows[7].id; // edited by someone else after preview
  const s = await startC(P1); C1 = s.cid; assert.equal(s.chunks, Math.ceil(P1.count / 50));
  mem.set(`Mml/${conflictId}.mml`, { text: live(conflictId).replace(/Glb\/[a-z+]+\.glb" class="eyes"/, 'Glb/green+beam.glb" class="eyes"'), etag: '"other"' });
  const [, a] = await C({ step: 'run', cid: C1 }), [, b] = await C({ step: 'run', cid: C1 }); assert.equal(b.chunksDone, 2);
  CRASH_CHUNK = 'chunk-0002.json'; const [st] = await C({ step: 'run', cid: C1 }); assert.equal(st, 500); // tokens written, record not
  const [, mid] = await C({ step: 'status', cid: C1 }); assert.equal(mid.chunksDone, 2); assert.equal(mid.done, false);
  const [fin, calls] = await runAll(C1); assert.ok(calls >= s.chunks - 2);
  assert.equal(fin.done, true); assert.equal(fin.counts.written + fin.counts.already + fin.counts.changed, P1.count);
  assert.equal(fin.counts.already, 50); // the crashed chunk: detected by MD5, not written twice, backups found
  const ch2 = JSON.parse(mem.get(`admin-backups/campaigns/${C1}/chunk-0002.json`).text); assert.ok(ch2.results.every((r) => r.st === 'already' && r.bk));
  assert.deepEqual(fin.changed, [conflictId]); assert.match(live(conflictId), /green\+beam/);
  for (const r of P1.rows.slice(0, 200)) if (r.id !== conflictId) assert.match(live(r.id), /Glb\/gold\+glow\.glb" class="eyes"/);
  for (const id of ONE) assert.equal(live(id), fs.readFileSync(`/tmp/aoa_mml/${id}.mml`, 'utf8')); // 1/1s untouched
  const bks = [...mem.keys()].filter((k) => k.endsWith(`_c${C1}.mml`)); assert.equal(bks.length, P1.count - 1);
  const [s2, again] = await C({ step: 'run', cid: C1 }); assert.equal(s2, 200); assert.equal(again.chunk, null); // idempotent
});
test('reset to original by token list (ranges): no-original and 1/1 skipped; then UNDO CAMPAIGN restores pre-campaign backups', async () => {
  const p = await preview({ by: 'tokens', tokens: '1-20, 416, 521' }, { op: 'original' });
  assert.deepEqual(p.skipped.noOriginal, [416, 521]); noOneOfOneIds(p);
  const s = await startC(p); await runAll(s.cid);
  for (const r of p.rows) assert.equal(live(r.id), fs.readFileSync(`${ORIG}/Mml/${r.id}.mml`, 'utf8'));
  // undo the big campaign: tokens reset since then are "changed since campaign" and are skipped
  const u = await preview({}, { op: 'undo', of: C1 });
  const bad = p.rows.filter((r) => !(u.skipped.changedSince.includes(r.id) || r.id === CONFLICT || !P1.rows.find((x) => x.id === r.id))).map((r) => r.id); assert.deepEqual(bad, [], JSON.stringify({ bad, cs: u.skipped.changedSince, rows: p.rows.map((r) => r.id) }));
  assert.match(u.message, /UNDO CAMPAIGN/); const su = await startC(u); const [fin] = await runAll(su.cid);
  assert.equal(fin.counts.written, u.count); assert.ok(!u.rows.find((r) => r.id === CONFLICT)); // the conflicted token was never written by C1, so the undo never touches it
  for (const r of P1.rows) if (!u.skipped.changedSince.includes(r.id)) assert.equal(live(r.id), fs.readFileSync(`/tmp/aoa_mml/${r.id}.mml`, 'utf8'));
});
test('holder tier + stacked trait filter + swap A -> B only where A is present (GOchain)', async () => {
  const p = await preview({ by: 'tier', tier: 'whale', tiers: { whale: 10, mid: 3 }, and: { slot: 'skin', value: '' } }, { op: 'swap', slot: 'chains', from: 'Rose gold', to: 'GOchain' });
  assert.equal(p.snap.block, 123456);
  const p2 = await preview({ by: 'tier', tier: 'whale', tiers: { whale: 10, mid: 3 } }, { op: 'swap', slot: 'chains', from: 'Rose gold', to: 'GOchain' });
  assert.equal(p.selected, 0); assert.ok(p2.selected <= 12 && p2.selected > 0);
  assert.ok(p2.rows.every((r) => r.id <= 12 && r.ch[0][1] === 'Rose gold' && r.ch[0][2] === 'GOchain'));
  assert.equal(p2.rows.length + p2.skipped.notWearing + p2.skipped.oneofone + p2.skipped.custom.length + p2.skipped.notEditable.length, p2.selected);
  assert.match(p2.message, /Holder tier Whale \(10\+\)[\s\S]*block 123456/);
  const s = await startC(p2); await runAll(s.cid);
  for (const r of p2.rows) assert.match(live(r.id), /<m-model src="https:\/\/alienonape\.s3\.us-east-2\.amazonaws\.com\/Glb\/GOchain\.glb" class="chains"><\/m-model>/);
});
test('trait selection + wallets selection', async () => {
  const p = await preview({ by: 'trait', slot: 'chains', value: 'Black diamond' }, { op: 'set', slot: 'headwear', value: null });
  assert.ok(p.selected > 100);
  const w = await preview({ by: 'wallets', wallets: `0x${'b'.repeat(40)}` }, { op: 'set', slot: 'headwear', value: 'buckle hat' }); assert.equal(w.selected, 3);
  const [s] = await C({ step: 'preview', sel: { by: 'tier', tier: 'whale', tiers: { whale: 3, mid: 5 } }, action: { op: 'original' } }); assert.equal(s, 400);
  const [s2] = await C({ step: 'preview', sel: { by: 'all' }, action: { op: 'set', slot: 'chains', value: 'GOchain_chain' } }); assert.equal(s2, 400); // parked split: not allowed
});
