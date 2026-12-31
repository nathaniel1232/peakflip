// The place itself: the sea by distance and by shore, harbour, gulls, wind in leaves, birds, church and school bells, people outside the cafés, thunder, tyres under your own car, the world under water.
import { G } from '../core/G.js';
import { landmark, CITY } from '../world/layout.js';
import { SURF } from '../world/heightfield.js';

const R1 = Math.random, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, hyp = Math.hypot;
/** How full the tables outside are: some at eleven, all when the sun is low, the last ones leave after midnight. */
const full = (h) => (0.25 * sm(9, 11, h) + 0.35 * sm(11, 13, h) + 0.4 * sm(16, 20, h)) * (1 - 0.85 * sm(22.5, 24, h)) + 0.35 * (1 - sm(0.5, 2.5, h));
const RING = [5, 11, 20, 34, 54, 82, 120, 175, 250], DIR = Array.from({ length: 16 }, (_, i) => [Math.sin(i * Math.PI / 8), Math.cos(i * Math.PI / 8)]), LOOSE = new Set([SURF.GRASS, SURF.GRAVEL, SURF.SAND, SURF.FOREST, SURF.TURF]), HARD = new Set([SURF.WOOD, SURF.PAVE, SURF.ROAD, SURF.ROCK, SURF.METAL]);
const BELL = [8.25, 9.75, 10, 11.5, 12.1, 13.6, 13.75, 15.25], FERRY = [8, 14.5, 20.25], OPEN = new Set(['cafe', 'restaurant', 'bar', 'fastfood', 'kiosk']);

export class Ambience {
  constructor(A) { this.A = A; this.hour = -1; this.was = -1; this.bird = 4; this.gull = 3; this.dog = 25; this.boat = 12; this.wood = 6; this.bolt = 9; this.t = 0; this.slot = 0; this.near = null; this.cafe = null; this.hold = {}; this.shore = { d: 1e9, x: 0, y: 0, z: 0, open: 0, beach: 0, sea: false }; this.scan = null; this.i = 0; }
  _loop(k, name, o) { const L = this.hold[k] || (this.hold[k] = this.A.loop(name, { vol: 0 })); L.set(o); }

  /** One direction per step: how far it is to where land and water meet. After sixteen steps the nearest one counts. */
  _probe(E) {
    const W = G.world; if (!W?.waterAt) return; if (!this.i) { const w = W.waterAt(E.x, E.z); this.scan = { d: 1e9, x: 0, y: 0, z: 0, wet: 0, sea: w > -1e8 && E.y > w - 6 && E.y < w + 200 && W.baseAt(E.x, E.z) < w }; } const S = this.scan, [dx, dz] = DIR[this.i]; let last = 0; for (let k = 0; k < RING.length; k++) { const r = RING[k], x = E.x + dx * r, z = E.z + dz * r, w = W.waterAt(x, z), on = w > -1e8 && W.baseAt(x, z) < w; if (k >= 5 && on) S.wet++; if (r < S.d && on !== S.sea) { const m = (last + r) / 2; S.d = m; S.x = E.x + dx * m; S.z = E.z + dz * m; S.y = w > -1e8 ? w : 0; } last = r; }
    this.i = (this.i + 1) % DIR.length; if (this.i) return; const q = this.shore; q.sea = S.sea; q.d = S.d; q.open = S.wet / (DIR.length * 4); if (S.d < 1e8) { q.x = S.x; q.y = S.y; q.z = S.z; const s = W.groundAt?.(S.x, S.z, S.y + 1)?.surface; q.beach = s === SURF.SAND || s === SURF.GRAVEL ? 1 : HARD.has(s) ? 0.12 : 0.35; }
  }
  _far(name, d, up, o) { const E = this.A.ear, a = R1() * 6.283; return this.A.play(name, { x: E.x + Math.sin(a) * d, y: E.y + up, z: E.z + Math.cos(a) * d, ...o }); }
  /** Something at the water: near the shore if there is one, else anywhere. */
  _water(name, spread, up, o) { const q = this.shore; return this.A.play(name, { x: q.x + (R1() - 0.5) * spread, y: q.y + up, z: q.z + (R1() - 0.5) * spread, ...o }); }

