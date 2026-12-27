// Decides where every tree stands. Pure data, no rendering, runs in Node too (tools/lab-forest-node.mjs).
import { WORLD, LAKE, polyDist, KICKERS, ROADS, RAIL, PISTES, LIFTS, LOTS, LANDMARKS } from './layout.js';
import { hash2, noise2, smooth, clamp, sat, lerp, TAU } from '../core/math.js';
import { TREES } from './forest-build.js';

const H = WORLD.half, N = WORLD.n;
export const CELL = 32, CN = WORLD.size / CELL, CHUNK = 16, KN = CN / CHUNK;   // 32 m cells, 512 m chunks
export const cellKey = (cx, cz) => ((cz >> 4) * KN + (cx >> 4)) * 256 + (cz & 15) * 16 + (cx & 15);
const STEP = 5.6, G10 = 512;
const ID = Object.fromEntries(TREES.map((t, i) => [t.id, i]));

/** Coarse map (10 m) of what is close, so most trees need no exact test at all. */
const B = { PISTE: 1, ROAD: 2, LIFT: 4, HOUSE: 8, LAKE: 16, KICK: 32 };
function blockers() {
  const g = new Uint8Array(G10 * G10), disc = (x, z, r, b) => { const i0 = clamp(Math.floor((x - r + H) / 10), 0, G10 - 1), i1 = clamp(Math.floor((x + r + H) / 10), 0, G10 - 1), j0 = clamp(Math.floor((z - r + H) / 10), 0, G10 - 1), j1 = clamp(Math.floor((z + r + H) / 10), 0, G10 - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * G10 + i] |= b; };
  const line = (p, r, b) => { for (let i = 0; i < p.n; i += 2) disc(p.x[i], p.z[i], r + 8, b); };
  for (const p of PISTES) line(p.path, p.w * 1.2 + 14, B.PISTE); for (const p of ROADS) line(p.path, p.w / 2 + 6, B.ROAD); line(RAIL.path, 9, B.ROAD);
  for (const l of LIFTS) { const n = Math.ceil(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / 10); for (let i = 0; i <= n; i++) disc(lerp(l.a[0], l.b[0], i / n), lerp(l.a[1], l.b[1], i / n), 16, B.LIFT); }
  for (const l of LOTS) disc(l.x, l.z, Math.hypot(l.w, l.d) / 2 + 6, B.HOUSE); for (const l of LANDMARKS) disc(l.x, l.z, Math.hypot(l.w, l.d) / 2 + l.pad + 6, B.HOUSE); for (const q of KICKERS) disc(q.x, q.z, q.len + q.land * 2.4 + 14, B.KICK); return g;
}
const segDist = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = sat(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)); return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); };
const inHouse = (l, x, z, m) => { const c = Math.cos(l.rot), s = Math.sin(l.rot), dx = x - l.x, dz = z - l.z, u = Math.abs(dx * c - dz * s) - l.w / 2, v = Math.abs(dx * s + dz * c) - l.d / 2; return Math.max(u, v) < m; };
/** Distances a trunk has to keep. Exported so the lab can count violations with its own margin. */
export const KEEP = { piste: 2.2, road: 3.4, rail: 4, lift: 7, house: 3.5, lake: 5 };
const tmp = {};
/** Name of the thing a point is too close to, or null. */
export function blockedBy(world, x, z, flags = 255, k = 1) {
  if (flags & B.PISTE) for (const p of PISTES) { const n = p.path.near(x, z, p.w * 1.17 + KEEP.piste * k, -1, tmp); if (n) return 'piste'; }
  if (flags & B.ROAD) { for (const r of ROADS) if (r.path.near(x, z, r.w / 2 + KEEP.road * k, -1, tmp)) return 'road'; if (RAIL.path.near(x, z, RAIL.w / 2 + KEEP.rail * k, -1, tmp)) return 'rail'; }
  if (flags & B.LIFT) for (const l of LIFTS) if (segDist(x, z, l.a, l.b) < KEEP.lift * k) return 'lift';
  if (flags & B.HOUSE) { for (const l of LOTS) if (inHouse(l, x, z, KEEP.house * k)) return 'lot'; for (const l of LANDMARKS) if (inHouse(l, x, z, (KEEP.house + l.pad * 0.4) * k)) return 'landmark'; }
  if (flags & B.KICK) for (const q of KICKERS) { const fx = Math.sin(q.rot), fz = Math.cos(q.rot), dx = x - q.x, dz = z - q.z, v = dx * fx + dz * fz, u = Math.abs(dx * fz - dz * fx); if (v > -q.len - 14 && v < q.land * 2.35 + 22 && u < q.w / 2 + 6) return 'kicker'; }
  return null;
}

