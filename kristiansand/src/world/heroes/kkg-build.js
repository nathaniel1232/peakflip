// Walls, floors, ceilings, stairs and all other fixed parts of the inside, written from the plan. One mesh per wing and storey.
// Every room draws the inner side of its own box; whatever lies between two rooms (jambs, thresholds, sills) belongs to the hole in the wall.
import { Shell } from '../shell.js';
import { KS } from './kkg-mat.js';
import * as P from './kkg-plan.js';
import { rnd } from '../data.js';

export const COL = { white: 0xf2f2ef, grey: 0xbdbebc, dusty: 0x8d8f8d, dark: 0x46484a, light: 0xd3d1ca, frame: 0x3b4043, birch: 0xd9bd92, oak: 0xb98f5e, steel: 0xb9bdbf, accent: 0xe0a52e, teal: 0x3f7f86, red: 0xb8452f };
/** Box between two corners. skip: faces to leave out, written as 'u-' 'u+' 'v-' 'v+' 'y-' 'y+'. */
export function slab(S, u0, y0, v0, u1, y1, v1, skip = '') {
  if (u1 < u0) [u0, u1] = [u1, u0]; if (v1 < v0) [v0, v1] = [v1, v0];
  if (!skip.includes('v+')) S.quad([u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1], u0, y0); if (!skip.includes('v-')) S.quad([u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0], -u1, y0);
  if (!skip.includes('u+')) S.quad([u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1], -v1, y0); if (!skip.includes('u-')) S.quad([u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0], v0, y0);
  if (!skip.includes('y+')) S.quad([u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0], u0, -v1); if (!skip.includes('y-')) S.quad([u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1], u0, v0);
}
export const up = (S, u0, v0, u1, v1, y) => S.quad([u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0], u0, -v1), down = (S, u0, v0, u1, v1, y) => S.quad([u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1], u0, v0);
/** Upright rectangle on side s of a room (n e s w), looking into the room: from a to b along the wall, i metres in front of it. */
export function face(S, r, s, a, b, y0, y1, i = 0, uv = null) {
  const p = s === 'n' ? r.v0 + i : s === 's' ? r.v1 - i : s === 'w' ? r.u0 + i : r.u1 - i, q = (t, y) => (s === 'n' || s === 's' ? [t, y, p] : [p, y, t]), [l, h] = s === 'n' || s === 'e' ? [a, b] : [b, a], A = uv || [s === 'n' || s === 'e' ? a : -b, y0, b - a, y1 - y0]; S.quad(q(l, y0), q(h, y0), q(h, y1), q(l, y1), A[0], A[1], A[2], A[3]);
}
/** Print on a wall: middle c along the wall, height y of its middle. */
export function print(S, r, s, c, y, w, h, uv, i = 0.012, ro = 0.6, frame = null) { if (frame !== null) { S.set(KS.PLAIN, 120, frame); box3(S, r, s, c - w / 2 - 0.025, c + w / 2 + 0.025, y - h / 2 - 0.025, y + h / 2 + 0.025, 0, i + 0.012); i += 0.013; } S.set(KS.PRINT, ro * 255, 0xffffff); face(S, r, s, c - w / 2, c + w / 2, y - h / 2, y + h / 2, i, uv); }
/** Box on a wall that sticks out from i0 to i1. */
export function box3(S, r, s, a, b, y0, y1, i0, i1, skip = '') { const f = (i) => (s === 'n' ? r.v0 + i : s === 's' ? r.v1 - i : s === 'w' ? r.u0 + i : r.u1 - i), p = f(i0), q = f(i1); if (s === 'n' || s === 's') slab(S, a, y0, p, b, y1, q, skip); else slab(S, p, y0, a, q, y1, b, skip); }

