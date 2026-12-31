// Everything that grows, and the loose rock: G.nature. Trees come in three detail levels that dissolve into each other:
//   near full models | middle light models | everything else up to 1400 m picture cards | beyond that groves on the far view
// nature-worker.js decides where things stand, one tile of 256 m at a time. Nothing here blocks: a tile appears when it is planted.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { clamp } from '../core/math.js';
import { HALF, TILE, PACK, NT } from './data.js';
import { bakeNatureTextures } from './nature-tex.js';
import { buildTrees, buildGroves } from './nature-models.js';
import { FU, FADE, NV, treeMaterial, impostorMaterial, casterMaterial, impostorDepthMaterial, bakeImpostors } from './nature-mat.js';
import { Rocks } from './nature-rocks.js';
import { Undergrowth } from './nature-ground.js';
import { POLY } from '../render/look.js';
import { MODELS, NEAR_TREE, FAR_TREE, GROVE, TU, polyTrees } from './nature-poly.js';

const S = 12, CELL = 16, CN = TILE / CELL, CAP = [40, 200, 420];                 // floats per instance; most instances per model: near, middle, casters
const CASTERS = ['pineA', 'spruceA', 'birchA', 'oakA', 'shrub'], AS = { pine: 0, young: 0, spruce: 1, birch: 2, aspen: 2, oak: 3, linden: 3, maple: 3, rowan: 2, bush: 4 };
/** How each picture matches its model: sun, wrapped light, sky, coverage. */
const FIT = { def: [1, 0.55, 1.1, 1.12], pine: [0.95, 0.75, 1.25, 1.2], spruce: [0.7, 0.62, 1.3, 1.02], grove: [0.95, 0.7, 1.2, 1.15] };
/** How dense a crown is per metre, and its shape: middle and half height as share of the tree (half 0: a cone). */
const DEN = { pine: 0.32, young: 0.5, spruce: 0.42, birch: 0.3, aspen: 0.3, rowan: 0.5, bush: 0.7, grove: 0.12 }, SHAPE = { pine: [0.76, 0.3], young: [0.5, 0.55], spruce: [0, 0], birch: [0.62, 0.42], aspen: [0.66, 0.36], bush: [0.45, 0.6], grove: [0.6, 0.5] };
const mainOnly = () => Shadows.cascade < 0;
/** Casters are sorted so that those reaching the sharpest cascade come first. */
function casterTest() { const c = Shadows.cascade, L = this.userData.list; if (c !== 0 && c !== 1) return false; L.g.instanceCount = c ? L.n : L.n0; L.g.drawRange.count = c ? Math.round(L.g.index.count * 0.5 / 3) * 3 : Infinity; return L.g.instanceCount > 0; }

