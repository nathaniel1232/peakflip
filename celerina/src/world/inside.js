// The inside of every house you can walk into: walls, furniture, doors, light, and the anchors that shops, jobs and missions use.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { buildRooms } from './rooms.js';
import { RoomKit } from './inside-kit.js';
import { furnish } from './inside-rooms.js';
import { kitMat } from '../core/kit.js';
import { SURF } from './heightfield.js';
import { damp, smooth } from '../core/math.js';

const NEAR = 75, tick = () => new Promise((r) => setTimeout(r, 0)), DOORC = { wood: 0x5a3820, glass: 0x34383a, grand: 0x4a2a16, plain: 0x8a8478, steel: 0x6a7276, gate: 0x4a6a60, lift: 0xb8924a, stairs: 0x5a6670 };
// soft light of the room itself, by kind
const AMB = { bar: [0.5, 0.4, 0.34], hut: [0.72, 0.6, 0.48], safehouse: [0.7, 0.58, 0.46], garage: [0.62, 0.66, 0.7], lobby: [0.8, 0.7, 0.56], service: [0.74, 0.74, 0.7], suite: [0.72, 0.62, 0.52], bank: [0.78, 0.74, 0.64], office: [0.86, 0.9, 0.92], shop: [0.86, 0.8, 0.7] };

/** A door leaf that swings open for whoever comes near, unless it is locked. */
class Door {
  constructor(o, ins) {
    Object.assign(this, o); this.k = 0; this.want = 0; this.dir = 1; this.lockd = !!o.locked; this.held = 0; const w = o.w - 0.06, h = o.h - 0.03, K = new RoomKit({ id: o.id, x: 0, y: 0, z: 0, rot: 0, w: 1, d: 1, h: 3 }, null, null), c = DOORC[o.kind] ?? 0x5a3820, two = o.w > 1.9 && o.kind !== 'gate'; this.leaves = []; const leaf = (lw, side) => { const k = new RoomKit(K.r, null, null), m = side * lw / 2; if (o.kind === 'glass') { k.box(0.08, h, 0.05, { x: m - lw / 2 + 0.04, y: h / 2, color: c, mat: 'dull' }).box(0.08, h, 0.05, { x: m + lw / 2 - 0.04, y: h / 2, color: c, mat: 'dull' }).box(lw, 0.1, 0.05, { x: m, y: 0.05, color: c, mat: 'dull' }).box(lw, 0.1, 0.05, { x: m, y: h - 0.05, color: c, mat: 'dull' }); } else { k.box(lw, h, 0.05, { x: m, y: h / 2, color: c, mat: o.kind === 'steel' ? 'dull' : 'wood' }); const n = o.kind === 'gate' ? 6 : 2; if (o.kind !== 'steel') for (let i = 0; i < n; i++) for (const z of [-0.03, 0.03]) k.box(lw - 0.24, h / n - 0.18, 0.02, { x: m, y: (i + 0.5) * h / n, z, color: new THREE.Color(c).multiplyScalar(1.35).getHex(), mat: 'wood' }); } for (const z of [-0.06, 0.06]) if (o.kind !== 'gate') k.cyl(0.013, 0.013, 0.14, { x: side * (lw - 0.1), y: 1.05, z, rx: PI2, n: 8, color: 0xc8a050, mat: 'metal' }); const g = k.build({ cast: false }), piv = new THREE.Group(); piv.add(g); piv.position.set(-side * w / 2, 0, 0); return { piv, side }; };
    this.g = new THREE.Group(); this.g.position.set(o.x, o.y + 0.01, o.z); this.g.rotation.y = o.rot; this.leaves = two ? [leaf(w / 2, 1), leaf(w / 2, -1)] : [leaf(w, 1)]; for (const l of this.leaves) this.g.add(l.piv); ins.group.add(this.g); if (this.lockd || o.closed || o.kind === 'lift') this._block(true); this._pose();
  }
  _block(on) { if (on && !this.box) this.box = G.physics?.addBox({ x: this.x, y: this.y + this.h / 2, z: this.z, rot: this.rot, hx: this.w / 2, hy: this.h / 2, hz: 0.09, tag: 'door' }); else if (!on && this.box) { G.physics.remove(this.box); this.box = null; } }
  get isOpen() { return this.k > 0.5; }
  open(k = 1) { this.held = k ? G.time + 9 : 0; this.lockd = false; this._block(false); this.want = k; }
  lock(on = true) { this.lockd = on; this._block(on); if (on) this.want = 0; }
  breakIn() { this.lock(false); this.open(1); G.audio?.play('thud', { x: this.x, y: this.y + 1, z: this.z }); }
  _pose() { const e = this.k * this.k * (3 - 2 * this.k); if (this.kind === 'gate') { this.g.children[0].position.y = e * (this.h - 0.25); return; } for (const l of this.leaves) l.piv.rotation.y = -l.side * this.dir * e * 1.72; }
  update(dt) {
    if (!this.closed && this.kind !== 'lift') { let near = this.held > G.time, r = this.kind === 'gate' ? 8 : 2.1; if (!this.lockd && !near) G.physics.actorsNear(this.x, this.z, r, (a) => { if (near || Math.abs(a.y - this.y) > 1.8 || (a.type !== 'char' && this.kind !== 'gate')) return; near = true; if (this.k < 0.05) { const s = (a.x - this.x) * Math.sin(this.rot) + (a.z - this.z) * Math.cos(this.rot); this.dir = s > 0 ? 1 : -1; } }); const was = this.want; this.want = near ? 1 : 0; if (this.want !== was) G.audio?.play(this.want ? 'door_open' : 'door_close', { x: this.x, y: this.y + 1, z: this.z, vol: 0.35 }); }
    const k = damp(this.k, this.want, this.kind === 'gate' ? 2.6 : 6, dt); if (Math.abs(k - this.k) > 0.0005) { this.k = k; this._pose(); }
  }
}
const PI2 = Math.PI / 2;

