import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { parse, render, applyChanges, COLLECTIONS, AOA_GLB, slotsOf } from '../lib/mml.js';
const aoa = COLLECTIONS.aoa, dir = '/tmp/aoa_mml';
test('round-trip all live AoA MMLs byte-identical', { skip: !fs.existsSync(dir) }, () => {
  let n = 0, bad = [];
  for (const f of fs.readdirSync(dir)) { const t = fs.readFileSync(`${dir}/${f}`, 'utf8'); const r = parse(t, aoa, AOA_GLB); if (r.error) { bad.push(f + ':' + r.error); continue; } assert.equal(render(r.doc, aoa), t, f); n++; }
  assert.deepEqual(bad, []); assert.equal(n, 3334);
});
test('change eyes on #2 keeps order + format', () => {
  const t = fs.readFileSync(`${dir}/2.mml`, 'utf8'), { doc } = parse(t, aoa, AOA_GLB);
  const out = render(applyChanges(doc, aoa, { eyes: 'gold glow' }), aoa);
  assert.equal(out, t.replace('red+laser', 'gold+glow'));
  const out2 = render(applyChanges(doc, aoa, { headwear: null, chains: null }), aoa);
  assert.ok(!out2.includes('headwear') && !out2.includes('chains') && out2.includes('class="eyes"'));
  const { doc: d3 } = parse(out2, aoa, AOA_GLB); const out3 = render(applyChanges(d3, aoa, { headwear: 'buckle hat', chains: 'Gold' }), aoa);
  assert.match(out3, /chains[\s\S]*headwear[\s\S]*eyes/);
});
test('rejects injection + non-allowlisted values', () => {
  const t = fs.readFileSync(`${dir}/2.mml`, 'utf8'), { doc } = parse(t, aoa, AOA_GLB);
  for (const ch of [{ eyes: '"><script>' }, { eyes: 'GOchain' }, { script: 'x' }, { eyes: null }, { skin: '2513' }, { __proto__: 1 }, []]) assert.throws(() => applyChanges(doc, aoa, ch));
  for (const bad of ['<script>alert(1)</script>', t.replace('class="eyes"', 'class="eyes" onload="x"'), t.replace('Glb/x.glb', 'Glb/../metadata/1'), t.replace('https://alienonape.s3', 'https://evil.s3'), t + '<m-model>', t.replace('<m-model', '<m-frame')])
    assert.ok(parse(bad, aoa, AOA_GLB).error, bad.slice(0, 40));
});
test('unknowns test shape', () => {
  const u = COLLECTIONS.unk, t = '<m-character src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/unknown_regular_rigtest.glb"></m-character>\n';
  const known = new Set(['unknown_regular_rigtest', 'unknown_1of1_comet_ice_rigtest']); const { doc } = parse(t, u, known);
  assert.equal(render(doc, u), t); assert.equal(u.isOneOfOne(doc, 'unknown_regular_rigtest'), false); assert.equal(u.isOneOfOne(doc, 'unknown_1of1_comet_ice_rigtest'), true);
  assert.equal(render(applyChanges(doc, u, { body: 'unknown_1of1_comet_ice_rigtest' }, { body: [...known] }), u), t.replace('regular', '1of1_comet_ice'));
  assert.deepEqual(slotsOf(doc, u), { body: 'unknown_regular_rigtest' });
});
