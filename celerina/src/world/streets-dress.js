// Decides what happens along every street edge: how wide the pavement is, where the kerb drops, where cars park, where the plough
// left its snow and where people have shovelled it away again. Pure data, runs in Node too.
import { LOTS } from './layout.js';
import { FINE } from './streets-net.js';
import { buildRooms } from './rooms.js';
import { PATHS, side } from './streets-paths.js';
import { clamp, sat, smooth, noise2, hash2, wrapAngle } from '../core/math.js';

export const WIDTH = { dorf: 3.3, bad: 3.0, cel: 2.7 };
/** Mean height of the ploughed snow by zone. */
const BANK = { dorf: 0.34, bad: 0.46, cel: 0.46, suv: 0.62, shore: 0.6, open: 0.7 };

export function dress(net) {
  net.crossings = []; net.bays = [];
  for (const L of net.lines) {
    const n = L.n, zone = L.road.zone; L.zone = zone; L.fine = FINE.has(L.road.id) || (L.roadB && FINE.has(L.roadB.id)); L.walk = L.road.walk || !!L.roadB?.walk; for (const k of ['inset', 'pw', 'kerbH', 'gap', 'bankH', 'outerH']) L[k] = new Float32Array(n); L.kerbH.fill(1); L.seed = hash2(L.x[0] | 0, L.z[0] | 0, 5) * 100;
  }
  for (const L of net.lines) for (let i = 0; i < L.n; i++) { if (!L.walk) continue; const road = L.roadB && i > L.n / 2 ? L.roadB : L.road, w = WIDTH[road.zone] || 2.6; let near = 12; for (let k = Math.max(0, i - 1); k <= Math.min(L.n - 1, i + 1); k++) near = Math.min(near, L.free[k]); L.pw[i] = near < w + 0.55 ? near : w; if (L.free[i] < 0.5) L.pw[i] = 0; }
  // the edge towards the houses runs in soft curves instead of steps
  for (const L of net.lines) { if (!L.walk) continue; const n = L.n, a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { if (!(L.pw[i] > 0)) continue; let m = L.pw[i]; for (let k = -2; k <= 2; k++) { const q = L.pw[i + k]; if (q > 0) m = Math.min(m, q); } a[i] = m; } for (let i = 0; i < n; i++) { if (!(a[i] > 0)) continue; let s = 0, w = 0; for (let k = -3; k <= 3; k++) if (a[i + k] > 0) { const q = 4 - Math.abs(k); s += a[i + k] * q; w += q; } b[i] = Math.min(L.pw[i], s / w); } L.pw.set(b); }
  // pedestrian crossings near every junction of streets with pavements
  for (const id in net.nodes) { const N = net.nodes[id]; if (N.inc.length < 3) continue; for (const e of N.inc) { if (!e.road.walk || e.road.path.length < 60) continue; const t = e.T + 2.4; net.crossings.push({ road: e.road, s: e.s(t), w: 4, node: id }); } }
  for (const [id, s] of [['somplaz2', 150], ['somplaz2', 300], ['grevas1', 140], ['mezdi', 118], ['bagns', 80], ['celer1', 120], ['celer1', 260], ['celer2', 130], ['serlas2', 88], ['maistra', 92], ['tinus2', 180], ['arona', 100], ['paracelsus', 100], ['salet', 110], ['grevas3', 15], ['grevas2', 411.5]]) { const q = net.byRoad[id]; if (q) net.crossings.push({ road: q.road, s, w: 4, node: null }); }
  for (const c of net.crossings) { const q = net.byRoad[c.road.id]; for (const L of [q.right, q.left]) cut(L, c.s, c.w / 2 + 0.3, 1.2, true); }
  for (const id in PATHS) { const p = PATHS[id]; for (const f of [p.from, p.to]) if (f) cut(side(net, f), f[2], p.w / 2 + 0.3, 1.1, p.kind === 'drive'); }
  // bus stops keep away from the places where front doors probably are
  for (const L of net.lines) L.door = new Float32Array(L.n); net.doors = fronts(net); for (const d of net.doors) if (d.line) { d.c = arc(d.line, d.s); cutAt(d.line, d.c, d.shop ? 1.6 : 1.0, 1.0, false, d.line.door); }
  bays(net); return net;
}

