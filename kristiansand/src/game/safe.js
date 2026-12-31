// Safe ground: schools, kindergartens, churches and the football ground in Justvik. Nobody fights there, nothing can be drawn, cars crawl, police keep their hands down.
//   safe(x, z) → { id, name } or null. The lanes of a big street that only runs past do not count, so nobody crawls along Dronningens gate; weapons stay away there too (update).
//   near(x, z, more) → the same with the streets and with some metres more around it: the police ask this before they shoot.
import { G } from '../core/G.js';
import { building, OCC } from '../world/data.js';
import { CITY, landmark } from '../world/layout.js';
import { SITES } from '../world/sites.js';
import { edgesNear } from '../world/roads.js';

const hyp = Math.hypot, WHAT = { school: 'the school', kindergarten: 'the kindergarten', church: 'the church' }, REACH = 40, CELL = 64;
const zones = new Map(), grid = new Map(), cache = new Map(), BIG = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const cell = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
/** Metres from the outline of a building, 0 inside. */
function dist(b, x, z) { const v = b.v, n = v.length / 2; let d = 1e9, ins = false; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = v[j * 2], az = v[j * 2 + 1], bx = v[i * 2], bz = v[i * 2 + 1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, hyp(ax + ex * t - x, az + ez * t - z)); if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; } return ins ? 0 : d; }
/** Reads the schools, kindergartens and churches of a map pack. Near an invented business the zone ends early: the bank of the story has a prayer room next door. */
export function addPack(k, p) {
  if (zones.has(k)) return; const L = []; zones.set(k, L); if (!p?.bCls) return; cache.clear(); for (let i = 0; i < p.bCls.length; i++) { const c = OCC[p.bCls[i]]; if (!WHAT[c]) continue; const q = building(p, i), v = new Float64Array(q.v.length * 2); q.v.forEach((o, j) => { v[j * 2] = q.x + o[0]; v[j * 2 + 1] = q.z + o[1]; }); const b = { id: 'b' + q.id, name: (q.name && CITY?.names?.[q.name]) || WHAT[c], c, v, r: REACH }; for (const s of SITES) if (s.x !== undefined) b.r = Math.min(b.r, Math.max(1, dist(b, s.x, s.z) * 0.45)); const t = landmark?.torvet; if (t && c === 'church') b.r = Math.min(b.r, Math.max(1, dist(b, t.x, t.z) * 0.45)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = 0; j < v.length; j += 2) { x0 = Math.min(x0, v[j]); x1 = Math.max(x1, v[j]); z0 = Math.min(z0, v[j + 1]); z1 = Math.max(z1, v[j + 1]); } b.box = [x0, z0, x1, z1]; L.push(b); const m = REACH + 40; for (let X = Math.floor((x0 - m) / CELL); X <= Math.floor((x1 + m) / CELL); X++) for (let Z = Math.floor((z0 - m) / CELL); Z <= Math.floor((z1 + m) / CELL); Z++) { const id = X * 4096 + Z; let g = grid.get(id); if (!g) grid.set(id, g = []); g.push(b); } }
}
const KKG = { id: 'kkg', name: 'KKG' }, PITCH = { id: 'justvik', name: 'Justvikbanen' };
/** The grounds that have an outline of their own, or a circle until they are built. */
function ground(x, z, more = 0) { const k = G.kkg?.has, j = G.justvik?.has, a = landmark?.kkg, b = landmark?.justvikbanen; if (k ? G.kkg.has(x, z) : a && hyp(x - a.x, z - a.z) < 75) return KKG; if (j ? G.justvik.has(x, z) : b && hyp(x - b.x, z - b.z) < 85) return PITCH; if (more) { if (a && hyp(x - a.x, z - a.z) < 75 + more) return KKG; if (b && hyp(x - b.x, z - b.z) < 85 + more) return PITCH; } return null; }
export function near(x, z, more = 0) { const g = ground(x, z, more); if (g) return g; const L = grid.get(cell(x, z)); if (L) for (const b of L) { const q = b.box, r = b.r + (b.r < REACH ? Math.min(more, 6) : more); if (x < q[0] - r || x > q[2] + r || z < q[1] - r || z > q[3] + r) continue; if (dist(b, x, z) <= r) return b; } return null; }
export function safe(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null; const g = ground(x, z); if (g) return g; if (!grid.get(cell(x, z))) return null; const k = Math.round(x * 0.7) * 65536 + Math.round(z * 0.7); let r = cache.get(k); if (r !== undefined) return r; r = near(x, z); if (r) { let on = false; edgesNear(x, z, 9, (e) => { if (on || !e.car || !BIG.has(e.cls)) return; for (let i = 0; i < e.x.length - 1; i++) { const ax = e.x[i], az = e.z[i], ex = e.x[i + 1] - ax, ez = e.z[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); if (hyp(ax + ex * t - x, az + ez * t - z) < e.w / 2 + 0.3) { on = true; break; } } }); if (on && dist(r, x, z) > 3) r = null; } if (cache.size > 5000) cache.clear(); cache.set(k, r); return r;
}
safe.near = near;

let on = false, mine = false, t = 0, told = 0;
/** Once per frame with the player: hands empty, one short note, and whoever is chasing holds back (police.js asks near). */
export function update(p, dt = G.dt) {
  if (G.safe !== safe) G.safe = safe; if ((t -= dt) > 0 || !p) return; t = 0.25; const W = G.world?.packs; if (W) for (const k in W) if (W[k] && !zones.has(k)) addPack(k, W[k]); const z = near(p.x, p.z); if (z) { if (!p.disarmed) { p.disarmed = true; mine = true; } if (!on && G.time > told && p.weapon && p.weapon !== 'fists') { told = G.time + 40; if (!(p._zoneNote && safe(p.x, p.z))) /* the player says it when the hands are emptied */ G.hud?.help?.(`Weapons stay away at ${z.name}`, 3, 'safe'); } } else if (mine) { p.disarmed = false; mine = false; } on = !!z;
}
export const inside = () => on;
if (typeof window !== 'undefined') { G.safe = safe; G.safety = { update, near, addPack }; }
