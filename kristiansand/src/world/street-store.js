// Keeps every small thing of the streets as numbers in cells of 32 m, and hands the ones that can be seen to the graphics card: one draw call per kind of thing.
// A Bag holds all things of one map tile (or pack). Nothing here makes garbage while you walk.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Shadows } from '../render/shadows.js';
import { Mold, packGeo } from './street-mold.js';
import { TYPES, TYPE, mold } from './street-models.js';
import { solidMaterial, solidDepth } from './street-mat.js';

const CELL = 32, NEAR = 46, SNAP = 64, GONE = 255, BUCKETS = 140, BW = 16;
let store = null;

/** One thing. Rows of data exist only while its tile is being built, afterwards only solid things keep their object. */
export class Item {
  constructor(t, x, y, z, yaw, sx, sy, sl, p) { this.t = t; this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.sx = sx; this.sy = sy; this.sl = sl; this.p = p; this.cell = null; this.i = 0; this.w = null; this.cols = null; this.down = null; }
  /** Called by vehicles: true when the thing gives way. */
  onCrash(speed, by) { return store.crash(this, speed, by); }
  onHit(h) { store.hit(this, h); }
}
/** Pack three colour channels of 0xrrggbb into the number of a copy. */
export const tint = (c) => c;

export class Bag {
  constructor(x, z, far = false) { this.x = x; this.z = z; this.far = far; this.items = []; this.cells = []; this.solids = []; this.words = []; this.on = false; this.dead = false; }
  /** Adds a thing. yaw: where its front looks. o: sx sy = size, sl = rise per metre along x, p = colour, picture or word number, w = things that fall over with it. */
  put(name, x, y, z, yaw = 0, o = null) { const it = new Item(TYPE[name], x, y, z, yaw, o?.sx ?? 1, o?.sy ?? 1, o?.sl ?? 0, o?.p ?? 0); this.items.push(it); if (o?.w) it.w = o.w; return it; }
}

