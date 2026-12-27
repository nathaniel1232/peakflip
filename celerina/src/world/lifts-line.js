// Ropes that go round: the chairlifts and the gondola up to Marguns. Chairs leave the rope in the stations, crawl past the people and
// speed up again. Everything about a chair follows from one number, the metre along the loop, so a kilometre of chairs costs next to nothing.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { PLAN } from './lifts-plan.js';
import { SEAT, SEATZ, PITCH, PIVOT, GON } from './lifts-mesh.js';
import { clamp, lerp, sat, smooth, moveToward, hash2, mod } from '../core/math.js';

const PI = Math.PI, R = Math.random;

// ---- drawing many copies --------------------------------------------------------------------------------------------------
/** Copies of one shape, filled anew every frame. */
export class Inst {
  constructor(scene, geo, mat, cap, { tint = true, cast = true, name = 'lift', order = 0 } = {}) {
    if (tint) { this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.tint.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('tint', this.tint); }
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = name; m.renderOrder = order; this.a = m.instanceMatrix.array; this.c = this.tint?.array; this.cap = cap; this.n = 0; scene.add(m);
  }
  begin() { this.n = 0; }
  put(e, t) { const i = this.n; if (i >= this.cap) return; this.n++; const a = this.a, o = i * 16; for (let k = 0; k < 16; k++) a[o + k] = e[k]; if (t && this.c) { this.c[i * 3] = t[0]; this.c[i * 3 + 1] = t[1]; this.c[i * 3 + 2] = t[2]; } }
  end() { const m = this.mesh, n = this.n, I = m.instanceMatrix; m.count = n; m.visible = n > 0; if (!n) return; I.clearUpdateRanges(); I.addUpdateRange(0, n * 16); I.needsUpdate = true; if (this.tint) { this.tint.clearUpdateRanges(); this.tint.addUpdateRange(0, n * 3); this.tint.needsUpdate = true; } }
}
/** Matrix from place, heading and nod. */
export function pose(e, x, y, z, yaw, pitch = 0, sy = 1) { const s = Math.sin(yaw), c = Math.cos(yaw), p = Math.sin(pitch), q = Math.cos(pitch); e[0] = c; e[1] = 0; e[2] = -s; e[3] = 0; e[4] = s * p * sy; e[5] = q * sy; e[6] = c * p * sy; e[7] = 0; e[8] = s * q; e[9] = -p; e[10] = c * q; e[11] = 0; e[12] = x; e[13] = y; e[14] = z; e[15] = 1; return e; }
/** e = m * move(x, y, z) * nod(a) * turn(b) */
export function child(e, m, x, y, z, a = 0, b = 0) {
  const s = Math.sin(a), c = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), ax = m[0], ay = m[1], az = m[2], bx = m[4], by = m[5], bz = m[6], cx = m[8], cy = m[9], cz = m[10]; e[12] = ax * x + bx * y + cx * z + m[12]; e[13] = ay * x + by * y + cy * z + m[13]; e[14] = az * x + bz * y + cz * z + m[14]; e[15] = 1; e[3] = e[7] = e[11] = 0;
  const yx = bx * c + cx * s, yy = by * c + cy * s, yz = bz * c + cz * s, zx = cx * c - bx * s, zy = cy * c - by * s, zz = cz * c - bz * s; e[0] = ax * cb - zx * sb; e[1] = ay * cb - zy * sb; e[2] = az * cb - zz * sb; e[4] = yx; e[5] = yy; e[6] = yz; e[8] = zx * cb + ax * sb; e[9] = zy * cb + ay * sb; e[10] = zz * cb + az * sb; return e;
}
export const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const JACKETS = [0xb3261e, 0x1f4f8f, 0xd9a227, 0x2f6b4f, 0xe8e6df, 0x23262b, 0xc75b2a, 0x7a2f45, 0x3d7ea6, 0x8c8f94, 0x5b3a78, 0x3f7a7a].map(lin);

