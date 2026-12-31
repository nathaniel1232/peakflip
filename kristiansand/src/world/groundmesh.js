// Turns the ground polygons of one 256 m tile into a mesh that follows the 4 m height grid exactly, plus a 0.5 m map of what lies where.
// Runs in a worker. Positions are relative to the north west corner of the tile.
import { earcut } from '../../vendor/earcut.js';
import { TILE, HN, GC, COVER, KERB_H, triHeight, inTown, NP, PACK, HALF } from './data.js';

export const RN = 512; // side of the class map
class Out {
  constructor(n) { this.n = 0; this.m = 0; this.cap = n; this.icap = n * 4; this.pos = new Float32Array(n * 3); this.nor = new Int16Array(n * 4); this.mat = new Uint8Array(n * 4); this.cov = new Uint8Array(n * 8); this.idx = new Uint32Array(this.icap); }
  v(x, y, z, nx, ny, nz) { if (this.n === this.cap) { this.cap *= 2; for (const [k, s] of [['pos', 3], ['nor', 4], ['mat', 4], ['cov', 8]]) { const a = new this[k].constructor(this.cap * s); a.set(this[k]); this[k] = a; } } const i = this.n++; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.nor[i * 4] = nx * 32767; this.nor[i * 4 + 1] = ny * 32767; this.nor[i * 4 + 2] = nz * 32767; return i; }
  t(a, b, c) { if (this.m + 3 > this.icap) { this.icap *= 2; const q = new Uint32Array(this.icap); q.set(this.idx); this.idx = q; } const I = this.idx; I[this.m++] = a; I[this.m++] = b; I[this.m++] = c; }
}
// open addressing table: place key -> vertex number, cleared by a stamp
const HB = 17, HS = 1 << HB, HK = new Int32Array(HS), HV = new Int32Array(HS), HT = new Int32Array(HS); let stamp = 0;
const P1 = new Float64Array(64), P2 = new Float64Array(64), P3 = new Float64Array(64), P4 = new Float64Array(64);
/** Keeps the side of a convex polygon where axis * sign >= at * sign. */
function clip(src, n, dst, ax, at, sg) { let m = 0; for (let i = 0; i < n; i++) { const j = i + 1 === n ? 0 : i + 1, a = src[i * 2 + ax], b = src[j * 2 + ax], da = (a - at) * sg, db = (b - at) * sg; if (da >= 0) { dst[m * 2] = src[i * 2]; dst[m * 2 + 1] = src[i * 2 + 1]; m++; } if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db), o = 1 - ax; dst[m * 2 + ax] = at; dst[m * 2 + o] = src[i * 2 + o] + (src[j * 2 + o] - src[i * 2 + o]) * t; m++; } } return m; }
/** The same for the diagonal x - z = at. */
function clipD(src, n, dst, at, sg) { let m = 0; for (let i = 0; i < n; i++) { const j = i + 1 === n ? 0 : i + 1, ax = src[i * 2], az = src[i * 2 + 1], bx = src[j * 2], bz = src[j * 2 + 1], da = (ax - az - at) * sg, db = (bx - bz - at) * sg; if (da >= 0) { dst[m * 2] = ax; dst[m * 2 + 1] = az; m++; } if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); dst[m * 2] = ax + (bx - ax) * t; dst[m * 2 + 1] = az + (bz - az) * t; m++; } } return m; }

