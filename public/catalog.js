// Display catalogue (names, counts, rarity, thumbnails). The SERVER allowlist (lib/mml.js) is the authority.
import { CHAIN_OPTIONS } from './chain_options.js';
import { TATTOO_OPTIONS, FULL_FACE_OPTIONS, isFullFaceFile } from './tattoo_options.js';
export { isFullFaceFile };
import { COAT_OPTIONS } from './coat_options.js';
export const KEYMASTER = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
export const SHORT = '0xf563…41d3';
export const BASE = 'https://alienonape.s3.us-east-2.amazonaws.com/';
const tier = (n) => (n > 900 ? 'common' : n >= 300 ? 'rare' : n >= 100 ? 'epic' : 'leg');
const T = (slot, name, count, label) => ({ slot, name, count, tier: tier(count), label: label || name, thumb: `thumbs/${slot}_${(name || 'none').replace(/ /g, '_')}.png` });
export const COLS = {
  aoa: { key: 'aoa', name: 'ALIEN ON APE', target: 'LIVE', glbPrefix: 'Glb/', slotPrefix: { tattoochest: 'unknowns_test/Glb/', tattooface: 'unknowns_test/Glb/', tattoofullface: 'unknowns_test/Glb/', tattoobody: 'unknowns_test/Glb/', coat: 'unknowns_test/Glb/' }, mmlPrefix: 'Mml/', idHint: 'Token # (1–3333)',
    slots: [['skin', 'SKIN'], ['chains', 'CHAIN'], ['eyes', 'EYES'], ['headwear', 'HEAD'], ['tattoochest', 'CHEST INK'], ['tattooface', 'FACE INK'], ['tattoobody', 'BODY INK'], ['coat', 'COAT']],
    traits: {
      skin: [T('skin', 'aqua', 528), T('skin', 'light gray', 515), T('skin', 'graY', 504), T('skin', 'x', 500), T('skin', 'red', 345), T('skin', 'HulK', 309), T('skin', 'blue', 240), T('skin', 'green', 188), T('skin', 'titanium', 125), T('skin', 'Au', 79)],
      chains: [T('chains', null, 1707, 'Naked'), ...CHAIN_OPTIONS.filter((o) => o.enabled !== false).map((o) => ({ ...T('chains', o.file, o.count, o.label), ...(o.tier ? { tier: o.tier } : {}), ...(o.note ? { note: o.note } : {}) }))],
      eyes: [T('eyes', 'normal', 1996), T('eyes', 'red laser', 596), T('eyes', 'gold glow', 409), T('eyes', 'laser aqua', 223), T('eyes', 'green beam', 109)],
      headwear: [T('headwear', null, 1088, 'No hat'), T('headwear', 'blue bandana', 663), T('headwear', 'red bandana', 464), T('headwear', 'orange bandana', 454), T('headwear', 'pink bandana', 442), T('headwear', 'buckle hat', 222)],
      tattoochest: [{ ...T('tattoochest', null, 0, 'No chest tattoo'), tier: 'common', sub: 'Bare chest' }, ...TATTOO_OPTIONS.tattoochest.filter((o) => o.enabled !== false).map((o) => ({ ...T('tattoochest', o.file, 0, o.label), tier: o.tier, note: o.note, sub: 'Chest Ink' }))],
      tattooface: [{ ...T('tattooface', null, 0, 'No face tattoo'), tier: 'common', sub: 'Bare face' }, ...TATTOO_OPTIONS.tattooface.filter((o) => o.enabled !== false).map((o) => ({ ...T('tattooface', o.file, 0, o.label), tier: o.tier, note: o.note, sub: 'Face Ink' }))],
      tattoobody: [{ ...T('tattoobody', null, 0, 'No body tattoo'), tier: 'common', sub: 'Bare skin' }, ...TATTOO_OPTIONS.tattoobody.filter((o) => o.enabled !== false).map((o) => ({ ...T('tattoobody', o.file, 0, o.label), tier: o.tier, note: o.note, sub: 'Body Ink' }))],
      // FACE LAYERS: whole-face layer (class tattoofullface, only written next to a single face tat); not a tab of its own, shown inside FACE INK
      tattoofullface: FULL_FACE_OPTIONS.filter((o) => o.enabled !== false).map((o) => ({ ...T('tattooface', o.file, 0, o.label), tier: o.tier, note: o.note, sub: 'Face Ink' })),
      coat: [{ ...T('coat', null, 0, 'No coat'), tier: 'common', sub: 'No outerwear' }, ...COAT_OPTIONS.filter((o) => o.enabled !== false).map((o) => ({ ...T('coat', o.file, 0, o.label), tier: o.tier, note: o.note, sub: 'Outerwear' }))],
    } },
  unk: { key: 'unk', name: 'THE UNKNOWNS', target: 'TEST', test: true, glbPrefix: 'unknowns_test/Glb/', mmlPrefix: 'unknowns_test/Mml/', idHint: 'Test token id (e.g. unknown_regular_rigtest)',
    slots: [['body', 'BODY']], traits: {} },
};
export const glbUrl = (col, file, slot) => BASE + ((slot && COLS[col].slotPrefix && COLS[col].slotPrefix[slot]) || COLS[col].glbPrefix) + String(file).replace(/ /g, '+') + '.glb';
const UNK_MATS = ['aurora_chrome', 'comet_ice', 'dark_matter', 'event_horizon', 'meteorite_iron', 'moon_regolith', 'nebula_glass', 'pulsar_opal', 'quasar_core', 'solar_plasma'];
// works for any rig version (…_rigtest, …_zerog, …): thumbnail by material name, regular body otherwise
const UNK_THUMBS = {
  robot1_gold: 'thumbs/unk_robot1_gold.png',
  robot2_shu_copper: 'thumbs/unk_robot2_shu_copper.png',
  robot3_mai_violet: 'thumbs/unk_robot3_mai_violet.png',
  lil_chespie_og: 'thumbs/chesp_thumb.png',
  lil_chespie_2513: 'thumbs/full_aoa_2513.png',
  lil_chespie_3254: 'thumbs/unk_lil_chespie_3254.png',
};
// MINIS (2026-12-13): 27 Mini Alien bodies (89-bone Alien rig, ~1.09 m) in unknowns_test/Glb/mini_alien_*.glb; loaded on an AoA token like an Unknown.
export const isMini = (f) => /^mini_alien_[a-z0-9_]{1,60}$/.test(String(f || ''));
export function unkThumb(file) {
  const f = String(file || '');
  if (UNK_THUMBS[f]) return UNK_THUMBS[f];
  if (isMini(f)) return 'thumbs/unk_' + f + '.png';
  const mat = /1of1|custombody/.test(f) ? UNK_MATS.find((m) => f.includes(m)) : null;
  return mat ? `thumbs/unk_${mat}.png` : 'thumbs/unk_regular_2090.png';
}
export const unkName = (id) => {
  const s = String(id);
  if (/^lil_chespie/.test(s)) return 'Lil Chespie';
  if (isMini(s)) return 'Mini · ' + s.slice(11).replace(/_/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  return s.replace(/^unknown_/, '').replace(/_rigtest$/, '').replace(/_zerog$/, ' · zero-G').replace(/^1of1_/, '1/1 · ').replace(/_/g, ' ');
};
export const aoaImg = (id) => `https://bafybeihiyxaitaqzyskyamgwvh2muftcfsy64kmgke3drqj2k7bttongn4.ipfs.w3s.link/${id}.webp`;
