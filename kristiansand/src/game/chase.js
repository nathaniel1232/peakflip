// Driving and boating after somebody, away from somebody, or against somebody: simple steering that every car and boat understands,
// ways through the city and over the water, racers who follow them, and packs of pursuers.
import { G } from '../core/G.js';
import { route } from '../world/roads.js';
import { clamp, wrapAngle } from '../core/math.js';

const hyp = Math.hypot, R = Math.random, at2 = Math.atan2;
/** Head for a point at a wanted speed. gain: how hard it steers. */
export function steerTo(c, x, z, want, gain = 2.1) { const e = wrapAngle(at2(x - c.x, z - c.z) - c.yaw), k = c.in, dv = want - c.speed; k.steer = clamp(-e * gain, -1, 1); k.throttle = clamp(dv * 0.4 + 0.25, 0, 1); k.brake = dv < -2 ? clamp(-dv * 0.2, 0, 1) : 0; k.hand = 0; return e; }
/** Stands still and stays there. */
export function hold(c) { const k = c.in; k.throttle = 0; k.steer = 0; k.brake = c.speed > 0.6 ? 1 : 0; k.hand = 1; }

// ---- a way through the world ------------------------------------------------------------------------------------------------------
/** Smooth line through points [x, z], every step metres. For the sea, where there are no roads. */
export function spline(P, step = 5) {
  const o = [], n = P.length; for (let i = 0; i < n - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)], m = Math.max(1, Math.round(hyp(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < m; k++) { const t = k / m, u = t * t, w = u * t, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * w); o.push([f(0), 0, f(1)]); } } o.push([P[n - 1][0], 0, P[n - 1][1]]); return o;
}
export class Track {
  /** pts: [[x, y, z], ...], as route() gives them. */
  constructor(pts) { const p = pts.filter((q, i) => !i || hyp(q[0] - pts[i - 1][0], q[2] - pts[i - 1][2]) > 0.05), n = this.n = p.length; this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); this.s = new Float32Array(n); for (let i = 0; i < n; i++) { this.x[i] = p[i][0]; this.y[i] = p[i][1]; this.z[i] = p[i][2]; if (i) this.s[i] = this.s[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); } this.len = this.s[n - 1]; this._a = {}; this._b = {}; }
  _i(s) { let a = 0, b = this.n - 1; const S = this.s; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } return a; }
  /** The point s metres from the start, side metres to its left. { x, y, z, yaw } */
  at(s, side = 0, o = {}) { s = clamp(s, 0, this.len); const i = this._i(s), j = i + 1, t = (s - this.s[i]) / (this.s[j] - this.s[i] || 1), dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i], l = hyp(dx, dz) || 1; o.yaw = at2(dx, dz); o.x = this.x[i] + dx * t + dz / l * side; o.z = this.z[i] + dz * t - dx / l * side; o.y = this.y[i] + (this.y[j] - this.y[i]) * t; return o; }
  /** Where on the way somebody is: { s, d: distance from the line, side: + left }. hint: where they were last; then only from 60 m behind to win metres ahead is looked at. */
  near(x, z, hint = -1, win = 160, o = {}) {
    let a = 0, b = this.n - 1, best = Infinity; if (hint >= 0) { a = this._i(Math.max(0, hint - 60)); b = Math.min(b, this._i(Math.min(this.len, hint + win)) + 1); } o.s = this.s[a]; o.side = 0;
    for (let i = a; i < b; i++) { const ex = this.x[i + 1] - this.x[i], ez = this.z[i + 1] - this.z[i], l2 = ex * ex + ez * ez || 1, px = x - this.x[i], pz = z - this.z[i], t = clamp((px * ex + pz * ez) / l2, 0, 1), dx = px - ex * t, dz = pz - ez * t, d = dx * dx + dz * dz; if (d < best) { best = d; o.s = this.s[i] + (this.s[i + 1] - this.s[i]) * t; o.side = dx * ez - dz * ex; } }
    o.d = Math.sqrt(best); o.side = o.side >= 0 ? o.d : -o.d; return o;
  }
  /** How fast the next stretch can be taken with this much grip (m/s2), braking included. */
  pace(s, v, grip) { let top = 90; for (let q = 6; q < 12 + v * 2.4; q += 9) { const a = this.at(s + q, 0, this._a), y = a.yaw, k = Math.abs(wrapAngle(this.at(s + q + 13, 0, this._b).yaw - y)) / 13; if (k > 0.002) top = Math.min(top, Math.sqrt(grip / k + 2 * 5 * Math.max(0, q - 8))); } return top; }
}
/** The way by road between two places as a Track, or null. More points: it goes through all of them. */
export function road(...q) { const P = []; for (let i = 0; i < q.length - 1; i++) { const r = route(q[i].x, q[i].z, q[i + 1].x, q[i + 1].z); if (!r) return null; P.push(...r.pts); } return P.length > 1 ? new Track(P) : null; }

