// Ground truth for everything that touches the world: ground height, normals, surfaces, water, and all raised or sunken floors.
// Packs of the map come in through stream.js. Where none is loaded yet a coarse grid of the whole city answers.
import { HALF, SIZE, PACK, TILE, NP, NT, HN, GC, COVER, KERB_H, triHeight, loadBin } from './data.js';
import { WORLD, loadCity } from './layout.js';
import { loadRoads } from './roads.js';
import { clamp } from '../core/math.js';

/** What the ground is made of, for feet, wheels and sound. */
export const SURF = { GRASS: 0, GRAVEL: 1, SAND: 2, ROAD: 3, ROCK: 4, WOOD: 5, FLOOR: 6, METAL: 7, PAVE: 8, WATER: 9, TURF: 10, FOREST: 11, TRACK: 12 };
const CLS = []; CLS[GC.REST] = -1; for (const [c, s] of [['ROAD', 'ROAD'], ['CYCLE', 'ROAD'], ['WALK', 'PAVE'], ['PAVE', 'PAVE'], ['GRAVEL', 'GRAVEL'], ['TURF', 'TURF'], ['GRASS', 'GRASS'], ['GRIT', 'GRAVEL'], ['TRACK', 'TRACK'], ['COURT', 'PAVE'], ['SAND', 'SAND'], ['BED', 'FOREST'], ['PARK', 'ROAD'], ['HOLE', 'ROAD'], ['RAIL', 'GRAVEL'], ['DIRT', 'FOREST'], ['QUAY', 'PAVE'], ['KERB', 'PAVE']]) CLS[GC[c]] = SURF[s];
const NAT = [SURF.FOREST, SURF.GRASS, SURF.GRASS, SURF.GRASS, SURF.GRAVEL, SURF.ROCK, SURF.GRASS, SURF.SAND, SURF.GRASS, SURF.PAVE, SURF.GRASS, SURF.SAND];
const GRID = 16, GN = Math.ceil(SIZE / GRID), H = HALF, FN = 513, FC = 32;

export class World {
  constructor() { this.ready = false; this.grid = new Map(); this.patches = new Set(); this.packs = new Array(64).fill(null); this.maps = new Array(NT * NT).fill(null); this.far = null; this._out = { y: 0, nx: 0, ny: 1, nz: 0, surface: 0, patch: null }; }

