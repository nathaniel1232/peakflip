// Races: a street race round Kvadraturen, a boat race round Odderøya and a bicycle against the clock in Baneheia. All three use the same few parts: a line, gates, rivals, a clock.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Kit } from '../../core/kit.js';
import { route } from '../../world/roads.js';
import { hud, Stop, ground } from '../director.js';
import { Runner, Track, spline, road, hold, put } from '../chase.js';
import { Buoy, Thing } from '../story/props-b.js';
import { COURSE } from '../story/m05-race.js';
import { RING, TRAIL } from './spots.js';

const hyp = Math.hypot, sin = Math.sin, cos = Math.cos, R = Math.random;
export const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const NAMES = ['Terje Takst', 'Solveig Splitt', 'Kai Kobling', 'Aud Ankerdal', 'Leif Lakris', 'Mette Mudder'], ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth'], MEDAL = ['', 'Bronze', 'Silver', 'Gold'];

/** Two cloth flags on thin poles, one on each side of the line. The last pair is black and white. */
class Flags extends Thing {
  constructor(d, q, w, last) { super(d, q.x, q.y, q.z, q.yaw); const k = new Kit(); for (const e of [-1, 1]) { const x = e * w; k.cyl(0.02, 0.026, 2.6, { x, y: 1.3, color: 0xd6d9dc, mat: 'metal', n: 7 }).cyl(0.2, 0.24, 0.07, { x, y: 0.035, color: 0x23272b, mat: 'dull', n: 14 }); if (last) for (let i = 0; i < 12; i++) k.box(0.17, 0.3, 0.012, { x: x + e * (0.1 + (i % 2) * 0.17), y: 0.95 + (i >> 1) * 0.3, color: ((i % 2) + (i >> 1)) % 2 ? 0x15181b : 0xf3f1ea, mat: 'cloth', r: 0 }); else k.slab([[0, 0], [0.42 * e, 0.25], [0.46 * e, 1.35], [0, 1.55]], 0.012, { x, y: 1.0, color: 0xe2571c, mat: 'cloth', bevel: 0 }); } this.group.add(k.build()); }
}
/** Three, two, one. Nothing moves until then. */
async function start(d, cars) {
  const p = d.p, on = () => { G.input.enabled = true; }; d.offs.push(on); G.input.enabled = false; const off = d.every(() => { for (const v of cars) { if (!v.in) continue; hold(v); v.engineOn = true; } }); // brake alone would drive a standing car backwards
  G.cam.yaw = p.vehicle?.yaw ?? p.yaw; G.cam.offYaw = 0; G.cam.cut?.(); await d.clear(0.6); await d.wait(0.5); for (let i = 3; i > 0; i--) { G.audio?.play('ui_note', { vol: 0.7 }); hud().countdown?.(i); await d.wait(0.8); } hud().countdown?.(0); G.audio?.play('ref_whistle', { vol: 0.6 }); off(); on(); for (const v of cars) if (v.in) { v.in.hand = 0; v.in.brake = 0; }
}
const empty = (d) => { const was = G.ai.quiet; G.ai.quiet = true; d.offs.push(() => { G.ai.quiet = was; }); };
/** What the player came in, when it is worth racing. */
const mine = (kind) => { const p = G.player; let b = null, m = 45; for (const v of G.vehicles.list) { const K = v.K; if (v.dead || v.removed || v.lastDriver !== p || v.driver || v.hp < 400) continue; const ok = kind === 'boat' ? K.boat && (K.top || 0) > 9 : kind === 'bike' ? v.kind === 'bike' : !K.boat && !K.air && !K.two && !K.big; const l = hyp(v.x - p.x, v.z - p.z); if (ok && l < m) { m = l; b = v; } } return b; };

