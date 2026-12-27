// Everything that stands on the slopes: jumps, marker poles, nets, signs, snow guns, avalanche fences, the race course, the park.
//   G.mountain.gates .race .rails .signs .guns .maps .seats   lists for missions, tricks, sound and effects (positions in metres)
//   G.mountain.knock(x, z, r, vx, vz)   pushes over light things: marker poles, warning signs, banners, flags
//   sign posts, benches, tables and map boards are solid for people and break when a vehicle hits them (collider.data.onCrash)
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Shadows } from '../render/shadows.js';
import { FU } from './forest-mat.js';
import { KICKERS } from './layout.js';
import { placeMountain } from './mountain-place.js';
import { TYPES, buildModels } from './mountain-build.js';
import { printAtlas } from './mountain-tex.js';
import { S, solidMaterial, clothMaterial, depthMaterial } from './mountain-mat.js';
import { SnowShapes, addWedge } from './mountain-snow.js';
import { railPatch, railGeometry } from './mountain-rails.js';
import { hash2, clamp, smooth } from '../core/math.js';

const H = 2560, KC = 8, KW = 640, KEEP = 40, BAND = 0.1, kkey = (x, z) => Math.floor((z + H) / KC) * KW + Math.floor((x + H) / KC);
/** Farthest cascade each detail level casts into. */
const CAST = { fence: [1, 2, 3], arch: [1, 2, 2], hut: [1, 2, 2], gunmast: [1, 2, -1], gun: [1, 2, -1], gunsled: [1, 2, -1], lance: [1, 1, -1], board: [1, 1, -1], mapboard: [1, 1, -1], net: [1, 1, -1], table: [1, 1], bench: [1, -1], flag: [1, -1] }, CAST0 = [1, -1, -1];
/** Things that give way when somebody runs into them: radius, height, mass, half size of the falling part */
const LIGHT = { markerR: [0.06, 2, 1.6], markerL: [0.06, 2, 1.6], hazard: [0.3, 1.8, 4], slow: [1.6, 2, 7], feather: [0.08, 3.2, 3], flag: [0.05, 1, 0.5], rope: [2, 1.15, 2.5] };
/** Solid things that a vehicle or a very hard blow breaks: half size, height of the middle, mass, closing speed needed (m/s) */
const HARD = { post: [[0.05, 1.75, 0.05], 1.75, 16, 4.5], board: [[0.84, 0.16, 0.04], 0, 3], bench: [[0.9, 0.42, 0.28], 0.42, 32, 3.5], table: [[0.95, 0.42, 0.86], 0.42, 48, 4.5], mapboard: [[1.5, 1.45, 0.12], 1.45, 70, 6] };

