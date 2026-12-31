// Boats at the jetties: puts a few that can be used at free berths near the player and takes them away again when nobody is near.
//   G.moor.places                     [{ name, spots: [[x, z, yaw]...] }] places along quays that were measured on the real map, the quay lies on the left of the boat
//   G.moor.spawn(place, kind, i, o)   puts a boat at spot i of a place (missions), returns the vehicle or null
//   G.moor.nearest(x, z, r)           the nearest spot or free berth { x, z, yaw, len, wid } within r metres
import { G } from '../core/G.js';
import { BOATS } from './boat-kinds.js';

const hyp = Math.hypot, hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
export const PLACES = [
  { name: 'Fiskebrygga', spots: [[-2738.4, -53.2, 5.76], [-2754.1, -80.7, 1.05], [-2606.7, -98.2, 3.67], [-2581.5, -86.6, 4.19]], kinds: ['snekke', 'police_boat', 'daycruiser', 'snekke'] },
  { name: 'Gjestehavna', spots: [[-2390, -112.5, 3.67], [-2437.6, -170.5, 1.05], [-2427.6, -200.5, 5.24], [-2488.1, -164.6, 1.05]], kinds: ['sailboat', 'daycruiser', 'speedboat', 'sailboat'] },
  { name: 'Christiansholm', spots: [[-2127.9, -475, 3.14], [-2045, -488.1, 4.71], [-2196.4, -447.5, 2.09], [-2217.5, -426.4, 2.62]], kinds: ['speedboat', 'jetski', 'snekke', 'daycruiser'] },
  { name: 'Bystranda', spots: [[-1922.3, -591.9, 3.14], [-1942.9, -620.5, 3.67], [-1972.9, -623.4, 0.52]], kinds: ['jetski', 'dinghy', 'speedboat'] },
  { name: 'Odderøya', spots: [[-2335.1, 816, 0], [-2368, 784.1, 1.57], [-2121.6, 1018.5, 1.05]], kinds: ['dinghy', 'speedboat', 'snekke'] },
  { name: 'Kongsgård', spots: [[-272.9, -1930, 3.14], [-340, -1797.9, 1.57], [-235, -1937.9, 1.57], [-275, -1885, 3.14]], kinds: ['snekke', 'dinghy', 'speedboat', 'sailboat'] },
  { name: 'Justvik', spots: [[-114, -4760.9, 1.57], [-176.9, -4748, 3.14], [-55.5, -4615.5, 4.19], [-144, -4770.9, 1.57]], kinds: ['snekke', 'speedboat', 'dinghy', 'jetski'] },
  { name: 'Vågsbygd', spots: [[-4533.4, 2292.5, 2.09], [-4452.4, 2235.3, 3.67], [-4469.5, 2206.4, 3.67], [-4599.9, 2255, 3.14]], kinds: ['speedboat', 'snekke', 'daycruiser', 'dinghy'] },
  { name: 'Dønning', spots: [[-3990.5, 1820.6, 2.09], [-4024, 1825.2, 1.57], [-4055.9, 1838.1, 3.14], [-4056.9, 1883.1, 3.14]], kinds: ['snekke', 'speedboat', 'jetski', 'daycruiser'] },
  { name: 'Flekkerøy', spots: [[-2222.9, 6642.6, 4.19], [-2223.4, 6668.5, 2.09], [-2157, 6588.1, 1.57]], kinds: ['snekke', 'dinghy', 'speedboat'] },
  { name: 'Hamresanden', spots: [[2285, -5637.9, 1.57], [2320, -5632.9, 1.57], [2175, -5636.9, 1.57]], kinds: ['speedboat', 'jetski', 'dinghy'] },
];
const MIX = ['dinghy', 'snekke', 'speedboat', 'dinghy', 'jetski', 'speedboat', 'snekke'], MAX = 6, NEAR = 270, FAR = 430;