/** Polygons of a tile: [{ cls, rings: [[x, z, x, z ...] metres] }]. */
export function tilePolys(p, t) {
  const out = []; for (let q = p.gTile[t]; q < p.gTile[t + 1]; q++) { const rings = []; for (let r = p.gRing[q]; r < p.gRing[q + 1]; r++) { const a = p.gStart[r], b = p.gStart[r + 1], v = new Float64Array((b - a) * 2); for (let i = 0; i < v.length; i++) v[i] = p.gPts[a * 2 + i] / 100; if (b - a > 2) rings.push(v); } if (rings.length) out.push({ cls: p.gCls[q], rings }); } return out;
}
/** Paints a triangle into the class map, texel centres inside. */
function paint(map, cls, ax, az, bx, bz, cx, cz) {
  const k = RN / TILE; ax *= k; az *= k; bx *= k; bz *= k; cx *= k; cz *= k; const z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)), z1 = Math.min(RN - 1, Math.floor(Math.max(az, bz, cz) - 0.5));
  for (let j = z0; j <= z1; j++) { const y = j + 0.5; let lo = 1e9, hi = -1e9; const e = (px, pz, qx, qz) => { if ((pz <= y && qz > y) || (qz <= y && pz > y)) { const x = px + (qx - px) * (y - pz) / (qz - pz); if (x < lo) lo = x; if (x > hi) hi = x; } }; e(ax, az, bx, bz); e(bx, bz, cx, cz); e(cx, cz, ax, az); const x0 = Math.max(0, Math.ceil(lo - 0.5)), x1 = Math.min(RN - 1, Math.ceil(hi - 0.5) - 1); for (let i = x0, o = j * RN; i <= x1; i++) map[o + i] = cls; }
}
/** Weights of the natural ground at a point, from the 4 m cover map: lawn, field, forest floor, rock | paved, wet, sand, trees. */
const W = new Float32Array(8), LAND = [2, 0, 1, 0, 4, 3, 5, 6, 0, 4, 0, 5];
function cover(p, u, v) { // u, v in cells of the pack
  W.fill(0); u -= 0.5; v -= 0.5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; for (let q = 0; q < 4; q++) { const x = Math.min(511, Math.max(0, i + (q & 1))), y = Math.min(511, Math.max(0, j + (q >> 1))), c = p.cover[y * 512 + x], w = (q & 1 ? a : 1 - a) * (q >> 1 ? b : 1 - b); W[LAND[c & 15] ?? 2] += w; W[7] += w * (c >> 4) / 13; } return W;
}
/**
 * What lies next to what, for near tiles. info, 4 bytes for every 0.5 m: distance to the edge of the class (0..4 m), class on the other side, distance to the next house wall (0..4 m, 0 inside), own class.
 * grow, 1 byte per metre: what may grow there * 32 + how thick it stands 0..31. Kinds: 1 lawn 2 meadow 3 forest floor 4 cracks in rock 5 wet 6 bed along a wall 7 beach grass 8.. nothing
 */
