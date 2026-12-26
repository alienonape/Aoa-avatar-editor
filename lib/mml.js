// Strict MML model: parse only the exact shape the bucket uses, render it back byte-identically,
// and apply allowlisted trait changes. No user text ever reaches the output.
import { BASE } from './config.js';
import { enabledChains } from '../public/chain_options.js';
import { enabledChest, enabledFace, enabledFullFace, enabledBody, enabledTattoos, isFullFaceFile } from '../public/tattoo_options.js';
import { enabledCoats } from '../public/coat_options.js';

const SKINS = ['aqua', 'light gray', 'graY', 'x', 'red', 'HulK', 'blue', 'green', 'titanium', 'Au'];
const CHAINS = enabledChains();   // config-driven: public/chain_options.js (GOchain = one GLB, chain + slab, Legendary)
const EYES = ['normal', 'red laser', 'gold glow', 'laser aqua', 'green beam'];
const CHEST = enabledChest(), FACE = enabledFace(), FULLFACE = enabledFullFace(), BODY = enabledBody(); // ABDUCTION INK: public/tattoo_options.js (two independent standalone rigged tattoo slots, stack on the Alien)
const COAT = enabledCoats();   // COATS: public/coat_options.js (outerwear, own optional slot, class coat; GLB in unknowns_test/Glb/)
const HEADWEAR = ['blue bandana', 'red bandana', 'orange bandana', 'pink bandana', 'buckle hat'];
// Every file in s3://alienonape/Glb/ (listed 2026-10-29). Existing parts may stay in a file; only allowlisted ones can be chosen.
export const AOA_GLB = new Set([...enabledTattoos(), ...COAT, '2513', '3254', '3389', 'Au', 'Black diamond', 'GOchain', 'Gold', 'HulK', 'Rose gold', 'aqua', 'blue bandana', 'blue',
  'buckle hat', 'chromealien', 'daima1', 'daima2', 'galaxyandeyes', 'gm_mug', 'gold glow', 'graY', 'green beam', 'green', 'laser aqua', 'lavaandeyes',
  'light gray', 'lilpudgy4348', 'live', 'minichespie', 'normal', 'orange bandana', 'pink bandana', 'prop', 'red bandana', 'red laser', 'red', 'teal',
  'test', 'titanium', 'white gold', 'x']);

export const UNK_TAG = '@unk/';
export const isUnkFile = (f) => typeof f === 'string' && f.startsWith(UNK_TAG);
export const unkOneOfOne = (name) => /1of1|custombody/.test(String(name || ''));
export const COLLECTIONS = {
  aoa: {
    key: 'aoa', name: 'Alien on Ape', glbPrefix: 'Glb/', target: 'LIVE',
    // ABDUCTION INK tattoo traits live in the writable unknowns_test/Glb/ prefix (root Glb/ is read-only for the uploader).
    slotPrefix: { tattoochest: 'unknowns_test/Glb/', tattooface: 'unknowns_test/Glb/', tattoofullface: 'unknowns_test/Glb/', tattoobody: 'unknowns_test/Glb/', coat: 'unknowns_test/Glb/' },
    mmlKey: (id) => `Mml/${id}.mml`,
    validId: (id) => /^\d{1,4}$/.test(id) && +id >= 1 && +id <= 3333,
    slots: { skin: { char: true, values: SKINS }, chains: { values: CHAINS, nullable: true }, headwear: { values: HEADWEAR, nullable: true }, eyes: { values: EYES }, tattoochest: { values: CHEST, nullable: true }, tattooface: { values: FACE, nullable: true }, tattoofullface: { values: FULLFACE, nullable: true }, tattoobody: { values: BODY, nullable: true }, coat: { values: COAT, nullable: true } },
    order: ['chains', 'headwear', 'eyes', 'tattoochest', 'tattooface', 'tattoofullface', 'tattoobody', 'coat'],
    // An Unknowns test body may be put on a live AoA token as its m-character (file '@unk/<name>', src unknowns_test/Glb/<name>.glb).
    altChar: { tag: UNK_TAG, prefix: 'unknowns_test/Glb/' },
    isOneOfOne: (doc) => !SKINS.includes(doc.char.file) && !isUnkFile(doc.char.file),
  },
  unk: {
    key: 'unk', name: 'The Unknowns (test)', glbPrefix: 'unknowns_test/Glb/', target: 'TEST',
    mmlKey: (id) => `unknowns_test/Mml/${id}.mml`,
    validId: (id) => /^[a-z0-9_]{1,64}$/.test(id),
    slots: { body: { char: true, values: null /* runtime: unknowns_test/Glb listing */ } },
    order: [],
    isOneOfOne: (doc, id) => /1of1|custombody/.test(id) || /1of1|custombody/.test(doc.char.file),
  },
};
export const getCollection = (c) => (Object.hasOwn(COLLECTIONS, c) ? COLLECTIONS[c] : null);

