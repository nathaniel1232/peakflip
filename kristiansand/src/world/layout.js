// The map of Kristiansand as data: size, places, districts and small geometry helpers. Filled by loadCity() before anything is built.
//
// World frame: metres at true size, x east, z south, y up, y = 0 is the sea. Yaw 0 faces +z (south); forward = (sin yaw, cos yaw).
import { resample, hypot2 } from '../core/math.js';
import { planCity } from './plan.js';
import { SITES, site, addSites } from './sites.js';
import { nearestRoad } from './roads.js';
export { SITES, site };

export const WORLD = { size: 16384, half: 8192, cell: 4 };
const LAT0 = 58.14, LON0 = 8.04, KX = 58901.82450816007, KY = 111386.0;
/** World position of a real place. */
export const geo = (lat, lon) => [(lon - LON0) * CITY.kx, -(lat - LAT0) * CITY.ky];
export const metres = (y) => Math.round(y);

/** city.json: names, places, districts, marks, lakes, stops, pitches, decks. plan: what plan.js needs. */
export const CITY = { kx: KX, ky: KY, names: [''], places: [], kinds: [], districts: [], marks: [], lakes: [], stops: [], pitches: [], decks: [], plan: { styles: [], places: [], kinds: [] } };
/** Places the game knows by name: { id, name, x, z, rot (faces the street), d (depth), kind }. landmark.kkg and so on. */
export const LANDMARKS = [], landmark = {};
// id, name on the map (or lat, lon), label, kind
const KNOWN = [
  ['kkg', [58.1595, 8.0100], 'KKG', 'school'], ['justvikbanen', [58.2006, 8.0322], 'Justvikbanen', 'sport'], ['domkirke', 'Kristiansand domkirke', 'Domkirken', 'church'], ['torvet', [58.14645, 7.99455], 'Torvet', 'square'],
  ['station', 'Kristiansand stasjon', 'Kristiansand stasjon', 'station'], ['bus', 'Kristiansand rutebilstasjon', 'Rutebilstasjonen', 'station'], ['police', 'Kristiansand politistasjon', 'Politistasjonen', 'police'], ['ferry', 'Kristiansand Fergeterminal', 'Fergeterminalen', 'harbour'],
  ['kilden', 'Kilden', 'Kilden', 'theatre'], ['fort', [58.14252, 8.00305], 'Christiansholm festning', 'fort'], ['bystranda', [58.1450, 8.0085], 'Bystranda', 'beach'], ['aquarama', 'Aquarama', 'Aquarama', 'sport'], ['fishquay', [58.1408, 7.9945], 'Fiskebrygga', 'harbour'],
  ['stadium', 'Sparebanken Norge Arena', 'Stadion', 'sport'], ['uia', 'Sigrid Unsets hus', 'Universitetet', 'school'], ['gimlehallen', 'Gimlehallen', 'Gimlehallen', 'sport'], ['hospital', [58.1640, 7.9850], 'Sykehuset', 'hospital'], ['fire', 'Kristiansand brannstasjon', 'Brannstasjonen', 'fire'],
  ['airport', 'Kristiansand lufthavn terminal', 'Kjevik', 'airport'], ['mall', 'Sørlandssenteret', 'Sørlandssenteret', 'mall'], ['zoo', [58.1853, 8.1430], 'Dyreparken', 'park'], ['cannon', 'Kristiansand kanonmuseum', 'Møvik fort', 'fort'], ['justvikkirke', 'Justvik kirke', 'Justvik kirke', 'church'],
  ['ravnedalen', [58.1556, 7.9727], 'Ravnedalen', 'park'], ['baneheia', [58.1535, 7.9880], 'Baneheia', 'park'], ['flekkeroy', 'Flekkerøy kirke', 'Flekkerøy', 'church'], ['hamresanden', [58.1905, 8.0890], 'Hamresanden', 'beach'],
];
export async function loadCity(base = 'assets/map/') {
  const c = await fetch(base + 'city.json').then((r) => r.json()).then(addSites); CITY.kx = c.origin[2]; CITY.ky = c.origin[3]; for (const k of ['names', 'places', 'kinds', 'districts', 'marks', 'lakes', 'stops', 'pitches', 'decks']) CITY[k] = c[k]; CITY.plan = planCity(c);
  LANDMARKS.length = 0; for (const [id, at, name, kind] of KNOWN) { let p = null; if (typeof at === 'string') { const m = c.marks.find((q) => q.n === at); if (m) p = { x: m.x, z: m.z, pack: m.p, i: m.i }; } else { const [x, z] = geo(...at); p = { x, z }; } if (!p) { console.warn('no landmark', id); continue; } const l = { id, name, kind, rot: 0, d: 20, ...p }; LANDMARKS.push(l); landmark[id] = l; } for (const q of SITES) { const l = { id: q.id, name: q.name, kind: q.kind, x: q.x, y: q.y, z: q.z, rot: q.yaw, d: 0, site: q }; LANDMARKS.push(l); if (!landmark[q.id]) landmark[q.id] = l; } return CITY;
}
/** Just outside the door of an invented business, or in front of a landmark: d metres out, s metres to its left. yaw looks away from it. */
export function front(id, d = 1.5, s = 0) { let l = site[id]; if (!l) { const m = landmark[id]; if (m.gate) l = m.gate; else { const r = nearestRoad(m.x, m.z, 300, () => true); l = m.gate = r ? { x: r.x, z: r.z, y: r.y, yaw: Math.atan2(r.x - m.x, r.z - m.z) } : { x: m.x, z: m.z, yaw: 0 }; } } const y = l.yaw ?? 0, o = d; return { x: l.x + Math.sin(y) * o + Math.cos(y) * s, z: l.z + Math.cos(y) * o - Math.sin(y) * s, y: l.y, yaw: y }; }
/** The district a point belongs to: { n: name, s: style }. */
export function districtAt(x, z) { let b = null, d = Infinity; for (const q of CITY.districts) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; b = q; } } return b; }