/** When the houses stand: every front door keeps a gap in the snow, everything else gets its snow. list: { id, x, z, rot, room, landmark }, home doors are the place 1.3 m in front of the wall. */
export function dressDoors(net, list) {
  if (list?.length) { net.doors = []; for (const d of list) { const o = d.room ? 0 : 1.3, x = d.x - Math.sin(d.rot) * o, z = d.z - Math.cos(d.rot) * o, f = attach(net, x, z, d.rot, 16), lot = LOT[d.landmark]; net.doors.push({ ...(f || {}), x, z, rot: d.rot, shop: !!d.room || lot?.type === 'shop', room: d.room || null, host: String(d.landmark || ''), lot }); } }
  for (const d of net.doors) if (d.line) { cut(d.line, d.s, d.shop ? 1.6 : 1.0, 1.0, false); d.c = arc(d.line, d.s); }
  for (const L of net.lines) for (let i = 0; i < L.n; i++) {
    const road = L.roadB && i > L.n / 2 ? L.roadB : L.road, X = L.x[i], Z = L.z[i], base = BANK[road.zone] || 0.5, fine = FINE.has(road.id), nA = noise2(X / 9.3, Z / 9.3), nB = noise2(X / 3.1 + 40, Z / 3.1); let h = base * (0.62 + 0.75 * nA + 0.34 * nB); if (fine) h = base * 0.8 * smooth(-0.05, 0.5, noise2(X / 7.7, Z / 7.7 + 90)); h = Math.max(h, fine ? 0 : base * 0.3); if (L.kind === 'corner') h *= 0.45 + 0.55 * sat(Math.abs(i / (L.n - 1) - 0.5) * 2.9 - 0.45); h *= 1 - L.gap[i]; if (L.inset[i] > 0.02) h *= 0.3; if (L.free[i] < 1) h = 0; L.bankH[i] = h < 0.05 ? 0 : h;
    const room = L.free[i] - L.pw[i] - L.inset[i]; L.outerH[i] = L.pw[i] > 0 && room > 0.45 ? (0.24 + 0.2 * noise2(X / 5.1 + 9, Z / 5.1)) * (1 - L.gap[i]) : L.pw[i] > 0 && L.free[i] < 8 ? (0.09 + 0.07 * noise2(X / 2.7, Z / 2.7 + 9)) * (1 - L.gap[i]) : 0; if (L.outerH[i] < 0.05) L.outerH[i] = 0;
  }
  // no pile ends like a cut roll: it runs out at an angle, also from one line to the next
  const lines = net.lines; for (let pass = 0; pass < 2; pass++) for (const L of lines) for (const k of ['bankH', 'outerH']) { const h = L[k], n = L.n, S = 0.3; const a = L.prev?.[k], b = L.next?.[k]; if (a) h[0] = Math.min(h[0], a[a.length - 1] + 0.05); if (b) h[n - 1] = Math.min(h[n - 1], b[0] + 0.05); for (let i = 1; i < n; i++) h[i] = Math.min(h[i], h[i - 1] + S * (L.c[i] - L.c[i - 1])); for (let i = n - 2; i >= 0; i--) h[i] = Math.min(h[i], h[i + 1] + S * (L.c[i + 1] - L.c[i])); }
  return net;
}
const LOT = Object.fromEntries(LOTS.map((l) => [l.id, l]));

/** Position along a line for a road distance s. */
export function arc(L, s) { const up = L.s[L.n - 1] > L.s[0]; let i = 0; while (i < L.n - 2 && (up ? L.s[i + 1] < s : L.s[i + 1] > s)) i++; const t = sat((s - L.s[i]) / ((L.s[i + 1] - L.s[i]) || 1)); return L.c[i] + (L.c[i + 1] - L.c[i]) * t; }
/** Opens the snow bank around road distance s. */
export function cut(L, s, half, soft = 0.8, drop = false) { const c = arc(L, s); cutAt(L, c, half, soft, drop); }
export function cutAt(L, c, half, soft = 0.8, drop = false, G = L.gap) { if (c < -half - soft - 1 || c > L.len + half + soft + 1) return; for (let i = 0; i < L.n; i++) { const d = Math.abs(L.c[i] - c); if (d > half + soft + 1) continue; G[i] = Math.max(G[i], 1 - smooth(half, half + soft, d)); if (drop) L.kerbH[i] = Math.min(L.kerbH[i], smooth(half - 0.6, half + 0.6, d) * 0.8 + 0.2); } }

