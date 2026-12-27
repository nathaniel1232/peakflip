// The forest: every tree on the map, in three detail levels that dissolve into each other, plus trunk collisions.
//   near (to 28 m) full models | middle (to 66 m) light models | everything else picture cards lit like the models
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { WORLD } from './layout.js';
import { clamp, sat, smooth } from '../core/math.js';
import { buildTrees, ROWS } from './forest-build.js';
import { bakeForestTextures } from './forest-tex.js';
import { Rocks } from './forest-rocks.js';
import { plantForest, CELL, CN, CHUNK, KN, cellKey } from './forest-plant.js';
import { FU, FADE, CAST, treeMaterial, bladeDepthMaterial, impostorMaterial, outlineDepthMaterial, bakeImpostors } from './forest-mat.js';

const H = WORLD.half, S = 12, CAP = [64, 320, 32, 320];      // instances per model: near, middle, close casters, skeleton casters
const R1 = Math.ceil(FADE.b1 / CELL) + 1;
/** Impostor corrections per model: sun, wrap, sky, density, coverage. Print new ones with node tools/lab-forest-match.mjs --fit */
const FIT = {
  pineA: [0.85, 0.88, 1.36, 0.71, 1.17], pineB: [0.6, 0.87, 0.95, 0.15, 1.17], pineC: [0.9, 0.47, 0.99, 0.61, 1.11], larchA: [1.22, 0, 1.12, 0.69, 1.8], larchB: [1.01, 0, 1.24, 1.55, 1.8], larchC: [1.14, 0, 1.52, 0.93, 1.8], spruceA: [0.6, 0.62, 1.6, 0.17, 0.99], spruceB: [0.6, 0.6, 1.22, 0.29, 0.93],
  youngS: [0.6, 0.6, 1.3, 0.25, 0.96], windB: [0.6, 0.6, 1.3, 0.25, 0.96], youngP: [0.85, 0.6, 1.1, 0.6, 1.14], windA: [0.85, 0.6, 1.1, 0.6, 1.14], snag: [1.1, 0, 1.2, 1, 1.5], none: [1, 0, 1, 1, 1.15],
};
const mainOnly = () => Shadows.cascade < 0, casterOnly = () => Shadows.cascade === 0;
/** Skeletons: sorted so that those reaching the sharpest cascade come first. */
function bladeTest() { const c = Shadows.cascade, li = this.userData.list; if (c !== 0 && c !== 1) return false; li.g.instanceCount = c ? li.n : li.n0; li.g.drawRange.count = c ? Math.round(li.g.index.count * 0.54 / 3) * 3 : Infinity; return li.g.instanceCount > 0; }

export class Forest {
  constructor(renderer, world, scene, opts = {}) {
    const t0 = performance.now(); this.opts = opts; this.castR = opts.cast ?? CAST; this.world = world; G.events?.on?.('hit', (e) => this._fell(e)); this.scene = scene; this.group = new THREE.Group(); this.group.name = 'forest'; this.group.matrixWorldAutoUpdate = false; scene.add(this.group); this.times = {};
    const T = opts.textures || bakeForestTextures(renderer); FU.tFA.value = T.a; FU.tFB.value = T.b; const t1 = performance.now();
    this.models = buildTrees(); FU.uVar.value = Array.from({ length: 16 }, (_, i) => { const m = this.models[i]; return m ? new THREE.Vector4(m.wide * 1.02, (m.top + m.low) / 2, (m.top - m.low) / 2, m.sp === 'larch' ? 0.13 : m.sp === 'snag' ? 0.04 : 0.55) : new THREE.Vector4(1, 1, 1, 0.5); }); FU.uFit.value = Array.from({ length: 16 }, (_, i) => new THREE.Vector4(...(FIT[this.models[i]?.id] || FIT.none))); FU.uCov.value = Array.from({ length: 16 }, (_, i) => (FIT[this.models[i]?.id] || FIT.none)[4]); FU.uOut.value = Array.from({ length: 48 }, (_, i) => { const m = this.models[i / 3 | 0], k = i % 3 * 4; return m ? new THREE.Vector4(m.outline[k], m.outline[k + 1], m.outline[k + 2], m.outline[k + 3]) : new THREE.Vector4(1, 1, 1, 1); }); const t2 = performance.now();
    bakeImpostors(renderer, this.models); const t3 = performance.now();
    Object.assign(this, opts.plan || plantForest(world)); const t4 = performance.now(); this._meshes(); this._chunks(); this.rocks = opts.plan ? null : new Rocks(world, this.group, this); const t5 = performance.now(); this.times = { textures: t1 - t0, models: t2 - t1, impostors: t3 - t2, planting: t4 - t3, buffers: t5 - t4, total: t5 - t0 };
    this.ring = Array.from({ length: 64 }, () => ({ type: 'cyl', x: 0, z: 0, y: 0, hy: 0, r: 0.2, tag: 'tree', thin: false, data: null, index: 0, kind: '' })); this.ringAt = 0;
    this.shaken = []; this.stats = { near: 0, mid: 0, cast: 0, chunks: 0 }; this.pl = new Float64Array(24); this._m = new THREE.Matrix4(); this._fr = new THREE.Frustum(); this._f = new THREE.Vector3(); this._c = new THREE.Vector3(); this.windK = 0.3; this.visible = true;
    // cells around the camera, closest first, so near trees are drawn front to back
    const o = []; for (let j = -R1; j <= R1; j++) for (let i = -R1; i <= R1; i++) if (Math.hypot(Math.max(0, Math.abs(i) - 1), Math.max(0, Math.abs(j) - 1)) * CELL < FADE.b1) o.push([i, j, i * i + j * j]); o.sort((a, b) => a[2] - b[2]); this.offs = new Int8Array(o.flatMap((q) => [q[0], q[1]]));
    if (G.physics) G.physics.trees = this;
  }