  update(dt) {
    const p = G.player, A = this.A; if (!p || !G.world) return; this._own(p, dt); this.t -= dt; if (this.t > 0) return; const q = 0.1 - this.t; this.t = 0.1; const E = A.ear; this._probe(E); if (++this.slot % 2) return; this._place(E, p, q * 2);
  }

  /** What you do yourself: tyres on the road, wind on a bike, in a boat and in free fall. */
  _own(p, dt) {
    const v = p.mode === 'ride' ? p.vehicle : null, sp = v ? Math.abs(v.speed ?? hyp(v.vx || 0, v.vz || 0)) : 0, T = v?.type, wheels = v && (T === 'car' || T === 'bike') && !v.dead, s = wheels ? v.ground ?? v.surface ?? SURF.ROAD : 0, touch = wheels && (v.contacts ?? 1) > 0, loose = LOOSE.has(s), small = T === 'bike' ? 0.45 : 1, o = this.o || (this.o = { x: 0, y: 0, z: 0, vol: 0, rate: 1 });
    this.roll = (this.roll || 0) + ((touch ? sat(sp / 32) : 0) - (this.roll || 0)) * Math.min(1, dt * 9); if (v) { o.x = v.x; o.y = v.y; o.z = v.z; } o.rate = 0.7 + sp * 0.022; o.vol = loose ? 0 : this.roll ** 0.8 * 0.55 * small * (1 + 0.5 * (G.weather?.wet || 0)); if (this.roll > 0.003 || this.hold.roll) this._loop('roll', 'tyre_roll', o); o.vol = loose ? this.roll ** 0.6 * 0.8 * small * (s === SURF.GRAVEL ? 1 : 0.5) : 0; if (o.vol || this.hold.loose) this._loop('loose', 'tyre_gravel', o);
    const pedal = v && (v.kind === 'bike') && sp > 0.5; if (pedal || this.hold.chain) { o.vol = pedal ? 0.5 : 0; o.rate = 0.5 + sp * 0.11; this._loop('chain', 'bike_chain', o); }
    const air = v ? (T === 'boat' || T === 'bike' ? sp : T === 'heli' ? sp * 0.6 : sp * 0.35) : p.mode === 'fly' || p.fly ? hyp(p.vx || 0, p.vy || 0, p.vz || 0) * 0.5 : Math.max(0, -(p.vy || 0) - 4) * 1.6; this.air = (this.air || 0) + (sat((air - 5) / 34) - (this.air || 0)) * Math.min(1, dt * 4); if (this.air > 0.01 || this.hold.air) this._loop('air', 'wind_high', { vol: this.air * 0.62, rate: 0.75 + this.air * 0.5 });
  }