/** Puts a car or a boat down somewhere, moving in the direction it looks. */
export function put(v, q, speed = 0) { v.x = q.x; v.y = q.y; v.z = q.z; v.yaw = q.yaw; v.vx = Math.sin(q.yaw) * speed; v.vz = Math.cos(q.yaw) * speed; v.wake?.(); }

// ---- somebody who follows a way ---------------------------------------------------------------------------------------------------
export class Runner {
  /** pace(runner): wanted speed. side: metres to the left of the line. far: beyond this many metres from the player it glides along the line, because nothing solid is loaded there. */
  constructor(v, track, { s = 0, side = 0, pace = () => 20, grip = 7, far = 170, look = 0.55, gain = 2.1, loop = false } = {}) { this.v = v; this.T = track; this.s = s; this.side = side; this.pace = pace; this.grip = grip; this.far = far; this.look = look; this.gain = gain; this.loop = loop; this.stuck = 0; this.back = 0; this.lost = 0; this.slow = 1; this.want = 0; this._o = {}; this._q = {}; this.done = false; }
  get left() { return this.T.len - this.s; }
  update(dt) {
    const v = this.v, T = this.T; if (!v || v.dead || v.removed || this.done) return; v.wake?.(); v.engineOn = true; const p = G.player, d = hyp(v.x - p.x, v.z - p.z); this.want = Math.max(0, Math.min(this.pace(this) * this.slow, T.pace(this.s, v.speed, this.grip)));
    if (d > this.far) { this.s = Math.min(T.len, this.s + this.want * dt); const q = T.at(this.s, this.side, this._q); put(v, q, this.want); this.ghost = true; this.stuck = this.back = 0; } else {
      this.ghost = false; const o = T.near(v.x, v.z, this.s, 60, this._o); this.s = Math.max(this.s - 4, o.s); if (this.back > 0) { this.back -= dt; v.in.throttle = 0; v.in.brake = 1; v.in.steer = this.turn; return; }
      const q = T.at(this.s + clamp(5 + Math.abs(v.speed) * this.look, 7, 34), this.side, this._q); steerTo(v, q.x, q.z, this.want, this.gain); if (this.want > 3 && Math.abs(v.speed) < 1.1) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
      this.lost = o.d > 26 ? this.lost + dt : 0; if (this.stuck > 1.8) { this.stuck = 0; this.tries = (this.tries || 0) + 1; this.back = 1.3; this.turn = R() < 0.5 ? -1 : 1; if (this.tries > 2) { this.tries = 0; this.back = 0; put(v, T.at(this.s + 9, this.side), 4); } } if (this.lost > 5) { this.lost = 0; put(v, T.at(this.s + 6, this.side), 5); }
    }
    if (this.s >= T.len - 3) this.done = true;
  }
}

// ---- after somebody ---------------------------------------------------------------------------------------------------------------
/** Where somebody has been, one point every 7 metres. Who follows this never drives into a house the other one did not drive into. */
export class Trail {
  constructor(max = 80) { this.p = []; this.max = max; }
  add(x, y, z) { const l = this.p[this.p.length - 1]; if (l && (x - l.x) ** 2 + (z - l.z) ** 2 < 49) return; if (this.p.length >= this.max) { const o = this.p.shift(); o.x = x; o.y = y; o.z = z; this.p.push(o); } else this.p.push({ x, y, z }); }
  /** The point to head for: a little further along than the nearest one. */
  next(x, z, skip = 2) { let b = -1, d = Infinity; for (let i = 0; i < this.p.length; i++) { const q = this.p[i], e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e <= d) { d = e; b = i; } } return b < 0 ? null : this.p[Math.min(this.p.length - 1, b + skip)]; }
  /** A place on it about m metres behind the end, with the direction of travel. */
  behind(m) { let i = this.p.length - 1, d = 0; while (i > 1 && d < m) { d += hyp(this.p[i].x - this.p[i - 1].x, this.p[i].z - this.p[i - 1].z); i--; } if (i < 0 || !this.p[i + 1]) return null; const a = this.p[i], b = this.p[i + 1]; return { x: a.x, y: a.y, z: a.z, yaw: at2(b.x - a.x, b.z - a.z), d }; }
}
/**
 * One frame of a pursuit. n: the driver. T: what they are after ({ x, z, vx, vz, yaw, speed }). side: -1 or 1, the flank they try.
 * trail: where T has been; used while it is further away than a street is wide.
 * onRam(n, c) is called when they touch it, at most every rest seconds. True when this one is out of it.
 */