// ---- a straight line over the hills ----------------------------------------------------------------------------------------
export class Line {
  /** shift: metres to the right at both ends, for halls that do not lie quite in line. */
  constructor(l, shift = [0, 0]) {
    const P = this.P = PLAN[l.id], x0 = l.b[0] - l.a[0], z0 = l.b[1] - l.a[1], l0 = Math.hypot(x0, z0), n0 = -z0 / l0, n1 = x0 / l0; this.l = l; this.id = l.id; this.kind = l.kind; this.name = l.name; [this.from, this.to] = l.name.split(' - '); this.ax = l.a[0] + n0 * shift[0]; this.az = l.a[1] + n1 * shift[0]; this.bx = l.b[0] + n0 * shift[1]; this.bz = l.b[1] + n1 * shift[1];
    const dx = this.bx - this.ax, dz = this.bz - this.az, L = this.L = Math.hypot(dx, dz); this.tx = dx / L; this.tz = dz / L; this.nx = -this.tz; this.nz = this.tx; this.yaw = Math.atan2(this.tx, this.tz); if (!P.towers) return;
    this.S = [[8, P.ya], ...P.towers.map((t) => [t[0], t[2]]), [L - 8, P.yb]]; this.bend = P.k; const n = Math.ceil((L + 60) / 2) + 1; this.Y = new Float32Array(n); for (let i = 0; i < n; i++) this.Y[i] = this.exact(i * 2 - 30);
  }
  exact(s) { const S = this.S, e = S.length - 1; if (s <= S[0][0]) return S[0][1]; if (s >= S[e][0]) return S[e][1]; let i = 0; while (S[i + 1][0] < s) i++; const [s0, y0] = S[i], [s1, y1] = S[i + 1]; return y0 + (y1 - y0) * (s - s0) / (s1 - s0) - 0.5 * this.bend * (s - s0) * (s1 - s); }
  y(s) { const t = clamp((s + 30) / 2, 0, this.Y.length - 1.001), i = t | 0; return this.Y[i] + (this.Y[i + 1] - this.Y[i]) * (t - i); }
  at(s, o, out = {}) { out.x = this.ax + this.tx * s + this.nx * o; out.z = this.az + this.tz * s + this.nz * o; return out; }
  /** { s, o, d }: metre along, metres to the right, distance to the line between the stations. */
  near(x, z, out = {}) { const dx = x - this.ax, dz = z - this.az, s = dx * this.tx + dz * this.tz, o = dx * this.nx + dz * this.nz, e = s < 0 ? -s : s > this.L ? s - this.L : 0; out.s = s; out.o = o; out.d = Math.hypot(o, e); return out; }
}

// ---- one lift that goes round ------------------------------------------------------------------------------------------------
const SET = { chair: { gauge: 5.2, g: 4.22, wA: -3, wB: 3, core: 5, ramp: 7.5, v0: 1 }, gondola: { gauge: 6, g: 4.5, wA: -11, wB: -4, core: 9, ramp: 12, v0: 0.8 } };
export const LOOK = { munt: { n: 6, bubble: true, tint: 0xb8231d }, glina: { n: 6, bubble: true, tint: 0x2b5f9e }, trais: { n: 4, tint: 0xd9a020 }, suvretta: { n: 4, tint: 0x3a7a56 }, grischa: { n: 4, tint: 0xd2601f }, marguns: { n: 8, tint: 0xb52a22 } };
const E = new Float32Array(16), F = new Float32Array(16), W = [1, 1, 1], Q = {};

