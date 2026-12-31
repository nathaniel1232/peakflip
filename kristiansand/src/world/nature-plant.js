// Decides where every tree, bush and rock of a tile stands. Pure rules and seeds: the same tile always comes out the same.
// Runs in nature-worker.js and in node, so nothing here may import three.
import { HALF, PACK, TILE, NP, HN, GC, COVER, triHeight, rnd, inTown } from './data.js';
import { tilePolys } from './groundmesh.js';

/** Bytes of one packed tree: Uint16 x, y, z, yaw (as four numbers), Uint8 scale, tallness, tint, model + 32 * density of the wood. */
export const TREE_BYTES = 12, CELLS = 16; // cells of 16 m per side of a tile
/** Model numbers, the order of TREES in nature-models.js. */
export const M = { pineA: 0, pineB: 1, pineC: 2, spruceA: 3, spruceB: 4, birchA: 5, birchB: 6, oakA: 7, oakB: 8, aspen: 9, rowan: 10, linden: 11, maple: 12, youngP: 13, juniper: 14, hazel: 15, shrub: 16, groveP: 17, groveL: 18 };
/** Rough crown radius of each model as built, for spacing. */
const CROWN = [3.3, 3.8, 2.7, 2.9, 1.9, 2.7, 2.4, 4.9, 3.3, 2.4, 2.1, 3.6, 4.1, 0.85, 0.72, 1.7, 1.0];

// ---- smooth noise that does not depend on anything else --------------------------------------------------------------
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), p = h2(i, j), q = h2(i + 1, j), r = h2(i, j + 1), s = h2(i + 1, j + 1); return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v; }
export const fbm = (x, y) => noise(x, y) * 0.53 + noise(x * 2.03 + 7.1, y * 2.03 + 3.7) * 0.29 + noise(x * 4.1 + 1.3, y * 4.1 + 9.2) * 0.18;

// ---- raster of a tile, 1 m per cell with a margin of B cells ----------------------------------------------------------
const B = 8, N = TILE + 2 * B, cls = new Uint8Array(N * N), dHard = new Float32Array(N * N), dWall = new Float32Array(N * N), dPath = new Float32Array(N * N), lake = new Uint8Array(N * N);
/** Fills rings (metres in the tile) by even-odd rule. */
function fill(map, rings, ox, oz, value, big = 0) {
  let z0 = 1e9, z1 = -1e9, x0 = 1e9, x1 = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { const x = r[i], z = r[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } if (x1 + ox < -B || x0 + ox > TILE + B || z1 + oz < -B || z0 + oz > TILE + B) return;
  const j0 = Math.max(0, Math.ceil(z0 + oz + B - 0.5)), j1 = Math.min(N - 1, Math.floor(z1 + oz + B - 0.5)), X = []; for (let j = j0; j <= j1; j++) {
    const y = j + 0.5 - B - oz; X.length = 0; for (const r of rings) for (let i = 0, n = r.length; i < n; i += 2) { const az = r[i + 1], k = i + 2 === n ? 0 : i + 2, bz = r[k + 1]; if ((az <= y) !== (bz <= y)) X.push(r[i] + (r[k] - r[i]) * (y - az) / (bz - az)); }
    X.sort((a, b) => a - b); for (let q = 0; q + 1 < X.length; q += 2) { const a = Math.max(0, Math.ceil(X[q] + ox + B - 0.5 - big)), b = Math.min(N - 1, Math.floor(X[q + 1] + ox + B - 0.5 + big)); for (let i = a; i <= b; i++) map[j * N + i] = value; }
  }
}
/** Distance in metres to the nearest cell that is 0 already (two passes, good to about 5 %). */
function spread(d) {
  const a = 1, b = 1.4142; for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { let v = d[k]; if (v === 0) continue; if (i && d[k - 1] + a < v) v = d[k - 1] + a; if (j) { if (d[k - N] + a < v) v = d[k - N] + a; if (i && d[k - N - 1] + b < v) v = d[k - N - 1] + b; if (i < N - 1 && d[k - N + 1] + b < v) v = d[k - N + 1] + b; } d[k] = v; }
  for (let j = N - 1, k = N * N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--, k--) { let v = d[k]; if (v === 0) continue; if (i < N - 1 && d[k + 1] + a < v) v = d[k + 1] + a; if (j < N - 1) { if (d[k + N] + a < v) v = d[k + N] + a; if (i < N - 1 && d[k + N + 1] + b < v) v = d[k + N + 1] + b; if (i && d[k + N - 1] + b < v) v = d[k + N - 1] + b; } d[k] = v; }
}
/** Outlines of the houses whose middle lies in tile t of pack p, in metres from the corner of the pack. */
export function outlines(p, t) { const out = []; for (let i = p.bTile[t]; i < p.bTile[t + 1]; i++) { const x = p.bPos[i * 2] / 10, z = p.bPos[i * 2 + 1] / 10, r = []; for (let q = p.bvStart[i]; q < p.bvStart[i + 1]; q++) r.push(x + p.bv[q * 2] / 50, z + p.bv[q * 2 + 1] / 50); if (r.length > 5) out.push(r); } return out; }
const HARD = [0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1]; // REST, GRASS, SAND and DIRT paths can carry plants
function raster(p, t) {
  cls.fill(GC.REST); lake.fill(0); dWall.fill(99); const tx = t & 7, tz = t >> 3;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const ax = tx + dx, az = tz + dz; if (ax < 0 || az < 0 || ax > 7 || az > 7) continue; const q = az * 8 + ax; for (const g of tilePolys(p, q)) if (g.cls !== GC.REST) fill(cls, g.rings, dx * TILE, dz * TILE, g.cls); for (const r of outlines(p, q)) fill(dWall, [r], -tx * TILE, -tz * TILE, 0, 0.5); }
  if (p.wStart) for (let w = 0; w + 1 < p.wStart.length; w++) { const r = []; for (let q = p.wStart[w]; q < p.wStart[w + 1]; q++) r.push(p.wPts[q * 2] / 10, p.wPts[q * 2 + 1] / 10); if (r.length > 5) fill(lake, [r], -tx * TILE, -tz * TILE, 1); }
  for (let k = 0; k < N * N; k++) { dHard[k] = HARD[cls[k]] || lake[k] ? 0 : 99; dPath[k] = cls[k] === GC.DIRT ? 0 : 99; } spread(dHard); spread(dWall); spread(dPath);
}