/** Where the front doors of houses meet the street: rooms have fixed doors, all others use the middle of their front. */
function fronts(net) {
  const out = [], seen = new Set(); let rooms = []; try { rooms = buildRooms(); } catch { /* rooms are optional here */ } const list = Array.isArray(rooms) ? rooms : Object.values(rooms.rooms || rooms);
  for (const r of list) for (const d of r.doorList || r.doors || []) { if (d.x === undefined || d.closed) continue; const host = String(r.host?.id || r.at || r.landmark || r.lot || ''); const f = attach(net, d.x, d.z, d.rot ?? r.rot ?? 0, 16); if (f) { out.push({ ...f, x: d.x, z: d.z, rot: d.rot ?? r.rot, shop: true, room: r.id, host }); if (host) seen.add(host); } }
  for (const l of net.houses) { if (seen.has(l.id)) continue; const x = l.x + Math.sin(l.rot) * l.d / 2, z = l.z + Math.cos(l.rot) * l.d / 2, f = attach(net, x, z, l.rot, 16); out.push({ ...(f || {}), x, z, rot: l.rot, shop: l.type === 'shop', host: l.id, lot: l }); } return out;
}
/** The street edge a door looks at. */
export function attach(net, x, z, rot, max = 14) { let best = null, bd = max; const fx = Math.sin(rot), fz = Math.cos(rot); for (const L of net.lines) { if (L.kind !== 'side') continue; const p = L.road.path.near(x, z, max + 5); if (!p) continue; for (let i = 0; i < L.n; i += 1) { const dx = L.x[i] - x, dz = L.z[i] - z, d = Math.hypot(dx, dz); if (d < bd && dx * fx + dz * fz > -0.5 && (dx * L.nx[i] + dz * L.nz[i]) < 0.2) { bd = d; best = { line: L, i, s: L.s[i], d }; } } } return best; }

/** Lay-bys: parked cars and bus stops where the houses stand back far enough. */
function bays(net) {
  const W = 2.15, put = (L, c0, c1, kind) => { for (let i = 0; i < L.n; i++) { const c = L.c[i], k = Math.min(smooth(c0 - 1.6, c0 + 0.2, c), 1 - smooth(c1 - 0.2, c1 + 1.6, c)); if (k > 0.01) L.inset[i] = Math.max(L.inset[i], (kind === 'bus' ? 2.7 : W) * k); } net.bays.push({ line: L, c0, c1, kind }); };
  // bus stops first, near the wanted place but only where there is room for bay, pavement and shelter
  for (const [id, right, s, ad] of [['somplaz2', 1, 130, 'vollgas'], ['mezdi', 1, 60, 'bains'], ['grevas1', 0, 120, 'gips'], ['celer1', 1, 230, 'giop'], ['celer2', 0, 120, 'yeti'], ['salet', 0, 110, 'furka'], ['tinus2', 1, 120, 'lifts'], ['somplaz1', 1, 60, 'derby'], ['arona', 0, 110, 'palace']]) {
    const q = net.byRoad[id], L = right ? q.right : q.left, w = L.zone === 'dorf' ? 0 : 1; let best = null; for (let c = 11; c < L.len - 11; c += 1.25) { let ok = true, near = 99; for (let i = 0; i < L.n; i++) { const d = Math.abs(L.c[i] - c); if (d < 9.5 && (L.free[i] < (w ? 6.3 : 5) || L.gap[i] > 0.4 || L.door[i] > 0.4)) { ok = false; break; } if (d < 3) near = Math.min(near, L.free[i]); } if (!ok) continue; const e = Math.abs(c - arc(L, s)); if (!best || e < best[0]) best = [e, c]; } if (!best) continue; put(L, best[1] - 7.5, best[1] + 7.5, 'bus'); net.bays[net.bays.length - 1].ad = ad;
  }
  for (const L of net.lines) { if (L.kind !== 'side' || !L.walk || L.zone === 'dorf' || FINE.has(L.road.id)) continue; const need = W + 1.75; let c0 = null; const lens = []; for (let i = 0; i < L.n; i++) { const ok = L.free[i] >= need && L.inset[i] < 0.02 && !(L.gap[i] > 0.5 && net.crossings.some((q) => q.road === L.road && Math.abs(arc(L, q.s) - L.c[i]) < q.w / 2 + 4)) && L.c[i] > 7 && L.c[i] < L.len - 7; if (ok && c0 === null) c0 = L.c[i]; if ((!ok || i === L.n - 1) && c0 !== null) { lens.push([c0, L.c[i]]); c0 = null; } } for (const [a, b] of lens) { let c = a + 2; while (c < b - 13) { const n = 2 + Math.floor(hash2(c | 0, L.seed | 0, 7) * 4), len = Math.min(n * 6, Math.floor((b - 2 - c) / 6) * 6); if (len < 12) break; if (hash2(c | 0, L.seed | 0, 9) < 0.62) put(L, c, c + len, 'cars'); c += len + 7 + hash2(c | 0, 3, 3) * 16; } } }
}
void clamp; void wrapAngle;
