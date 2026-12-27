// The funicular in two sections: through the hill behind the village to Chantarella, then over a long bridge up to Corviglia.
// A car is four level rooms on one sloping frame, so it steps up by itself where the track gets steep. Two cars per section pass each other half way.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Cab, Shuttle } from './lifts-cable.js';
import { pose, child, lin, JACKETS } from './lifts-line.js';
import { COMP, pack } from './lifts-mesh.js';
import { Kit } from '../core/kit.js';
import { SURF } from './heightfield.js';
import { clamp, lerp, smooth, hash2 } from '../core/math.js';

const PI = Math.PI, W = [1, 1, 1], E = new Float32Array(16), F = new Float32Array(16), B = new Float32Array(16), Q = {};
const SET = { funi1: { a: -9, b: -4.2, stop: 13, acc: 0.65, crew: 14, reach: 1500, tube: [1.2, 50] }, funi2: { a: -7.2, b: 8.3, stop: 13, acc: 0.65, crew: 14, reach: 1500 } };
const LOOP = 1.55, DECK = 0.18, THICK = 0.72, STEP = 0.36;

export class Funi extends Shuttle {
  constructor(l, sys) { super(l, sys, SET[l.id]); this.tint = lin(0xa8231d); this.ends = { a: this._end(this.sA), b: this._end(this.sB) }; this.tube = this.K.tube || null; }
  rooms(v) { v.side = -1; return [0, 1, 2, 3].map((j) => { const c = new Cab(this.sys, this, v.i * 4 + j, { w: COMP.w, d: COMP.d, h: COMP.h, doors: [[-1, 0, 0.62]] }); c.ds = (j - 1.5) * COMP.gap; return c; }); }
  _end(s) { const o = this.at(s, 0); return { x: o.x, z: o.z, y: this.y(s) - 0.06, yaw: this.yaw }; }
  /** Top of the rail. */
  y(s) { const Y = this.P.y, t = clamp((s - this.P.s0) / 2, 0, Y.length - 1.001), i = t | 0; return Y[i] + (Y[i + 1] - Y[i]) * (t - i); }
  /** 0 on the single track, 1 where two tracks lie side by side. */
  wide(s) { const m = (this.sA + this.sB) / 2; return smooth(m - 44, m - 27, s) * (1 - smooth(m + 27, m + 44, s)); }
  place(v, dt) {
    const o = (v.i ? 1 : -1) * LOOP * this.wide(v.s); this.at(v.s, o, v); v.y = this.y(v.s); for (const c of v.rooms) { const s = v.s + c.ds, q = (v.i ? 1 : -1) * LOOP * this.wide(s), y0 = this.y(s - 1.6), y1 = this.y(s + 1.6), g = Math.abs(y1 - y0) / 3.2; this.at(s, q, Q); const x = Q.x, z = Q.z; c.set(x, this.y(s) + COMP.up + g * 1.6, z, this.yaw, 0, dt, 0); c.slope = g; } if (dt > 0 && this.v > 1 && this.has(v, G.player)) G.cam?.addShake?.(0.004);
  }

  draw(I, cam, fx, fz) {
    if (!this.live || this.hidden) return; for (const v of this.veh) { const dx = v.x - cam.x, dy = v.y - cam.y, dz = v.z - cam.z, d = Math.hypot(dx, dy, dz); if (d > 1500 || (d > 60 && dx * fx + dz * fz < d * 0.25)) continue; const near = d < 95, h = COMP.gap * 1.6, a = this.y(v.s - h), b = this.y(v.s + h); if (near) { pose(B, v.x, (a + b) / 2 - 0.02, v.z, this.yaw, -Math.atan2(b - a, 2 * h)); I.bogie.put(B, W); }
      for (const c of v.rooms) { (near ? I.comp : I.compLo).put(c.m, this.tint); if (near) { I.compGlass.put(c.m, W); for (const e of [-1, 1]) { child(E, c.m, -COMP.w / 2 - 0.05 * smooth(0, 0.25, v.door), 0, e * (0.31 + 0.58 * smooth(0.25, 1, v.door))); I.compDoor.put(E, this.tint); } } }
      if (v.crew && d < 420) for (let i = 0; i < v.crew; i++) { const c = v.rooms[i % 4]; child(F, c.m, (hash2(i, 1, v.seed) - 0.5) * 1.6, 0, (hash2(i, 4, v.seed) - 0.5) * 2.1, 0, hash2(i, 2, v.seed) * 6.28); (d < 45 ? I.stand : I.standLo).put(F, JACKETS[Math.floor(hash2(i, 3, v.seed) * JACKETS.length)]); } }
  }

