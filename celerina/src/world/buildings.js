// Every house of the valley. One merged shell per 200 m tile (walls, windows, snow), one instanced draw for all small parts near the camera,
// one coarse closed shape per tile that throws the shadows. See docs/TOWN.md for what other systems expect from here.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { smooth, sat, lerp } from '../core/math.js';
import { LOTS, LANDMARKS } from './layout.js';
import { SURF } from './heightfield.js';
import { bakeSurfaces } from './buildings-tex.js';
import { paintAll } from './buildings-paint.js';
import { compileParts } from './buildings-parts.js';
import { Soup, Builder, WALL, WIN, SNOW, CAST, GLASS, encC } from './buildings-mesh.js';
import { BU, wallMaterial, windowMaterial, glassMaterial, snowMaterial, partMaterial, partDepthMaterial } from './buildings-mat.js';
import { HOUSE } from './buildings-houses.js';
import { buildLandmark } from './buildings-landmarks.js';
import { Smoke } from './buildings-smoke.js';

const TILE = 200, S = 16, MAIN = 26000, CASTN = 3000, SKIP = { whiteturf: 1, heliport: 1, jump: 1, fair: 1 };
const pack = (hex) => { const e = encC(hex); return e[0] * 65536 + e[1] * 256 + e[2]; };
const mainOnly = () => Shadows.cascade < 0;

export class Buildings {
  constructor(world, scene, town) {
    this.world = world; this.scene = scene; this.town = town; this.group = new THREE.Group(); this.group.name = 'buildings'; this.group.matrixWorldAutoUpdate = false; scene.add(this.group);
    this.houses = []; this.tiles = []; this.terraces = {}; this.smokes = town.smokes = []; this.times = {}; this.stats = { parts: 0, cast: 0 }; this._cur = null; this._eye = new THREE.Vector3(1e9, 0, 0); this._dir = new THREE.Vector3(); this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._sp = new THREE.Sphere(); this._f = new THREE.Vector3();
  }

  async build(progress = () => {}, only = null) {
    const t0 = performance.now(), R = G.renderer, T = this.times, pause = () => new Promise((r) => setTimeout(r)); let spent = 0, t = t0; const lap = (k) => { const n = performance.now(); T[k] = +(n - t).toFixed(1); spent += n - t; t = n; };
    const arr = bakeSurfaces(R); BU.tBA.value = arr.a; BU.tBN.value = arr.b; lap('surfaces'); await pause(); t = performance.now(); const pic = paintAll(); BU.tOrn.value = pic.orn; BU.tSign.value = pic.sign; BU.tRoom.value = pic.room; lap('pictures'); await pause(); t = performance.now(); this.parts = compileParts(); lap('parts');
    this.mat = { wall: wallMaterial(), win: windowMaterial(), plug: windowMaterial(true), glass: glassMaterial(), snow: snowMaterial(), part: partMaterial(this.parts.tex), partDepth: partDepthMaterial(this.parts.tex), cast: new THREE.MeshBasicMaterial({ colorWrite: false }) };
    const B = this.B = new Builder(this), tiles = new Map(), all = only || [...LOTS.map((l) => [l, HOUSE[l.type] || HOUSE.shop]), ...LANDMARKS.filter((l) => !SKIP[l.id]).map((l) => [l, buildLandmark])]; for (const e of all) { const k = Math.floor(e[0].x / TILE) * 1000 + Math.floor(e[0].z / TILE); let a = tiles.get(k); if (!a) tiles.set(k, a = []); a.push(e); }
    const rooms = { glass: new Soup(GLASS, 512), plug: new Soup(WIN, 512) }; let n = 0, ms = 0; for (const list of tiles.values()) {
      t = performance.now(); const soups = { wall: new Soup(WALL, 16384), win: new Soup(WIN, 4096), snow: new Soup(SNOW, 8192), cast: new Soup(CAST, 1024), ...rooms }; for (const [l, fn] of list) { this._house(B, l, fn, soups); if (++n % 12 === 0) { ms += performance.now() - t; progress(n / all.length); await pause(); t = performance.now(); } } this._tile(soups); ms += performance.now() - t;
    }
    t = performance.now(); this._roomMeshes(rooms); this._partMesh(); lap('buffers'); T.houses = +ms.toFixed(1); T.total = +(spent + ms).toFixed(1); progress(1);
  }
  _house(B, l, fn, soups) {
    B.begin(l, soups, l.seed ?? (l.x * 13 + l.z * 7) & 0xffff); this._cur = { l, x: l.x, y: l.y, z: l.z, r: Math.hypot(l.w, l.d) / 2 + 3, list: [], cast: [] }; B.openBody = false; try { fn(B, l, this); } catch (e) { console.error('house', l.id, e); (G.failed ||= []).push('house ' + l.id); }
    const h = this._cur, L = h.list.sort((a, b) => b.to - a.to), n = L.length; h.data = new Float32Array(n * S); h.to = new Float32Array(n); L.forEach((q, i) => { h.data.set(q.a, i * S); h.to[i] = q.to; }); h.n = n; h.far = n ? h.to[0] : 0; h.castData = new Float32Array(h.cast.length * S); h.cast.forEach((q, i) => h.castData.set(q, i * S)); h.castN = h.cast.length; h.list = h.cast = null; if (n) this.houses.push(h); this._cur = null;
  }

