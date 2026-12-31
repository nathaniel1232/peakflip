// The printed map underneath every map in the game: painted ground, water, streets by class, railway, and houses with their gardens close up.
import { G } from '../core/G.js';
import { WORLD, CITY } from '../world/layout.js';
import { EDGES, RAILS } from '../world/roads.js';
import { Sheets } from './mapsheet.js';

const H = WORLD.half, N = 2048, B = 1024, n = 2 * H / B;
/** class: [width in metres, colour, least width in pixels] */
const LOOK = { motorway: [15, '#e79a3c', 2.6], trunk: [14, '#e79a3c', 2.4], primary: [11, '#f0bf52', 2], secondary: [9, '#f6dd84', 1.7], tertiary: [7.5, '#ffffff', 1.5], street: [5, '#ffffff', 1] }, ORDER = ['street', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
const kind = (e) => { const c = e.cls.replace(/_?link/, ''); return LOOK[c] ? c : e.car || c === 'pedestrian' ? 'street' : 'foot'; };
class MapBase {
  constructor() {
    this.done = false; this.row = 0; this.c = document.createElement('canvas'); this.c.width = this.c.height = N; this.x = this.c.getContext('2d', { alpha: false }); this.x.fillStyle = '#dfe6d6'; this.x.fillRect(0, 0, N, N); this.img = new Image(); this.img.src = 'assets/map/far.jpg'; this.sheets = new Sheets(); this._vectors();
  }
  /** Paints a few rows. Called once per frame until the sheet is finished. */
  step(rows = 64) {
    const F = G.world?.far; if (this.done || !F || !this.img.complete || !this.img.naturalWidth) return; if (!this.src) { const k = document.createElement('canvas'); k.width = k.height = N; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(this.img, 0, 0, N, N); this.src = x; }
    const y0 = this.row, y1 = Math.min(N, y0 + rows), im = this.src.getImageData(0, y0, N, y1 - y0), D = im.data, W = 513, at = (u, v) => { const i = Math.min(511, u | 0), j = Math.min(511, v | 0), a = u - i, b = v - j, o = j * W + i; return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + W] * (1 - a) + F[o + W + 1] * a) * b; }; let o = 0;
    for (let j = y0; j < y1; j++) for (let i = 0; i < N; i++, o += 4) { const u = (i + 0.5) / 4, v = (j + 0.5) / 4, y = at(u, v); if (y < 0) { const k = Math.min(1, -y / 14); D[o] = 176 - 22 * k; D[o + 1] = 211 - 20 * k; D[o + 2] = 226 - 14 * k; continue; } const gx = at(u + 0.3, v) - at(Math.max(0, u - 0.3), v), gz = at(u, v + 0.3) - at(u, Math.max(0, v - 0.3)), sh = Math.max(-0.5, Math.min(0.5, (gx + gz) * 0.022)), g = D[o + 1], green = g - (D[o] + D[o + 2]) / 2, f = Math.max(0, Math.min(1, green / 34)), l = 1 + sh * 0.5; D[o] = (238 - 42 * f) * l; D[o + 1] = (236 - 16 * f) * l; D[o + 2] = (226 - 58 * f) * l; }
    this.x.putImageData(im, 0, y0); this.row = y1; if (y1 >= N) { this.done = true; this.src = null; this.img = null; }
  }
  _vectors() {
    // one path per class and block of 1 km, so that a small view draws few lines. Tunnels have their own, they are drawn as dashes.
    this.blocks = new Map(); const add = (cls, X, Z) => { let last = null; for (let i = 0; i < X.length - 1; i++) { const ax = X[i], az = Z[i], k = Math.floor((az + H) / B) * n + Math.floor((ax + H) / B); let e = this.blocks.get(k); if (!e) this.blocks.set(k, e = {}); const q = e[cls] || (e[cls] = new Path2D()); if (last !== q) q.moveTo(ax, az); q.lineTo(X[i + 1], Z[i + 1]); last = q; } };
    for (const e of EDGES) { const k = kind(e); add(e.flag & 8 && k !== 'foot' ? 'tunnel' : k, e.x, e.z); } for (const r of RAILS) add('rail', r.map((p) => p[0]), r.map((p) => p[2]));
    this.pitch = new Path2D(); for (const q of CITY.pitches) if (q.q?.length > 2) { q.q.forEach((p, i) => (i ? this.pitch.lineTo(p[0], p[1]) : this.pitch.moveTo(p[0], p[1]))); this.pitch.closePath(); }
  }
  /** Draws everything into a context that is already set up in metres. s = pixels per metre. view = [x0, z0, x1, z1] draws only that part. houses: false leaves them out. */
  draw(c, s, view = null, { houses = true } = {}) {
    const px = 1 / s, [x0, z0, x1, z1] = view || [-H, -H, H, H]; c.imageSmoothingEnabled = true; { const k = N / (2 * H), a = Math.max(0, (x0 + H) * k), b = Math.max(0, (z0 + H) * k), d = Math.min(N, (x1 + H) * k) - a, e = Math.min(N, (z1 + H) * k) - b; if (d > 0 && e > 0) c.drawImage(this.c, a, b, d, e, a / k - H, b / k - H, d / k, e / k); }
    const I = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + H) / B))), i0 = I(x0 - 60), i1 = I(x1 + 60), j0 = I(z0 - 60), j1 = I(z1 + 60), L = this._L || (this._L = []); L.length = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const e = this.blocks.get(j * n + i); if (e) L.push(e); }
    if (s > 0.38) this.sheets.ground(c, x0, z0, x1, z1); if (s > 0.3) { c.fillStyle = '#a9cf94'; c.fill(this.pitch); if (s > 1.4) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 0.5; c.stroke(this.pitch); } }
    c.lineCap = c.lineJoin = 'round'; if (s > 0.28) { c.strokeStyle = '#a88a63'; c.lineWidth = Math.max(1.2, 1 * px); c.setLineDash([4.5, 3.5]); for (const e of L) if (e.foot) c.stroke(e.foot); c.setLineDash([]); }
    if (houses && s > 0.42) this.sheets.houses(c, x0, z0, x1, z1, s);
    c.strokeStyle = 'rgba(112,118,120,.55)'; c.lineCap = 'butt'; c.lineWidth = Math.max(5, 1.3 * px); c.setLineDash([9 + 3 * px, 6 + 3 * px]); for (const e of L) if (e.tunnel) c.stroke(e.tunnel); c.setLineDash([]); c.lineCap = 'round'; const thin = s < 0.17;
    for (const pass of [0, 1]) for (const k of ORDER) { if (k === 'street' && s < 0.045) continue; if (!pass && thin && (k === 'street' || k === 'tertiary')) continue; c.strokeStyle = pass ? (thin && k === 'street' ? 'rgba(255,255,255,.75)' : LOOK[k][1]) : '#8b9493'; c.lineWidth = Math.max(LOOK[k][0], LOOK[k][2] * px * (thin ? 0.8 : 1)) + (pass ? 0 : 1.5 * px); for (const e of L) if (e[k]) c.stroke(e[k]); }
    c.strokeStyle = '#4a5358'; c.lineWidth = Math.max(2, 1.5 * px); for (const e of L) if (e.rail) c.stroke(e.rail); if (s > 0.6) { c.strokeStyle = '#f6f7f5'; c.lineWidth = Math.max(1, 0.7 * px); c.setLineDash([6, 6]); for (const e of L) if (e.rail) c.stroke(e.rail); c.setLineDash([]); }
  }
}
let base = null; export const mapBase = () => base || (base = new MapBase());