export class Loop extends Line {
  constructor(l, sys) {
    super(l); const K = this.K = SET[l.kind], look = LOOK[l.id]; this.sys = sys; this.gon = l.kind === 'gondola'; this.n = look.n; this.bubble = !!look.bubble; this.tint = lin(look.tint); this.R = K.gauge / 2; this.g = K.g; this.wA = K.wA; this.wB = this.L + K.wB; const D = this.D = this.wB - this.wA, arc = this.arc = PI * this.R; this.U = 2 * D + 2 * arc;
    const V = this.V = l.speed, n = Math.ceil(this.U / 0.5), du = this.U / n, T = new Float64Array(n + 1); for (let i = 0; i < n; i++) T[i + 1] = T[i] + du / this.speed((i + 0.5) * du); this.T = T[n]; const N = this.N = 4096; this.tab = new Float32Array(N + 1); for (let i = 0, j = 0; i <= N; i++) { const t = i / N * this.T; while (j < n - 1 && T[j + 1] < t) j++; this.tab[i] = (j + sat((t - T[j]) / (T[j + 1] - T[j]))) * du; }
    const m = Math.max(4, Math.round(this.T / (l.gap / V))); this.cars = Array.from({ length: m }, (_, i) => ({ i, lift: l.id, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, u: -1, s: 0, o: 0, v: 0, open: 0, m: new Float32Array(16), seats: new Array(this.n).fill(null), crew: 0, hood: 1, w: GON.w, d: GON.d, floor: 0, roof: 0, door: 0 }));
    this.t = R() * this.T; this.k = 1; this.halted = false; this.hidden = false; this.rides = new Set(); this.rows = { a: new Array(this.n).fill(null), b: new Array(this.n).fill(null) };
    // where people get on and off, as metres along the loop
    this.mark = this.gon ? { onA: 6, offB: D - 5.5, onB: D + arc + 6, offA: 2 * D + arc - 5.5 } : { onA: 1.4, offB: D - 6.5, onB: D + arc + 1.4, offA: 2 * D + arc - 6.5 }; this.ends = { a: this._end('a'), b: this._end('b') }; for (const c of this.cars) if (this._u(c) < D) c.crew = this._crew(c, 1); this.live = false;
  }
  /** Where the lane passes the people and where the row stands. */
  _end(e) { const c = { m: new Float32Array(16) }; this.place(c, e === 'a' ? this.mark.onA : this.mark.onB); const q = this.gon ? this.pt(c, -this.K.gauge / 2 - 0.4, -this.g, -3.6, {}) : this.pt(c, 0, -this.g, -8.4, {}); return { x: q.x, y: q.y, z: q.z, yaw: c.yaw, on: { x: c.x, y: c.y - this.g, z: c.z, yaw: c.yaw } }; }
  speed(u) { const K = this.K, D = this.D, A = this.arc; let d = 0; if (u < D) d = Math.min(u - K.core, D - K.core - u); else if (u > D + A && u < 2 * D + A) { const q = u - D - A; d = Math.min(q - K.core, D - K.core - q); } d = clamp(d, 0, K.ramp) / K.ramp; return Math.sqrt(K.v0 * K.v0 + (this.l.speed ** 2 - K.v0 * K.v0) * d); }
  _u(c) { const t = mod(this.t + c.i * this.T / this.cars.length, this.T) / this.T * this.N, i = Math.min(this.N - 1, t | 0); return this.tab[i] + (this.tab[i + 1] - this.tab[i]) * (t - i); }
  /** Puts a chair at metre u of the loop. */
  place(c, u) {
    const D = this.D, A = this.arc, r = this.R; let s, o, h; if (u < D) { s = this.wA + u; o = r; h = this.yaw; } else if (u < D + A) { const a = (u - D) / r; s = this.wB + Math.sin(a) * r; o = Math.cos(a) * r; h = this.yaw + a; } else if (u < 2 * D + A) { s = this.wB - (u - D - A); o = -r; h = this.yaw + PI; } else { const a = (u - 2 * D - A) / r; s = this.wA - Math.sin(a) * r; o = -Math.cos(a) * r; h = this.yaw + PI + a; }
    c.u = u; c.s = s; c.o = o; c.x = this.ax + this.tx * s + this.nx * o; c.z = this.az + this.tz * s + this.nz * o; c.y = this.y(s); c.yaw = h; pose(c.m, c.x, c.y, c.z, h, c.pitch || 0); return c;
  }
  /** Point in the frame of a chair: x to the left, y up from the rope, z ahead. */
  pt(c, x, y, z, out) { const m = c.m; out.x = m[0] * x + m[4] * y + m[8] * z + m[12]; out.y = m[1] * x + m[5] * y + m[9] * z + m[13]; out.z = m[2] * x + m[6] * y + m[10] * z + m[14]; return out; }
  /** Who sits where. y = height of the feet if the person stood. */
  seatOf(i) { if (!this.gon) return [(i - (this.n - 1) / 2) * PITCH, SEAT - 0.5, SEATZ, 0]; const back = i >= 4, x = (i % 4 - 1.5) * 0.42; return [back ? -x : x, GON.floor + 0.075, back ? 0.78 : -0.78, back ? PI : 0]; }
  _crew(c, k = 1) { const h = G.tod, busy = h > 8 && h < 16.6 ? 0.62 : h > 6.5 && h < 19 ? 0.2 : 0.05; if (R() > busy * k) return 0; let b = 0; const w = 1 + Math.floor(R() * R() * this.n), s = Math.floor(R() * (this.n - w + 1)); for (let i = 0; i < w; i++) b |= 1 << (s + i); return b; }

