// Holder-tier / wallet selection with a MOCKED chain (no network).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import './helpers.js';
const { holderSnapshot, holdersByWallet, selectTokens, parseWalletList } = await import('../lib/holders.js');
const W = (n) => '0x' + n.toString(16).padStart(40, '0');
const ownerFor = (id) => (id <= 12 ? W(1) : id <= 16 ? W(2) : id <= 17 ? W(3) : id === 18 ? null : W(1000 + id)); // whale: 12, mid: 4, single: 1 each; #18 reverts
const calls = [];
const mockClient = {
  getBlock: async () => ({ number: 123456n, timestamp: 1793347200n }),
  multicall: async ({ contracts, blockNumber, allowFailure, multicallAddress }) => {
    calls.push({ n: contracts.length, blockNumber, allowFailure, multicallAddress });
    for (const c of contracts) { assert.equal(c.address.toLowerCase(), '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6'); assert.equal(c.functionName, 'ownerOf'); }
    return contracts.map((c) => { const o = ownerFor(Number(c.args[0])); return o ? { status: 'success', result: o } : { status: 'failure', error: new Error('revert') }; });
  } };
const snap = await holderSnapshot({ client: mockClient });
test('snapshot: ownerOf 1..3333 via multicall, pinned to one block, reverts recorded', () => {
  assert.equal(calls.reduce((s, c) => s + c.n, 0), 3333); assert.ok(calls.every((c) => c.blockNumber === 123456n && c.allowFailure));
  assert.equal(snap.block, 123456); assert.equal(snap.blockTime, '2026-10-30T08:00:00.000Z'); assert.deepEqual(snap.missing, [18]);
  assert.equal(Object.keys(snap.owners).length, 3332); assert.equal(snap.contract, '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6');
});
test('tiers with default and edited thresholds', () => {
  let h = holdersByWallet(snap); assert.deepEqual(h.summary.whale, { wallets: 1, tokens: 12 }); assert.deepEqual(h.summary.mid, { wallets: 1, tokens: 4 });
  h = holdersByWallet(snap, { whale: 4, mid: 2 }); assert.deepEqual(h.summary.whale, { wallets: 2, tokens: 16 });
  assert.throws(() => holdersByWallet(snap, { whale: 3, mid: 5 }), /Mid < Whale/);
});
const slots = (id) => ({ skin: id % 2 ? 'aqua' : 'x', eyes: id <= 14 ? 'red laser' : null });
test('select by tier / wallets / tokens / trait, combinable with a trait filter', () => {
  assert.deepEqual(selectTokens({ by: 'tier', tier: 'whale' }, { snap, slotsOf: slots }), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(selectTokens({ by: 'tier', tier: 'mid' }, { snap, slotsOf: slots }), [13, 14, 15, 16]);
  assert.equal(selectTokens({ by: 'tier', tier: 'single' }, { snap, slotsOf: slots }).length, 3332 - 16);
  assert.deepEqual(selectTokens({ by: 'tier', tier: 'whale', and: { slot: 'skin', value: 'aqua' } }, { snap, slotsOf: slots }), [1, 3, 5, 7, 9, 11]);
  assert.deepEqual(selectTokens({ by: 'wallets', wallets: `${W(2)}\n${W(3).toUpperCase().replace('0X', '0x')}, junk` }, { snap, slotsOf: slots }), [13, 14, 15, 16, 17]);
  assert.deepEqual(selectTokens({ by: 'wallets', wallets: W(2), and: { slot: 'eyes', value: '' } }, { snap, slotsOf: slots }), [15, 16]);
  assert.deepEqual(selectTokens({ by: 'tokens', tokens: '#7, 9 9999 0 7' }, { snap, slotsOf: slots }), [7, 9]);
  assert.deepEqual(selectTokens({ by: 'tokens', tokens: '1-3, 628, 5–6' }, { snap, slotsOf: slots }), [1, 2, 3, 5, 6, 628]);
  for (const bad of ['1-100, 6281-12', '9..7', '0-5', '3300-3400']) assert.throws(() => selectTokens({ by: 'tokens', tokens: bad }, { snap, slotsOf: slots }), (e) => e.status === 400, bad);
  assert.equal(selectTokens({ by: 'trait', slot: 'skin', value: 'x' }, { snap, slotsOf: slots }).length, 1666);
  assert.equal(selectTokens({ by: 'all' }, { snap, slotsOf: slots }).length, 3333);
  assert.throws(() => parseWalletList(Array.from({ length: 501 }, (_, i) => W(i + 1)).join(' ')), /500/);
});
test('GOchain (one GLB: chain + slab, own rig) is a Legendary chain option, written like the other chain GLBs', async () => {
  const { getCollection, parse, applyChanges, render, slotsOf, AOA_GLB, fileToSrc } = await import('../lib/mml.js'); const fs = await import('node:fs');
  const col = getCollection('aoa'), src = fs.readFileSync('/tmp/aoa_mml/2.mml', 'utf8'), p = parse(src, col, AOA_GLB);
  assert.ok(col.slots.chains.values.includes('GOchain'));
  const nd = applyChanges(p.doc, col, { chains: 'GOchain' }), out = render(nd, col);
  assert.equal(slotsOf(nd, col).chains, 'GOchain');
  assert.ok(out.includes('  <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/Glb/GOchain.glb" class="chains"></m-model>'));
  assert.equal(out.replace('Glb/GOchain.glb', 'Glb/Rose+gold.glb'), src);   // only the src changes; same line, same class, same place
  assert.equal(fileToSrc('GOchain', col), 'https://alienonape.s3.us-east-2.amazonaws.com/Glb/GOchain.glb');
  // the 5 live pre-editor files that already wear GOchain use exactly this element and parse/round-trip
  for (const id of ['560', '804', '1676', '2294', '2611']) { const t = fs.readFileSync(`/tmp/aoa_mml/${id}.mml`, 'utf8'), q = parse(t, col, AOA_GLB); assert.ok(!q.error, id); assert.equal(render(q.doc, col), t); assert.equal(slotsOf(q.doc, col).chains, 'GOchain'); }
  const cat = await import('../public/catalog.js'), g = cat.COLS.aoa.traits.chains.find((x) => x.name === 'GOchain');
  assert.equal(g.tier, 'leg'); assert.ok(fs.existsSync(new URL('../public/' + g.thumb, import.meta.url)));
});
