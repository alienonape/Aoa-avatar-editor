// AoA Avatar Editor v1: three.js viewer. GLBs load straight from the public S3 bucket (read-only).
// One renderer; normal mode = one avatar; compare mode = scissor split (left BEFORE / right AFTER).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map();
export function loadGlb(url) {
  if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, (g) => res(g.scene), undefined, rej)));
  return cache.get(url).then((s) => SkeletonUtils.clone(s));
}
// shallow clone keeps skinned meshes bound to the clone's own bones (each AoA part GLB ships its own copy of the skeleton)
// VIEWER-ONLY material patches (never written back to any GLB). gold_glow.glb (S3 Glb/gold glow.glb) maps its eye UVs
// (u .30-.68, v .04-.14) onto a blue-grey bake-padding area of its own baseColor/emissive textures (avg rgb 58,120,131),
// so a correct glTF renderer shows pale blue-white eyes. Here we replace that one eye material with a flat gold glow.
const PATCHES = {
  gold_glow: (m) => { const n = m.clone(); n.map = null; n.emissiveMap = null; n.color.setRGB(0.95, 0.58, 0.02, THREE.SRGBColorSpace);
    n.emissive.setRGB(1.0, 0.5, 0.0, THREE.SRGBColorSpace); n.emissiveIntensity = 0.85; n.metalness = 0.3; n.roughness = 0.35; n.specularColorMap = null; n.needsUpdate = true; return n; },
};
const PATCH_MATCH = { gold_glow: /gold(_|\+|%20| )glow\.glb$/i };
function patchMaterials(root, url) {
  const key = Object.keys(PATCHES).find((k) => PATCH_MATCH[k].test(url)); if (!key) return root;
  root.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(PATCHES[key]) : PATCHES[key](o.material); });
  return root;
}
function fixClone(root) { root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } }); return root; }

// FACE LAYERS (viewer-only): when a single face tat (ink face <logo> <finish>) is worn together with a whole-face tat (ink_face_*),
// the two shells sit ~0.05 mm apart where they overlap, which z-fights. Draw the whole-face shell first, then the single face tat
// on top of it (polygon offset toward the camera, depth test kept so the head still occludes it from behind).
const SINGLE_FACE = /\/ink[+ ]face[+ ][^/]*\.glb$/i, FULL_FACE = /\/ink_face_[^/]*\.glb$/i;
function layerFaceInk(parts, urls) {
  const single = parts.filter((_, i) => SINGLE_FACE.test(urls[i])), full = parts.filter((_, i) => FULL_FACE.test(urls[i]));
  if (!single.length || !full.length) return;
  for (const p of full) p.traverse((o) => { if (o.isMesh) o.renderOrder = 1; });
  for (const p of single) p.traverse((o) => {
    if (!o.isMesh) return; o.renderOrder = 2;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.needsUpdate = true; }
  });
}
// every AoA part GLB carries its own copy of the 89-bone UE5 skeleton: bind all skinned parts to the body's bones by name
export function rebindToBody(parts) {
  const bones = {}; let body = null;
  parts[0].traverse((o) => { if (o.isBone && !bones[o.name]) bones[o.name] = o; if (o.isSkinnedMesh && !body) body = o; });
  if (!body) return false;
  for (const p of parts.slice(1)) p.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name] || b), o.skeleton.boneInverses.map((m) => m.clone())), o.bindMatrix);
  });
  return true;
}
// ---- viewer-only animation (never written to any GLB/MML): MIT clips from mml-io/3d-web-experience (UE5 Manny names),
// retargeted at runtime onto our 89-bone UE5 skeleton: keep rotation tracks of bones we have, pelvis translation rescaled.
const CLIPS = { idle: 'anim/anim_idle.glb', run: 'anim/anim_run.glb', air: 'anim/anim_air.glb', flip: 'anim/anim_double_jump.glb' };
const clipSrc = new Map();
function loadClipSrc(k) { if (!clipSrc.has(k)) clipSrc.set(k, new Promise((res, rej) => loader.load(CLIPS[k], (g) => res(g), undefined, rej))); return clipSrc.get(k); }
export async function retarget(k, targetRoot) {
  const g = await loadClipSrc(k), clip = g.animations[0], have = {}, src = {};
  targetRoot.traverse((o) => { if (o.isBone && !have[o.name]) have[o.name] = o; });
  g.scene.traverse((o) => { if (!src[o.name]) src[o.name] = o; });
  const tp = have.pelvis, sp = src.pelvis, ratio = tp && sp && sp.position.length() ? tp.position.length() / sp.position.length() : 1;
  const tracks = [];
  for (const t of clip.tracks) {
    const i = t.name.lastIndexOf('.'), bone = t.name.slice(0, i), prop = t.name.slice(i + 1);
    if (!have[bone] || bone === 'root') continue;
    if (prop === 'quaternion') tracks.push(new THREE.QuaternionKeyframeTrack(bone + '.quaternion', t.times, t.values));
    else if (prop === 'position' && bone === 'pelvis' && tp && sp) {
      const v = t.values.slice(); for (let j = 0; j < v.length; j += 3) {
        v[j] = tp.position.x + (v[j] - sp.position.x) * ratio * 0;              // in place: no lateral root drift
        v[j + 1] = tp.position.y + (v[j + 1] - sp.position.y) * ratio;
        v[j + 2] = tp.position.z + (v[j + 2] - sp.position.z) * ratio; }
      tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', t.times, v));
    }
  }
  return new THREE.AnimationClip(k, clip.duration, tracks);
}

