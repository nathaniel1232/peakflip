// Everything that leads from the street to a house: drives, trodden yards, footpaths with stairs, the square at the station, the
// walk beside the lake road and the shovelled paths to the front doors. Lines come from streets-paths.js.
import { G } from '../core/G.js';
import { landmark } from './layout.js';
import { SURF } from './heightfield.js';
import { arc, attach } from './streets-dress.js';
import { PATHS, COURTS, track, side, rounded } from './streets-paths.js';
import { TY } from './streets-mat.js';
import { STOPS } from './streets-rail.js';
import * as M from './streets-models.js';
import { clamp, lerp, smooth, noise2, hash2 } from '../core/math.js';

const PI = Math.PI, yaw = (x, z) => Math.atan2(x, z);
/** Roads without a pavement that have a trodden walk beyond the snow bank: [road, side]. They follow each other around the corners. */
const FOOT = [['grevas2', 1], ['grevas2b', 1], ['grevas2c', 1], ['grevas2d', 1], ['grevas2e', 1], ['grevas3', 1], ['cresta', 1], ['suvretta1', -1]];

export class Ways {
  constructor(S) { Object.assign(this, { S, W: S.world, net: S.net, pl: S.place, g: S.ground, T: S.town }); this.lines = []; this.cells = new Set(); this.flights = 0; }
  build() { for (const id in PATHS) this._path(id, PATHS[id]); for (const id in COURTS) this._court(id, COURTS[id]); { const l = landmark.signalbase, s = Math.sin(l.rot), c = Math.cos(l.rot), at = (u, v) => [l.x + u * c + (l.d / 2 + v) * s, l.z - u * s + (l.d / 2 + v) * c]; this._line('signalbase', [at(-6.4, 33.5), at(-5, 26), at(-2, 17), at(-1, 9), at(-0.6, 4)], 1.6, { exact: 1, first: 12 }); } this._station(); this._foot(); this._terrace(); this._clear(); }
  /** Remembers a polyline for the walk graph and keeps other things away from it. */
  _line(id, pts, w, o = {}) { this.lines.push({ id, pts, w, ...o }); const r = Math.max(0.7, w / 2 + 0.1); for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i]; if (!o.soft) this.pl.take(x, z, r); const n = Math.ceil(w / 2 + 1.2); for (let a = -n; a <= n; a += 1) for (let b = -n; b <= n; b += 1) if (a * a + b * b <= n * n) this.cells.add(Math.round(x + a) * 8192 + Math.round(z + b)); } return pts; }

  _path(id, p) {
    const { g, pl, W } = this, drive = p.kind === 'drive', P = track(this.net, p, 2), n = P.length; this._line(id, P, p.w, { drive, first: p.first, last: p.last });
    if (drive) { g.way(P, p.w, { type: TY.ASPHALT, cv: 0.3 + 0.16 * hash2(id.length, 3, 7), banks: 0.42, C: 7, ends: 2.2, seed: id.length }); return; }
    // where it is steep there are stairs, everywhere else trodden snow
    const fl = p.steps ? this._flights(track(this.net, p, 0.5), p.steps, p.w) : []; let a = 0; const cut = (i) => fl.some((f) => { const c = i * 2; return c > f.c0 - 0.4 && c < f.c1 + 0.4; }); for (let i = 0; i <= n; i++) if (i === n || cut(i)) { if (i - a >= 2) g.way(P.slice(Math.max(0, a - 1), Math.min(n, i + 1)), p.w, { type: TY.PATH, banks: p.w > 2.1 ? 0.3 : 0.24, C: 5, ends: 1, seed: id.length + a }); a = i + 1; }
    for (const f of fl) this._flight(f, p.w);
    if (p.logs) for (let i = 1, h = W.heightAt(...P[0]), y0 = h; i < n; i++) for (let k = 0; k < 4; k++) { const t = k / 4, x = lerp(P[i - 1][0], P[i][0], t), z = lerp(P[i - 1][1], P[i][1], t), y = W.heightAt(x, z), c = (i - 1 + t) * 2; if (Math.abs(y - y0) < 0.17 || fl.some((f) => c > f.c0 - 0.5 && c < f.c1 + 0.5)) continue; y0 = y; { const tx = P[i][0] - P[i - 1][0], tz = P[i][1] - P[i - 1][1], l = Math.hypot(tx, tz) || 1, lx = tz / l * p.w / 2, lz = -tx / l * p.w / 2; pl.put(logStep(p.w), x, z, yaw(tx, tz), { hit: false, seed: 0.3, rz: Math.atan2(W.heightAt(x + lx, z + lz) - W.heightAt(x - lx, z - lz), p.w) }); } }
    if (p.lamps) for (let i = 4, k = 0; i < n - 2; i += Math.round(p.lamps / 2), k++) { const q = P[i], b = P[i + 1], l = Math.hypot(b[0] - q[0], b[1] - q[1]) || 1, s = (k % 2 ? 1 : -1) * (p.w / 2 + 0.55), x = q[0] - (b[1] - q[1]) / l * s, z = q[1] + (b[0] - q[0]) / l * s; if (!this.net.houseAt(x, z, 0.4) && !this.pl._onRoad(x, z, 1)) pl.lamp('low', x, z, 0); }
    for (const c of p.seats || []) { const i = Math.min(n - 2, Math.round(c / 2)), q = P[i], b = P[i + 1], l = Math.hypot(b[0] - q[0], b[1] - q[1]) || 1; let best = null; for (const s of [-1, 1]) { const nx = -(b[1] - q[1]) / l * s, nz = (b[0] - q[0]) / l * s, h = W.heightAt(q[0] + nx * 12, q[1] + nz * 12); if (!best || h < best.h) best = { h, nx, nz }; } const d = p.w / 2 + 0.75, x = q[0] - best.nx * d, z = q[1] - best.nz * d; pl.bench(x, z, yaw(best.nx, best.nz), 0); }
  }
  /** Straight pieces of stairs along a finely divided path wherever it climbs more than k. */
  _flights(P, k, w) {
    const W = this.W, n = P.length, S = 0.5, y = P.map((p) => W.heightAt(p[0], p[1])), g = y.map((_, i) => { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); return (y[b] - y[a]) / ((b - a) * S); }), out = []; let i = 0;
    while (i < n) { if (Math.abs(g[i]) < k) { i++; continue; } const sg = Math.sign(g[i]); let j = i; while (j < n - 1 && g[j + 1] * sg > k * 0.72) j++; let a = i; while (a > 0 && g[a - 1] * sg > k * 0.72 && !(out.length && a <= out[out.length - 1].j + 1)) a--; if (Math.abs(y[j] - y[a]) > 0.5) { const m = Math.max(1, Math.ceil((j - a) * S / 3.8)), K = Array.from({ length: m + 1 }, (_, q) => Math.round(a + (j - a) * q / m)), Y = K.map((q) => y[q] + 0.03);
        for (let r = 0; r < 3; r++) for (let q = 0; q < m; q++) { let e = 0; const A = P[K[q]], B = P[K[q + 1]], l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = -(B[1] - A[1]) / l, nz = (B[0] - A[0]) / l; for (let t = 0; t <= 1.001; t += 0.125) for (const u of [-w / 2, 0, w / 2]) e = Math.max(e, W.heightAt(lerp(A[0], B[0], t) + nx * u, lerp(A[1], B[1], t) + nz * u) - lerp(Y[q], Y[q + 1], t)); if (e > 0.01) { Y[q] += Math.min(e, 0.3); Y[q + 1] += Math.min(e, 0.3); } }
        for (let q = 0; q < m; q++) out.push({ a: [P[K[q]][0], Y[q], P[K[q]][1]], b: [P[K[q + 1]][0], Y[q + 1], P[K[q + 1]][1]], c0: K[q] * S, c1: K[q + 1] * S, j }); } i = j + 1; }
    return out;
  }
  _flight(f, w) { let { a, b } = f; if (b[1] < a[1]) [a, b] = [b, a]; const run = Math.hypot(b[0] - a[0], b[2] - a[2]), dy = b[1] - a[1]; if (dy < 0.12) return; this.pl.solids.put(M.stairs(+dy.toFixed(2), +run.toFixed(2), w), a[0], a[1], a[2], { ry: yaw(b[0] - a[0], b[2] - a[2]), seed: 0.3 }); this.W.addRamp({ a, b, w: w + 0.1, surface: SURF.ROAD, data: { kind: 'stairs' } }); this.flights++; }

  /** Trodden, gritted snow in front of a house */
  _court(id, [u0, u1, v0, v1]) {
    const l = landmark[id], s = Math.sin(l.rot), c = Math.cos(l.rot), at = (u, v) => [l.x + u * c + (l.d / 2 + v) * s, l.z - u * s + (l.d / 2 + v) * c], R = Math.round((v1 - v0) / 0.8) + 1, C = Math.round((u1 - u0) / 1.1) + 1; (this.courts ||= {})[id] = { at, u0, u1, v0, v1 };
    this.g.sheet(TY.TRODDEN, R, C, (r, k, o) => { const u = lerp(u1, u0, k / (C - 1)), v = lerp(v0, v1, r / (R - 1)), [x, z] = at(u, v); o.x = x; o.z = z; o.y = 0.021; o.lat = Math.min(u - u0, u1 - u, v1 - v) ; o.hw = 25; o.al = r * 2; o.cv = 0; o.j = 0; o.ex = 1; });
    // no snow bank of a street runs through a yard, and no tree stands in it
    for (const L of this.net.lines) for (let i = 0; i < L.n; i++) { const dx = L.x[i] - l.x, dz = L.z[i] - l.z, u = dx * c - dz * s, v = dx * s + dz * c - l.d / 2; if (u > u0 && u < u1 && v > v0 && v < v1 + 1) L.gap[i] = 1; } for (let u = u0 - 1; u <= u1 + 1; u += 1) for (let v = v0; v <= v1 + 1; v += 1) { const [x, z] = at(u, v); this.cells.add(Math.round(x) * 8192 + Math.round(z)); }
  }
  /** In front of the lift stations: light, flags, a bench, room for skis. Runs when the houses stand. */
  yards() {
    const { pl, T } = this, at = (id, u, v) => { const l = landmark[id], s = Math.sin(l.rot), c = Math.cos(l.rot), V = l.d / 2 + v; return [l.x + u * c + V * s, l.z - u * s + V * c, l.rot]; }, lamp = (id, u, v, a) => { const [x, z, r] = at(id, u, v); if (pl.free(x, z, 0.5, 5)) pl.lamp('mast', x, z, r + a); }, flag = (id, u, v, k, h = 7) => { const [x, z, r] = at(id, u, v); if (pl.claim(x, z, 0.5)) pl.put(M.flagPole(k, h), x, z, r); }, rack = (id, u, v, a = 0) => { const [x, z, r] = at(id, u, v); if (pl.claim(x, z, 1.3)) pl.rack(x, z, r + a, 6); }, bench = (id, u, v, a = 0) => { const [x, z, r] = at(id, u, v); if (pl.claim(x, z, 1)) pl.bench(x, z, r + a, 0); };
    for (const [u, v, a] of [[-18, 9, PI / 2], [-18, 25, PI / 2], [20, 14, -PI / 2], [20, 30, -PI / 2]]) lamp('signalbase', u, v, a); for (const [u, k] of [[13, 'ban_winter'], [15.6, 'swiss'], [18.2, 'graub']]) flag('signalbase', u, 5.5, k); rack('signalbase', 6.5, 8.5); rack('signalbase', 9.2, 8.5); bench('signalbase', 12.6, 8.6, 0); bench('signalbase', -14.6, 9.5, PI / 2);
    lamp('celbase', -14, 13, PI); lamp('celbase', 13, 13.5, PI); for (const [u, k] of [[10.5, 'swiss'], [13, 'ban_winter']]) flag('celbase', u, 8, k); bench('celbase', 9, 11, 0); lamp('chantarella', -12, 11, PI); lamp('chantarella', 12, 11, PI); bench('chantarella', 9, 9.5, 0); void T;
  }
  /** Parapet where the yard of the Kuhlhorn ends above the slope */
  _terrace() {
    for (const [id, v, u0, u1] of [['kulm', 8.75, -31, 31], ['police', 9.9, -13, 13]]) { const l = landmark[id], s = Math.sin(l.rot), c = Math.cos(l.rot); let P = []; const end = () => { if (P.length > 2) this.pl.run(P, (q) => M.wallRun(q, { t: 0.42, icy: true }), { take: 0.4 }); P = []; }; for (let u = u0; u <= u1; u += 2) { const V = l.d / 2 + v, x = l.x + u * c + V * s, z = l.z - u * s + V * c; if (this.lines.some((q) => q.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < q.w / 2 + 1.3))) { end(); continue; } P.push({ x, z, nx: s, nz: c, h: 0.75, y: l.y }); if (P.length === 8) { const k = P[7]; end(); P.push(k); } } end(); }
  }

  /** Flat ground north-east of the station, level with the road: taxis, bus sign, clock, stairs down to the trains. */
  _station() {
    const { g, pl, W, T, S } = this, O = [1400, 640], e = [0.895, -0.446], f = [0.446, 0.895], at = (a, b) => [O[0] + e[0] * a + f[0] * b, O[1] + e[1] * a + f[1] * b], ry = yaw(e[0], e[1]), rd = yaw(-f[0], -f[1]), L = side(this.net, ['grevas3', 1]); this.yard = { at };
    for (const Q of [L, L.prev]) if (Q) for (let i = 0; i < Q.n; i++) { const a = (Q.x[i] - O[0]) * e[0] + (Q.z[i] - O[1]) * e[1]; if (a > -19 && a < 19) Q.gap[i] = Math.max(Q.gap[i], smooth(-19, -16, a) * smooth(19, 16.5, a)); }
    const edge = []; for (const Q of [L.prev, L]) if (Q) for (let i = 0; i < Q.n; i++) { const a = (Q.x[i] - O[0]) * e[0] + (Q.z[i] - O[1]) * e[1], b = (Q.x[i] - O[0]) * f[0] + (Q.z[i] - O[1]) * f[1]; if (a > -14 && a < 24 && Math.abs(b) < 16) edge.push([a, b]); } edge.sort((p, q) => p[0] - q[0]); const rim = (a) => { let i = 0; while (i < edge.length - 2 && edge[i + 1][0] < a) i++; const [p, q] = [edge[i], edge[i + 1]]; return lerp(p[1], q[1], clamp((a - p[0]) / Math.max(0.01, q[0] - p[0]), 0, 1)); };
    g.sheet(TY.TRODDEN, 9, 24, (r, k, o) => { const a = lerp(19, -9, k / 23), b0 = rim(a) + 0.06, b = lerp(b0, 22, r / 8), [x, z] = at(a, b); o.x = x; o.z = z; o.y = 0.02; o.lat = Math.min(a + 9, 19 - a, 22 - b, 6); o.hw = 25; o.al = r * 2; o.cv = 0; o.j = 0; o.ex = 1; });
    for (let i = 0; i < 4; i++) { const [x, z] = at(-3.6 + i * 5.5, 9.4); pl.take(x - e[0], z - e[1], 1.3); pl.take(x + e[0], z + e[1], 1.3); T.parking.push({ x, y: W.heightAt(x, z), z, rot: ry, kind: 'taxi', fill: i < 3 ? 0.92 : 0.45 }); }
    { const [x, z] = at(17.2, 7.8); pl.put(M.parkSign ? M.sign([['rect', 'park_taxi', 0.6, 1 / (S.rect('park_taxi')?.aspect || 1)]]) : M.bollard(), x, z, ry + PI); pl.take(x, z, 0.4); } { const [x, z] = at(4.6, 14.6); pl.solids.put(M.clockPole(3.6), x, W.heightAt(x, z), z, { ry: ry + PI / 2 }); S.rail.clocks?.push({ x, y: W.heightAt(x, z) + 4.02, z, ry: ry + PI / 2 }); pl.take(x, z, 0.5); }
    for (const [a, b, n, m] of [[-8.6, 7.2, 'one_l', 3], [18.4, 7, 'noentry', 1]]) { const [x, z] = at(a, b); pl.put(M.sign([m > 1 ? ['rect', n, 0.9, 0.3] : ['disc', n, 0.6, 0.6]]), x, z, m > 1 ? rd : ry); pl.take(x, z, 0.4); } for (const [a, b] of [[-6.5, 6.2], [9, 14.4], [18, 14]]) { const [x, z] = at(a, b); pl.lamp('mast', x, z, rd + PI); } for (const [a, b, r] of [[1, 14.8, 0], [12.5, 15, 0]]) { const [x, z] = at(a, b); pl.bench(x, z, rd + r, 0); } { const [x, z] = at(-6.4, 9.2); pl.put(M.wayPost(['way_centre_l', 'way_baths_l'], ['way_lake_r']), x, z, rd + PI / 2); pl.take(x, z, 0.5); } { const [x, z] = at(15.4, 14.8); pl.put(M.bin(), x, z, rd); pl.take(x, z, 0.4); } { const [x, z] = at(-1.6, 15); pl.put(M.cityframe('lifts', 'derby'), x, z, rd); pl.take(x, z, 0.8); }
    // stairs down to the yard behind the station and on to the platform
    const foot = STOPS[0].stairs?.[1]?.a || [1377, 0, 674], A = [1392.6, 658.2], B = [1386.4, 661.4], y1 = W.heightAt(...A) + 0.03, y0 = W.heightAt(...B) + 0.02; this._flight({ a: [B[0], y0, B[1]], b: [A[0], y1, A[1]] }, 3); const P = [at(-0.5, 5.2), at(-1.5, 12.4), [1394.8, 657], A, B, [1383.8, 663.4], [1380.4, 668.2], [foot[0], foot[2]]]; this._line('station', P, 2.4, { exact: 1 }); g.way(rounded([at(-2.4, 9.5), at(-3.4, 13), [1395.2, 656.8], [1392.5, 658.3]], 1.5), 2.6, { type: TY.TRODDEN, C: 5 }); g.way([[1386, 661.6], [1383.8, 663.4], [1380.4, 668.2], [foot[0], foot[2]]], 2.6, { type: TY.TRODDEN, C: 5 });
  }

  /** A trodden walk along the roads that have no pavement, behind the snow of the plough. It joins the road where houses stand close. */
  _foot() {
    const W = this.W, done = new Set(); for (const [id, s] of FOOT) {
      let L = side(this.net, [id, s]); if (done.has(L)) continue; const pts = [], use = []; for (let k = 0; k < 9 && L && !L.walk; k++, L = L.next) { if (done.has(L)) break; done.add(L); use.push(L); }
      const first = use[0], last = use[use.length - 1], total = use.reduce((a, l) => a + l.len, 0); let c0 = 0; const raw = []; for (const l of use) { for (let c = l === first ? 0 : 1.25; c <= l.len; c += 2.5) { const i = l.at(c, 0, {}).i, f = l.free[i], q = l.at(c, 4.7, {}), st = Math.abs(W.heightAt(...Object.values(l.at(c, 5.6, {})).slice(0, 2)) - W.heightAt(...Object.values(l.at(c, 3.8, {})).slice(0, 2))) / 1.8; let d = f < 1.2 ? -1.9 : f < 2.6 ? -0.75 : f < 6 ? f - 1.3 : st > 0.42 ? 1.4 : 4.7; if (l.gap[i] > 0.6 && Math.abs(q.x - 1400) < 26 && Math.abs(q.z - 646) < 24) d = 2.6; raw.push({ l, c, i, d, C: c0 + c }); } c0 += l.len; }
      for (const r of raw) { const a = first.prev?.walk ? smooth(0, 10, r.C) : 1, b = last.next?.walk ? smooth(0, 10, total - r.C) : 1; r.d = lerp(1.5, r.d, Math.min(a, b)); } for (let pass = 0; pass < 2; pass++) { for (let i = 1; i < raw.length; i++) raw[i].d = Math.min(raw[i].d, raw[i - 1].d + 0.95); for (let i = raw.length - 2; i >= 0; i--) raw[i].d = Math.min(raw[i].d, raw[i + 1].d + 0.95); }
      const po = (r) => r.l.at(r.c, r.d, {}); for (let k = 0; k < 8; k++) for (let i = 1; i < raw.length; i++) { const A = po(raw[i - 1]), B = po(raw[i]); if (!this.net.clear(A.x, A.z, B.x, B.z, 0.4)) { raw[i].d -= 0.35; raw[i - 1].d -= 0.35; } }
      let run = []; const end = () => { if (run.length > 3) this.g.way(run, 1.7, { type: TY.PATH, banks: 0.12, C: 5, ends: 3, seed: run.length }); run = []; }; for (const r of raw) { const p = r.l.at(r.c, r.d, {}); pts.push([p.x, p.z]); if (r.d < 4 && r.d > -0.6) { for (let i = Math.max(0, r.i - 1); i <= Math.min(r.l.n - 1, r.i + 2); i++) r.l.gap[i] = Math.max(r.l.gap[i], 0.88); } if (r.d > 0.6) { run.push([p.x, p.z]); if (run.length === 24) { const k = run[23], j = run[22]; this.g.way(run, 1.7, { type: TY.PATH, banks: 0.12, C: 5, ends: 0.01, soft: false, seed: 5 }); run = [k]; void j; } } else end(); } end(); this._line('foot-' + id, pts, 1.6, { join: true });
    }
    // the road up to the middle station has no room for a walk: people keep to its edge
    const q = this.net.byRoad.chantarella.right, e = []; for (let c = 0; c <= q.len; c += 5) { const p = q.at(c, -0.7, {}); e.push([p.x, p.z]); } this._line('edge-chantarella', e, 1, { soft: true, join: true });
  }

  /** Trees on the new paths go away (the forest was planted before). */
  _clear() {
    const F = G.forest, C = this.cells; this.cleared = 0; if (!F?.d || !F.chunks) return; const inside = (x, z) => C.has(Math.round(x) * 8192 + Math.round(z)); try { const d = F.d; for (let o = 0; o + 11 < d.length; o += 12) if (inside(d[o], d[o + 2])) { d[o] = 1e5; d[o + 4] = d[o + 5] = 0; this.cleared++; } for (const c of F.chunks) { const a = c.m.geometry.getAttribute('iA')?.data; if (!a || a.stride !== 10) continue; let hit = 0; for (let o = 0; o < a.array.length; o += 10) if (inside(a.array[o], a.array[o + 2])) { a.array[o] = 1e5; a.array[o + 4] = a.array[o + 5] = 0; hit++; } if (hit) a.needsUpdate = true; } } catch (e) { console.warn('paths: trees stay', e.message); }
  }

  /** Shovelled paths from the doors to the street. Runs when all houses are there. */
  doors(list) {
    let n = 0; for (const d of list) { if (PATHS[d.landmark]) continue; const fx = Math.sin(d.rot), fz = Math.cos(d.rot), f = attach(this.net, d.x, d.z, d.rot, 24); if (!f) continue; const L = f.line, c = L.c[f.i], a = [d.x + fx * 0.4, d.z + fz * 0.4], e = L.pw[f.i] > 0.6 ? L.inset[f.i] + L.pw[f.i] - 0.15 : -0.3, p = L.at(c, e, {}), l = Math.hypot(p.x - a[0], p.z - a[1]); if (l < 0.6 || !this.net.clear(a[0] + fx * 0.6, a[1] + fz * 0.6, p.x, p.z, 0.1)) continue; const w = clamp((d.w || 1.1) + 0.45, 1.35, 5), m = Math.max(2, Math.round(l / 1.4)), gate = this.S.gates.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 9 && Math.hypot(q.x - a[0], q.z - a[1]) < 14), e2 = gate && L.at(L.c[f.i] + ((gate.x - p.x) * p.tx + (gate.z - p.z) * p.tz), e, {}), P = gate ? rounded([a, [a[0] + fx * 1.2, a[1] + fz * 1.2], [gate.x + gate.nx * 2, gate.z + gate.nz * 2], [gate.x - gate.nx * 1.2, gate.z - gate.nz * 1.2], [e2.x, e2.z]], 1.4) : Array.from({ length: m + 1 }, (_, i) => { const t = i / m, b = 0.35 * Math.sin(t * PI) * (hash2(d.x | 0, d.z | 0, 9) - 0.5) * Math.min(1, l / 6); return [lerp(a[0], p.x, t) + p.nz * b, lerp(a[1], p.z, t) - p.nx * b]; }); this.g.way(P, w, { type: d.kind === 'gate' ? TY.TRODDEN : TY.PATH, banks: l > 1.6 ? 0.2 + 0.14 * hash2(d.x | 0, d.z | 0, 4) : 0, C: 4, ends: 0.7, seed: n % 17 }); n++; } this.nDoors = n; return n;
  }
}
void clamp; void noise2; void arc;
/** Round timber across a steep path, half under the snow */
const logStep = (w) => M.model('logstep' + w, (m) => { m.s(0x4a3a2c, 'wood', { l: 0, e: 0.5 }); m.cyl(0.09, 0.09, w * 0.96, w * 0.48, 0, 0, { n: 8, rz: PI / 2, caps: 'tb' }); });
