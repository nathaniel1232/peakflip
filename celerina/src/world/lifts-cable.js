// The big cabins: two of them on fixed ropes, one goes up while the other comes down. You walk in and out through the open doors,
// walk around inside while the valley sinks away, and leave through the door in mid-air if you insist.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Line, pose, child, lin, JACKETS } from './lifts-line.js';
import { CAB, pylon, pack } from './lifts-mesh.js';
import { Kit } from '../core/kit.js';
import { SURF } from './heightfield.js';
import { clamp, lerp, sat, smooth, hash2, damp } from '../core/math.js';

const PI = Math.PI, R = Math.random, W = [1, 1, 1], E = new Float32Array(16), F = new Float32Array(16), Q = {};

// ---- a room that moves -----------------------------------------------------------------------------------------------------
/** People stand in it by their own feet. x to the left, z ahead, floor = height of the floor. doors: [side, z, half width]. */
export class Cab {
  constructor(sys, line, i, { w, d, h, doors }) { Object.assign(this, { sys, line, i, lift: line.id, w, d, h, doors }); this.x = this.y = this.z = this.yaw = this.pitch = this.vx = this.vy = this.vz = this.floor = this.roof = 0; this.m = new Float32Array(16); this.fm = new Float32Array(16); this.door = 0; this.side = 1; this.crew = 0; this.riders = new Map(); this.solid = null; this.dock = null; this.fresh = true; }
  set(x, y, z, yaw, pitch, dt, floor) { const k = dt > 1e-5 && !this.fresh ? 1 / dt : 0; this.vx = (x - this.x) * k; this.vy = (y - this.y) * k; this.vz = (z - this.z) * k; if (Math.hypot(this.vx, this.vz) > 60) this.vx = this.vy = this.vz = 0; this.fresh = false; this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = pitch; pose(this.m, x, y, z, yaw, pitch); child(this.fm, this.m, 0, floor, 0); this.floor = this.fm[13]; this.roof = this.floor + this.h; }
  /** Point on the floor (u left, v ahead, up). */
  pt(u, v, up, out) { const m = this.fm; out.x = m[0] * u + m[4] * up + m[8] * v + m[12]; out.y = m[1] * u + m[5] * up + m[9] * v + m[13]; out.z = m[2] * u + m[6] * up + m[10] * v + m[14]; return out; }
  local(x, z, out) { const dx = x - this.fm[12], dz = z - this.fm[14], c = Math.cos(this.yaw), s = Math.sin(this.yaw); out.u = dx * c - dz * s; out.v = dx * s + dz * c; return out; }
  inside(p, e = 0.1) { this.local(p.x, p.z, Q); return Math.abs(Q.u) < this.w / 2 + e && Math.abs(Q.v) < this.d / 2 + e && Math.abs(p.y - this.floor) < 1; }
  /** Stands still at a platform: real walls, a real floor, the door on one side is open. */
  settle(end, side) {
    if (this.solid) return; this.dock = end; this.side = side; const { w, d, h } = this, c = Math.cos(this.yaw), s = Math.sin(this.yaw), cx = this.fm[12], cz = this.fm[14], y = this.floor, L = [], box = (u, v, hx, hz, y0 = 0, y1 = h) => { if (hx > 0.01 && hz > 0.01) L.push(G.physics.addBox({ x: cx + u * c + v * s, y: y + (y0 + y1) / 2, z: cz - u * s + v * c, rot: this.yaw, hx, hy: (y1 - y0) / 2, hz, tag: 'cabin' })); };
    for (const q of [-1, 1]) { box(0, q * d / 2, w / 2, 0.05); const D = this.doors.filter((o) => o[0] === q && q === side).sort((a, b) => a[1] - b[1]); let v = -d / 2; for (const o of D) { box(q * w / 2, (v + o[1] - o[2]) / 2, 0.05, (o[1] - o[2] - v) / 2); v = o[1] + o[2]; } box(q * w / 2, (v + d / 2) / 2, 0.05, (d / 2 - v) / 2); }
    this.gate = this.doors.filter((o) => o[0] === side); this.solid = { L, f: G.world.addPlatform({ x: cx, z: cz, rot: this.yaw, w, d, y, surface: SURF.WOOD }) }; this.shut = null;
  }
  /** The door as a wall while it is closed. */
  bar(on) { if (!this.solid || !!this.shut === on) return; if (on) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.shut = this.gate.map((o) => { const u = o[0] * this.w / 2, v = o[1]; return G.physics.addBox({ x: this.fm[12] + u * c + v * s, y: this.floor + 1, z: this.fm[14] - u * s + v * c, rot: this.yaw, hx: 0.05, hy: 1, hz: o[2], tag: 'cabin' }); }); } else { for (const b of this.shut) G.physics.remove(b); this.shut = null; } }
  leave() { if (!this.solid) return; this.bar(false); for (const b of this.solid.L) G.physics.remove(b); G.world.removePatch(this.solid.f); this.solid = null; this.dock = null; }

  // ---- riders ---------------------------------------------------------------------------------------------------------------------
  /** Takes somebody along from where they stand. */
  hold(p, st = 'ride', o = {}) { if (p.onSkis) p.toFoot(true); this.local(p.x, p.z, Q); const r = { p, cab: this, line: this.line, st, t: 0, k: 0, walk: true, u: clamp(Q.u, -this.w / 2 + 0.36, this.w / 2 - 0.36), v: clamp(Q.v, -this.d / 2 + 0.36, this.d / 2 - 0.36), up: this.dock !== 'b', yaw: p.yaw - this.yaw, sp: 0, ...o }; this.riders.set(p, r); this.sys.rides.set(p, r); p.inside = 1; if (p.mode !== 'lift') p.hold('lift', 'foot'); return r; }
  forget(r) { this.riders.delete(r.p); this.sys.rides.delete(r.p); r.p.inside = 0; }
  /** Back on their own feet, standing in the cabin or falling out of it. */
  free(r, out = false) { const p = r.p; this.forget(r); if (p.mode !== 'lift') return; p.toFoot(true); if (out) { p.foot.vx = this.vx + p.vx; p.foot.vy = this.vy; p.foot.vz = this.vz + p.vz; } }
  /** Position of everybody inside. */
  carryAll(dt) {
    for (const r of this.riders.values()) {
      const p = r.p; if (p.removed || p.dead || p.ko || p.mode !== 'lift') { this.forget(r); continue; } r.t += dt; if (r.st === 'in') { // three points: here, the door, a place inside
        const k = sat(r.t / r.dur); if (k < r.kd) { const e = k / r.kd; p.x = lerp(r.x0, r.dx, e); p.z = lerp(r.z0, r.dz, e); p.y = G.world.topAt(p.x, p.z, p.y + 0.35, 0.5); this._pose(p, Math.atan2(r.dx - r.x0, r.dz - r.z0), 1.5, dt); continue; } const e = (k - r.kd) / (1 - r.kd), u0 = this.side * this.w / 2; r.u = lerp(u0, r.tu, e); r.v = lerp(r.dv, r.tv, e); r.sp = e < 1 ? 1.4 : 0; r.yaw = Math.atan2(r.tu - u0, r.tv - r.dv); if (k >= 1) { r.st = 'ride'; r.sp = 0; } }
      for (const q of this.riders.values()) if (q !== r && q.st === 'ride' && r.st === 'ride') { const du = r.u - q.u, dv = r.v - q.v, l = Math.hypot(du, dv); if (l < 0.52 && l > 0.001) { const f = (0.52 - l) * (r.p.isPlayer ? 0.25 : 0.5); r.u += du / l * f; r.v += dv / l * f; } } r.u = clamp(r.u, -this.w / 2 + 0.34, this.w / 2 - 0.34); r.v = clamp(r.v, -this.d / 2 + 0.34, this.d / 2 - 0.34); this.pt(r.u, r.v, 0, Q); p.x = Q.x; p.y = Q.y; p.z = Q.z; r.k = this.line.progress?.(this, r) ?? 0; this._pose(p, this.yaw + r.yaw, r.sp, dt); }
  }
  _pose(p, yaw, v, dt) { p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, dt * 9); p.vx = this.vx; p.vy = this.vy; p.vz = this.vz; p.speed = 0; const c = p.char; if (c) { c.mode = 'foot'; c.foot.speed = v; c.foot.strafe = 0; c.foot.grounded = true; c.foot.vy = 0; } p._sync(dt); }
  /** The player walks around inside. */
  walk(r, I, dt) { const mx = I.moveX || 0, my = I.moveY || 0, l = Math.min(1, Math.hypot(mx, my)); if (l < 0.1) { r.sp = damp(r.sp, 0, 12, dt); return; } const y = G.cam.viewYaw, a = Math.atan2(Math.sin(y) * my - Math.cos(y) * mx, Math.cos(y) * my + Math.sin(y) * mx); r.sp = damp(r.sp, 1.7 * l, 9, dt); r.yaw = a - this.yaw; r.u += Math.sin(r.yaw) * r.sp * dt; r.v += Math.cos(r.yaw) * r.sp * dt; }
  /** Everybody who happens to stand inside when the doors have closed comes along. */
  gather() { if (!this.solid) return; const p = G.player; for (const q of [p, ...(G.ai?.people || [])]) if (q && q.able && (q.mode === 'foot' || q.mode === 'ski') && !this.riders.has(q) && this.inside(q)) this.hold(q); }
}

