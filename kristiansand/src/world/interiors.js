// The inside of every ordinary house. Walk up to a house and it opens: its outline, storeys, windows and doors (plan.js) become rooms with furniture, real glass and doors that swing.
// No loading screen: a worker cuts and furnishes the rooms, this file puts them into the scene a little per frame, and takes them down when the player is far away.
//   await G.interiors.open(id, { keep: true })  -> its room (G.rooms entry); release(id) lets it go again
//   nearestDoor(x, z, r) -> door; doors -> all doors of open houses: { id, house, room, kind, x, y, z, nx, nz, w, h, locked, open (0..1), out }
//   push(door, person), lock(door, on), force(door, person), houses: Map of open houses
// Files: interior-plan.js rooms, interior-fit.js furniture, interior-build.js geometry, interior-mat.js look, interior-job.js and interior-worker.js the worker.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { canEnter } from './plan.js';
import { GC, TILE, HALF, NT } from './data.js';
import { SURF } from './heightfield.js';
import { roomMesh, roomInstances, roomGeo, roomLight } from './interior-mat.js';
import { leaf } from './interior-build.js';
import { answer } from './interior-job.js';
import { siteOf } from './sites.js';

const OPEN = 26, SHUT = 45, MOST = 5, TRIS = 150000, SLICE = 2.6, PI = Math.PI, NOLOCK = new Set(['bar', 'hotel', 'station', 'gas', 'kiosk', 'hospital', 'garage']), SAFE = new Set(['school', 'kindergarten', 'church', 'university', 'hospital']);
const hash = (n) => { const q = Math.sin(n * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
const pin = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const p = P[i], q = P[j]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
const M4 = new THREE.Matrix4(), LG = new Map(), NAMES = { house: 'Private home', terrace: 'Private home', semi: 'Private home', cabin: 'Cabin', flats: 'Block of flats', office: 'Office', school: 'School', kindergarten: 'Kindergarten', church: 'Church', garage: 'Garage', shed: 'Shed', boathouse: 'Boathouse', barn: 'Barn', warehouse: 'Warehouse', industrial: 'Workshop', hotel: 'Hotel', sport: 'Sports hall' };
const KINDS = { bar: 'bar', bank: 'bank', garage: 'garage' };
/** Shape of a door leaf, shared by all houses: { main, glass }. */
const leafGeo = (t) => { let g = LG.get(t); if (!g) { const a = leaf(t); LG.set(t, g = { main: roomGeo(a.main), glass: a.glass ? roomGeo(a.glass) : null }); g.main.userData.shared = true; } return g; };

/** Ground that is cut away under open houses: a picture of 256 x 256 m around the player, repeated, and the class HOLE in the map of the ground. */
export const CUT = { tCut: { value: null }, uCut: { value: new THREE.Vector4(0, 0, 0, 0) } };
const CN = 512, CS = 0.5;

class House {
  constructor(I, h) {
    this.I = I; this.h = h; this.id = h.id; this.b = h.b; this.plan = h.plan; this.state = 0; this.keep = 0; this.parts = new Map(); this.want = new Set(); this.steps = []; this.doors = []; this.cols = []; this.floors = []; this.rooms = []; this.wait = []; this.unit = 0; this.lv = 0; this.inside = false; this.tris = 0; this.shellN = 0; this.holes = ''; this.group = new THREE.Group(); this.group.name = 'inside'; this.shell = null; this.cells = null; this.dead = false; this.d = 0; this.site = siteOf.get(this.id) || null;
  }
  /** From the frame of the plan to the world. */
  wx(u, v) { return this.ox + this.c * u - this.s * v; } wz(u, v) { return this.oz + this.s * u + this.c * v; }
  lu(x, z) { return (x - this.ox) * this.c + (z - this.oz) * this.s; } lv_(x, z) { return -(x - this.ox) * this.s + (z - this.oz) * this.c; }
  /** Answer to 'open': the rooms are known. */
  known(m) {
    this.L = m; this.th = m.th; this.c = Math.cos(m.th); this.s = Math.sin(m.th); const b = this.b; this.ox = b.x + m.o[0]; this.oz = b.z + m.o[1]; this.group.position.set(this.ox, b.y, this.oz); this.group.rotation.y = -m.th; this.group.updateMatrixWorld(); this.group.matrixAutoUpdate = false;
    this.outline = m.out.map(([u, v]) => [this.wx(u, v), this.wz(u, v)]); this.R = new Map(m.rooms.map((r) => [r.id, r])); this.state = 1; for (const U2 of m.units) U2.W = U2.P.map(([u, v]) => [this.wx(u, v), this.wz(u, v)]); this.pick(G.player?.x ?? b.x, G.player?.z ?? b.z);
  }
  /** Which stairway or row house is meant: the one the player is in, else the nearest door. */
  pick(x, z) { const N = this.L.units; if (N.length < 2) { this.unit = N[0].i; return; } let best = 1e9, k = this.unit; for (const q of N) { let d = q.door ? Math.hypot(this.wx(q.door.u, q.door.v) - x, this.wz(q.door.u, q.door.v) - z) : 50; if (pin(q.W, x, z)) d = -5; if (q.i === this.unit) d -= 1.5; if (d < best) { best = d; k = q.i; } } this.unit = k; }
  /** Parts that should exist now. */
  plan_() {
    const W = this.want; W.clear(); const { levels } = this.plan, top = levels.length - 1, u = this.unit, add = (lv, w) => { if (lv >= 0 && lv <= top && this.L.rooms.some((r) => r.lv === lv && !r.shut && r.core === (w === 'core') && (r.unit === u || this.L.kind === 'shop'))) W.add(lv + w + u); }; add(0, 'core'); add(0, 'rest'); if (this.inside) { const n = this.lv; add(n - 1, 'core'); add(n, 'core'); add(n + 1, 'core'); add(n, 'rest'); } if (this.keep && this.L.kind === 'home') for (let i = 0; i <= top; i++) { add(i, 'core'); add(i, 'rest'); }
  }
}

export class Interiors {
  constructor(world, scene, stream) {
    this.world = world; this.scene = scene; this.stream = stream; this.houses = new Map(); this.doors = []; this._t = 0; this._d = 0; this._near = []; this.busy = 0; this.stats = { open: 0, tris: 0, made: 0, ms: 0, worst: 0 }; this.lamp = [null, null]; this._lt = 0;
    try { this.worker = new Worker(new URL('./interior-worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = (e) => this._got(e.data); this.worker.onerror = (e) => { console.error('interior worker', e.message); this.worker = null; for (const H of [...this.houses.values()]) if (H.state < 2) this._close(H); }; } catch { this.worker = null; }
    const d = new Uint8Array(CN * CN), t = this.cut = new THREE.DataTexture(d, CN, CN, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; CUT.tCut.value = t; this._ground();
    this.use = { x: 0, y: -1e4, z: 0, r: 1.5, key: 'use', label: () => this._label(), act: (p) => this._act(p), when: () => !!this._door, prio: 0, h: 2.4 }; G.interact?.add?.(this.use);
    // inside a house whose floor lies under the lawn there is no lawn
    const ray = world.rayTerrain.bind(world); world.rayTerrain = (x, y, z, ...a) => (world.classAt(x, z) === GC.HOLE && this._in(x, y, z) ? -1 : ray(x, y, z, ...a));
    if (G.rooms) G.rooms.leave = (h) => { const H = this.houses.get(h.id); if (H) this._close(H, true); };
  }
  _in(x, y, z) { for (const H of this.houses.values()) if (H.state > 1 && y > H.b.y - 1.5 && y < H.b.y + H.plan.wh + 1 && pin(H.outline, x, z)) return H; return null; }
  /** The lawn is not drawn inside open houses. */
  _ground() { const m = G.ground?.mat; if (!m || m.userData.cut) return; m.userData.cut = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.uniforms.tCut = CUT.tCut; sh.uniforms.uCut = CUT.uCut; sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D tCut; uniform vec4 uCut;\nvoid main() {\n if ( uCut.w > .5 && max( abs( vSLWorld.x - uCut.x ), abs( vSLWorld.z - uCut.y ) ) < 120. && texture2D( tCut, vSLWorld.xz / 256. ).r > .5 ) discard;'); }; m.customProgramCacheKey = () => key + '-cut'; m.needsUpdate = true; }

  // ---- asking for houses -------------------------------------------------------------------------------------------------------------
  _send(m) { this.busy++; if (this.worker) this.worker.postMessage(m); else setTimeout(() => { let r = null; try { r = answer(m); } catch (e) { console.error('inside', m.id, e); this._got({ t: 'fault', id: m.id, of: m.t, text: String(e) }); return; } if (r) this._got(r.m); }, 0); }
  _start(h, keep = 0) { const H = new House(this, h); H.keep = keep; this.houses.set(h.id, H); const { b, ...p } = h.plan; this._send({ t: 'open', id: h.id, plan: { ...p, b: { x: b.x, y: b.y, z: b.z, id: b.id, seed: b.seed, v: b.v, rects: b.rects, roof: b.roof, pitch: b.pitch, wh: b.wh, fl: b.fl, cls: b.cls, front: b.front, dist: b.dist, units: b.units, name: b.name, i: b.i, no: b.no, street: b.street, site: b.site } } }); return H; }
  /** Opens a house and resolves with its room when everything is there. The tile must be loaded (G.city.ready). */
  async open(id, { keep = false } = {}) { let h = G.solid.house(id); if (!h && siteOf.has(id)) { const s = siteOf.get(id); if (s.x !== undefined) { await G.city.stream.ready(s.x, s.z, 60); G.solid.addAll(); h = G.solid.house(id); } } if (!h) { console.warn('interiors: no such house near', id); return null; } if (!canEnter(h.plan)) return null; let H = this.houses.get(id); if (!H) H = this._start(h); if (keep) H.keep++; H.fresh = performance.now(); if (H.state > 1 && !this._todo(H)) return H.rooms[0] || null; return new Promise((ok) => { H.wait.push(ok); }); }
  /** Lets a kept house close again. */
  release(id) { const H = this.houses.get(id); if (H && H.keep > 0) H.keep--; }
  _todo(H) { if (H.dead) return false; if (H.state < 2 || H.steps.length) return true; for (const k of H.want) if (!H.parts.get(k)?.done) return true; return H.shellAsked !== H.shellN; }
  /** Everything near a point at once, for the start and after travelling. */
  async ready(x, z) { if (this.off) return; this.scan(x, z, true); const t0 = performance.now(); while (performance.now() - t0 < 9000) { this._steps(50); let left = false; for (const H of this.houses.values()) if (this._todo(H)) left = true; if (!left) break; await new Promise((r) => setTimeout(r, 8)); } }

  // ---- answers of the worker -----------------------------------------------------------------------------------------------------------
  _got(m) {
    this.busy--; const H = this.houses.get(m.id); if (m.t === 'fault') { console.error('inside of', m.id, m.of, m.text.slice(0, 500)); if (H) { H.broken = true; this.bad = (this.bad || new Set()).add(m.id); this._close(H); } return; } if (!H || H.dead) return;
    if (m.t === 'open') { H.known(m); H.steps.push(() => this._ask(H)); }
    else if (m.t === 'part') { const P = H.parts.get(m.key); if (!P || !H.want.has(m.key)) { H.parts.delete(m.key); return; } this._part(H, P, m); }
    else if (m.t === 'shell') { if (m.n !== H.shellAsked) return; H.steps.push(() => { const s = G.houses.mesh(m.g, 1); s.position.set(H.b.x, H.b.y, H.b.z); s.updateMatrixWorld(); s.name = 'open house'; if (H.next) H.next.geometry.dispose(); H.next = s; H.shellN = m.n; if (H.state === 1) this._switch(H); else this._later(H); }); }
  }
  _ready(H) { for (const k of H.want) if (!H.parts.get(k)?.done) return false; return true; }
  _later(H) { if (this._ready(H)) this._skin(H); else H.steps.push(() => this._later(H));
  }
  /** Asks for the parts that are missing and drops the ones nobody needs. */
  _ask(H) {
    H.plan_(); for (const k of H.want) if (!H.parts.has(k)) { const lv = parseInt(k, 10), which = k.includes('core') ? 'core' : 'rest', unit = +k.slice(String(lv).length + 4); H.parts.set(k, { key: k, lv, which, unit, done: false, made: [], cols: [], doors: [], lamps: [], rooms: [], tris: 0 }); this._send({ t: 'part', id: H.id, key: k, lv, which, unit }); }
    this._shell(H);
  }
  /** The outside with holes for exactly the windows and doors of the rooms that exist. */
  _shell(H) { const W = H.want, holes = []; for (const r of H.L.rooms) if (!r.shut && W.has(r.lv + (r.core ? 'core' : 'rest') + (H.L.kind === 'shop' ? H.unit : r.unit))) holes.push(...r.holes); holes.sort((a, b) => a - b); const k = holes.join(); if (k === H.holes && H.shellAsked) { for (const [n, P] of [...H.parts]) if (!H.want.has(n)) this._drop(H, P); return; } H.holes = k; H.shellAsked = (H.shellAsked || 0) + 1; this._send({ t: 'shell', id: H.id, n: H.shellAsked, holes }); }
  _part(H, P, m) {
    const S = H.steps, scene = H.group, y = H.b.y; P.tris = m.tris; P.info = m.rooms;
    S.push(() => { if (P.gone) return; const g = roomMesh(m, 0); g.visible = false; g.matrixAutoUpdate = false; for (const o of g.children) { o.matrixAutoUpdate = false; } scene.add(g); g.updateMatrixWorld(true); P.mesh = g; });
    for (let i = 0; i < m.boxes.length; i += 60) S.push(() => { if (P.gone) return; for (const [u, q, v, yaw, hx, hy, hz, tag] of m.boxes.slice(i, i + 60)) P.cols.push(G.physics.addBox({ x: H.wx(u, v), y: y + q, z: H.wz(u, v), rot: yaw - H.th, hx, hy, hz, tag, data: H.h, thin: tag !== 'wall' })); });
    S.push(() => { if (P.gone) return; this._leaves(H, P, m.leaves); }); S.push(() => { if (P.gone) return; for (const [u, q, v, p, on, room] of m.lamps) P.lamps.push({ x: H.wx(u, v), y: y + q, z: H.wz(u, v), p, on, room }); P.done = true; this._swap(H); this._rooms(H); this._settle(H); });
  }
  /** New parts become visible together with the matching outside. */
  _swap(H) { for (const P of H.parts.values()) if (P.done && P.mesh && H.state > 1) P.mesh.visible = true; }
  _leaves(H, P, L) {
    const by = new Map(); for (const l of L) { let a = by.get(l.type); if (!a) by.set(l.type, a = []); for (let i = 0; i < l.n; i++) a.push([l, i]); }
    const made = new Map(); for (const [t, a] of by) { const g = leafGeo(t), m = roomInstances(g.main, a.length, 0), q = g.glass ? roomInstances(g.glass, a.length, 0, true) : null; for (const o of [m, q]) if (o) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 12 + H.b.v.reduce((r, p) => Math.max(r, Math.hypot(p[0], p[1])), 0)); o.frustumCulled = true; o.matrixAutoUpdate = false; H.group.add(o); o.updateMatrixWorld(true); P.made.push(o); } a.forEach(([l, i], n) => { const c = l.col, A = m.instanceColor.array; A[n * 3] = (c >> 16 & 255) / 255; A[n * 3 + 1] = (c >> 8 & 255) / 255; A[n * 3 + 2] = (c & 255) / 255; let D = made.get(l); if (!D) made.set(l, D = { ...l, inst: [], a: 0, to: 0, side: 1, hold: 0, moving: true }); D.inst.push([m, q, n, l.hinge[i]]); }); }
    for (const D of made.values()) { const l = D, d = H.L.doors[l.door], out = l.o !== 'in'; const door = Object.assign(D, { id: H.id + ':' + (l.door >= 0 ? l.door : 'b' + P.doors.length), house: H, part: P, kind: l.o === 'gate' ? 'gate' : l.o === 'in' ? 'inner' : l.o, x: H.wx(l.u, l.v), y: H.b.y + l.y, z: H.wz(l.u, l.v), nx: H.c * l.nu - H.s * l.nv, nz: H.s * l.nu + H.c * l.nv, tx: H.c * l.du - H.s * l.dv, tz: H.s * l.du + H.c * l.dv, out, main: !!d?.main, col3: null, open: 0 }); door.locked = this._locked(H, door, l); P.doors.push(door); this.doors.push(door); this._leaf(door, true); }
  }
  /** Closed doors by the hour: homes mostly at night, shops after closing time. Story houses are always open. */
  _locked(H, D, l) { if (l.locked) return true; if (H.site || H.keep) return false; if (!D.out) return false; const k = H.L.kind, q = hash(H.b.seed * 3 + (D.unit || 0) * 7 + (l.door || 0)), h = G.tod ?? 12, night = h < 6.5 || h > 22; if (D.o === 'balcony') return false; if (k === 'home') return night ? q < 0.7 : q < (D.main ? 0.12 : 0.3); if (k === 'garage' || k === 'shed' || k === 'boathouse') return q < 0.25; if (k === 'flats') return false; const s = H.L.rooms.find((r) => r.shop !== undefined)?.sells; if (NOLOCK.has(k) || NOLOCK.has(s)) return false; if (k === 'shop') return h < 7 || h > (s === 'grocery' ? 23 : s === 'restaurant' || s === 'fastfood' || s === 'cafe' ? 23.5 : 21); return night; }
  /** Puts the copies of a door where its angle says. */
  _leaf(D, first = false) {
    const a = D.a; for (const [m, q, n, h] of D.inst) { const [hu, hv, sg] = h; if (D.kind === 'gate') { const t = Math.min(1, D.a / 1.45); M4.makeBasis(new THREE.Vector3(D.w * D.du, 0, D.w * D.dv), new THREE.Vector3(D.nu * t * D.h * 0.98, D.h * Math.sqrt(Math.max(0.0004, 1 - t * t)), D.nv * t * D.h * 0.98), new THREE.Vector3(D.nu, 0, D.nv)); M4.setPosition(hu, D.y - D.house.b.y + D.h * t * 0.98, hv); } else { const c = Math.cos(a), s = Math.sin(a) * D.side, x = D.du * sg * c - D.nu * s, z = D.dv * sg * c - D.nv * s; M4.makeBasis(new THREE.Vector3(x * D.w, 0, z * D.w), new THREE.Vector3(0, D.h, 0), new THREE.Vector3(-z, 0, x)); M4.setPosition(hu, D.y - D.house.b.y, hv); } m.setMatrixAt(n, M4); m.instanceMatrix.needsUpdate = true; if (q) { q.setMatrixAt(n, M4); q.instanceMatrix.needsUpdate = true; } }
    D.open = Math.min(1, a / 1.4); const shut = a < 0.12; if (shut && !D.col3 && (first || D.moving)) D.col3 = G.physics.addBox({ x: D.x - 0, y: D.y + D.h / 2, z: D.z, rot: Math.atan2(D.nx, D.nz), hx: D.W / 2, hy: D.h / 2, hz: 0.05, tag: 'door', data: D }); else if (!shut && D.col3) { G.physics.remove(D.col3); D.col3 = null; }
  }

  // ---- the moment the drawn house becomes a real one ----------------------------------------------------------------------------------------
  _switch(H) {
    if (!this._ready(H)) { H.steps.push(() => this._switch(H)); return; } H.state = 2; this.scene.add(H.group); H.group.updateMatrixWorld(true); this._skin(H); G.houses.hide(H.id, true); const y = H.b.y, { levels } = H.plan; G.solid.open(H.h, false);
    for (const [u, q, v, yaw, hx, hy, hz, tag] of H.L.walls) H.cols.push(G.physics.addBox({ x: H.wx(u, v), y: y + q, z: H.wz(u, v), rot: yaw - H.th, hx, hy, hz, tag, data: H.h }));
    levels.forEach((l, i) => { const S = i ? H.L.stairs.map((s) => { const f = Math.min(0.5, 0.4 / levels[i - 1].h), a = s.ax ? 1 : 0, L = [...s.lane]; if (s.dir[a] > 0) L[a] += s.run * f; else L[a + 2] -= s.run * f; return L; }) : []; H.floors.push(this.world.addFloor(H.outline, y + l.y, { surface: H.L.kind === 'home' ? SURF.WOOD : SURF.FLOOR, data: H.h, hole: S.length ? (x, z) => { const u = H.lu(x, z), v = H.lv_(x, z); for (const q of S) if (u > q[0] && u < q[2] && v > q[1] && v < q[3]) return true; return false; } : null })); if (i < levels.length - 1) for (const s of H.L.stairs) { const [a, b] = [s.a, s.b]; H.floors.push(this.world.addRamp({ a: [H.wx(a[0], a[1]), y + l.y, H.wz(a[0], a[1])], b: [H.wx(b[0], b[1]), y + l.y + l.h, H.wz(b[0], b[1])], w: s.w, ext: 0.06, surface: SURF.WOOD, data: H.h })); } });
    // sills: the ground under a house is cut out up to its walls, and nobody may drop into the gap between the ground and the floor
    for (const d of H.L.doors) if (d.b < 0 && d.lv === 0) { const a = d.w / 2 + 0.2, at = (s, o) => [H.wx(d.u - d.iv * s + d.iu * o, d.v + d.iu * s + d.iv * o), H.wz(d.u - d.iv * s + d.iu * o, d.v + d.iu * s + d.iv * o)]; H.floors.push(this.world.addFloor([at(-a, -0.35), at(a, -0.35), at(a, 0.35), at(-a, 0.35)], y + levels[0].y, { surface: H.L.kind === 'home' ? SURF.WOOD : SURF.FLOOR, data: H.h })); }
    this._carve(H); this._porch(H); this._swap(H); this._rooms(H); this.stats.made++; this._settle(H); G.pipeline?.shadows && (G.pipeline.shadows.dirty = true);
  }
  _skin(H) { if (!H.next) return; if (H.shell) { this.scene.remove(H.shell); H.shell.geometry.dispose(); } H.shell = H.next; H.next = null; H.shell.matrixAutoUpdate = false; this.scene.add(H.shell); this._swap(H); for (const [k, P] of [...H.parts]) if (!H.want.has(k)) this._drop(H, P); }
  _settle(H) { if (H.state > 1 && H.wait.length && !this._todoSoon(H)) { const r = H.rooms[0] || null; for (const f of H.wait.splice(0)) f(r); } }
  _todoSoon(H) { for (const k of H.want) if (!H.parts.get(k)?.done) return true; return false; }
  _drop(H, P) { P.gone = true; H.parts.delete(P.key); if (P.mesh) { H.group.remove(P.mesh); for (const o of [...P.mesh.children]) { o.geometry.dispose(); o.removeFromParent(); } } for (const o of P.made) { o.removeFromParent(); o.dispose(); } for (const c of P.cols) G.physics.remove(c); for (const d of P.doors) { if (d.col3) G.physics.remove(d.col3); const i = this.doors.indexOf(d); if (i >= 0) this.doors.splice(i, 1); if (this._door === d) this._door = null; } P.doors.length = P.cols.length = P.lamps.length = 0; }
  /** Takes a house down again. The drawn one comes back. */
  _close(H, tile = false) {
    H.dead = true; this.houses.delete(H.id); if (H.state) this._send0({ t: 'drop', id: H.id }); for (const P of [...H.parts.values()]) this._drop(H, P); for (const r of H.rooms) G.rooms?.remove(r); H.rooms.length = 0; if (H.state > 1) { G.houses.hide(H.id, false); for (const c of H.cols) G.physics.remove(c); for (const f of H.floors) this.world.removePatch(f); if (!tile) G.solid.close(H.h); this._uncarve(H); this.scene.remove(H.group); } if (H.shell) { this.scene.remove(H.shell); H.shell.geometry.dispose(); } if (H.porch) { this.scene.remove(H.porch); H.porch.geometry.dispose(); } if (H.next) H.next.geometry.dispose(); H.steps.length = 0; for (const f of H.wait.splice(0)) f(null);
  }
  _send0(m) { if (this.worker) this.worker.postMessage(m); else answer(m); }

  // ---- ground under the house -------------------------------------------------------------------------------------------------------------
  _cells(H, cb) { const P = H.outline; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of P) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } for (const w of H.wells || []) for (const p of w) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } for (let j = Math.floor(b * 2) - 2; j <= Math.ceil(d * 2) + 2; j++) for (let i = Math.floor(a * 2) - 2; i <= Math.ceil(c * 2) + 2; i++) cb(i, j, (i + 0.5) / 2, (j + 0.5) / 2); }
  /** Distance to the outline, positive inside. */
  _depth(P, x, z) { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const p = P[j], q = P[i], ex = q[0] - p[0], ez = q[1] - p[1], g = Math.max(0, Math.min(1, ((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez || 1))); m = Math.min(m, Math.hypot(x - p[0] - ex * g, z - p[1] - ez * g)); } return pin(P, x, z) ? m : -m; }
  _carve(H) {
    this._wells(H); const W = this.world, y0 = H.b.y + H.plan.y0, big = H.plan.area > 2500; H.cells = []; const T = this.cut.image.data, H2 = NT * TILE / 2; let any = false; const all = [H.outline, ...(H.wells || [])]; if (!big) any = true; else for (const p of H.outline) if (W.baseAt(p[0], p[1]) > y0 - 0.05) any = true; if (!any) { H.cells = null; return; }
    this._cells(H, (i, j, x, z) => { let d = -9; for (const P of all) d = Math.max(d, this._depth(P, x, z) - (P === H.outline ? 0.04 : 0)); const v = Math.max(0, Math.min(255, Math.round(127.5 + d * 127.5))); if (v) { const k = ((j % CN) + CN) % CN * CN + ((i % CN) + CN) % CN; if (v > T[k]) T[k] = v; } if (d >= 0 && W.baseAt(x, z) > y0 - 0.6) { const tu = Math.floor((x + H2) / TILE), tv = Math.floor((z + H2) / TILE), m = W.maps[tv * NT + tu]; if (m) { const q = ((z + H2 - tv * TILE) * 2 | 0) * 512 + ((x + H2 - tu * TILE) * 2 | 0); if (m[q] !== GC.HOLE) { H.cells.push(m, q, m[q]); m[q] = GC.HOLE; } } } }); this.cut.needsUpdate = true; CUT.uCut.value.w = 1;
  }
  _uncarve(H) { if (!H.cells) return; const C = H.cells; for (let i = 0; i < C.length; i += 3) C[i][C[i + 1]] = C[i + 2]; H.cells = null; const T = this.cut.image.data; this._cells(H, (i, j) => { T[((j % CN) + CN) % CN * CN + ((i % CN) + CN) % CN] = 0; }); for (const O of this.houses.values()) if (O !== H && O.cells) this._cells(O, (i, j, x, z) => { let d = -9; for (const P of [O.outline, ...(O.wells || [])]) d = Math.max(d, this._depth(P, x, z)); const v = Math.max(0, Math.min(255, Math.round(127.5 + d * 127.5))), k = ((j % CN) + CN) % CN * CN + ((i % CN) + CN) % CN; if (v > T[k]) T[k] = v; }); this.cut.needsUpdate = true; if (![...this.houses.values()].some((q) => q.cells)) CUT.uCut.value.w = 0; }
  /** Doors whose floor lies clearly under the ground outside get a way down, others a way up. */
  _wells(H) {
    H.wells = []; H.ways = []; const W = this.world, y = H.b.y; for (const d of H.L.doors) { if (d.b >= 0 || d.lv) continue; const p = H.plan.edges[d.o[0]].opens[d.o[1]], hw = d.w / 2 + 0.3, X = this._door3(H, d), at = (o, s = 0) => [X.x + X.ox * o + X.tx * s, X.z + X.oz * o + X.tz * s], y0 = y + p.y, g = W.baseAt(...at(1.0)); if (g > y0 + 0.3) { let L = 1; for (; L < 6; L += 0.25) { const q = W.baseAt(...at(L)); if (q < y0 + 0.62 * (L - 0.7)) break; } H.wells.push([at(-0.1, -hw), at(L, -hw), at(L, hw), at(-0.1, hw)]); H.ways.push({ d, X, y0, L, hw, up: 1 }); } else if (g < y0 - 0.32) H.ways.push({ d, X, y0, L: 0, hw, up: -1 }); }
  }
  _door3(H, d) { const ox = -(H.c * d.iu - H.s * d.iv), oz = -(H.s * d.iu + H.c * d.iv); return { x: H.wx(d.u, d.v), z: H.wz(d.u, d.v), ox, oz, tx: -oz, tz: ox }; }
  /** Steps at the doors, up or down to the ground, with low walls where the ground is higher. */
  _porch(H) {
    const V = [], N = [], W = this.world, wall = 0x9d9a92; const box = (cx, cz, X, along, w, y0, y1) => { const [ax, az, tx, tz] = [X.ox * along / 2, X.oz * along / 2, X.tx * w / 2, X.tz * w / 2], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, t]) => [cx + ax * a + tx * t, cz + az * a + tz * t]); const quad = (a, b, y2, y3, n) => { V.push(a[0], y2, a[1], b[0], y2, b[1], b[0], y3, b[1], a[0], y2, a[1], b[0], y3, b[1], a[0], y3, a[1]); for (let i = 0; i < 6; i++) N.push(...n); }; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], nx = b[1] - a[1], nz = -(b[0] - a[0]), l = Math.hypot(nx, nz) || 1, m = [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cz], q = Math.sign(nx * m[0] + nz * m[1]) || 1; if (q > 0) quad(b, a, y0, y1, [nx / l, 0, nz / l]); else quad(a, b, y0, y1, [-nx / l, 0, -nz / l]); } for (const i of [[0, 1, 2], [0, 2, 3]]) { const [p, q, r] = i.map((k) => c[k]), cr = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); for (const k of cr < 0 ? [p, q, r] : [p, r, q]) { V.push(k[0], y1, k[1]); N.push(0, 1, 0); } } };
    for (const { X, y0, L, hw, up } of H.ways || []) { const at = (o, s = 0) => [X.x + X.ox * o + X.tx * s, X.z + X.oz * o + X.tz * s]; if (up > 0) { const g = W.baseAt(...at(L)), n = Math.max(2, Math.round((g - y0) / 0.17)), a = 0.7, run = Math.max(0.3, L - a), base = y0 - 0.5; box(...at(0.35), X, 0.72, hw * 2, base, y0 - 0.02); for (let i = 0; i < n; i++) box(...at(a + run * (i + 0.5) / n), X, run / n + 0.01, hw * 2, base, y0 + (g - y0) * (i + 1) / n - 0.02); for (const s of [-hw - 0.1, hw + 0.1]) { const k = 4; for (let i = 0; i < k; i++) { const o = L * (i + 0.5) / k; box(...at(o, s), X, L / k, 0.2, base, Math.max(W.baseAt(...at(o, s)), y0) + 0.12); const top = Math.max(W.baseAt(...at(o, s)), y0) + 0.12; if (top > y0 + (i + 0.5) / k * (g - y0) + 0.35) H.cols.push(G.physics.addBox({ x: at(o, s)[0], y: (base + top) / 2, z: at(o, s)[1], rot: Math.atan2(X.ox, X.oz), hx: 0.1, hy: (top - base) / 2, hz: L / k / 2, tag: 'wall', thin: true })); } } const p = at(a), q = at(L + 0.1), f = at(-0.15); H.floors.push(W.addRamp({ a: [f[0], y0 - 0.02, f[1]], b: [p[0], y0 - 0.02, p[1]], w: hw * 2, ext: 0.05, surface: SURF.PAVE }), W.addRamp({ a: [p[0], y0 - 0.02, p[1]], b: [q[0], g + 0.02, q[1]], w: hw * 2, ext: 0.12, surface: SURF.PAVE })); }
      else { let o = 1.15; const drop = y0 - W.baseAt(...at(1.3)); const steps = Math.max(1, Math.round(drop / 0.18)); let e = o + steps * 0.28; for (let k = 0; k < 4; k++) { const dr = y0 - W.baseAt(...at(e)); e = o + Math.max(1, Math.round(dr / 0.18)) * 0.28; if (e > 7) { e = 7; break; } } const g = W.baseAt(...at(e)), n = Math.max(1, Math.round((y0 - g) / 0.18)); if (y0 - g > 0.42 || H.plan.y0 <= 0.2) { box(...at(o / 2), X, o, hw * 2 + 0.1, Math.min(g, y0) - 0.7, y0 - 0.015); for (let i = 0; i < n - 1; i++) { const l = (e - o) / Math.max(1, n - 1); box(...at(o + l * (i + 0.5)), X, l + 0.01, hw * 2, g - 0.7, y0 - (y0 - g) * (i + 1) / n - 0.015); } } const a = at(-0.12), b = at(o), c = at(e); H.floors.push(W.addRamp({ a: [a[0], y0, a[1]], b: [b[0], y0 - 0.015, b[1]], w: hw * 2, ext: 0.02, surface: SURF.PAVE }), W.addRamp({ a: [b[0], y0 - 0.015, b[1]], b: [c[0], g, c[1]], w: hw * 2, ext: 0.05, surface: SURF.PAVE })); } }
    if (!V.length) return; const g = new THREE.BufferGeometry(), n = V.length / 3; for (let i = 0; i < n; i++) { V[i * 3] -= H.b.x; V[i * 3 + 1] -= H.b.y; V[i * 3 + 2] -= H.b.z; } g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); const nn = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nn[i * 4 + k] = N[i * 3 + k] * 32767; const uv = new Float32Array(n * 2), tex = new Uint8Array(n * 4), col = new Uint8Array(n * 4), ext = new Uint8Array(n * 4), bid = new Uint16Array(n).fill(65535), idx = new Uint32Array(n); for (let i = 0; i < n; i++) { const ny = N[i * 3 + 1]; uv[i * 2] = ny ? V[i * 3] : V[i * 3] + V[i * 3 + 2]; uv[i * 2 + 1] = 64 + (ny ? V[i * 3 + 2] : V[i * 3 + 1]); tex[i * 4] = 3; tex[i * 4 + 1] = 0; col[i * 4] = wall >> 16 & 255; col[i * 4 + 1] = wall >> 8 & 255; col[i * 4 + 2] = wall & 255; col[i * 4 + 3] = 255; idx[i] = i; } H.porch = G.houses.mesh({ pos: new Float32Array(V), nor: nn, uv, tex, col, ext, bid, idx }, 1); H.porch.position.set(H.b.x, H.b.y, H.b.z); H.porch.updateMatrixWorld(); H.porch.matrixAutoUpdate = false; H.porch.name = 'steps'; this.scene.add(H.porch); g.dispose();
  }

  // ---- rooms for everybody else --------------------------------------------------------------------------------------------------------------
  /** One entry in G.rooms per house, or per shop. Anchors grow when more storeys are built. */
  _rooms(H) {
    if (H.state < 2 || !G.rooms) return; const L = H.L, plan = H.plan, b = H.b, S = H.site, multi = L.units.length > 1 && L.kind === 'shop'; for (const q of L.units) {
      if (!multi && q.i !== H.unit) continue; const id = S ? S.id : 'b' + H.id + (multi && q.i ? ':' + q.i : ''); let r = H.rooms.find((o) => o.id === id && (multi || o._unit === q.i)); if (!r) {
        for (const o of [...H.rooms]) if (o.id === id) { G.rooms.remove(o); H.rooms.splice(H.rooms.indexOf(o), 1); } let P = multi ? q.P : L.units.length > 1 ? q.P : L.out, a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (const [u, v] of P) { a = Math.min(a, u); c = Math.min(c, v); d = Math.max(d, u); e = Math.max(e, v); } const sh = plan.shops[q.i], sells = L.rooms.find((o) => o.unit === q.i && o.shop !== undefined)?.sells || null, kind = S?.kind || (L.kind === 'shop' ? KINDS[sells] || 'shop' : L.kind === 'hotel' ? 'lobby' : L.kind === 'flats' ? 'home' : L.kind), h = multi ? plan.levels[0].h - 0.2 : plan.wh - plan.y0;
        r = { id, _unit: q.i, name: S?.name || sh?.n || G.places?.[b.name] || NAMES[b.cls] || 'House', kind, sells: S?.sells || sells, trade: sh?.kind || null, site: S ? S.id : undefined, public: L.kind !== 'home' && L.kind !== 'garage' && L.kind !== 'shed' && L.kind !== 'flats', building: H.id, x: H.wx((a + d) / 2, (c + e) / 2), y: b.y + plan.y0, z: H.wz((a + d) / 2, (c + e) / 2), rot: -L.th, w: d - a, d: e - c, h, outline: P.map(([u, v]) => [H.wx(u, v), H.wz(u, v)]), light: [0.36, 0.35, 0.33], night: [0.30, 0.25, 0.19], anchors: {}, house: H }; r.fill = 0; { let s = 0; const O = P; for (let i = 0; i < O.length; i++) { const p = O[i], w = O[(i + 1) % O.length]; s += p[0] * w[1] - w[0] * p[1]; } r.fill = Math.abs(s) / 2 / Math.max(1, (d - a) * (e - c)); }
        const D = q.door || L.units[0].door; if (D) { const at = (o) => ({ x: H.wx(D.u + D.iu * o, D.v + D.iv * o), y: b.y + plan.y0, z: H.wz(D.u + D.iu * o, D.v + D.iv * o) }), y = Math.atan2(D.iu, D.iv) - L.th; r.anchors.entry = { ...at(1.2), yaw: y, rot: y }; r.anchors.out = { ...at(-1.6), y: this.world.topAt(at(-1.6).x, at(-1.6).z, b.y + plan.y0 + 0.5), yaw: y + PI, rot: y + PI }; } const B = L.doors.find((o) => o.b < 0 && !o.main && o.kind !== 'gate' && o.a >= 0 && !(multi && o.unit !== q.i)); if (B) { const y = Math.atan2(B.iu, B.iv) - L.th; r.anchors.backdoor = { x: H.wx(B.u + B.iu, B.v + B.iv), y: b.y + plan.y0, z: H.wz(B.u + B.iu, B.v + B.iv), yaw: y, rot: y }; }
        H.rooms.push(r); this._anchors(H, r, multi, q.i); G.rooms.add(r);
      } else this._anchors(H, r, multi, q.i);
    }
  }
  _anchors(H, r, multi, unit) {
    const A = r.anchors, seen = r._got || (r._got = new Set()); for (const P of H.parts.values()) for (const q of P.info || []) { const k = P.key + q.id, R = H.R.get(q.id); if (seen.has(k) || !P.done || multi && R.shop !== undefined && R.shop !== unit || !multi && R.unit !== unit && H.L.units.length > 1) continue; seen.add(k); for (const n in q.anchors) { const f = (s) => { const yaw = s.yaw - H.th; return { x: H.wx(s.u, s.v), y: H.b.y + q.y + (s.y || 0), z: H.wz(s.u, s.v), yaw, rot: yaw, kind: s.kind, floor: H.b.y + q.y }; }, s = q.anchors[n]; if (Array.isArray(s)) { const L = A[n] || (A[n] = []); for (const o of s) if (L.length < 40) L.push(f(o)); } else A[n] ||= f(s); } }
    if (!A.alarm && A.till) A.alarm = A.till; r.list = r.list || []; if (A.till && !r.list.includes('till')) r.list.push('till'); if (A.safe && !r.list.includes('safe')) r.list.push('safe'); if (H.site && A.safe) A.vault ||= { ...A.safe };
    if (H.site?.kind === 'bank' && !A.backdoor) { let b = null; for (const R of H.L.rooms) if (R.lv === 0 && !R.shut && (R.use === 'back' || R.use === 'staff')) { let u = 0, v = 0; for (const p of R.P) { u += p[0] / R.P.length; v += p[1] / R.P.length; } if (!b || v > b.v) b = { u, v }; } if (b) A.backdoor = { x: H.wx(b.u, b.v), y: H.b.y + H.plan.y0, z: H.wz(b.u, b.v), yaw: -H.th, rot: -H.th }; } // no way out at the back of the bank: its last back room will do
  }

  // ---- doors ----------------------------------------------------------------------------------------------------------------------------------
  /** Nearest door of an open house. */
  nearestDoor(x, z, r = 4, out = null) { let b = null, m = r; for (const d of this.doors) { if (out !== null && d.out !== out) continue; const q = Math.hypot(d.x - x, d.z - z); if (q < m) { m = q; b = d; } } return b; }
  /** Opens a door away from somebody. */
  push(D, who = G.player) { if (D.locked) return false; const s = (who.x - D.x) * D.nx + (who.z - D.z) * D.nz; if (D.a < 0.05) D.side = s >= 0 ? 1 : -1; if (!D.to) G.audio?.play?.(D.kind === 'gate' ? 'metal_door' : 'door_open', { x: D.x, y: D.y + 1, z: D.z, vol: 0.55 }); D.to = 1.45; D.hold = 2.6; D.moving = true; return true; }
  lock(D, on = true) { D.locked = on; if (on) D.to = 0; D.moving = true; }
  force(D, who = G.player) { D.locked = false; D.broken = true; this.push(D, who); G.audio?.play?.('door_close', { x: D.x, y: D.y + 1, z: D.z, vol: 1 }); if (who.isPlayer || who === G.player) G.events.emit('crime', { kind: 'trespass', x: D.x, z: D.z, by: who, heat: 0.4, house: D.house.id }); }
  _safe(D) { return SAFE.has(D.house.plan.cls) || !!G.safe?.(D.x, D.z); }
  _label() { const D = this._door; if (!D) return ''; if (D.locked) return this._safe(D) || !D.out && D.kind !== 'inner' ? 'Locked' : 'Force the door'; return D.to ? 'Close' : D.kind === 'gate' ? 'Open the gate' : 'Open'; }
  _act(p) { const D = this._door; if (!D) return; if (D.locked) { if (this._safe(D)) { G.audio?.play?.('door_close', { x: D.x, y: D.y + 1, z: D.z, vol: 0.4 }); return; } this.force(D, p); return; } if (D.to) { D.to = 0; D.hold = 0; D.rest = 1.5; D.moving = true; } else this.push(D, p); }
  _doors(dt, slow) {
    const p = G.player; let best = null, m = 1.7; for (const D of this.doors) {
      if (slow && p) { const dx = p.x - D.x, dz = p.z - D.z, d = dx * dx + dz * dz; if (d < 9 && Math.abs(p.y - D.y) < 1.6) { const l = Math.sqrt(d); if (l < m) { m = l; best = D; } const n = dx * D.nx + dz * D.nz, t = Math.abs(dx * D.tx + dz * D.tz), I = p.foot?.in, wx = I ? I.x : 0, wz = I ? I.z : 0, to = -Math.sign(n) * (wx * D.nx + wz * D.nz); if (!D.locked && !D.to && !(D.rest > 0) && t < D.W / 2 + 0.15 && Math.abs(n) < 1.05 && to > 0.25 && p.mode === 'foot') this.push(D, p); if (l < D.w + 0.5) D.hold = Math.max(D.hold, 0.6); } if (D.to && G.physics.actorsNear) { let any = false; G.physics.actorsNear(D.x, D.z, D.w * 0.9, (a) => { if (a.type !== 'car' && Math.abs((a.y ?? D.y) - D.y) < 1.6) any = true; }); if (any) D.hold = Math.max(D.hold, 0.5); } else if (!D.locked && !D.to && D.out) G.physics.actorsNear?.(D.x, D.z, 0.75, (a) => { const w = a.ref || a.data || a; if (w !== p && w && w.mode === 'foot' && w.speed > 0.4 && Math.abs(w.y - D.y) < 1.4) this.push(D, w); }); }
      if (D.rest > 0) D.rest -= dt; if (D.to && (D.hold -= dt) <= 0) { D.to = 0; D.moving = true; } if (!D.moving) continue; const was = D.a, v = D.kind === 'gate' ? 2.2 : 5.5; D.a += (D.to - D.a) * (1 - Math.exp(-v * dt)); if (Math.abs(D.a - D.to) < 0.012) { D.a = D.to; if (!D.to && was > 0.012) G.audio?.play?.('door_close', { x: D.x, y: D.y + 1, z: D.z, vol: 0.4 }); this._leaf(D); D.moving = D.a > 0 && D.to === 0; } else this._leaf(D);
    }
    if (slow) { this._door = best; const u = this.use; if (best) { u.x = best.x; u.y = best.y; u.z = best.z; u.r = 1.7; u.hold = best.locked && !this._safe(best) ? 1.4 : 0; u.prio = -0.4; } else u.y = -1e4; }
  }

  // ---- every frame ------------------------------------------------------------------------------------------------------------------------------
  /** Which houses should be open around a point. now: without waiting for a quiet moment. */
  scan(x, z, now = false) {
    const p = G.player, N = this._near; N.length = 0; const f = G.camera, e = f.matrixWorld.elements, fast = !now && p && Math.hypot(p.vehicle?.vx ?? p.vx ?? 0, p.vehicle?.vz ?? p.vz ?? 0) > 11; let used = 0;
    for (const H of [...this.houses.values()]) { const inn = H.outline && p && pin(H.outline, p.x, p.z) && p.y > H.b.y - 2 && p.y < H.b.y + H.plan.wh + 0.2; H.d = inn ? -1 : this._gap(H.h, x, z); if (H.L) { const was = H.inside + ':' + H.lv + ':' + H.unit; H.inside = !!inn; if (inn) { const q = p.y - H.b.y + 0.9; let l = 0; H.plan.levels.forEach((v, i) => { if (q > v.y) l = i; }); H.lv = l; } else H.lv = 0; H.pick(p ? p.x : x, p ? p.z : z); if (was !== H.inside + ':' + H.lv + ':' + H.unit && H.state > 1) this._ask(H); } if (!H.keep && !inn && H.d > SHUT && !(H.fresh && performance.now() - H.fresh < 20000)) this._close(H); else if (H.keep || inn) used++; }
    if (fast) return; G.solid.near(x, z, 90, (h) => { if (h.d2 === undefined) h.ok = canEnter(h.plan); h.d2 = 0; if (!h.ok || this.bad?.has(h.id)) return; const d = this._gap(h, x, z); if (d > OPEN) return; const dx = h.b.x - f.position.x, dz = h.b.z - f.position.z, l = Math.hypot(dx, dz) || 1, look = (-e[8] * dx - e[10] * dz) / l; h.s_ = d - (look > 0.5 ? 6 : look > 0 ? 2 : 0) + (h.plan.cls === 'garage' || h.plan.cls === 'shed' ? 5 : 0) - (this.houses.has(h.id) ? 3 : 0) + (siteOf.has(h.id) ? -4 : 0); N.push(h); }); N.sort((a, b) => a.s_ - b.s_);
    let room = MOST - used, tris = 0; for (const H of this.houses.values()) if (H.keep || H.inside) tris += this._tris(H); const keep = new Set(); for (const h of N) { const H = this.houses.get(h.id); if (H?.keep || H?.inside) continue; if (room <= 0) break; if (tris > TRIS * 0.8 && h.s_ > -2) break; keep.add(h.id); room--; tris += H ? this._tris(H) || 26000 : 26000; }
    for (const H of [...this.houses.values()]) if (!H.keep && !H.inside && !keep.has(H.id) && H.d > 9 && !H.wait.length && this.houses.size > MOST) this._close(H);
    if (now || !this._making()) for (const h of N) if (keep.has(h.id) && !this.houses.has(h.id) && this.houses.size < MOST + 1) { this._start(h); if (!now) break; }
  }
  _tris(H) { let s = 0; for (const P of H.parts.values()) s += P.tris; H.tris = s; return s; }
  _making() { for (const H of this.houses.values()) if (H.state < 2) return true; return false; }
  /** Metres to the nearest outer door or wall of a house. */
  _gap(h, x, z) { const b = h.b, plan = h.plan; let m = 1e9; for (const d of plan.doors) { const e = plan.edges[d.e], q = Math.hypot(b.x + e.ax + e.tx * d.o.s - x, b.z + e.az + e.tz * d.o.s - z); if (q < m) m = q; } return m; }
  _steps(ms) { const t0 = performance.now(); let any = false; for (const H of this.houses.values()) while (H.steps.length) { const n = H.steps.length, s = H.steps.shift(); try { s(); } catch (e) { console.error('inside', H.id, e); this.bad = (this.bad || new Set()).add(H.id); this._close(H); break; } any = true; const w = performance.now() - t0; if (H.steps.length >= n) return any; if (w > ms) { this.stats.worst = Math.max(this.stats.worst, w); return any; } } return any; }
  _lamps(p) { // real lamps for people and shiny things in the room where the player is
    let H = null; for (const h of this.houses.values()) if (h.inside && h.state > 1) H = h; const L = []; if (H) for (const P of H.parts.values()) for (const l of P.lamps) { if (!l.on && U.uNight.value < 0.25 || Math.abs(l.y - p.y - 1.4) > 2.4) continue; l.d = Math.hypot(l.x - p.x, l.z - p.z); if (l.d < 7) L.push(l); } L.sort((a, b) => a.d - b.d); for (let i = 0; i < 2; i++) { const l = L[i], was = this.lamp[i]; if (was && was.l === l) continue; if (was) { was.r.free(); this.lamp[i] = null; } if (l) this.lamp[i] = { l, r: G.lights.request({ x: l.x, y: l.y - 0.1, z: l.z, color: 0xffd9a8, intensity: 2.2 * Math.min(1.6, l.p), range: 6.5, priority: 1.4 }) }; }
  }
  update(dt, x, z) {
    if (this.off) return; const t0 = performance.now(), p = G.player; roomLight(); CUT.uCut.value.x = G.camera.position.x; CUT.uCut.value.y = G.camera.position.z; if (p) { x = p.x; z = p.z; } this._t -= dt; if (this._t <= 0) { this._t = 0.2; this.scan(x, z); } this._steps(SLICE); this._d -= dt; const slow = this._d <= 0; if (slow) this._d = 0.08; this._doors(dt, slow); this._lt -= dt; if (this._lt <= 0 && p && G.lights) { this._lt = 0.35; this._lamps(p); }
    // the volume that lights a room must not darken the yard of a house with a corner: it counts only when the camera is inside
    const L = G.rooms?._l; if (L) for (let i = 0; i < 3 && i < L.length; i++) { const r = L[i]; if (r.house && r.fill < 0.96 && r._d >= 0) U.uIntCol.value[i].w = 0; } const ms = performance.now() - t0; this.stats.ms = this.stats.ms * 0.95 + ms * 0.05; if (ms > this.stats.worst) this.stats.worst = ms; this.stats.open = this.houses.size;
  }
}
