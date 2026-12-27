// Getting somewhere without skiing there: a taxi in the valley, Flurin and his helicopter for the summits.
import { G } from '../core/G.js';
import { landmark, pisteById } from '../world/layout.js';

const door = (id, d = 7) => () => { const l = landmark[id]; return { x: l.x + Math.sin(l.rot) * (l.d / 2 + d), z: l.z + Math.cos(l.rot) * (l.d / 2 + d), yaw: l.rot }; }, top = (id, s = 30) => () => { const a = pisteById[id].path.at(s, {}); return { x: a.x, z: a.z, yaw: Math.atan2(a.tx, a.tz), ski: true }; };
/** Where a taxi goes. */
export const STOPS = [['chalet', 'Safe house', 'home'], ['vollgas', 'Bar Vollgas', 'bar'], ['palace', 'Sternberg Palace', 'bag'], ['funibase', 'Funicular', 'lift'], ['garage', 'Garage Bieri', 'garage'], ['fair', 'Funfair', 'star'], ['whiteturf', 'The frozen lake', 'race'], ['signalbase', 'Signal cable car', 'lift'], ['suvrettahouse', 'Suvretta Castle', 'bag'], ['celbase', 'Celerina gondola', 'lift']].map(([id, name, icon]) => ({ id, name, icon, how: 'taxi', at: door(id, id === 'whiteturf' ? 12 : 8) }));
/** Where the helicopter puts you down, skis on. */
export const SUMMITS = [['nair', 'Piz Nair'], ['suvretta', 'Val Suvretta'], ['grischa', 'Fuorcla Grischa'], ['trais', 'Trais Fluors']].map(([id, name]) => ({ id: 'top-' + id, name, icon: 'piste', how: 'heli', at: top(id) }));
export const byId = Object.fromEntries([...STOPS, ...SUMMITS].map((s) => [s.id, s]));
export const fare = (s) => { if (s.how === 'heli') return 400; const p = G.player, q = s.at(); return Math.round(8 + Math.hypot(q.x - p.x, q.z - p.z) * 0.014); };
/** A short reason why not, or null. */
export function blocked() { const p = G.player; if (G.missions?.active) return 'Not during a mission'; if (G.activities?.active) return 'Finish this first'; if (G.police?.level) return 'Not with the police behind you'; if (G.fate?.busy || G.leads?.busy || !p.able || p.mode === 'lift' || p.mode === 'scene' || busy) return 'Not right now'; if (G.inside) return 'Go outside first'; return null; }
let busy = false; const real = (s) => new Promise((r) => setTimeout(r, s * 1000));
export async function travel(s) {
  if (blocked() || !G.economy.spend(fare(s), s.how === 'heli' ? 'Flurin' : 'Taxi Murmel')) return false; busy = true; const p = G.player, q = s.at(), d = Math.hypot(q.x - p.x, q.z - p.z); G.audio?.play?.(s.how === 'heli' ? 'heli_loop' : 'car_door', { vol: 0.4 }); await G.fade(1, 0.7); try {
    if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); if (p.mode === 'sit') p.stand?.(); p.mode = 'foot'; p.place(q.x, G.world.topAt(q.x, q.z), q.z, q.yaw); p.foot.reset(q.x, q.z, q.yaw, G.world.topAt(q.x, q.z)); if (q.ski) p.toSkis(true); p._gear(); const n = G.leads?.partner; if (n && !n.removed) n.place(q.x + Math.cos(q.yaw) * 2, G.world.topAt(q.x, q.z), q.z - Math.sin(q.yaw) * 2, q.yaw);
    G.tod += (s.how === 'heli' ? 0.15 : 0.08) + d / 24000; if (G.tod >= 24) { G.tod -= 24; G.day++; G.events.emit('day', { day: G.day }); } G.cam.yaw = q.yaw; G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); G.events.emit('travel', { to: s.id, how: s.how }); await real(0.7);
  } finally { await G.fade(0, 0.9); busy = false; } return true;
}

/** Free fast travel to any point on the map, with the same landing as in creative mode. */
export async function warp(x, z) { const C = await hands(); if (!G.creative && blocked()) return false; return C.go(C.spot(x, z)); }

/** The helping hands of creative mode, also for the normal game: they place people and vehicles where there is room. */
let own = null;
async function hands() { if (G.creative) return G.creative; if (!own) { const { Creative } = await import('./creative.js'); own = Object.assign(Object.create(Creative.prototype), { cars: [], going: false }); } return own; }
/** What Bieri brings when you call: id, name, icon, francs. */
export const RIDES = [['snowmobile', 'Snowmobile', 'piste', 90], ['kombi', 'Small car', 'car', 60], ['klotz', 'Off-roader', 'car', 140], ['corsa', 'Sports car', 'car', 320], ['talbus', 'Bus', 'car', 180], ['groomer', 'Snow groomer', 'garage', 220], ['sleigh', 'Horse sleigh', 'car', 80], ['heli', 'Helicopter', 'heli', 750]];
export async function bring(id) { const r = RIDES.find((q) => q[0] === id), no = blocked(); if (!r || no) { G.hud?.note?.(no || 'Not now', { tone: 'bad' }); return false; } const C = await hands(); if (!G.economy.spend(r[3], r[1])) { G.hud?.note?.('Not enough money', { tone: 'bad' }); return false; } return !!C.car(id); }