const ATTR = /^ ([a-z]+)="([^"<>&\r\n]*)"/;
function attrs(s) {
  const out = []; let rest = s;
  while (rest.length) { const m = ATTR.exec(rest); if (!m) return null; out.push([m[1], m[2]]); rest = rest.slice(m[0].length); }
  return out;
}
// Per-slot GLB prefix (AoA tattoo -> unknowns_test/Glb/); every other slot keeps the collection prefix.
const slotCol = (col, slot) => (col.slotPrefix && Object.hasOwn(col.slotPrefix, slot) ? { ...col, glbPrefix: col.slotPrefix[slot] } : col);
const enc = (name) => name.replace(/ /g, '+');
const dec = (name) => name.replace(/\+/g, ' ');
export function srcToFile(src, col) {
  const pre = BASE + col.glbPrefix; if (!src.startsWith(pre)) return null;
  const f = src.slice(pre.length); if (!/^[A-Za-z0-9_+.-]{1,80}\.glb$/.test(f)) return null;
  return dec(f.slice(0, -4));
}
export const fileToSrc = (file, col) => (col.altChar && file.startsWith(col.altChar.tag)
  ? BASE + col.altChar.prefix + enc(file.slice(col.altChar.tag.length)) + '.glb' : BASE + col.glbPrefix + enc(file) + '.glb');
// m-character only: main prefix, or (AoA) the Unknowns test body prefix -> '@unk/<name>'
export function charSrcToFile(src, col) {
  const f = srcToFile(src, col); if (f != null || !col.altChar) return f;
  const g = srcToFile(src, { glbPrefix: col.altChar.prefix }); return g == null ? null : col.altChar.tag + g;
}

