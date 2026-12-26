// Real unknowns_test MMLs (downloaded read-only to /tmp/unk_mml) parse + round-trip byte-identically.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { parse, render, slotsOf, applyChanges, COLLECTIONS } from '../lib/mml.js';
const dir = '/tmp/unk_mml', unk = COLLECTIONS.unk;
test('real unknowns_test MMLs round-trip', { skip: !fs.existsSync(dir) }, () => {
  const files = fs.readdirSync(dir), known = new Set(files.map((f) => f.replace(/\.mml$/, '')));
  assert.ok(files.length >= 1);
  for (const f of files) { const t = fs.readFileSync(`${dir}/${f}`, 'utf8'); const r = parse(t, unk, known); assert.ok(!r.error, f + ' ' + r.error); assert.equal(render(r.doc, unk), t); assert.equal(slotsOf(r.doc, unk).body, f.replace(/\.mml$/, '')); }
  const t = fs.readFileSync(`${dir}/unknown_regular_rigtest.mml`, 'utf8'); const { doc } = parse(t, unk, known);
  const out = render(applyChanges(doc, unk, { body: 'unknown_1of1_comet_ice_rigtest' }, { body: [...known] }), unk);
  assert.equal(out, t.replace('unknown_regular_rigtest.glb', 'unknown_1of1_comet_ice_rigtest.glb'));
});