// ---- the bands: white, grey and dusty grey run across floors, walls and ceilings, in one rhythm for the whole house -------------------------
const WIDE = [1.7, 0.45, 2.4, 0.9, 1.3, 0.35, 2.0, 0.7, 1.1, 0.55]; const EDGES = []; { let x = -152, i = 0; while (x < 6) { EDGES.push([x, i]); x += WIDE[i % WIDE.length]; i++; } EDGES.push([x, i]); }
/** Bands between lo and hi: cb(a, b, number). */
export function bands(lo, hi, cb) { for (let i = 0; i < EDGES.length - 1; i++) { const a = Math.max(lo, EDGES[i][0]), b = Math.min(hi, EDGES[i + 1][0]); if (b - a > 0.02) cb(a, b, EDGES[i][1]); } }
const CEIL = [COL.white, COL.dusty, COL.white, COL.grey, COL.white, COL.dusty, COL.grey, COL.white, COL.dusty, COL.white], FLOOR = [COL.light, COL.dark, 0xc9c8c2, COL.dusty, COL.light, COL.dark, 0xb9b9b4, COL.light, COL.dark, 0xc9c8c2], RISE = [[0, 0.62, COL.dusty], [0.62, 0.86, COL.white], [0.86, 1.32, COL.grey], [1.32, 2.2, COL.white], [2.2, 2.44, COL.dusty], [2.44, 9, COL.white]];
const RISE_HALL = [[0, 0.9, COL.dusty], [0.9, 1.25, COL.white], [1.25, 2.1, COL.grey], [2.1, 2.95, COL.white], [2.95, 3.3, COL.dusty], [3.3, 4.2, COL.white], [4.2, 4.5, COL.grey], [4.5, 5.6, COL.white], [5.6, 5.95, COL.dusty], [5.95, 9, COL.white]];
const FLOORS = { lino: [KS.LINO, 95, 0xc4c1b6], carpet: [KS.CARPET, 240, 0x596066], wood: [KS.WOOD, 95, 0xc79f6b, 12], tile: [KS.TILE, 90, 0xa7aaa8, 15], conc: [KS.CONC, 190, 0xa9a7a0], stone: [KS.LINO, 80, 0xb3b1a9], black: [KS.LINO, 110, 0x232325], gravel: [KS.GRAVEL, 240, 0xa39c8e] };

/** Lamps of a room: [u, v, length along u, along v]. Used for the picture and for the light map. */
export function lampsOf(r) {
  if (r._lamps) return r._lamps; const L = [], grid = (nu, nv, lu, lv) => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) L.push([r.u0 + r.w * (i + 0.5) / nu, r.v0 + r.d * (j + 0.5) / nv, lu, lv]); }, k = r.k;
  if (['class', 'lab', 'staff', 'project', 'study', 'it', 'health', 'music'].includes(k) || (k === 'office' && !r.small)) { const along = r.side === 'e' || r.side === 'w'; if (along) grid(Math.max(2, Math.round(r.w / 3)), Math.max(2, Math.round(r.d / 2.6)), 1.5, 0.2); else grid(Math.max(2, Math.round(r.w / 2.6)), Math.max(2, Math.round(r.d / 3)), 0.2, 1.5); }
  else if (r.band === 'u' && r.k !== 'hall') { const n = Math.max(1, Math.round(r.w / 3.2)); for (let i = 0; i < n; i++) L.push([r.u0 + r.w * (i + 0.5) / n, r.cv, 2.2, 0.16]); if (r.d > 5) for (let i = 0; i < n; i++) L.push([r.u0 + r.w * (i + 0.5) / n, r.v1 - 1.2, 2.2, 0.16], [r.u0 + r.w * (i + 0.5) / n, r.v0 + 1.2, 2.2, 0.16]); }
  else if (r.band === 'v') { const n = Math.max(1, Math.round(r.d / 3.2)); for (let i = 0; i < n; i++) L.push([r.cu, r.v0 + r.d * (i + 0.5) / n, 0.16, 2.2]); }
  else if (k === 'hall' || k === 'library') { grid(Math.round(r.w / 3.6), Math.round(r.d / 3.8), 0, 0); if (k === 'hall') return r._lamps = L.filter((l) => l[1] > P.TRIB.v1 - 3 || l[0] > P.TRIB.u1); }
  else if (k === 'stairs') L.push([r.u0 + 0.12, r.cv, 0, 0], [r.u1 - 0.12, r.cv, 0, 0]); else if (k === 'shaft') return r._lamps = L; else if (k === 'aud' || k === 'drama') grid(5, 3, 0, 0); else grid(Math.max(1, Math.round(r.w / 3)), Math.max(1, Math.round(r.d / 3)), r.w > r.d ? 1.2 : 0.2, r.w > r.d ? 0.2 : 1.2); return r._lamps = L;
}
/** Roof lights: [u0, v0, u1, v1]. */
export function skyOf(r) { if (r.k === 'hall') return [[-55.5, -17.6, -20, -16.6], [-55.5, -13.2, -17, -12.4], [-52, -8.6, -17, -7.4], [-55.5, -4.2, -24, -3.5]]; if (r.k === 'library') return [[-71.5, -19.4, -60.4, -18.6], [-71.5, -9.4, -60.4, -8.6]]; if (!r.sky) return []; const o = []; for (let u = r.u0 + 1.8; u < r.u1 - 1; u += 3.6) o.push([u - 0.6, r.cv - 2.4, u + 0.6, r.cv + 2.4]); return o; }

