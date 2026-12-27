// The railway along RAIL: snowy ballast, sleepers, polished rails, overhead line, platforms, a path over the rails, the culvert bridge.
// s = metres along the line from the buffers in St. Moritz, lat = metres to the right of the direction of growing s.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { RAIL, landmark } from './layout.js';
import { SURF } from './heightfield.js';
import * as M from './streets-models.js';
import * as N from './streets-models2.js';
import { TY } from './streets-mat.js';
import { clamp, smooth, noise2, lerp, TAU } from '../core/math.js';

const PI = Math.PI, yaw = (x, z) => Math.atan2(x, z), P = RAIL.path, BED = 0.1, HEAD = 0.145;
/** Where trains stop, with the platforms. side -1 = left of the line */
export const STOPS = [{ id: 'stmoritz', name: 'St. Moritz', s0: 50, s1: 134, side: -1, w: 4.9 }, { id: 'celerina', name: 'Celerina', s0: 1446, s1: 1488, side: -1, w: 3.2 }];
const EDGE = 1.48, SIDING = { s0: 16, s1: 205, s2: 252, lat: 4.4 }, WALK = 151, CULVERT = 662;

export class Rail {
  constructor(S) { Object.assign(this, { S, W: S.world, g: S.ground, pl: S.place, light: S.light }); const n = Math.ceil(P.length / 2) + 2, h = new Float32Array(n), o = {}; for (let i = 0; i < n; i++) { P.at(Math.min(P.length, i * 2), o); h[i] = this.W.heightAt(o.x, o.z); } for (let k = 0; k < 3; k++) { const q = h.slice(); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let j = -4; j <= 4; j++) { const e = q[i + j]; if (e !== undefined) { s += e; w++; } } h[i] = s / w; } } this.h = h; this.clocks = []; }
  /** Top of the sleepers */
  bed(s) { const t = clamp(s / 2, 0, this.h.length - 1.001), i = t | 0; return lerp(this.h[i], this.h[i + 1], t - i) + BED; }
  /** Top of the rails: wheels stand here */
  y(s) { return this.bed(s) + HEAD; }
  at(s, lat = 0, o = {}) { P.at(clamp(s, 0, P.length), o); const x = o.x - o.tz * lat, z = o.z + o.tx * lat; o.x = x; o.z = z; o.nx = -o.tz; o.nz = o.tx; return o; }
  near(x, z, max) { return P.near(x, z, max, -1, {}); }

  build() {
    const { g, W, pl } = this, o1 = {}, L = P.length, D = [-2.6, -1.8, -1.1, 0, 1.1, 1.8, 2.6];
    // bed
    const strip = (s0, s1, latOf, hw) => { const R = Math.ceil((s1 - s0) / 4) + 1; g.sheet(TY.BALLAST, R, D.length, (r, c, o) => { const s = lerp(s0, s1, r / (R - 1)), b = latOf(s), k = c - 3, p = this.at(s, b + D[c], o1), t = W.heightAt(p.x, p.z); o.x = p.x; o.z = p.z; o.abs = true; o.y = Math.abs(k) === 3 ? t - 0.07 : Math.max(this.bed(s) - (Math.abs(k) === 2 ? 0.05 : 0.015), t + 0.02); o.lat = D[c]; o.al = s; o.hw = hw; o.j = 0; o.ex = 0; o.cv = 0.5 + 0.2 * noise2(s / 13, 3) - (s < 260 ? 0.14 : 0); }); };
    strip(0, L, () => 0, 2.4); const side = (s) => SIDING.lat * (1 - smooth(SIDING.s1, SIDING.s2, s)); strip(SIDING.s0, SIDING.s2 - 12, side, 2.4);
    const rails = (s0, s1, latOf, step) => { for (let a = s0; a < s1 - 1; a += 60) { const e = Math.min(s1, a + 60), n = Math.max(1, Math.round((e - a) / step)), q = []; for (let i = 0; i <= n; i++) { const s = lerp(a, e, i / n), p = this.at(s, latOf(s)); q.push({ x: p.x, z: p.z, y: this.bed(s), nx: p.nx, nz: p.nz, h: 0 }); } pl.run(q, (k) => N.railsRun(k), { take: 0.1 }); } }; rails(0.5, L - 1, () => 0, 4); rails(SIDING.s0, SIDING.s2, side, 4);
    for (const [s, lat] of [[0.8, 0], [SIDING.s0 + 0.6, SIDING.lat]]) { const p = this.at(s, lat); pl.solids.put(N.bufferStop(), p.x, this.bed(s), p.z, { ry: yaw(p.tx, p.tz) }); }
    this._line(); for (const st of STOPS) this._stop(st); this._walk(); this._culvert();
    // signals, stones, relay boxes
    for (const [s, lat, f] of [[262, -2.7, 1], [143, -2.7, -1], [158, 6.9, -1], [1290, -2.7, 1], [1405, 2.7, -1], [1530, -2.7, 1]]) { const p = this.at(s, lat); pl.put(M.railSignal(), p.x, p.z, yaw(p.tx * f, p.tz * f), { y: this.bed(s) - 0.1 }); this.light.glow(p.x + p.tx * f * 0.16, this.bed(s) + 4.18, p.z + p.tz * f * 0.16, 0.5, 0xff2a14, 0.7, 0); } for (const [s, lat] of [[172, -3.6], [268, -3.4], [1410, -3.6], [1536, 3.4]]) { const p = this.at(s, lat); if (pl.claim(p.x, p.z, 0.7)) pl.put(N.relay(), p.x, p.z, yaw(-p.nx * Math.sign(lat), -p.nz * Math.sign(lat))); }
  }
  /** Masts closer together in curves, so that the wire stays over the track. */
  _line() {
    const L = P.length, list = []; let s = 8; while (s < L - 4) { const a = this.at(s, 0), b = this.at(Math.min(L, s + 24), 0), dt = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) / 24, R = 1 / Math.max(1e-4, dt); list.push(s); s += clamp(Math.sqrt(8 * R * 0.32), 19, 46); } let prev = null;
    for (const q of list) { const d = q < 214 ? 6.9 : 2.9, p = this.at(q, d), c = this.at(q, 0), y = this.bed(q), ry = yaw(-p.nx, -p.nz); if (!(Math.abs(q - WALK) < 4)) this.pl.solids.put(M.catenary(d), p.x, y, p.z, { ry }); this.pl.take(p.x, p.z, 0.5); const w = [c.x, y + 5.44, c.z], m = [c.x, y + 5.92, c.z]; if (prev) { const [w0, m0] = prev; this.light.wire(w0, w, 0.009, 0.0, 0x33251c); this.light.wire(m0, m, 0.008, 0.3, 0x33251c); const l = Math.hypot(w[0] - w0[0], w[2] - w0[2]), n = Math.max(2, Math.round(l / 8)); for (let i = 1; i < n; i++) { const t = i / n, x = lerp(w0[0], w[0], t), z = lerp(w0[2], w[2], t), y0 = lerp(w0[1], w[1], t), y1 = lerp(m0[1], m[1], t) - 1.2 * t * (1 - t); this.light.wire([x, y0, z], [x, y1, z], 0.004, 0, 0x33251c); } } prev = [w, m]; }
    this.masts = list;
  }
  /** Platform with slabs, edge line, railing, stairs or ramps, lamps, clock and everything one waits with. */
  _stop(st) {
    const { g, W, pl, S } = this, sd = st.side, T = S.town, top = (s) => this.y(s) + 0.38, big = st.id === 'stmoritz', n = Math.round((st.s1 - st.s0) / 4), back = st.w, o1 = {}; st.y = +top((st.s0 + st.s1) / 2).toFixed(2); st.top = top;
    const edge = (lat) => Array.from({ length: n + 1 }, (_, i) => { const s = lerp(st.s0, st.s1, i / n), p = this.at(s, sd * lat); return { x: p.x, z: p.z, y: top(s), nx: -p.nx * sd, nz: -p.nz * sd, h: 0, deep: 2.2, s }; }); pl.run(edge(EDGE), (q) => N.platformRun(q, back), { take: 0.1 });
    const lay = (type, l0, l1, C, y, ex, hw, cv) => g.sheet(type, n + 1, C, (r, c, o) => { const s = lerp(st.s0, st.s1, r / n), t = c / (C - 1), l = sd < 0 ? lerp(-l1, -l0, t) : lerp(l0, l1, t), p = this.at(s, l, o1); o.x = p.x; o.z = p.z; o.abs = true; o.y = top(s) + y; o.lat = t * (l1 - l0); o.al = s; o.hw = hw ?? l1 - l0; o.j = 0; o.ex = ex; o.cv = cv; });
    lay(TY.SLABS, EDGE + 0.02, EDGE + back - 0.02, 6, 0.012, 0, null, -0.12); lay(TY.PAINT, EDGE + 0.72, EDGE + 0.84, 2, 0.02, 1, 0.06, 0); lay(TY.PAINT, EDGE + 1.0, EDGE + 1.3, 2, 0.02, 1, 0.15, 0);
    const mid = EDGE + back / 2; for (let s = st.s0; s < st.s1 - 0.1; s += 14) { const e = Math.min(st.s1, s + 14), a = this.at(s, sd * mid), b = this.at(e, sd * mid); W.addRamp({ a: [a.x, top(s) + 0.01, a.z], b: [b.x, top(e) + 0.01, b.z], w: back, surface: SURF.ROAD, data: { kind: 'platform' } }); }
    // ramps at the ends
    for (const [s, f] of [[st.s0, -1], [st.s1, 1]]) { const e = s + f * 7, p = this.at(s, sd * mid), q = this.at(e, sd * mid), y1 = W.heightAt(q.x, q.z) + 0.03; if (s < 8) continue; W.addRamp({ a: [p.x, top(s) + 0.01, p.z], b: [q.x, y1, q.z], w: back, surface: SURF.ROAD }); g.sheet(TY.SLABS, 5, 5, (r, c, o) => { const t = r / 4, k = f > 0 ? t : 1 - t, l = (c / 4 - 0.5) * (back - 0.04) + sd * mid, h = this.at(lerp(s, e, k), l, o1); o.x = h.x; o.z = h.z; o.abs = true; o.y = lerp(top(s), y1, k) + 0.012; o.lat = c / 4 * back; o.hw = back; o.al = s + k * 7; o.cv = 0.05; o.j = o.ex = 0; }); const P2 = [0, 1].map((k) => { const h = this.at(lerp(s, e, k), sd * EDGE); return { x: h.x, z: h.z, y: lerp(top(s), y1, k), nx: -h.nx * sd, nz: -h.nz * sd, h: 0, deep: 1.6 }; }); pl.run(f > 0 ? P2 : P2.reverse(), (q2) => N.platformRun(q2, back), { take: 0.1 }); }
    // stairs down to the yard of the station
    const gaps = []; if (big) for (const s of [70, 112]) { const p = this.at(s, sd * (EDGE + back)), rise = (run) => { const q = this.at(s, sd * (EDGE + back + run)); return [q, top(s) - W.heightAt(q.x, q.z)]; }; let run = 4, [q, dy] = rise(4); for (let k = 0; k < 4; k++) { run = Math.max(1.2, dy / 0.155 * 0.31); [q, dy] = rise(run); } const y0 = top(s) - dy, ry = yaw(-p.nx * sd, -p.nz * sd); pl.solids.put(M.stairs(dy, run, 3), q.x, y0, q.z, { ry }); W.addRamp({ a: [q.x, y0, q.z], b: [p.x, top(s), p.z], w: 3, surface: SURF.ROAD }); gaps.push(s); pl.take(q.x, q.z, 1.6); (st.stairs ||= []).push({ s, a: [q.x, y0, q.z], b: [p.x, top(s), p.z] }); }
    if (big) { const r = edge(EDGE + back - 0.1); let run = []; const end = () => { if (run.length > 1) pl.run(run, (q) => M.railRun(q, 0), { take: 0.1 }); run = []; }; for (let s = st.s0; s <= st.s1 + 0.1; s += 1.4) { if (gaps.some((k) => Math.abs(s - k) < 1.75)) { end(); continue; } const p = this.at(s, sd * (EDGE + back - 0.1)); run.push({ x: p.x, z: p.z, y: top(s), nx: -p.nx * sd, nz: -p.nz * sd, h: 0 }); if (run.length === 12) { const k = run[11]; end(); run.push(k); } } end(); void r; }
    // things on the platform. face: looks to the track
    const spot = (s, l) => { const p = this.at(s, sd * (EDGE + l)); p.y = top(s); p.face = yaw(-p.nx * sd, -p.nz * sd); return p; }, put = (m, s, l, ry, k = {}) => { const p = spot(s, l); return pl.solids.put(m, p.x, p.y, p.z, { ry: p.face + ry, ...k }); }, lamp = (s, l) => { const p = spot(s, l); pl.lamp('mast', p.x, p.z, p.face, { y: p.y }); }, bench = (s, l, ry, k = 0) => { const p = spot(s, l), r = p.face + ry; pl.solids.put(M.bench(k), p.x, p.y, p.z, { ry: r }); for (const u of [-0.5, 0.5]) T.benches.push({ x: p.x + Math.cos(r) * u, y: p.y, z: p.z - Math.sin(r) * u, rot: r, kind: 'bench' }); };
    if (big) { for (const s of [58, 80, 102, 124]) lamp(s, back - 0.35); for (const s of [64, 88, 96, 120]) bench(s, back - 0.75, 0, s === 120 ? 1 : 0); for (const s of [66.4, 98.4, 122.4]) put(M.bin(), s, back - 0.5, 0); for (const s of [76, 118]) put(M.townSign('stn', 'stn'), s, back - 0.4, 0); put(M.sign([['rect', 'num1', 0.5]], 'num1'), 84, back - 1.2, PI / 2); put(M.sign([['rect', 'board', 1.5, 1 / (this._asp('board'))]]), 74, back - 0.5, 0); put(N.trolley(), 106, back - 1.0, 0.3); put(M.cityframe('palace', 'ticker'), 92, back - 0.6, 0); put(M.gritbox(), 130, back - 0.5, 0); put(M.column(['derby', 'lifts', 'adler', 'bains']), 55, back - 1.1, 0.4); for (const s of [92, 126]) this.clock(spot(s, 1.9), 3.1); }
    else { lamp(st.s0 + 8, back - 0.35); lamp(st.s1 - 8, back - 0.35); bench(st.s0 + 13, back - 0.6, 0, 1); put(M.shelter('giop'), (st.s0 + st.s1) / 2 + 2, back - 1.0, 0); put(M.townSign('town_cel', 'town_cel'), st.s0 + 17, back - 0.4, 0); put(M.bin(), st.s1 - 12, back - 0.4, 0); this.clock(spot(st.s1 - 10.5, 1.7), 2.9); const p = this.at(st.s1 - 4, sd * (EDGE + back + 0.5)), q = [1902, -418], pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push([lerp(p.x, q[0], t) + 2.2 * Math.sin(t * PI * 2), lerp(p.z, q[1], t)]); } this.g.way(pts, 1.7, { type: TY.TRODDEN, cv: 0 }); st.path = pts; }
    const c = this.at((st.s0 + st.s1) / 2, 0); st.s = (st.s0 + st.s1) / 2; st.x = c.x; st.z = c.z; st.yaw = yaw(c.tx, c.tz); st.platform = { x: spot(st.s, back / 2).x, y: st.y, z: spot(st.s, back / 2).z };
  }
  _asp(n) { return this.S.rect(n)?.aspect || 1; }
  clock(p, h) { this.pl.solids.put(M.clockPole(h), p.x, p.y, p.z, { ry: p.face + PI / 2 }); this.clocks.push({ x: p.x, y: p.y + h + 0.42, z: p.z, ry: p.face + PI / 2 }); }

  /** Path over the rails from the station road down to the lake, with crosses, lamps and boards. */
  _walk() {
    const { pl, g, W } = this, s = WALK, y = this.bed(s); for (const lat of [0, SIDING.lat]) { const p = this.at(s, lat); pl.solids.put(N.deckBoards(3.4), p.x, y, p.z, { ry: yaw(p.tx, p.tz), hit: false }); }
    const a = this.at(s, -4.2), b = this.at(s, 9.2); for (const [p, f, l] of [[a, 1, -4.2], [b, -1, 9.2]]) { const e = this.at(s + 2.6, l); pl.put(N.crossSign(), e.x, e.z, yaw(-p.nx * f, -p.nz * f)); const e2 = this.at(s - 2.6, l); pl.put(M.sign([['tri', 'train', 0.7, 0.875]]), e2.x, e2.z, yaw(-p.nx * f, -p.nz * f)); }
    const A = this.at(s, -2.2), B = this.at(s, 7.2), road = this.S.net.byRoad.grevas3.road.path.near(A.x, A.z, 60, -1, {}), r = this.S.net.byRoad.grevas3.road.path.at(road.s, {}), pts = [], up = [r.x + (A.x - r.x) * (4 / road.d), r.z + (A.z - r.z) * (4 / road.d)]; const n = Math.max(3, Math.round(Math.hypot(up[0] - A.x, up[1] - A.z) / 2)); for (let i = 0; i <= n; i++) pts.push([lerp(up[0], A.x, i / n), lerp(up[1], A.z, i / n)]); if (pts.length > 2) g.way(pts, 2.2, { type: TY.TRODDEN }); this.walkIn = pts;
    // down to the ice, along the slope in one bend
    const end = [1420, 716], q = [], m = [lerp(B.x, end[0], 0.5) + 7, lerp(B.z, end[1], 0.5) - 2]; for (let i = 0; i <= 22; i++) { const t = i / 22, k = 1 - t; q.push([k * k * B.x + 2 * k * t * m[0] + t * t * end[0], k * k * B.z + 2 * k * t * m[1] + t * t * end[1]]); } g.way(q, 2, { type: TY.PATH, banks: 0.24 }); this.walkOut = q; g.sheet(TY.TRODDEN, 5, 5, (r2, c, o) => { const p = this.at(s + (c / 4 - 0.5) * -3.2, lerp(-2.4, 7.4, r2 / 4)); o.x = p.x; o.z = p.z; o.abs = true; o.y = Math.max(W.heightAt(p.x, p.z) + 0.04, y + 0.07); o.lat = c / 4 * 3.2; o.hw = 3.2; o.al = r2 * 2.4; o.cv = 0; o.j = o.ex = 0; });
    for (const l of [-5, 11]) { const p = this.at(s + 1.9, l); pl.lamp('low', p.x, p.z, 0); }
  }
  /** Where the river leaves the lake the line stands on a stone vault: parapets above, arched mouths with ice in both slopes. */
  _culvert() {
    const { pl, W } = this, s = CULVERT; for (const f of [-1, 1]) { const q = []; for (let i = -4; i <= 4; i++) { const p = this.at(s + i * 2, f * 3.0); q.push({ x: p.x, z: p.z, nx: -p.nx * f, nz: -p.nz * f, h: 0.75, y: this.bed(s + i * 2) - 0.2 }); } pl.run(q, (k) => M.wallRun(k, { t: 0.5 }), { take: 0.6 });
      let d = 6; for (; d < 20; d += 0.5) { const p = this.at(s, f * d); if (W.heightAt(p.x, p.z) < this.bed(s) - 2.3) break; } const p = this.at(s, f * d), Y = W.heightAt(p.x, p.z) - 0.25; pl.solids.put(M.culvert(), p.x, Y, p.z, { ry: yaw(p.nx * f, p.nz * f) }); pl.take(p.x, p.z, 4); this._spur(s, f, d, Y + 2.78); (this.culverts ||= []).push([p.x, p.z]); const pts = []; for (let i = 0; i < 9; i++) { const e = this.at(s + 3 * Math.sin(i * 0.6) * (i / 9), f * (d + 0.6 + i * 2.1)); pts.push([e.x, e.z]); } this.g.way(pts, 2.6, { type: TY.RINK, y: 0.035 }); }
  }
  /** Ground between the line and a head wall d metres beside it: level with the wall, falling off around the wing walls. */
  _spur(s, f, d, y) {
    const W = this.W, g = this.g, q = this.at(s, 0), dx = q.nx * f, dz = q.nz * f, rx = -dz, rz = dx, base = (x, z) => W.heightAt(x, z), B = 2.75, R1 = 4.6, D = d - 0.12, pt = (a, b) => [q.x + dx * a + rx * b, q.z + dz * a + rz * b];
    const top = (a, b) => { const [x, z] = pt(a, b), h = base(x, z), o = Math.abs(b) - B; if (a > D && o < (a - D) * 0.5) return -Infinity; const k = smooth(R1, 0, Math.hypot(Math.max(0, o), Math.max(0, a - D))); return Math.max(h, h + (y - h) * k); }; let a0 = 4.2; while (a0 < d - 3 && base(...pt(a0, 0)) > y - 0.12) a0 += 0.5; a0 -= 1.5;
    const row = (o, a, b, out) => { [o.x, o.z] = pt(a, b); o.abs = true; o.y = Math.max(top(a, b), base(o.x, o.z)) + (out ? -0.06 : 0.05 + 0.05 * noise2(o.x, o.z)); o.lat = b; o.al = a; o.hw = 9; o.cv = o.j = o.ex = 0; }, U = [-B - R1, -6.2, -5.2, -4.3, -3.5, -B, -1.2, 0, 1.2, B, 3.5, 4.3, 5.2, 6.2, B + R1];
    g.sheet(TY.FRESH, 9, U.length, (r, c, o) => row(o, lerp(a0, D, r / 8), U[c], r === 0 || c === 0 || c === U.length - 1)); for (const e of [-1, 1]) g.sheet(TY.FRESH, 7, 6, (r, c, o) => { const k = e > 0 ? 1 - c / 5 : c / 5, an = k * 1.08, l = R1 * r / 6; row(o, D + Math.sin(an) * l, e * (B + Math.cos(an) * l), r === 6); });
    const X = [], Z = []; for (const a of [a0, d + R1]) for (const b of [-B - R1, B + R1]) { const [x, z] = pt(a, b); X.push(x); Z.push(z); } W.addPatch({ minX: Math.min(...X), maxX: Math.max(...X), minZ: Math.min(...Z), maxZ: Math.max(...Z), surface: 0, height: (x, z) => { const u = x - q.x, v = z - q.z, a = u * dx + v * dz, b = u * rx + v * rz; if (a < a0 || Math.abs(b) > B + R1) return -Infinity; const h = top(a, b); return h > base(x, z) + 0.01 ? h : -Infinity; } });
  }
  /** Snow the rail plough threw aside. */
  banks() {
    const n = Math.floor(P.length / 2.5), stops = STOPS; for (const f of [-1, 1]) { const L = { n, x: new Float32Array(n), z: new Float32Array(n), nx: new Float32Array(n), nz: new Float32Array(n), c: new Float32Array(n), lim: new Float32Array(n).fill(9) }, H = new Float32Array(n); for (let i = 0; i < n; i++) { const s = f > 0 ? i * 2.5 : P.length - i * 2.5, p = this.at(s, f * 2.15); L.x[i] = p.x; L.z[i] = p.z; L.nx[i] = p.nx * f; L.nz[i] = p.nz * f; L.c[i] = i * 2.5; let h = 0.34 + 0.24 * noise2(p.x / 11, p.z / 11) + 0.1 * noise2(p.x / 3, p.z / 3); if (f > 0 && s < SIDING.s2 + 4) h = 0; for (const q of stops) if (f === q.side) h *= Math.max(1 - smooth(q.s0 - 12, q.s0 - 8, s), smooth(q.s1 + 8, q.s1 + 12, s)); h *= smooth(2.5, 6, Math.abs(s - WALK)) * smooth(9, 13, Math.abs(s - CULVERT)); H[i] = h < 0.05 ? 0 : h; } this.g.bank(L, H, () => 0, (h) => 0.9 + h * 2.2, 0.2); }
  }
  /** Hands of all station clocks, moved once a minute. */
  finish(group) {
    if (!this.clocks.length) return; const n = this.clocks.length * 4, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 12).fill(0), 3)); const ix = []; for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(ix); this.hands = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.5, side: THREE.DoubleSide })); this.hands.name = 'street-clock-hands'; this.hands.frustumCulled = false; this.hands.matrixAutoUpdate = false; group.add(this.hands); this.minute = -1;
  }
  update(eye) {
    const h = this.hands; if (!h) return; const c0 = this.clocks[0], near = this.clocks.some((c) => Math.abs(c.x - eye.x) + Math.abs(c.z - eye.z) < 160); h.visible = near; void c0; const m = Math.floor((G.tod || 0) * 60); if (!near || m === this.minute) return; this.minute = m; const a = h.geometry.attributes.position.array, nn = h.geometry.attributes.normal.array; let k = 0;
    for (const c of this.clocks) for (const f of [0, PI]) { const ry = c.ry + f, ux = Math.cos(ry), uz = -Math.sin(ry), fx = Math.sin(ry), fz = Math.cos(ry); for (const [ang, len, w, d] of [[(m % 720) / 720 * TAU, 0.24, 0.024, 0.107], [(m % 60) / 60 * TAU, 0.36, 0.015, 0.112]]) { const s = Math.sin(ang), q = Math.cos(ang); for (const [e, t] of [[-w, -0.06], [w, -0.06], [w * 0.7, len], [-w * 0.7, len]]) { const u = s * t + q * e, v = q * t - s * e; a[k] = c.x + ux * u + fx * d; a[k + 1] = c.y + v; a[k + 2] = c.z + uz * u + fz * d; nn[k] = fx; nn[k + 1] = 0; nn[k + 2] = fz; k += 3; } } } h.geometry.attributes.position.needsUpdate = h.geometry.attributes.normal.needsUpdate = true;
  }
}
void landmark;