/** The round door of the bank. */
class Vault {
  constructor(r, ins) { const q = ins.at(r, 8, -3.1); this.q = q; this.k = 0; this.want = 0; this.sp = 1; const k = new RoomKit({ id: 'vault', x: 0, y: 0, z: 0, rot: 0, w: 1, d: 1, h: 3 }, null, null); k.cyl(1.12, 1.12, 0.3, { x: 1, y: 1.14, rx: PI2, n: 40, color: 0xb8bec0, mat: 'metal' }).cyl(0.86, 0.86, 0.36, { x: 1, y: 1.14, rx: PI2, n: 40, color: 0x8a9294, mat: 'metal' }).ring(0.34, 0.03, { x: 1, y: 1.14, z: 0.32, color: 0xd8b060, mat: 'metal', n: 30 }); for (let i = 0; i < 3; i++) k.box(0.66, 0.035, 0.035, { x: 1, y: 1.14, z: 0.32, rz: i * Math.PI / 3, color: 0xd8b060, mat: 'metal' }); for (let i = 0; i < 12; i++) k.cyl(0.05, 0.05, 0.1, { x: 1 + Math.cos(i * 0.5236) * 0.98, y: 1.14 + Math.sin(i * 0.5236) * 0.98, z: 0.17, rx: PI2, n: 10, color: 0x5a6264, mat: 'dull' }); this.p = new THREE.Group(); this.p.add(k.build({ cast: false })); const e = ins.at(r, 7, -3.0); this.p.position.set(e.x, e.y, e.z); this.p.rotation.y = this.r0 = r.rot; ins.group.add(this.p); this._block(true); }
  _block(on) { const q = this.q; if (on && !this.box) this.box = G.physics.addBox({ x: q.x, y: q.y + 1.2, z: q.z, rot: this.r0, hx: 1, hy: 1.2, hz: 0.2, tag: 'wall' }); else if (!on && this.box) { G.physics.remove(this.box); this.box = null; } }
  get isOpen() { return this.k > 0.6; }
  open(sec = 3) { this.want = 1; this.sp = 1 / Math.max(0.3, sec); }
  close() { this.want = 0; this._block(true); }
  update(dt) { if (this.k === this.want) return; this.k = this.want > this.k ? Math.min(1, this.k + dt * this.sp) : Math.max(0, this.k - dt * this.sp); this.p.rotation.y = this.r0 - this.k * this.k * (3 - 2 * this.k) * 1.9; if (this.k > 0.55) this._block(false); }
}