// ---- two that take turns ------------------------------------------------------------------------------------------------------------
/** Two vehicles on one line: while one stands at the bottom the other stands at the top. K: { a, b dock centres, stop, acc, shift } */
export class Shuttle extends Line {
  constructor(l, sys, K) {
    super(l, K.shift); this.sys = sys; this.K = K; this.big = true; this.sA = K.a; this.sB = this.L - K.b; this.D = this.sB - this.sA; const V = this.V = l.speed; this.ta = V / K.acc; this.T = this.D / V + this.ta; this.C = 2 * (this.T + K.stop); this.k = 1; this.halted = false; this.hidden = false; this.phase = -1; this.t = R() * this.C; this.live = false; this.acc = 0; this.reach = K.reach || 1800;
    this.veh = [0, 1].map((i) => ({ i, o: 0, s: 0, going: 0, door: 0, side: -1, crew: 0, seed: 0, let: false, got: false, pitch: 0, pv: 0, tw: 0, x: 0, y: 0, z: 0, rooms: [] })); for (const v of this.veh) { v.rooms = this.rooms(v); for (const c of v.rooms) c.veh = v; } this.cabs = this.veh.flatMap((v) => v.rooms);
  }
  /** Metres from the dock after t seconds of travel. */
  _go(t) { const a = this.ta, V = this.V, A = this.K.acc; t = clamp(t, 0, this.T); this.acc = 0; if (t < a) { this.acc = A; return 0.5 * A * t * t; } if (t > this.T - a) { this.acc = -A; const q = this.T - t; return this.D - 0.5 * A * q * q; } return 0.5 * V * a + V * (t - a); }
  /** [phase, seconds into it]. 0 dock (number 0 below), 1 number 0 goes up, 2 dock (number 0 above), 3 number 0 goes down */
  _phase(t) { const S = this.K.stop, T = this.T; return t < S ? [0, t] : t < S + T ? [1, t - S] : t < 2 * S + T ? [2, t - S - T] : [3, t - 2 * S - T]; }
  /** What stands at this end, or null while both are on the way. */
  docked(end) { const [p] = this._phase(this.t); return p & 1 ? null : this.veh[(p === 0) === (end === 'a') ? 0 : 1]; }
  /** Seconds until the next one opens its doors. */
  due() { const [p, q] = this._phase(this.t); return p & 1 ? (this.T - q + 1.5) / Math.max(0.05, this.k) : 0; }
  has(v, p) { for (const c of v.rooms) { const r = c.riders.get(p); if (r) return r; } return null; }
  get busy() { return this.cabs.some((c) => c.riders.size > 0); }
  progress(c, r) { const [p, q] = this._phase(this.t); return p & 1 ? sat(this._go(q) / this.D) : r.t > 6 ? 1 : 0; }

