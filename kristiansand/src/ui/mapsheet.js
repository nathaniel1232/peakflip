// Close up the map needs more than the far view knows: one sheet of 2 km a side, painted at 2 m from the real ground, and the outlines of every house.
// Packs the game has loaded are used as they are; others are fetched while the big map is open and forgotten again.
import { G } from '../core/G.js';
import { loadBin, decodeHeights, HALF, PACK, NP, HN } from '../world/data.js';

// the last one is water: lakes are drawn from their outlines on top, so the squares below them take the colour of the bank
const N = 1024, COL = [[222, 228, 204], [233, 233, 217], [240, 234, 200], [205, 224, 178], [226, 222, 211], [216, 214, 206], [203, 219, 201], [243, 231, 196], [212, 224, 196], [232, 227, 216], [198, 221, 164], [214, 224, 190]], FOREST = [186, 209, 163];
const touch = () => G.input?.device === 'touch';
export class Sheets {
  constructor() { this.map = new Map(); this.data = new Map(); this.job = null; this.asked = null; this.use = 0; this.onload = null; }
  /** Everything known about pack k, or null while it is on its way. fetch: get it when the game does not have it. */
  pack(k, fetch = false) { const w = G.world?.packs[k]; if (w?.H) return w; const d = this.data.get(k); if (d) { if (d.H) { d.used = ++this.use; return d; } return null; } if (fetch) this.load(k); return null; }
  load(k) {
    const w = G.world?.packs[k]; if (w?.H) return Promise.resolve(w); const d = this.data.get(k); if (d) return d.p; const e = { H: null, used: ++this.use }; this.data.set(k, e); for (const [q, v] of this.data) if (this.data.size > 14 && v.H && v.used < this.use - 13) this.data.delete(q);
    return e.p = loadBin(`assets/map/p${k}.bin`).then((p) => { p.k = k; p.X0 = (k % NP) * PACK - HALF; p.Z0 = ((k / NP) | 0) * PACK - HALF; p.H = decodeHeights(p); p.used = ++this.use; this.data.set(k, p); this.onload?.(); return p; }).catch((err) => { console.warn('map sheet', k, err); this.data.set(k, { H: null, p: Promise.resolve(null), bad: true }); return null; });
  }
  _packs(x0, z0, x1, z1, f) { const I = (v) => Math.max(0, Math.min(NP - 1, Math.floor((v + HALF) / PACK))); for (let j = I(z0); j <= I(z1); j++) for (let i = I(x0); i <= I(x1); i++) f(j * NP + i, i * PACK - HALF, j * PACK - HALF); }
  ground(c, x0, z0, x1, z1) { this._packs(x0, z0, x1, z1, (k, X, Z) => { const s = this.map.get(k); if (s) { s.used = ++this.use; const m = PACK / N, a = Math.max(0, (x0 - X) / m), b = Math.max(0, (z0 - Z) / m), d = Math.min(N, (x1 - X) / m) - a, e = Math.min(s.row, (z1 - Z) / m) - b; if (d > 0 && e > 0) c.drawImage(s.c, a, b, d, e, X + a * m, Z + b * m, d * m, e * m); if (s.lakes && s.row >= N) { c.fillStyle = '#a9d0e2'; c.fill(s.lakes); } } }); }
  /** One small piece of work: paints some rows of the sheet that is needed most. Returns true when the picture has changed. */
  step(x, z, view, fetch = false, ms = 5) {
    const t0 = performance.now(); if (this.job && this.job.row >= N) this.job = null;
    if (!this.job) { let b = -1, bd = 1e9; this._packs(...view, (k, X, Z) => { const s = this.map.get(k); if (s && s.row >= N) return; const d = Math.hypot(X + PACK / 2 - x, Z + PACK / 2 - z); if (d < bd && this.pack(k, fetch && !this._busy())) { bd = d; b = k; } }); if (b < 0) return false; this.job = this._begin(b); }
    while (this.job.row < N && performance.now() - t0 < ms) this._rows(this.job, 16); return true;
  }
  _busy() { let n = 0; for (const d of this.data.values()) if (!d.H && !d.bad) n++; return n > 1; }
  _begin(k) {
    const most = touch() ? 9 : 14; if (this.map.size >= most) { let o = -1, u = Infinity; for (const [q, s] of this.map) if (s.used < u) { u = s.used; o = q; } this.map.delete(o); } const c = document.createElement('canvas'); c.width = c.height = N; const p = this.pack(k), s = { k, c, x: c.getContext('2d', { alpha: false }), p, row: 0, used: ++this.use, lakes: null }; this.map.set(k, s);
    if (p.wLevel?.length) { const q = s.lakes = new Path2D(), X = (k % NP) * PACK - HALF, Z = ((k / NP) | 0) * PACK - HALF; for (let i = 0; i < p.wLevel.length; i++) { for (let v = p.wStart[i]; v < p.wStart[i + 1]; v++) { const x = p.wPts[v * 2] / 10 + X, z = p.wPts[v * 2 + 1] / 10 + Z; v === p.wStart[i] ? q.moveTo(x, z) : q.lineTo(x, z); } q.closePath(); } }
    return s;
  }
  _rows(s, rows) {
    const { p } = s, F = p.H, C = p.cover, y1 = Math.min(N, s.row + rows), im = s.x.createImageData(N, y1 - s.row), D = im.data; let o = 0;
    for (let j = s.row; j < y1; j++) { const v = (j + 0.5) / 2, J = v | 0, b = v - J, r = J * HN; for (let i = 0; i < N; i++, o += 4) {
      const I = i >> 1, a = (i & 1) * 0.5 + 0.25, q = r + I, h0 = F[q], h1 = F[q + 1], h2 = F[q + HN], h3 = F[q + HN + 1], y = (h0 * (1 - a) + h1 * a) * (1 - b) + (h2 * (1 - a) + h3 * a) * b; D[o + 3] = 255; if (y < 0) { const k = Math.min(1, -y / 14); D[o] = 174 - 22 * k; D[o + 1] = 210 - 20 * k; D[o + 2] = 226 - 14 * k; if (y > -0.45) { D[o] = 132; D[o + 1] = 170; D[o + 2] = 188; } continue; }
      const m = C[Math.min(511, J) * 512 + Math.min(511, I)], K = COL[m & 15] || COL[0], f = (m >> 4) / 15, l = 1 + Math.max(-0.16, Math.min(0.13, ((h1 - h0) + (h2 - h0)) * 0.05)), g = f * 0.85; let R = (K[0] + (FOREST[0] - K[0]) * g) * l, S = (K[1] + (FOREST[1] - K[1]) * g) * l, T = (K[2] + (FOREST[2] - K[2]) * g) * l; const c0 = (y / 20) | 0; if (c0 && (((h1 / 20) | 0) !== c0 || ((h2 / 20) | 0) !== c0) && Math.abs(y - Math.max(c0, ((Math.max(h1, h2)) / 20) | 0) * 20) < Math.max(0.35, (Math.abs(h1 - h0) + Math.abs(h2 - h0)) * 0.3)) { R *= 0.9; S *= 0.87; T *= 0.82; } D[o] = R; D[o + 1] = S; D[o + 2] = T;
    } } s.x.putImageData(im, 0, s.row); s.row = y1;
  }
  /** Outlines of the houses in the view, one path per tile of 256 m, made when they are first seen. */
  houses(c, x0, z0, x1, z1, s) {
    this._packs(x0, z0, x1, z1, (k, X, Z) => { const p = this.pack(k); if (!p) return; const T = p.map2d || (p.map2d = new Array(64).fill(null)), a = Math.max(0, Math.floor((x0 - X) / 256)), b = Math.min(7, Math.floor((x1 - X) / 256)), d = Math.max(0, Math.floor((z0 - Z) / 256)), e = Math.min(7, Math.floor((z1 - Z) / 256)); for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) { const q = T[j * 8 + i] || (T[j * 8 + i] = this._tile(p, j * 8 + i, X, Z)); c.fillStyle = '#c4b29d'; c.fill(q); if (s > 1.3) { c.strokeStyle = '#96836d'; c.lineWidth = 0.8 / s; c.stroke(q); } } });
  }
  _tile(p, t, X, Z) { const q = new Path2D(); for (let i = p.bTile[t]; i < p.bTile[t + 1]; i++) { const a = p.bvStart[i], b = p.bvStart[i + 1], x = p.bPos[i * 2] / 10 + X, z = p.bPos[i * 2 + 1] / 10 + Z; for (let v = a; v < b; v++) { const u = x + p.bv[v * 2] / 50, w = z + p.bv[v * 2 + 1] / 50; v === a ? q.moveTo(u, w) : q.lineTo(u, w); } q.closePath(); } return q; }
  /** f(x, z, number, street index) for every house with a number in the view. */
  numbers(x0, z0, x1, z1, f) { this._packs(x0, z0, x1, z1, (k, X, Z) => { const p = this.pack(k); if (!p) return; const a = Math.max(0, Math.floor((x0 - X) / 256)), b = Math.min(7, Math.floor((x1 - X) / 256)), d = Math.max(0, Math.floor((z0 - Z) / 256)), e = Math.min(7, Math.floor((z1 - Z) / 256)); for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) for (let h = p.bTile[j * 8 + i]; h < p.bTile[j * 8 + i + 1]; h++) if (p.bNo[h]) f(p.bPos[h * 2] / 10 + X, p.bPos[h * 2 + 1] / 10 + Z, p.bNo[h], p.bStreet[h]); }); }
}
