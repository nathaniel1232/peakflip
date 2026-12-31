// Lakes and rivers of a pack as one mesh. Positions relative to the north west corner of the pack. flow: direction and speed of running water, -127..127 for each axis.
import { earcut } from '../../vendor/earcut.js';
import { triHeight } from './data.js';
const S = 32;
export function waterMesh(p) {
  if (!p.wLevel || !p.wLevel.length) return null; const pos = [], flow = [], idx = [];
  for (let w = 0; w < p.wLevel.length; w++) {
    const a = p.wStart[w], b = p.wStart[w + 1]; if (b - a < 3) continue; const f = []; for (let i = a; i < b; i++) f.push(p.wPts[i * 2] / 10, p.wPts[i * 2 + 1] / 10); const T = earcut(f), river = p.wLevel[w] === 9999, y = p.wLevel[w] / 100 - 20;
    if (!river) { const o = pos.length / 3; for (let i = 0; i < f.length; i += 2) { pos.push(f[i], y, f[i + 1]); flow.push(0, 0); } for (let i = 0; i < T.length; i += 3) push(idx, f, T[i], T[i + 1], T[i + 2], o); continue; }
    if (!p.rh) { p.rh = new Float32Array(65 * 65); for (let i = 0; i < p.rh.length; i++) p.rh[i] = p.rv[i] / 100 - 20; }
    const seen = new Map(), v = (x, z) => { const k = Math.round(x * 20) * 65536 + Math.round(z * 20); let i = seen.get(k); if (i === undefined) { i = pos.length / 3; pos.push(x, triHeight(p.rh, 65, x / S, z / S), z); flow.push(...current(p, x / S, z / S)); seen.set(k, i); } return i; };
    for (let i = 0; i < T.length; i += 3) { let P = [0, 1, 2].map((q) => [f[T[i + q] * 2], f[T[i + q] * 2 + 1]]); const x0 = Math.floor(Math.min(...P.map((q) => q[0])) / S), x1 = Math.floor(Math.max(...P.map((q) => q[0])) / S), z0 = Math.floor(Math.min(...P.map((q) => q[1])) / S), z1 = Math.floor(Math.max(...P.map((q) => q[1])) / S);
      for (let j = z0; j <= z1; j++) for (let e = x0; e <= x1; e++) { let Q = cut(cut(cut(cut(P, 0, e * S, 1), 0, (e + 1) * S, -1), 1, j * S, 1), 1, (j + 1) * S, -1); if (Q.length < 3) continue; const I = Q.map((q) => v(q[0], q[1])); for (let q = 2; q < I.length; q++) tri(idx, pos, I[0], I[q - 1], I[q]); } }
  }
  return idx.length ? { pos: new Float32Array(pos), flow: new Int8Array(flow), idx: new Uint32Array(idx) } : null;
}
/** Rivers run downhill: slope of the water over some 200 m, or south to the sea where it stands level. */
function current(p, u, v) { let a = 0, b = 0; const q = (i, j) => p.rh[Math.max(0, Math.min(64, Math.round(j))) * 65 + Math.max(0, Math.min(64, Math.round(i)))]; for (const r of [1, 2, 4]) { a += (q(u - r, v) - q(u + r, v)) / r; b += (q(u, v - r) - q(u, v + r)) / r; } const l = Math.hypot(a, b); if (l < 0.006) return [0, 28]; const s = Math.min(120, 34 + l * 60) / l; return [Math.round(a * s), Math.round(b * s)]; }
const cut = (P, ax, at, sg) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[ax] - at) * sg, db = (b[ax] - at) * sg; if (da >= 0) o.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
const push = (idx, f, a, b, c, o) => { const s = (f[b * 2] - f[a * 2]) * (f[c * 2 + 1] - f[a * 2 + 1]) - (f[b * 2 + 1] - f[a * 2 + 1]) * (f[c * 2] - f[a * 2]); if (s > 0) idx.push(o + a, o + c, o + b); else idx.push(o + a, o + b, o + c); };
const tri = (idx, p, a, b, c) => { const s = (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]); if (s > 0) idx.push(a, c, b); else idx.push(a, b, c); };
