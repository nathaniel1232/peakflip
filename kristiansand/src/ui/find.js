// Looks things up by name: places, streets with house numbers, parts of town, bus stops, lakes.
import { CITY, WORLD } from '../world/layout.js';
import { EDGES } from '../world/roads.js';
import { PACK, HALF, NP } from '../world/data.js';
import { poi, shopsAndMore, busStops } from './poi.js';
import { mapBase } from './mapbase.js';

/** Small letters without their hats, so that "vagsbygd" and "Vågsbygd" are the same word. */
export const plain = (s) => s.toLowerCase().replace(/[øö]/g, 'o').replace(/æ|ä/g, 'ae').replace(/å/g, 'a').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const inside = (x, z) => Math.abs(x) < WORLD.half && Math.abs(z) < WORLD.half;
let index = null; export const streets = new Map(); // name number → { name, x, z, len, packs }
function build() {
  if (index) return index; index = []; const add = (name, o, w) => { if (name && inside(o.x, o.z)) index.push({ name, key: plain(name), w, ...o }); };
  for (const q of poi()) add(q.name, { ...q }, q.site ? 5 : 6); for (const d of CITY.districts) add(d.n, { x: d.x, z: d.z, icon: 'map', note: /fjord|øyene/.test(d.n) ? 'Water' : 'Part of town', zoom: 0.55, district: true }, 5.5); for (const q of shopsAndMore()) add(q.name, { x: q.x, z: q.z, icon: q.icon, note: q.note, zoom: 3 }, 2); for (const q of busStops()) add(q.name, { x: q.x, z: q.z, icon: 'bus', note: 'Bus stop', zoom: 2.5 }, 1); for (const [n, x, z, a] of CITY.lakes) add(n, { x, z, icon: 'swim', note: 'Lake', zoom: a > 1e5 ? 0.6 : 1.4 }, 1.5); for (const m of CITY.marks) if (/church|station|civic|sport|museum/.test(m.c)) add(m.n, { x: m.x, z: m.z, icon: m.c === 'church' ? 'church' : m.c === 'sport' ? 'ball' : 'town', note: '', zoom: 3 }, 1);
  for (const e of EDGES) { if (!e.name || !inside(e.x[0], e.z[0])) continue; let s = streets.get(e.name); if (!s) streets.set(e.name, s = { n: e.name, len: 0, best: null, packs: new Set() }); s.len += e.len; if (!s.best || e.len > s.best.len) s.best = e; for (let i = 0; i < e.x.length; i++) s.packs.add(Math.floor((e.z[i] + HALF) / PACK) * NP + Math.floor((e.x[i] + HALF) / PACK)); } for (const s of streets.values()) { const b = s.best, i = b.x.length >> 1; s.x = b.x[i]; s.z = b.z[i]; add(CITY.names[s.n], { x: s.x, z: s.z, icon: 'straight', note: 'Street', zoom: 1.6, street: s.n }, 3); } return index;
}
/** The best matches for a text, at most max. near = [x, z] puts the closer one of two equals first. A house number after a street name stays in .no */
export function find(text, near = null, max = 7) {
  const m = /^(.*?\D)\s*(\d{1,4})\s*[a-z]?$/i.exec(text.trim()), all = plain(text); if (all.length < 1) return []; const name = m ? plain(m[1]) : null, out = [], score = (q, k) => { const i = q.key.indexOf(k); if (i < 0) return 0; return (q.key === k ? 40 : i === 0 ? 22 : q.key[i - 1] === ' ' ? 13 : k.length > 2 ? 4 : 0) + (i >= 0 && (i === 0 || q.key[i - 1] === ' ' || k.length > 2) ? q.w : 0) - q.key.length * 0.05; };
  for (const q of build()) { let s = score(q, all), no = 0; if (name && q.street) { const t = score(q, name); if (t > 4 && t + 8 > s) { s = t + 8; no = +m[2]; } } if (s > 3) out.push({ ...q, s: s - (near ? Math.min(3, Math.hypot(q.x - near[0], q.z - near[1]) / 3000) : 0), no }); }
  out.sort((a, b) => b.s - a.s); const L = []; for (const q of out) { if (L.length >= max) break; if (L.some((r) => r.name === q.name && r.no === q.no && Math.hypot(r.x - q.x, r.z - q.z) < 400)) continue; L.push(q); } return L;
}
/** The house with that number: { x, z } or null. The nearest number is taken when there is no such house. */
export async function house(street, no) { build(); const s = streets.get(street); if (!s) return null; let b = null, bd = 40; for (const k of s.packs) { if (k < 0 || k > 63) continue; const p = await mapBase().sheets.load(k); if (!p) continue; const X = (k % NP) * PACK - HALF, Z = ((k / NP) | 0) * PACK - HALF; for (let i = 0; i < p.bNo.length; i++) if (p.bStreet[i] === street && p.bNo[i]) { const d = Math.abs(p.bNo[i] - no) + ((p.bNo[i] ^ no) & 1 ? 0.5 : 0); if (d < bd) { bd = d; b = { x: X + p.bPos[i * 2] / 10, z: Z + p.bPos[i * 2 + 1] / 10, no: p.bNo[i] }; } } if (bd === 0) break; } return b; }