/** Writer per zone and storey. */
export function shells() { const m = new Map(); return { of(r) { const k = r.zone === 'C' ? 'C' : r.zone + r.L; let S = m.get(k); if (!S) m.set(k, S = new Shell(30000)); return S; }, m }; }
const rectsWithout = (u0, v0, u1, v1, H, cb) => { for (const [a, b, c, d] of H) { if (a >= u1 || c <= u0 || b >= v1 || d <= v0) continue; const A = Math.max(u0, a), C = Math.min(u1, c), rest = H.filter((h) => h[0] !== a || h[1] !== b); if (A > u0 + 1e-3) rectsWithout(u0, v0, A, v1, rest, cb); if (C < u1 - 1e-3) rectsWithout(C, v0, u1, v1, rest, cb); if (b > v0 + 1e-3) rectsWithout(A, v0, C, b, rest, cb); if (d < v1 - 1e-3) rectsWithout(A, d, C, v1, rest, cb); return; } cb(u0, v0, u1, v1); };

/** Plan rectangle of the two flights and the landing: [u0, v0, u1, v1], and a map from (along, across) to the plan. */
export function flightFrame(s) { const d = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[s.dir], x = [-d[1], d[0]], F = (a, b) => [s.u + d[0] * a + x[0] * b, s.v + d[1] * a + x[1] * b], W = s.w + s.eye / 2, p = F(0, -W), q = F(s.run + s.land, W); return { F, d, x, W, rect: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])] }; }
const stairIn = (r) => P.stairs.find((s) => r.k === 'stairs' && s.levels.includes(r.L) && s.u > r.u0 - 0.2 && s.u < r.u1 + 0.2 && s.v > r.v0 && s.v < r.v1);

