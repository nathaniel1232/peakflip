// The ferry terminal: the ferry at the east berth, the ramp that goes up when it leaves, Berit's booth, the barrier, the queue.
// The berth and the lane to it are on the map: the road ends at (-3185, -477), the sea begins five metres further on, four metres deep.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Kit } from '../../core/kit.js';
import { SURF } from '../../world/heightfield.js';
import { Thing, board, ground } from './props-b.js';
import { Ferry } from './props-b-ships.js';

const YAW = 0.42, L = { x: -3185, z: -477 }, F = [Math.sin(YAW), Math.cos(YAW)], LEFT = [Math.cos(YAW), -Math.sin(YAW)];
/** A place by the lane: v metres towards the sea from where the road ends, u metres to the left (east). */
export const lane = (v, u = 0, turn = 0) => ({ x: L.x + F[0] * v + LEFT[0] * u, z: L.z + F[1] * v + LEFT[1] * u, yaw: YAW + turn });
export const TERM = { ida: { x: -3238, z: -558, yaw: 1.2 }, roar: lane(-25, 3.4, -1.6), guard: { x: -3218, z: -530, yaw: 0.6 }, runup: { x: -3222, z: -559, yaw: YAW } };
/** End of the land ramp, and the gap to the ferry when it is on its way out. */
export const END = 5, HIGH = 4.1, GAP = 9;