  /** City data, roads and the coarse grid of the whole map. The detailed packs follow with G.stream. */
  async load(base = 'assets/map/', progress = () => {}) {
    const [, , f] = await Promise.all([loadCity(base).then((v) => (progress(0.2), v)), loadRoads(base).then((v) => (progress(0.4), v)), loadBin(base + 'far.bin').then((v) => (progress(0.4), v))]);
    this.far = new Float32Array(FN * FN); for (let i = 0; i < this.far.length; i++) this.far[i] = f.h[i] / 100 - 20; this.farBoxes = f.b; this.ready = true; return this;
  }
  setPack(p) { this.packs[p.k] = p; p.X0 = (p.k % NP) * PACK - HALF; p.Z0 = ((p.k / NP) | 0) * PACK - HALF; if (p.wLevel) { p.lakes = []; for (let i = 0; i < p.wLevel.length; i++) { const v = []; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let q = p.wStart[i]; q < p.wStart[i + 1]; q++) { const x = p.wPts[q * 2] / 10 + p.X0, z = p.wPts[q * 2 + 1] / 10 + p.Z0; v.push(x, z); a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } p.lakes.push({ v, a, b, c, d, y: p.wLevel[i] === 9999 ? null : p.wLevel[i] / 100 - 20 }); } } if (p.rv) { p.rh = new Float32Array(65 * 65); for (let i = 0; i < p.rh.length; i++) p.rh[i] = p.rv[i] / 100 - 20; } }
  dropPack(k) { this.packs[k] = null; }
  packAt(x, z) { const i = Math.floor((x + H) / PACK), j = Math.floor((z + H) / PACK); return i < 0 || j < 0 || i >= NP || j >= NP ? null : this.packs[j * NP + i]; }

  /** Ground without kerbs and floors. */
  baseAt(x, z) { const p = this.packAt(x, z); if (p) return triHeight(p.H, HN, (x - p.X0) / 4, (z - p.Z0) / 4); return triHeight(this.far, FN, clamp((x + H) / FC, 0, 512), clamp((z + H) / FC, 0, 512)); }
  /** Ground class at a point, GC.REST where the tile is not loaded. */
  classAt(x, z) { const u = x + H, v = z + H, i = Math.floor(u / TILE), j = Math.floor(v / TILE); if (i < 0 || j < 0 || i >= NT || j >= NT) return 0; const m = this.maps[j * NT + i]; return m ? m[((v - j * TILE) * 2 | 0) * 512 + ((u - i * TILE) * 2 | 0)] : 0; }
  /** Surface of the ground: with pavements, and a deep pit where a tunnel mouth is cut into it. */
  heightAt(x, z) { const c = this.classAt(x, z), y = this.baseAt(x, z); this._cut = c === GC.HOLE; return c === GC.WALK ? y + KERB_H : c === GC.HOLE ? y - 30 : y; }
  /** Unit normal. e: sampling distance in metres, larger = smoother. */
  normalAt(x, z, out = {}, e = 0.6) { const sx = (this.baseAt(x + e, z) - this.baseAt(x - e, z)) / (2 * e), sz = (this.baseAt(x, z + e) - this.baseAt(x, z - e)) / (2 * e), l = 1 / Math.sqrt(sx * sx + sz * sz + 1); out.nx = -sx * l; out.ny = l; out.nz = -sz * l; return out; }
  _cover(x, z) { const p = this.packAt(x, z); if (!p) return 0; return p.cover[Math.min(511, (z - p.Z0) / 4 | 0) * 512 + Math.min(511, (x - p.X0) / 4 | 0)]; }
  coverAt(x, z) { return this._cover(x, z) & 15; }
  /** Forest density 0..1. */
  forestAt(x, z) { return (this._cover(x, z) >> 4) / 13; }
  surfaceAt(x, z) { const c = CLS[this.classAt(x, z)]; if (c >= 0) return c; const v = this._cover(x, z); return (v >> 4) > 3 && (v & 15) !== COVER.ROCK ? SURF.FOREST : NAT[v & 15] ?? SURF.GRASS; }
  rockAt(x, z) { return this.coverAt(x, z) === COVER.ROCK ? 1 : 0; } pisteAt() { return 0; } plowAt() { return 0; }
  /** Height of the water surface at a point, or -Infinity on dry land. */
  waterAt(x, z) {
    const p = this.packAt(x, z), y = this.baseAt(x, z); if (y < 0) { if (this.classAt(x, z) !== GC.HOLE) return 0; }
    if (p?.lakes) for (const l of p.lakes) { if (x < l.a || x > l.c || z < l.b || z > l.d) continue; const v = l.v; let c = false; for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) if ((v[i + 1] > z) !== (v[j + 1] > z) && x < (v[j] - v[i]) * (z - v[i + 1]) / (v[j + 1] - v[i + 1]) + v[i]) c = !c; if (c) return l.y ?? triHeight(p.rh, 65, (x - p.X0) / 32, (z - p.Z0) / 32); } return -Infinity;
  }
  /** Depth of the water at a point, 0 on land. */
  depthAt(x, z) { const w = this.waterAt(x, z); return w === -Infinity ? 0 : Math.max(0, w - this.baseAt(x, z)); }
  onLake(x, z) { return this.waterAt(x, z) > -Infinity; }

  // ---- floors, stairs, bridges, tunnels ----------------------------------------------------------------------------------
  /**
   * A patch of walkable ground: { minX, maxX, minZ, maxZ, surface, flat, data, height(x, z) -> metres or -Infinity when outside }
   * Patches may overlap and lie one above the other; groundAt picks the highest one that is not above the asker's knees.
   */
  addPatch(p) { this.patches.add(p); const c = p._c = []; for (let j = Math.floor((p.minZ + H) / GRID); j <= Math.floor((p.maxZ + H) / GRID); j++) for (let i = Math.floor((p.minX + H) / GRID); i <= Math.floor((p.maxX + H) / GRID); i++) { const k = j * GN + i; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(p); c.push(k); } return p; }
  removePatch(p) { if (!this.patches.delete(p)) return; for (const k of p._c) { const a = this.grid.get(k), i = a ? a.indexOf(p) : -1; if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); if (!a.length) this.grid.delete(k); } } }
  /** Level rectangle, e.g. a terrace or a floor. hole(u, v) cuts out stairwells. */
  addPlatform({ x, z, rot = 0, w, d, y, surface = SURF.WOOD, data = null, hole = null }) {
    const c = Math.cos(rot), s = Math.sin(rot), R = (Math.abs(w * c) + Math.abs(d * s)) / 2, Q = (Math.abs(w * s) + Math.abs(d * c)) / 2;
    return this.addPatch({ minX: x - R, maxX: x + R, minZ: z - Q, maxZ: z + Q, surface, data, flat: true, height: (px, pz) => { const dx = px - x, dz = pz - z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2 && !(hole && hole(u, v)) ? y : -Infinity; } });
  }
  /** Level floor with any outline [[x, z], ...] in world metres. hole(x, z) cuts out stairwells. */
  addFloor(poly, y, { surface = SURF.WOOD, data = null, hole = null } = {}) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of poly) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return this.addPatch({ minX: a, maxX: c, minZ: b, maxZ: d, surface, data, flat: true, height: (x, z) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const p = poly[i], q = poly[j]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) k = !k; } return k && !(hole && hole(x, z)) ? y : -Infinity; } }); }
  /** Straight ramp or stairs between two points [x, y, z], w wide. */
  addRamp({ a, b, w, surface = SURF.WOOD, data = null, ext = 0 }) { const ex = b[0] - a[0], ez = b[2] - a[2], l2 = ex * ex + ez * ez, l = Math.sqrt(l2), m = w / 2, k = ext / l; return this.addPatch({ minX: Math.min(a[0], b[0]) - m - ext, maxX: Math.max(a[0], b[0]) + m + ext, minZ: Math.min(a[2], b[2]) - m - ext, maxZ: Math.max(a[2], b[2]) + m + ext, surface, data, height: (x, z) => { const px = x - a[0], pz = z - a[2], t = (px * ex + pz * ez) / l2; if (t < -k || t > 1 + k || Math.abs(px * ez - pz * ex) / l > m) return -Infinity; return a[1] + (b[1] - a[1]) * t; } }); }

  /** Height of the bare ground for someone at height yHint: far below it (tunnels, cellars) the ground is overhead and does not count. */
  _bare(x, z, yHint) { const y = this.heightAt(x, z); return yHint < y - 2 || this._cut ? -1e3 : y; }
  /** Nothing under a point: the bare ground, and where the ground is cut out (the rim of a house or tunnel) the level it had, so nobody drops through a gap. */
  _floor(x, z) { const y = this.heightAt(x, z); return this._cut ? y + 30 : y; }
  /**
   * What is under a point. yHint: current height of the feet; surfaces higher than yHint + step are ignored.
   * Returns a shared object { y, nx, ny, nz, surface, patch }: copy what you need to keep.
   */
  groundAt(x, z, yHint = 1e9, step = 0.55, out = this._out) {
    let y = this._bare(x, z, yHint), best = null; const a = this.grid.get(Math.floor((z + H) / GRID) * GN + Math.floor((x + H) / GRID));
    if (a) for (const p of a) { if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue; const h = p.height(x, z); if (h > y - 0.02 && h <= yHint + step) { y = h; best = p; } }
    if (y < -900) y = this._floor(x, z); out.y = y; out.patch = best;
    if (best) { out.surface = best.surface; if (best.flat) { out.nx = 0; out.ny = 1; out.nz = 0; } else { const e = 0.35, g = (px, pz) => { const h = best.height(px, pz); return h > -1e8 ? h : y; }, sx = (g(x + e, z) - g(x - e, z)) / (2 * e), sz = (g(x, z + e) - g(x, z - e)) / (2 * e), l = 1 / Math.sqrt(sx * sx + sz * sz + 1); out.nx = -sx * l; out.ny = l; out.nz = -sz * l; } } else { out.surface = this.surfaceAt(x, z); this.normalAt(x, z, out); }
    return out;
  }
  /** Height only, same rules as groundAt but cheaper. */
  topAt(x, z, yHint = 1e9, step = 0.55) { let y = this._bare(x, z, yHint); const a = this.grid.get(Math.floor((z + H) / GRID) * GN + Math.floor((x + H) / GRID)); if (a) for (const p of a) { if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue; const h = p.height(x, z); if (h > y && h <= yHint + step) y = h; } return y < -900 ? this._floor(x, z) : y; }
  /** First hit of a ray (dir normalised) with the bare ground. Returns distance or -1; always -1 for rays that start under it. */
  rayTerrain(ox, oy, oz, dx, dy, dz, max = 400) {
    let t = 0, prev = oy - this.baseAt(ox, oz); if (prev < -0.6) return -1; if (prev < 0) return 0; while (t < max) { const st = Math.max(0.4, prev * 0.4); t += st; const e = oy + dy * t - this.baseAt(ox + dx * t, oz + dz * t); if (e < 0) { let a = t - st, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (oy + dy * m - this.baseAt(ox + dx * m, oz + dz * m) < 0) b = m; else a = m; } return b; } prev = e; } return -1;
  }
}
export { WORLD };
