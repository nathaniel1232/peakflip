// What people call the place somewhere on the map.
import { CITY, LANDMARKS, districtAt, metres } from '../world/layout.js';
import { nearestRoad } from '../world/roads.js';

/** Name of the street next to a point, or null. y: height of whoever asks, so that a tunnel is not mistaken for the street above it. */
export function street(x, z, max = 45, y = undefined) { const r = nearestRoad(x, z, max, (e) => !!e.name, y); return r?.edge.name ? CITY.names[r.edge.name] : null; }
/** The part of town, "Justvik" or "Vågsbygd". */
export const area = (x, z) => districtAt(x, z)?.n || null;
/** "Bar Brottsjø", "Justvikbanen", "Markens gate": for a sentence. */
export function spot(x, z) { let b = null, m = 70; for (const l of LANDMARKS) { const d = Math.hypot(l.x - x, l.z - z) - (l.site ? 0 : 25); if (d < m) { m = d; b = l; } } return b?.name || street(x, z) || area(x, z) || 'the forest'; }
/** Street and part of town for the top line of the map: "Markens gate, Kvadraturen". */
export const address = (x, z) => [street(x, z), area(x, z)].filter(Boolean).join(', ');
export const height = (y) => `${metres(y).toLocaleString('en-US')} m`;
/** Street, class and speed limit of the road under a car. Kept between calls, so it can be asked every frame. */
const R = { name: null, limit: 0, edge: null, x: 1e9, z: 1e9, tunnel: false, bridge: false };
export function road(x, z, y) { if (Math.hypot(x - R.x, z - R.z) < 6) return R; R.x = x; R.z = z; const r = nearestRoad(x, z, 14, (e) => e.car, y), e = r?.edge || null; R.edge = e; R.limit = e?.speed || 0; R.name = e?.name ? CITY.names[e.name] : null; R.tunnel = !!(e && e.flag & 8); R.bridge = !!(e && e.flag & 4); return R; }