export class Terminal {
  constructor(d) {
    this.d = d; const c = this._berth(1); this.ferry = new Ferry(d, c.x, c.z, YAW); this.ferry.build(); this.queue = [-30, -39.5, -49].map((v) => { const q = lane(v, -9.5); return { ...q, ...ground(q.x, q.z, YAW) }; });
    // the ramp: two halves of steel on a hinge
    const o = lane(-12), y = ground(o.x, o.z).y; this.base = y; this.span = new Thing(d, o.x, y, o.z, YAW); this.plate = new THREE.Group(); const k = new Kit(); k.box(9, 0.16, 17.2, { y: -0.08, z: 8.5, color: 0x565e62, mat: 'dull', r: 0.01 }); for (const s of [-1, 1]) k.box(0.22, 0.5, 17.2, { x: s * 4.4, y: 0.14, z: 8.5, color: 0xe0b04a, mat: 'satin' }); for (let i = 0; i < 16; i++) k.box(8.4, 0.02, 0.06, { y: 0.012, z: 0.8 + i * 1.04, color: 0x3d4448, r: 0 }); this.plate.add(k.build()); this.span.group.add(this.plate); const f = new Kit(); for (const s of [-1, 1]) f.box(0.5, 6.4, 0.5, { x: s * 5.3, y: 3.1, z: 14, color: 0xe9e4d6, mat: 'satin' }).box(0.7, 0.5, 0.7, { x: s * 5.3, y: 6.4, z: 14, color: 0x1f4a44, mat: 'satin' }); this.span.group.add(f.build()); for (const s of [-1, 1]) this.span.box(s * 5.3, 14, 3, 0.3, 3.2, 0.3); this.tilt(0.6);
    // the booth
    const b = lane(-62, 7.6, -Math.PI / 2 - 0.1), q = ground(b.x, b.z, b.yaw), B = this.booth = new Thing(d, q.x, q.y, q.z, q.yaw), K = new Kit(), W = 0xf2f1ec, D = 0x1f4a44; K.box(2.2, 0.12, 2, { y: 0.06, color: 0x6a6f72 }).box(2.2, 1.05, 0.08, { y: 0.62, z: 0.96, color: D, mat: 'satin' }).box(2.2, 2.3, 0.08, { y: 1.25, z: -0.96, color: W }).box(2.6, 0.14, 2.5, { y: 2.45, color: D, mat: 'satin' }).box(2.3, 0.05, 0.5, { y: 1.17, z: 1.0, color: 0x8d6a3f, mat: 'wood' }).box(0.35, 0.05, 0.05, { y: 2.35, z: 0.4, color: 0xfff0cf, mat: 'glow' }); for (const s of [-1, 1]) K.box(0.08, 2.3, 2, { x: s * 1.06, y: 1.25, color: W }); B.group.add(K.build()); const t = board(2.3, 0.5, [['Tickets', 0.5, '#f2f1ec']], { ground: '#1f4a44' }); t.position.set(0, 2.2, 1.27); B.group.add(t); const h = board(0.7, 0.9, [['Always', 0.13, '#1d2a33'], ['on time', 0.13, '#1d2a33'], ['since 1998', 0.1, '#a8322c']], { res: 256 }); h.position.set(-0.7, 0.62, 1.01); B.group.add(h); B.box(0, 0.96, 0.6, 1.1, 0.6, 0.06); B.box(0, -0.96, 1.2, 1.1, 1.2, 0.06); for (const s of [-1, 1]) B.box(s * 1.06, 0, 1.2, 0.06, 1.2, 1); if (G.lights?.request) { const l = G.lights.request({ x: q.x, y: q.y + 2.1, z: q.z, color: 0xffe2ae, intensity: 14, range: 9, priority: 3 }); if (l) B.lamps = [l]; }
    // barrier and its little box
    const a = lane(-14.5, 5.6, -Math.PI / 2), r = ground(a.x, a.z, a.yaw), A = this.arm = new Thing(d, r.x, r.y, r.z, r.yaw), P = new Kit(); P.box(0.34, 1.05, 0.34, { y: 0.52, color: 0xe0b04a, mat: 'satin' }).box(0.3, 0.36, 0.05, { y: 0.7, z: 0, x: 0.19, ry: Math.PI / 2, color: 0x3a3f42, mat: 'dull' }); A.group.add(P.build()); this.pole = new THREE.Group(); const Q = new Kit(); for (let i = 0; i < 9; i++) Q.box(0.07, 0.11, 1.04, { z: 0.7 + i * 1.02, color: i % 2 ? 0xf2f1ec : 0xb3261e, mat: 'satin', r: 0 }); this.pole.add(Q.build()); this.pole.position.y = 0.95; this.pole.rotation.x = -1.35; A.group.add(this.pole); A.box(0, 0, 0.5, 0.2, 0.5, 0.2); const x = lane(-15.6, 5.8, 0); this.box = { ...ground(x.x, x.z), rot: YAW }; const g = lane(-5, -6.4, 0); this.gangway = ground(g.x, g.z, YAW); this._gang(d);
  }
  /** Middle of the ferry when its stern plate is gap metres away from the end of the ramp. */
  _berth(gap) { return lane(END + gap + 70.2); }
  _gang(d) { const g = this.gangway, t = new Thing(d, g.x, g.y, g.z, YAW), k = new Kit(); for (const s of [-1, 1]) k.box(0.05, 1, 3, { x: s * 0.7, y: 0.6, z: 1, color: 0xd6d9dc, mat: 'metal' }); k.box(1.4, 0.06, 5, { y: 0.35, z: 2.4, rx: -0.1, color: 0x59626a, mat: 'dull' }); t.group.add(k.build()); const b = board(1.1, 0.4, [['On foot', 0.55, '#f2f1ec']], { ground: '#1f4a44', both: true }); b.position.set(0, 2.1, -0.2); b.rotation.y = Math.PI; t.group.add(b); for (const s of [-1, 1]) { const p = new Kit(); p.cyl(0.03, 0.03, 2.2, { x: s * 0.6, y: 1.1, z: -0.2, color: 0xb9bdc0, mat: 'metal', n: 8 }); t.group.add(p.build()); } }
  /** Lifts the end of the ramp to h metres above its foot. */
  tilt(h) { this.lift = h; this.plate.rotation.x = -Math.atan2(h, 17); const T = this.span; for (const p of T.patch) G.world.removePatch(p); T.patch.length = 0; T.ramp([0, 0, 0], [0, 17, h], 8.8, { surface: SURF.METAL }); }
  jam() { this.pole.rotation.x = 0; G.audio?.play?.('metal_door', { x: this.arm.x, y: this.arm.y + 1, z: this.arm.z }); for (let i = 0; i < 5; i++) G.after(i * 0.15, () => G.fx?.burst?.('spark', this.arm.x, this.arm.y + 0.9, this.arm.z, { n: 12 })); }
  beside(i) { const q = this.queue[i], s = lane([-30, -39.5, -49][i], -7.4, Math.PI / 2); return { ...ground(s.x, s.z), yaw: q.yaw + Math.PI / 2 }; }
  /** Everybody wants to be in the other lane at the same time. */
  cross(list) { list.forEach((c, i) => { if (!c.v) return; let t = 0; this.d.every((dt) => { t += dt; if (t > 2.6 + i * 0.7) { c.v.in.throttle = 0; c.v.in.hand = 1; c.v.in.horn = t % 3 < 0.4; return; } c.v.wake?.(); c.v.engineOn = true; c.v.in.hand = 0; c.v.in.throttle = 0.5; c.v.in.steer = i % 2 ? 1 : -0.9; }); }); }
  /** On its way: the ramp is up, and the ferry is gap metres off. Solid only when it stands still. */
  leaving(gap, solid) { const c = this._berth(gap); if (Math.abs(this.lift - (HIGH - this.base)) > 0.01) this.tilt(HIGH - this.base); this.pole.rotation.x = -1.35; this.ferry.churn = true; this.ferry.move(c.x, c.z, YAW, solid); }
}
