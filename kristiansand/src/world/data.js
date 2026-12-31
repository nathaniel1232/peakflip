// Reads the baked map files (tools/bake). Shared by the page and the workers, so nothing here may import three.
import { dress } from './sites.js';
import kkg from './heroes/ids-kkg.js'; import justvik from './heroes/ids-justvik.js'; import centre from './heroes/ids-centre.js'; import coast from './heroes/ids-coast.js';
export const HALF = 8192, SIZE = 16384, PACK = 2048, TILE = 256, CELL = 4, NP = 8, NT = 64, HN = 513, SEA = 0;
const TYPES = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array };
/** Loads one .bin file (raw deflate of: header length, JSON header, typed arrays) -> { meta, ...arrays } */
export async function loadBin(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return parseBin(r.body);
}
export async function parseBin(stream) {
  const buf = await new Response(stream.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), n = new Uint32Array(buf, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)).trimEnd()), out = { meta: head.meta }, base = 4 + n;
  for (const k in head.a) { const [t, o, len] = head.a[k]; out[k] = new TYPES[t + 'Array'](buf, base + o, len); } return out;
}
/** Heights of a pack: 513 x 513 metres above the sea, 4 m apart. Undoes the prediction of the bake. */
export function decodeHeights(p) {
  const n = HN, h = new Int32Array(n * n), out = new Float32Array(n * n), lo = p.hLo, hi = p.hHi;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const z = lo[k] | (hi[k] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1; h[k] = d + (i && j ? h[k - n] + h[k - 1] - h[k - n - 1] : i ? h[k - 1] : j ? h[k - n] : 0); out[k] = h[k] / 100 - 20; } if (p.k >= 0 && p.cover) tidy(p); return out;
}
/** Kvadraturen: the ground between the houses is paved here, nothing grows wild, trees stand in rows. The same circle is in ground.js. */
export const inTown = (x, z) => (x + 2560) ** 2 + (z + 650) ** 2 < 720 * 720;
/** Lawns that the map calls town ground: [x, z, ...] in metres. */
const LAWNS = [[-2684, -727, -2634, -686, -2676, -627, -2740, -680]]; // around the cathedral
function tidy(p) {
  const X0 = (p.k % NP) * PACK - HALF, Z0 = ((p.k / NP) | 0) * PACK - HALF; for (const v of LAWNS) { if (v[0] < X0 - 200 || v[0] > X0 + PACK + 200 || v[1] < Z0 - 200 || v[1] > Z0 + PACK + 200) continue;
    for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) { const x = X0 + i * 4 + 2, z = Z0 + j * 4 + 2; let q = false; for (let a = 0, b = v.length - 2; a < v.length; b = a, a += 2) if ((v[a + 1] > z) !== (v[b + 1] > z) && x < (v[b] - v[a]) * (z - v[a + 1]) / (v[b + 1] - v[a + 1]) + v[a]) q = !q; if (q) p.cover[j * 512 + i] = COVER.PARK; } }
}
/** Ground classes, numbers fixed by tools/bake/bake2.py. */
export const GC = { REST: 0, ROAD: 1, CYCLE: 2, WALK: 3, PAVE: 4, GRAVEL: 5, TURF: 6, GRASS: 7, GRIT: 8, TRACK: 9, COURT: 10, SAND: 11, BED: 12, PARK: 13, HOLE: 14, RAIL: 15, DIRT: 16, QUAY: 17, KERB: 18 };
/** Natural cover, the low four bits of the cover map. The high four bits are the forest density 0..15. */
export const COVER = { WILD: 0, GARDEN: 1, FIELD: 2, PARK: 3, YARD: 4, ROCK: 5, WET: 6, SAND: 7, GRAVE: 8, CITY: 9, GOLF: 10, WATER: 11 };
/** Pavements stand this much above the road. */
export const KERB_H = 0.12;
/** What things are, in the order of the bake: city.json carries the same lists. */
export const OCC = ['house', 'garage', 'terrace', 'shed', 'semi', 'cabin', 'flats', 'boathouse', 'warehouse', 'barn', 'office', 'civic', 'shop', 'industrial', 'school', 'service', 'kindergarten', 'canopy', 'church', 'greenhouse', 'bunker', 'station', 'sport', 'parking', 'hotel', 'hospital', 'university', 'kiosk'];
export const PROPS = ['tree', 'lamp', 'bus_stop', 'bench', 'post_box', 'signal', 'tower', 'pole', 'bin', 'recycling', 'bike_rack', 'info', 'art', 'mast', 'floodlight', 'boat', 'sign_district', 'sign_speed', 'charger', 'viewpoint', 'toilet', 'gate', 'flag', 'shelter', 'sail', 'crossing_sign', 'picnic', 'fountain'];
export const LINES = ['fence', 'wall', 'hedge', 'retaining', 'guard', 'pier', 'quay', 'powerline', 'pierpoly', 'cliff'];
/** Height on a grid of squares cut from corner 0,0 to corner 1,1, which is exactly how the ground is drawn. u, v in cells. */
export function triHeight(h, n, u, v) {
  let i = Math.floor(u), j = Math.floor(v); i = i < 0 ? 0 : i > n - 2 ? n - 2 : i; j = j < 0 ? 0 : j > n - 2 ? n - 2 : j; const a = u - i, b = v - j, k = j * n + i, A = h[k], D = h[k + n + 1]; if (a >= b) { const B = h[k + 1]; return A + (B - A) * a + (D - B) * b; } const C = h[k + n]; return A + (D - C) * a + (C - A) * b;
}
/** Repeatable random numbers from a seed: const r = rnd(5); r() -> 0..1 */
export function rnd(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/**
 * Building number i of a decoded pack as a plain object. Coordinates in world metres.
 * v: outline [[x, z], ...] relative to the centre x, z, turning from x towards z (positive area in x,z). rects: roof rectangles [cx, cz, half along, half across, yaw of the ridge from x towards z].
 */
export function building(p, i) {
  const X0 = (p.k % NP) * PACK - HALF, Z0 = ((p.k / NP) | 0) * PACK - HALF, v = [], rects = [], places = [];
  for (let q = p.bvStart[i]; q < p.bvStart[i + 1]; q++) v.push([p.bv[q * 2] / 50, p.bv[q * 2 + 1] / 50]);
  for (let q = p.brStart[i]; q < p.brStart[i + 1]; q++) rects.push([p.br[q * 5] / 50, p.br[q * 5 + 1] / 50, p.br[q * 5 + 2] / 50, p.br[q * 5 + 3] / 50, p.br[q * 5 + 4] / 1000]);
  for (let q = p.bpStart[i]; q < p.bpStart[i + 1]; q++) places.push(p.bp[q]);
  return dress({ pack: p.k, i, id: p.k * 4096 + i, x: X0 + p.bPos[i * 2] / 10, z: Z0 + p.bPos[i * 2 + 1] / 10, y: p.bY[i] / 100 - 20, cls: OCC[p.bCls[i]], dist: p.bDist[i], fl: Math.max(1, p.bFl[i]), wh: p.bWh[i] / 10, roof: p.bRf[i], pitch: p.bPitch[i], front: Math.min(p.bFront[i], v.length - 1), seed: p.bSeed[i], units: p.bUnits[i], name: p.bName[i], street: p.bStreet[i], no: p.bNo[i], v, rects, places });
}
/** Houses that heroes/*.js build by hand and the tiles leave out: pack * 4096 + index. */
export const HEROES = new Set([...kkg, ...justvik, ...centre, ...coast]);