export class Nature {
  constructor(world, scene, stream) {
    this.name = 'nature'; this.world = world; this.scene = scene; this.stream = stream; this.tiles = new Map(); this.group = new THREE.Group(); this.group.name = 'nature'; this.group.matrixAutoUpdate = false; scene.add(this.group); this.near_ = []; this.holes = []; this.asked = 0; this.t = 0; this.stats = { near: 0, mid: 0, cast: 0, tiles: 0, trees: 0, ms: 0 };
    this.ring = Array.from({ length: 64 }, () => ({ type: 'cyl', x: 0, z: 0, y: 0, hy: 0, r: 0.2, tag: 'tree', index: 0, kind: '', thin: false })); this.ringAt = 0; this.shaken = new Map(); this.wind = 0.3; this._m = new THREE.Matrix4(); this._fr = new THREE.Frustum(); this._f = new THREE.Vector3(); this.P = new Float64Array(24); this.far = [];
    this.worker = new Worker(new URL('./nature-worker.js', import.meta.url), { type: 'module' }); this.inbox = []; this.worker.onmessage = (e) => this.inbox.push(e.data); this.worker.onerror = (e) => console.error('nature worker', e.message, e.filename, e.lineno); if (G.physics) G.physics.trees = this;
  }
  async build() {
    if (POLY) { this.models = MODELS; this.info = MODELS.map((m) => ({ rad: { shrub: 0, juniper: 0, hazel: 0, youngP: 0 }[m.id] ?? m.trunk * 1.05, h: m.top, wide: m.wide, sp: m.sp })); this.pm = polyTrees(FU.uWind, this.stream.mask); this.pf = polyTrees(FU.uWind, this.stream.mask, true); this.rocks = new Rocks(this.group); this.floor = { update() {}, ready() {}, clear() {} }; this._grovesInit(); this.group.updateMatrixWorld(true); this.ok = true; return; }
    const t0 = performance.now(), R = G.renderer, T = bakeNatureTextures(R, 2); FU.tFA.value = T.a; FU.tFB.value = T.b; const t1 = performance.now(); this.models = buildTrees(); const all = [...this.models, ...buildGroves(this.models)];
    FU.uVar.value = Array.from({ length: NV }, (_, i) => { const m = all[i]; return m ? new THREE.Vector4(m.wide * 1.02, (m.top + m.low) / 2, (m.top - m.low) / 2, DEN[m.sp] ?? 0.3) : new THREE.Vector4(1, 1, 1, 0.5); }); FU.uCrown.value = Array.from({ length: NV }, (_, i) => new THREE.Vector2(...(SHAPE[all[i]?.sp] || [0.6, 0.46]))); FU.uFit.value = Array.from({ length: NV }, (_, i) => new THREE.Vector4(...(FIT[all[i]?.sp] || FIT.def)));
    const t2 = performance.now(); bakeImpostors(R, all, 3); const t3 = performance.now(); this._meshes(); this.rocks = new Rocks(this.group); this.floor = new Undergrowth(this.group, this.world, this.stream); this._grovesInit(); for (const o of [this.group]) o.traverse((q) => q.updateMatrixWorld()); this.times = { textures: t1 - t0, models: t2 - t1, pictures: t3 - t2 }; this.ok = true;
  }
  // ---- meshes -------------------------------------------------------------------------------------------------------
  _list(geo, cap, mat, order, test, cast) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * S), S, 1).setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat), L = { m, g, ib, a: ib.array, cap, n: 0, n0: 0 }; m.userData.list = L; m.matrixAutoUpdate = false; m.renderOrder = order; m.castShadow = !!cast; m.receiveShadow = false; m.intersectsFrustum = test; if (cast) m.customDepthMaterial = cast; m.name = cast ? 'tree shadows' : 'trees'; m.visible = false; this.group.add(m); return L;
  }
  _meshes() {
    const near = treeMaterial(), mid = treeMaterial(true), cast = casterMaterial(); this.L = [[], [], []]; for (const m of this.models) { this.L[0].push(this._list(m.lods[0], CAP[0], near, -3, mainOnly)); this.L[1].push(this._list(m.lods[1], CAP[1], mid, -2, mainOnly)); } for (const id of CASTERS) { const m = this.models.find((q) => q.id === id), L = this._list(m.lods[2], CAP[2], near, -2, casterTest, cast); L.model = m; this.L[2].push(L); }
    this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3); this.quadI = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1); this.impMat = impostorMaterial(); this.impDepth = impostorDepthMaterial(); this.farMat = impostorMaterial({ uMask: { value: this.stream.mask } });
    this.info = this.models.map((m) => ({ rad: { shrub: 0, juniper: 0, hazel: 0, youngP: 0 }[m.id] ?? m.trunk * 1.05, h: m.top, wide: m.wide, sp: m.sp, as: AS[m.sp] ?? 3 }));
    this.info.forEach((q) => { const c = this.L[2][q.as].model; q.cw = q.wide / c.wide; q.ch = q.h / c.top; });
  }
  _cards(o) { const g = new THREE.InstancedBufferGeometry(); g.index = this.quadI; g.setAttribute('position', this.quad); g.setAttribute('iP', o.pa); g.setAttribute('iQ', o.qa); g.instanceCount = o.n; return g; }
  /** Low poly look: one mesh a tile, with trunks near by and without them further off. It throws its own shadow. */
  _polyShow(T) {
    T.pa = new THREE.InstancedBufferAttribute(T.a, 4, true); T.qa = new THREE.InstancedBufferAttribute(T.b, 4, true); const make = (geo) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setAttribute('iP', T.pa); g.setAttribute('iQ', T.qa); g.instanceCount = T.n; return g; }; T.gn = make(NEAR_TREE); T.gf = make(FAR_TREE);
    const m = T.mesh = new THREE.Mesh(T.gf, this.pm.mat), box = T.box = new THREE.Box3(new THREE.Vector3(T.x - 6, T.lo - 1, T.z - 6), new THREE.Vector3(T.x + TILE + 6, T.hi + 20, T.z + TILE + 6)); m.position.set(T.x, 0, T.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = this.pm.depth; m.name = 'trees'; m.intersectsFrustum = (fr) => { const c = Shadows.cascade; return (c < 0 || T.d < (c === 1 ? 45 : 130)) && fr.intersectsBox(box); }; this.group.add(m); this._polyLod(T);
  }
  _polyLod(T) { const m = T.mesh; if (!m) return; m.visible = T.d < 1250; m.geometry = T.d < 55 ? T.gn : T.gf; T.gf.instanceCount = Math.ceil(T.n * clamp(1.1 - T.d / 1100, 0.35, 1)); }
  _show(T) {
    if (!T.n) return; if (POLY) { this._polyShow(T); return; } T.pa = new THREE.InstancedBufferAttribute(T.a, 4, true); T.qa = new THREE.InstancedBufferAttribute(T.b, 4, true); const g = this._cards(T), m = T.mesh = new THREE.Mesh(g, this.impMat), box = T.box = new THREE.Box3(new THREE.Vector3(T.x - 6, T.lo - 1, T.z - 6), new THREE.Vector3(T.x + TILE + 6, T.hi + 20, T.z + TILE + 6)); m.position.set(T.x, 0, T.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); m.renderOrder = 1; m.castShadow = m.receiveShadow = false; m.name = 'tree pictures'; m.intersectsFrustum = (fr) => Shadows.cascade < 0 && fr.intersectsBox(box); this.group.add(m);
    const h = this._cards(T), e = T.sh = new THREE.Mesh(h, this.impMat); e.position.copy(m.position); e.updateMatrix(); e.matrixAutoUpdate = false; e.updateMatrixWorld(true); e.castShadow = true; e.receiveShadow = false; e.customDepthMaterial = this.impDepth; e.name = 'tree picture shadows'; e.intersectsFrustum = (fr) => { const c = Shadows.cascade; if (c < 2 || T.d > (c === 2 ? 330 : 700) || !fr.intersectsBox(box)) return false; h.instanceCount = c === 2 ? T.n : Math.ceil(T.n * 0.6); return true; }; this.group.add(e);
  }
  _hide(T) { if (T.gn) { T.gn.dispose(); T.gf.dispose(); T.gn = T.gf = null; } for (const m of [T.mesh, T.sh]) if (m) { this.group.remove(m); m.geometry.dispose(); } T.mesh = T.sh = null; this.rocks.drop(T); }
  // ---- tiles --------------------------------------------------------------------------------------------------------
  /** Compares with the tiles of the city: plants new ones, nearest first, and frees the lost ones. */
  _sync(x, z) {
    for (const [id, T] of this.tiles) if (T.t.gone) { this._hide(T); this.tiles.delete(id); } else T.d = Math.hypot(Math.max(T.x - x, 0, x - T.x - TILE), Math.max(T.z - z, 0, z - T.z - TILE));
    this.near_ = [...this.tiles.values()].filter((T) => T.ready && T.d < 90); if (this.asked > 5) return; const want = []; for (const t of this.stream.tiles.values()) if (!t.gone && !this.tiles.has(t.id) && (t.step || t.d < 300)) want.push(t); want.sort((a, b) => a.d - b.d); for (const t of want) { if (this.asked > 7) break; this.asked++; this.tiles.set(t.id, { t, id: t.id, x: t.x, z: t.z, d: t.d, ready: false, n: 0 }); this.worker.postMessage({ t: 'tile', id: t.id, k: t.k, i: t.n }); } this.left = want.length;
  }
  _take(m) {
    if (m.t === 'far') { if (m.o) this._grove(m); else console.error('nature worker', m.error); return; } this.asked--; if (m.error) { console.error('nature worker', m.id, m.error); return; } const T = this.tiles.get(m.id); if (!T || T.t.gone) return; Object.assign(T, m.o); T.ready = true; this._weed(T); this._show(T); this.rocks.tile(T); if (T.d < 90) this.near_.push(T); this.dirty = true;
  }
  /** Leaves out what stands in a cleared area, and what a builder of a special place has taken off the cover map. */
  _weed(T, only = null) {
    const P = this.world.packs[T.t.k], holes = (only || this.holes).filter((h) => h.x1 > T.x - 4 && h.x0 < T.x + TILE + 4 && h.z1 > T.z - 4 && h.z0 < T.z + TILE + 4); let bare = null; if (P?.cover && T.f0) { const ox = (T.x - P.X0) >> 2, oz = (T.z - P.Z0) >> 2; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if (T.f0[j * 64 + i] && !(P.cover[(oz + j) * 512 + ox + i] >> 4)) (bare ||= new Uint8Array(4096))[j * 64 + i] = 1; } if (!holes.length && !bare) return false;
    const out = (x, z, r) => { if (bare && x >= 0 && z >= 0 && x < TILE && z < TILE && bare[(z >> 2) * 64 + (x >> 2)]) return true; for (const h of holes) if (inside(h, x + T.x, z + T.z, r)) return true; return false; }, k = TILE / 65535, keep = []; for (let i = 0; i < T.n; i++) if (!out(T.a[i * 4] * k, T.a[i * 4 + 2] * k, 1)) keep.push(i);
    const R = []; const w = T.rmesh ? 1 : 0; for (let o = 0; o < T.rocks.length; o += 8) if (!out(T.rocks[o] - w * T.x, T.rocks[o + 2] - w * T.z, T.rocks[o + 4])) for (let q = 0; q < 8; q++) R.push(q === 0 ? T.rocks[o] - w * T.x : q === 2 ? T.rocks[o + 2] - w * T.z : q === 7 ? Math.floor(T.rocks[o + 7]) : T.rocks[o + q]);
    if (keep.length === T.n && R.length === T.rocks.length) return false; const a = new Uint16Array(keep.length * 4), b = new Uint8Array(keep.length * 4), cell = new Uint16Array(CN * CN + 1), key = new Uint8Array(keep.length), order = new Uint16Array(keep.length); keep.forEach((i, j) => { for (let q = 0; q < 4; q++) { a[j * 4 + q] = T.a[i * 4 + q]; b[j * 4 + q] = T.b[i * 4 + q]; } cell[(key[j] = Math.min(CN - 1, (a[j * 4 + 2] * k / CELL) | 0) * CN + Math.min(CN - 1, (a[j * 4] * k / CELL) | 0)) + 1]++; }); for (let i = 0; i < CN * CN; i++) cell[i + 1] += cell[i]; const at = cell.slice(); for (let i = 0; i < keep.length; i++) order[at[key[i]]++] = i; Object.assign(T, { a, b, cell, order, n: keep.length, rocks: new Float32Array(R) }); return true;
  }
  /** Keeps trees, bushes, rocks and tall plants out of a polygon [[x, z], ...] or a circle { x, z, r }, now and later. */
  clear(poly) {
    const h = Array.isArray(poly) ? { v: poly.flat(), x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 } : { x: poly.x, z: poly.z, r: poly.r, x0: poly.x - poly.r, x1: poly.x + poly.r, z0: poly.z - poly.r, z1: poly.z + poly.r }; if (h.v) for (let i = 0; i < h.v.length; i += 2) { h.x0 = Math.min(h.x0, h.v[i]); h.x1 = Math.max(h.x1, h.v[i]); h.z0 = Math.min(h.z0, h.v[i + 1]); h.z1 = Math.max(h.z1, h.v[i + 1]); }
    this.holes.push(h); if (!this.ok) return; for (const T of this.tiles.values()) if (T.ready) { if (this._weed(T, [h])) { this._hide(T); this._show(T); this.rocks.tile(T); } } this.floor?.clear?.(); this.dirty = true;
  }
  isClear(x, z) { for (const h of this.holes) if (inside(h, x, z, 0)) return true; return false; }
  // ---- far groves ----------------------------------------------------------------------------------------------------
  _grovesInit() { this.worker.postMessage({ t: 'far', far: this.world.far }); }
  _grove({ k, o }) { let lo = 1e9, hi = -1e9; for (let i = 0; i < o.n; i++) { const y = o.a[i * 4 + 1] / 100 - 20; lo = Math.min(lo, y); hi = Math.max(hi, y); } o.pa = new THREE.InstancedBufferAttribute(o.a, 4, true); o.qa = new THREE.InstancedBufferAttribute(o.b, 4, true); const g = POLY ? this._polyGrove(o) : this._cards(o), m = new THREE.Mesh(g, POLY ? this.pf.mat : this.farMat), x = (k & 7) * PACK - HALF, z = (k >> 3) * PACK - HALF, box = new THREE.Box3(new THREE.Vector3(x - 20, lo - 2, z - 20), new THREE.Vector3(x + PACK + 20, hi + 25, z + PACK + 20)); m.position.set(x, 0, z); m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); m.renderOrder = 1; m.name = 'far groves'; const F = { m, x, z, n: o.n, d: 0 }; m.intersectsFrustum = (fr) => Shadows.cascade < 0 && fr.intersectsBox(box); this.group.add(m); this.far.push(F); }
  _polyGrove(o) { const g = new THREE.InstancedBufferGeometry(); g.index = GROVE.index; for (const k in GROVE.attributes) g.setAttribute(k, GROVE.attributes[k]); g.setAttribute('iP', o.pa); g.setAttribute('iQ', o.qa); g.instanceCount = o.n; return g; }
  // ---- every frame --------------------------------------------------------------------------------------------------
  update(dt, x, z) {
    if (POLY) { const p = G.player, c = G.camera.position; TU.uClear.value = p && !G.camHook && !G.cam?.shot ? Math.min(14, Math.hypot(p.x - c.x, p.y + 1.2 - c.y, p.z - c.z) + 1) : 0; }
    if (!this.ok) return; const t0 = performance.now(), cam = G.camera, e = cam.position; FU.uEye.value.copy(e); FU.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / (cam.zoom * (G.pipeline?.h || 720)); this._wind(dt); if (this.shaken.size) this._shaking(dt);
    let n = 0; while (this.inbox.length && n++ < 2) this._take(this.inbox.shift()); if ((this.t -= G.rawDt || dt) <= 0) { this.t = 0.15; this._sync(e.x, e.z); for (const T of this.tiles.values()) if (POLY) this._polyLod(T); else if (T.mesh) { T.mesh.visible = T.d < FADE.f1; T.sh.visible = T.d < 560; T.mesh.geometry.instanceCount = Math.ceil(T.n * clamp(1.05 - (T.d - 380) / 1100 * 0.62, 0.42, 1)); } for (const F of this.far) { F.d = Math.hypot(Math.max(F.x - e.x, 0, e.x - F.x - PACK), Math.max(F.z - e.z, 0, e.z - F.z - PACK)); F.m.visible = F.d < (POLY ? 4200 : 6500); F.m.geometry.instanceCount = Math.ceil(F.n * (POLY ? clamp(1.05 - F.d / 3400, 0.2, 1) : clamp(1.2 - F.d / 6000, 0.35, 1))); } }
    if (POLY) { let q = null; for (const [i, v] of this.shaken) if (!q || v.a > q[1].a) q = [i, v]; const T = q && this.tiles.get(Math.floor(q[0] / 65536)), i = q ? q[0] % 65536 : 0; if (T?.a) TU.uShake.value.set(T.x + T.a[i * 4] * TILE / 65535, T.z + T.a[i * 4 + 2] * TILE / 65535, q[1].a); else TU.uShake.value.z = 0; } else this._lists(cam, e); this.rocks.update(e, this.near_); this.floor.update(dt, cam); this.stats.ms = this.stats.ms * 0.95 + (performance.now() - t0) * 0.05;
  }
  /** Fills the lists of near and middle trees that are in the picture, and of everything that throws a sharp shadow. */
  _lists(cam, e) {
    const [N, M, C] = this.L, I = this.info, P = this.P, fr = this._fr, uf = FU.uFade.value, a0 = uf.x * uf.x, a1 = uf.y * uf.y, b1 = uf.w * uf.w; cam.updateMatrixWorld(); this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(this._m, cam.coordinateSystem, cam.reversedDepth); let np = 0; for (let i = 0; i < 6; i++) { const p = fr.planes[i]; if (Math.abs(p.normal.x) + Math.abs(p.normal.y) + Math.abs(p.normal.z) < 0.5) continue; P[np++] = p.normal.x; P[np++] = p.normal.y; P[np++] = p.normal.z; P[np++] = p.constant; } this.np = np;
    for (const L of this.L) for (const l of L) l.n = l.n0 = 0; const R = uf.w, K = TILE / 65535, D = U.uSunDir.value, fw = this._f; cam.getWorldDirection(fw);
    // the strip of ground towards the sun that throws shadows into the two sharp cascades (13 and 42 m around points in front of the eye)
    const xl = Math.hypot(D.x, D.z) || 1, hx = D.x / xl, hz = D.z / xl, reach = Math.min(130, 44 + 20 * xl / Math.max(0.12, D.y)), bx = e.x + fw.x * 30, bz = e.z + fw.z * 30, sx = e.x + fw.x * 8, sz = e.z + fw.z * 8, sun = D.y > 0.02; let nn = 0, nm = 0, nc = 0;
    for (const T of this.near_) {
      if (!T.n) continue; const { a, b, cell, order } = T, x0 = Math.min(e.x - R, bx - 48, bx + hx * reach - 48) - T.x, x1 = Math.max(e.x + R, bx + 48, bx + hx * reach + 48) - T.x, z0 = Math.min(e.z - R, bz - 48, bz + hz * reach - 48) - T.z, z1 = Math.max(e.z + R, bz + 48, bz + hz * reach + 48) - T.z, i0 = Math.max(0, Math.floor(x0 / CELL)), i1 = Math.min(CN - 1, Math.floor(x1 / CELL)), j0 = Math.max(0, Math.floor(z0 / CELL)), j1 = Math.min(CN - 1, Math.floor(z1 / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * CN + i, s1 = cell[c + 1]; let s = cell[c]; if (s === s1) continue; const mx = T.x + i * CELL + 8, mz = T.z + j * CELL + 8, dx = mx - e.x, dz = mz - e.z, d2 = dx * dx + dz * dz, along = (mx - bx) * hx + (mz - bz) * hz, side = Math.abs((mx - bx) * hz - (mz - bz) * hx), cast = sun && side < 54 && along > -56 && along < reach + 12, seen = d2 < (R + 12) * (R + 12); if (!cast && !seen) continue;
        for (; s < s1; s++) {
          const q = order[s], o = q * 4, x = T.x + a[o] * K, y = a[o + 1] / 100 - 20, z = T.z + a[o + 2] * K, w = b[o + 3], k = w & 31, nf = I[k], sc = 0.4 + b[o] / 255 * 1.2, sy = sc * (0.75 + b[o + 1] / 255 * 0.5), h = nf.h * sy, r = nf.wide * sc;
          if (cast) { const px = x - bx, pz = z - bz, al = px * hx + pz * hz, si = Math.abs(px * hz - pz * hx), far = h * xl / Math.max(0.12, D.y); if (si < 43 + r && al > -44 - r && al < 44 + far + r) { const L = C[nf.as]; if (L.n < L.cap) { const A = L.a, qx = x - sx, qz = z - sz, ql = qx * hx + qz * hz; let v = L.n++ * S; if (Math.abs(qx * hz - qz * hx) < 15 + r && ql > -15 - r && ql < 15 + far + r) { const f = L.n0++ * S; if (f !== v) for (let u = 0; u < S; u++) A[v + u] = A[f + u]; v = f; } A[v] = x; A[v + 1] = y; A[v + 2] = z; A[v + 3] = a[o + 3] * 9.5875e-5; A[v + 4] = sc * nf.cw; A[v + 5] = sy * nf.ch; A[v + 6] = 0; A[v + 7] = k; A[v + 8] = 0; A[v + 9] = h; A[v + 10] = 0; nc++; } } }
          if (!seen) continue; const ex = x - e.x, ey = y - e.y, ez = z - e.z, e2 = ex * ex + ey * ey + ez * ez; if (e2 > b1) continue; const my = y + h * 0.5, rr = h * 0.5 + r * 0.7 + 0.8; let out = false; for (let p = 0; p < np; p += 4) if (P[p] * x + P[p + 1] * my + P[p + 2] * z + P[p + 3] < -rr) { out = true; break; } if (out) continue;
          const shake = this.shaken.size ? this.shaken.get(T.id * 65536 + q)?.a || 0 : 0; for (let l = e2 < a1 ? 0 : 1; l < (e2 > a0 ? 2 : 1); l++) { const L = this.L[l][k]; if (L.n >= L.cap) continue; const A = L.a, v = L.n++ * S; A[v] = x; A[v + 1] = y; A[v + 2] = z; A[v + 3] = a[o + 3] * 9.5875e-5; A[v + 4] = sc; A[v + 5] = sy; A[v + 6] = b[o + 2] / 255; A[v + 7] = k; A[v + 8] = shake; A[v + 9] = h; A[v + 10] = (w >> 5) / 7; if (l) nm++; else nn++; }
        }
      }
    }
    for (const L of this.L) for (const l of L) { l.g.instanceCount = l.n; l.m.visible = l.n > 0; if (l.n) { l.ib.clearUpdateRanges(); l.ib.addUpdateRange(0, l.n * S); l.ib.needsUpdate = true; } } const s = this.stats; s.near = nn; s.mid = nm; s.cast = nc; s.tiles = this.tiles.size;
  }
  _wind(dt) { const w = G.sky?.cloud?.wind, v = FU.uWind.value, sp = w ? Math.hypot(w.x, w.y) : 6, want = clamp(sp / 26, 0.12, 1.6); this.wind += (want - this.wind) * Math.min(1, dt * 0.5); if (w && sp > 0.1) { v.x = w.x / sp; v.y = w.y / sp; } v.z = this.wind; v.w = 1; }
  // ---- for the game -------------------------------------------------------------------------------------------------
  _tilesAt(x, z, r, f) { const i0 = Math.floor((x - r + HALF) / TILE), i1 = Math.floor((x + r + HALF) / TILE), j0 = Math.floor((z - r + HALF) / TILE), j1 = Math.floor((z + r + HALF) / TILE); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const T = this.tiles.get(j * NT + i); if (T?.ready) f(T); } }
  /** Trunks and stones within r of a point: cb({ type: 'cyl', x, z, y, hy, r, tag: 'tree' | 'rock', index, kind, thin }). The objects come from a ring of 64, copy what you keep. */
  near(x, z, r, cb) {
    const K = TILE / 65535; this._tilesAt(x, z, r + 0.6, (T) => {
      if (T.n) { const { a, b, cell, order } = T, R = r + 0.6, i0 = Math.max(0, Math.floor((x - R - T.x) / CELL)), i1 = Math.min(CN - 1, Math.floor((x + R - T.x) / CELL)), j0 = Math.max(0, Math.floor((z - R - T.z) / CELL)), j1 = Math.min(CN - 1, Math.floor((z + R - T.z) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let s = cell[j * CN + i], e = cell[j * CN + i + 1]; s < e; s++) {
        const q = order[s], o = q * 4, k = b[o + 3] & 31, nf = this.info[k]; if (!nf.rad) continue; const sc = 0.4 + b[o] / 255 * 1.2, tr = nf.rad * sc, tx = T.x + a[o] * K, tz = T.z + a[o + 2] * K, dx = tx - x, dz = tz - z; if (dx * dx + dz * dz > (r + tr) * (r + tr)) continue; const c = this.ring[this.ringAt = (this.ringAt + 1) & 63], h = nf.h * sc * (0.75 + b[o + 1] / 255 * 0.5); c.x = tx; c.z = tz; c.r = tr; c.hy = h * 0.45; c.y = a[o + 1] / 100 - 20 + c.hy; c.tag = 'tree'; c.index = T.id * 65536 + q; c.kind = nf.sp; c.thin = tr < 0.12; cb(c); } }
      if (T.rmesh) for (let o = 0, g = T.rocks; o < g.length; o += 8) { const w = g[o + 4] * 0.86, v = g[o + 6] * 0.86, dx = g[o] - x, dz = g[o + 2] - z, m = Math.max(w, v); if (dx * dx + dz * dz > (r + m) * (r + m)) continue; const top = g[o + 1] + g[o + 5] * 0.86, c0 = Math.cos(g[o + 3]), s0 = Math.sin(g[o + 3]), one = v / w > 0.8, q = one ? 0 : (w - v) * 0.6; for (let e = one ? 0 : -1; e <= 1; e += 2) { const c = this.ring[this.ringAt = (this.ringAt + 1) & 63]; c.x = g[o] + c0 * q * e; c.z = g[o + 2] - s0 * q * e; c.r = one ? (w + v) / 2 : v; c.hy = 1.5; c.y = top - 1.5; c.tag = 'rock'; c.index = -1; c.kind = 'rock'; c.thin = top - g[o + 1] < 0.5; cb(c); if (one) break; } }
    });
  }
  /** Something hit a tree: it shakes and drops leaves. amount 0..1. Returns the number of the tree or -1. */
  shake(x, z, amount = 0.5) {
    const K = TILE / 65535; let best = -1, bd = 9, at = null; this._tilesAt(x, z, 3, (T) => { for (let i = 0; i < T.n; i++) { const dx = T.x + T.a[i * 4] * K - x, dz = T.z + T.a[i * 4 + 2] * K - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = T.id * 65536 + i; at = [T, i]; } } }); if (!at) return -1; const q = this.shaken.get(best) || { a: 0 }; q.a = Math.min(1.4, q.a + amount); this.shaken.set(best, q);
    const [T, i] = at, k = T.b[i * 4 + 3] & 31, nf = this.info[k], sc = 0.4 + T.b[i * 4] / 255 * 1.2, h = nf.h * sc, X = T.x + T.a[i * 4] * K, Z = T.z + T.a[i * 4 + 2] * K, Y = T.a[i * 4 + 1] / 100 - 20, F = G.fx, needles = nf.sp === 'pine' || nf.sp === 'spruce' || nf.sp === 'young'; if (F?.add) for (let j = 0, n = Math.round((needles ? 14 : 22) * (0.4 + amount)); j < n; j++) { const a = Math.random() * 6.283, r = nf.wide * sc * Math.sqrt(Math.random()) * 0.9, g = 0.5 + 0.5 * Math.random(); F.add(4, X + Math.sin(a) * r, Y + h * (0.4 + 0.5 * Math.random()), Z + Math.cos(a) * r, 0, 0, 0, 2.5 + Math.random() * 2.5, needles ? 0.012 : 0.03, needles ? 0.012 : 0.03, 0.10 * g, 0.17 * g, 0.035 * g, 0, 2.6, 0.32, 1.5, Y); }
    G.audio?.play?.('tree_shake', { x: X, y: Y + 2, z: Z, vol: clamp(0.3 + amount, 0, 1) }); return best;
  }
  _shaking(dt) { for (const [k, s] of this.shaken) { s.a *= Math.exp(-dt * 2.1); if (s.a < 0.004) this.shaken.delete(k); } }
  /** Waits until everything around a point is planted. */
  async ready(x, z) {
    if (!this.ok) return; const t0 = performance.now(); for (;;) { while (this.inbox.length) this._take(this.inbox.shift()); this.asked = Math.min(this.asked, 3); this._sync(x, z); let open = 0; for (const t of this.stream.tiles.values()) { const d = Math.hypot(Math.max(t.x - x, 0, x - t.x - TILE), Math.max(t.z - z, 0, z - t.z - TILE)); if (d < 260 && !this.tiles.get(t.id)?.ready) open++; } if (!open || performance.now() - t0 > 20000) break; await new Promise((r) => setTimeout(r, 10)); } this.floor.ready?.(x, z); this.t = 0;
  }
}
/** Is a point inside a cleared area, with r metres to spare. */
function inside(h, x, z, r) { if (x < h.x0 - r || x > h.x1 + r || z < h.z0 - r || z > h.z1 + r) return false; if (!h.v) return Math.hypot(x - h.x, z - h.z) < h.r + r; const v = h.v; let q = false; for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) { if ((v[i + 1] > z) !== (v[j + 1] > z) && x < (v[j] - v[i]) * (z - v[i + 1]) / (v[j + 1] - v[i + 1]) + v[i]) q = !q; } return q; }