export class Inside {
  constructor(world, scene, town) { this.world = world; this.town = town; this.group = new THREE.Group(); this.group.name = 'inside'; scene.add(this.group); this.doors = []; this.by = {}; this.shown = new Map(); this.dim = {}; this.lights = []; this.lit = null; this.t = 0; this.items = []; }
  at(r, u, v) { const c = Math.cos(r.rot), s = Math.sin(r.rot); return { x: r.x + u * c + v * s, y: r.y, z: r.z - u * s + v * c }; }
  async build(progress = () => {}) {
    const R = this.town.rooms = buildRooms(), list = Object.values(R); let i = 0; for (const r of list) {
      const k = new RoomKit(r, this.world, G.physics); try { const a = furnish(k); this._common(r, k, a); r.anchors = a; } catch (e) { console.error('room', r.id, e); } const g = k.finish({ fill: r.kind === 'bar' ? 0.3 : 0.45 }); g.name = 'room-' + r.id; g.visible = false; r.group = g; r.lampList = k.lamps; this.group.add(g); this._ground(r); this._doors(r); progress(++i / list.length); await tick();
    }
    kitMat('glow').emissive.set(0xffd9a4); this.vault = R.bank ? new Vault(R.bank, this) : null; const d = this.doors.filter((q) => !q.closed && q.kind !== 'lift' && q.kind !== 'stairs' && !q.inner && !q.wing); for (const q of d) this.town.doors.push({ id: q.id, name: q.name, x: q.x + Math.sin(q.rot) * 1.6, y: q.y, z: q.z + Math.cos(q.rot) * 1.6, rot: q.rot, kind: q.kind, landmark: q.landmark, room: q.room, locked: q.locked });
  }
  _common(r, k, a) { const f = r.doors.find((d) => d.side === 'front') || r.doors[0], q = { front: [f.at, r.d / 2, 0], back: [f.at, -r.d / 2, Math.PI], left: [r.w / 2, f.at, PI2], right: [-r.w / 2, f.at, -PI2] }[f.side], s = Math.sin(q[2]), c = Math.cos(q[2]); a.entry ||= k.at(q[0] - s * 1.3, q[1] - c * 1.3, q[2] + Math.PI); a.out ||= k.at(q[0] + s * 1.7, q[1] + c * 1.7, q[2]); }
  /** The floor, and a sill under every doorway so that nobody falls between the house and the street. */
  _ground(r) { this.world.addPlatform({ x: r.x, z: r.z, rot: r.rot, w: r.w + 0.1, d: r.d + 0.1, y: r.y, surface: SURF.FLOOR, data: { room: r.id } }); for (const e of r.doorList) if (!e.closed && e.kind !== 'lift' && e.kind !== 'stairs') { const s = Math.sin(e.rot), c = Math.cos(e.rot); this.world.addPlatform({ x: e.x + s * 0.25, z: e.z + c * 0.25, rot: e.rot, w: e.w, d: 0.8, y: r.y, surface: SURF.FLOOR, data: { room: r.id } }); } if (r.balcony) { const b = this.at(r, r.balcony.at, r.d / 2 + r.balcony.d / 2 + 0.3); this.world.addPlatform({ x: b.x, z: b.z, rot: r.rot, w: r.balcony.w, d: r.balcony.d + 0.6, y: r.y, surface: SURF.FLOOR }); } }
  _doors(r) {
    const add = (o) => { const d = new Door(o, this); this.doors.push(d); this.by[o.id] = d; (r.leaves ||= []).push(d); return d; }; for (const e of r.doorList) { const way = e.kind === 'lift' || e.kind === 'stairs'; add({ ...e, x: e.x + Math.sin(e.rot) * (e.closed || way ? 0.02 : 0.2), z: e.z + Math.cos(e.rot) * (e.closed || way ? 0.02 : 0.2), closed: e.closed || way, wing: !!e.to && !way }); if (way) this._way(r, e); } for (const e of r.anchors.inner || []) { const q = this.at(r, e.u, e.v); add({ ...e, x: q.x, y: q.y, z: q.z, rot: r.rot + e.yaw, room: r.id, landmark: r.landmark, inner: true }); }
  }
  /** Lifts and stairs: a short fade and you stand at the other end. */
  _way(r, e) { G.after(0.1, () => { G.interact?.add({ x: e.x - Math.sin(e.rot) * 0.7, y: e.y + 1, z: e.z - Math.cos(e.rot) * 0.7, r: 1.5, key: 'use', prio: 5, label: e.kind === 'lift' ? 'Take the lift' : 'Take the stairs', when: () => G.player.mode === 'foot', act: async (p) => { const T = this.town.rooms[e.to], b = T?.doorList.find((q) => q.kind === e.kind && q.to === r.id) || T?.doorList.find((q) => q.kind === e.kind); if (!b || this.going) return; this.going = true; G.audio?.play(e.kind === 'lift' ? 'lift_beep' : 'door_open', { vol: 0.5 }); await G.fade(1, 0.3); const x = b.x - Math.sin(b.rot) * 1.2, z = b.z - Math.cos(b.rot) * 1.2, yaw = b.rot + Math.PI, put = (o, s) => { o.place(x + Math.cos(yaw) * s, b.y, z - Math.sin(yaw) * s, yaw); o.foot?.reset?.(o.x, o.z, yaw, b.y); }; put(p, 0); const n = G.leads?.partner; if (n && !n.removed && n.distTo(p) < 60 && !n.scripted) put(n, 0.8); G.cam.yaw = yaw; G.cam.cut(); await new Promise((q) => setTimeout(q, 120)); await G.fade(0, 0.35); this.going = false; } }); }); }