export class Viewer {
  constructor(canvas, { transparent = true, ring = true, accent = 0x7cff4f } = {}) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: transparent, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95; r.outputColorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(r); this.env = pm.fromScene(new RoomEnvironment(r), 0.04).texture;
    this.after = this._scene(ring, accent); this.before = this._scene(ring, accent);
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200); this.camB = this.cam.clone();
    // Camera: 1-finger / left-drag orbit · pinch / wheel / middle-drag zoom · 2-finger / right-drag / shift-drag pan. Same in every 3D view (incl. TEST MODE).
    this.ctl = new OrbitControls(this.cam, canvas);
    Object.assign(this.ctl, { enablePan: true, screenSpacePanning: true, enableZoom: true, zoomToCursor: false, enableDamping: true, dampingFactor: 0.1, rotateSpeed: 0.9, panSpeed: 0.9, zoomSpeed: 1.0,
      minPolarAngle: 0.12, maxPolarAngle: Math.PI / 2 - 0.04, minDistance: 0.9, maxDistance: 14 });
    this.ctl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.ctl.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.compare = false; this.autoSpin = true;
    this.ctl.addEventListener('start', () => { this.autoSpin = false; this.userMoved = true; });
    this.ctl.addEventListener('change', () => this.clampCam());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    this.resize(); this._loop = this._loop.bind(this); requestAnimationFrame(this._loop);
  }
  _scene(ring, accent) {
    const s = new THREE.Scene(); s.environment = this.env;
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.5, 3, 2.5); s.add(key);
    const rim = new THREE.DirectionalLight(0xcfe8ff, 1.2); rim.position.set(-2, 2.2, -2.5); s.add(rim);
    s.add(new THREE.HemisphereLight(0xbfd8ff, 0x0b1222, 0.5));
    if (ring) {
      const g = new THREE.Group(); g.name = 'pedestal';
      const mk = (r1, r2, c, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 96), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; };
      g.add(mk(0.36, 0.38, accent, 0.95), mk(0.44, 0.452, accent, 0.55), mk(0.52, 0.526, 0xffffff, 0.22));
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 64), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.16, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; g.add(glow); s.add(g); s.userData.ped = g;
    }
    s.userData.avatar = new THREE.Group(); s.add(s.userData.avatar);
    return s;
  }
  async set(urls, which = 'after') {
    const s = this[which], tok = (s.userData.tok = Symbol());
    const parts = (await Promise.all(urls.map(loadGlb))).map(fixClone).map((p, i) => patchMaterials(p, urls[i]));
    if (s.userData.tok !== tok) return;                       // a newer swap won
    layerFaceInk(parts, urls);
    const g = new THREE.Group(); parts.forEach((p) => g.add(p));
    rebindToBody(parts);
    s.remove(s.userData.avatar); s.userData.avatar = g; s.add(g);
    // normalise: feet on y=0, height 1.75, centred
    g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3());
    const k = 1.75 / (sz.y || 1); g.scale.setScalar(k);
    g.position.set(-(b.min.x + sz.x / 2) * k, -b.min.y * k, -(b.min.z + sz.z / 2) * k);
    if (s.userData.ped) s.userData.ped.scale.setScalar(Math.max(0.9, Math.min(1.6, Math.max(sz.x, sz.z) * k / 0.75)));
    if (which === 'after') { const nb = { w: Math.max(sz.x, sz.z) * k, h: 1.75, d: Math.min(sz.x, sz.z) * k }, ch = !this.box || Math.abs(nb.w - this.box.w) > 0.05;
      this.box = nb; if (!this.framed && !this.play && ch) { this.userMoved = false; this.fit(); } }
    return g;
  }
  frame(target = [0, 0.95, 0], dist = 4.6, az = 0.35, elev = 0.25) {
    this.framed = true; this.ctl.target.set(...target);
    this.cam.position.set(Math.sin(az) * dist, target[1] + elev, Math.cos(az) * dist); this.ctl.update(); this.clampCam();
  }
  // auto-fit camera to the avatar's normalised bounding box (handles wide Unknowns bodies + T-pose arms)
  fit() { if (!this.box) return this.frame(); const t = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)), { w, h, d } = this.box;
    const rad = Math.hypot(w / 2, d / 2), we = (this.compare ? 0.6 : 1) * rad; // rotation-invariant (auto-spin), near face counted
    const dist = Math.max((h / 2) / t, we / (t * this.cam.aspect)) * 1.1 + rad; this.frame([0, h / 2, 0], dist, 0.35, 0.12); this.framed = false; }
  // Camera collision: target stays inside the avatar's box (can't lose the model), camera stays outside the avatar's
  // bounding cylinder + above the floor, polar angle never goes under the ground. In TEST MODE the playground handles the follow.
  limits() { const b = this.box || { w: 0.8, h: 1.75, d: 0.5 }; const rad = Math.hypot(b.w / 2, b.d / 2);
    return { rad, h: b.h, minD: Math.max(0.9, rad * 1.25 + 0.45), maxD: Math.max(6, b.h * 5) }; }
  clampCam() {
    if (this._clamping) return; this._clamping = true;
    const L = this.limits(), t = this.ctl.target, c = this.cam.position;
    if (!this.play) {
      const r = Math.hypot(t.x, t.z), maxR = L.rad * 0.6; if (r > maxR) { t.x *= maxR / r; t.z *= maxR / r; }
      t.y = THREE.MathUtils.clamp(t.y, L.h * 0.12, L.h * 0.98);
    }
    this.ctl.minDistance = L.minD; this.ctl.maxDistance = L.maxD;
    const off = c.clone().sub(t), dist = THREE.MathUtils.clamp(off.length(), L.minD, L.maxD); off.setLength(dist); c.copy(t).add(off);
    const floor = this.floorAt ? this.floorAt(c.x, c.z) : 0; if (c.y < floor + 0.08) c.y = floor + 0.08;
    if (!this.play) { const hr = Math.hypot(c.x, c.z); if (c.y < L.h + 0.05 && hr < L.rad + 0.25) { const k = (L.rad + 0.25) / Math.max(hr, 1e-3); c.x *= k; c.z *= k; } }
    this._clamping = false;
  }
  resetView() { this.userMoved = false; if (this.play) { this.play.resetCam(); return; } this.framed = false; this.fit(); this.autoSpin = true; }
  setCompare(on) { this.compare = on; this.resize(); }
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false); const a = this.compare ? (w / 2) / h : w / h;
    this.cam.aspect = a; this.cam.fov = a < 0.75 ? 38 : 30; this.cam.updateProjectionMatrix(); if (!this.framed && !this.play && this.box) this.fit();
  }
  _loop(t) {
    requestAnimationFrame(this._loop);
    if (this.play) { this.play.tick(); } else if (this.autoSpin && !this.frozen) { const a = this.after.userData.avatar, b = this.before.userData.avatar; a.rotation.y += 0.004; b.rotation.y = a.rotation.y; }
    this.ctl.update(); const r = this.renderer, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!this.compare) { r.setScissorTest(false); r.setViewport(0, 0, w, h); r.render(this.after, this.cam); return; }
    r.setScissorTest(true);
    r.setViewport(0, 0, w / 2, h); r.setScissor(0, 0, w / 2, h); r.render(this.before, this.cam);
    r.setViewport(w / 2, 0, w / 2, h); r.setScissor(w / 2, 0, w / 2, h); r.render(this.after, this.cam);
  }
}