export class Moor {
  constructor() { this.places = PLACES; this.slots = new Map(); this.t = 0; this.px = this.pz = 1e9; for (const p of PLACES) p.spots.forEach((s, i) => this.slots.set(p.name + i, { id: p.name + i, x: s[0], z: s[1], yaw: s[2], side: 1, kind: p.kinds[i % p.kinds.length], own: true, v: null, wait: 0 })); }
  /** Centre of a boat of this kind at a slot: alongside a quay, or with the bow at the jetty. */
  at(s, K, e = 0) { const c = Math.cos(s.yaw), q = Math.sin(s.yaw); if (s.own) { const d = 1.45 - K.wid / 2 - 0.04 - e; return { x: s.x + c * d, z: s.z - q * d, yaw: s.yaw }; } const d = (s.size - K.len) / 2 - 0.1 - e; return { x: s.x + q * d, z: s.z + c * d, yaw: s.yaw }; }
  /** Enough water under it, and nothing in the way. */
  free(s, K) { for (let e = 0; e < 2; e += 0.35) { const a = this.fits(s, K, e); if (a) return a; } return null; }
  fits(s, K, e) {
    const w = G.world, a = this.at(s, K, e), c = Math.cos(a.yaw), q = Math.sin(a.yaw); if (!w.packAt || !w.packAt(a.x, a.z)) return null; for (const u of [-0.45, 0, 0.45]) for (const v of [-0.4, 0.4]) { const x = a.x + q * K.len * u + c * K.wid * v, z = a.z + c * K.len * u - q * K.wid * v; if (w.depthAt(x, z) < K.draft + 0.25 || w.topAt(x, z, 2.5, 0) > 0.05) return null; }
    for (const v of G.vehicles.list) if (hyp(v.x - a.x, v.z - a.z) < (v.reach || 2) * 0.7 + K.len * 0.5) return null; return a;
  }
  put(s, kind, o = {}) { const K = BOATS[kind], a = this.free(s, K); if (!a) return null; const h = hash(s.x, s.z), v = G.vehicles.spawn(kind, a.x, a.z, a.yaw, { parked: true, color: K.colors[(h * 97 | 0) % K.colors.length], locked: (kind === 'daycruiser' || kind === 'speedboat') && h < 0.4, dirt: 0.03 + h * 0.15, ...o }); if (v) { v.moored = s; v.persist = true; } return v; }
  spawn(place, kind = null, i = 0, o = {}) { const s = this.slots.get(place + i); if (!s || !G.vehicles) return null; if (s.v && !s.v.removed && !s.v.driver) { if (!kind || s.v.kind === kind) return s.v; G.vehicles.remove(s.v); s.v = null; } const v = this.put(s, kind || s.kind, { locked: false, ...o }); s.v = v; return v; }
  nearest(x, z, r = 300) { let b = null, d = r; for (const s of this.list(x, z, r)) { const q = hyp(s.x - x, s.z - z); if (q < d) { d = q; b = s; } } return b && { x: b.x, z: b.z, yaw: b.yaw, len: b.size || 9, wid: b.own ? 3 : 2.6 }; }
  /** All slots within r: our own quays and every third free berth of the coast. */
  list(x, z, r) { const L = []; for (const s of this.slots.values()) if (s.own && hyp(s.x - x, s.z - z) < r) L.push(s); for (const b of G.coast?.berths || []) { if (hyp(b.x - x, b.z - z) > r) continue; const id = (b.x * 10 | 0) + ':' + (b.z * 10 | 0); let s = this.slots.get(id); if (!s) { const h = hash(b.x, b.z); this.slots.set(id, s = { id, x: b.x, z: b.z, yaw: b.rot || 0, size: b.size || 8, kind: h < 0.42 ? MIX[(h * 1000 | 0) % MIX.length] : null, own: false, v: null, wait: 0 }); } if (s.kind) L.push(s); } return L; }
  update(dt) {
    if (!(dt > 0) || (this.t -= dt) > 0) return; this.t = 0.6; const p = G.player, F = G.vehicles; if (!p || !F?.list || !G.world?.depthAt) return; const x = p.x, z = p.z, jump = hyp(x - this.px, z - this.pz) > 120; this.px = x; this.pz = z; if (jump) this.fresh = G.time + 6; // just arrived: boats may appear in sight
    let n = 0; for (const s of this.slots.values()) { const v = s.v; if (!v) continue; if (v.removed) { s.v = null; continue; } if (v.driver || v.crew || hyp(v.x - s.x, v.z - s.z) > 12) { v.persist = false; v.moored = null; s.v = null; s.wait = G.time + 240; continue; } if (hyp(s.x - x, s.z - z) > FAR) { F.remove(v); s.v = null; continue; } n++; }
    if (n >= MAX) return; const L = this.list(x, z, NEAR).filter((s) => !s.v && !(s.wait > G.time)).sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z)); for (const s of L) { const d = hyp(s.x - x, s.z - z); if (d < 55 && !(this.fresh > G.time)) continue; if ((s.tries = (s.tries || 0) + 1) > 60 && s.tries % 20) continue; const v = this.put(s, s.kind); if (v) { s.v = v; if (++n >= MAX || !(this.fresh > G.time)) return; } }
  }
}
/** Started by boat-kinds.js; main.js has a list of things to call every frame. */
export function start() { if (G.moor) return G.moor; const m = G.moor = new Moor(); (G.late ||= new Set()).add?.((dt) => m.update(dt)); return m; }