  // ---- used by missions and robberies ---------------------------------------------------------------------------------------------
  door(id) { return this.by[id] || null; }
  lamp(id, k) { this.dim[id] = k; }
  setPiece(id, name, on) { (this.pieces ||= {})[id + ':' + name] = on; }
  /** The glass of the show cases. Gives back where the loot lies. */
  smash(id) { const r = this.town.rooms[id], q = r?.anchors?.display; if (!q) return []; return [-0.45, 0, 0.45, 0.9].map((s) => ({ x: q.x + Math.cos(q.rot) * s, y: q.y, z: q.z - Math.sin(q.rot) * s })); }

  update(dt) {
    const p = G.player, c = G.camera?.position; if (!p || !c) return; const R = this.town.rooms; if ((this.t -= dt) <= 0) {
      this.t = 0.25; const L = this._l || (this._l = []); L.length = 0; for (const id in R) { const r = R[id], d = Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z) - Math.max(r.w, r.d) / 2, on = d < NEAR; if (r.group && r.group.visible !== on) r.group.visible = on; for (const l of r.leaves || []) if (l.g.visible !== on) l.g.visible = on; if (on) { r.dist = G.inside === id ? -1 : d; L.push(r); } } L.sort((a, b) => a.dist - b.dist); const day = 1 - (U.uNight.value || 0);
      for (let i = 0; i < 3; i++) { const r = L[i], M = U.uIntMat.value[i], K = U.uIntCol.value[i]; if (!r) { K.set(0, 0, 0, 0); continue; } const a = AMB[r.kind] || AMB.shop, k = this.dim[r.id] ?? 1, e = 0.965, win = day * (r.windows?.length ? 0.35 : 0.1), g = 2.4; M.makeRotationY(-r.rot).multiply(T.makeTranslation(-r.x, -(r.y + r.h / 2 - 0.05), -r.z)).premultiply(S.makeScale(e / (r.w / 2 + 0.14), e / (r.h / 2 + 0.12), e / (r.d / 2 + 0.14))); K.set((a[0] + win * 0.9) * g * k, (a[1] + win) * g * k, (a[2] + win * 1.15) * g * k, 1); }
      const now = L[0] && L[0].dist < 9 ? L[0].id : null; if (now !== this.lit) { this.lit = now; for (const l of this.lights) l.free(); this.lights = []; if (now) for (const l of [...R[now].lampList].sort((a, b) => sum(b) - sum(a)).slice(0, 3)) { const q = this.at(R[now], l.u, l.v), m = sum(l); this.lights.push(G.lights.request({ x: q.x, y: q.y + l.y, z: q.z, color: new THREE.Color(l.c[0] / m, l.c[1] / m, l.c[2] / m).getHex(), intensity: 9 * Math.min(2.4, m), range: 13, priority: 2 })); this.lights[this.lights.length - 1].k0 = 9 * Math.min(2.4, m); } }
      if (this.lit) for (const l of this.lights) l.intensity = l.k0 * (this.dim[this.lit] ?? 1);
    }
    if (this.lit === 'vollgas') { const h = (G.time * 0.13) % 1; this.lights.forEach((l, i) => { if (i < 2) l.col.setHSL((h + i * 0.4) % 1, 0.8, 0.6); }); }
    for (const d of this.doors) if (Math.abs(d.x - p.x) + Math.abs(d.z - p.z) < 60 || d.want !== d.k) d.update(dt); this.vault?.update(dt);
  }
}
const T = new THREE.Matrix4(), S = new THREE.Matrix4(), sum = (l) => Math.max(l.c[0], l.c[1], l.c[2]); void smooth;
