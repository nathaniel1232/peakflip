// Every room the player can walk into: where it is, how big, and where its doors and windows are.
// The building builder cuts these openings into the outer walls, the interior builder fills the rooms. Both read this file, nobody else edits it.
//
// Building frame: origin = centre of the footprint on the ground, +u along the front (left when you stand inside looking out), +v out of the front.
//   world x = x + u*cos(rot) + v*sin(rot),  world z = z - u*sin(rot) + v*cos(rot)
// Room box: centre u, v; w along u, d along v, floor = height of the floor above the ground, h = clear height. The room box is the INSIDE face of its walls.
// Openings: side 'front' (+v), 'back' (-v), 'left' (+u), 'right' (-u) of the ROOM box; at = offset of the middle along that wall in metres (+u for front and back, +v for left and right).
//   doors: { id, side, at, w, h, kind, name, to, locked }   windows: { side, at, w, h, sill }
import { landmark, LOTS } from './layout.js';

const lot = Object.fromEntries(LOTS.map((l) => [l.id, l]));
const win = (side, list, w, h, sill) => list.map((at) => ({ side, at, w, h, sill }));
const shop = (id, name, lotId, sells, o = {}) => { const l = lot[lotId], w = Math.min(l.w - 1.4, o.w || 12), d = Math.min(l.d - 4.6, o.d || 9.4), n = w / 2; return { id, name, kind: 'shop', sells, lot: lotId, w, d, h: 3.5, floor: 0.12, u: 0, v: l.d / 2 - 0.42 - d / 2, doors: [{ id: id + '-door', side: 'front', at: -n + 1.5, w: 1.15, h: 2.35, kind: 'glass', name }, { id: id + '-back', side: 'back', at: n - 1.3, w: 0.95, h: 2.1, kind: 'plain', name: 'Back room', closed: true }], windows: win('front', w > 11 ? [-n + 4.05, -n + 7.15, -n + 10.25] : [-n + 4.3, n - 1.9], w > 11 ? 2.7 : 2.6, 2.3, 0.45).filter((q) => q.at + q.w / 2 < n - 0.2), ...o.more }; };
const hut = (id, w, d, o = {}) => ({ id, name: landmark[id].name, kind: 'hut', landmark: id, w, d, h: o.h || 2.9, floor: 0.35, u: o.u || 0, v: o.v ?? 0, doors: [{ id: id + '-door', side: 'front', at: 0, w: 1.3, h: 2.15, kind: 'wood', name: landmark[id].name }, { id: id + '-back', side: 'back', at: -w / 2 + 2, w: 0.95, h: 2.05, kind: 'wood', name: 'Back door' }], windows: [...win('front', w > 20 ? [-w / 2 + 2.4, -w / 2 + 5.4, w / 2 - 5.4, w / 2 - 2.4] : w < 16 ? [-w / 2 + 2.2, w / 2 - 2.2] : [-w / 2 + 2.2, w / 4 - 0.5, w / 2 - 2.2], 1.5, 1.2, 0.95), ...win('left', [d * 0.2, -d * 0.2], 1.3, 1.15, 0.95), ...win('right', [d * 0.2], 1.3, 1.15, 0.95)] });