export function buildRoom(S, r, A) {
  const y = r.y, t = r.y + r.h, st = stairIn(r), fr = st && flightFrame(st), hole = fr && r.L > st.levels[0] ? [fr.rect] : [], over = fr && r.L < st.levels[st.levels.length - 1] ? [fr.rect] : [], F = FLOORS[r.fl], hall = r.k === 'hall';
  // floor
  if (r.pit) pit(S, r); else if (hall) { const w = 1.0; bands(r.v0, r.v1, (a, b, i) => bands(r.u0, r.u1, (c, d, j) => { const over_ = (i + j) % 2; S.set(KS.LINO, 85, over_ ? FLOOR[i % 10] : FLOOR[(j * 3) % 10]); up(S, c, a, d, b, y); })); }
  else if (r.band && r.fl === 'lino') { const f = (a, b, i) => { S.set(KS.LINO, 85, FLOOR[i % 10]); if (r.band === 'v') up(S, a, r.v0, b, r.v1, y); else up(S, r.u0, a, r.u1, b, y); }; if (r.band === 'v') bands(r.u0, r.u1, f); else bands(r.v0, r.v1, f); }
  else { S.set(F[0], F[1], r.floor || F[2], F[3] || 0); if (hole.length) rectsWithout(r.u0, r.v0, r.u1, r.v1, hole, (a, b, c, d) => up(S, a, b, c, d, y)); else up(S, r.u0, r.v0, r.u1, r.v1, y - (r.k === 'shaft' ? 0.05 : 0)); }
  // walls
  for (const s of 'wens') {
    const long = s === 'n' || s === 's', lo = long ? r.u0 : r.v0, hi = long ? r.u1 : r.v1, H = P.holesOf(r, s), base = r.pit ? y - 1.75 : y;
    P.solidParts(lo, hi, base, t, H, (a, b, c, d) => {
      const same = hall || r.band === 'x' ? true : (r.band === 'u') === long;
      if (r.band && (r.fl === 'lino' || r.k === 'library')) { if (same) { for (const [p, q, col] of hall ? RISE_HALL : RISE) { const g = Math.max(c, y + p), h = Math.min(d, y + q); if (h - g > 0.01) { S.set(KS.WALL, 150, col, r.crossing ? 0 : 1); face(S, r, s, a, b, g, h); } } } else bands(a, b, (p, q, i) => { S.set(KS.WALL, 150, CEIL[i % 10], 0); face(S, r, s, p, q, c, d); }); }
      else { if (r.fl === 'tile') S.set(KS.TILE, 70, r.wall, 20); else if (r.k === 'drama' || r.k === 'aud') S.set(KS.SLAT, 170, r.k === 'aud' ? 0x7a5d40 : r.wall, 12, r.k === 'aud' ? 1 : 0); else if (r.L < 0) S.set(KS.CONC, 200, r.wall); else S.set(KS.WALL, 160, r.accent && (s === 'w' || s === 'n') ? r.wall : r.accent ? 0xeeede8 : r.wall, r.k === 'stairs' ? 1 : 0); face(S, r, s, a, b, c, d); }
      if (c < y + 0.02 && r.fl !== 'tile' && r.k !== 'shaft') { S.set(KS.PLAIN, 120, r.band ? 0x5d6062 : 0xb8b6ae); box3(S, r, s, a, b, y, y + 0.09, 0, 0.014, 'y-'); }
    });
  }
  ceiling(S, r, t, over); if (over.length) { const [a, b, c, d] = fr.rect, n = P.floorY(r.L + 1); S.set(KS.WALL, 160, 0xe9e8e3); S.quad([c, t, d], [a, t, d], [a, n, d], [c, n, d]); S.quad([a, t, b], [c, t, b], [c, n, b], [a, n, b]); S.quad([c, t, b], [c, t, d], [c, n, d], [c, n, b]); S.quad([a, t, d], [a, t, b], [a, n, b], [a, n, d]); }
}
function ceiling(S, r, t, over) {
  const L = lampsOf(r), sky = skyOf(r), k = r.k; if (k === 'shaft') return;
  if (k === 'hall') { // two layers of bands that cross each other, daylight comes through the gaps
    S.set(KS.WOOL, 230, 0x9a9b99); rectsWithout(r.u0, r.v0, r.u1, r.v1, sky, (a, b, c, d) => down(S, a, b, c, d, t)); for (const [a, b, c, d] of sky) { S.set(KS.LAMP, 200, 0xffffff, 255, 1); down(S, a, b, c, d, t + 0.45); S.set(KS.WALL, 160, 0xffffff); for (const q of [[a, b, c, b, 0], [a, d, c, d, 1], [a, b, a, d, 2], [c, b, c, d, 3]]) { const R0 = { u0: a, u1: c, v0: b, v1: d }; face(S, R0, 'nswe'[q[4]], q[4] < 2 ? a : b, q[4] < 2 ? c : d, t, t + 0.45); } }
    bands(r.v0, r.v1, (a, b, i) => { if (i % 2 === 0) { let seg = [[r.u0, r.u1]]; for (const q of sky) if (q[1] < b && q[3] > a) seg = seg.flatMap(([p, e]) => (q[0] < e && q[2] > p ? [[p, q[0]], [q[2], e]].filter((z) => z[1] - z[0] > 0.3) : [[p, e]])); for (const [p, e] of seg) { S.set(KS.WOOL, 230, CEIL[(i / 2) % 10 | 0]); slab(S, p, t - 0.2, a, e, t - 0.06, b, 'y+'); } } });
    bands(r.u0, r.u1, (a, b, i) => { if (i % 4 === 1 || i % 7 === 3) { S.set(KS.WOOL, 230, i % 3 ? COL.white : COL.dusty); slab(S, a, t - 0.34, r.v0, b, t - 0.2, r.v1, 'y+'); } }); return;
  }
  const col = r.k === 'aud' || r.k === 'drama' ? 0x2a2b2d : r.L < 0 ? 0xc9c8c2 : r.k === 'class' ? 0xecebe6 : 0xe4e3de;
  if (r.band && r.band !== 'x') { const V = r.band === 'v', lo = V ? r.u0 : r.v0, hi = V ? r.u1 : r.v1, a0 = V ? r.v0 : r.u0, a1 = V ? r.v1 : r.u1; bands(lo, hi, (a, b, i) => { const dy = [0, 0.07, 0.03, 0.1, 0, 0.07, 0.05, 0.02, 0.1, 0.04][i % 10]; S.set(KS.WOOL, 230, CEIL[i % 10]); if (V) slab(S, a, t - dy, a0, b, t + 0.12, a1, 'y+v-v+'); else slab(S, a0, t - dy, a, a1, t + 0.12, b, 'y+u-u+'); }); }
  else { S.set(r.L < 0 && r.k !== 'drama' && r.k !== 'music' && r.k !== 'meeting' ? KS.CONC : KS.WOOL, 230, col); rectsWithout(r.u0, r.v0, r.u1, r.v1, [...over, ...sky], (a, b, c, d) => down(S, a, b, c, d, t)); for (const [a, b, c, d] of sky) { S.set(KS.LAMP, 200, 0xffffff, 255, 1); down(S, a, b, c, d, t + 0.6); S.set(KS.WALL, 160, 0xffffff); const R0 = { u0: a, u1: c, v0: b, v1: d }; face(S, R0, 'n', a, c, t, t + 0.6); face(S, R0, 's', a, c, t, t + 0.6); face(S, R0, 'w', b, d, t, t + 0.6); face(S, R0, 'e', b, d, t, t + 0.6); } }
  if (k === 'stairs') { for (const [u, v] of L) { S.set(KS.LAMP, 200, 0xfff1da, 200); slab(S, u - 0.1, r.y + 2.25, v - 0.3, u + 0.1, r.y + 2.45, v + 0.3); } return; } if (k === 'library' || k === 'aud' || k === 'drama') { S.set(KS.LAMP, 200, 0xfff1da, k === 'library' ? 0 : 230); if (k !== 'library') for (const [u, v] of L) down(S, u - 0.09, v - 0.09, u + 0.09, v + 0.09, t - 0.005); return; }
  for (const [u, v, a, b] of L) { S.set(KS.PLAIN, 90, 0xe8e8e6); const w = Math.max(0.1, a / 2), d = Math.max(0.1, b / 2), dy = r.band ? 0.12 : 0.07; slab(S, u - w - 0.02, t - dy, v - d - 0.02, u + w + 0.02, t, v + d + 0.02, 'y+y-'); S.set(KS.LAMP, 200, 0xfff4e2, 235); down(S, u - w - 0.02, v - d - 0.02, u + w + 0.02, v + d + 0.02, t - dy); }
}
/** Auditorium: wide steps down towards the stage at the west end. */
function pit(S, r) { const { back, front, n, drop } = P.PIT, dx = (back - front) / n, dy = drop / n, F = [KS.CARPET, 240, 0x4a4f55]; S.set(...F); up(S, back, r.v0, r.u1, r.v1, 0); for (let i = 0; i < n; i++) { const a = back - i * dx, y = -(i + 1) * dy; S.set(KS.PLAIN, 150, 0x2f3134); S.quad([a, y, r.v0], [a, y, r.v1], [a, y + dy, r.v1], [a, y + dy, r.v0]); S.set(...F); up(S, a - dx, r.v0, a, r.v1, y); for (const v of [r.v0 + 0.7, r.v1 - 0.7]) { S.set(KS.LAMP, 200, 0xffe2b0, 90); up(S, a - 0.03, v - 0.55, a, v + 0.55, y + dy + 0.004); } } S.set(KS.WOOD, 110, 0x9b7850, 14); up(S, r.u0, r.v0, front, r.v1, -drop); }