/**
 * p: decoded pack with k and H; t: tile 0..63. -> { n, a (Uint16 x 4 per tree), b (Uint8 x 4), cell (start of each 16 m cell), order (tree numbers by cell), rocks (Float32: x, y, z, yaw, size x, y, z, kind), lo, hi (heights) }
 */
export function plantTile(p, t) {
  const tx = (t & 7) * TILE, tz = (t >> 3) * TILE, X0 = (p.k % NP) * PACK - HALF + tx, Z0 = ((p.k / NP) | 0) * PACK - HALF + tz, r = rnd(p.k * 64 + t + 17), H = p.H, L = [], R = []; raster(p, t);
  const at = (x, z) => triHeight(H, HN, (tx + x) / 4, (tz + z) / 4), ix = (x, z) => (Math.floor(z) + B) * N + Math.floor(x) + B;
  const cov = (x, z) => { const u = Math.min(511, Math.max(0, (tx + x) >> 2)), v = Math.min(511, Math.max(0, (tz + z) >> 2)); return p.cover[v * 512 + u]; };
  const slope = (x, z) => Math.hypot(at(x + 2, z) - at(x - 2, z), at(x, z + 2) - at(x, z - 2)) / 4;
  const add = (m, x, z, s, y, dense, tall = 0.5, tint = r()) => { if (x < 0 || z < 0 || x >= TILE || z >= TILE) return; L.push({ m, x, z, s, y: y ?? at(x, z), yaw: r(), tall, tint, dense }); };
  const free = new Uint8Array(N * N); // where something big stands already
  const block = (x, z, q) => { const a = Math.ceil(q); for (let j = -a; j <= a; j++) for (let i = -a; i <= a; i++) if (i * i + j * j <= q * q) { const u = Math.floor(x) + B + i, v = Math.floor(z) + B + j; if (u >= 0 && v >= 0 && u < N && v < N) free[v * N + u] = 1; } };

  // 1. trees that are on the map: real places
  for (let i = 0; i < p.pType.length; i++) if (p.pType[i] === 0) {
    let x = p.pPos[i * 2] / 10 - tx, z = p.pPos[i * 2 + 1] / 10 - tz; if (x < 0 || z < 0 || x >= TILE || z >= TILE) continue; let k = ix(x, z); if (dWall[k] < 0.6) continue;
    if (cls[k] === GC.ROAD) { let ok = false; for (let q = 1; q < 5 && !ok; q++) for (let a = 0; a < 8; a++) { const u = x + Math.sin(a * 0.785) * q, v = z + Math.cos(a * 0.785) * q; if (u < 0 || v < 0 || u >= TILE || v >= TILE) continue; const e = ix(u, v); if (cls[e] !== GC.ROAD && dWall[e] > 1) { x = u; z = v; k = e; ok = true; break; } } if (!ok) continue; }
    const c = cov(x, z) & 15, kv = inTown(X0 + x, Z0 + z), q = kv ? h2(Math.floor((X0 + x) / 56), Math.floor((Z0 + z) / 56) + 9) : r(), town = kv || c === COVER.CITY || c === COVER.YARD, m = kv ? (q < 0.72 ? M.linden : M.maple) : town ? (q < 0.72 ? M.linden : q < 0.92 ? M.maple : M.birchA) : c === COVER.GRAVE || c === COVER.PARK ? (q < 0.4 ? M.linden : q < 0.7 ? M.maple : q < 0.86 ? M.birchA : M.oakA) : q < 0.3 ? M.birchA : q < 0.55 ? M.maple : q < 0.75 ? M.oakB : q < 0.9 ? M.pineA : M.rowan;
    const wall = Math.min(dWall[k], 9), s = Math.min(kv ? 0.6 + 0.09 * r() + 0.1 * q : town ? 0.62 + 0.22 * r() : 0.75 + 0.35 * r(), (wall + 1.5) / CROWN[m]); add(m, x, z, Math.max(0.42, s), undefined, 0, 0.5 + 0.2 * (r() - 0.5)); block(x, z, 3.2);
  }

  // 2. woods: a jittered grid, thinned by the density on the map
  const G = 3.9, n = Math.floor(TILE / G), g = TILE / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.08 + 0.84 * r()) * g, z = (j + 0.08 + 0.84 * r()) * g, r1 = r(), r2 = r(), r3 = r(), k = ix(x, z); if (dHard[k] < 0.9 || dPath[k] < 0.8 || dWall[k] < 2.6 || free[k] || cls[k] === GC.SAND || cls[k] === GC.GRASS) continue;
    const c = cov(x + (r2 - 0.5) * 5, z + (r3 - 0.5) * 5), f = c >> 4, cv = c & 15; if (f < 4 && cv !== COVER.ROCK) continue; const y = at(x, z); if (y < 0.8) continue; const wx = X0 + x, wz = Z0 + z, sl = slope(x, z); if (sl > 1.15 && r1 > 0.25) continue;
    const gap = fbm(wx / 21 + 40, wz / 21), stand = fbm(wx / 95, wz / 95 + 60), spr = fbm(wx / 170 + 9, wz / 170 + 31), rel = y - (at(x + 14, z) + at(x - 14, z) + at(x, z + 14) + at(x, z - 14)) / 4, dry = 0.5 + rel * 0.18 + sl * 0.25 + (stand - 0.5) * 1.6 + Math.min(0.2, 6 / (y + 6) - 0.1);
    if (cv === COVER.ROCK) { if (r1 < 0.05 && sl < 0.7) add(r2 < 0.55 ? M.pineC : r2 < 0.75 ? M.birchB : M.oakB, x, z, 0.5 + 0.35 * r3, y, 0, 0.35); else if (r1 < 0.12) add(r2 < 0.75 ? M.juniper : M.rowan, x, z, r2 < 0.75 ? 0.6 + 0.6 * r3 : 0.5, y, 0, 0.3); continue; }
    let pr = f / 13; if (f < 10) pr *= 0.62; if (gap < 0.3) pr *= 0.35; if (r1 > pr * 0.96) continue; const edge = Math.min(1, dHard[k] / 6), dense = f >= 10 ? 1 : 0.35;
    let m, s, tall = 0.5 + (r3 - 0.5) * 0.5; const wt = r2;
    if (spr > 0.6 && dry < 0.75) { m = wt < 0.62 ? M.spruceA : wt < 0.86 ? M.spruceB : wt < 0.95 ? M.birchA : M.pineA; s = m === M.spruceA ? 0.72 + 0.42 * r3 : 0.8 + 0.5 * r3; }
    else if (dry > 0.62) { m = wt < 0.4 ? M.pineA : wt < 0.66 ? M.pineB : wt < 0.8 ? M.pineC : wt < 0.87 ? M.birchA : wt < 0.93 ? M.oakB : wt < 0.97 ? M.youngP : M.juniper; s = (m === M.pineC ? 0.85 : 0.68) + 0.36 * r3; if (sl > 0.6 || rel > 1.2) s *= 0.86; }
    else if (dry > 0.4) { m = wt < 0.22 ? M.pineA : wt < 0.38 ? M.pineB : wt < 0.58 ? M.birchA : wt < 0.66 ? M.birchB : wt < 0.8 ? M.oakB : wt < 0.86 ? M.spruceA : wt < 0.91 ? M.spruceB : wt < 0.95 ? M.rowan : wt < 0.98 ? M.hazel : M.aspen; s = 0.72 + 0.4 * r3; }
    else { m = wt < 0.24 ? M.birchA : wt < 0.36 ? M.birchB : wt < 0.52 ? M.aspen : wt < 0.68 ? M.oakB : wt < 0.78 ? M.oakA : wt < 0.86 ? M.rowan : wt < 0.95 ? M.hazel : M.spruceB; s = 0.72 + 0.4 * r3; }
    // smaller trees and more bushes at the edge of a wood
    if (edge < 1 && r1 / pr < 0.35 * (1 - edge)) { m = wt < 0.3 ? M.hazel : wt < 0.55 ? M.rowan : wt < 0.8 ? M.birchB : M.youngP; s = 0.6 + 0.4 * r3; }
    if (dHard[k] < 0.5 * CROWN[m] * s * 0.5) continue; s = Math.min(s, (dWall[k] + 0.6) / CROWN[m] + 0.15); if (s < 0.4) continue; add(m, x, z, s, y, dense, tall); if (r1 < 0.05) add(r2 < 0.5 ? M.youngP : M.hazel, x + 1.7, z + 1.1, 0.42 + 0.4 * r3, undefined, dense);
  }

  // 3. gardens, parks, graveyards and yards: single trees on a coarse grid
  const single = (step, seed, f) => { const q = rnd(p.k * 64 + t + seed), c = Math.floor(TILE / step), s = TILE / c; for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) { const x = (i + 0.1 + 0.8 * q()) * s, z = (j + 0.1 + 0.8 * q()) * s, a = q(), b = q(), d = q(), k = ix(x, z), o = cls[k]; if (free[k] || (o !== GC.REST && o !== GC.GRASS)) continue; const y = at(x, z); if (y < 0.7) continue; f(x, z, a, b, d, k, cov(x, z) & 15, cov(x, z) >> 4, o, y); } };
  single(7.4, 7001, (x, z, a, b, d, k, c, f, o, y) => {
    if (dWall[k] < 2.4 || dHard[k] < 1.3 || f > 8) return; let m = -1, s = 0.6 + 0.35 * d;
    if (c === COVER.GARDEN) { if (a > (dWall[k] > 14 ? 0.5 : 0.24)) return; m = b < 0.2 ? M.birchA : b < 0.32 ? M.maple : b < 0.44 ? M.pineA : b < 0.52 ? M.pineB : b < 0.64 ? M.oakB : b < 0.7 ? M.oakA : b < 0.84 ? M.rowan : b < 0.89 ? M.spruceB : M.hazel; if (m === M.oakA) s *= 0.8; }
    else if (c === COVER.PARK && inTown(X0 + x, Z0 + z)) { if (a > (dHard[k] < 4.5 ? 0.42 : 0.12)) return; m = b < 0.62 ? M.linden : b < 0.86 ? M.maple : b < 0.94 ? M.birchA : M.oakA; s = 0.72 + 0.2 * d; }
    else if (c === COVER.PARK) { if (a > (o === GC.GRASS ? 0.1 : 0.2)) return; m = b < 0.24 ? M.linden : b < 0.44 ? M.maple : b < 0.62 ? M.birchA : b < 0.8 ? M.oakA : b < 0.92 ? M.pineB : M.rowan; s = 0.75 + 0.35 * d; }
    else if (c === COVER.GRAVE) { if (a > 0.16) return; m = b < 0.45 ? M.birchA : b < 0.7 ? M.linden : b < 0.85 ? M.maple : M.spruceB; s = 0.7 + 0.35 * d; }
    else if (c === COVER.YARD) { if (a > 0.1) return; m = b < 0.5 ? M.birchA : b < 0.7 ? M.rowan : b < 0.85 ? M.maple : M.pineA; }
    else if (c === COVER.CITY) { if (a > 0.03 || inTown(X0 + x, Z0 + z)) return; m = b < 0.5 ? M.linden : b < 0.75 ? M.maple : M.birchB; }
    else if (c === COVER.WILD && f < 4) { if (a > 0.16) return; m = b < 0.35 ? M.birchB : b < 0.6 ? M.rowan : b < 0.8 ? M.pineA : M.hazel; }
    else if (c === COVER.FIELD) { if (a > 0.25 || dHard[k] > 5) return; m = b < 0.5 ? M.birchB : b < 0.8 ? M.rowan : M.oakB; if (fbm((X0 + x) / 40, (Z0 + z) / 40) < 0.55) return; }
    else if (c === COVER.WET) { if (a > 0.2) return; m = b < 0.6 ? M.birchB : M.hazel; s *= 0.8; } else return;
    s = Math.min(s, (dWall[k] + 1.2) / CROWN[m], (dHard[k] + 2.2) / CROWN[m] + 0.2); if (s < 0.42) return; add(m, x, z, s, y, 0, 0.35 + 0.3 * b); block(x, z, 1.8);
  });
  // bushes: along walls and along the edge of the plot, in rows
  single(1.9, 9001, (x, z, a, b, d, k, c, f, o, y) => {
    if (c !== COVER.GARDEN && c !== COVER.PARK && (c !== COVER.YARD || a > 0.3) || inTown(X0 + x, Z0 + z)) return; if (o === GC.GRASS || f > 8) return; const w = dWall[k], h = dHard[k], row = noise((X0 + x) / 13, (Z0 + z) / 13); let s = 0;
    if (w >= 0.9 && w < 2 && h > 0.8 && row > 0.62 && a < 0.55) s = 0.5 + 0.4 * d; else if (w > 2.5 && h >= 0.5 && h < 1.6 && row < 0.36 && a < 0.75 && c !== COVER.PARK) s = 0.6 + 0.35 * d; else if (w > 2.5 && h > 2 && a < 0.012) s = 0.7 + 0.7 * d; if (!s) return; add(b < 0.88 ? M.shrub : M.juniper, x, z, Math.min(s, w * 0.9 + 0.1), y, 0, 0.3 + 0.4 * b);
  });

  // 4. rock: rounded slabs where bare rock is, boulders at the shore, below steep ground and here and there in the woods
  const q = rnd(p.k * 64 + t + 33), C = 46, e = TILE / C; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const x = (i + q()) * e, z = (j + q()) * e, a = q(), b = q(), d = q(), yaw = q() * 6.283, k = ix(x, z), o = cls[k]; if (o !== GC.REST && o !== GC.SAND && o !== GC.BED) continue; const y = at(x, z); if (y < -1.2 || (lake[k] && y < 1)) continue; const c = cov(x, z), cv = c & 15, sl = slope(x, z), nx = fbm((X0 + x) / 26, (Z0 + z) / 26); let pr = 0, slab = 0.3;
    if (cv === COVER.ROCK) { pr = 0.2; slab = 0.6; if (y < 3.5) pr = 0.34; } else if (cv === COVER.CITY || cv === COVER.YARD || inTown(X0 + x, Z0 + z)) { if (o !== GC.BED) continue; pr = 0.04; slab = 0.35; } else if (o === GC.BED || y < 1.2) { pr = cv === COVER.SAND || o === GC.SAND ? 0.006 : nx > 0.5 ? 0.3 : 0.08; slab = 0.35; } else if (cv === COVER.WILD) { pr = 0.02 + (sl > 0.5 ? 0.1 : 0) + (nx > 0.6 ? 0.1 : 0); slab = 0.45; } else if (cv === COVER.GARDEN) { pr = nx > 0.62 ? 0.03 : 0.002; slab = 0.6; } else if (cv === COVER.WET) pr = 0.02;
    if (a > pr) continue; let sx, sy, sz, kind; if (b < slab) { sx = 1.4 + 3.4 * d * d + d; sz = sx * (0.5 + 0.5 * q()); sy = sx * (0.16 + 0.16 * q()); kind = 3 + ((q() * 2) | 0); } else { sx = 0.28 + 1.5 * d * d * d + 0.3 * d; sz = sx * (0.65 + 0.35 * q()); sy = sx * (0.5 + 0.35 * q()); kind = (q() * 3) | 0; }
    const clear = sx * 0.95 + 0.5; if (dWall[k] < clear + 0.4 || (o !== GC.BED && dHard[k] < clear) || dPath[k] < clear || free[k]) continue; R.push(x, y - sy * (kind > 2 ? 0.45 : 0.3), z, yaw, sx, sy, sz, kind);
  }
  // random order, so that a far tile can leave out the last ones
  for (let i = L.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0, o = L[i]; L[i] = L[j]; L[j] = o; }
  const c = L.length, a = new Uint16Array(c * 4), b = new Uint8Array(c * 4), cell = new Uint16Array(CELLS * CELLS + 1), order = new Uint16Array(c), key = new Uint8Array(c); let lo = 1e9, hi = -1e9;
  L.forEach((o, i) => { a[i * 4] = Math.min(65535, o.x / TILE * 65535); a[i * 4 + 1] = Math.max(0, Math.min(65535, (o.y + 20) * 100)); a[i * 4 + 2] = Math.min(65535, o.z / TILE * 65535); a[i * 4 + 3] = o.yaw * 65535; b[i * 4] = Math.max(0, Math.min(255, (o.s - 0.4) / 1.2 * 255)); b[i * 4 + 1] = Math.max(0, Math.min(1, o.tall)) * 255; b[i * 4 + 2] = o.tint * 255; b[i * 4 + 3] = o.m + 32 * Math.round(o.dense * 7); const q = key[i] = Math.min(CELLS - 1, (o.z / 16) | 0) * CELLS + Math.min(CELLS - 1, (o.x / 16) | 0); cell[q + 1]++; lo = Math.min(lo, o.y); hi = Math.max(hi, o.y); });
  for (let i = 0; i < CELLS * CELLS; i++) cell[i + 1] += cell[i]; const w = cell.slice(); for (let i = 0; i < c; i++) order[w[key[i]]++] = i; const f0 = new Uint8Array(4096); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) f0[j * 64 + i] = p.cover[((tz >> 2) + j) * 512 + (tx >> 2) + i] >> 4; return { n: c, a, b, cell, order, f0, rocks: new Float32Array(R), lo: c ? lo : 0, hi: c ? hi : 0 };
}