  update(dt, cam) {
    const S = this.K.stop, P = G.player, busy = this.busy, run = !this.halted && (this.sys.isOpen(this) || busy); this.k += clamp((run ? 1 : 0) - this.k, -dt * 0.3, dt * 0.3); this.live = !cam || busy || this.near(cam.x, cam.z, this._nq || (this._nq = {})).d < this.reach; let step = dt * this.k; const [p0, q0] = this._phase(this.t), mine = P && this.veh.find((v) => this.has(v, P)?.st === 'ride');
    if (this.sys.waiting === this && !mine && p0 & 1 && cam && this.veh.every((v) => Math.hypot(v.x - cam.x, v.z - cam.z) > 270)) step *= 6; // nobody sees how fast they are out there
    if (!(p0 & 1)) { if (mine && q0 > 2.4 && q0 < S - 2.6) step += Math.min(S - 2.6 - q0, dt * 12); if (!run && q0 > 3 && q0 < S - 2.6) step = 0; } this.t = (this.t + step) % this.C; const [p, q] = this._phase(this.t), sx = p & 1 ? this._go(q) : 0, acc = p & 1 ? this.acc * this.k : 0; if (p !== this.phase) { this._turn(p, cam); this.phase = p; } if (!this.live) return;
    const open = p & 1 ? 0 : smooth(0.8, 2.2, q) * (1 - smooth(S - 2.4, S - 1, q)), v0 = p & 1 ? Math.abs(this._go(q + 0.05) - sx) * 20 * this.k : 0; this.v = v0; if (p & 1) this._go(q);
    for (const v of this.veh) {
      v.going = p & 1 ? ((v.i === 0) === (p === 1) ? 1 : -1) : 0; v.s = p === 0 ? (v.i ? this.sB : this.sA) : p === 2 ? (v.i ? this.sA : this.sB) : v.going > 0 ? this.sA + sx : this.sB - sx; if (p & 1) for (const c of v.rooms) if (c.solid) c.leave(); this.place(v, dt, acc * v.going, p & 1 ? 1 : 0); v.door = open; for (const c of v.rooms) c.door = open;
      if (p & 1) v.let = v.got = false; else { const end = v.s < this.L / 2 ? 'a' : 'b', close = !cam || Math.hypot(v.x - cam.x, v.z - cam.z) < 110; if (close && q > 0.3) for (const c of v.rooms) { if (!c.solid) { c.settle(end, v.side); c.bar(true); } c.bar(open < 0.55); } if (open > 0.6 && !v.let) { v.let = true; this._arrived(v, end, cam); } if (q > S - 1.1 && !v.got) { v.got = true; for (const c of v.rooms) { c.dock = end; c.gather(); } if (this._close(v, cam)) G.audio?.play('lift_beep', { x: v.x, y: v.rooms[0].floor + 2, z: v.z, vol: 0.5 }); } }
      for (const c of v.rooms) c.carryAll(dt); }
  }
  _close(v, cam) { return !!cam && Math.hypot(v.x - cam.x, v.z - cam.z) < 60; }
  _turn(p, cam) { const h = G.tod, busy = h > 8 && h < 16.6 ? 1 : h > 6.5 && h < 19 ? 0.4 : 0; for (const v of this.veh) if (p & 1) { const near = this._close(v, cam) || this.has(v, G.player); v.crew = near ? 0 : Math.round(R() * busy * this.K.crew * ((v.i === 0) === (p === 1) ? 1 : 0.35)); v.seed = Math.floor(R() * 999); } } // simple passengers, only for those that leave far away
  /** Doors are open: everybody gets their own feet back. Close to the camera real people walk out. */
  _arrived(v, end, cam) {
    let i = 0; for (const c of v.rooms) for (const r of [...c.riders.values()]) { if (r.st === 'in') continue; const p = r.p; c.free(r); if (p.isPlayer) G.events.emit('lift', { who: p, id: this.id, up: end === 'b', state: 'off' }); else this._out(p, c, i++); } if (this._close(v, cam) && v.crew && G.ai && !G.ai.quiet && G.ai.people.length < 40) { const n = Math.min(3, v.crew); for (let k = 0; k < n; k++) { const c = v.rooms[k % v.rooms.length]; c.pt((k % 2 - 0.5) * 1.1, v.rooms.length > 1 ? 0 : (k - 1) * 1.1, 0, Q); const m = G.ai.spawn({ role: R() < 0.6 ? 'skier' : 'tourist', x: Q.x, z: Q.z, yaw: c.yaw + PI / 2 * c.side, skis: true }); if (m) { m.cat = 'ski'; m.place(Q.x, c.floor, Q.z, m.yaw); this._out(m, c, i++); } } } v.crew = 0;
  }
  _out(n, c, i = 0) { if (n.persist || !n.goTo) return; n.leaving = true; const d = c.side * (c.w / 2 + 1.6), e = c.veh.s < this.L / 2 ? -9 : 9; c.pt(d, (i % 3 - 1) * 0.5, 0, Q); const x = Q.x, z = Q.z; c.pt(d + c.side * 0.4, (i % 3 - 1) * 1.2 + e, 0, Q); const x2 = Q.x, z2 = Q.z; G.after(0.4 + i * 0.5, () => { if (n.able) n.goTo(x, z, { r: 0.5 }).then((ok) => ok && n.able && n.goTo(x2, z2, { r: 1.2 })); }); }