/** What fills a hole in a wall: jambs, threshold, frames, glass. G: writer for the glass. */
export function buildCut(S, G, c, A) {
  const p0 = c.p0, p1 = c.p1, U = c.ax === 'u', a = c.a, b = c.b, B = (x0, x1, y0, y1, z0, z1, skip) => (U ? slab(S, x0, y0, z0, x1, y1, z1, skip) : slab(S, z0, y0, x0, z1, y1, x1, skip)), P4 = (x, y, z) => (U ? [x, y, z] : [z, y, x]);
  const lining = (q0, q1, col = 0xe9e8e3, sill = col) => { const R0 = U ? { u0: q0, u1: q1, v0: a, v1: b } : { u0: a, u1: b, v0: q0, v1: q1 }; S.set(KS.WALL, 150, col); if (U) { face(S, R0, 'n', q0, q1, c.y0, c.y1); face(S, R0, 's', q0, q1, c.y0, c.y1); } else { face(S, R0, 'w', q0, q1, c.y0, c.y1); face(S, R0, 'e', q0, q1, c.y0, c.y1); } down(S, R0.u0, R0.v0, R0.u1, R0.v1, c.y1); S.set(c.y0 > P.floorY(c.L ?? 0) + 0.3 ? KS.PLAIN : KS.LINO, 95, sill); up(S, R0.u0, R0.v0, R0.u1, R0.v1, c.y0); };
  const pane = (x, a, b, y0, y1) => { G.set(0, 0, 0xffffff); G.quad(P4(x, y0, a), P4(x, y0, b), P4(x, y1, b), P4(x, y1, a)); };
  /** Frame of bars in the plane x. */
  const bars = (x, a, b, y0, y1, step, rows = [], col = COL.frame, w = 0.055, d = 0.07) => { S.set(KS.PLAIN, 100, col); B(x - d / 2, x + d / 2, y0, y0 + w, a, b); B(x - d / 2, x + d / 2, y1 - w, y1, a, b); const n = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i <= n; i++) { const z = a + (b - a) * i / n, e = i === 0 ? w / 2 : i === n ? -w / 2 : 0; B(x - d / 2, x + d / 2, y0 + w, y1 - w, z + e - w / 2, z + e + w / 2, 'y-y+'); } for (const y of rows) if (y > y0 + 0.2 && y < y1 - 0.2) B(x - d / 2, x + d / 2, y - w / 2, y + w / 2, a, b); pane(x, a, b, y0, y1); };
  if (c.k === 'win') { const x = c.dir > 0 ? p1 - 0.17 : p0 + 0.17, q0 = c.dir > 0 ? p0 : x, q1 = c.dir > 0 ? x : p1; lining(q0, q1, 0xf0efea, 0xdedcd4); if (c.y0 > P.floorY(c.L) + 0.5) { S.set(KS.PLAIN, 90, 0xe6e4dc); const i0 = c.dir > 0 ? p0 - 0.05 : p1 + 0.05; B(Math.min(i0, x), Math.max(i0, x), c.y0 - 0.03, c.y0 + 0.012, a, b); } const tall = c.y1 - c.y0 > 2; bars(x, a, b, c.y0, c.y1, tall ? 1.55 : 1.2, c.hall ? [2.75, 3.95, 5.3] : tall ? [c.y0 + 2.1] : [c.y1 - 0.55]); return; }
  if (c.k === 'glass') { lining(p0, p1); const m = (p0 + p1) / 2; bars(m, a, b, c.y0, c.y1, 1.4, [], COL.frame, 0.045, 0.06); if (c.y0 < P.floorY(c.L) + 0.3) { S.set(KS.PRINT, 200, 0xffffff); } return; }
  if (c.k === 'gate') { const g = P.gates[c.gate], x = g.dir > 0 ? p1 - 0.12 : p0 + 0.12; lining(p0, p1, 0xdad9d4, 0x55585a); S.set(KS.CARPET, 240, 0x2f3234); return; }
  if (c.k === 'door') { const d = P.doors[c.door], col = d.k === 'wood' ? 0xc8a878 : COL.frame, w = 0.05; lining(p0, p1, 0xe2e0d8, 0x9c9a92); S.set(KS.WOOD, 110, d.wc || d.plain ? 0xb8bab8 : col); const y0 = c.y0, y1 = c.y1; for (const [z0, z1] of [[a, a + w], [b - w, b]]) B(p0 - 0.012, p1 + 0.012, y0, y1, z0, z1, 'y-'); B(p0 - 0.012, p1 + 0.012, y1 - w, y1, a, b); if (d.side) { const z = d.side < 0 ? d.c - d.w / 2 : d.c + d.w / 2; B(p0 - 0.012, p1 + 0.012, y0, y1 - w, z - w / 2, z + w / 2, 'y-y+'); const e0 = d.side < 0 ? a + w : z + w / 2, e1 = d.side < 0 ? z - w / 2 : b - w; pane((p0 + p1) / 2, e0, e1, y0 + 0.12, y1 - w); B((p0 + p1) / 2 - 0.02, (p0 + p1) / 2 + 0.02, y0, y0 + 0.12, e0, e1); } return; }
  if (c.k === 'counter') { lining(p0, p1); return; } if (c.k === 'lift') { lining(p0, p1, 0xc9ccce, 0x55585a); S.set(KS.METAL, 90, 0xc3c6c8); const m = p1 - 0.12; B(m - 0.03, m + 0.03, c.y0, c.y1, a, (a + b) / 2 - 0.004); B(m - 0.03, m + 0.03, c.y0, c.y1, (a + b) / 2 + 0.004, b); return; }
  lining(p0, p1, 0xe9e8e3, 0xb9b8b2);
}