  // ---- track ----------------------------------------------------------------------------------------------------------------------------
  statics(scene, mat, plain, world, wire) {
    const L = this.L, s0 = -15.5, s1 = L + (this.id === 'funi1' ? 11 : 1.5), T = this.tube, inTube = (s) => T && s > T[0] - 0.5 && s < T[1] + 0.5, gnd = (s, w = 1.2) => { let m = 1e9; for (const o of [-w, 0, w]) { const q = this.at(s, o, Q); m = Math.min(m, world.heightAt(q.x, q.z)); } return m; }, top = (s, w = 1.2) => { let m = -1e9; for (const o of [-w, 0, w]) { const q = this.at(s, o, Q); m = Math.max(m, world.heightAt(q.x, q.z)); } return m; }, onRoad = (s) => this.P.roads.some(([a, b]) => s > a - 1.6 && s < b + 1.6);
    const flat = (s) => s < 5 || s > L - 5; // in the halls the rails lie in the floor
    for (let c0 = s0; c0 < s1 - 0.1; c0 += 48) {
      const c1 = Math.min(s1, c0 + 48), k = new Kit(), o0 = this.at((c0 + c1) / 2, 0, {}), y0 = this.y((c0 + c1) / 2), P = [], N = [], C = [], quad = (a, b, c, d, n) => { for (const p of [a, b, c, a, c, d]) { P.push(p[0], p[1] - y0, p[2]); N.push(n[0], n[1], n[2]); C.push(0.46, 0.44, 0.4); } }, mid = (c0 + c1) / 2, V = (s, x, y) => [x, y, s - mid];
      const n = Math.max(1, Math.round((c1 - c0) / 2)); for (let i = 0; i < n; i++) { const a = lerp(c0, c1, i / n), b = lerp(c0, c1, (i + 1) / n); if (flat((a + b) / 2)) continue; const wa = 1.25 + LOOP * this.wide(a), wb = 1.25 + LOOP * this.wide(b), ya = this.y(a) - DECK, yb = this.y(b) - DECK, over = Math.min(ya - gnd(a), yb - gnd(b)), wall = over < 1.9 && !onRoad((a + b) / 2), ba = wall ? Math.min(ya - THICK, gnd(a) - 0.8) : ya - THICK, bb = wall ? Math.min(yb - THICK, gnd(b) - 0.8) : yb - THICK, g = (yb - ya) / (b - a), l = Math.hypot(1, g);
        quad(V(a, -wa, ya), V(b, -wb, yb), V(b, wb, yb), V(a, wa, ya), [0, 1 / l, -g / l]); quad(V(a, wa, ba), V(b, wb, bb), V(b, -wb, bb), V(a, -wa, ba), [0, -1 / l, g / l]); quad(V(a, wa, ba), V(a, wa, ya), V(b, wb, yb), V(b, wb, bb), [1, 0, 0]); quad(V(b, -wb, bb), V(b, -wb, yb), V(a, -wa, ya), V(a, -wa, ba), [-1, 0, 0]); quad(V(a, -wa, ba), V(a, -wa, ya), V(a, wa, ya), V(a, wa, ba), [0, 0, -1]); quad(V(b, wb, bb), V(b, wb, yb), V(b, -wb, yb), V(b, -wb, bb), [0, 0, 1]);
        const q = this.at((a + b) / 2, 0, Q); if (wall && !inTube((a + b) / 2)) G.physics?.addBox({ x: q.x, y: (Math.min(ba, bb) + Math.max(ya, yb)) / 2 - 0.1, z: q.z, rot: this.yaw, hx: wa, hy: (Math.max(ya, yb) - Math.min(ba, bb)) / 2, hz: (b - a) / 2, tag: 'wall' }); }
      if (P.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); k.geo(g, { keepColor: true, mat: 'matte' }); }
      // rails, sleepers and rollers for one track or two
      const beam = (a, b, x0, x1, ya, yb, w, h, color, m) => { const l = Math.hypot(b - a, yb - ya, x1 - x0); k.geo(new THREE.BoxGeometry(w, h, l + 0.02), { x: (x0 + x1) / 2, y: (ya + yb) / 2 - y0, z: (a + b) / 2 - mid, rx: -Math.atan2(yb - ya, b - a), ry: Math.atan2(x1 - x0, b - a), order: 'YXZ', color, mat: m }); };
      for (const sd of [-1, 1]) { const off = (s) => sd * LOOP * this.wide(s); for (let i = 0; i < n; i++) { const a = lerp(c0, c1, i / n), b = lerp(c0, c1, (i + 1) / n), double = this.wide((a + b) / 2) > 0.004; if (sd > 0 && !double) continue; for (const r of [-0.6, 0.6]) beam(a, b, -(off(a) + r), -(off(b) + r), this.y(a) - 0.075, this.y(b) - 0.075, 0.065, 0.15, 0x6d665f, 'dull'); if (!flat((a + b) / 2)) for (const e of [0.25, 0.75]) { const s = lerp(a, b, e), g = (this.y(b) - this.y(a)) / (b - a); k.geo(new THREE.BoxGeometry(1.7, 0.1, 0.24), { x: -off(s), y: this.y(s) - 0.16 - y0, z: s - mid, rx: -Math.atan(g), color: 0x5e5348, mat: 'wood' }); } if (i % 4 === 1 && !flat((a + b) / 2)) k.cyl(0.09, 0.09, 0.34, { x: -off(a), y: this.y(a) - 0.03 - y0, z: a - mid, rz: PI / 2, color: 0x3a4046, mat: 'dull', n: 10 }); } }
      const m = new THREE.Mesh(pack(k), inTube(mid) ? plain : mat); m.position.set(o0.x, y0, o0.z); m.rotation.y = this.yaw; m.scale.x = 1; m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; m.name = 'funi-track'; scene.add(m);
    }
    this._piers(scene, mat, world, gnd, top, onRoad); this._rails(wire, gnd); this._docks(scene, plain); if (T) this._gallery(scene, mat, plain, T);
    for (let s = 8; s < L - 8; s += 4) { if (inTube(s)) continue; const e = Math.min(L - 8, s + 4), a = this.at(s, 0, {}), b = this.at(e, 0, {}); world.addRamp({ a: [a.x, this.y(s) - DECK + 0.06, a.z], b: [b.x, this.y(e) - DECK + 0.06, b.z], w: 2.4 + 2 * LOOP * this.wide((s + e) / 2), surface: SURF.ROAD }); }
  }
  /** Legs of the bridge, wrapped in mats where people ski close by. */
  _piers(scene, mat, world, gnd, top, onRoad) {
    const L = this.L, T = this.tube, list = []; let last = -99; for (let s = 9; s < L - 9; s += 1) { if (T && s < T[1] + 4) continue; const over = this.y(s) - DECK - THICK - top(s); if (over < 1.1 || s - last < 14.5 || onRoad(s)) continue; list.push(s); last = s; } for (let i = 0; i < list.length; i += 6) { const k = new Kit(), at = list[Math.min(list.length - 1, i + 2)], o0 = this.at(at, 0, {}), y0 = this.y(at); for (const s of list.slice(i, i + 6)) { const y1 = this.y(s) - DECK - THICK + 0.05, g = gnd(s, 1.6), h = y1 - g, z = s - at, w = 1.2 + LOOP * 1.4 * this.wide(s), q = this.at(s, 0, {}), slope = (this.y(s + 1) - this.y(s - 1)) / 2; k.box(w, h + 1.4, 0.85, { y: g - 1.4 + (h + 1.4) / 2 - y0, z, color: 0xb0aba1, r: 0.05 }).box(w + 0.9, 0.34, 1.3, { y: y1 - 0.16 - y0, z, rx: -Math.atan(slope), color: 0xa7a298, r: 0.05 }).box(w + 0.7, 0.9, 1.5, { y: g - 0.2 - y0, z, color: 0xa7a298, r: 0.08 }); G.physics?.addBox({ x: q.x, y: g + h / 2, z: q.z, rot: this.yaw, hx: w / 2, hy: h / 2 + 0.5, hz: 0.45, tag: 'wall' }); if (G.pisteNear?.(q.x, q.z, 16) && h > 1.6) for (const e of [-1, 1]) k.box(w + 0.3, 1.8, 0.24, { y: g + 1.15 - y0, z: z + e * 0.55, color: e > 0 ? 0xd9641e : 0xcf5c1a, mat: 'cloth', r: 0.09, seg: 2 }); }
      const m = new THREE.Mesh(pack(k), mat); m.position.set(o0.x, y0, o0.z); m.rotation.y = this.yaw; m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; m.name = 'funi-piers'; scene.add(m); }
  }
  /** Handrail beside the emergency steps, and the haul rope between the rails. */
  _rails(wire, gnd) {
    if (!wire) return; const L = this.L, T = this.tube, P = (s, o, h) => { const q = this.at(s, o, {}); return [q.x, this.y(s) + h, q.z]; }; for (let s = T ? T[1] + 1 : 9; s < L - 11; s += 4) { const e = Math.min(L - 11, s + 4), a = -1.18 - LOOP * this.wide(s), b = -1.18 - LOOP * this.wide(e); if (this.y(s) - gnd(s) < 1.2) continue; wire(P(s, a, -DECK), P(s, a, 0.86), 0.02, 0, 0x5a6167); wire(P(s, a, 0.86), P(e, b, 0.86), 0.018, 0, 0x5a6167); wire(P(s, a, 0.4), P(e, b, 0.4), 0.012, 0, 0x5a6167); }
    for (let s = 6; s < L - 6; s += 8) wire(P(s, -LOOP * this.wide(s) * 1, 0.05), P(Math.min(L - 6, s + 8), -LOOP * this.wide(Math.min(L - 6, s + 8)), 0.05), 0.016, 0, 0x2a2622);
  }
  /** Low wooden platform along the open side. */
  _docks(scene, plain) {
    for (const s of [this.sA, this.sB]) { const k = new Kit(), o0 = this.at(s, 0, {}), y0 = this.y(s) - 0.06, x = -(COMP.w / 2 + 0.95), len = COMP.gap * 4 + 0.6, h = 0.3; k.box(1.7, 0.07, len, { x, y: h - 0.035, color: 0x9a7650, mat: 'wood', r: 0.01 }).box(1.6, h - 0.07, len - 0.1, { x, y: (h - 0.07) / 2, color: 0x4a3b2c, mat: 'wood', r: 0 }).box(0.12, 0.012, len, { x: x + 0.72, y: h + 0.003, color: 0xe0a92e, r: 0 }); for (let i = 1; i < 34; i++) k.box(1.7, 0.004, 0.02, { x, y: h + 0.001, z: (i / 34 - 0.5) * len, color: 0x5a4430, mat: 'wood', r: 0 });
      const m = new THREE.Mesh(pack(k), plain); m.position.set(o0.x, y0, o0.z); m.rotation.y = this.yaw; m.receiveShadow = m.castShadow = true; m.name = 'funi-dock'; scene.add(m); const q = this.at(s, -x, {}); G.world.addPlatform({ x: q.x, z: q.z, rot: this.yaw, w: 1.7, d: len, y: y0 + h, surface: SURF.WOOD }); }
  }
  /** The first fifty metres: a concrete tube through the hill that turns into a gallery with windows. */
  _gallery(scene, mat, plain, [a, b]) {
    const n = 25, inside = new Kit(), shell = new Kit(), mid = (a + b) / 2, o0 = this.at(mid, 0, {}), y0 = this.y(mid), W1 = 1.95, W2 = 2.35, H = 5, quad = (k, L, nrm, c) => { const g = new THREE.BufferGeometry(), P = [], N = [], C = []; for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...L[i]); N.push(...nrm); C.push(...c); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); k.geo(g, { keepColor: true, mat: 'matte' }); }, V = (s, x, h) => [x, this.y(s) + h - y0, s - mid], IN = [0.36, 0.34, 0.31], OUT = [0.46, 0.44, 0.4];
    for (let i = 0; i < n; i++) { const s = lerp(a, b, i / n), e = lerp(a, b, (i + 1) / n), open = s > 31 && i < n - 1 && i % 2 === 0; quad(inside, [V(s, -W1, -0.3), V(e, -W1, -0.3), V(e, W1, -0.3), V(s, W1, -0.3)], [0, 1, 0], IN); quad(inside, [V(s, W1, H), V(e, W1, H), V(e, -W1, H), V(s, -W1, H)], [0, -1, 0], IN); for (const q of [-1, 1]) { const w = (y1, y2) => { const L = [V(s, q * W1, y1), V(s, q * W1, y2), V(e, q * W1, y2), V(e, q * W1, y1)], M = [V(s, q * W2, y1), V(e, q * W2, y1), V(e, q * W2, y2), V(s, q * W2, y2)]; quad(inside, q < 0 ? L : [...L].reverse(), [-q, 0, 0], IN); quad(shell, q < 0 ? M : [...M].reverse(), [q, 0, 0], OUT); }; if (open) { w(-0.6, 1.3); w(4.1, H + 0.4); for (const [z, d] of [[s, 1], [e, -1]]) { const L = [V(z, q * W1, 1.3), V(z, q * W2, 1.3), V(z, q * W2, 4.1), V(z, q * W1, 4.1)]; quad(shell, q * d > 0 ? L : [...L].reverse(), [0, 0, d], OUT); } quad(shell, q > 0 ? [V(s, W2, 1.3), V(s, W1, 1.3), V(e, W1, 1.3), V(e, W2, 1.3)] : [V(e, -W2, 1.3), V(e, -W1, 1.3), V(s, -W1, 1.3), V(s, -W2, 1.3)], [0, 1, 0], OUT); } else w(-0.6, H + 0.4); }
      quad(shell, [V(s, -W2 - 0.25, H + 0.42), V(e, -W2 - 0.25, H + 0.42), V(e, W2 + 0.25, H + 0.42), V(s, W2 + 0.25, H + 0.42)], [0, 1, 0], OUT); for (const q of [-1, 1]) quad(shell, q > 0 ? [V(s, W2 + 0.25, H), V(s, W2 + 0.25, H + 0.42), V(e, W2 + 0.25, H + 0.42), V(e, W2 + 0.25, H)] : [V(e, -W2 - 0.25, H), V(e, -W2 - 0.25, H + 0.42), V(s, -W2 - 0.25, H + 0.42), V(s, -W2 - 0.25, H)], [q, 0, 0], OUT); if (i % 3 === 1) inside.box(0.12, 0.1, 1, { x: -W1 + 0.1, y: this.y((s + e) / 2) + 3.6 - y0, z: (s + e) / 2 - mid, rx: -Math.atan((this.y(e) - this.y(s)) / (e - s)), color: 0xffe0a8, mat: 'glow' }); }
    // frame at the upper mouth
    for (const q of [-1, 1]) shell.box(0.5, H + 1.4, 0.5, { x: q * (W1 + 0.27), y: this.y(b) + H / 2 - 0.3 - y0, z: b - mid, color: 0xb5afa4, r: 0.04 }); shell.box(2 * W2 + 0.9, 0.55, 0.6, { y: this.y(b) + H + 0.2 - y0, z: b - mid, color: 0xb5afa4, r: 0.04 }); for (const [k, m] of [[inside, plain], [shell, mat]]) { const o = new THREE.Mesh(pack(k), m); o.position.set(o0.x, y0, o0.z); o.rotation.y = this.yaw; o.castShadow = o.receiveShadow = true; o.updateMatrix(); o.matrixAutoUpdate = false; o.name = 'funi-tube'; scene.add(o); }
    this.hole = { x: this.ax, z: this.az, tx: this.tx, tz: this.tz, s0: a + 0.6, s1: b - 0.4, w: W1 + 0.2 }; for (const [s, hz] of [[b + 0.2, 0.2]]) { const q = this.at(s, 0, {}); G.physics?.addBox({ x: q.x, y: this.y(s) + 1.2, z: q.z, rot: this.yaw, hx: W1, hy: 1.6, hz, tag: 'fence', thin: true }); } for (let s = 19; s < b - 1; s += 5) { const q = this.at(s + 2.5, 0, {}); G.physics?.addBox({ x: q.x, y: this.y(s + 2.5) + 2.3, z: q.z, rot: this.yaw, hx: W2, hy: 3.1, hz: 2.5, tag: 'wall' }); } const q = this.at(a + 6, 0, {}); G.physics?.addBox({ x: q.x, y: this.y(a + 6) + 1.5, z: q.z, rot: this.yaw, hx: W1, hy: 2, hz: 0.2, tag: 'wall' });
  }
}
void STEP;
