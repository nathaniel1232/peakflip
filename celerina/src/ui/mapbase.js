// The printed map underneath: relief with light from the north-west, forest, contour lines, and on top streets, pistes, lifts and houses.
import { G } from '../core/G.js';
import { ROADS, PISTES, LIFTS, RAIL, LAKE, LANDMARKS, LOTS, lotCorners, WORLD } from '../world/layout.js';
import { sat } from '../core/math.js';

const N = 2048, H = WORLD.half; export const GRADE = { blue: '#2f6fb3', red: '#d8232a', black: '#1b2228' };
class MapBase {
  constructor() { this.c = document.createElement('canvas'); this.c.width = this.c.height = N; this.x = this.c.getContext('2d', { alpha: false }); this.x.fillStyle = '#e8edf0'; this.x.fillRect(0, 0, N, N); this.row = 0; this.done = false; this._vectors(); }
  /** Paints a few rows. Called once per frame until the sheet is finished. */
  step(rows = 64) {
    if (this.done || !G.world?.h) return; const W = G.world, h = W.h, w = W.h.length === N * N ? N : Math.round(Math.sqrt(h.length)), y0 = this.row, y1 = Math.min(N, y0 + rows), img = this.x.createImageData(N, y1 - y0), D = img.data, CI = 28, cell = 2 * H / N; let o = 0;
    for (let j = y0; j < y1; j++) { const j0 = Math.max(0, j - 1) * w, j1 = Math.min(N - 1, j + 1) * w, jj = j * w, z = (j + 0.5) * cell - H; let fo = 0; for (let i = 0; i < N; i++, o += 4) {
      const i0 = i ? i - 1 : 0, i1 = i < N - 1 ? i + 1 : i, y = h[jj + i], gx = (h[jj + i1] - h[jj + i0]) / (2 * cell), gz = (h[j1 + i] - h[j0 + i]) / (2 * cell), s2 = gx * gx + gz * gz, l = 1 / Math.sqrt(s2 + 1), sh = (gx * 0.58 + 0.62 + gz * 0.53) * l, t = sat((sh + 0.12) / 0.98), k = t * t * (3 - 2 * t); let r = 150 + 101 * k, g = 170 + 81 * k, b = 194 + 57 * k; // cool shade, white light
      const st = Math.sqrt(s2), rock = sat((st - 0.95) * 1.7); if (rock > 0) { r += (128 + 66 * k - r) * rock * 0.6; g += (128 + 64 * k - g) * rock * 0.6; b += (130 + 62 * k - b) * rock * 0.6; } if (!(i & 1)) fo = W.forestAt((i + 0.5) * cell - H, z); if (fo > 0.02) { const q = ((i >> 1) * 73856093 ^ (j >> 1) * 19349663) >>> 0, v = (q % 97) / 97, f = sat(fo * 1.5) * (0.62 + 0.38 * v); r += (92 + 58 * k - r) * f; g += (118 + 56 * k - g) * f; b += (112 + 50 * k - b) * f; }
      const gr = st * cell / CI; if (gr > 0.004) { const f = y / CI, q = f - Math.floor(f), d = Math.min(q, 1 - q) / gr, big = Math.round(f) % 5 === 0, a = sat((big ? 1.25 : 0.8) - d) * (big ? 0.5 : 0.24) * sat(1.7 - st * 0.8); if (a > 0) { r += (98 - r) * a; g += (120 - g) * a; b += (146 - b) * a; } } D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = 255; } }
    this.x.putImageData(img, 0, y0); this.row = y1; if (y1 >= N) this.done = true;
  }
  _vectors() {
    const line = (p) => { const q = new Path2D(); for (let i = 0; i < p.n; i += 2) (i ? q.lineTo(p.x[i], p.z[i]) : q.moveTo(p.x[i], p.z[i])); q.lineTo(p.x[p.n - 1], p.z[p.n - 1]); return q; }, poly = (L) => { const q = new Path2D(); for (const c of L) { c.forEach((v, i) => (i ? q.lineTo(v[0], v[1]) : q.moveTo(v[0], v[1]))); q.closePath(); } return q; };
    this.roads = ROADS.map((r) => ({ q: line(r.path), w: r.w, main: /maistra|grevas|somplaz|samedan|suvretta/.test(r.id) })); this.pistes = PISTES.map((p) => ({ q: line(p.path), w: p.w * 2, c: GRADE[p.grade], p })); this.rail = line(RAIL.path); this.lifts = new Path2D(); for (const l of LIFTS) { this.lifts.moveTo(l.a[0], l.a[1]); this.lifts.lineTo(l.b[0], l.b[1]); }
    this.lots = poly(LOTS.map((l) => lotCorners(l))); this.marks = poly(LANDMARKS.filter((l) => !['whiteturf', 'heliport', 'jump', 'fair'].includes(l.id)).map((l) => lotCorners(l))); const L = new Path2D(); LAKE.forEach((a, i) => { const b = LAKE[(i + 1) % LAKE.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) L.moveTo(m[0], m[1]); else L.quadraticCurveTo(a[0], a[1], m[0], m[1]); }); { const a = LAKE[0], b = LAKE[1]; L.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } this.lake = L;
  }
  /** Draws everything into a context that is already set up in metres. s = pixels per metre. */
  draw(c, s) {
    c.imageSmoothingEnabled = true; c.drawImage(this.c, -H, -H, 2 * H, 2 * H); const px = 1 / s; c.lineCap = c.lineJoin = 'round'; c.fillStyle = 'rgba(178,208,224,.92)'; c.fill(this.lake); c.strokeStyle = '#7fa3b8'; c.lineWidth = 1.3 * px; c.stroke(this.lake);
    for (const p of this.pistes) { c.strokeStyle = p.c; c.globalAlpha = 0.2; c.lineWidth = p.w; c.stroke(p.q); c.globalAlpha = 1; c.lineWidth = Math.max(2.1 * px, 2.4); c.stroke(p.q); }
    c.strokeStyle = '#5a656d'; for (const r of this.roads) { c.lineWidth = r.w + 2.4 * px; c.stroke(r.q); } for (const r of this.roads) { c.strokeStyle = r.main ? '#f4dc8a' : '#ffffff'; c.lineWidth = Math.max(r.w, 1.6 * px); c.stroke(r.q); }
    c.fillStyle = '#4a4f55'; c.fill(this.lots); c.fillStyle = '#8c2126'; c.fill(this.marks); c.strokeStyle = '#1b2228'; c.lineWidth = Math.max(2.4 * px, 2); c.stroke(this.rail); c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.1 * px, 1); c.setLineDash([9, 9]); c.stroke(this.rail); c.setLineDash([]); c.strokeStyle = '#1b2228'; c.lineWidth = Math.max(1.4 * px, 1); c.stroke(this.lifts);
  }
}
let base = null; export const mapBase = () => base || (base = new MapBase());
