// Lettering of the big map: parts of town, streets along their course, places and house numbers close up. Nothing may sit on top of anything else.
import { CITY, WORLD } from '../world/layout.js';
import { EDGES } from '../world/roads.js';
import { mapBase } from './mapbase.js';
import { shopsAndMore, busStops } from './poi.js';
import { draw as pict } from './icons.js';

export const FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif';
const B = 512, NB = WORLD.size / B, H = WORLD.half, FIRST = new Set(['Kvadraturen', 'Lund', 'Vågsbygd', 'Randesund', 'Justvik', 'Tveit', 'Flekkerøy', 'Hånes', 'Søm', 'Grim', 'Sørlandsparken', 'Mosby', 'Strai', 'Kristiansandsfjorden', 'Topdalsfjorden', 'Kjevik', 'Hellemyr', 'Møvik', 'Gimlekollen']), SECOND = new Set(['Posebyen', 'Eg', 'Baneheia', 'Odderøya', 'Tinnheia', 'Slettheia', 'Voie', 'Andøya', 'Kongsgård', 'Gimlemoen', 'Byfjorden', 'Dyreparken', 'Hamresanden', 'Justnes', 'Ålefjær', 'Torridal', 'Fiskå', 'Kvåsefjorden', 'Randøyene', 'Ytre Randesund', 'Fagerholt', 'Strømme', 'Odderhei', 'Korsvik', 'Augland']);
let blocks = null; const widths = new Map();
/** Straight enough pieces of named streets, by blocks of 512 m, the long ones first. */
function pieces() {
  if (blocks) return blocks; blocks = new Map(); for (const e of EDGES) { if (!e.name || e.len < 34 || e.flag & 8 && e.len < 120) continue; const n = Math.max(1, Math.round(e.len / 420)); for (let q = 0; q < n; q++) { const s = e.len * (q + 0.5) / n, at = (d) => { d = Math.max(0, Math.min(e.len, d)); let i = 0; while (i < e.s.length - 2 && e.s[i + 1] < d) i++; const t = (d - e.s[i]) / Math.max(0.01, e.s[i + 1] - e.s[i]); return [e.x[i] + (e.x[i + 1] - e.x[i]) * t, e.z[i] + (e.z[i + 1] - e.z[i]) * t]; }, len = e.len / n, r = Math.min(len / 2, 60), a = at(s - r), b = at(s + r), m = at(s), bend = Math.hypot(m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2); if (bend > r * 0.22) continue; let g = Math.atan2(b[1] - a[1], b[0] - a[0]); if (g > 1.62) g -= Math.PI; if (g < -1.52) g += Math.PI; const k = Math.floor((m[1] + H) / B) * NB + Math.floor((m[0] + H) / B); let L = blocks.get(k); if (!L) blocks.set(k, L = []); L.push({ n: CITY.names[e.name], x: m[0], z: m[1], a: g, len, w: { motorway: 5, trunk: 5, primary: 4, secondary: 3, tertiary: 2 }[e.cls] || 1 }); } }
  for (const L of blocks.values()) L.sort((a, b) => b.w * 60 + b.len - a.w * 60 - a.len); return blocks;
}
const width = (c, t, font) => { const k = font + t; let w = widths.get(k); if (w === undefined) { c.font = font; w = c.measureText(t).width; if (widths.size > 6000) widths.clear(); widths.set(k, w); } return w; };
/** Rectangles that are taken. */
export class Taken {
  constructor() { this.L = []; } clear() { this.L.length = 0; } add(x, y, w, h) { this.L.push(x, y, w, h); }
  free(x, y, w, h) { const L = this.L; for (let i = 0; i < L.length; i += 4) if (Math.abs(L[i] - x) < L[i + 2] + w && Math.abs(L[i + 1] - y) < L[i + 3] + h) return false; return true; }
}
const say = (c, t, x, y, ink = '#10171d', halo = 'rgba(255,255,255,.88)', lw = 4) => { c.strokeStyle = halo; c.lineWidth = lw; c.strokeText(t, x, y); c.fillStyle = ink; c.fillText(t, x, y); };
/** Part one, below the pictures: v = { s, x0, z0, x1, z1, X(x), Y(z), W, H, k } with k the size of the lettering. T: what is taken already. */
export function districts(c, v, T) {
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const s = v.s, L = CITY.districts.filter((d) => FIRST.has(d.n) || (s > 0.11 && SECOND.has(d.n)) || s > 0.2).sort((a, b) => FIRST.has(b.n) - FIRST.has(a.n)); if (s > 2.4) return;
  for (const d of L) { const x = v.X(d.x), y = v.Y(d.z); if (x < -80 || x > v.W + 80 || y < -20 || y > v.H + 20) continue; const sea = d.s === 'sea', f = (FIRST.has(d.n) ? 17 : 14.5) * v.k * Math.min(1.25, 0.86 + s * 0.45), font = `${sea ? 'italic 400' : FIRST.has(d.n) ? '700' : '600'} ${f.toFixed(1)}px ${FONT}`, w = width(c, d.n, font) / 2 + 3; let by = null; for (const o of [0, 20, -20, 36, -36]) if (T.free(x, y + o * v.k, w, f * 0.6)) { by = y + o * v.k; break; } if (by === null) continue; T.add(x, by, w, f * 0.6); c.font = font; say(c, d.n, x, by, sea ? '#2c5a78' : '#10171d', sea ? 'rgba(200,226,238,.7)' : 'rgba(255,255,255,.9)', 4.4 * v.k); }
}
export function streetsOn(c, v, T) {
  const s = v.s; if (s < 0.5) return; const P = pieces(), f = Math.min(13.5, 9.6 + s * 1.5) * v.k, font = `500 ${f.toFixed(1)}px ${FONT}`, I = (q) => Math.max(0, Math.min(NB - 1, Math.floor((q + H) / B))), seen = v.seen || (v.seen = new Map()); let n = 0; const min = s < 0.8 ? 3 : s < 1.2 ? 2 : 1;
  for (let j = I(v.z0); j <= I(v.z1); j++) for (let i = I(v.x0); i <= I(v.x1); i++) for (const q of P.get(j * NB + i) || []) {
    if (q.w < min || n > 90) continue; const x = v.X(q.x), y = v.Y(q.z); if (x < 20 || x > v.W - 20 || y < 12 || y > v.H - 12) continue; const w = width(c, q.n, font); if (w > q.len * s * 1.05) continue; const old = seen.get(q.n); if (old && old.some((o) => Math.hypot(o[0] - x, o[1] - y) < 330 * v.k)) continue; const ca = Math.abs(Math.cos(q.a)), sa = Math.abs(Math.sin(q.a)), hw = (w * ca + f * sa) / 2 + 2, hh = (w * sa + f * ca) / 2 + 1; if (!T.free(x, y, hw, hh)) continue; T.add(x, y, hw, hh); if (old) old.push([x, y]); else seen.set(q.n, [[x, y]]); n++; c.save(); c.translate(x, y); c.rotate(q.a); c.font = font; say(c, q.n, 0, 0.5, '#3a444a', 'rgba(255,255,255,.92)', 3.4 * v.k); c.restore();
  } seen.clear();
}
/** Shops and houses close up: a small dark picture, and its name when there is room. Collects what can be tapped in hits. */
export function near(c, v, T, hits, show) {
  const s = v.s, r = 7.4 * v.k; if (s > 1.15 && show.has('places')) for (const q of shopsAndMore()) { if (q.x < v.x0 || q.x > v.x1 || q.z < v.z0 || q.z > v.z1) continue; const x = v.X(q.x), y = v.Y(q.z); if (!T.free(x, y, r, r)) continue; T.add(x, y, r, r); hits.push(q); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = '#5a666d'; c.fill(); pict(c, q.icon, x, y, r * 1.4, '#ffffff'); if (s < 2.1) continue; const font = `500 ${(11.5 * v.k).toFixed(1)}px ${FONT}`, w = width(c, q.name, font) / 2; if (!T.free(x, y + 15 * v.k, w, 6 * v.k)) continue; T.add(x, y + 15 * v.k, w, 6 * v.k); c.font = font; say(c, q.name, x, y + 15 * v.k, '#3a444a', 'rgba(255,255,255,.92)', 3.2 * v.k); }
  if (s > 0.7 && show.has('bus')) for (const q of busStops()) { if (q.x < v.x0 || q.x > v.x1 || q.z < v.z0 || q.z > v.z1) continue; const x = v.X(q.x), y = v.Y(q.z); if (!T.free(x, y, r * 0.8, r * 0.8)) continue; T.add(x, y, r, r); hits.push(q); c.beginPath(); c.roundRect(x - r, y - r, r * 2, r * 2, 3 * v.k); c.fillStyle = '#2f6fb3'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#ffffff'; c.stroke(); pict(c, 'bus', x, y, r * 1.45, '#ffffff'); }
  if (s > 3.1) { c.font = `400 ${(10.5 * v.k).toFixed(1)}px ${FONT}`; c.fillStyle = '#5b4c3d'; let n = 0; mapBase().sheets.numbers(v.x0, v.z0, v.x1, v.z1, (x, z, no) => { if (n++ < 700) c.fillText(String(no), v.X(x), v.Y(z)); }); }
}