// Grammar (exactly what exists in the bucket):
//   <m-character ATTRS>  [ "\n  <m-model ATTRS></m-model>" ]*  ("\n" | "")  </m-character>  ("\n" | "")
export function parse(text, col, knownFiles) {
  if (typeof text !== 'string' || text.length > 8192) return { error: 'too large' };
  const m = /^<m-character((?: [a-z]+="[^"<>&\r\n]*")*)>((?:\n {2}<m-model(?: [a-z]+="[^"<>&\r\n]*")*><\/m-model>)*)(\n?)<\/m-character>(\n?)$/.exec(text);
  if (!m) return { error: 'unrecognised MML shape' };
  const ca = attrs(m[1]); if (!ca) return { error: 'bad attributes' };
  const cmap = Object.fromEntries(ca); if (ca.some(([k]) => !['src', 'id', 'name'].includes(k)) || new Set(ca.map(([k]) => k)).size !== ca.length || !cmap.src) return { error: 'bad m-character attributes' };
  const cf = charSrcToFile(cmap.src, col); if (cf == null || !knownFiles.has(cf)) return { error: 'm-character src not in allowlist' };
  const children = [];
  for (const line of m[2].split('\n').slice(1)) {
    const a = attrs(line.slice('  <m-model'.length, -'></m-model>'.length)); if (!a) return { error: 'bad m-model' };
    const am = Object.fromEntries(a);
    if (a.length !== 2 || a[0][0] !== 'src' || a[1][0] !== 'class' || !/^[a-z]{1,24}$/.test(am.class)) return { error: 'bad m-model attributes' };
    const f = srcToFile(am.src, slotCol(col, am.class)); if (f == null || !knownFiles.has(f)) return { error: 'm-model src not in allowlist' };
    if (col.slotPrefix && Object.hasOwn(col.slotPrefix, am.class) && !col.slots[am.class].values.includes(f)) return { error: 'm-model src not in allowlist' };
    if (children.some((c) => c.slot === am.class)) {
      // FACE LAYERS: one single face tat (ink face ...) + one whole-face tat may share class tattooface (either order); never two of the same layer.
      const prev = children.find((c) => c.slot === am.class);
      const pair = am.class === 'tattooface' && col.key === 'aoa' && children.filter((c) => c.slot === 'tattooface').length === 1
        && isFullFaceFile(prev.file) !== isFullFaceFile(f) && !children.some((c) => c.slot === 'tattoofullface');
      if (!pair) return { error: 'duplicate slot' };
    }
    children.push({ slot: am.class, file: f });
  }
  return { doc: { char: { attrs: ca, file: cf }, children, nl1: m[3], nl2: m[4] } };
}

export function render(doc, col) {
  const a = doc.char.attrs.map(([k, v]) => ` ${k}="${k === 'src' ? fileToSrc(doc.char.file, col) : v}"`).join('');
  const kids = doc.children.map((c) => `\n  <m-model src="${fileToSrc(c.file, slotCol(col, c.slot))}" class="${c.slot}"></m-model>`).join('');
  return `<m-character${a}>${kids}${doc.nl1}</m-character>${doc.nl2}`;
}

export function slotsOf(doc, col) {
  const out = {};
  for (const [s, def] of Object.entries(col.slots)) out[s] = def.char ? doc.char.file : (doc.children.find((c) => c.slot === s) || {}).file ?? null;
  if (col.key === 'aoa') { // FACE LAYERS: report the single face tat in tattooface and the whole-face tat in tattoofullface (a lone legacy whole-face line stays in tattooface)
    const face = doc.children.filter((c) => c.slot === 'tattooface');
    if (face.length === 2) { out.tattooface = face.find((c) => !isFullFaceFile(c.file)).file; out.tattoofullface = face.find((c) => isFullFaceFile(c.file)).file; }
    else if (face.length === 1 && isFullFaceFile(face[0].file) && out.tattoofullface) { out.tattooface = null; }
  }
  return out;
}

// changes: { slot: value|null }. Values must be in the slot allowlist; returns a NEW doc.
export function applyChanges(doc, col, changes, runtimeValues = {}) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('changes must be an object');
  const keys = Object.keys(changes); if (!keys.length || keys.length > 9) throw new Error('no changes');
  const d = structuredClone(doc);
  for (const slot of keys) {
    const def = Object.hasOwn(col.slots, slot) ? col.slots[slot] : null; if (!def) throw new Error(`unknown slot ${slot}`);
    const v = changes[slot]; const allowed = def.values || runtimeValues[slot] || [];
    if (v === null) { if (!def.nullable) throw new Error(`${slot} cannot be empty`); }
    else if (typeof v !== 'string' || !allowed.includes(v)) throw new Error(`value not allowed for ${slot}`);
    if (def.char) { d.char.file = v; continue; }
    const i = d.children.findIndex((c) => c.slot === slot);
    if (v === null) { if (i >= 0) d.children.splice(i, 1); }
    else if (i >= 0) d.children[i].file = v;
    else { // insert at canonical position relative to known slots
      const rank = (s) => { const r = col.order.indexOf(s); return r < 0 ? 99 : r; };
      let at = d.children.length; for (let j = 0; j < d.children.length; j++) if (rank(d.children[j].slot) > rank(slot)) { at = j; break; }
      d.children.splice(at, 0, { slot, file: v });
    }
  }
  if (col.key === 'aoa') normaliseFaceLayers(d, keys, doc);
  if (!d.children.length && !d.nl1 && doc.children.length) d.nl1 = '\n';
  if (d.children.length && !d.nl1) d.nl1 = '\n';
  return d;
}

