// Sixteen places the newspaper wants a picture of. Stand somewhere, see the thing, press.
import { G } from '../core/G.js';
import { landmark, CITY } from '../world/layout.js';
import { EDGES } from '../world/roads.js';

export const PAY = 200, ALL = 5000, PAPER = 'Måkeposten';
const bridge = (name) => { const n = CITY.names.indexOf(name); let b = null; if (n > 0) for (const e of EDGES) if (e.name === n && e.flag & 4 && (!b || e.len > b.len)) b = e; if (!b) return null; const i = b.x.length >> 1; return { x: b.x[i], z: b.z[i] }; };
/** [id, name, what they want, closest and furthest distance in metres] */
const LIST = [['domkirke', 'The cathedral', 'With the top of the spire, please', 28, 420], ['fishquay', 'Fiskebrygga', 'Boats, wood, no sunburnt developers', 12, 260], ['kilden', 'Kilden', 'The wave, from the front', 25, 520], ['fort', 'Christiansholm', 'Round, stony, very old', 18, 420], ['bystranda', 'Bystranda', 'Sand and town in one picture', 15, 320], ['home', 'Posebyen', 'White houses. Any white houses', 6, 90], ['varodd', 'Varoddbrua', 'From a boat it looks even bigger', 60, 1300], ['ravnedalen', 'Ravnedalen', 'The park between the cliffs', 10, 240], ['baneheia', 'Baneheia', 'Trees and somebody who jogs', 10, 260], ['kkg', 'KKG', 'The front. Wave if you know somebody', 15, 260], ['stadium', 'The stadium', 'All of it, if it fits', 40, 520], ['justvikbanen', 'Justvikbanen', 'The pitch where it all begins', 12, 260], ['justvikkirke', 'Justvik kirke', 'The church with the odd tower', 10, 260], ['flekkeroy', 'Flekkerøy', 'The church on the island', 10, 320], ['cannon', 'Møvik fort', 'The very large cannon', 8, 260], ['hamresanden', 'Hamresanden', 'More sand than people', 10, 420]];
let all = null;
export function photoSpots() { if (all) return all; all = []; for (const [id, name, hint, near, far] of LIST) { const q = landmark[id] || (id === 'varodd' ? bridge('Varoddbrua') : null); if (q) all.push({ id, name, hint, x: q.x, z: q.z, near, far }); } return all; }
export class PhotoSpots {
  constructor() { this.found = new Set(); G.save?.part?.('photos', { get: () => [...this.found], set: (v) => { this.found = new Set(v || []); } }); }
  get total() { return photoSpots().length; }
  /** Which place this camera looks at, the best one, collected or not. */
  seen(C) { const e = C.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1, wide = Math.atan(Math.tan(C.fov * Math.PI / 360) * Math.min(C.aspect || 1.7, 1.5)) * 0.85; let b = null, m = 1e9; for (const q of photoSpots()) { const dx = q.x - e[12], dz = q.z - e[14], d = Math.hypot(dx, dz); if (d < q.near || d > q.far) continue; const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d * l)))); if (a > wide + Math.atan(12 / d)) continue; const s = d / q.far + a; if (s < m) { m = s; b = q; } } return b; }
  /** A picture has been taken. Returns the new place, or null. */
  take(C) { const q = this.seen(C); if (!q || this.found.has(q.id)) return null; this.found.add(q.id); const n = this.found.size; G.economy?.add?.(PAY, `${PAPER}, picture`); if (n === this.total) G.economy?.add?.(ALL, `${PAPER}, all pictures`); G.events.emit('collected', { kind: 'photo', n, total: this.total, id: q.id }); return q; }
}