  // ---- what the Builder hands over ---------------------------------------------------------------------------------------
  part(B, name, x, y, z, yaw, o) {
    const P = this.parts.info[name]; if (!P) { console.warn('no part', name); return; } const s = o.s ?? 1, sx = (o.sx ?? 1) * s, sy = (o.sy ?? 1) * s, sz = (o.sz ?? 1) * s, h = this._cur, seed = o.seed ?? B.rnd(), c = pack(o.c ?? 0xffffff), d = pack(o.d ?? 0xffffff), R = Math.hypot(x - h.x, z - h.z) + P.r * Math.max(sx, sy, sz); if (R > h.r) h.r = R;
    for (const L of P.lods) { let to = L.to, from = L.from; if (o.to && L === P.lods[P.lods.length - 1]) to = o.to; for (const p of L.patches) { const a = [x, y, z, yaw, sx, sy, sz, p, c, d, from, to, o.tilt || 0, o.roll || 0, o.sign || 0, seed]; h.list.push({ a, to }); if (L.cast) h.cast.push(a); } }
  }
  solid(x, y, z, rot, hx, hy, hz, o) { G.physics?.addBox({ x, y, z, rot, hx, hy, hz, tag: o.tag || 'house', data: o.data || null, thin: !!o.thin }); }
  platform(B, u, v, w, d, y, surface) { const p = B.at(u, y, v); this.world.addPlatform({ x: p[0], z: p[2], rot: B.rot, w, d, y: p[1], surface }); }
  ramp(B, a, b, w, surface) { this.world.addRamp({ a: B.at(...a), b: B.at(...b), w, surface }); }
  smoke(p, w) { this.smokes.push({ x: p[0], y: p[1], z: p[2], w }); }
  lamp(x, y, z, color, power, r) { this.town.lamps.push({ x, y, z, color, power, r }); }
  door(x, y, z, rot, o = {}) { const l = this._cur.l; this.town.doors.push({ id: l.id + '-home' + (o.n || ''), name: '', x, y, z, rot, kind: 'home', landmark: l.id, room: null, ...o }); }
  seat(x, y, z, rot, kind) { this.town.benches.push({ x, y, z, rot, kind }); }
  rack(x, y, z, rot, n = 8) { this.town.racks.push({ x, y, z, rot, n }); }