/** The plan, in building coordinates. */
export const PLAN = [
  // ---- Bar Vollgas ----
  { id: 'vollgas', name: 'Bar Vollgas', kind: 'bar', landmark: 'vollgas', w: 23, d: 14, h: 5.2, floor: 0.35, u: 0, v: 0, doors: [{ id: 'vollgas-door', side: 'front', at: 0, w: 2.2, h: 2.5, kind: 'wood', name: 'Bar Vollgas' }, { id: 'vollgas-back', side: 'back', at: -8, w: 1.1, h: 2.1, kind: 'plain', name: 'Back door' }], windows: [...win('front', [-9, -6, 6, 9], 2, 1.7, 0.9), ...win('left', [3.5, -1], 1.8, 1.5, 1), ...win('right', [3.5], 1.8, 1.5, 1)] },
  // ---- Sternberg Palace: hall, service wing behind a staff door, and the corridor on the second floor with suite 214 ----
  { id: 'palace', name: 'Sternberg Palace', kind: 'lobby', landmark: 'palace', w: 26, d: 21.5, h: 6, floor: 0.45, u: 0, v: 0, doors: [{ id: 'palace-door', side: 'front', at: 0, w: 2.8, h: 3, kind: 'grand', name: 'Sternberg Palace' }, { id: 'palace-staff', side: 'right', at: -6, w: 1, h: 2.1, kind: 'plain', name: 'Staff only', to: 'palaceback' }, { id: 'palace-lift', side: 'back', at: 6, w: 1.3, h: 2.3, kind: 'lift', name: 'Lift to the second floor', to: 'suite' }], windows: win('front', [-10.5, -7, 7, 10.5], 1.9, 3.4, 0.8) },
  { id: 'palaceback', name: 'Staff corridor', kind: 'service', landmark: 'palace', w: 21, d: 21.5, h: 3.3, floor: 0.45, u: -23.85, v: 0, doors: [{ id: 'palaceback-door', side: 'back', at: -6, w: 1.1, h: 2.1, kind: 'plain', name: 'Ski room' }, { id: 'palaceback-stairs', side: 'back', at: 6, w: 1.1, h: 2.1, kind: 'stairs', name: 'Service stairs', to: 'suite' }], windows: win('front', [-7, 0, 7], 1.4, 1.5, 1.1) },
  { id: 'suite', name: 'Second floor', kind: 'suite', landmark: 'palace', w: 24, d: 21.5, h: 3.1, floor: 10.35, u: 14, v: 0, doors: [{ id: 'suite-lift', side: 'back', at: -8, w: 1.3, h: 2.3, kind: 'lift', name: 'Lift to the hall', to: 'palace' }, { id: 'suite-stairs', side: 'right', at: -9, w: 1.1, h: 2.1, kind: 'stairs', name: 'Service stairs', to: 'palaceback' }, { id: 'suite-balcony', side: 'front', at: 5, w: 1.8, h: 2.3, kind: 'glass', name: 'Balcony' }], windows: win('front', [-9.5, -5, 9.5], 1.5, 1.9, 0.6), balcony: { side: 'front', at: 5, w: 6, d: 1.7 } },
  // ---- Bank Edelweiss: hall, counters, manager's office and vault on one floor ----
  { id: 'bank', name: 'Bank Edelweiss', kind: 'bank', landmark: 'bank', w: 22.8, d: 14.8, h: 5.4, floor: 0.6, u: 0, v: 0, doors: [{ id: 'bank-door', side: 'front', at: 0, w: 2, h: 2.8, kind: 'grand', name: 'Bank Edelweiss' }, { id: 'bank-back', side: 'back', at: -9.6, w: 1.1, h: 2.1, kind: 'steel', name: 'Yard door', locked: true }], windows: win('front', [-9, -5, 5, 9], 1.5, 2.9, 1.1) },
  // ---- Garage Bieri ----
  { id: 'garage', name: 'Garage Bieri', kind: 'garage', landmark: 'garage', w: 25, d: 14, h: 5, floor: 0.08, u: 0, v: 0, doors: [{ id: 'garage-gate', side: 'front', at: 5, w: 5.4, h: 4, kind: 'gate', name: 'Garage Bieri' }, { id: 'garage-door', side: 'front', at: -6, w: 1.1, h: 2.1, kind: 'plain', name: 'Garage Bieri' }], windows: [...win('front', [-9.5], 3, 1.6, 1.1), ...win('left', [0], 3, 1.4, 1.8)] },
  // ---- the safe house above the village ----
  { id: 'chalet', name: 'Safe house', kind: 'safehouse', landmark: 'chalet', w: 12.1, d: 10.1, h: 2.8, floor: 0.4, u: 0, v: 0, doors: [{ id: 'chalet-door', side: 'front', at: -3.6, w: 1.1, h: 2.1, kind: 'wood', name: 'Safe house' }], windows: [...win('front', [0.4, 3.6], 2, 1.5, 0.75), ...win('left', [1.5], 1.4, 1.2, 0.9), ...win('right', [-1], 1.2, 1.1, 1)] },
  // ---- huts and mountain restaurants ----
  hut('hutte', 17, 11), hut('paradiso', 21, 12, { h: 3.1 }), hut('trutz', 17, 11), hut('glunahut', 15, 10), hut('corviglia', 28, 14, { h: 3.6, v: 3.2 }), hut('marguns', 24, 13, { h: 3.4, v: 2.8 }), hut('pizNair', 20, 11, { h: 3.2, v: 2.2 }),
  // ---- receptions ----
  { id: 'police', name: 'Police station', kind: 'office', landmark: 'police', w: 14, d: 9, h: 3.3, floor: 0.3, u: 0, v: 2.6, doors: [{ id: 'police-door', side: 'front', at: 0, w: 1.6, h: 2.3, kind: 'glass', name: 'Police station' }], windows: win('front', [-5, 5], 1.8, 1.5, 1) },
  { id: 'clinic', name: 'Klinik Gips', kind: 'office', landmark: 'clinic', w: 16, d: 9.5, h: 3.3, floor: 0.2, u: 0, v: 3.8, doors: [{ id: 'clinic-door', side: 'front', at: 0, w: 2, h: 2.4, kind: 'glass', name: 'Klinik Gips' }], windows: win('front', [-5.6, 5.6], 2.6, 1.8, 0.8) },
  // ---- shops in the village ----
  shop('sport', 'Skisport Sturz', 'lot137', 'ski'), shop('fashion', 'Pelz & Prunk', 'lot127', 'clothes'), shop('watches', 'Uhren Ticker', 'lot132', 'watches'), shop('jeweller', 'Juwelier Karat', 'lot130', 'jewels'), shop('kiosk', 'Kiosk Grüezi', 'lot142', 'kiosk', { w: 9 }), shop('bakery', 'Bäckerei Gipfeli', 'lot141', 'bakery', { w: 10 }), shop('pharmacy', 'Apotheke Vital', 'lot144', 'pharmacy', { w: 10 }), shop('cafe', 'Kaffi Klatsch', 'lot128', 'cafe'), shop('gallery', 'Galerie Leer', 'lot133', 'art'), shop('wine', 'Weinhandlung Zapfen', 'lot143', 'wine', { w: 9 }),
  shop('fondue', 'Fondue Express', 'lot7', 'fondue', { w: 10 }), shop('sport2', 'Skisport Sturz', 'lot270', 'ski', { w: 10 }), shop('kiosk2', 'Kiosk Grüezi', 'lot56', 'kiosk', { w: 9 }),
];
/** Room plans that belong to a landmark or lot id. */
export const plansOf = (id) => PLAN.filter((p) => p.landmark === id || p.lot === id);
/** Building coordinates to the world. host = landmark or lot with x, z, y, rot. */
export const toWorld = (host, u, v, y = 0) => { const c = Math.cos(host.rot), s = Math.sin(host.rot); return { x: host.x + u * c + v * s, y: host.y + y, z: host.z - u * s + v * c, rot: host.rot }; };
export const hostOf = (p) => (p.landmark ? landmark[p.landmark] : lot[p.lot]);
const YAW = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
/** Middle of an opening in building coordinates: { u, v, yaw } with yaw pointing out of the room (add host.rot for the world). */
export const opening = (p, o) => (o.side === 'front' ? { u: p.u + o.at, v: p.v + p.d / 2, yaw: YAW.front } : o.side === 'back' ? { u: p.u + o.at, v: p.v - p.d / 2, yaw: YAW.back } : o.side === 'left' ? { u: p.u + p.w / 2, v: p.v + o.at, yaw: YAW.left } : { u: p.u - p.w / 2, v: p.v + o.at, yaw: YAW.right });
/** G.town.rooms: the plan in world coordinates. x, y, z = middle of the floor. Call after World.load(). */
export function buildRooms() {
  const out = {}; for (const p of PLAN) { const h = hostOf(p); if (!h) { console.warn('room without a house', p.id); continue; } const c = toWorld(h, p.u, p.v, p.floor); out[p.id] = { ...p, plan: p, host: h, x: c.x, y: c.y, z: c.z, rot: h.rot, anchors: {}, doorList: p.doors.map((d) => { const q = opening(p, d), w = toWorld(h, q.u, q.v, p.floor); return { ...d, room: p.id, landmark: p.landmark || p.lot, x: w.x, y: w.y, z: w.z, rot: h.rot + q.yaw }; }) }; } return out;
}