/** Height where the trees give up, wanders with noise (same idea as the baked mask). */
export const lineAt = (x, z) => 268 + noise2(x / 420, z / 420, 71) * 42 + noise2(x / 120, z / 120, 73) * 14;

/**
 * Plants the forest. Returns arrays sorted by 512 m chunk, then 32 m cell:
 *   d: 12 floats per tree, ready for the instance buffers: x y z yaw | scale xz, scale y, tint, snow | slope x, slope z, shake, height + crowd
 *   kind, rad (trunk), start: first tree of each cell, plus counts
 */
export function plantForest(world) {
  const flag = blockers(), M = Math.floor(WORLD.size / STEP), cap = 150000, X = new Float32Array(cap), Z = new Float32Array(cap), F = new Float32Array(cap), KEY = new Uint16Array(cap), out = {}; let n = 0; const mask = world.mask;
  // forest within reach, 10 m cells: most of the map is skipped here
  const near = new Uint8Array(G10 * G10); for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) if (mask[(j * N + i) * 3 + 1] > 6) near[(j >> 2) * G10 + (i >> 2)] = 1;
  const far = new Uint8Array(G10 * G10); for (let j = 1; j < G10 - 1; j++) for (let i = 1; i < G10 - 1; i++) { const k = j * G10 + i; far[k] = near[k] | near[k - 1] | near[k + 1] | near[k - G10] | near[k + G10] | near[k - G10 - 1] | near[k - G10 + 1] | near[k + G10 - 1] | near[k + G10 + 1]; }
  for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
    const x = (i + 0.5 + (hash2(i, j, 11) - 0.5) * 0.92) * STEP - H, z = (j + 0.5 + (hash2(i, j, 12) - 0.5) * 0.92) * STEP - H, k10 = ((z + H) / 10 | 0) * G10 + ((x + H) / 10 | 0); if (!far[k10]) continue; const fl = flag[k10]; let f = world.forestAt(x, z);
    if (fl & B.PISTE && f < 0.95) { // the baked mask keeps 14 m to the piste; real runs have trees right at the edge
      let best = 1e9, bp = null, bi = 0; for (const p of PISTES) { const q = p.path.near(x, z, p.w * 1.17 + 16, -1, tmp); if (q && q.d < best) { best = q.d; bp = p; bi = q.i; } }
      if (bp && best > bp.w * 1.17 + KEEP.piste) { const dx = x - bp.path.x[bi], dz = z - bp.path.z[bi], l = Math.hypot(dx, dz) || 1, g = Math.max(world.forestAt(x + dx / l * 10, z + dz / l * 10), world.forestAt(x + dx / l * 15, z + dz / l * 15)); f = Math.max(f, g * (0.72 + 0.28 * smooth(2, 9, best - bp.w * 1.17))); }
    }
    if (f < 0.05) continue; const big = noise2(x / 150, z / 150, 21), small = noise2(x / 41, z / 41, 22), glade = smooth(-0.62, -0.12, big * 0.62 + small * 0.6), p = Math.pow(f, 1.25) * (0.1 + 0.56 * glade + 0.14 * sat(small)); if (hash2(i, j, 13) > p) continue;
    if (fl && blockedBy(world, x, z, fl)) continue; if (x > 780 && x < 1900 && z > 540 && z < 1350 && polyDist(LAKE, x, z) < KEEP.lake) continue; if (world.pisteAt(x, z) > 0.06 || world.plowAt(x, z) > 0.12) continue;
    if (n === cap) break; X[n] = x; Z[n] = z; F[n] = Math.min(1, f * (0.25 + 0.75 * glade)); KEY[n] = cellKey(clamp((x + H) / CELL | 0, 0, CN - 1), clamp((z + H) / CELL | 0, 0, CN - 1)); n++;
  }
  // sort by cell
  const cells = KN * KN * 256, start = new Uint32Array(cells + 1); for (let i = 0; i < n; i++) start[KEY[i] + 1]++; for (let i = 0; i < cells; i++) start[i + 1] += start[i]; const at = start.slice(), order = new Uint32Array(n); for (let i = 0; i < n; i++) order[at[KEY[i]]++] = i;
  const d = new Float32Array(n * 12), kind = new Uint8Array(n), rad = new Float32Array(n), h = world.h, minY = new Float32Array(cells).fill(1e9), maxY = new Float32Array(cells).fill(-1e9), count = new Uint32Array(TREES.length); let maxR = 0;
  for (let q = 0; q < n; q++) {
    const s = order[q], x = X[s], z = Z[s], f = F[s], a = Math.floor(x * 16), b = Math.floor(z * 16), r = (k) => hash2(a, b, 100 + k), y0 = world.heightAt(x, z), gi = clamp((x + H) / 2.5 | 0, 1, N - 2), gj = clamp((z + H) / 2.5 | 0, 1, N - 2), gk = gj * N + gi, sx = clamp((h[gk + 1] - h[gk - 1]) / 5, -1.6, 1.6), sz = clamp((h[gk + N] - h[gk - N]) / 5, -1.6, 1.6), line = lineAt(x, z), up = smooth(line - 110, line + 20, y0), age = noise2(x / 95, z / 95, 31), south = smooth(500, 1500, z + x * 0.2);
    // species: pine rules high up and on the shady side, larch everywhere in the sun, spruce only low down
    let larch = 0.34 + 0.42 * noise2(x / 230, z / 230, 41) + 0.18 * noise2(x / 60, z / 60, 42) - 0.1 * south, spr = lerp(0.42, 0, smooth(40, 170, y0)) + 0.16 * noise2(x / 170, z / 170, 43) * (1 - smooth(120, 220, y0)); larch = clamp(larch, 0.05, 0.82) * (1 - 0.35 * up); spr = clamp(spr, 0, 0.7) * (1 - larch); const c = r(1); let id, hh, w = 1;
    const youngP = 0.05 + 0.2 * (1 - f) * (1 - up) + 0.06 * sat(age), sp = c < larch ? 'L' : c < larch + spr ? 'S' : 'P';
    if (up > 0.35 && r(2) < smooth(0.35, 1, up) * 0.75) { id = r(3) < 0.62 && sp !== 'S' ? ID.windA : ID.windB; hh = lerp(2.1, 5.4, r(4)) * (1 - 0.3 * up); }
    else if (r(2) < 0.011 + 0.02 * (1 - f)) { id = ID.snag; hh = lerp(4.5, 10, r(4)); }
    else if (r(5) < youngP) { id = sp === 'P' || r(6) < 0.35 ? ID.youngP : ID.youngS; hh = lerp(1.3, 5, Math.pow(r(4), 1.4)); }
    else {
      const v = r(4), t = 0.5 + 0.42 * (v + r(7) - 1) + 0.2 * age, k = r(3); if (sp === 'L') { id = k < 0.4 ? ID.larchA : k < 0.72 ? ID.larchB : ID.larchC; hh = lerp(9.5, 20.5, t); } else if (sp === 'S') { id = k < 0.55 ? ID.spruceA : ID.spruceB; hh = lerp(8.5, 20, t); } else { id = k < 0.38 ? ID.pineA : k < 0.7 ? ID.pineB : ID.pineC; hh = lerp(7.2, 16, t); }
      hh *= lerp(1, 0.52, up); w = lerp(0.88, 1.16, r(8)) * lerp(1, 1.12, 1 - f);
    }
    const m = TREES[id], sy = hh / m.h, sxz = sy * w, tilt = Math.hypot(sx, sz), base = y0 - Math.min(0.5, tilt * m.trunk * sxz * 0.8) - 0.03, o = q * 12, wind = id === ID.windA ? 2.25 + (r(9) - 0.5) * 0.7 : r(9) * TAU;
    d[o] = x; d[o + 1] = base; d[o + 2] = z; d[o + 3] = wind; d[o + 4] = sxz; d[o + 5] = sy; d[o + 6] = clamp(0.5 + (r(10) - 0.5) * 0.7 + noise2(x / 80, z / 80, 51) * 0.35, 0, 1); d[o + 7] = lerp(0.8, 1.12, r(11)) * lerp(1, 0.62, up); d[o + 8] = sx; d[o + 9] = sz; d[o + 10] = 0; d[o + 11] = Math.max(1, Math.round(hh)) + Math.min(0.96, f * 0.95 * (1 - up));
    kind[q] = id; rad[q] = m.sp === 'young' ? 0.07 : clamp(m.trunk * sxz * 1.02, 0.1, 0.38); maxR = Math.max(maxR, rad[q]); count[id]++; const key = KEY[s]; minY[key] = Math.min(minY[key], base - 1); maxY[key] = Math.max(maxY[key], base + hh * 1.06);
  }
  return Object.assign(out, { n, d, kind, rad, start, minY, maxY, maxR, count });
}