  // ---- meshes -------------------------------------------------------------------------------------------------------------
  _mesh(soup, mat, order) { if (!soup.ni) return null; const m = new THREE.Mesh(soup.geometry(), mat); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.renderOrder = order; const box = m.geometry.boundingBox; m.intersectsFrustum = (f) => Shadows.cascade < 0 && f.intersectsBox(box); this.group.add(m); return m; }
  _tile(s) {
    const t = { wall: this._mesh(s.wall, this.mat.wall, -1), win: this._mesh(s.win, this.mat.win, -1.5), snow: this._mesh(s.snow, this.mat.snow, -1) }; if (s.cast.ni) { const c = t.cast = new THREE.Mesh(s.cast.geometry(), this.mat.cast), box = c.geometry.boundingBox; c.matrixAutoUpdate = false; c.castShadow = true; c.intersectsFrustum = (f) => Shadows.cascade >= 0 && f.intersectsBox(box); this.group.add(c); } this.tiles.push(t); this.tris = (this.tris || 0) + (s.wall.ni + s.win.ni + s.snow.ni) / 3;
  }
  _roomMeshes(r) { this.plug = this._mesh(r.plug, this.mat.plug, -1.4); this.glass = this._mesh(r.glass, this.mat.glass, 5); }
  _partMesh() {
    const make = (cap, mat) => { const g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * S), S, 1).setUsage(THREE.DynamicDrawUsage), id = new Float32Array(96 * 3); for (let i = 0; i < 96; i++) id[i * 3] = i; g.setAttribute('position', new THREE.BufferAttribute(id, 3)); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = false; this.group.add(m); return { m, g, ib, a: ib.array, cap, n: 0 }; };
    this.main = make(MAIN, this.mat.part); this.main.m.renderOrder = -1.2; this.main.m.castShadow = false; this.main.m.intersectsFrustum = mainOnly; this.cast = make(CASTN, this.mat.cast); this.cast.m.castShadow = true; this.cast.m.customDepthMaterial = this.mat.partDepth; this.cast.m.intersectsFrustum = () => Shadows.cascade === 0 || Shadows.cascade === 1;
  }
  async finish() { for (const id in this.terraces) if (this.town.rooms[id]) this.town.rooms[id].terrace = this.terraces[id]; }

  // ---- every frame ----------------------------------------------------------------------------------------------------------
  update(dt, cam = G.camera) {
    if (!this.main || !cam) return; this._light(); this._smoke(); const e = cam.position; cam.getWorldDirection(this._f); if (this._eye.distanceToSquared(e) < 0.04 && this._dir.dot(this._f) > 0.9997 && !this.dirty) return; this.dirty = false; this._eye.copy(e); this._dir.copy(this._f);
    this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const fr = this._fr.setFromProjectionMatrix(this._m, cam.coordinateSystem, cam.reversedDepth), M = this.main, K = this.cast, sp = this._sp; let n = 0, k = 0;
    for (const h of this.houses) {
      const dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, d = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - h.r); if (d > h.far) continue; if (d < 60 && h.castN && k + h.castN <= K.cap) { K.a.set(h.castData, k * S); k += h.castN; }
      sp.center.set(h.x, h.y + 6, h.z); sp.radius = h.r + 9; if (!fr.intersectsSphere(sp)) continue; let a = 0, b = h.n; while (a < b) { const c = (a + b) >> 1; if (h.to[c] > d) a = c + 1; else b = c; } if (!a) continue; if (n + a > M.cap) { this.stats.full = true; a = M.cap - n; } if (a === h.n) M.a.set(h.data, n * S); else M.a.set(h.data.subarray(0, a * S), n * S); n += a;
    }
    for (const [L, c] of [[M, n], [K, k]]) { L.n = L.g.instanceCount = c; L.m.visible = c > 0; if (c) { L.ib.clearUpdateRanges(); L.ib.addUpdateRange(0, c * S); L.ib.needsUpdate = true; } } this.stats.parts = n; this.stats.cast = k;
  }
  _smoke() { if (this.fume !== undefined || !G.fx?.uni || !G.pipeline?.fxScene || !this.smokes.length) return; try { this.fume = new Smoke(this.smokes, this.wind = new THREE.Vector3(1.2, 0, 0.5)); } catch (e) { console.error('smoke', e); this.fume = null; } }
  /** Lit windows by the hour, lamps with the dark, wind for the flags, hands of the clocks. */
  _light() {
    const h = ((G.tod ?? 12) % 24 + 24) % 24, nt = U.uNight.value, bump = (a, b, c, d) => smooth(a, b, h) * (1 - smooth(c, d, h)), eve = bump(15.6, 18.4, 21.2, 23.8), late = h < 6 ? 0.05 : 0, morn = bump(5.6, 7, 8, 9.4); const L = BU.uLit.value; L.x = Math.max(0.05, 0.68 * eve, 0.36 * morn, late, 0.16 * smooth(21, 24, h) * (h > 20 ? 1 : 0)); L.y = Math.max(0.10, 0.74 * eve, 0.32 * morn, h < 6 ? 0.07 : 0, h > 21 ? 0.24 : 0); L.z = h > 7 && h < 22.5 ? 1 : 0.22; L.w = h > 6 && h < 23.9 ? 0.96 : 0.45;
    const g = BU.uGlow.value; g.z = sat(nt * 1.2) * (h > 1 && h < 6 ? 0.35 : 1); g.w = sat(nt * 1.15); const w = G.sky?.cloud?.wind, sp = w ? Math.hypot(w.x, w.y) : 6; BU.uWindB.value.set(1, 0, lerp(0.25, 1.5, sat(sp / 22)), 0); BU.uClock.value.set(h / 12 * Math.PI * 2, (h % 1) * Math.PI * 2); if (this.wind) { const k = Math.min(4, sp * 0.22) / (sp || 1); this.wind.set((w?.x ?? 5) * k, 0, (w?.y ?? 2) * k); }
  }
}
export { SURF };