  // ---- getting on -------------------------------------------------------------------------------------------------------------------
  join(p, end) {
    const v = this.docked(end); if (!v || v.door < 0.6) return null; let c = null, best = 1e9; for (const o of v.rooms) { if (!o.solid || o.riders.size > 9 / v.rooms.length + 2) continue; o.pt(o.side * o.w / 2, o.gate[0][1], 0, Q); const d = Math.hypot(Q.x - p.x, Q.z - p.z) + o.riders.size * 0.8; if (d < best) { best = d; c = o; } } if (!c) return null; const n = c.riders.size, small = v.rooms.length > 1, tu = small ? [0.05, 0.35, -0.3, 0.4][n % 4] : c.side * [0.35, -0.5, 0.2, -0.3][n % 4], tv = small ? [-0.35, 0.45, 0.75, -0.8][n % 4] : [0.9, -1.1, -2.1, 2.1, 1.6][n % 5], dv = c.gate[0][1];
    c.pt(c.side * (c.w / 2 + 0.5), dv, 0, Q); const d1 = Math.hypot(Q.x - p.x, Q.z - p.z), d2 = 0.5 + Math.hypot(c.side * c.w / 2 - tu, tv - dv), dur = (d1 + d2) / 1.8; if (this.K.stop - 1.2 - this._phase(this.t)[1] < dur) return null; if (p.onSkis) p.toFoot(true); return c.hold(p, 'in', { x0: p.x, z0: p.z, dx: Q.x, dz: Q.z, dv, tu, tv, dur, kd: d1 / (d1 + d2), up: end === 'a' });
  }
  /** Puts the clock forward until one stands here with open doors. */
  call(end) { this.t = end === 'a' ? 2.4 : this.K.stop + this.T + 2.4; this.phase = this._phase(this.t)[0]; for (const v of this.veh) { v.crew = 0; v.pitch = v.pv = 0; for (const c of v.rooms) { c.leave(); c.fresh = true; } v.let = true; v.got = false; } this.update(1e-4, null); return this.docked(end); }
  /** Stands in the open door at that end at once. */
  arrive(p, up) { const v = this.call(up ? 'b' : 'a'), c = v.rooms[v.rooms.length >> 1], dv = c.gate[0][1], yaw = c.yaw + c.side * PI / 2; c.pt(c.side * (c.w / 2 - 0.5), dv, 0, Q); if (p.mode === 'ski') p.toFoot(true); p.mode = 'foot'; p.place(Q.x, c.floor, Q.z, yaw); p._gear?.(); if (p.char) p.char.mode = 'foot'; return c; }
  finish(r) { const p = r.p, up = r.up; r.cab.forget(r); this.arrive(p, up); G.events.emit('lift', { who: p, id: this.id, up, state: 'off' }); }
  carry(p, i = 0, seat = 0) { const c = typeof i === 'number' ? this.cabs[i] : i; if (p.onSkis) p.toFoot(true); c.pt((seat % 2 - 0.5) * 1.1, this.K.crew > 8 ? 0.4 : (seat - 1) * 0.9, 0, Q); p.x = Q.x; p.y = Q.y; p.z = Q.z; return c.hold(p, 'ride', { up: c.veh.going >= 0 }); }
  /** Out of the door while it moves. */
  jump(r) { const c = r.cab, p = r.p; c.pt(c.veh.side * (c.w / 2 + 0.75), c.doors[0][1], 0, Q); c.forget(r); p.toFoot(true); const yaw = c.yaw + c.veh.side * PI / 2; p.place(Q.x, Q.y, Q.z, yaw); p.foot.vx = c.vx + Math.sin(yaw) * 1.6; p.foot.vy = c.vy + 0.6; p.foot.vz = c.vz + Math.cos(yaw) * 1.6; p.foot.grounded = false; G.events.emit('lift', { who: p, id: this.id, up: r.up, state: 'jumped' }); }
}

