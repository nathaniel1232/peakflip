// Which ground between the houses is firm. The height field only knows the ploughed roads, so the street meshes are read once and kept at half a metre.
import { SURF } from '../world/heightfield.js';

const T = 128, N = 256, Q = N / T, O = 2560, W = 40, tiles = new Array(W * W).fill(null), RANK = [4, 4, 3, 2, 0, 1, 2, 0, 2, 0, 2, 0]; // by street type: 4 road, 3 slabs, 2 trodden snow, 1 snow bank
const LIFT = [0, 0, 0.028, 0.03, 0.012], KIND = [SURF.SNOW, SURF.SNOW, SURF.PISTE, SURF.ROAD, SURF.ROAD];
export const paving = { tiles: 0, ms: 0, tris: 0 };
/** meshes: [{ m: Mesh }] with position and aS (type * 16 in the first byte). */
export function readStreets(meshes) {
  if (!meshes?.length) return; const t = performance.now(); tiles.fill(null); paving.tiles = paving.tris = 0;
  for (const q of meshes) {
    const g = q.m?.geometry, P = g?.attributes.position?.array, S = g?.attributes.aS?.array, I = g?.index?.array; if (!P || !S || !I) continue;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2], r = RANK[S[a * 4] >> 4]; if (!r) continue; const ax = (P[a * 3] + O) * Q, az = (P[a * 3 + 2] + O) * Q, bx = (P[b * 3] + O) * Q, bz = (P[b * 3 + 2] + O) * Q, cx = (P[c * 3] + O) * Q, cz = (P[c * 3 + 2] + O) * Q, A = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (A > -0.01 && A < 0.01) continue; paving.tris++; const k = 1 / A, x0 = Math.ceil(Math.min(ax, bx, cx) - 0.5), x1 = Math.floor(Math.max(ax, bx, cx) - 0.5), z0 = Math.ceil(Math.min(az, bz, cz) - 0.5), z1 = Math.floor(Math.max(az, bz, cz) - 0.5);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const px = x + 0.5 - ax, pz = z + 0.5 - az, u = (px * (cz - az) - pz * (cx - ax)) * k, w = ((bx - ax) * pz - (bz - az) * px) * k; if (u < -0.02 || w < -0.02 || u + w > 1.02) continue; const tx = x >> 8, tz = z >> 8; if (tx < 0 || tz < 0 || tx >= W || tz >= W) continue; const n = tz * W + tx, d = tiles[n] || (paving.tiles++, tiles[n] = new Uint8Array(N * N)), o = (z & 255) * N + (x & 255); if (d[o] < r) d[o] = r; }
    }
  }
  paving.ms = performance.now() - t;
}
/** 0 nothing, 1 snow bank, 2 trodden snow, 3 slabs, 4 road */
export function pavedAt(x, z) { const a = (x + O) * Q | 0, b = (z + O) * Q | 0, tx = a >> 8, tz = b >> 8; if (tx < 0 || tz < 0 || tx >= W || tz >= W) return 0; const d = tiles[tz * W + tx]; return d ? d[(b & 255) * N + (a & 255)] : 0; }
/** What a wheel feels there: F.surface, F.deep 0..1 loose snow, F.lift height of the paving over the terrain. */
export const F = { surface: 0, deep: 0, lift: 0 };
export function feel(world, x, z, surface = world.surfaceAt(x, z), patch = null) {
  F.surface = surface; F.deep = F.lift = 0; if (patch) return F; if (surface === SURF.ROAD) { F.lift = 0.012; return F; } if (surface === SURF.PISTE) { F.deep = 0.08; return F; } if (surface !== SURF.SNOW) return F;
  const p = pavedAt(x, z); if (p > 1) { F.surface = KIND[p]; F.lift = LIFT[p]; if (p === 2) F.deep = 0.05; } else { const d = 1 - world.plowAt(x, z) * 1.5 - world.pisteAt(x, z) * 1.2; F.deep = d < 0 ? 0 : d > 1 ? 1 : d; if (p === 1) F.deep = Math.max(F.deep, 0.6); } return F;
}