const RI = 4, NEARBY = 1 / RI * 255;
export function groundInfo(p, t, polys, map) {
  const n = RN, info = new Uint8Array(n * n * 4), tx = (t & 7) * TILE, tz = (t >> 3) * TILE; for (let i = 0; i < n * n; i++) { info[i * 4] = info[i * 4 + 2] = 255; info[i * 4 + 1] = info[i * 4 + 3] = map[i]; }
  const splat = (ax, az, bx, bz, own, ch) => { // distance to a line for every texel around it, on the side of the class own (or both when own is -1)
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz; if (L < 1e-6) return; const l = Math.sqrt(L), nx = dz / l * 0.35, nz = -dx / l * 0.35, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RI) * 2)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + RI) * 2)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - RI) * 2)), j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz) + RI) * 2));
    for (let j = j0; j <= j1; j++) { const pz = (j + 0.5) / 2; for (let i = i0, o = j * n + i0; i <= i1; i++, o++) { if (own >= 0 && map[o] !== own) continue; const px = (i + 0.5) / 2; let u = ((px - ax) * dx + (pz - az) * dz) / L; u = u < 0 ? 0 : u > 1 ? 1 : u; const qx = ax + dx * u, qz = az + dz * u, d = (px - qx) * (px - qx) + (pz - qz) * (pz - qz); if (d >= RI * RI) continue; const v = Math.sqrt(d) * NEARBY; if (v >= info[o * 4 + ch]) continue; info[o * 4 + ch] = v; if (own < 0) continue; let q = Math.floor((qz + nz) * 2) * n + Math.floor((qx + nx) * 2), c = map[q]; if (c === own || c === undefined) { q = Math.floor((qz - nz) * 2) * n + Math.floor((qx - nx) * 2); c = map[q]; } if (c !== undefined) info[o * 4 + 1] = c; } }
  };
  for (const q of polys) for (const r of q.rings) for (let i = 0, m = r.length; i < m; i += 2) { const k = i + 2 === m ? 0 : i + 2; if (edge(r[i], r[k]) || edge(r[i + 1], r[k + 1])) continue; splat(r[i], r[i + 1], r[k], r[k + 1], q.cls, 0); }
  const T0 = t & 7, T1 = t >> 3; if (p.bTile) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const a = T0 + dx, b = T1 + dz; if (a < 0 || b < 0 || a > 7 || b > 7) continue; for (let h = p.bTile[b * 8 + a]; h < p.bTile[b * 8 + a + 1]; h++) { const cx = p.bPos[h * 2] / 10 - tx, cz = p.bPos[h * 2 + 1] / 10 - tz; if (cx < -60 || cz < -60 || cx > TILE + 60 || cz > TILE + 60) continue; const s = p.bvStart[h], e = p.bvStart[h + 1], v = []; for (let q = s; q < e; q++) v.push(cx + p.bv[q * 2] / 50, cz + p.bv[q * 2 + 1] / 50); if (v.length < 6) continue; for (let q = 0; q < v.length; q += 2) { const k = q + 2 === v.length ? 0 : q + 2; splat(v[q], v[q + 1], v[k], v[k + 1], -1, 2); } inner(v, (o) => { info[o * 4 + 2] = 0; }); } }
  const grow = new Uint8Array(TILE * TILE), H = p.H, wx = (p.k % NP) * PACK - HALF + tx, wz = ((p.k / NP) | 0) * PACK - HALF + tz; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
    const o = ((j * 2) * n + i * 2), c = map[o]; if (c !== GC.REST && c !== GC.GRASS && c !== GC.SAND && c !== GC.BED) continue; const ed = info[o * 4], wall = info[o * 4 + 2]; if (wall < 6) continue; const u = (tx + i + 0.5) / 4, v = (tz + j + 0.5) / 4, y = triHeight(H, HN, u, v); let k = 0, d = 0;
    if (c === GC.GRASS) { k = 1; d = 26; } else if (c === GC.SAND) { if (y > 1.1) { k = 7; d = 3; } } else if (c === GC.BED) { if (y > -0.9 && y < 0.05) { k = 5; d = 9; } }
    else { const w = cover(p, u, v), rock = w[3], lawn = w[0], field = w[1], wood = w[2]; if (y < 0.5) { if (w[5] > 0.4) { k = 5; d = 16; } } else if (w[5] > 0.45) { k = 5; d = 22; } else if (rock > 0.5) { k = 4; d = 14; } else if (w[6] > 0.5) { k = 7; d = 10; } else if (w[4] > 0.5) k = 0; // paved: nothing grows between the houses
      else if (lawn > 0.3 && inTown(wx + i, wz + j)) { k = 1; d = 28; } else if (wood > lawn && wood > field) { k = 3; d = 30; } else if (lawn > field) { k = wall < 60 && ed > 60 ? 6 : 1; d = 28; } else { k = 2; d = 30; } if (k === 3 && ed < 40) k = 2; }
    if (k) grow[j * TILE + i] = k * 32 + d;
  }
  return { info, grow };
}
/** Texels of the class map inside a ring. */
function inner(r, f) { const n = r.length; let z0 = 1e9, z1 = -1e9; for (let i = 1; i < n; i += 2) { z0 = Math.min(z0, r[i]); z1 = Math.max(z1, r[i]); } const X = []; for (let j = Math.max(0, Math.ceil(z0 * 2 - 0.5)); j <= Math.min(RN - 1, Math.floor(z1 * 2 - 0.5)); j++) { const y = (j + 0.5) / 2; X.length = 0; for (let i = 0; i < n; i += 2) { const k = i + 2 === n ? 0 : i + 2, a = r[i + 1], b = r[k + 1]; if ((a <= y) !== (b <= y)) X.push(r[i] + (r[k] - r[i]) * (y - a) / (b - a)); } X.sort((a, b) => a - b); for (let q = 0; q + 1 < X.length; q += 2) for (let i = Math.max(0, Math.ceil(X[q] * 2 - 0.5)); i <= Math.min(RN - 1, Math.floor(X[q + 1] * 2 - 0.5)); i++) f(j * RN + i); } }
/**
 * p: decoded pack with k (number) and H (heights); t: tile 0..63 in the pack; step: size of the height cells in metres (4 near, 16 far away).
 * -> { pos, nor, mat, cov, idx, map, info, grow }   mat = class, spare; the last three only for near tiles (step 4)
 */
