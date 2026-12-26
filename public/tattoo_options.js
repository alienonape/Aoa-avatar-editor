// ABDUCTION INK — CHEST INK, FACE INK and BODY INK are THREE independent optional slots. Single source of truth for the server allowlist (lib/mml.js) and the client catalogue (catalog.js).
// Each option is ONE standalone rigged tattoo trait GLB (89-bone Alien armature + one skin-hugging Tattoo_Chest_* / Tattoo_Face_* mesh) in
// s3://alienonape/unknowns_test/Glb/<file>.glb (the writable prefix; root Glb/ is read-only), written into the MML like every other trait and stacked on the Alien
// (it never replaces another slot; chest and face stack with each other and with every other trait):
//   <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/ink+chest+<logo>+<finish>.glb" class="tattoochest"></m-model>
//   <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/ink+face+<logo>+<finish>.glb" class="tattooface"></m-model>
// (MML class names are a-z only, so the slot ids are tattoochest / tattooface.)
// To add one: upload the GLB to unknowns_test/Glb/, add an entry here and a thumbs/<slot>_<file with _>.png. An entry with enabled:false is never writable.
const LOGOS = [['btc', 'BTC'], ['eth', 'ETH'], ['xrp', 'XRP'], ['ape', 'APE']];
const FINISHES = [['og black', 'OG Black', 'common'], ['slime', 'Radioactive Slime', 'rare'], ['liquid chrome', 'Liquid Chrome', 'epic'], ['bio cyan', 'Bio Cyan', 'epic'], ['plasma pink', 'Plasma Pink', 'leg']];
export const TATTOO_SLOTS = { tattoochest: 'chest', tattooface: 'face', tattoofullface: 'face', tattoobody: 'body' };
const build = (part) => LOGOS.flatMap(([l, L]) => FINISHES.map(([f, F, tier]) => ({ file: 'ink ' + part + ' ' + l + ' ' + f, label: L + ' · ' + F, tier, note: 'Abduction Ink · ' + part.toUpperCase() })));
export const CHEST_OPTIONS = build('chest');
// FULL FACE INK (2026-12-13): full-face/head/neck tattoos that match the three BODY INK bodysuits, offered in the same FACE INK slot (class tattooface).
// Each is ONE standalone rigged trait GLB (89-bone armature + Tattoo_Face_* mesh, clear of the eyes):
//   <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/ink_face_<name>.glb" class="tattooface"></m-model>
// File names use underscores only, and ink_face_* is never offered as an UNKNOWN / MINI body (lib/editor.js).
export const FULL_FACE_OPTIONS = [
  { file: 'ink_face_celestial_sigil', label: 'Celestial Sigil · Full Face', tier: 'epic', note: 'Abduction Ink · FACE · matches Celestial Sigil Bodysuit' },
  { file: 'ink_face_scifi_metallic_glow', label: 'Sci-Fi Metallic Glow · Full Face', tier: 'leg', note: 'Abduction Ink · FACE · matches Sci-Fi Metallic Glow Bodysuit' },
  { file: 'ink_face_bold_blackwork', label: 'Bold Blackwork · Full Face', tier: 'epic', note: 'Abduction Ink · FACE · matches Bold Blackwork Bodysuit' },
  { file: 'ink_face_bold_blackwork_samurai', label: 'Samurai Bold Blackwork · Full Face', tier: 'epic', note: 'Abduction Ink · FACE · matches Samurai Bold Blackwork Bodysuit' },
];
export const FACE_OPTIONS = [...build('face'), ...FULL_FACE_OPTIONS];
// BODY INK (2026-12-13): full-body tattoo bodysuits, a THIRD independent slot (class tattoobody). Each is ONE standalone rigged trait GLB (89-bone armature + Tattoo_FullBody_* mesh):
//   <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/ink_body_<name>.glb" class="tattoobody"></m-model>
// File names use underscores only, and ink_body_* is never offered as an UNKNOWN / MINI body (lib/editor.js).
export const BODY_OPTIONS = [
  { file: 'ink_body_celestial_sigil', label: 'Celestial Sigil Bodysuit', tier: 'epic', note: 'Abduction Ink · BODY' },
  { file: 'ink_body_scifi_metallic_glow', label: 'Sci-Fi Metallic Glow Bodysuit', tier: 'leg', note: 'Abduction Ink · BODY' },
  { file: 'ink_body_bold_blackwork_v2', label: 'Geometric Bold Blackwork v2 Bodysuit', tier: 'epic', note: 'Abduction Ink · BODY' },
  { file: 'ink_body_bold_blackwork_samurai', label: 'Samurai Bold Blackwork Bodysuit', tier: 'epic', note: 'Abduction Ink · BODY' },
];
export const TATTOO_OPTIONS = { tattoochest: CHEST_OPTIONS, tattooface: FACE_OPTIONS, tattoobody: BODY_OPTIONS };
const on = (list) => list.filter((o) => o.enabled !== false).map((o) => o.file);
export const enabledChest = () => on(CHEST_OPTIONS);
export const enabledFace = () => on(FACE_OPTIONS);
export const enabledBody = () => on(BODY_OPTIONS);
// FACE LAYERS (2026-12-13): a single face tat (ink face <logo> <finish>, class tattooface) and a whole-face tat (ink_face_*, class tattoofullface)
// can be worn together. Whole-face tats saved earlier as class tattooface (the only face slot before) stay valid and load as the whole-face layer.
export const enabledFullFace = () => on(FULL_FACE_OPTIONS);
export const isFullFaceFile = (f) => FULL_FACE_OPTIONS.some((o) => o.file === f);
export const enabledTattoos = () => [...enabledChest(), ...enabledFace(), ...enabledBody()];