  // ---- every frame -------------------------------------------------------------------------------------------------------------
  update(dt, cam) {
    const want = this.halted ? 0 : this.sys.isOpen(this) || this.rides.size ? 1 : 0; this.k = moveToward(this.k, want, dt * 0.35); const step = dt * this.k; this.t = mod(this.t + step, this.T); this.live = !cam || this.near(cam.x, cam.z, this._nq || (this._nq = {})).d < 1500 || this.rides.size > 0; if (!this.live) return;
    const M0 = this.mark, D = this.D, dA = cam ? Math.hypot(cam.x - this.ax, cam.z - this.az) : 1e9, dB = cam ? Math.hypot(cam.x - this.bx, cam.z - this.bz) : 1e9, idt = dt > 1e-5 ? 1 / dt : 0; for (const c of this.cars) {
      const u0 = c.u, x = c.x, y = c.y, z = c.z, u = this._u(c), v = this.speed(u) * this.k; c.v = v; c.pitch = 0.016 * Math.sin(this.t * 1.55 + c.i * 2.1) * sat((v - 1.5) / 2) + 0.004 * Math.sin(this.t * 5.1 + c.i); this.place(c, u); if (u0 >= 0 && dt > 0) { c.vx = (c.x - x) * idt; c.vy = (c.y - y) * idt; c.vz = (c.z - z) * idt; if (Math.abs(c.vx) + Math.abs(c.vz) > 40) c.vx = c.vy = c.vz = 0; }
      const da = Math.min(u - M0.onA, 1e9), up = u < D; c.floor = c.y + GON.floor + 0.075; c.roof = c.y + GON.floor + GON.h; // bars and doors
      if (this.gon) { const e = Math.min(Math.abs(c.s - this.wA), Math.abs(c.s - this.wB)), t = (c.s < 60 ? smooth(10.2, 7.6, c.s - this.wA) : smooth(10.2, 7.6, this.wB - c.s)); void e; c.open = c.door = t; } else { const s = c.s, full = c.crew || c.seats.some((q) => q); c.open = up ? 1 - smooth(9, 17, da) * (1 - smooth(D - 34, D - 24, u)) : full ? 1 - smooth(D + this.arc + 10, D + this.arc + 18, u) * (1 - smooth(2 * D + this.arc - 34, 2 * D + this.arc - 24, u)) : 1 - smooth(14, 26, Math.min(s, this.L - s)); }
      if (this.bubble) { let me = false; for (const q of c.seats) if (q && q.p.isPlayer) me = true; c.hood = me ? moveToward(c.hood, 1, dt * 0.7) : me === false && c.hood > c.open ? moveToward(c.hood, c.open, dt * 0.7) : c.open; } // whoever plays wants to see something
      if (u0 >= 0 && step > 0) { const w = u < u0 - 50, hit = (m) => (w ? u0 < m || u >= m : u0 < m && u >= m); if (hit(M0.onA)) this._load(c, 'a', dA); if (hit(D - 42) && c.crew && dB < 85) this._swap(c); if (hit(M0.offB)) this._unload(c, true); if (hit(M0.onB)) this._load(c, 'b', dB); if (hit(M0.offA)) this._unload(c, false); }
    }
    this._rides(dt);
  }