// ---- cable car -------------------------------------------------------------------------------------------------------------------
/** a, b: where the middle of a cabin stands in the stations (metre of the line). shift: metres to the right at both ends. */
const DOCK = { nair: { a: -5, b: 6.5, stop: 15, acc: 0.55, crew: 8, reach: 2600 }, signal: { a: 2.5, b: -5, shift: [1.2, -1.7], stop: 13, acc: 0.55, crew: 8, reach: 2600 } }, TRACK = 2.4;
export class Cable extends Shuttle {
  constructor(l, sys) { super(l, sys, DOCK[l.id]); this.tint = lin(l.id === 'nair' ? 0xa8231d : 0x23557f); this.ends = { a: this._end(this.sA), b: this._end(this.sB) }; }
  rooms(v) { v.o = v.i ? TRACK : -TRACK; v.side = v.i ? -1 : 1; return [new Cab(this.sys, this, v.i, { w: CAB.w, d: CAB.d, h: CAB.h, doors: [[-1, 0, CAB.door], [1, 0, CAB.door]] })]; }
  _end(s) { const o = this.at(s, 0); return { x: o.x, z: o.z, y: this.y(s) + CAB.floor - 0.16, yaw: this.yaw }; }
  /** Hangs like a pendulum, with a jolt at every tower. */
  place(v, dt, a, moving) { const h = Math.min(dt, 0.05), c = v.rooms[0]; if (moving && this._tower(v)) v.pv += 0.014 * v.going + (R() - 0.5) * 0.01; v.pv += (-2.13 * (v.pitch - a / 9.81) - 0.45 * v.pv) * h; v.pitch += v.pv * h; if (!moving) { v.pitch *= Math.exp(-dt * 3); v.pv *= Math.exp(-dt * 3); } v.pitch = clamp(v.pitch, -0.12, 0.12); this.at(v.s, v.o, v); v.y = this.y(v.s); c.set(v.x, v.y, v.z, this.yaw, v.pitch, dt, CAB.floor); }
  _tower(v) { for (const t of this.P.towers) if (Math.abs(v.s - t[0]) < 2) { if (v.tw === t[0]) return false; v.tw = t[0]; if (this.has(v, G.player)) { G.cam?.addShake?.(0.25); G.audio?.play('thud', { x: v.x, y: v.y - 1, z: v.z, vol: 0.5, rate: 0.7 }); } return true; } if (v.tw && Math.abs(v.s - v.tw) > 5) v.tw = 0; return false; }