export class Mountain {
  constructor(renderer, world, scene) {
    const t0 = performance.now(), T = this.times = {}, lap = (k, t) => { const n = performance.now(); T[k] = n - t; return n; }; this.world = world; this.group = new THREE.Group(); this.group.name = 'mountain'; scene.add(this.group); this.visible = true; this.stats = { items: 0, drawn: 0 };
    const plan = this.plan = placeMountain(world, G.forest || null); this.gates = plan.gates; this.race = plan.race; this.signs = plan.signs; this.guns = plan.guns; this._maps = plan.maps; this._seats = plan.seats; this.rails = plan.rails; let t = lap('placing', t0);
    const wedges = []; for (const r of this.rails) { const s = Math.sin(r.rot), c = Math.cos(r.rot), g = world.heightAt(r.a[0], r.a[2]); r.patch = railPatch(world, r); wedges.push(addWedge(world, { x: r.a[0] - s * 0.42, z: r.a[2] - c * 0.42, rot: r.rot, len: 3.4, w: Math.max(1.5, r.w + 0.7), h: Math.max(0.2, r.a[1] - g - 0.04) })); }
    this.kickers = KICKERS; for (const q of KICKERS) if (q.patch) this._flags(q); this.snow = new SnowShapes(world, [...KICKERS, ...wedges], this.group); t = lap('snow', t);
    const atlas = this.atlas = printAtlas(world, Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4)); t = lap('print', t); this.models = buildModels(); this.solid = solidMaterial(atlas); this.cloth = clothMaterial(atlas); this.depth = [depthMaterial(atlas, false), depthMaterial(atlas, true)]; this._park(world); t = lap('models', t);
    this._items(atlas); this._bodies(); t = lap('lists', t); T.total = performance.now() - t0;
    this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this.pl = new Float32Array(24); this.loose = []; this.down = []; this._tick = 0; this._emit = 0; this._gunT = 0; this.running = [];
  }
  /** Places to sit and trail maps. Asking for them settles everything with the houses first. */
  get seats() { this._settle(); return this._seats; }
  get maps() { this._settle(); return this._maps; }
  /** Small flags where a jump ends, so riders see the lip and the landing. */
  _flags(q) { const s = Math.sin(q.rot), c = Math.cos(q.rot), L = this.plan.items.flag || (this.plan.items.flag = []); for (const k of [-1, 1]) for (const [v, m] of [[-0.35, 0.28], [q.land - 0.6, 1.2]]) { const u = k * (q.w / 2 + m), x = q.x + s * v + c * u, z = q.z + c * v - s * u, y = Math.max(q.patch.height(x, z), this.world.heightAt(x, z)); L.push({ t: 'flag', x, y, z, yaw: q.rot + (k > 0 ? 0 : Math.PI), sx: 1, sy: 1, sz: 1, shear: 0, tile: null, tint: v < 0 ? 0xf26a0c : 0x1f63b0 }); } }

  // ---- building ----------------------------------------------------------------------------------------------------
  _mesh(geo, cap, cloth, cast, name) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * S), S, 1).setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD', 'iE'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.Mesh(g, cloth ? this.cloth : this.solid); m.name = name; m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = -1; m.castShadow = cast >= 0; m.receiveShadow = false; m.customDepthMaterial = this.depth[cloth ? 1 : 0]; m.intersectsFrustum = () => Shadows.cascade <= cast; m.visible = false; this.group.add(m); return { m, g, ib, a: ib.array, cap, n: 0 };
  }
  /** Rails and boxes of the park. */
  _park(world) {
    if (!this.rails.length) return; const c = [0, 0, 0]; for (const r of this.rails) for (let k = 0; k < 3; k++) c[k] += (r.a[k] + r.b[k]) / 2 / this.rails.length; const m = railGeometry(world, this.rails, c), li = this._mesh(m.geometry(), 1, false, 2, 'park-rails'); li.a.fill(0); li.a.set([c[0], c[1], c[2], 0, 1, 1, 1, 0, 0, 1, 0.3, 0]); li.ib.needsUpdate = true; li.g.instanceCount = 1; this.park = { ...li, c, r: Math.max(...this.rails.map((r) => Math.hypot(r.a[0] - c[0], r.a[2] - c[2]) + 12)), tris: m.tris };
  }
  _items(atlas) {
    this.types = []; const W = this.world; for (const t in TYPES) {
      const L = this.plan.items[t] || []; if (!L.length) continue; const D = TYPES[t], geos = this.models[t], n = L.length, d = new Float32Array(n * S), cast = CAST[t] || CAST0; geos[0].computeBoundingSphere(); const bs = geos[0].boundingSphere;
      L.forEach((q, i) => { const r = q.tile ? atlas.rect(q.tile) : null, pitch = t === 'gun' ? q.lean : t === 'fence' ? -(q.lean - 0.61) : 0, roll = t === 'markerR' || t === 'markerL' ? q.lean || 0 : 0; let sh = q.shear || 0; if (t === 'lance' || t === 'gunmast' || t === 'gunsled') { const e = t === 'lance' ? 1.7 : 1.8, c = Math.cos(q.yaw), s = Math.sin(q.yaw); sh = (W.heightAt(q.x + c * e, q.z - s * e) - q.y) / e; } d.set([q.x, q.y, q.z, q.yaw, q.sx, q.sy, q.sz, sh, q.tint ?? tintFor(t, i), 1, hash2(i, 7, 55), 0, ...(r || [0, 0, 0, 0]), ...(D.cloth || t === 'board' || t === 'gun' ? [0, 0] : [clamp((W.heightAt(q.x + 1, q.z) - W.heightAt(q.x - 1, q.z)) / 2, -1, 1), clamp((W.heightAt(q.x, q.z + 1) - W.heightAt(q.x, q.z - 1)) / 2, -1, 1)]), pitch, roll], i * S); });
      const cap = D.cap, lists = geos.map((g, l) => this._mesh(g, Math.min(n, cap[l]) || 1, !!D.cloth, cast[l] ?? -1, t + l)); this.types.push({ t, n, d, off: new Uint8Array(n), cut: D.cut.slice(0, geos.length), lists, r: bs.center.length() + bs.radius, two: geos.length === 2 }); this.stats.items += n; }
    this.byName = Object.fromEntries(this.types.map((q) => [q.t, q]));
    // light things and gates, found by cell
    const cells = this.cells = new Map(), put = (q, t, i, x, z, r) => { for (let j = Math.floor((z - r + H) / KC); j <= Math.floor((z + r + H) / KC); j++) for (let k = Math.floor((x - r + H) / KC); k <= Math.floor((x + r + H) / KC); k++) { const key = j * KW + k; let a = cells.get(key); if (!a) cells.set(key, a = []); a.push(q); } }; for (const t of this.types) { const li = LIGHT[t.t]; if (!li && t.t !== 'gate') continue; for (let i = 0; i < t.n; i++) { const x = t.d[i * S], z = t.d[i * S + 2], wide = t.t === 'slow' || t.t === 'rope' || t.t === 'gate' ? (t.t === 'slow' ? 1.62 : t.t === 'gate' ? 0.36 : 2) : 0; put({ t, i, x, z, y: t.d[i * S + 1], wide, c: Math.cos(t.d[i * S + 3]), s: Math.sin(t.d[i * S + 3]), r: li ? li[0] : 0.05, h: li ? li[1] : 1.8, gate: t.t === 'gate' ? { x: 0, z: 0, vx: 0, vz: 0, hot: false } : null }, t.t, i, x, z, wide + 0.9); } }
    this.gateRefs = [];
  }
  /** Solid things for the physics. Light things have none: they fall over instead. */
  _bodies() {
    const P = G.physics; this.colliders = 0; this.frail = []; if (!P) return; const I = this.plan.items, W = this.world, box = (o) => { this.colliders++; return P.addBox(o); }, cyl = (o) => { this.colliders++; return P.addCylinder(o); }, frail = (t, make) => (I[t] || []).forEach((q, i) => this._frail(t, i, q, make));
    for (const q of I.net || []) box({ x: q.x, y: q.y + 1, z: q.z, rot: q.yaw, hx: q.len / 2 + 0.03, hy: 1 + Math.abs(q.shear) * 1.2, hz: 0.05, tag: 'net', thin: true }); frail('post', (q, data) => [cyl({ x: q.x, z: q.z, y0: q.y - 0.4, y1: q.y + 3.3 * q.sy, r: 0.06, tag: 'pole', thin: true, data })]); for (const q of I.lance || []) cyl({ x: q.x, z: q.z, y0: q.y - 0.4, y1: q.y + 2.2, r: 0.17, tag: 'gun' });
    for (const q of I.gunmast || []) { cyl({ x: q.x, z: q.z, y0: q.y - 0.4, y1: q.y + 2, r: 0.28, tag: 'gun' }); cyl({ x: q.x, z: q.z, y0: q.y + 2, y1: q.y + 3.7, r: 0.6, tag: 'gun' }); } for (const q of I.gunsled || []) cyl({ x: q.x, z: q.z, y0: q.y - 0.4, y1: q.y + 2.1, r: 0.8, tag: 'gun' });
    for (const t of ['lance', 'gunmast', 'gunsled']) for (const q of I[t] || []) { const e = t === 'lance' ? 1.7 : 1.8, x = q.x + Math.cos(q.yaw) * e, z = q.z - Math.sin(q.yaw) * e, y = W.heightAt(x, z); box({ x, y: y + 0.55, z, rot: q.yaw, hx: 0.27, hy: 0.6, hz: 0.21, tag: 'prop' }); }
    for (const q of I.fence || []) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); box({ x: q.x + s * 0.9, y: q.y + 1.2, z: q.z + c * 0.9, rot: q.yaw, hx: 2, hy: 1.9, hz: 0.8, tag: 'fence' }); } for (const q of I.arch || []) for (const k of [-5.5, 5.5]) { const x = q.x + Math.cos(q.yaw) * k, z = q.z - Math.sin(q.yaw) * k; box({ x, y: q.y + 2.2, z, rot: q.yaw, hx: 0.53, hy: 2.6, hz: 0.53, tag: 'prop' }); }
    for (const q of I.hut || []) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw), at = (u, v, hx, hz) => box({ x: q.x + c * u + s * v, y: q.y + 1.2, z: q.z - s * u + c * v, rot: q.yaw, hx, hy: 1.5, hz, tag: 'wall' }); at(0, -1.15, 1.35, 0.06); at(-1.35, 0, 0.06, 1.15); at(1.35, 0, 0.06, 1.15); W.addPlatform({ x: q.x + s * 0.35, z: q.z + c * 0.35, rot: q.yaw, w: 2.6, d: 3.2, y: q.y + 0.07 }); }
    frail('table', (q, data) => [box({ x: q.x, y: q.y + 0.38, z: q.z, rot: q.yaw, hx: 0.95, hy: 0.4, hz: 0.38, tag: 'prop', data }), ...[-0.72, 0.72].map((k) => box({ x: q.x + Math.sin(q.yaw) * k, y: q.y + 0.23, z: q.z + Math.cos(q.yaw) * k, rot: q.yaw, hx: 0.95, hy: 0.25, hz: 0.14, tag: 'prop', data }))]); frail('bench', (q, data) => [box({ x: q.x, y: q.y + 0.35, z: q.z, rot: q.yaw, hx: 0.9, hy: 0.38, hz: 0.26, tag: 'prop', data })]);
    frail('mapboard', (q, data) => [...[-1.42, 1.42].map((k) => cyl({ x: q.x + Math.cos(q.yaw) * k, z: q.z - Math.sin(q.yaw) * k, y0: q.y - 0.4, y1: q.y + 2.8, r: 0.1, tag: 'pole', thin: true, data })), box({ x: q.x, y: q.y + 1.8, z: q.z, rot: q.yaw, hx: 1.4, hy: 0.95, hz: 0.06, tag: 'prop', data })]);
  }
  /** Colliders of a thing that breaks: collider.data.onCrash(speed, vehicle) and .onHit({ amount, by }) answer true when it gave way. */
  _frail(t, i, q, make) {
    const T = this.byName[t], s = { t: T, i, x: q.x, y: q.y, z: q.z, wide: 0, down: false, col: null, make: null, parts: [] }, need = HARD[t][3]; if (t === 'post') { const k = this.signs.findIndex((o) => o.x === q.x && o.z === q.z); (this.plan.items.board || []).forEach((b, j) => { if (b.sign === k) s.parts.push({ t: this.byName.board, i: j, x: b.x, y: b.y, z: b.z, wide: 0, down: false }); }); }
    const data = { onCrash: (speed, v) => { if (!s.down && speed < need) return false; this._break(s, v?.vx || 0, v?.vz || 0); return true; }, onHit: (h) => { if (s.down || (h?.amount || 0) < 60) return false; const b = h.by, dx = b ? s.x - b.x : 0, dz = b ? s.z - b.z : 1, l = Math.hypot(dx, dz) || 1; this._break(s, dx / l * 6, dz / l * 6); return true; } }; s.make = () => make(q, data); s.col = s.make(); this.frail.push(s);
  }
  _break(s, vx, vz) { if (s.down) return; for (const c of s.col) G.physics.remove(c); this._fall(s, vx, vz); s.parts.forEach((p, k) => this._fall(p, vx * (0.85 + k * 0.12), vz * (0.85 + k * 0.12))); }

  // ---- town and lifts are built later -----------------------------------------------------------------------------------
  /** Whatever ended up inside a house, a terrace or a lift station goes, map boards move aside. Runs once when the town or the lifts appear. */
  _settle() {
    const key = (G.town ? 1 : 0) + (G.lifts ? 2 : 0), P = G.physics; if (key === this._seen) return; this._seen = key; if (!key || !P) return; const W = this.world, I = this.plan.items, own = new Set(this.frail.flatMap((f) => f.col)), MINE = { net: 1, gun: 1, fence: 1, tree: 1, rock: 1 }; let hit = false, X = 0, Z = 0, Y = 0, R = 0, all = false;
    const test = (c) => { if (hit || own.has(c) || (!all && MINE[c.tag]) || c.y - c.hy > Y + 1.7 || c.y + c.hy < Y + 0.1) return; const dx = X - c.x, dz = Z - c.z; if (c.type === 'cyl') { if (Math.hypot(dx, dz) < c.r + R) hit = true; return; } const u = Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), v = Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz); if (u * u + v * v < R * R) hit = true; };
    const deck = (x, z) => W.topAt(x, z) - W.heightAt(x, z) > 0.12, blocked = (x, z, r, strict = false) => { hit = false; X = x; Z = z; Y = W.heightAt(x, z); R = r; all = strict; P.near(x, z, r, test); return hit || deck(x, z) || (r > 0.4 && (deck(x + r, z) || deck(x - r, z) || deck(x, z + r) || deck(x, z - r))); };
    const NEED = { table: 0.95, bench: 0.6, mapboard: 1.3, post: 0.2, slow: 0.8, rope: 0.6, hazard: 0.2, feather: 0.2, markerL: 0.1, markerR: 0.1 }; let gone = 0, moved = 0;
    for (const t in NEED) { const T = this.byName[t]; if (T) I[t].forEach((q, i) => {
      if (T.off[i] || !blocked(q.x, q.z, NEED[t])) return; const f = HARD[t] && this.frail.find((o) => o.t === T && o.i === i); if (f) for (const c of f.col) { P.remove(c); own.delete(c); }
      if (t === 'mapboard') for (let k = 0; k < 112; k++) { const r = 3 + (k >> 4) * 2.4, a = (k & 15) * 0.3927, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (this.plan.slope(x, z) > 0.25 || !this.plan.free(x, z, 2.1, { edge: 0.8, lift: 5, yard: true }) || blocked(x, z, 2.1, true)) continue;
        q.x = f.x = x; q.z = f.z = z; q.y = f.y = W.heightAt(x, z); T.d.set([x, q.y, z], i * S); T.d[i * S + 16] = clamp((W.heightAt(x + 1, z) - W.heightAt(x - 1, z)) / 2, -1, 1); T.d[i * S + 17] = clamp((W.heightAt(x, z + 1) - W.heightAt(x, z - 1)) / 2, -1, 1); f.col = f.make(); for (const c of f.col) own.add(c); const m = this._maps.find((o) => o.item === q); if (m) Object.assign(m, { x, y: q.y, z }); moved++; return; }
      T.off[i] = 1; gone++; if (f) { f.col = []; f.down = true; for (const p of f.parts) { p.t.off[p.i] = 1; p.down = true; } } for (const o of this.cells.get(kkey(q.x, q.z)) || []) if (o.t === T && o.i === i) o.down = true;
      for (const L of [this._seats, this._maps, this.signs]) for (let k = L.length - 1; k >= 0; k--) if (L[k].item === q || (t === 'post' && L === this.signs && L[k].x === q.x && L[k].z === q.z)) L.splice(k, 1); }); }
    this.stats.items -= gone; this.settled = { gone, moved };
  }

  // ---- each frame --------------------------------------------------------------------------------------------------
  update(dt = 0, camera = G.camera) {
    this._settle(); if (!camera) return; const e = camera.position; if (!G.forest) { FU.uEye.value.copy(e); FU.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (camera.zoom * (G.pipeline?.h || 720)); }
    camera.updateMatrixWorld(); this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this._fr.setFromProjectionMatrix(this._m, camera.coordinateSystem, camera.reversedDepth); const P = this.pl; let np = 0; for (let i = 0; i < 6; i++) { const q = this._fr.planes[i]; if (!Number.isFinite(q.constant) || q.normal.lengthSq() < 0.5) continue; P[np++] = q.normal.x; P[np++] = q.normal.y; P[np++] = q.normal.z; P[np++] = q.constant; }
    if (dt > 0) { this._touch(dt); this._guns(dt, e); } if (this.park) { const c = this.park.c, d2 = (c[0] - e.x) ** 2 + (c[2] - e.z) ** 2; this.park.m.visible = this.visible && d2 < (520 + this.park.r) ** 2 && inside(P, np, c[0], c[1], c[2], this.park.r); } this.snow.update(e); let drawn = 0;
    for (const T of this.types) {
      const L = T.lists, cut = T.cut, k = cut.length, far = cut[k - 1], far2 = far * far, d = T.d, off = T.off, r = T.r; for (let l = 0; l < k; l++) L[l].n = 0;
      if (this.visible) for (let i = 0, o = 0; i < T.n; i++, o += S) {
        const x = d[o], z = d[o + 2], dx = x - e.x, dz = z - e.z, h2 = dx * dx + dz * dz; if (h2 > far2 || off[i]) continue; const y = d[o + 1], dy = y - e.y, dist = Math.sqrt(h2 + dy * dy); if (dist > far || (dist > KEEP && !inside(P, np, x, y, z, r))) continue;
        let l = 0; while (l < k - 1 && dist > cut[l]) l++; const c = cut[l], a = c * (1 - BAND); if (dist > a) { const f = (dist - a) / (c - a); push(L[l], d, o, f - 2); if (l < k - 1) push(L[l + 1], d, o, f); } else push(L[l], d, o, 1); // leaving level keeps what the coming one leaves open
      }
      for (let l = 0; l < k; l++) { const li = L[l]; li.g.instanceCount = li.n; li.m.visible = li.n > 0; drawn += li.n; if (li.n) { li.ib.clearUpdateRanges(); li.ib.addUpdateRange(0, li.n * S); li.ib.needsUpdate = true; } } }
    this.stats.drawn = drawn;
  }

  // ---- things that give way ---------------------------------------------------------------------------------------------
  _touch(dt) {
    const A = G.physics?.actors; if (A) for (const a of A.values()) { if (a.vx * a.vx + a.vz * a.vz > 1.2) this.knock(a.x, a.z, a.box ? Math.max(a.hx || 0.6, 0.6) : (a.r || 0.35), a.vx, a.vz, a.y, a); }
    for (let i = this.gateRefs.length - 1; i >= 0; i--) { const q = this.gateRefs[i], g = q.gate, h = Math.min(dt, 0.033); g.vx += (-150 * g.x - 9 * g.vx) * h; g.vz += (-150 * g.z - 9 * g.vz) * h; g.x += g.vx * h; g.z += g.vz * h; const l = Math.hypot(g.x, g.z); if (l > 0.93) { g.x *= 0.93 / l; g.z *= 0.93 / l; } const o = q.i * S; q.t.d[o + 16] = g.x; q.t.d[o + 17] = g.z; if (l < 0.004 && Math.hypot(g.vx, g.vz) < 0.05) { q.t.d[o + 16] = q.t.d[o + 17] = 0; g.x = g.z = g.vx = g.vz = 0; g.hot = false; this.gateRefs.splice(i, 1); } }
    this._tick += dt; if (this._tick > 0.7) { this._tick = 0; const e = G.camera?.position; for (let i = this.down.length - 1; i >= 0; i--) { const q = this.down[i]; if (G.time > q.until && (!e || Math.hypot(q.x - e.x, q.z - e.z) > 70)) { q.t.off[q.i] = 0; q.down = false; if (q.make) q.col = q.make(); this.down.splice(i, 1); } } for (const b of this.loose) if (b.body && b.life < G.time) this._drop(b); }
  }
  /** Pushes light things over inside radius r. Gates bend and swing back. Returns how many were hit. */
  knock(x, z, r = 0.4, vx = 0, vz = 0, y = null, by = null) {
    const L = this.cells.get(kkey(x, z)); if (!L) return 0; let n = 0; for (let k = 0; k < L.length; k++) { const q = L[k]; if (q.down) continue; const dx = x - q.x, dz = z - q.z; let u = dx * q.c - dz * q.s; const v = dx * q.s + dz * q.c; u -= clamp(u, -q.wide, q.wide); if (u * u + v * v > (r + q.r) ** 2 || (y !== null && (y > q.y + q.h || y < q.y - 2.2))) continue; n++;
      if (q.gate) { const g = q.gate, s = Math.hypot(vx, vz) || 1, w = Math.min(1, s / 9) * 0.88; if (Math.hypot(g.x, g.z) < w) { g.x = vx / s * w; g.z = vz / s * w; g.vx = vx / s * 1.5; g.vz = vz / s * 1.5; } if (!g.hot) { g.hot = true; this.gateRefs.push(q); G.audio?.play('ski_clack', { x: q.x, y: q.y + 1, z: q.z, vol: 0.55, rate: 1.25 }); G.events?.emit?.('gatehit', { gate: this.plan.items.gate[q.i].gate, by: by?.ref || null }); } continue; }
      this._fall(q, vx, vz); } return n;
  }
  _fall(q, vx, vz) {
    q.down = true; q.until = (G.time || 0) + KEEP + 20; q.t.off[q.i] = 1; this.down.push(q); const L = LIGHT[q.t.t], K = HARD[q.t.t], o = q.i * S, sy = K ? q.t.d[o + 5] : 1, [hx, hy, hz] = K ? [K[0][0], K[0][1] * sy, K[0][2]] : [q.wide || Math.min(0.2, L[0] + 0.05), L[1] / 2, 0.05], cy = K ? K[1] * sy : hy, spin = K ? 0.32 : 0.55, s = Math.hypot(vx, vz) || 1; G.audio?.play(K ? 'crash_small' : 'ski_clack', { x: q.x, y: q.y + 1, z: q.z, vol: 0.8, rate: K ? 1 : 0.85 }); G.fx?.burst('snowpuff', q.x, q.y + 0.1, q.z, { size: 0.6, n: 7 }); if (!G.physics || q.t.t === 'rope') return;
    let b = this.loose.find((o) => !o.body && o.type === q.t); if (!b) { if (this.loose.length >= 14) { b = this.loose.find((o) => o.body) || this.loose[0]; this._drop(b); if (b.type !== q.t) { this.loose.splice(this.loose.indexOf(b), 1); this.group.remove(b.li.m); b.li.g.dispose(); b = null; } } if (!b) { const li = this._mesh(this.models[q.t.t][0], 1, !!TYPES[q.t.t].cloth, 1, 'loose-' + q.t.t); li.m.matrixAutoUpdate = true; b = { type: q.t, li, body: null, life: 0 }; this.loose.push(b); } }
    const a = b.li.a, yaw = q.t.d[o + 3]; for (let i = 0; i < S; i++) a[i] = q.t.d[o + i]; a[0] = a[2] = a[3] = 0; a[1] = -cy; a[7] = 0; a[9] = 1; b.li.ib.needsUpdate = true; b.li.g.instanceCount = 1; b.li.m.visible = true; b.life = (G.time || 0) + 24;
    b.body = G.physics.addBody({ mesh: b.li.m, x: q.x, y: q.y + cy + 0.06, z: q.z, hx, hy, hz, mass: K ? K[2] : L[2], vx: vx * (K ? 0.5 : 0.62), vy: K ? 1.2 + s * 0.07 : 1.6 + s * 0.09, vz: vz * (K ? 0.5 : 0.62), wx: vz / s * Math.min(9, s * spin), wy: (Math.random() - 0.5) * 3, wz: -vx / s * Math.min(9, s * spin), bounce: 0.2, friction: 0.5, quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] }); b.li.m.position.set(b.body.x, b.body.y, b.body.z); b.li.m.quaternion.set(...b.body.q);
  }
  _drop(b) { if (b.body) G.physics?.removeBody(b.body); b.body = null; b.li.m.visible = false; }

  // ---- snow guns: run in the cold hours, throw a plume when the camera is near ----------------------------------------------
  _guns(dt, e) {
    this._gunT -= dt; if (this._gunT <= 0) { this._gunT = 1.2; const h = G.tod ?? 10, cold = h < 9.2 || h > 17.2, R = this.running; R.length = 0; for (let i = 0; i < this.guns.length; i++) { const g = this.guns[i]; g.on = hash2(i, 9, 77) < (cold ? 0.62 : 0.1); if (!g.on) continue; g.d = Math.hypot(g.x - e.x, g.y - e.y, g.z - e.z); if (g.d < 170) { let k = R.length; while (k > 0 && R[k - 1].d > g.d) k--; R.splice(k, 0, g); } } if (R.length > 4) R.length = 4;
      const n = R[0]; if (n && n.d < 90) { if (!this.hum) this.hum = G.audio?.loop?.('snowgun_loop', { x: n.x, y: n.y, z: n.z, vol: 0 }) || null; this.hum?.set?.({ x: n.x, y: n.y, z: n.z, vol: n.kind === 'fan' ? 0.9 : 0.4 }); } else if (this.hum) { this.hum.stop?.(1); this.hum = null; } }
    const F = G.fx; if (!F?.add || !this.running.length) return; this._emit += dt; if (this._emit < 0.03) return; const n = Math.min(3, Math.floor(this._emit / 0.03)); this._emit = 0; const w = G.sky?.cloud?.wind, wx = w ? w.x * 0.22 : 0.5, wz = w ? w.y * 0.22 : 0.3;
    for (const g of this.running) for (let i = 0; i < n; i++) { const fan = g.kind === 'fan', v = (fan ? 13 : 6) * (0.75 + Math.random() * 0.5), c = Math.cos(g.up), a = g.rot + (Math.random() - 0.5) * 0.24, far = smooth(170, 60, g.d); if (!fan && Math.random() < 0.45) continue; F.add(0, g.x + (Math.random() - 0.5) * 0.5, g.y + (Math.random() - 0.5) * 0.4, g.z + (Math.random() - 0.5) * 0.5, Math.sin(a) * c * v + wx, Math.sin(g.up) * v * 0.8, Math.cos(a) * c * v + wz, 2.2 + Math.random() * 1.5, fan ? 0.45 : 0.2, fan ? 4.2 : 2.3, 0.9, 0.94, 1, (fan ? 0.13 : 0.09) * (0.4 + 0.6 * far), 0.75, 0.13, (Math.random() - 0.5) * 0.7, g.by - 0.2); if (i === 0) { const k = 0.35 + Math.random() * 0.5; F.add(0, g.x - Math.sin(g.rot) * c * 0.2, g.y - 0.05, g.z - Math.cos(g.rot) * c * 0.2, Math.sin(a) * c * v * k, Math.sin(g.up) * v * k, Math.cos(a) * c * v * k, 0.32, fan ? 0.3 : 0.1, fan ? 0.85 : 0.4, 0.94, 0.97, 1, 0.34 * far, 0.4, 0, 1, g.by - 0.2); } }
  }
}
function inside(P, np, x, y, z, r) { for (let p = 0; p < np; p += 4) if (P[p] * x + P[p + 1] * y + P[p + 2] * z + P[p + 3] < -r) return false; return true; }
function push(li, d, o, fade) { if (li.n >= li.cap) return; const a = li.a, w = li.n++ * S; for (let v = 0; v < S; v++) a[w + v] = d[o + v]; a[w + 9] = fade; }
function tintFor(t, i) { return t === 'lance' ? 0xe05a10 : t === 'gunmast' ? [0x1b5fa8, 0xd9a51a, 0xe05a10][i % 3] : t === 'rope' ? 0xf2c211 : 0xffffff; }