export function groundMesh(p, t, step = 4) {
  const tx = (t & 7) * TILE, tz = (t >> 3) * TILE, H = p.H, o = new Out(step === 4 ? 24000 : 6000), map = step === 4 ? new Uint8Array(RN * RN) : null, u0 = tx / 4, v0 = tz / 4, S = step / 4;
  let hn = HN, HH = H; if (S > 1) { hn = 512 / S + 1; HH = p['H' + S] || (p['H' + S] = coarse(H, S)); } const uo = tx / step, vo = tz / step;
  const at = (x, z) => triHeight(HH, hn, uo + x / step, vo + z / step);
  const nrm = [0, 1, 0], e = S > 1 ? 8 : 3; const normal = (x, z) => { const g = (a, b) => triHeight(H, HN, u0 + a / 4, v0 + b / 4), sx = (g(x + e, z) - g(x - e, z)) / (2 * e), sz = (g(x, z + e) - g(x, z - e)) / (2 * e), l = 1 / Math.sqrt(sx * sx + sz * sz + 1); nrm[0] = -sx * l; nrm[1] = l; nrm[2] = -sz * l; };
  const polys = tilePolys(p, t), CELLS = TILE / step; let cls = 0, up = 0;
  const vert = (x, z) => { const qx = Math.round(x * 64), qz = Math.round(z * 64), key = qx * 16400 + qz; let h = (Math.imul(key, 0x9e3779b1) >>> (32 - HB)); while (HT[h] === stamp) { if (HK[h] === key) return HV[h]; h = (h + 1) & (HS - 1); } x = qx / 64; z = qz / 64; normal(x, z); const i = o.v(x, at(x, z) + up, z, nrm[0], nrm[1], nrm[2]); o.mat[i * 4] = cls; if (cls === GC.REST || cls === GC.GRASS || cls === GC.DIRT) { const w = cover(p, u0 + x / 4, v0 + z / 4); for (let q = 0; q < 8; q++) o.cov[i * 8 + q] = Math.min(255, w[q] * 255); } HT[h] = stamp; HK[h] = key; HV[h] = i; return i; };
  const fan = (P, n) => { const a = vert(P[0], P[1]); let b = vert(P[2], P[3]); for (let i = 2; i < n; i++) { const c = vert(P[i * 2], P[i * 2 + 1]); if (a !== b && b !== c && a !== c) o.t(a, c, b); b = c; } };
  const tri = (ax, az, bx, bz, cx, cz) => {
    const z0 = Math.max(0, Math.floor(Math.min(az, bz, cz) / step)), z1 = Math.min(CELLS - 1, Math.floor((Math.max(az, bz, cz) - 1e-6) / step));
    for (let j = z0; j <= z1; j++) {
      P1[0] = ax; P1[1] = az; P1[2] = bx; P1[3] = bz; P1[4] = cx; P1[5] = cz; let n = clip(P1, 3, P2, 1, j * step, 1); n = clip(P2, n, P1, 1, (j + 1) * step, -1); if (n < 3) continue; let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const x = P1[i * 2]; if (x < lo) lo = x; if (x > hi) hi = x; }
      const i0 = Math.max(0, Math.floor(lo / step)), i1 = Math.min(CELLS - 1, Math.floor((hi - 1e-6) / step)); for (let i = i0; i <= i1; i++) { let m = clip(P1, n, P2, 0, i * step, 1); m = clip(P2, m, P3, 0, (i + 1) * step, -1); if (m < 3) continue; const d = (i - j) * step; let k = clipD(P3, m, P4, d, 1); if (k > 2) fan(P4, k); k = clipD(P3, m, P4, d, -1); if (k > 2) fan(P4, k); }
    }
  };
  for (const q of polys) {
    cls = q.cls; if (step > 4 && cls === GC.BED) cls = GC.REST; up = cls === GC.WALK ? KERB_H : 0; let n = 0; for (const r of q.rings) n += r.length; const flat = new Float64Array(n), holes = []; let k = 0; q.rings.forEach((r, i) => { if (i) holes.push(k / 2); flat.set(r, k); k += r.length; }); const T = earcut(flat, holes.length ? holes : undefined, 2);
    stamp++; for (let i = 0; i < T.length; i += 3) { const a = T[i] * 2, b = T[i + 1] * 2, c = T[i + 2] * 2; let ax = flat[a], az = flat[a + 1], bx = flat[b], bz = flat[b + 1], cx = flat[c], cz = flat[c + 1]; if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0) { let s = bx; bx = cx; cx = s; s = bz; bz = cz; cz = s; } if (map) paint(map, cls, ax, az, bx, bz, cx, cz); if (cls !== GC.HOLE) tri(ax, az, bx, bz, cx, cz); }
    if (cls === GC.WALK && step === 4) for (const r of q.rings) kerb(o, r, at, step);
    if (cls === GC.HOLE && step === 4) for (const r of q.rings) wallDown(o, r, at);
  }
  skirt(o, at, step); const more = map ? groundInfo(p, t, polys, map) : { info: null, grow: null }; return { ...more, pos: o.pos.slice(0, o.n * 3), nor: o.nor.slice(0, o.n * 4), mat: o.mat.slice(0, o.n * 4), cov: o.cov.slice(0, o.n * 8), idx: o.idx.slice(0, o.m), map };
}
export function coarse(H, S) { const n = 512 / S + 1, h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = H[j * S * HN + i * S]; return h; }
const edge = (a, b) => (a < 0.02 && b < 0.02) || (a > TILE - 0.02 && b > TILE - 0.02);
/** Cuts a line where it crosses the height grid. */
function cuts(ax, az, bx, bz, step) { const t = [0, 1], c = (p, q) => { const lo = Math.min(p, q), hi = Math.max(p, q); if (hi - lo < 1e-6) return; for (let g = Math.ceil(lo / step + 1e-6); g * step < hi - 1e-6; g++) t.push((g * step - p) / (q - p)); }; c(ax, bx); c(az, bz); c(ax - az, bx - bz); return t.sort((p, q) => p - q); }
/** Granite kerb along the edge of a pavement: a 14 cm wide top and the side towards the street. */
function kerb(o, r, at, step) {
  const n = r.length / 2; let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; } const sg = 1; // outer rings turn one way and holes the other, so the pavement is always on the same hand
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05 || edge(ax, bx) || edge(az, bz)) continue; const nx = (bz - az) / l * sg, nz = -(bx - ax) / l * sg, T = cuts(ax, az, bx, bz, step); let p = -1;
    for (const t of T) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = at(x, z), a = o.v(x - nx * 0.14, y + KERB_H + 0.004, z - nz * 0.14, 0, 1, 0), b = o.v(x, y + KERB_H + 0.004, z, nx * 0.5, 0.86, nz * 0.5), c = o.v(x, y - 0.06, z, nx, 0, nz); for (const q of [a, b, c]) o.mat[q * 4] = GC.KERB; if (p >= 0) { o.t(p, p + 1, a); o.t(p + 1, b, a); o.t(p + 1, p + 2, b); o.t(p + 2, c, b); } p = a; }
  }
}
/** Concrete side walls of a cutting that leads into a tunnel. */
function wallDown(o, r, at) { const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05 || edge(ax, bx) || edge(az, bz)) continue; const nx = (bz - az) / l, nz = -(bx - ax) / l, a = o.v(ax, at(ax, az) + 0.02, az, -nx, 0, -nz), b = o.v(bx, at(bx, bz) + 0.02, bz, -nx, 0, -nz), c = o.v(ax, at(ax, az) - 0.5, az, -nx, 0, -nz), d = o.v(bx, at(bx, bz) - 0.5, bz, -nx, 0, -nz); for (const q of [a, b, c, d]) o.mat[q * 4] = GC.KERB; o.t(a, b, c); o.t(b, d, c); } }
/** A curtain below the four sides hides the gaps where detail levels meet. */
function skirt(o, at, step) { const D = step > 4 ? 6 : 2.5, N = TILE / step; for (let s = 0; s < 4; s++) { let p = -1; for (let i = 0; i <= N; i++) { const q = i * step, x = s === 0 ? q : s === 1 ? TILE : s === 2 ? TILE - q : 0, z = s === 0 ? 0 : s === 1 ? q : s === 2 ? TILE : TILE - q, y = at(x, z), a = o.v(x, y - 0.02, z, 0, 1, 0), b = o.v(x, y - D, z, 0, 1, 0); o.mat[a * 4] = o.mat[b * 4] = GC.REST; o.cov[a * 8 + 2] = o.cov[b * 8 + 2] = 255; if (p >= 0) { o.t(p, a, p + 1); o.t(a, b, p + 1); } p = a; } } }