  // ---- getting on, riding, getting off --------------------------------------------------------------------------------------------
  free(c) { let k = 0; for (let i = 0; i < this.n; i++) if (!c.seats[i] && !(c.crew >> i & 1)) k++; return k; }
  /** Joins the row at end 'a' (goes up) or 'b' (goes down). null = no room right now. */
  join(p, end) {
    const row = this.rows[end]; let i = -1; const order = this.gon ? [1, 2, 0, 3, 5, 6, 4, 7] : this.n === 6 ? [2, 3, 1, 4, 0, 5] : [1, 2, 0, 3]; for (const q of order) if (!row[q]) { i = q; break; } if (i < 0) return null; const on = this.ends[end].on, spot = {}, c = { m: pose(new Float32Array(16), on.x, on.y + this.g, on.z, on.yaw) }; if (this.gon) this.pt(c, -GON.w / 2 - 1 - (i > 3 ? 0.75 : 0), -this.g, (i % 4 - 1.5) * 0.72, spot); else this.pt(c, (i - (this.n - 1) / 2) * PITCH, -this.g, SEATZ + 0.2, spot);
    if (this.gon && p.onSkis) p.toFoot(true); const r = { p, line: this, end, up: end === 'a', slot: i, seat: i, st: 'walk', t: 0, car: null, x0: p.x, z0: p.z, y0: p.y, yaw0: p.yaw, sx: spot.x, sy: spot.y, sz: spot.z, syaw: this.gon ? on.yaw + PI / 2 : on.yaw, k: 0, total: 0 }; r.dur = Math.max(0.5, Math.hypot(spot.x - p.x, spot.z - p.z) / 2.3); row[i] = r; this.rides.add(r); this.sys.rides.set(p, r); p.inside = this.gon ? 1 : 0; p.hold('lift', this.gon || !p.hasSkis ? 'foot' : 'ski'); return r;
  }
  /** Straight onto a chair, wherever it is. */
  carry(p, c, i = -1) { if (typeof c === 'number') c = this.cars[c]; if (i < 0) { i = this.gon ? 1 : (this.n >> 1) - 1; while (i < this.n && (c.seats[i] || c.crew >> i & 1)) i++; if (i >= this.n) return null; } const r = { p, line: this, end: c.u < this.D ? 'a' : 'b', up: c.u < this.D, slot: -1, seat: i, st: 'ride', t: 0, car: c, k: 0 }; c.seats[i] = r; c.crew &= ~(1 << i); this.rides.add(r); this.sys.rides.set(p, r); if (this.gon && p.onSkis) p.toFoot(true); p.inside = this.gon ? 2 : 0; p.hold('lift', 'sit'); this._sit(p); return r; }
  _sit(p) { const c = p.char; if (c) { c.mode = 'sit'; c.sit.kind = this.gon ? 'bench' : 'lift'; c.sit.h = this.gon ? 0.45 : 0.5; } }
  _load(c, end, d) {
    const row = this.rows[end], wait = row.filter((r) => r && r.st === 'wait'); if (wait.length && !this.gon) { c.crew = 0; for (const r of wait) { row[r.slot] = null; r.slot = -1; r.car = c; r.st = 'sit'; r.t = 0; r.x0 = r.p.x; r.z0 = r.p.z; c.seats[r.seat] = r; this._sit(r.p); if (r.p.isPlayer) { G.cam?.addShake?.(0.12); G.audio?.play('cloth', { x: r.p.x, y: r.p.y, z: r.p.z, vol: 0.4 }); } } return; } if (end === 'a' && !wait.length && d > 60) c.crew = this._crew(c);
  }
  /** Close to the top station real people take the place of the simple ones, so that somebody gets off and skis away. */
  _swap(c) { const A = G.ai; if (!A || A.quiet || A.people.length > 44) return; let k = 0; for (let i = 0; i < this.n; i++) if (c.crew >> i & 1) { if (k < 2) { const q = this.seatOf(i), o = this.pt(c, q[0], q[1], q[2], {}), n = A.spawn({ role: R() < 0.7 ? 'skier' : 'tourist', x: o.x, z: o.z, yaw: c.yaw, skis: true, onSkis: !this.gon }); if (n) { n.cat = 'ski'; k++; c.crew &= ~(1 << i); this.carry(n, c, i); } } } }
  _unload(c, top) { c.crew = 0; for (let i = 0; i < this.n; i++) { const r = c.seats[i]; if (r && r.up === top) { if (this.gon) { if (r.st === 'ride') { r.st = 'out'; r.t = 0; } } else this.off(r); } } }