export function lineDiff(a, b) {
  const A = a.split('\n'), B = b.split('\n'), n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { out.push([' ', A[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push(['-', A[i++]]); else out.push(['+', B[j++]]); }
  while (i < n) out.push(['-', A[i++]]); while (j < m) out.push(['+', B[j++]]);
  return out;
}

// AoA token -> wear an Unknowns test body. Canonical live format, traits (m-model parts) removed:
//   <m-character src=".../unknowns_test/Glb/<name>.glb" id="alienonape-{id}" name="Alien on Ape #{id}">\n</m-character>\n
export function withUnknown(doc, col, id, name, allowed) {
  if (!col.altChar) throw new Error('not supported for this collection');
  if (typeof name !== 'string' || !allowed.includes(name)) throw new Error('unknown body not allowed');
  return { char: { attrs: [['src', ''], ['id', `alienonape-${id}`], ['name', `Alien on Ape #${id}`]], file: col.altChar.tag + name }, children: [], nl1: '\n', nl2: doc.nl2 || '\n' };
}

// FACE LAYERS canonical form (AoA): class tattooface holds the single face tat (or, when no single face tat is worn, the whole-face tat, exactly as
// before this feature); class tattoofullface holds the whole-face tat only while a single face tat is worn too. So a token with only a whole-face tat
// keeps the old byte format, existing tokens round-trip unchanged, and removing either layer leaves the other one.
function normaliseFaceLayers(d, changed, doc) {
  const face = d.children.filter((c) => c.slot === 'tattooface'), full = d.children.find((c) => c.slot === 'tattoofullface');
  const legacyFull = face.find((c) => isFullFaceFile(c.file)), single = face.find((c) => !isFullFaceFile(c.file));
  if (face.length > 2 || (face.length === 2 && (!legacyFull || !single))) throw new Error('duplicate slot');
  let whole = full ? full.file : null;
  // picking a single face tat never drops a whole-face tat that was saved as class tattooface (unless the whole-face layer is explicitly changed)
  if (!legacyFull && !full && !changed.includes('tattoofullface') && changed.includes('tattooface') && single) {
    const before = doc.children.find((c) => c.slot === 'tattooface' && isFullFaceFile(c.file)); if (before) whole = before.file;
  }
  if (legacyFull) {
    if (changed.includes('tattoofullface') && full && full.file !== legacyFull.file) throw new Error('conflicting whole-face tattoos');
    whole = legacyFull.file;   // the whole-face tat sits in tattooface here, so tattoofullface:null only drops the (absent) separate layer
  }
  const one = single ? single.file : null;
  const at = d.children.findIndex((c) => c.slot === 'tattooface' || c.slot === 'tattoofullface');
  const rest = d.children.filter((c) => c.slot !== 'tattooface' && c.slot !== 'tattoofullface');
  const lines = [];
  if (one) { lines.push({ slot: 'tattooface', file: one }); if (whole) lines.push({ slot: 'tattoofullface', file: whole }); }
  else if (whole) lines.push({ slot: 'tattooface', file: whole });
  if (at < 0) {
    const rank = (x) => { const r = COLLECTIONS.aoa.order.indexOf(x); return r < 0 ? 99 : r; };
    let i = rest.length; for (let j = 0; j < rest.length; j++) if (rank(rest[j].slot) > rank('tattooface')) { i = j; break; }
    rest.splice(i, 0, ...lines);
  } else rest.splice(at, 0, ...lines);
  d.children = rest;
}
