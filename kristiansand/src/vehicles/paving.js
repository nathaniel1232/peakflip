// What a wheel meets apart from the height: the kind of ground, how deep it gives way and how uneven it is.
import { SURF } from '../world/heightfield.js';
import { edgesNear } from '../world/roads.js';

const DEEP = []; DEEP[SURF.SAND] = 0.7; DEEP[SURF.GRASS] = 0.12; DEEP[SURF.FOREST] = 0.3; DEEP[SURF.GRAVEL] = 0.05;
const BUMP = []; BUMP[SURF.SAND] = 0.02; BUMP[SURF.GRASS] = 0.026; BUMP[SURF.FOREST] = 0.05; BUMP[SURF.GRAVEL] = 0.007; BUMP[SURF.ROCK] = 0.03; BUMP[SURF.WOOD] = 0.003;
const SOFT = new Set([SURF.GRASS, SURF.FOREST, SURF.SAND]), seen = new Map(); let on = false; const see = (e) => { if (on || !(e.car || e.cls === 'track') || e.flag & 12) return; const r = (e.w / 2 + 0.6) ** 2; for (let i = 0; i < e.x.length - 1; i++) { const ax = e.x[i], az = e.z[i], ex = e.x[i + 1] - ax, ez = e.z[i + 1] - az, t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1))); if ((px - ax - ex * t) ** 2 + (pz - az - ez * t) ** 2 < r) { on = true; return; } } }; let px = 0, pz = 0;
/** Small roads and tracks in the woods are gravel: the map of the ground only knows the wood around them. */
function lane(x, z) { const k = Math.round(x) * 32768 + Math.round(z); let r = seen.get(k); if (r === undefined) { if (seen.size > 9000) seen.clear(); px = x; pz = z; on = false; edgesNear(x, z, 6, see); seen.set(k, r = on); } return r; }
export const F = { surface: 0, deep: 0, lift: 0 };
export function feel(world, x, z, surface = world.surfaceAt(x, z), patch = null) { if (!patch && SOFT.has(surface) && lane(x, z)) surface = SURF.GRAVEL; const b = patch ? 0 : BUMP[surface] || 0; F.surface = surface; F.lift = b ? b * (Math.sin(x * 1.9 + z * 0.7) * Math.sin(z * 2.3 - x * 0.5) + 0.5 * Math.sin(x * 4.7) * Math.sin(z * 5.3)) : 0; F.deep = patch ? 0 : DEEP[surface] || 0; return F; }