  _place(E, p, q) {
    const A = this.A, h = G.tod, W = G.weather?.v || {}, wind = G.weather?.speed ?? W.wind ?? 3, out = G.inside ? 0 : 1, day = sm(4.2, 6, h) * (1 - sm(21, 22.8, h)), S = this.shore, c = landmark.torvet || { x: 0, z: 0 }, dc = hyp(E.x - c.x, E.z - c.z), low = 1 - sm(25, 140, E.y - (G.world.baseAt(E.x, E.z) || 0)), town = Math.max(1 - sm(450, 1500, dc), 0.4 * (1 - sm(1500, 4500, dc))) * low, awake = 0.3 + 0.7 * sm(5.5, 8, h) * (1 - 0.7 * sm(21.5, 24.5, h)), wood = sat((G.world.forestAt?.(E.x, E.z) ?? 0) * 1.4), film = G.cam?.shot && !G.titled;
    const sunk = A.sunk; this._loop('sunk', 'underwater', { vol: sunk ? 0.95 : 0 });
    // the sea: every shore has its own voice, and a storm gives all of them a louder one
    const blow = sat((wind - 1.5) / 13), rough = sat(0.25 + 0.75 * blow + 0.4 * S.open), at = S.sea && S.d > 60 ? { x: E.x, y: 0, z: E.z } : S; const on = S.d < 1e8 || S.sea ? 1 : 0; this._loop('surf', 'sea_shore', { x: at.x, y: at.y, z: at.z, p1: S.beach * (0.45 + 0.55 * rough) + 0.3 * blow, rate: 0.9 + 0.2 * blow, vol: on * (0.3 + 0.55 * rough) * (0.35 + 0.65 * S.open + 0.2 * S.beach) }); this._loop('quay', 'sea_quay', { x: at.x, y: at.y, z: at.z, rate: 0.92 + 0.2 * blow, vol: on * (1 - 0.7 * S.beach) * (0.55 + 0.4 * blow) });
    const F = landmark.ferry; if (F) this._loop('port', 'amb_harbour', { x: F.x, y: 3, z: F.z, vol: 0.75 * (0.4 + 0.6 * awake) });
    // leaves, birds of the morning, crickets of the night, cars two streets away, the quiet of a room
    this._loop('trees', 'trees_loop', { vol: sat((0.12 + 0.88 * wood) * (0.1 + 0.9 * blow) * 0.9 + wood * 0.06) * (1 - 0.6 * town * (1 - wood)), rate: 0.88 + 0.25 * blow, p1: sat(0.35 + wood * 0.4) }); const early = Math.max(sm(3, 4.2, h) * (1 - sm(7.5, 10, h)), 0.5 * sm(19, 20.5, h) * (1 - sm(21.8, 23, h))), dry = 1 - sat((W.rain || 0) * 1.6); this._loop('dawn', 'birds_loop', { vol: early * dry * (0.3 + 0.7 * wood) * (1 - 0.55 * town) * (S.sea ? 0.15 : 1) * low * 0.9 }); this._loop('dark', 'night_loop', { vol: (1 - day) * dry * (1 - 0.7 * town) * (S.sea ? 0 : 1) * low * (0.4 + 0.6 * wood) * 0.8 }); this._loop('town', 'amb_town', { vol: town * awake * 0.95 }); const r = out ? null : G.rooms?.room; this._loop('room', 'amb_room', { vol: out ? 0 : 0.6 }); const cold = r && (r.sells === 'grocery' || r.sells === 'kiosk' || r.sells === 'cafe' || r.kind === 'bar'); this._loop('fridge', 'fridge_loop', { x: r?.x || 0, y: (r?.y || 0) + 1, z: r?.z || 0, vol: cold ? 0.8 : 0 });
    this._people(E, h, W, r, out);
    this._bells(E, h, F); if (film) return;
    // gulls own the coast
    const sea = S.sea ? 1 : 1 - sm(60, 420, S.d); if ((this.gull -= q) <= 0) { this.gull = (3 + R1() * 11) / (0.25 + sea * (0.4 + 0.6 * day)); if (out && !sunk && sea > 0.02 && (day > 0.3 || R1() < 0.2)) this._far(R1() < 0.28 && h < 11 ? 'gulls' : 'gull', 14 + R1() * 60, 9 + R1() * 16, { vol: 0.55 + 0.4 * sea, rate: 0.92 + R1() * 0.18 }); }
    if ((this.bird -= q) <= 0) { this.bird = 4 + R1() * 12; if (out && !sunk && !S.sea && day > 0.5 && dry > 0.5 && (wood > 0.12 || R1() < 0.4)) this._far('birds', 10 + R1() * 26, 4 + R1() * 6, { vol: 0.4 + 0.45 * wood, rate: 0.9 + R1() * 0.25 }); }
    if ((this.dog -= q) <= 0) { this.dog = 35 + R1() * 90; if (out && !sunk && !S.sea && dc < 9000 && wood < 0.7 && h > 6 && h < 23) { const a = R1() * 6.283, d = 60 + R1() * 90, n = 1 + Math.floor(R1() * 3), k = 0.9 + R1() * 0.3; for (let i = 0; i < n; i++) G.after?.(i * (0.42 + R1() * 0.2), () => A.play('dog_bark', { x: E.x + Math.sin(a) * d, y: E.y, z: E.z + Math.cos(a) * d, vol: 0.9, rate: k })); } }
    // ropes, masts and a buoy that never sleeps; far away somebody leaves
    if ((this.wood -= q) <= 0) { this.wood = (3 + R1() * 8) / (0.5 + blow * 1.6); if (out && !sunk && S.d < 45 && S.beach < 0.3) this._water(R1() < 0.55 ? 'mast' : 'creak', 14, 1 + R1() * 3, { vol: 0.35 + 0.5 * blow, rate: 0.9 + R1() * 0.2 }); else if (out && S.sea && S.open > 0.55 && R1() < 0.4) this._far('buoy', 50 + R1() * 60, -2, { vol: 0.8 }); }
    if ((this.boat -= q) <= 0) { this.boat = 50 + R1() * 130; if (out && sea > 0.05 && h > 6 && h < 23) this._far('boat_horn', 260 + R1() * 300, 2, { vol: 0.8, rate: 0.9 + R1() * 0.25 }); }
    if ((this.bolt -= q) <= 0) { this.bolt = 9 + R1() * 26; if ((W.rain || 0) > 0.8 && wind > 9) { const d = 300 + R1() * 1500; G.events.emit('lightning', { d }); G.after?.(d / 340, () => A.play('thunder', { vol: sat(1.15 - d / 2200), rate: 1.05 - d / 9000 })); } }
  }