  _rides(dt) {
    for (const r of this.rides) {
      const p = r.p; if (p.removed || p.dead || p.ko || p.mode !== 'lift') { this.drop(r); continue; } r.t += dt; const c = r.car;
      if (r.st === 'walk') { const k = sat(r.t / r.dur), e = k * k * (3 - 2 * k), x = lerp(r.x0, r.sx, e), z = lerp(r.z0, r.sz, e), dx = r.sx - r.x0, dz = r.sz - r.z0, v = Math.hypot(dx, dz) / r.dur * (6 * k * (1 - k)); this._stand(p, x, z, v > 0.25 ? Math.atan2(dx, dz) : r.syaw, v, dt); if (k >= 1) { r.st = 'wait'; r.t = 0; } }
      else if (r.st === 'wait') { this._stand(p, r.sx, r.sz, r.syaw, 0, dt); if (this.gon) for (const q of this.cars) if ((q.u < this.D) === r.up && q.door > 0.8 && Math.hypot(q.x - this.ends[r.end].on.x, q.z - this.ends[r.end].on.z) < 1 && !q.seats[r.seat]) { q.crew = 0; this.rows[r.end][r.slot] = null; r.slot = -1; r.car = q; q.seats[r.seat] = r; r.st = 'sit'; r.t = 0; r.x0 = p.x; r.z0 = p.z; break; } }
      else { const q = this.seatOf(r.seat); this.pt(c, q[0], q[1], q[2], Q); let x = Q.x, y = Q.y, z = Q.z, yaw = c.yaw + q[3]; r.k = sat(r.up ? (c.u - this.mark.onA) / (this.mark.offB - this.mark.onA) : (c.u - this.mark.onB) / (this.mark.offA - this.mark.onB));
        if (this.gon && (r.st === 'sit' || r.st === 'out')) { // through the door on foot, then onto the bench
          const T = 1.9, k = r.st === 'sit' ? sat(r.t / T) : 1 - sat(r.t / T), a = this.pt(c, -GON.w / 2 + 0.25, GON.floor + 0.075, 0, this._a || (this._a = {})), out = this.pt(c, -GON.w / 2 - 1.1, -this.g, 0, this._b || (this._b = {})), sx = r.st === 'sit' ? r.x0 : out.x, sz = r.st === 'sit' ? r.z0 : out.z; if (k < 0.55) { const e = k / 0.55; x = lerp(sx, a.x, e); z = lerp(sz, a.z, e); y = lerp(out.y, a.y, smooth(0.6, 0.9, e)); yaw = Math.atan2(a.x - sx, a.z - sz) + (r.st === 'out' ? PI : 0); } else { const e = (k - 0.55) / 0.45; x = lerp(a.x, x, e); z = lerp(a.z, z, e); yaw = c.yaw + q[3]; } const sit = k > 0.86; if (sit !== (p.inside === 2)) { p.inside = sit ? 2 : 1; if (sit) this._sit(p); else if (p.char) p.char.mode = 'foot'; p._gear(); } if (p.char && !sit) { p.char.foot.speed = 1.2; p.char.foot.grounded = true; } if (r.t >= T) { if (r.st === 'sit') r.st = 'ride'; else { p.x = x; p.z = z; p.y = y; p.yaw = yaw; this.off(r); continue; } }
        } else if (r.st === 'sit') { const e = smooth(0, 0.4, r.t); x = lerp(r.x0, x, e); z = lerp(r.z0, z, e); if (r.t > 0.4) r.st = 'ride'; }
        p.vx = c.vx; p.vy = c.vy; p.vz = c.vz; p.speed = 0; p.x = x; p.y = y; p.z = z; p.yaw = yaw; p._sync(dt); }
    }
  }
  /** In the row, on skis or on foot. */
  _stand(p, x, z, yaw, v, dt) { p.x = x; p.z = z; p.y = G.world.topAt(x, z, p.y + 0.4, 0.5); p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, dt * 7); p.vx = Math.sin(yaw) * v; p.vz = Math.cos(yaw) * v; p.vy = 0; p.speed = v; const c = p.char; if (c) { if (c.mode === 'ski' || c.mode === 'board') { c.ski.speed = v; c.ski.skate = 0; c.ski.air = 0; } else { c.foot.speed = v; c.foot.strafe = 0; c.foot.grounded = true; } } p._sync(dt); }
  _forget(r) { this.rides.delete(r); if (r.slot >= 0) this.rows[r.end][r.slot] = null; if (r.car) r.car.seats[r.seat] = null; r.p.inside = 0; this.sys.rides.delete(r.p); }
  /** Dead, shot off the chair or taken away by a mission: only forget about the ride. */
  drop(r) { this._forget(r); }
  /** Gets off here, with the pace of the chair. */
  off(r, jump = false) {
    const p = r.p, c = r.car, vx = c ? c.vx : 0, vy = c ? c.vy : 0, vz = c ? c.vz : 0; this._forget(r); if (p.mode !== 'lift') return; const g = G.world.topAt(p.x, p.z, p.y + 0.6, 0.5); let y = p.y; if (!jump) y = g; else if (y < g) y = g; const turn = jump ? 0 : this.gon ? -PI / 2 : -0.5; p.yaw = c ? c.yaw + (jump ? 0 : r.up ? turn : this.gon ? turn : -0.5) : p.yaw; p.y = y; const ski = p.hasSkis && !this.gon; if (ski) { p.toSkis(true); const s = p.ski; if (jump) { s.vx = vx; s.vy = vy; s.vz = vz; } else { s.vx = Math.sin(p.yaw) * 2.6; s.vz = Math.cos(p.yaw) * 2.6; } } else { p.toFoot(true); if (jump) { p.foot.vx = vx; p.foot.vy = vy; p.foot.vz = vz; } else { p.foot.vx = Math.sin(p.yaw) * 1.2; p.foot.vz = Math.cos(p.yaw) * 1.2; } }
    if (!p.isPlayer && !p.job?.on && p.skiRun && !p.persist) { p.leaving = true; const q = G.pisteNear(p.x, p.z, 70); if (q) { if (!p.onSkis) p.toSkis(); p.skiRun(q); } } G.events.emit('lift', { who: p, id: this.id, up: r.up, state: jump ? 'jumped' : 'off' });
  }
  /** The end of the ride without the ride. */
  finish(r) { const p = r.p, u = r.up ? this.mark.offB : this.mark.offA, c = { m: new Float32Array(16), pitch: 0 }; this.place(c, u); const q = this.seatOf(Math.max(0, r.seat)); this.pt(c, this.gon ? -GON.w / 2 - 1.1 : q[0], -this.g, 0, Q); p.x = Q.x; p.z = Q.z; p.y = Q.y; if (r.car) r.car.seats[r.seat] = null; r.car = c; c.seats = []; c.vx = c.vy = c.vz = 0; r.st = 'ride'; this.off(r); p.place(p.x, p.y, p.z, p.yaw); }

  // ---- picture --------------------------------------------------------------------------------------------------------------------
  draw(I, cam, fx, fz) {
    if (!this.live || this.hidden) return; const six = this.n === 6, hi = this.gon ? I.gon : six ? I.c6 : I.c4, lo = this.gon ? I.gonLo : six ? I.c6Lo : I.c4Lo, bar = six ? I.b6 : I.b4, T = this.tint; for (const c of this.cars) {
      const dx = c.x - cam.x, dy = c.y - 3 - cam.y, dz = c.z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > 1500 || (d > 45 && dx * fx + dz * fz < d * 0.3)) continue; const near = d < 70; (near ? hi : lo).put(c.m, T);
      if (near && this.gon) { const o = c.door * 0.5; child(E, c.m, -0.05 * smooth(0, 0.3, c.door), 0, o); I.gdA.put(E, T); child(E, c.m, -0.05 * smooth(0, 0.3, c.door), 0, -o); I.gdB.put(E, T); I.gonGlass.put(c.m, W); }
      else if (near) { const a = c.open; child(E, c.m, PIVOT[0], PIVOT[1], PIVOT[2], -1.85 * a); bar.put(E, T); if (six && this.bubble) { child(E, c.m, PIVOT[0], PIVOT[1], PIVOT[2], -1.75 * c.hood); I.bubble.put(E, W); } }
      if (c.crew && d < 420) for (let i = 0; i < this.n; i++) if (c.crew >> i & 1) { const q = this.seatOf(i), J = JACKETS[Math.floor(hash2(c.i * 7 + i, 5, 3) * JACKETS.length)]; child(F, c.m, q[0], this.gon ? GON.floor + 0.5 : SEAT, this.gon ? q[2] : 0.02, 0, q[3]); (this.gon ? (d < 30 ? I.sit2 : I.sit2Lo) : d < 42 ? I.sit : I.sitLo).put(F, J); }
    }
  }
}