export function pursue(n, T, dt, { side = 1, wide = 1.7, wait = 3, rest = 2.4, top = 27, reach = 2.6, onRam = null, trail = null, open = 24, gain = 2.1 } = {}) {
  const c = n.vehicle; if (!c || c.dead) return true; const v = hyp(T.vx, T.vz), yaw = v > 2 ? at2(T.vx, T.vz) : T.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw), dist = hyp(c.x - T.x, c.z - T.z); n.huntT = (n.huntT || 0) + dt;
  if (n.backT > 0) { n.backT -= dt; c.in.throttle = 0; c.in.brake = 1; c.in.steer = side; return false; } if (dist > 9 && Math.abs(c.speed) < 1) { n.stuckT = (n.stuckT || 0) + dt; if (n.stuckT > 1.6) { n.stuckT = 0; n.backT = 1.2; } } else n.stuckT = 0;
  if (trail && dist > open) { const q = trail.next(c.x, c.z, 2 + (c.speed > 16 ? 1 : 0)); if (q) { steerTo(c, q.x, q.z, clamp(v + (dist - open) * 0.35 + 3, 8, top), gain); return false; } }
  const out = n.near ? wide : wide + 2, back = n.near ? -0.3 : 4.5, x = T.x - sy * back - cy * side * out + T.vx * 0.55, z = T.z - cy * back + sy * side * out + T.vz * 0.55, al = (T.x - c.x) * sy + (T.z - c.z) * cy;
  steerTo(c, x, z, clamp(v + (al - back) * 0.7, 6, top), gain); if (dist < 6.5 && n.huntT > wait) n.near = true; if (dist < reach && !(n.ramT > G.time)) { n.ramT = G.time + rest; onRam?.(n, c, side); } return false;
}

/** Several of them. make(i, q) builds one at a place and gives the driver back; more come as long as there are some left. */
export class Hunt {
  constructor({ make, total = 4, at = 2, gap = 9, start = 3, dist = 75, top = 28, wide = 1.8, reach = 2.7, rest = 2.4, open = 24, gain = 2.1, onRam = null, onLost = null, spot = null }) { Object.assign(this, { make, total, max: at, gap, dist, top, wide, reach, rest, open, gain, onRam, onLost, spot }); this.t = start; this.list = []; this.trail = new Trail(); this.sent = 0; this.out = 0; this.on = true; }
  get left() { return this.total - this.out; }
  update(dt) {
    const p = G.player, T = p.vehicle || p; this.trail.add(T.x, T.y, T.z); if (!this.on) return; this.t -= dt;
    if (this.t <= 0 && this.sent < this.total && this.list.length < this.max) { const q = this.spot ? this.spot(this) : this.trail.behind(this.dist); if (q && (this.spot || q.d > this.dist * 0.6)) { const n = this.make(this.sent, q); if (n) { n.flank = this.sent % 2 ? 1 : -1; this.sent++; this.list.push(n); if (n.vehicle) put(n.vehicle, q, Math.min(14, T.speed || 0)); } this.t = this.gap; } else this.t = 1; }
    for (let i = this.list.length - 1; i >= 0; i--) { const n = this.list[i], c = n.vehicle, d = c ? hyp(c.x - T.x, c.z - T.z) : 1e9, gone = pursue(n, T, dt, { side: n.flank, wide: this.wide, reach: this.reach, rest: this.rest, top: this.top, open: this.open, gain: this.gain, trail: this.trail, onRam: this.onRam }) || !n.able || n.removed; if (d > this.dist * 2.6) n.awayT = (n.awayT || 0) + dt; else n.awayT = 0; if (gone || n.awayT > 6) { this.list.splice(i, 1); if (gone) { this.out++; this.onLost?.(n, c); } else { this.sent--; if (c) G.vehicles?.remove?.(c); G.ai.remove(n); } } }
  }
  /** They give up: the list is left to itself. */
  stop() { this.on = false; for (const n of this.list) if (n.vehicle) hold(n.vehicle); }
}