  /** Talking and laughing at the tables outside, and in rooms with people in them. */
  _people(E, h, W, r, out) {
    if (r) { const n = G.ai?.crowd?.room?.(r.id)?.length ?? r.people?.length ?? 0, k = r.kind === 'bar' ? 0.8 : r.kind === 'shop' ? (r.sells === 'cafe' ? 0.5 : 0.25) : r.kind === 'lobby' ? 0.3 : r.kind === 'school' ? 0.35 : 0, base = r.kind === 'bar' && (h > 17 || h < 2.5) ? 0.4 : 0; this._loop('crowd', 'crowd_loop', { x: r.x, y: r.y + 1.6, z: r.z, vol: k * Math.max(base, sat(n / 7)) }); return; }
    if ((this.look = (this.look || 0) - 1) <= 0) { this.look = 6; const L = this.tables || (CITY.places.length ? this.tables = CITY.places.filter((q) => OPEN.has(CITY.kinds[q[1]])) : []); let best = 60, at = null, n = 0; for (const q of L) { const d = hyp(q[2] - E.x, q[3] - E.z); if (d < 60) n++; if (d < best) { best = d; at = q; } } this.cafe = at; this.many = n; const y = at ? G.world.baseAt(at[2], at[3]) : 0; if (at) this.cafeY = y; }
    const at = this.cafe; this._loop('crowd', 'crowd_loop', at && out ? { x: at[2], y: (this.cafeY || 0) + 1.4, z: at[3], vol: sat(0.2 + 0.13 * (this.many || 0)) * 0.75 * full(h) * (1 - 0.85 * sat((W.rain || 0) * 2)) } : { vol: 0 });
  }

  /** The cathedral strikes the hour, KKG rings for its lessons, the ferry says goodbye to everybody. */
  _bells(E, h, F) {
    const A = this.A, was = this.was, H = Math.floor(h), jump = was < 0 || Math.abs(h - was) > 0.2; this.was = h; const first = this.hour < 0 || jump && H !== this.hour; if (H !== this.hour) { this.hour = H; const c = landmark.domkirke; if (c && !first && !G.titled && hyp(c.x - E.x, c.z - E.z) < 2200) { const n = ((H + 11) % 12) + 1, y = (G.world.baseAt(c.x, c.z) || 0) + 45; for (let i = 0; i < n; i++) G.after?.(i * 2.2, () => A.play('church_bell', { x: c.x, y, z: c.z, vol: 1 })); } } if (jump || G.titled) return;
    const over = (t) => was < t && h >= t, k = landmark.kkg; if (k && (G.day || 1) % 7 < 5 && hyp(k.x - E.x, k.z - E.z) < 320 && BELL.some(over)) A.play('school_bell', { x: k.x, y: (G.world.baseAt(k.x, k.z) || 0) + 6, z: k.z, vol: 0.9 }); if (F && FERRY.some(over)) A.play('ferry_horn', { x: F.x, y: 18, z: F.z, vol: 1.3 });
  }
}