/** o: { line: Track, kind, lend, rivals: [[kind, skill, side]], gap: metres between gates, wide, tall, times, prize, entry, laps } */
async function run(d, S, a) {
  const p = d.p, o = a.o, T = o.line(); if (!T) throw new Stop('The road is closed today', 'fail'); if (o.entry && !G.economy.spend(o.entry, a.name)) throw new Stop('', 'abort'); d.law('off'); empty(d); await d.black(0.45);
  const boat = o.kind === 'boat', own = mine(o.kind), place = (s, side) => { const q = T.at(s, side); return { x: q.x, z: q.z, yaw: q.yaw, y: boat ? 0.25 : ground(q.x, q.z, q.y === undefined ? null : q.y + 1.5) }; }, q0 = place(6, o.rivals.length ? -1.6 : 0); d.clearCars(q0.x, q0.z, 16);
  if (hyp(p.x - q0.x, p.z - q0.z) > 90) await d.bring(q0, { hold: true }); let v = own; if (!v) v = boat ? d.boat(o.lend, q0.x, q0.z, q0.yaw) : d.car(o.lend, q0.x, q0.z, q0.yaw, { y: q0.y + 0.2 }); if (!v) throw new Stop('Nothing to drive today', 'fail'); v.owner ??= 'player'; v.locked = false; if (own) d.offs.push(() => { v.persist = v.owner === 'player'; }); put(v, { ...q0, y: q0.y + 0.15 }); G.vehicles.place?.(v, q0.x, q0.z, q0.yaw, q0.y + 0.1); if (p.vehicle !== v) G.vehicles.enter(p, v, 0, { instant: true }); v.persist = true; S.v = v;
  const top = o.top || v.K.top || 24, foes = o.rivals.map(([kind, skill, side], i) => { const q = place(6 + (i + 1) * (boat ? 5 : 7), side), c = boat ? d.boat(kind, q.x, q.z, q.yaw) : d.car(kind, q.x, q.z, q.yaw, { y: q.y + 0.2 }); if (!c) return null; const n = d.spawn({ role: boat ? 'sailor' : 'driver', name: NAMES[(G.day + i * 2) % NAMES.length], x: q.x, z: q.z, y: q.y, yaw: q.yaw, temper: 'normal' }); d.seat(n, c); n.scripted = true; c.locked = true; const f = { v: c, n, skill, rank: 0, mark: d.marker({ ref: c, icon: 'foe', tone: 'dark', small: true }) }; f.run = new Runner(c, T, { s: 6 + (i + 1) * (boat ? 5 : 7), side, grip: boat ? 9 : 6.5, far: 230, look: boat ? 0.8 : 0.5, gain: boat ? 1.8 : 2.1, pace: (r) => top * f.skill * (r.s > s ? 1 - Math.min(0.26, (r.s - s) / 420) : 1 + Math.min(0.12, (s - r.s) / 800)) }); return f; }).filter(Boolean);
  const wide = boat ? 9 : 1.8; let s = 6, gate = 0, t = 0, off = 0, out = 0, helpT = 0, done = 0, rank = 1; const gates = []; for (let g = o.gap; g < T.len - o.gap * 0.5; g += o.gap) gates.push(g); gates.push(T.len - (boat ? 12 : 8)); gates.forEach((g, i) => { const q = T.at(g), last = i === gates.length - 1; if (boat) for (const e of [1, -1]) { const b = T.at(g, e * 12); new Buoy(d, b.x, b.z, { num: i, color: last ? 0x1f4a44 : e > 0 ? 0xe2571c : 0x2c6a4a }); } S.flags = S.flags || []; S.flags.push({ x: q.x, z: q.z, yaw: q.yaw, y: q.y, last, on: boat }); });
  await start(d, [v, ...foes.map((f) => f.v)]); d.music('chase', 0.8); d.goal(o.goal); const m = d.marker({ x: 0, y: 0, z: 0, icon: 'flag', label: '' }), aim = () => { const q = T.at(gates[gate]); m.set({ x: q.x, y: (boat ? 0 : ground(q.x, q.z, q.y + 1.5)) + 2.4, z: q.z, label: gate === gates.length - 1 ? 'Finish' : `${gate + 1} of ${gates.length}` }); G.hud?.route?.(q.x, q.z); }; aim(); S.T = T; S.gates = gates;
  const stop = d.every((dt) => {
    t += dt; hud().timer?.(t, { label: foes.length ? `Place ${rank} of ${foes.length + 1}` : o.times ? `Gold ${clock(o.times[0])}` : '' }); if (v.dead || v.removed || v.sunk) { d.fail(boat ? 'The boat is a reef now' : 'That was the car'); return; } out = p.vehicle === v ? 0 : out + dt; if (out > 14) { d.fail('The race went on without you'); return; }
    for (const f of S.flags) if (!f.on && hyp(f.x - v.x, f.z - v.z) < 150) { f.on = true; new Flags(d, { ...f, y: ground(f.x, f.z, f.y + 1.5) }, o.wide * 0.5 + 0.3, f.last); }
    const n = T.near(v.x, v.z, s, 200, S.o ||= {}); if (n.d < (boat ? 90 : 40)) s = Math.max(s, Math.min(n.s, gates[gate] + 4)); off = n.d > (boat ? 160 : 70) ? off + dt : 0; if (off > 12) { d.fail('Too far from the course'); return; }
    const q = T.at(gates[gate], 0, S.q ||= {}), dg = hyp(q.x - v.x, q.z - v.z), ahead = (v.x - q.x) * sin(q.yaw) + (v.z - q.z) * cos(q.yaw), hit = dg < o.wide * 0.5 + 3 && ahead > -4 || dg < 5; if (hit) { gate++; G.audio?.play('ui_note', { vol: 0.5, rate: 1.1 }); if (gate >= gates.length) { done = t; return; } aim(); } else if (ahead > 30 && dg < 180 && helpT < t) { helpT = t + 9; hud().note?.('You missed a gate. Turn round', { icon: 'flag', tone: 'bad' }); }
    rank = 1; for (const f of foes) { if (f.rank) { hold(f.v); rank++; continue; } if (f.v.dead) continue; if (!((f.turn = (f.turn || 0) - dt) > 0)) for (const g of [...foes, null]) { // somebody slower in front: over to the other side
        if (g === f) continue; const gs = g ? g.run.s : s, gap = gs - f.run.s, ge = g ? g.run.side : S.o?.side || 0; if (gap > 1 && gap < (boat ? 34 : 15) && Math.abs(ge - f.run.side) < (boat ? 6 : 1.9) && f.v.speed > (g ? g.v : v).speed - 1) { f.run.side = ge > 0 ? -wide : wide; f.turn = 2.2; break; } }
      f.run.update(dt); if (f.run.done) { f.rank = 1 + foes.filter((g) => g.rank).length; hold(f.v); } if (f.run.s > s) rank++; }
  });
  await d.until(() => done); stop(); m.remove(); hud().timer?.(null); G.hud?.clearRoute?.(); for (const f of foes) if (f.v.in) hold(f.v); const l = G.activities.log[a.id] || {}, medal = foes.length ? Math.max(0, 4 - rank) : o.times.filter((x) => done <= x).length, res = G.activities.note(a.id, done), won = foes.length ? rank === 1 : medal > 0, prize = foes.length ? o.prize[rank - 1] || 0 : medal > (l.medal || 0) ? o.prize[3 - medal] : medal ? 200 : 0; G.activities.log[a.id].medal = Math.max(medal, l.medal || 0);
  hud().banner?.(foes.length ? `${ORD[rank]} place` : medal ? `${MEDAL[medal]} medal` : 'Not today', `${clock(done)}${res.record ? ', your best time' : ''}${prize ? `, ${G.economy.fmt(prize)}` : ''}`, won ? 'pass' : 'info'); if (won) G.audio?.play('cheer', { vol: 0.7 }); if (prize) d.pay(prize, a.name); const f = foes.find((x) => x.rank === 1) || foes[0]; if (f) await d.say(f.n.name, won ? ['I had the sun in my eyes.', 'It was the wrong tyre. All four.', 'Again tomorrow. I need to look for an excuse first.'][R() * 3 | 0] : ['You drive like you are looking for parking.', 'I waited for you at two corners.', 'Second is also a number.'][R() * 3 | 0]); else await d.wait(2); return { won, rank, time: done, medal };
}
/** A line along paths, any direction. laps rounds. */
function paths(P, laps = 1) { const L = []; for (let k = 0; k < laps; k++) for (let i = 1; i < P.length; i++) { const r = route(...P[i - 1], ...P[i], { foot: true }); if (!r) return null; L.push(...r.pts); } return new Track(L); }
const lines = {}, once = (k, f) => () => (lines[k] ||= f());