  draw(I, cam, fx, fz) {
    if (!this.live || this.hidden) return; for (const v of this.veh) { const c = v.rooms[0], dx = c.x - cam.x, dy = c.floor - cam.y, dz = c.z - cam.z, d = Math.hypot(dx, dy, dz); if (d > 2600 || (d > 60 && dx * fx + dz * fz < d * 0.25)) continue; const near = d < 130; (near ? I.cab : I.cabLo).put(c.m, this.tint); if (near) { I.cabGlass.put(c.m, W); for (const s of [-1, 1]) for (const h of [-1, 1]) { const on = s === v.side, o = on ? smooth(0.25, 1, v.door) * (CAB.door - 0.04) : 0, e = on ? smooth(0, 0.25, v.door) * 0.06 : 0; child(E, c.m, s * (CAB.w / 2 + e), 0, h > 0 ? o : -o, 0, h > 0 ? PI : 0); I.cabDoor.put(E, this.tint); } } if (v.crew && d < 520) for (let i = 0; i < v.crew; i++) { child(F, c.fm, (hash2(i, 1, v.seed) - 0.5) * 2.5, 0, ((i + 0.5) / v.crew - 0.5) * 5.6, 0, hash2(i, 2, v.seed) * 6.28); (d < 60 ? I.stand : I.standLo).put(F, JACKETS[Math.floor(hash2(i, 3, v.seed) * JACKETS.length)]); } }
  }
  /** Towers and platform rails. They never move. */
  statics(scene, mat, plain, W2) {
    for (const [s, g, y] of this.P.towers) { const h = y - g, b = 1.9 + h * 0.075, S = [[1, 1], [-1, 1], [-1, -1], [1, -1]], dip = S.map(([a, e]) => { const q = this.at(s + e * b, -a * b); return Math.max(0.6, g - W2.heightAt(q.x, q.z) + 0.6); }), m = new THREE.Mesh(pylon(h, TRACK, dip), mat), q = this.at(s, 0); m.position.set(q.x, g, q.z); m.rotation.y = this.yaw; m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; m.name = 'lift-pylon'; scene.add(m); for (const [a, e] of S) { const f = this.at(s + e * b, -a * b), t = this.at(s + e * b * 0.75, -a * b * 0.75); G.physics?.addCylinder({ x: f.x, z: f.z, y0: g - 3, y1: g + 2.5, r: 0.42, tag: 'pole' }); G.physics?.addCylinder({ x: t.x, z: t.z, y0: g + 2.5, y1: g + h * 0.4, r: 0.35, tag: 'pole' }); } G.physics?.addCylinder({ x: q.x, z: q.z, y0: g + h * 0.4, y1: y - 1, r: 1.7, tag: 'pole' }); }
    for (const end of ['a', 'b']) { const s = end === 'a' ? this.sA : this.sB, k = new Kit(), y0 = this.y(s) + CAB.floor - 0.16, o0 = this.at(s, 0); for (const side of [-1, 1]) for (const e of [-1, 1]) { const x = side * (TRACK + CAB.w / 2 + 0.22), z0 = e * 1.25, z1 = e * 3.3; for (const y of [0.55, 1.05]) k.pipe([[x, y, z0], [x, y, z1]], 0.024, { color: 0xe0a92e, mat: 'satin', n: 8, seg: 1 }); for (const z of [z0, (z0 + z1) / 2, z1]) k.cyl(0.026, 0.026, 1.05, { x, y: 0.525, z, color: 0xe0a92e, mat: 'satin', n: 8 }); const q = this.at(s + (z0 + z1) / 2, -x); G.physics?.addBox({ x: q.x, y: y0 + 0.55, z: q.z, rot: this.yaw, hx: 0.05, hy: 0.55, hz: 1.03, tag: 'fence', thin: true }); } k.box(0.1, 0.02, 8, { x: 0, y: 0.012, color: 0xe0a92e, mat: 'matte', r: 0 }); const m = new THREE.Mesh(pack(k), plain); m.position.set(o0.x, y0, o0.z); m.rotation.y = this.yaw; m.castShadow = m.receiveShadow = true; m.name = 'lift-dock'; scene.add(m); }
  }
  /** Ropes for the builder in lifts.js: [metres to the right, height above the running rope, radius]. */
  ropes() { const L = []; for (const o of [-TRACK, TRACK]) L.push([o - 0.24, 0, 0.026], [o + 0.24, 0, 0.026], [o, -0.24, 0.015]); return { L, s0: -13.5, s1: this.L + 13.5 }; }
}
