// What people call the place somewhere on the map.
import { LANDMARKS, PISTES, ROADS, metres } from '../world/layout.js';
import { G } from '../core/G.js';

const A = [['Piz Nair', -1780, -30, 330], ['Fuorcla Grischa', -1660, -930, 330], ['Trais Fluors', -650, -1340, 380], ['Marguns', 380, -930, 330], ['Corviglia', -280, -330, 320], ['Val Suvretta', -1290, 700, 520], ['Alp Giop', -92, 404, 130], ['Salastrains', 60, 360, 210], ['Chantarella', 356, 272, 130], ['Signal', -330, 960, 260], ['Suvretta', -430, 1660, 420], ['St. Moritz Bad', 560, 1340, 430], ['Lake St. Moritz', 1300, 940, 330], ['St. Moritz Dorf', 900, 580, 420], ['Celerina', 1660, -590, 420], ['San Gian', 2110, -250, 230], ['Stazerwald', 2100, 700, 520], ['Val Schlattain', -560, -960, 420], ['Glüna', -40, -800, 300], ['Il Paradis', -560, 560, 260]];
/** The part of the valley, or null in the middle of nowhere. */
export function area(x, z) { let b = null, m = 1; for (const [n, ax, az, r] of A) { const d = Math.hypot(ax - x, az - z) / r; if (d < m) { m = d; b = n; } } return b; }
/** "Bar Vollgas", "the Piz Nair run", "Via Maistra": for a sentence. */
export function spot(x, z) { let b = null, m = 70; for (const l of LANDMARKS) { const d = Math.hypot(l.x - x, l.z - z) - l.w / 2; if (d < m) { m = d; b = l; } } if (b) return /^(Bar|Il|Garage|Klinik|Bank|Piz|San|Corviglia|Marguns|Chantarella|Signal$|Glüna|Trotz|Alp)/.test(b.name) ? b.name : `the ${b.name.replace(/^The /, '')}`; for (const p of PISTES) { const n = p.path.near(x, z, p.w + 18); if (n) return `the ${p.name} run`.replace('run run', 'run').replace('trail run', 'trail'); } for (const r of ROADS) { if (r.path.near(x, z, 16)) return r.name || 'the village'; } return area(x, z) || 'the forest'; }
export const height = (y) => `${metres(y).toLocaleString('en-US')} m`;
void G;
