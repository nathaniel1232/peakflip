// Ground truth for everything that touches the world: terrain height, normals, surface types, jumps and platforms.
// The GPU terrain uses the same cubic B-spline and the same detail relief, so what you see is what you stand on.
import { WORLD, LAKE, inPoly, KICKERS, ROADS, PISTES, RAIL, LOTS, LANDMARKS, LIFTS } from './layout.js';
import { PLAN as ROOMS, hostOf } from './rooms.js';
import { PLAN as ROPES } from './lifts-plan.js';
import { loadPNG } from '../core/png.js';
import { clamp, sat, smooth, noise2, fbm2 } from '../core/math.js';

const N = WORLD.n, H = WORLD.half, INV = 1 / WORLD.cell;
export const DETAIL = { n: 512, size: 128, amp: 0.42 };       // tiling relief: 0.25 m texels
export const SURF = { SNOW: 0, PISTE: 1, ICE: 2, ROAD: 3, ROCK: 4, WOOD: 5, FLOOR: 6, METAL: 7, PARK: 8 };
const GRID = 16, GN = Math.ceil(WORLD.size / GRID);

export class World {
  constructor() { this.ready = false; this.grid = new Map(); this.patches = []; this._out = { y: 0, nx: 0, ny: 1, nz: 0, surface: 0, patch: null }; }

  async load(base = 'assets/', progress = () => {}) {
    const [info, hp, mp, ap, fp] = await Promise.all([fetch(base + 'world.json').then((r) => r.json()), loadPNG(base + 'world-height.png').then((v) => (progress(0.4), v)), loadPNG(base + 'world-mask.png').then((v) => (progress(0.2), v)), loadPNG(base + 'world-aux.png').then((v) => (progress(0.1), v)), loadPNG(base + 'far-height.png').then((v) => (progress(0.3), v))]);
    const h = this.h = new Float32Array(N * N), k = info.span / 65535; for (let i = 0; i < h.length; i++) h[i] = info.lo + hp.data[i] * k;
    this.mask = mp.data; this.aux = ap.data; this.auxN = ap.w;
    this.farN = fp.w; const f = this.far = new Float32Array(fp.w * fp.h); for (let i = 0; i < f.length; i++) f[i] = info.farLo + fp.data[i] * info.farStep;
    for (const r of ROADS) r.path.y.set(info.roads[r.id]); for (const p of PISTES) p.path.y.set(info.pistes[p.id]); RAIL.path.y.set(info.rail); LOTS.forEach((l, i) => { l.y = info.lots[i]; }); for (const l of LANDMARKS) if (info.landmarks[l.id] !== undefined) l.y = info.landmarks[l.id];
    this._carve(); this._detail(); for (const l of LANDMARKS) if (l.y === undefined) l.y = this.heightAt(l.x, l.z);
    for (const q of KICKERS) this.addKicker(q); this.ready = true; return this;
  }