/** Groves of the far view for one pack, from the painted map (r, g, b of 256 x 256 pixels of 8 m). -> { n, a, b } packed as above, but x and z span the pack. */
export function plantFar(k, img, H) {
  const L = [], r = rnd(k + 5000), C = 64, e = PACK / C; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const x = (i + 0.1 + 0.8 * r()) * e, z = (j + 0.1 + 0.8 * r()) * e, u = Math.min(255, x >> 3), v = Math.min(255, z >> 3), o = (v * 256 + u) * 4, R = img[o], Gc = img[o + 1], Bc = img[o + 2], y = triHeight(H, 513, (k % NP) * 64 + x / 32, ((k / NP) | 0) * 64 + z / 32), q = r(), t = r(), w = r(); if (y < 1.5 || Bc > Gc || Gc - R < 6 || Gc > 108) continue; const d = Math.min(1, (112 - Gc) / 34); if (q > d) continue;
    const X = (k % NP) * PACK - HALF + x, Z = ((k / NP) | 0) * PACK - HALF + z, dry = fbm(X / 95, Z / 95 + 60); L.push(x, y, z, w, 0.8 + 0.35 * t, dry + (t - 0.5) * 0.4 > 0.5 ? M.groveP : M.groveL, r());
  }
  const n = L.length / 7, a = new Uint16Array(n * 4), b = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const o = i * 7; a[i * 4] = L[o] / PACK * 65535; a[i * 4 + 1] = Math.max(0, (L[o + 1] + 20) * 100); a[i * 4 + 2] = L[o + 2] / PACK * 65535; a[i * 4 + 3] = L[o + 3] * 65535; b[i * 4] = (L[o + 4] - 0.4) / 1.2 * 255; b[i * 4 + 1] = 100 + 60 * L[o + 6]; b[i * 4 + 2] = L[o + 6] * 255; b[i * 4 + 3] = L[o + 5] + 32 * 7; } return { n, a, b };
}