export class Store {
  constructor(scene) {
    store = this; this.group = new THREE.Group(); this.group.name = 'street things'; scene.add(this.group); this.group.matrixAutoUpdate = false; this.cells = new Set(); this.bags = new Set(); this.version = 0; this.seen = -1; this.px = this.pz = 1e9; this.dx = this.dz = 0; this.py = 0; this.mat = solidMaterial(); this.depth = solidDepth(); this.count = { near: 0, far: 0, tris: 0, calls: 0, ms: 0 }; this.fallen = []; this.pool = new Map(); this.heads = new Array(BUCKETS); this.cam = new THREE.PerspectiveCamera(); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.dir = new THREE.Vector3();
  }
  /** Makes the meshes, a few per call: generator. */
  *build() {
    let n = 0; for (const t of TYPES) { t.s0 = n; n += t.cap; t.s1 = n; n += t.far; } this.data = new Float32Array(n * 8); this.ib = new THREE.InstancedInterleavedBuffer(this.data, 8, 1); this.ib.setUsage(THREE.DynamicDrawUsage); this.nc = new Int32Array(TYPES.length); this.fc = new Int32Array(TYPES.length); this.cap = Int32Array.from(TYPES, (t) => t.cap); this.fcap = Int32Array.from(TYPES, (t) => t.far); this.rng = Float32Array.from(TYPES, (t) => t.r); this.off = new Uint8Array(TYPES.length); this.swap = Float32Array.from(TYPES, (t) => (t.far ? t.n : 1e9));
    for (const t of TYPES) { const m = mold(t), a = m.pack(2, t.r, t.panel); t.hits = m.solid; t.near = this._mesh(t, a, t.s0, t.sh); t.nt = a.tris; if (t.far) { let q = m; if (m.farBuild) { q = new Mold(); m.farBuild(q); } const b = q.pack(m.farBuild ? 2 : t.fl, t.r, t.panel); t.dist = this._mesh(t, b, t.s1, t.shf); t.ft = b.tris; } const bb = m.bounds(); t.box = bb; yield; }
  }
  _mesh(t, a, at, sh) {
    const g = packGeo(a); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.ib, 4, at * 8)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.ib, 4, at * 8 + 4)); g.instanceCount = 0; const m = new THREE.Mesh(g, this.mat); m.name = 'street ' + t.name; m.customDepthMaterial = this.depth; m.castShadow = sh >= 0; m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.intersectsFrustum = () => Shadows.cascade <= sh; m.userData.tris = a.tris; this.group.add(m); return m;
  }

  // ---- filling ------------------------------------------------------------------------------------------------------------------------
  /** Turns the things of a bag into cells. Generator, yields between cells. */
  *close(bag) {
    const by = new Map(), all = bag.items, size = bag.far ? 256 : CELL; for (const it of all) { const k = Math.floor((it.z - bag.z) / size) * 512 + Math.floor((it.x - bag.x) / size); let l = by.get(k); if (!l) by.set(k, l = []); l.push(it); } yield;
    for (const l of by.values()) {
      l.sort((a, b) => a.t - b.t); const n = l.length, D = new Float32Array(n * 8), T = new Uint8Array(n), runs = []; let a = 1e9, b = 1e9, c = -1e9, d = -1e9, lo = 1e9, hi = -1e9, far = 0; const cell = { x: 0, y: 0, z: 0, r: 0, far: 0, n, D, T, runs: null, next: null, bag };
      for (let i = 0; i < n; i++) { const it = l[i], o = i * 8, t = TYPES[it.t]; D[o] = it.x; D[o + 1] = it.y; D[o + 2] = it.z; D[o + 3] = it.yaw; D[o + 4] = it.sx; D[o + 5] = it.sy; D[o + 6] = it.sl; D[o + 7] = it.p; T[i] = it.t; if (!i || l[i - 1].t !== it.t) runs.push(it.t, i); it.cell = cell; it.i = i; a = Math.min(a, it.x); c = Math.max(c, it.x); b = Math.min(b, it.z); d = Math.max(d, it.z); lo = Math.min(lo, it.y); hi = Math.max(hi, it.y); far = Math.max(far, t.r); }
      runs.push(-1, n); cell.runs = Int16Array.from(runs); cell.x = (a + c) / 2; cell.z = (b + d) / 2; cell.y = (lo + hi) / 2; cell.r = Math.hypot(c - a, d - b, hi - lo) / 2 + 4; cell.far = far; if (!bag.dead) { bag.cells.push(cell); this.cells.add(cell); this.version++; } if (n > 300) yield;
    }
    for (const it of all) if (TYPES[it.t].hits?.length) bag.solids.push(it); bag.items = []; this.bags.add(bag); bag.done = true;
  }
  /** Colliders for the solid things of a bag. Generator. */
  *arm(bag) { bag.on = true; let n = 0; for (const it of bag.solids) { if (bag.dead || !bag.on) return; if (!it.down) this._solid(it); if (++n % 60 === 0) yield; } }
  _solid(it) {
    const t = TYPES[it.t], P = G.physics, s = Math.sin(it.yaw), c = Math.cos(it.yaw); if (it.cols || it.nosolid) return; it.cols = []; for (const h of t.hits) { const ox = (h.x || 0) * it.sx, oz = (h.z || 0) * (t.panel ? 1 : it.sx), x = it.x + c * ox + s * oz, z = it.z - s * ox + c * oz; if (h.r) it.cols.push(P.addCylinder({ x, z, y0: it.y - 0.3, y1: it.y + h.h * it.sy, r: h.r * (t.panel ? 1 : it.sx), tag: t.name, data: it, thin: h.thin ?? h.r < 0.4 })); else { const hy = h.hy * it.sy + Math.abs(it.sl) * h.hx * it.sx + 0.15; it.cols.push(P.addBox({ x, z, y: it.y + h.hy * it.sy - 0.1, rot: it.yaw, hx: h.hx * it.sx, hy, hz: h.hz * (t.panel ? 1 : it.sx), tag: t.name, data: it, thin: !!h.thin })); } }
  }
  _soft(it) { if (it.cols) { for (const c of it.cols) { c.gone = true; G.physics.remove(c); } it.cols = null; } }
  disarm(bag) { if (!bag.on) return; bag.on = false; for (const it of bag.solids) this._soft(it); }
  drop(bag) { bag.dead = true; this.disarm(bag); for (let i = this.fallen.length - 1; i >= 0; i--) if (this.fallen[i].it.cell?.bag === bag) this._mend(i, false); for (const c of bag.cells) this.cells.delete(c); bag.cells.length = 0; bag.solids.length = 0; bag.items.length = 0; this.bags.delete(bag); this.version++; }

  /** Hides all things of one kind, for example the flags at night. */
  hide(name, on) { const t = TYPE[name], v = on ? 1 : 0; if (this.off && this.off[t] !== v) { this.off[t] = v; this.version++; } }

  // ---- drawing ------------------------------------------------------------------------------------------------------------------------
  update(cam) {
    const p = cam.position; cam.getWorldDirection(this.dir); const mx = p.x - this.px, mz = p.z - this.pz, my = p.y - this.py; if (this.version === this.seen && mx * mx + mz * mz + my * my < 6.5 && this.dir.x * this.dx + this.dir.y * this.dy + this.dir.z * this.dz > 0.9945 && cam.fov === this.fov) return; const t0 = performance.now(); this.gather(cam); this.count.ms = this.count.ms * 0.9 + (performance.now() - t0) * 0.1; this.count.last = performance.now() - t0;
  }
  gather(cam) {
    const p = cam.position, C = this.cam, H = this.heads, nc = this.nc, fc = this.fc, cap = this.cap, fcap = this.fcap, rng = this.rng, swap = this.swap, out = this.data, X = p.x, Y = p.y, Z = p.z; this.seen = this.version; this.px = X; this.py = Y; this.pz = Z; this.dx = this.dir.x; this.dy = this.dir.y; this.dz = this.dir.z; this.fov = cam.fov;
    const ox = Math.round(X / SNAP) * SNAP, oz = Math.round(Z / SNAP) * SNAP; if (this.group.position.x !== ox || this.group.position.z !== oz) { this.group.position.set(ox, 0, oz); this.group.updateMatrix(); this.group.updateMatrixWorld(true); }
    C.position.copy(p); C.quaternion.copy(cam.quaternion); C.fov = Math.min(150, cam.fov + 16); C.aspect = cam.aspect * 1.06; C.near = 0.1; C.far = 3000; C.updateProjectionMatrix(); C.updateMatrixWorld(true); C.matrixWorldInverse.copy(C.matrixWorld).invert(); this.pm.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, C.coordinateSystem, C.reversedDepth);
    nc.fill(0); fc.fill(0); H.fill(null); for (const c of this.cells) { const dx = c.x - X, dz = c.z - Z, d = Math.sqrt(dx * dx + dz * dz) - c.r; if (d > c.far) continue; if (d > NEAR) { const s = this.sph; s.center.set(c.x, c.y + 2, c.z); s.radius = c.r + 5; if (!this.fr.intersectsSphere(s)) continue; } const b = d < 0 ? 0 : Math.min(BUCKETS - 1, (d / BW) | 0); c.d = d; c.next = H[b]; H[b] = c; }
    for (let b = 0; b < BUCKETS; b++) for (let c = H[b]; c; c = c.next) {
      const D = c.D, T = c.T, R = c.runs, far = c.d; for (let q = 0; R[q] >= 0; q += 2) { const t = R[q]; if (far > rng[t] || this.off[t]) continue; const i1 = R[q + 3], ty = TYPES[t], sw = swap[t], r2 = rng[t] * rng[t]; for (let i = R[q + 1]; i < i1; i++) { if (T[i] === GONE) continue; let o = i * 8; const dx = D[o] - X, dz = D[o + 2] - Z, d2 = dx * dx + dz * dz; if (d2 > r2) continue; let w; if (d2 < sw * sw && nc[t] < cap[t]) w = (ty.s0 + nc[t]++) * 8; else if (fc[t] < fcap[t]) w = (ty.s1 + fc[t]++) * 8; else continue; out[w] = D[o] - ox; out[w + 1] = D[o + 1]; out[w + 2] = D[o + 2] - oz; out[w + 3] = D[o + 3]; out[w + 4] = D[o + 4]; out[w + 5] = D[o + 5]; out[w + 6] = D[o + 6]; out[w + 7] = D[o + 7]; } }
    }
    const ib = this.ib; ib.clearUpdateRanges(); let a = 0, f = 0, tr = 0, calls = 0; for (let t = 0; t < TYPES.length; t++) { const ty = TYPES[t], n = nc[t], m = fc[t]; if (ty.near.visible = n > 0) { ty.near.geometry.instanceCount = n; ib.addUpdateRange(ty.s0 * 8, n * 8); a += n; tr += n * ty.nt; calls++; } if (ty.dist && (ty.dist.visible = m > 0)) { ty.dist.geometry.instanceCount = m; ib.addUpdateRange(ty.s1 * 8, m * 8); f += m; tr += m * ty.ft; calls++; } } if (a + f) ib.needsUpdate = true; const n = this.count; n.near = a; n.far = f; n.tris = tr; n.calls = calls;
  }

  // ---- knocked over ---------------------------------------------------------------------------------------------------------------------
  crash(it, speed, by) {
    const t = TYPES[it.t], L = t.loose; if (!L || it.down || speed < L.speed) return false; const sp = Math.max(speed, 1), k = by ? 0.75 : 0.4, vx = by ? by.vx * k : 0, vz = by ? by.vz * k : 0; this.knock(it, vx, 1 + sp * 0.12, vz, by); return true;
  }
  hit(it, h) { const t = TYPES[it.t], L = t.loose; G.audio?.play(t.hits?.[0]?.r && !L ? 'metal_door' : 'thud', { x: it.x, y: it.y + 0.8, z: it.z, vol: 0.4 }); if (!L || it.down || h.type === 'bullet' && L.mass > 6 || h.amount * 0.5 < L.mass) return; const a = h.by ? h.by.yaw : 0; this.knock(it, Math.sin(a) * 3.2, 1.8, Math.cos(a) * 3.2, h.by); }
  /** Takes a thing out of the street and lets it fly. */
  knock(it, vx, vy, vz, by = null) {
    if (it.down || !it.cell) return; const t = TYPES[it.t], L = t.loose || { mass: 20 }, D = it.cell.D, bb = t.box, s = Math.sin(it.yaw), c = Math.cos(it.yaw), W = [it, ...(it.w || [])]; if (this.fallen.length > 26) this._mend(0);
    const hx = Math.max(0.06, (bb.b[0] - bb.a[0]) / 2 * it.sx), hy = Math.max(0.05, (bb.b[1] - bb.a[1]) / 2 * it.sy), hz = Math.max(0.06, (bb.b[2] - bb.a[2]) / 2 * (t.panel ? 1 : it.sx)), my = (bb.a[1] + bb.b[1]) / 2 * it.sy, g = new THREE.Group(); g.name = 'street loose';
    for (const q of W) { if (!q.cell) continue; const m = this._take(q.t), o = q.i * 8, a = m.userData.a, b = m.userData.b, dx = q.x - it.x, dz = q.z - it.z; a.setXYZW(0, c * dx - s * dz, q.y - it.y - my, s * dx + c * dz, q.yaw - it.yaw); b.setXYZW(0, D[o + 4] ?? 1, D[o + 5] ?? 1, D[o + 6] ?? 0, D[o + 7] ?? 0); if (q !== it) { const E = q.cell.D; b.setXYZW(0, E[o + 4], E[o + 5], E[o + 6], E[o + 7]); } a.needsUpdate = b.needsUpdate = true; g.add(m); q.cell.T[q.i] = GONE; q.down = it; this._soft(q); }
    G.scene.add(g); const y = it.y + my + 0.04, quat = [0, Math.sin(it.yaw / 2), 0, Math.cos(it.yaw / 2)], sp = Math.hypot(vx, vz), r = () => (Math.random() - 0.5) * (2 + sp * 0.5); g.position.set(it.x, y, it.z); g.quaternion.set(...quat); const rec = { it, W, g, t: G.time, body: null }; rec.body = G.physics.addBody({ mesh: g, x: it.x, y, z: it.z, hx, hy, hz, mass: L.mass, quat, vx, vy: vy + Math.random() * 0.8, vz, wx: vz * 0.9 + r() * 0.4, wy: r(), wz: -vx * 0.9 + r() * 0.4, friction: 0.6, onHit: (v) => { if (v > 1.6) G.audio?.play(L.sound || (L.mass > 30 ? 'crash_metal' : 'crash_small'), { x: rec.body.x, y: rec.body.y, z: rec.body.z, vol: Math.min(0.7, v / 12) }); } }); this.fallen.push(rec); this.version++;
    if (L.burst) G.fx?.burst('impact', it.x, it.y + my, it.z, { size: 1.1 }); G.audio?.play(L.burst ? 'crash_wood' : L.mass > 30 ? 'crash_metal' : 'crash_small', { x: it.x, y: it.y + 0.6, z: it.z, vol: Math.min(0.9, 0.35 + sp / 30) }); G.events.emit('street:broken', { type: t.name, x: it.x, y: it.y, z: it.z, by });
  }
  _take(t) { let l = this.pool.get(t); if (!l) this.pool.set(t, l = []); if (l.length) return l.pop(); const src = TYPES[t].near.geometry, g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'aN', 'aC', 'aQ', 'aU']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(4), 4); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 1; const m = new THREE.Mesh(g, this.mat); m.customDepthMaterial = this.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.a = a; m.userData.b = b; m.userData.t = t; return m; }
  _mend(i, back = true) { const r = this.fallen[i]; this.fallen.splice(i, 1); G.physics.removeBody(r.body); G.scene.remove(r.g); for (const m of [...r.g.children]) { r.g.remove(m); this.pool.get(m.userData.t).push(m); } for (const q of r.W) { q.down = null; if (back && q.cell) { q.cell.T[q.i] = q.t; if (q.cell.bag.on) this._solid(q); } } this.version++; }
  /** Puts things back once nobody is near. */
  tidy(x, z) { for (let i = this.fallen.length - 1; i >= 0; i--) { const r = this.fallen[i], d = Math.hypot(r.it.x - x, r.it.z - z), e = Math.hypot(r.body.x - x, r.body.z - z); if (Math.min(d, e) > 150 || (G.time - r.t > 240 && Math.min(d, e) > 80)) this._mend(i); } }
}
