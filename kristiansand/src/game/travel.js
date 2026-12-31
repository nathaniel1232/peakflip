// Getting somewhere without driving there: a taxi from anywhere, a bus from a stop (src/ui/buses.js), and bring() for everybody who has to move the player far.
import { G } from '../core/G.js';
import { front, landmark, districtAt } from '../world/layout.js';
import { nearestRoad } from '../world/roads.js';

/** Where the taxi drivers go without being told the way. */
export const STOPS = [['home', 'Gudruns hus', 'home'], ['torvet', 'Torvet', 'town'], ['brottsjo', 'Bar Brottsjø', 'bar'], ['fishquay', 'Fiskebrygga', 'fish'], ['bystranda', 'Bystranda', 'swim'], ['kilden', 'Kilden', 'stage'], ['klut', 'Klut Bil og Båt', 'garage'], ['boats', 'Dønning Båtutleie', 'boat'], ['kkg', 'KKG', 'school'], ['justvikbanen', 'Justvikbanen', 'ball'], ['stadium', 'Stadion', 'ball'], ['ravnedalen', 'Ravnedalen', 'tree'], ['zoo', 'Dyreparken', 'paw'], ['mall', 'Sørlandssenteret', 'shop'], ['airport', 'Kjevik', 'plane'], ['hamresanden', 'Hamresanden', 'swim'], ['flekkeroy', 'Flekkerøy', 'church'], ['cannon', 'Møvik fort', 'fort']].map(([id, name, icon]) => ({ id, name, icon, how: 'taxi', at: () => front(id, 1) }));
export const byId = Object.fromEntries(STOPS.map((s) => [s.id, s]));
const SAID = ['That is you. Mind the gulls.', 'No tip needed. A tip is never needed. But still.', 'I took the scenic way. They are all scenic.', 'You never saw me and I never saw the bag.', 'My cousin lives here. He is never home.', 'If anybody asks, you were very quiet.', 'Good luck with whatever this is.', 'Traffic was terrible. There were two other cars.'];
/** What the taxi costs to a place { x, z }. */
export const fareTo = (q) => { const p = G.player, night = G.tod < 6 || G.tod > 22 ? 1.3 : 1; return Math.round((80 + Math.hypot(q.x - p.x, q.z - p.z) * 0.028) * night); };
export const fare = (s) => fareTo(s.at());
let busy = false; const real = (s) => new Promise((r) => setTimeout(r, s * 1000));
/** A short reason why not, or null. */
export function blocked() { const p = G.player; if (G.missions?.active) return 'Not during a mission'; if (G.activities?.active) return 'Finish this first'; if (G.police?.level) return 'Not with the police behind you'; if (G.fate?.busy || G.leads?.busy || !p.able || p.mode === 'scene' || busy) return 'Not right now'; if (G.inside) return 'Go outside first'; if (p.foot?.swim && p.mode === 'foot') return 'You are in the water'; return null; }
/** Moves the clock on by some hours. */
export function later(h) { G.tod += h; while (G.tod >= 24) { G.tod -= 24; G.day++; G.events.emit('day', { day: G.day }); } }
/**
 * Puts the player somewhere far away: loads the streets there first. Used by taxis, waking up, missions and creative mode. The picture should be black meanwhile.
 * q: { x, z, yaw, y }. Without y the player stands on whatever is there at ground level, never on a roof.
 */
export async function bring(q, who = G.player) {
  const p = who, W = G.world; if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); if (p.mode === 'sit') p.stand?.(); p.mode = 'foot'; const put = () => { const y = q.y ?? W.topAt(q.x, q.z, W.baseAt(q.x, q.z) + 1); p.place(q.x, y, q.z, q.yaw || 0); p.foot.reset(q.x, q.z, q.yaw || 0, y); };
  put(); G.camera.position.set(q.x, (q.y ?? W.baseAt(q.x, q.z)) + 3, q.z); try { await Promise.race([G.city.ready(q.x, q.z, 220), real(25)]); } catch (e) { console.warn('bring', e); } put(); p._gear?.(); // a slow connection must not keep the picture black for ever
  const n = G.leads?.partner; if (p.isPlayer && n && !n.removed) { const x = q.x + Math.cos(q.yaw || 0) * 1.6, z = q.z - Math.sin(q.yaw || 0) * 1.6; n.place(x, W.topAt(x, z, p.y + 1), z, q.yaw || 0); } G.cam.yaw = q.yaw || 0; G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.();
}
/** The nearest open water deep enough for a boat: { x, z, y, yaw } or null. */
export function waterNear(x, z, deep = 1.3, max = 520) { const W = G.world; for (let r = 4; r < max; r += r < 60 ? 5 : 14) { const n = Math.max(10, Math.round(r / 5)); for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (Math.abs(px) > 8100 || Math.abs(pz) > 8100 || W.depthAt(px, pz) < deep) continue; if ([0, 1.57, 3.14, 4.71].every((b) => W.depthAt(px + Math.sin(b) * 6, pz + Math.cos(b) * 6) > deep * 0.7)) return { x: px, z: pz, y: W.waterAt(px, pz), yaw: a }; } } return null; }
/** Where a car lets you out for a place: at the kerb of the nearest street, looking at the place. */
export function kerb(q) { if (q.id && (landmark[q.id])) return front(q.id, 1); const r = nearestRoad(q.x, q.z, 260, (e) => e.car && !(e.flag & 12)) || nearestRoad(q.x, q.z, 700, (e) => e.car); if (!r) return { x: q.x, z: q.z, yaw: 0 }; const d = Math.hypot(q.x - r.x, q.z - r.z), s = Math.sign(r.side) || 1, off = Math.min(d, (r.edge?.w || 6) / 2 + 0.9), nx = -r.tz * s, nz = r.tx * s; const a = { x: r.x + nx * off, z: r.z + nz * off }, b = { x: r.x - nx * off, z: r.z - nz * off }, w = Math.hypot(a.x - q.x, a.z - q.z) <= Math.hypot(b.x - q.x, b.z - q.z) ? a : b; return { ...w, yaw: d > 2 ? Math.atan2(q.x - w.x, q.z - w.z) : Math.atan2(r.tx, r.tz) }; }
/** Black picture, new place, some time later. Shared by taxi and bus. */
export async function ride(to, { how, id = 'spot', cost = 0, why = '', hours = 0.1, sound = 'car_door', said = null }) {
  if (blocked() || (cost && !G.economy?.spend?.(cost, why))) return false; busy = true; G.audio?.play?.(sound, { vol: 0.4 }); await G.fade(1, 0.7);
  try { await bring(to); later(hours); G.weather?.snap?.(); G.events.emit('travel', { to: id, how }); await real(0.4); } finally { busy = false; await G.fade(0, 0.9); } if (said) G.hud?.subtitle?.(said[0], said[1], 3.4); return true;
}
/** Taxi to any place { x, z, name?, id? }. */
export const taxiTo = (q) => { const p = G.player, d = Math.hypot(q.x - p.x, q.z - p.z); return ride(kerb(q), { how: 'taxi', id: q.id || districtAt(q.x, q.z)?.n || 'spot', cost: fareTo(q), why: 'Taxi Sør', hours: 0.06 + d / 60000, said: ['Taxi driver', SAID[Math.floor(Math.random() * SAID.length)]] }); };
/** Taxi to one of the STOPS. */
export const travel = (s) => taxiTo({ ...s.at(), id: s.id });
