// COATS (2026-12-13): outerwear, a separate optional slot (MML class "coat") that stacks on the Alien and never replaces another slot.
// Each option is ONE standalone rigged trait GLB (89-bone Alien armature + coat mesh, cloth-simulated drape, own PBR textures) in the writable prefix
// s3://alienonape/unknowns_test/Glb/<file>.glb (root Glb/ is read-only for the uploader):
//   <m-model src="https://alienonape.s3.us-east-2.amazonaws.com/unknowns_test/Glb/cheetah_coat_hq_v2.glb" class="coat"></m-model>
// To add one: upload the GLB to unknowns_test/Glb/, add an entry here and a thumbs/coat_<file>.png. An entry with enabled:false is never writable.
export const COAT_OPTIONS = [
  { file: 'cheetah_coat_hq_v2', label: 'Cheetah Coat HQ v2', tier: 'leg', note: 'Outerwear · Cheetah fur coat' },
  { file: 'cheetah_coat_hq_v3', label: 'Cheetah Coat HQ v3', tier: 'leg', note: 'Outerwear · Cheetah fur coat · narrower front opening' },
  { file: 'cheetah_coat_hq_v4', label: 'Cheetah Coat HQ v4', tier: 'leg', note: 'Outerwear · Cheetah fur coat' },
];
export const enabledCoats = () => COAT_OPTIONS.filter((o) => o.enabled !== false).map((o) => o.file);
export const isCoatFile = (f) => COAT_OPTIONS.some((o) => o.file === f);