export const RACES = [
  { id: 'ring', name: 'Round Kvadraturen', icon: 'race', verb: 'Join the street race, 500 kr', text: 'Three kilometres round the old town, three others, no rules that anybody wrote down. Bring your own car or borrow one. Only after six in the evening.', when: () => G.tod > 18 || G.tod < 4.5, at: () => ({ x: -2064.6, z: -822.9, yaw: -2.4 }), host: { name: 'Terje', role: 'thug', clips: ['idle_look', 'idle_phone', 'smoke'] },
    o: { kind: 'car', lend: 'kombi', top: 25, line: once('ring', () => road(...RING.map(([x, z]) => ({ x, z })))), rivals: [['adler', 0.93, 1.8], ['kombi', 0.88, -1.6], ['vento', 0.98, 1.8]], gap: 230, wide: 9, entry: 500, prize: [4000, 1200, 500], goal: 'Be first at the end of Elvegata' }, run: (d, S) => run(d, S, RACES[0]) },
  { id: 'odderoya', name: 'Round Odderøya', icon: 'boat', verb: 'Join the boat race, 400 kr', text: 'From Kilden round Odderøya, through the skerries and into Østre havn. Bring a boat or borrow one.', at: () => ({ x: -2545.5, z: 196, yaw: -1.36 }), host: { name: 'Aud', role: 'sailor', clips: ['idle_look', 'shade_eyes', 'point'] },
    o: { kind: 'boat', lend: 'speedboat', line: once('boat', () => new Track(spline(COURSE, 6))), rivals: [['speedboat', 0.86, 9], ['snekke', 0.8, -9], ['jetski', 0.89, 16]], gap: 420, wide: 26, entry: 400, prize: [3500, 1000, 400], goal: 'Between the buoys, first into Østre havn' }, run: (d, S) => run(d, S, RACES[1]) },
  { id: 'baneheia', name: 'Baneheia there and back', icon: 'bike', verb: 'Ride against the clock', kind: 'trial', text: 'A kilometre by bicycle behind Baneheia, out to the last flag and back. Gold is 2:10. The bicycle is lent, the hills are included.', when: () => G.tod > 6 && G.tod < 23, at: () => ({ x: -2674, z: -1622, yaw: 2.4 }), host: { name: 'Mette', role: 'jogger', clips: ['stretch', 'check_watch', 'wave'] },
    o: { kind: 'bike', lend: 'bike', line: once('trail', () => paths(TRAIL)), rivals: [], gap: 128.3, wide: 4.5, times: [130, 150, 190], prize: [2500, 1200, 600], goal: 'To the last flag and back' }, run: (d, S) => run(d, S, RACES[2]) },
];
void THREE;