export function inPoly(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
/** Signed distance to a polygon, negative inside. */
export function polyDist(poly, x, z) {
  let d = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); d = Math.min(d, hypot2(x - a[0] - ex * t, z - a[1] - ez * t)); } return inPoly(poly, x, z) ? -d : d;
}

/** Evenly spaced path with arc length, direction and a fast nearest-point query. */
export class Path {
  constructor(ctrl, step = 4) {
    const p = resample(ctrl, step); this.n = p.length; this.step = step; this.x = new Float32Array(this.n); this.z = new Float32Array(this.n); this.y = new Float32Array(this.n); this.s = new Float32Array(this.n); this.tx = new Float32Array(this.n); this.tz = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) { this.x[i] = p[i][0]; this.z[i] = p[i][1]; if (i) this.s[i] = this.s[i - 1] + hypot2(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]); }
    for (let i = 0; i < this.n; i++) { const a = Math.max(0, i - 1), b = Math.min(this.n - 1, i + 1); const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = hypot2(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
    this.length = this.s[this.n - 1]; this.minX = Math.min(...this.x); this.maxX = Math.max(...this.x); this.minZ = Math.min(...this.z); this.maxZ = Math.max(...this.z);
  }
  /** Position at arc length s. out = {x, z, y, tx, tz} */
  at(s, out = {}) {
    s = Math.max(0, Math.min(this.length, s)); let i = Math.min(this.n - 2, Math.floor(s / this.step)); while (i > 0 && this.s[i] > s) i--; while (i < this.n - 2 && this.s[i + 1] < s) i++;
    const t = (s - this.s[i]) / Math.max(1e-6, this.s[i + 1] - this.s[i]); out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * t; out.y = this.y[i] + (this.y[i + 1] - this.y[i]) * t;
    out.tx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t; out.tz = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * t; const l = hypot2(out.tx, out.tz) || 1; out.tx /= l; out.tz /= l; return out;
  }
  /** Nearest point: { d: distance, s: arc length, side: + right of travel, i } or null when farther than max. */
  near(x, z, max = 60, hint = -1, out = {}) {
    if (x < this.minX - max || x > this.maxX + max || z < this.minZ - max || z > this.maxZ + max) return null;
    let bi = -1, bd = Infinity; const a = hint >= 0 ? Math.max(0, hint - 12) : 0, b = hint >= 0 ? Math.min(this.n - 1, hint + 12) : this.n - 1, st = hint >= 0 ? 1 : 3;
    for (let i = a; i <= b; i += st) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    let best = Infinity, bs = 0, ii = bi, side = 0;
    for (let i = Math.max(0, bi - st); i < Math.min(this.n - 1, bi + st); i++) {
      const ex = this.x[i + 1] - this.x[i], ez = this.z[i + 1] - this.z[i], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - this.x[i]) * ex + (z - this.z[i]) * ez) / l2)), dx = x - this.x[i] - ex * t, dz = z - this.z[i] - ez * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; bs = this.s[i] + (this.s[i + 1] - this.s[i]) * t; ii = i; side = ex * dz - ez * dx; }
    }
    best = Math.sqrt(best); if (best > max) return null; out.d = best; out.s = bs; out.i = ii; out.side = side >= 0 ? best : -best; return out;
  }
}

export { nearestRoad, route } from './roads.js';

// ---- leftovers of the ski game: empty, only here until the last module that asks for them is rewritten ---------------------------
export const PISTES = [], LIFTS = [], LOTS = [], KICKERS = [], ROADS = [], NODES = {}, SPOTS = [], LAKE = [], pisteById = {}, roadById = {}, nearestPiste = () => null, lotCorners = () => [];
export const RAIL = { id: 'rail', w: 5, path: null }, OVAL = { x: 0, z: 0, a: 0, len: 185, r: 64, w: 8, at: () => [0, 0] };