// ---- Test-mode playground (viewer only): ground + starfield, joystick/WASD move, Space/Jump with double jump, follow cam.
export class Playground {
  constructor(viewer) {
    this.v = viewer; this.on = false; this.input = { x: 0, y: 0 }; this.keys = new Set();
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.vy = 0; this.jumps = 0; this.yaw = 0; this.state = '';
    this.clock = new THREE.Clock(); this.world = this._world();
    addEventListener('keydown', (e) => { if (!this.on || /input|textarea/i.test(e.target.tagName)) return; const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); this.jump(); } else this.keys.add(k); });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }
  _world() {
    const w = new THREE.Group(); w.name = 'playground';
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 96), new THREE.MeshStandardMaterial({ color: 0x050912, roughness: 1, metalness: 0, envMapIntensity: 0.12 }));
    ground.rotation.x = -Math.PI / 2; w.add(ground);
    const grid = new THREE.GridHelper(80, 80, 0x7cff4f, 0x163049); grid.position.y = 0.002; grid.material.transparent = true; grid.material.opacity = 0.6; w.add(grid);
    const pad = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.26, 96), new THREE.MeshBasicMaterial({ color: 0x7cff4f, transparent: true, opacity: .75 })); pad.rotation.x = -Math.PI / 2; pad.position.y = .004; w.add(pad);
    this.blocks = []; // physical: the avatar stops at the sides and can stand on top (look unchanged)
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 9 + (i % 3) * 5, h = 0.4 + (i % 4) * 0.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.2), new THREE.MeshStandardMaterial({ color: 0x111d33, roughness: .6, emissive: i % 5 === 0 ? 0x3a0608 : 0x10300a, emissiveIntensity: .6 }));
      b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); w.add(b); this.blocks.push({ x: b.position.x, z: b.position.z, hw: 0.6, h }); }
    const n = 1600, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      p.set([s * Math.cos(t) * 60, Math.abs(u) * 60 + 2, s * Math.sin(t) * 60], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    w.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe9ff, size: 0.22, sizeAttenuation: true, fog: false })));
    return w;
  }
  async enable(on) {
    const s = this.v.after; this.on = on; this.v.play = on ? this : null;
    if (on) {
      s.add(this.world); if (s.userData.ped) s.userData.ped.visible = false; s.fog = new THREE.Fog(0x070b14, 14, 48);
      const g = s.userData.avatar; this.g = g; this.pos.set(0, 0, 0); this.vy = 0; this.jumps = 0; this.yaw = 0; this.ground = 0; this.lastTgt = null;
      this.baseY = g.position.y; this.baseX = g.position.x; this.baseZ = g.position.z;
      this.mixer = new THREE.AnimationMixer(g); this.acts = {};
      for (const k of ['idle', 'run', 'air', 'flip']) { try { const c = await retarget(k, g); this.acts[k] = this.mixer.clipAction(c); } catch (e) { console.warn('clip', k, e); } }
      if (this.acts.flip) { this.acts.flip.setLoop(THREE.LoopOnce); this.acts.flip.clampWhenFinished = true; }
      this.go('idle', 0); this.v.autoSpin = false; this.v.ctl.enabled = true; this.v.floorAt = (x, z) => this.floorAt(x, z, 0.0, Infinity); this.resetCam(); this.clock.getDelta();
    } else {
      s.remove(this.world); s.fog = null; if (s.userData.ped) s.userData.ped.visible = true;
      if (this.mixer) { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.g); }
      if (this.g) { this.g.position.set(this.baseX, this.baseY, this.baseZ); this.g.rotation.set(0, 0, 0); this.g.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); }); }
      this.v.ctl.enabled = true; this.v.floorAt = null; this.v.framed = false; this.v.userMoved = false; this.v.fit();
    }
  }
  go(k, fade = 0.2) { if (this.state === k || !this.acts[k]) return; const a = this.acts[k], b = this.acts[this.state];
    a.reset().setEffectiveWeight(1).fadeIn(fade).play(); if (b) b.fadeOut(fade); this.state = k; }
  jump() { if (!this.on) return; if (this.jumps === 0 && this.grounded()) { this.vy = 5.2; this.jumps = 1; this.go('air', .1); }
    else if (this.jumps === 1) { this.vy = 5.6; this.jumps = 2; this.go('flip', .08); } }
  // highest walkable surface under (x,z) that is at or below the feet (y) + step tolerance
  floorAt(x, z, rad = 0, y = Infinity) { let f = 0; for (const b of this.blocks) if (Math.abs(x - b.x) <= b.hw + rad && Math.abs(z - b.z) <= b.hw + rad && b.h <= y + 0.06) f = Math.max(f, b.h); return f; }
  collide(p) { // push the avatar's circle (radius R) out of any block whose top is above the feet
    const R = this.R; for (const b of this.blocks) { if (p.y >= b.h - 0.02) continue;
      const cx = THREE.MathUtils.clamp(p.x, b.x - b.hw, b.x + b.hw), cz = THREE.MathUtils.clamp(p.z, b.z - b.hw, b.z + b.hw), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const ox = b.hw + R - Math.abs(p.x - b.x), oz = b.hw + R - Math.abs(p.z - b.z); if (ox < oz) p.x += Math.sign(p.x - b.x || 1) * ox; else p.z += Math.sign(p.z - b.z || 1) * oz; } } }
  get R() { return Math.max(0.22, Math.min(0.5, ((this.v.box && this.v.box.d) || 0.45) * 0.5)); }
  grounded() { return this.pos.y <= this.ground + 0.0001; }
  camCollide(tgt) { // keep the camera out of the blocks and the avatar's capsule
    const c = this.v.cam.position;
    for (const b of this.blocks) if (Math.abs(c.x - b.x) < b.hw + 0.08 && Math.abs(c.z - b.z) < b.hw + 0.08 && c.y < b.h + 0.1) c.y = b.h + 0.1;
    const dx = c.x - this.pos.x, dz = c.z - this.pos.z, hr = Math.hypot(dx, dz), r = this.R + 0.45;
    if (hr < r && c.y < this.pos.y + 1.9) { const k = r / Math.max(hr, 1e-3); c.x = this.pos.x + dx * k; c.z = this.pos.z + dz * k; } }
  resetCam() { const sc = Math.max(1, Math.min(1.7, ((this.v.box && this.v.box.d) || 0.5) / 0.6)), tgt = new THREE.Vector3(this.pos.x, 0.95 + this.pos.y, this.pos.z);
    const back = new THREE.Vector3(Math.sin(this.yaw) * -5.6 * sc, 1.6 * sc, Math.cos(this.yaw) * -5.6 * sc); if (!this.on) back.set(0, 1.6 * sc, 5.6 * sc);
    this.v.ctl.target.copy(tgt); this.v.cam.position.copy(tgt).add(back); this.v.ctl.update(); this.lastTgt = tgt.clone(); }
  tick() {
    const dt = Math.min(0.05, this.clock.getDelta()), k = this.keys;
    let ix = this.input.x, iy = this.input.y;
    if (k.has('a') || k.has('arrowleft')) ix -= 1; if (k.has('d') || k.has('arrowright')) ix += 1;
    if (k.has('w') || k.has('arrowup')) iy += 1; if (k.has('s') || k.has('arrowdown')) iy -= 1;
    const m = Math.min(1, Math.hypot(ix, iy)), cam = this.v.cam;
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const dir = fwd.multiplyScalar(iy).add(right.multiplyScalar(ix)); if (dir.lengthSq() > 1) dir.normalize();
    const speed = 4.2 * m; this.pos.addScaledVector(dir, speed * dt); this.collide(this.pos);
    this.ground = this.floorAt(this.pos.x, this.pos.z, 0, this.pos.y);
    if (m > 0.05) { const want = Math.atan2(dir.x, dir.z); let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 12); }
    this.vy -= 14 * dt; this.pos.y = Math.max(this.ground, this.pos.y + this.vy * dt);
    if (this.grounded() && this.vy < 0) { this.vy = 0; if (this.jumps) this.jumps = 0; }
    if (this.grounded()) this.go(m > 0.05 ? 'run' : 'idle'); else if (this.state !== 'flip') this.go('air', .15);
    if (this.acts.run) this.acts.run.timeScale = 0.6 + 0.6 * m;
    this.mixer && this.mixer.update(dt);
    const g = this.g; g.position.set(this.baseX + this.pos.x, this.baseY + this.pos.y, this.baseZ + this.pos.z); g.rotation.y = this.yaw;
    // follow camera: the target tracks the avatar and the camera moves with it, so the user's orbit / zoom / pan offset is kept
    const tgt = new THREE.Vector3(this.pos.x, 0.95 + this.pos.y, this.pos.z), t = this.v.ctl.target;
    if (!this.lastTgt) this.lastTgt = tgt.clone();
    const step = tgt.clone().sub(this.lastTgt); t.add(step); cam.position.add(step); this.lastTgt.copy(tgt);
    // pan stays within 1.5 m of the avatar so it can't be lost
    const po = t.clone().sub(tgt); if (po.length() > 1.5) { po.setLength(1.5); const nt = tgt.clone().add(po), dd = nt.sub(t); t.add(dd); cam.position.add(dd); }
    this.v.clampCam(); this.camCollide(tgt);
  }
}