/** Two flights and a landing from level a to the next one. */
export function buildStair(S, s, i) {
  const L = s.levels[i], y0 = P.floorY(L), y2 = P.floorY(s.levels[i + 1]), H = y2 - y0, n = s.n / 2, t = s.run / n, h = H / s.n, { F } = flightFrame(s), B = (a0, b0, a1, b1, lo, hi, skip) => { const p = F(a0, b0), q = F(a1, b1); slab(S, p[0], lo, p[1], q[0], hi, q[1], skip); }, e = s.eye / 2, W = s.w + e;
  for (const back of [0, 1]) { const x0 = back ? e : -W, x1 = back ? W : -e; for (let k = 0; k < n; k++) { const a0 = back ? s.run - k * t : k * t, a1 = back ? a0 - t : a0 + t, y = y0 + (back ? H / 2 : 0) + (k + 1) * h; S.set(KS.LINO, 80, 0xbab8b0); B(a0, x0, a1, x1, y - h - 0.07, y); S.set(KS.PLAIN, 140, 0x2e3032); const d = back ? -0.05 : 0.05; B(a0 - d * 0.15, x0 + 0.02, a0 + d, x1 - 0.02, y - 0.03, y + 0.003); }
    // string boards, handrails and the closed balustrade along the eye
    const p = (a, b, y) => { const q = F(a, b); return [q[0], y, q[1]]; }, a0 = back ? s.run : 0, a1 = back ? 0 : s.run, l0 = y0 + (back ? H / 2 : 0), l1 = l0 + H / 2, xe = back ? e : -e; S.set(KS.PLAIN, 110, COL.dusty); S.quad(p(a0, xe, l0 - 0.1), p(a1, xe, l1 - 0.1), p(a1, xe, l1 + 0.92), p(a0, xe, l0 + 0.92)); S.quad(p(a1, xe, l1 - 0.1), p(a0, xe, l0 - 0.1), p(a0, xe, l0 + 0.92), p(a1, xe, l1 + 0.92)); S.set(KS.WOOD, 90, COL.oak); S.beam(p(a0, xe, l0 + 0.92), p(a1, xe, l1 + 0.92), 0.06, 0.05); S.beam(p(a0, back ? W - 0.05 : -W + 0.05, l0 + 0.86), p(a1, back ? W - 0.05 : -W + 0.05, l1 + 0.86), 0.045, 0.045);
  }
  S.set(KS.LINO, 80, 0xbab8b0); B(s.run, -W, s.run + s.land, W, y0 + H / 2 - 0.22, y0 + H / 2); S.set(KS.PLAIN, 110, COL.dusty); B(s.run - 0.02, -e, s.run + 0.06, e, y0 + H / 2, y0 + H / 2 + 0.97);
  if (i === 0) { S.set(KS.WALL, 160, 0xd9d8d2); B(s.run * 0.5, e, s.run + s.land, e + 0.06, y0, y0 + H / 2 - 0.2); B(s.run * 0.4, -e - 0.06, s.run + s.land, -e, y0, y0 + H / 2 - 0.2); B(s.run + 0.1, -W, s.run + 0.16, W, y0, y0 + H / 2 - 0.2); }
  if (i === s.levels.length - 2) { S.set(KS.PLAIN, 110, COL.dusty); B(-0.03, -W, 0.03, -e, y2, y2 + 1.0); S.set(KS.WOOD, 90, COL.oak); B(-0.04, -W, 0.04, -e, y2 + 1.0, y2 + 1.05); }
}
/** The wide stair to sit on, oak on top, with two lanes to walk. */
export function buildTribune(S) {
  const T = P.TRIB, h = P.STOREY / T.n, d = (T.v1 - T.v0) / T.n, rows = [0xefeeea, COL.grey, COL.dusty], cuts = [T.u0, ...T.lanes.flat(), T.u1], r = rnd(9);
  for (let i = 0; i < T.n; i++) { const y = (i + 1) * h, v1 = T.v1 - i * d, v0 = v1 - d, back = i === T.n - 1 ? T.v0 - 0.1 : v0;
    for (let k = 0; k < cuts.length - 1; k++) { const a = cuts[k], b = cuts[k + 1]; if (b - a < 0.05) continue; const lane = T.lanes.some((q) => q[0] === a); if (lane) { S.set(KS.WOOD, 90, 0xc9a26d, 14); up(S, a, back, b, v0 + d / 2, y); S.quad([a, y - h, v1], [b, y - h, v1], [b, y - h / 2, v1], [a, y - h / 2, v1], a, 0); S.quad([a, y - h / 2, v0 + d / 2], [b, y - h / 2, v0 + d / 2], [b, y, v0 + d / 2], [a, y, v0 + d / 2], a, 0); up(S, a, v0 + d / 2, b, v1, y - h / 2); S.set(KS.PLAIN, 140, 0x2e3032); slab(S, a, y - h / 2 - 0.02, v1 - 0.045, b, y - h / 2 + 0.003, v1 + 0.005); slab(S, a, y - 0.02, v0 + d / 2 - 0.045, b, y + 0.003, v0 + d / 2 + 0.005); continue; }
      S.set(KS.WOOD, 90, 0xc9a26d, 14); slab(S, a, y - 0.05, back, b, y, v1 + 0.02, 'y-'); S.set(KS.WALL, 150, rows[(i * 2 + 1) % 3]); S.quad([a, y - h, v1], [b, y - h, v1], [b, y - 0.05, v1], [a, y - 0.05, v1], a, 0); S.set(KS.WOOD, 100, 0xb58e5b); if (k) S.quad([a, y - h, v0], [a, y - h, v1], [a, y, v1], [a, y, v0]); if (k < cuts.length - 2) S.quad([b, y - h, v1], [b, y - h, v0], [b, y, v0], [b, y, v1]);
      if (i < T.n - 1) for (let u = a + 0.3; u < b - 1.3; u += 1.5) if (r() < 0.34) { S.set(KS.CLOTH, 240, [COL.accent, COL.teal, COL.red, 0x5e6a72, 0xd9d6cc][r() * 5 | 0]); slab(S, u, y, v0 + 0.12, u + 1.1, y + 0.055, v0 + 0.62, 'y-'); } }
    S.set(KS.WALL, 150, rows[(i * 2 + 1) % 3]); S.quad([T.u1, 0, v1], [T.u1, 0, v0], [T.u1, y, v0], [T.u1, y, v1], 0, 0); }
}
export function buildRails(S, G) { for (const q of P.rails) { const [a, b] = [q.a, q.b], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 1.5), y = q.y; const U = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]); S.set(KS.METAL, 90, 0xaab0b2); for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n; slab(S, u - 0.02, y, v - 0.02, u + 0.02, y + q.h, v + 0.02, 'y-'); } S.set(KS.WOOD, 90, COL.oak); if (U) slab(S, a[0], y + q.h, a[1] - 0.045, b[0], y + q.h + 0.045, a[1] + 0.045); else slab(S, a[0] - 0.045, y + q.h, a[1], a[0] + 0.045, y + q.h + 0.045, b[1]); G.set(0, 0, 0xffffff); G.quad([a[0], y + 0.06, a[1]], [b[0], y + 0.06, b[1]], [b[0], y + q.h - 0.04, b[1]], [a[0], y + q.h - 0.04, a[1]]); } }