  // ---- building ----------------------------------------------------------------------------------------------------
  _list(model, geo, cap, mat, depth, order, test, cast) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * S), S, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.instanceCount = 0; g.setAttribute('iV', new THREE.InstancedBufferAttribute(new Float32Array(FU.uVar.value[model].toArray()), 4, false, 1e6));
    const m = new THREE.Mesh(g, mat), li = { m, g, ib, a: ib.array, cap, n: 0, n0: 0 }; m.userData.list = li; m.matrixAutoUpdate = false; m.renderOrder = order; m.castShadow = cast; m.receiveShadow = false; m.intersectsFrustum = test; if (depth) m.customDepthMaterial = depth; this.group.add(m); return li;
  }
  _meshes() {
    const near = treeMaterial(), mid = treeMaterial(); mid.defines = { ...mid.defines, FOREST_LOD1: 1 }; mid.customProgramCacheKey = () => 'forest-tree-1'; const depth = bladeDepthMaterial(true), blade = bladeDepthMaterial(); this.mats = [near, mid];
    // the cards lie many deep: the cut-out shape goes into the depth buffer first, then only the visible twigs are shaded
    const use = this.opts.pre || [1, 1], pre = [near, mid].map((m, i) => { if (!use[i]) return null; const p = treeMaterial(); p.defines = { ...m.defines, FOREST_PRE: 1 }; p.customProgramCacheKey = () => 'forest-pre-' + i; p.colorWrite = false; m.defines = { ...m.defines, FOREST_EQ: 1 }; const k = m.customProgramCacheKey; m.customProgramCacheKey = i ? k : () => 'forest-tree-0'; m.depthFunc = THREE.EqualDepth; m.depthWrite = false; return p; }); this.lists = [[], [], [], []];
    this.models.forEach((t, i) => { this.lists[0].push(this._list(i, t.lods[0], CAP[0], near, null, -3, mainOnly, false)); this.lists[1].push(this._list(i, t.lods[1], CAP[1], mid, null, -2, mainOnly, false)); for (const l of [0, 1]) { if (!pre[l]) continue; const li = this.lists[l][i], m = new THREE.Mesh(li.g, pre[l]); m.matrixAutoUpdate = false; m.renderOrder = -5 + l; m.castShadow = m.receiveShadow = false; m.intersectsFrustum = mainOnly; m.visible = false; li.pre = m; this.group.add(m); } this.lists[2].push(this._list(i, t.lods[3], CAP[2], mid, depth, -2, casterOnly, true)); this.lists[3].push(this._list(i, t.lods[2], CAP[3], mid, blade, -2, bladeTest, true)); });
  }
  _chunks() {
    const quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3), ix = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), mat = this.impMat = impostorMaterial(), depth = outlineDepthMaterial(), d = this.d; this.chunks = [];
    // jagged outline, fine for the third cascade and coarse for the fourth
    const strip = (rows) => { const p = [], q = []; rows.forEach((k, i) => { const z = k === 0 ? 1 : i % 2 ? 1.05 : 0.6; p.push(-1, k, z, 1, k, z); if (i) { const a = i * 2 - 2; q.push(a, a + 1, a + 3, a, a + 3, a + 2); } }); return [new THREE.BufferAttribute(new Float32Array(p), 3), new THREE.BufferAttribute(new Uint16Array(q), 1)]; }, fine = strip(Array.from({ length: ROWS }, (_, i) => i)), rough = strip([0, 2, 5, 11]);
    for (let k = 0; k < KN * KN; k++) {
      const a = this.start[k * 256], b = this.start[k * 256 + 256], n = b - a; if (!n) continue; const f = new Float32Array(n * 10); let y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { const o = (a + i) * S, q = i * 10; for (let j = 0; j < 8; j++) f[q + j] = d[o + j]; f[q + 8] = this.kind[a + i]; f[q + 9] = d[o + 11] % 1; } for (let c = k * 256; c < k * 256 + 256; c++) { y0 = Math.min(y0, this.minY[c]); y1 = Math.max(y1, this.maxY[c]); }
      const g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(f, 10, 1); g.index = ix; g.setAttribute('position', quad); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 2, 8)); g.instanceCount = n;
      const x = (k % KN) * CHUNK * CELL - H, z = Math.floor(k / KN) * CHUNK * CELL - H, m = new THREE.Mesh(g, mat), box = new THREE.Box3(new THREE.Vector3(x - 5, y0, z - 5), new THREE.Vector3(x + CHUNK * CELL + 5, y1, z + CHUNK * CELL + 5)); m.matrixAutoUpdate = false; m.renderOrder = 1; m.castShadow = m.receiveShadow = false; m.intersectsFrustum = (fr) => Shadows.cascade < 0 && fr.intersectsBox(box); this.group.add(m); const c = { m, box, n, sh: [] }; this.chunks.push(c);
      for (const [ca, sh] of [[2, fine], [3, rough]]) { const h = new THREE.InstancedBufferGeometry(); h.index = sh[1]; h.setAttribute('position', sh[0]); for (const v of ['iA', 'iB', 'iC']) h.setAttribute(v, g.getAttribute(v)); h.instanceCount = n; const e = new THREE.Mesh(h, mat); e.matrixAutoUpdate = false; e.castShadow = true; e.receiveShadow = false; e.customDepthMaterial = depth; e.intersectsFrustum = (fr) => Shadows.cascade === ca && fr.intersectsBox(box); this.group.add(e); c.sh.push(e); }
    }
  }

  // ---- every frame ---------------------------------------------------------------------------------------------------
  update(camera, focus, dt = 0.016) {
    const e = camera.position, L = this.lists, d = this.d, kind = this.kind, st = this.start, P = this.pl, fr = this._fr; FU.uEye.value.copy(e); FU.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (camera.zoom * (G.pipeline?.h || 720)); this._wind(dt); if (this.shaken.length) this._shaking(dt);
    camera.updateMatrixWorld(); this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(this._m, camera.coordinateSystem, camera.reversedDepth); let np = 0; for (let i = 0; i < 6; i++) { const p = fr.planes[i]; if (Math.abs(p.normal.x) + Math.abs(p.normal.y) + Math.abs(p.normal.z) < 0.5) continue; P[np++] = p.normal.x; P[np++] = p.normal.y; P[np++] = p.normal.z; P[np++] = p.constant; }
    for (let l = 0; l < 4; l++) for (let i = 0; i < L[l].length; i++) L[l][i].n = L[l][i].n0 = 0; const cx = Math.floor((e.x + H) / CELL), cz = Math.floor((e.z + H) / CELL), uf = FU.uFade.value, a1 = uf.y * uf.y, a0 = uf.x * uf.x, b1 = uf.w * uf.w; let nn = 0, nm = 0;
    // sharpest shadow cascade: same centre as in shadows.js
    const D = U.uSunDir.value, fw = this._f, C = this._c; camera.getWorldDirection(fw); C.copy(e).addScaledVector(fw, 13 * 0.62); if (focus) C.lerp(focus, 0.55); const xl = Math.hypot(D.x, D.z) || 1, lx = D.z / xl, lz = -D.x / xl, ux = D.y * lz, uy = D.z * lx - D.x * lz, uz = -D.y * lx, cel = Math.sqrt(1 - D.y * D.y), cr = this.castR > 0 ? this.castR + 3 : -1e3; let nc = 0; FU.uCas.value.set(C.x, C.y, C.z, this.castR > 0 ? this.castR : -1e3);
    for (let o = 0; o < this.offs.length; o += 2) {
      const i = cx + this.offs[o], j = cz + this.offs[o + 1]; if (i < 0 || j < 0 || i >= CN || j >= CN) continue; const key = cellKey(i, j), s0 = st[key], s1 = st[key + 1]; if (s0 === s1) continue; const x0 = i * CELL - H, z0 = j * CELL - H, y0 = this.minY[key], y1 = this.maxY[key]; let seen = true, inside = true;
      for (let p = 0; p < np; p += 4) { const nx = P[p], ny = P[p + 1], nz = P[p + 2], c = P[p + 3], qx = nx > 0 ? x0 + CELL + 4 : x0 - 4, qz = nz > 0 ? z0 + CELL + 4 : z0 - 4, ox = nx > 0 ? x0 - 4 : x0 + CELL + 4, oz = nz > 0 ? z0 - 4 : z0 + CELL + 4; if (nx * qx + ny * (ny > 0 ? y1 : y0) + nz * qz + c < 0) { seen = false; break; } if (nx * ox + ny * (ny > 0 ? y0 : y1) + nz * oz + c < 0) inside = false; }
      const dcx = x0 + CELL / 2 - C.x, dcz = z0 + CELL / 2 - C.z, cast = Math.abs(dcx) < CELL / 2 + cr && Math.abs(dcz) < CELL / 2 + cr; if (!seen && !cast) continue;
      for (let t = s0; t < s1; t++) {
        const q = t * S, x = d[q], y = d[q + 1], z = d[q + 2], k = kind[t], hh = d[q + 11] | 0;
        if (cast) { const rx = this.models[k].wide * d[q + 4], tx = x - C.x, ty = y + hh / 2 - C.y, tz = z - C.z; if (tx * tx + tz * tz < cr * cr && Math.abs(tx * lx + tz * lz) < 14 + rx && Math.abs(tx * ux + ty * uy + tz * uz) < 14 + hh / 2 * cel + rx * D.y) { const li = L[2][k]; if (li.n < li.cap) { const a = li.a, w = li.n++ * S; for (let v = 0; v < S; v++) a[w + v] = d[q + v]; nc++; } } }
        if (!seen) continue; const dx = x - e.x, dy = y - e.y, dz = z - e.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > b1) continue;
        if (!inside) { const my = y + hh * 0.5, r = hh * 0.62 + 0.8; let out = false; for (let p = 0; p < np; p += 4) if (P[p] * x + P[p + 1] * my + P[p + 2] * z + P[p + 3] < -r) { out = true; break; } if (out) continue; }
        if (d2 < a1) { const li = L[0][k]; if (li.n < li.cap) { const a = li.a, w = li.n++ * S; for (let v = 0; v < S; v++) a[w + v] = d[q + v]; nn++; } }
        if (d2 > a0) { const li = L[1][k]; if (li.n < li.cap) { const a = li.a, w = li.n++ * S; for (let v = 0; v < S; v++) a[w + v] = d[q + v]; nm++; } }
      }
    }
    nc += this._casters(e, fw, C, D, lx, lz, ux, uy, uz, cel, xl);
    for (let l = 0; l < 4; l++) for (let i = 0; i < L[l].length; i++) { const li = L[l][i]; li.g.instanceCount = li.n; li.m.visible = li.n > 0 && this.visible; if (li.pre) li.pre.visible = li.m.visible; if (li.n) { li.ib.clearUpdateRanges(); li.ib.addUpdateRange(0, li.n * S); li.ib.needsUpdate = true; } }
    this.rocks?.update(e, P, np); const s = this.stats; s.rocks = this.rocks ? this.rocks.stats.near + this.rocks.stats.far : 0; s.near = nn; s.mid = nm; s.cast = nc;
  }
  /** Everything that can throw a shadow into the two sharp cascades: a strip of cells from the camera towards the sun. */
  _casters(e, fw, C, D, lx, lz, ux, uy, uz, cel, xl) {
    const d = this.d, kind = this.kind, st = this.start, L = this.lists[3], bx = e.x + fw.x * 42 * 0.72, by = e.y + fw.y * 42 * 0.72, bz = e.z + fw.z * 42 * 0.72, hx = D.x / xl, hz = D.z / xl, reach = Math.min(230, 58 + 22 / Math.max(0.1, D.y / xl)), ex = Math.abs(lx) * 50, ez = Math.abs(lz) * 50, x0 = bx + Math.min(-46 * hx, reach * hx) - ex, x1 = bx + Math.max(-46 * hx, reach * hx) + ex, z0 = bz + Math.min(-46 * hz, reach * hz) - ez, z1 = bz + Math.max(-46 * hz, reach * hz) + ez; let n = 0;
    const i0 = Math.max(0, Math.floor((x0 + H) / CELL)), i1 = Math.min(CN - 1, Math.floor((x1 + H) / CELL)), j0 = Math.max(0, Math.floor((z0 + H) / CELL)), j1 = Math.min(CN - 1, Math.floor((z1 + H) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const mx = (i + 0.5) * CELL - H - bx, mz = (j + 0.5) * CELL - H - bz, along = mx * hx + mz * hz; if (Math.abs(mx * lx + mz * lz) > 42 + 27 || along < -46 - 23 || along > reach + 23) continue; const key = cellKey(i, j);
      for (let t = st[key], te = st[key + 1]; t < te; t++) {
        const q = t * S, x = d[q], z = d[q + 2], k = kind[t], hh = d[q + 11] | 0, rx = this.models[k].wide * d[q + 4], y = d[q + 1] + hh / 2, tx = x - bx, ty = y - by, tz = z - bz, half = hh / 2 * cel + rx * D.y; if (Math.abs(tx * lx + tz * lz) > 42 + rx || Math.abs(tx * ux + ty * uy + tz * uz) > 42 + half) continue; const li = L[k]; if (li.n >= li.cap) continue; const a = li.a, cx = x - C.x, cy = y - C.y, cz = z - C.z; let w = li.n++ * S;
        if (Math.abs(cx * lx + cz * lz) < 13.5 + rx && Math.abs(cx * ux + cy * uy + cz * uz) < 13.5 + half) { const f = li.n0++ * S; if (f !== w) for (let v = 0; v < S; v++) a[w + v] = a[f + v]; w = f; } for (let v = 0; v < S; v++) a[w + v] = d[q + v]; n++;
      }
    } return n;
  }
  _wind(dt) {
    const w = G.sky?.cloud?.wind, v = FU.uWind.value, sp = w ? Math.hypot(w.x, w.y) : 8, want = clamp(sp / 26, 0.12, 1.6); this.windK += (want - this.windK) * Math.min(1, dt * 0.5); if (sp > 0.1 && w) { v.x = w.x / sp; v.y = w.y / sp; } v.z = this.windK; v.w = 1;
  }

  // ---- gameplay ------------------------------------------------------------------------------------------------------
  /** Trunks within r of a point: cb({ type:'cyl', x, z, y, hy, r, tag:'tree', index }). Colliders come from a ring of 64, copy what you keep. */
  near(x, z, r, cb) {
    const R = r + this.maxR, i0 = Math.max(0, Math.floor((x - R + H) / CELL)), i1 = Math.min(CN - 1, Math.floor((x + R + H) / CELL)), j0 = Math.max(0, Math.floor((z - R + H) / CELL)), j1 = Math.min(CN - 1, Math.floor((z + R + H) / CELL)), d = this.d, st = this.start;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = cellKey(i, j); for (let t = st[key], e = st[key + 1]; t < e; t++) { const q = t * S, dx = d[q] - x, dz = d[q + 2] - z, k = r + this.rad[t]; if (dx * dx + dz * dz > k * k) continue; const c = this.ring[this.ringAt = (this.ringAt + 1) & 63], hh = d[q + 11] | 0; c.x = d[q]; c.z = d[q + 2]; c.r = this.rad[t]; c.hy = hh * 0.45; c.y = d[q + 1] + c.hy; c.tag = 'tree'; c.index = t; c.kind = this.models[this.kind[t]].sp; c.thin = c.r < 0.12; cb(c); } }
    this.rocks?.near(x, z, r, cb);
  }
  /** How wooded a place is, 0..1. */
  density(x, z) { const i = Math.floor((x + H) / CELL - 0.5), j = Math.floor((z + H) / CELL - 0.5), u = (x + H) / CELL - 0.5 - i, v = (z + H) / CELL - 0.5 - j, n = (a, b) => { if (a < 0 || b < 0 || a >= CN || b >= CN) return 0; const k = cellKey(a, b); return Math.min(1, (this.start[k + 1] - this.start[k]) / 20); }; return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v; }
  /** Someone fell hard (event 'hit', type 'fall'): when that was against a trunk, the tree loses its snow. */
  _fell(e) { const q = e?.target; if (!q || e.type !== 'fall' || !(e.amount > 3)) return; let hit = false; this.near(q.x, q.z, 0.9, (c) => { if (c.tag === 'tree') hit = true; }); if (hit) this.shake(q.x, q.z, clamp(e.amount / 30, 0.35, 1)); }
  /** Something hit a tree: it shakes and loses snow. amount 0..1. Returns the tree index or -1. */
  shake(x, z, amount = 0.5) {
    let best = -1, bd = 9; const i0 = Math.floor((x + H) / CELL), j0 = Math.floor((z + H) / CELL), d = this.d; for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { if (i < 0 || j < 0 || i >= CN || j >= CN) continue; const key = cellKey(i, j); for (let t = this.start[key]; t < this.start[key + 1]; t++) { const dx = d[t * S] - x, dz = d[t * S + 2] - z, q = dx * dx + dz * dz; if (q < bd) { bd = q; best = t; } } } if (best < 0) return -1;
    let s = this.shaken.find((q) => q.t === best); if (!s) this.shaken.push(s = { t: best, a: 0, full: d[best * S + 7], left: 0 }); s.a = Math.min(1.4, s.a + amount); const o = best * S, snow = d[o + 7], drop = Math.min(snow - 0.1, amount * 0.75); d[o + 7] = Math.max(0.1, snow - drop * smooth(0.05, 0.4, amount)); s.left = 240;
    if (drop > 0.08 && G.fx?.add) this._curtain(best, amount); G.audio?.play?.('tree_shake', { x, y: d[o + 1] + 2, z, vol: sat(0.3 + amount) }); return best;
  }
  /** Snow sliding off all boughs at once: lumps near the crown's edge that open into dust on the way down. */
  _curtain(t, amount) {
    const d = this.d, o = t * S, m = this.models[this.kind[t]], hh = d[o + 11] | 0, w = d[o + 4], F = G.fx, y0 = d[o + 1], n = Math.round(14 + 30 * amount), rows = m.outline.length - 1; for (let i = 0; i < n; i++) {
      const k = 0.16 + 0.74 * Math.random(), r = m.outline[Math.round(k * rows)] * w * (0.45 + 0.6 * Math.random()), a = Math.random() * 6.283, s = Math.sin(a), c = Math.cos(a), big = Math.random(); F.add(0, d[o] + s * r, y0 + hh * k, d[o + 2] + c * r, s * 0.5, -0.5 - Math.random(), c * 0.5, 0.9 + Math.random() * 1.5, 0.14 + 0.16 * big, (0.7 + 0.9 * big) * (0.6 + 0.5 * amount), 0.93, 0.96, 1, 0.2 + 0.26 * Math.random(), 1.1, 0.3 + 0.4 * Math.random(), (Math.random() - 0.5) * 1.2, y0); } if (G.fx.burst) G.fx.burst('snowpuff', d[o], y0 + 0.4, d[o + 2], { size: 0.5 + amount * 0.7, n: 8 });
  }
  _shaking(dt) { const d = this.d; for (let i = this.shaken.length - 1; i >= 0; i--) { const s = this.shaken[i], o = s.t * S; s.a *= Math.exp(-dt * 2.1); if (s.a < 0.004) s.a = 0; d[o + 10] = s.a; s.left -= dt; if (s.left < 0) { d[o + 7] = Math.min(s.full, d[o + 7] + dt * 0.004); if (d[o + 7] >= s.full) { d[o + 10] = 0; this.shaken.splice(i, 1); } } } }
}
