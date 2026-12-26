// CHAIN SLOT OPTIONS — single source of truth for the server allowlist (lib/mml.js) and the client catalogue (catalog.js).
// Each option is ONE GLB in s3://alienonape/Glb/<file>.glb, written into the MML exactly like every other chain:
//   <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/Glb/<file with spaces as +>.glb" class="chains"></m-model>
// To add an option later (e.g. a chain-only / slab-only GOchain split, parked for now): upload the GLB to Glb/, add the name to
// AOA_GLB in lib/mml.js, add an entry here and a thumbs/chains_<file>.png. An entry with enabled:false is never writable.
export const CHAIN_OPTIONS = [
  { file: 'Rose gold', count: 739 },
  { file: 'white gold', count: 515 },
  { file: 'Black diamond', count: 220 },
  { file: 'Gold', count: 152 },
  // GOchain: chain + slab together in ONE file (Glb/GOchain.glb, 7.5 MB, own rig). Tested in Otherside by the user. Legendary.
  { file: 'GOchain', count: 5, tier: 'leg', label: 'GOchain', note: 'Chain + slab' },
];
export const enabledChains = () => CHAIN_OPTIONS.filter((o) => o.enabled !== false).map((o) => o.file);