  /** Takes the snow out of rooms, off the loading places of the lifts and from under cabins that leave their station. */
  _carve() {
    const h = this.h, M = this.mask, C = WORLD.cell, cut = (x, z, r, fn) => { const i0 = Math.floor((x - r + H) / C), i1 = Math.floor((x + r + H) / C), j0 = Math.floor((z - r + H) / C), j1 = Math.floor((z + r + H) / C); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i, y = fn((i + 0.5) * C - H, (j + 0.5) * C - H, k); if (y < h[k]) h[k] = y; } };
    for (const p of ROOMS) { const o = hostOf(p); if (!o || o.y === undefined || p.floor > 4) continue; const c = Math.cos(o.rot), s = Math.sin(o.rot), y = o.y + p.floor - 0.16; cut(o.x + p.u * c + p.v * s, o.z - p.u * s + p.v * c, Math.hypot(p.w, p.d) / 2 + 3, (x, z, k) => { const dx = x - o.x, dz = z - o.z, u = Math.abs(dx * c - dz * s - p.u) - p.w / 2, v = Math.abs(dx * s + dz * c - p.v) - p.d / 2, e = Math.max(u, v); if (e < 0.4 && M[k * 3 + 2] < 160) M[k * 3 + 2] = 160; return e < 2.6 ? y : e < 5 ? y + (e - 2.6) * 0.5 : 1e9; }); }
    for (const l of LIFTS) { const P = ROPES[l.id]; if (!P?.towers) continue; const L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), tx = (l.b[0] - l.a[0]) / L, tz = (l.b[1] - l.a[1]) / L, car = l.kind === 'cablecar', down = car ? 5.91 : l.kind === 'gondola' ? 4.5 : 4.22, wide = car ? 4.6 : l.kind === 'gondola' ? 4 : 5.5; for (const [q, dir, y0, T] of [[l.a, 1, P.ya, P.towers[0]], [l.b, -1, P.yb, P.towers[P.towers.length - 1]]]) { const s1 = dir > 0 ? T[0] : L - T[0], rope = (s) => (s <= 8 ? y0 : y0 + (T[2] - y0) * (s - 8) / (s1 - 8) - 0.5 * P.k * (s - 8) * (s1 - s)), far = car ? 34 : 13; cut(q[0], q[1], far + 2, (x, z) => { const dx = x - q[0], dz = z - q[1], s = (dx * tx + dz * tz) * dir, o = Math.abs(dz * tx - dx * tz) - wide; if (s < -13 || s > far || o > 3) return 1e9; return rope(s) - down + 0.02 - (car ? 1.15 * smooth(6, 10, s) : 0) + (o > 0 ? o * o * 0.25 : 0); }); } }
  }
  /** Tiling small relief: wind drifts and settled lumps. Same data goes to the GPU. */
  _detail() {
    const n = DETAIL.n, d = this.detail = new Float32Array(n * n), P = 32, tn = (x, y, f, s) => { // tileable by blending wrapped copies
      const u = x / n, v = y / n, a = noise2(u * f, v * f, s), b = noise2((u - 1) * f, v * f, s), c = noise2(u * f, (v - 1) * f, s), e = noise2((u - 1) * f, (v - 1) * f, s), su = smooth(0.75, 1, u), sv = smooth(0.75, 1, v); return (a * (1 - su) + b * su) * (1 - sv) + (c * (1 - su) + e * su) * sv; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = tn(x, y, 11, 3) * 0.9; const drift = 1 - Math.abs(tn(x + w * 9, y * 0.55 + w * 14, 19, 5)); d[y * n + x] = tn(x, y, 9, 1) * 0.5 + (drift * drift - 0.5) * 0.42 + tn(x, y, P, 7) * 0.2 + tn(x, y, 71, 9) * 0.07; }
  }
  detailAt(x, z) {
    const n = DETAIL.n, s = n / DETAIL.size; let u = x * s, v = z * s; const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j; const m = n - 1, a = (j & m) * n, b = ((j + 1) & m) * n, d = this.detail; return (d[a + (i & m)] * (1 - u) + d[a + ((i + 1) & m)] * u) * (1 - v) + (d[b + (i & m)] * (1 - u) + d[b + ((i + 1) & m)] * u) * v;
  }
  /** Share of the small relief that is present here (none on pistes, roads and ice). */
  roughAt(x, z) { const m = this._mask(x, z); return DETAIL.amp * (1 - m[0]) * (1 - sat(m[2] * 1.6)) * smooth(0.12, 0.8, this.baseAt(x, z) > 2 || x < 760 || x > 1920 || z < 520 || z > 1370 ? 1 : 0); }
  _mask(x, z) { // bilinear piste, forest, plow in 0..1 (reused array)
    const o = this._m || (this._m = [0, 0, 0]); let u = clamp((x + H) * INV - 0.5, 0, N - 1.001), v = clamp((z + H) * INV - 0.5, 0, N - 1.001); const i = u | 0, j = v | 0; u -= i; v -= j; const k = (j * N + i) * 3, m = this.mask, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v, q = N * 3; for (let t = 0; t < 3; t++) o[t] = (m[k + t] * a + m[k + 3 + t] * b + m[k + q + t] * c + m[k + q + 3 + t] * d) / 255; return o;
  }
  pisteAt(x, z) { return this._mask(x, z)[0]; } forestAt(x, z) { return this._mask(x, z)[1]; } plowAt(x, z) { return this._mask(x, z)[2]; }
  rockAt(x, z) { const n = this.auxN, i = clamp(Math.floor((x + H) / WORLD.size * n), 0, n - 1), j = clamp(Math.floor((z + H) / WORLD.size * n), 0, n - 1); return this.aux[(j * n + i) * 3 + 1] / 248; }
  onLake(x, z) { return x > 820 && x < 1862 && z > 580 && z < 1310 && inPoly(LAKE, x, z); }

  /** Smooth terrain without the small relief. */
  baseAt(x, z) {
    let u = (x + H) * INV - 0.5, v = (z + H) * INV - 0.5; u = u < 1 ? 1 : u > N - 3 ? N - 3 : u; v = v < 1 ? 1 : v > N - 3 ? N - 3 : v; const i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, a1 = 1 - a, b1 = 1 - b;
    const w0 = a1 * a1 * a1 / 6, w1 = (4 - 6 * a * a + 3 * a * a * a) / 6, w3 = a * a * a / 6, w2 = 1 - w0 - w1 - w3, y0 = b1 * b1 * b1 / 6, y1 = (4 - 6 * b * b + 3 * b * b * b) / 6, y3 = b * b * b / 6, y2 = 1 - y0 - y1 - y3; let k = (j - 1) * N + i - 1;
    let r = (h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3) * y0; k += N; r += (h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3) * y1; k += N; r += (h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3) * y2; k += N; return r + (h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3) * y3;
  }
  /** Terrain surface height at x, z. */
  heightAt(x, z) { const r = this.roughAt(x, z); return this.baseAt(x, z) + (r > 0.002 ? this.detailAt(x, z) * r : 0); }
  /** Unit normal. e: sampling distance in metres, larger = smoother. */
  normalAt(x, z, out = {}, e = 0.6) { const sx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e), sz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e), l = 1 / Math.sqrt(sx * sx + sz * sz + 1); out.nx = -sx * l; out.ny = l; out.nz = -sz * l; return out; }
  /** Where the streets laid something to walk on: 0 open snow, 1 trodden snow, 2 stone. Boots only sink into 0. Quarter metres, two bits each. */
  firmAt(x, z) { const i = Math.floor(x * 4), j = Math.floor(z * 4), c = this._firm?.get((i >> 8) * 4096 + (j >> 8)); if (!c) return 0; const n = (j & 255) * 256 + (i & 255); return c[n >> 2] >> (n & 3) * 2 & 3; }
  /** Marks a triangle of ground, a hand wider than it is, so that nothing stays open between two of them. */
  firm(ax, az, bx, bz, cx, cz, k) {
    const F = this._firm || (this._firm = new Map()), w = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(w) < 1e-6) return; const s = w > 0 ? 1 : -1, M = 0.13, la = -M * Math.hypot(bx - ax, bz - az), lb = -M * Math.hypot(cx - bx, cz - bz), lc = -M * Math.hypot(ax - cx, az - cz), i0 = Math.ceil((Math.min(ax, bx, cx) - M) * 4 - 0.5), i1 = Math.floor((Math.max(ax, bx, cx) + M) * 4 - 0.5), j0 = Math.ceil((Math.min(az, bz, cz) - M) * 4 - 0.5), j1 = Math.floor((Math.max(az, bz, cz) + M) * 4 - 0.5);
    for (let j = j0; j <= j1; j++) { const z = (j + 0.5) / 4; for (let i = i0; i <= i1; i++) { const x = (i + 0.5) / 4; if (s * ((bx - ax) * (z - az) - (bz - az) * (x - ax)) < la || s * ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) < lb || s * ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) < lc) continue; const id = (i >> 8) * 4096 + (j >> 8); let c = F.get(id); if (!c) F.set(id, c = new Uint8Array(16384)); const n = (j & 255) * 256 + (i & 255), h = (n & 3) * 2; if (k > (c[n >> 2] >> h & 3)) c[n >> 2] = c[n >> 2] & ~(3 << h) | k << h; } }
  }
  surfaceAt(x, z) { if (this.onLake(x, z)) return SURF.ICE; const m = this._mask(x, z); if (m[2] > 0.5) return SURF.ROAD; if (m[0] > 0.45) return SURF.PISTE; return this.rockAt(x, z) > 0.62 ? SURF.ROCK : SURF.SNOW; }

  // ---- raised ground: kickers, decks, floors, stairs ---------------------------------------------------------------
  /**
   * A patch of walkable ground above the terrain.
   *   { minX, maxX, minZ, maxZ, surface, height(x, z) -> metres or -Infinity when outside, data }
   * Patches may overlap; groundAt picks the highest one that is not above the asker's knees.
   */
  addPatch(p) { this.patches.push(p); for (let j = Math.floor((p.minZ + H) / GRID); j <= Math.floor((p.maxZ + H) / GRID); j++) for (let i = Math.floor((p.minX + H) / GRID); i <= Math.floor((p.maxX + H) / GRID); i++) { const k = j * GN + i; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(p); } return p; }
  removePatch(p) { this.patches = this.patches.filter((q) => q !== p); for (const [k, a] of this.grid) if (a.includes(p)) this.grid.set(k, a.filter((q) => q !== p)); }
  /** Level rectangle, e.g. a terrace or a floor. rot as in layout.js */
  addPlatform({ x, z, rot = 0, w, d, y, surface = SURF.WOOD, data = null, hole = null }) {
    const c = Math.cos(rot), s = Math.sin(rot), R = (Math.abs(w * c) + Math.abs(d * s)) / 2, Q = (Math.abs(w * s) + Math.abs(d * c)) / 2;
    return this.addPatch({ minX: x - R, maxX: x + R, minZ: z - Q, maxZ: z + Q, surface, data, flat: true, height: (px, pz) => { const dx = px - x, dz = pz - z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2 && !(hole && hole(u, v)) ? y : -Infinity; } });
  }
  /** Straight ramp or stairs between two points, w wide. */
  addRamp({ a, b, w, surface = SURF.WOOD, data = null }) { const ex = b[0] - a[0], ez = b[2] - a[2], l2 = ex * ex + ez * ez, l = Math.sqrt(l2), m = w / 2; return this.addPatch({ minX: Math.min(a[0], b[0]) - m, maxX: Math.max(a[0], b[0]) + m, minZ: Math.min(a[2], b[2]) - m, maxZ: Math.max(a[2], b[2]) + m, surface, data, height: (x, z) => { const px = x - a[0], pz = z - a[2], t = (px * ex + pz * ez) / l2; if (t < 0 || t > 1 || Math.abs(px * ez - pz * ex) / l > m) return -Infinity; return a[1] + (b[1] - a[1]) * t; } }); }

  addKicker(q) {
    const f = { x: Math.sin(q.rot), z: Math.cos(q.rot) }, land = q.land, tail = land * 1.35 + 5, hw = q.w / 2, deck = q.h * 0.72, side = 1.6, R = Math.hypot(Math.max(q.len, land + tail), hw + side) + 1;
    const rise = (x, z) => { // extra height above the terrain
      const dx = x - q.x, dz = z - q.z, v = dx * f.x + dz * f.z, u = Math.abs(dx * f.z - dz * f.x); if (v < -q.len || v > land + tail || u > hw + side + 1.5) return 0; let h;
      if (v <= 0) { const t = (v + q.len) / q.len; h = q.h * (t * t * 0.86 + t * 0.14); } else if (v < 0.5) h = q.h + (deck - q.h) * (v / 0.5); else if (v < land) h = deck; else { const t = (v - land) / tail; h = deck * (1 - t * t * (3 - 2 * t)); }
      const ww = hw + 1.5 * smooth(0.5, 4, v); return h * (1 - smooth(ww, ww + side * (0.35 + h * 0.3), u));
    };
    q.y = this.heightAt(q.x, q.z) + q.h; const W = this; q.patch = this.addPatch({ minX: q.x - R, maxX: q.x + R, minZ: q.z - R, maxZ: q.z + R, surface: SURF.PARK, data: q, rise, height: (x, z) => { const r = rise(x, z); return r > 0.004 ? W.heightAt(x, z) + r : -Infinity; } }); return q.patch;
  }

  /**
   * What is under a point. yHint: current height of the feet; surfaces higher than yHint + step are ignored.
   * Returns a shared object { y, nx, ny, nz, surface, patch }: copy what you need to keep.
   */
  groundAt(x, z, yHint = 1e9, step = 0.55, out = this._out) {
    let y = this.heightAt(x, z), best = null; const i = Math.floor((x + H) / GRID), j = Math.floor((z + H) / GRID), a = this.grid.get(j * GN + i);
    if (a) for (const p of a) { if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue; const h = p.height(x, z); if (h > y && h <= yHint + step) { y = h; best = p; } }
    out.y = y; out.patch = best;
    if (best) { out.surface = best.surface; if (best.flat) { out.nx = 0; out.ny = 1; out.nz = 0; } else { const e = 0.35, g = (px, pz) => { const h = best.height(px, pz); return h > -1e8 ? h : Math.max(this.heightAt(px, pz), y - 2 * e); }, sx = (g(x + e, z) - g(x - e, z)) / (2 * e), sz = (g(x, z + e) - g(x, z - e)) / (2 * e), l = 1 / Math.sqrt(sx * sx + sz * sz + 1); out.nx = -sx * l; out.ny = l; out.nz = -sz * l; } } else { out.surface = this.surfaceAt(x, z); this.normalAt(x, z, out); }
    return out;
  }
  /** Height only, same rules as groundAt but cheaper. */
  topAt(x, z, yHint = 1e9, step = 0.55) {
    let y = this.heightAt(x, z); const a = this.grid.get(Math.floor((z + H) / GRID) * GN + Math.floor((x + H) / GRID)); if (a) for (const p of a) { if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue; const h = p.height(x, z); if (h > y && h <= yHint + step) y = h; } return y;
  }
  /** First terrain hit along a ray (dir normalised). Returns distance or -1. */
  rayTerrain(ox, oy, oz, dx, dy, dz, max = 400) {
    let t = 0, prev = oy - this.baseAt(ox, oz); if (prev < 0) return 0; while (t < max) { const st = Math.max(0.4, prev * 0.45); t += st; const e = oy + dy * t - this.heightAt(ox + dx * t, oz + dz * t); if (e < 0) { let a = t - st, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (oy + dy * m - this.heightAt(ox + dx * m, oz + dz * m) < 0) b = m; else a = m; } return b; } prev = e; } return -1;
  }
}
