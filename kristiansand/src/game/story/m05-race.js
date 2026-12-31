// The race itself: a line round Odderøya and through the skerries, buoys, four rivals who each have their own way of driving,
// gulls that work for shrimp shells, and Dagfinn on the radio, who has a story for every bend.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Kit } from '../../core/kit.js';
import { Runner, Track, spline, hold, put } from '../chase.js';
import { Thing, Buoy, folk, ride, seat } from './props-b.js';

const R = Math.random, hyp = Math.hypot;
/** Checked on the map: never less than 4.6 m deep, never narrower than 32 m. From Kilden south, round the islet, through the skerries, into Østre havn. */
export const COURSE = [[-2645, 215], [-2600, 420], [-2540, 640], [-2520, 860], [-2640, 1100], [-2715, 1330], [-2690, 1520], [-2570, 1625], [-2380, 1625], [-2190, 1720], [-2040, 1640], [-1900, 1420], [-1620, 1150], [-1450, 930], [-1500, 720], [-1610, 560], [-1640, 420], [-1720, 330], [-1790, 200], [-1930, 90], [-2080, 20], [-2170, -110]];
const GATES = [2, 4, 5, 7, 9, 11, 13, 15, 17, 19, 21];
/** kind: boat, side: metres left of the line, skill: share of the top speed of your own boat. */
export const RIVALS = [
  { id: 'roar', name: 'Roar', kind: 'daycruiser', side: -13, skill: 1.0, color: 0x17191d, hits: 5, seats: 1 },
  { id: 'preben', name: 'Preben and Preben', kind: 'speedboat', side: 7, skill: 0.975, color: 0xf3f1ea, hits: 3, seats: 2 },
  { id: 'unni', name: 'Unni Kvås', kind: 'snekke', side: 14, skill: 0.985, color: 0x2c6a4a, hits: 4, seats: 1 },
  { id: 'jarle', name: 'Jarle Jett', kind: 'jetski', side: -6, skill: 1.015, color: 0xe2571c, hits: 2, seats: 1 },
];
const LOOK = {
  unni: { sex: 'f', height: 0.95, build: 0.6, skin: 0.34, age: 0.8, face: 702, hair: { style: 'short', color: 0xe2ded4 }, beard: 0, outfit: 'casual', colors: { a: 0x2c6a4a, b: 0xe9e2d0, pants: 0x3a3f45, boots: 0x2a2019 }, head: 'cap', eyes: 'none', extra: [] },
  jarle: { sex: 'm', height: 1.03, build: 0.5, skin: 0.42, age: 0.28, face: 81, hair: { style: 'curly', color: 0xd9b96a }, beard: 0, outfit: 'casual', colors: { a: 0xe2571c, b: 0x1c2430, pants: 0x1c2430, boots: 0x15171a }, head: 'none', eyes: 'sunglasses', extra: [] },
  preben: { sex: 'm', height: 1.02, build: 0.45, skin: 0.4, age: 0.42, face: 129, hair: { style: 'short', color: 0xb98d4a }, beard: 0, outfit: 'casual', colors: { a: 0xe7b3b0, b: 0xf4f1ea, pants: 0xf4f1ea, boots: 0x6d4b2d }, head: 'none', eyes: 'sunglasses', extra: [] },
};
/** Unni's wooden boat has the engine of a bus under the bench, and Roar's company boat is not standard either: both have to keep up. */
const TUNED = { unni: { top: 23.5, acc: 5, spool: 2.6, plane: 6.4, bank: 0.4, turn: 1, lat: 9, drag: 0.08, trim: 0.08 }, roar: { top: 24.5, acc: 4.9, turn: 0.9, lat: 9 } };
/** Puts a rival with the boat somewhere. */
export function rival(d, o, q) { const v = ride(d, o.kind, 'boat', q); if (!v) return null; v.setColor?.(o.color); v.locked = true; if (TUNED[o.id]) v.K = { ...v.K, ...TUNED[o.id] }; const n = o.id === 'roar' ? folk(d, 'Roar', { x: q.x, y: q.y, z: q.z }) : folk(d, o.name, { x: q.x, y: q.y, z: q.z, look: LOOK[o.id] }); seat(n, v); n.scripted = true; const crew = []; if (o.seats > 1 && v.seats.length > 1) { const m = folk(d, 'Preben', { x: q.x, y: q.y, z: q.z, look: { ...LOOK.preben, face: 173, height: 0.97 } }); seat(m, v, 1); crew.push(m); } return { ...o, v, n, crew, hurt: 0, out: false, trick: null }; }

/** Eight gulls who have heard about the shrimps. They circle over a boat for sec seconds. */
export class Flock extends Thing {
  constructor(d, ref, sec = 7) {
    super(d, ref.x, ref.y + 2, ref.z); this.ref = ref; this.sec = sec; this.birds = []; this.light = { t: 0 };
    for (let i = 0; i < 8; i++) { const g = new THREE.Group(), k = new Kit(); k.ball(0.11, { sz: 2.3, sy: 0.85, color: 0xf4f2ec, n: 12 }).ball(0.075, { z: 0.25, y: 0.05, color: 0xf4f2ec, n: 10 }).cyl(0.004, 0.022, 0.1, { z: 0.35, y: 0.04, rx: Math.PI / 2, color: 0xe9b23a, n: 6 }).slab([[-0.06, 0], [0.06, 0], [0.09, -0.16], [-0.09, -0.16]], 0.01, { z: -0.24, rx: Math.PI / 2, color: 0xf4f2ec }); g.add(k.build()); const w = [1, -1].map((s) => { const h = new THREE.Group(), q = new Kit(); q.slab([[0, 0.09], [s * 0.36, 0.12], [s * 0.72, -0.02], [s * 0.38, -0.07], [0, -0.09]], 0.012, { rx: Math.PI / 2, color: 0x9aa3a8 }).slab([[s * 0.6, 0.04], [s * 0.78, -0.05], [s * 0.6, -0.05]], 0.014, { rx: Math.PI / 2, color: 0x1a1d20 }); h.add(q.build()); g.add(h); return h; }); this.group.add(g); this.birds.push({ g, w, a: i * 0.785, r: 1.3 + R() * 1.7, h: R() * 1.6, v: 2 + R() * 1.4, p: R() * 6 }); }
  }
  update(dt) { this.sec -= dt; const r = this.ref, away = Math.max(0, -this.sec); if (r.removed || away > 4) { this.remove(); return; } this.x = r.x; this.z = r.z; this.group.position.set(r.x, r.y + 1.6 + away * 5, r.z); for (const b of this.birds) { b.a += b.v * dt; b.p += dt * 11; const l = b.r + away * 5; b.g.position.set(Math.cos(b.a) * l, b.h + Math.sin(b.p * 0.4) * 0.35, Math.sin(b.a) * l); b.g.rotation.y = -b.a; b.g.rotation.z = 0.3; const f = Math.sin(b.p) * 0.7; b.w[0].rotation.z = f; b.w[1].rotation.z = -f; } }
}

const VHF = [ // what Dagfinn says at which share of the course, unless something happens
  [0.035, 'Race control here, that is me, Dagfinn. Keep Odderøya on your left. It has been there a while.'],
  [0.12, 'This bend reminds me of 1984. We had a goat on board. I will come back to the goat.'],
  [0.17, 'Unni has the engine of a bus under that bench. Nobody talks about it.'],
  [0.22, 'You are leaving the fairway now. The ferry has right of way. The ferry always has right of way.'],
  [0.33, 'Round the little islet. It is private, says the sign. The sign is also private.'],
  [0.46, 'So. The goat. It belonged to a man from Mandal, and he could not swim either.'],
  [0.6, 'Skerries ahead. The ones you can see are not the problem.'],
  [0.74, 'Now the goat is on the roof of the wheelhouse, and it will not come down for anybody.'],
  [0.87, 'Østre havn in sight. The guests have been given small flags. Please do not splash the flags.'],
];
/** Runs until somebody has won. S: { plug, fuel, rope } from the quay. Resolves with { won, why }. */
export async function race(d, S, boat, foes) {
  const T = new Track(spline(COURSE, 6)), p = G.player, base = Math.min(24, (boat.K?.top || 20) * 0.84) * (1 - Math.min(0.12, d.tries * 0.035)), gates = GATES.map((i) => T.near(COURSE[i][0], COURSE[i][1]).s), buoys = []; let gate = 0, s = 0, place = 5, said = 0, quiet = 0, bags = 3, helpT = 0, off = 0, done = null, last = null;
  gates.forEach((g, i) => { for (const e of [1, -1]) { const q = T.at(g, e * 12); buoys.push(new Buoy(d, q.x, q.z, { num: i, color: i === gates.length - 1 ? 0x1f4a44 : e > 0 ? 0xe2571c : 0x2c6a4a })); } });
  const say = (t, from = 'Dagfinn') => { quiet = G.time + 3 + t.length * 0.06; d.aside(() => d.say(from, t)); };
  for (const f of foes) { f.run = new Runner(f.v, T, { side: f.side, grip: 9, far: 260, look: 0.8, gain: 1.8, pace: (r) => pace(f, r) }); f.last = f.v.hp; }
  const pace = (f, r) => { const gap = r.s - s, k = gap > 0 ? 1 - Math.min(0.24, gap / 700) : 1 + Math.min(0.2, -gap / 600); let v = base * f.skill * k; if (f.gulls > G.time) v *= 0.45; if (f.rope) v *= 0.8; if (f.fuelled) v *= 0.42; if (f.dizzy > G.time) v *= 0.55; return f.out ? 0 : v; };
  const quit = (f, text) => { if (f.out) return; f.out = true; f.run.done = true; f.rank = 99; f.mark?.remove(); f.n.char?.play?.('hands_up', { upper: true }); say(text, f.id === 'preben' ? 'Preben' : f.name); G.events.emit('raceout', { id: f.id }); };
  const m = d.marker({ x: 0, y: 1.6, z: 0, icon: 'flag', label: '' }), aim = () => { const g = gates[gate], q = T.at(g); m.set({ x: q.x, y: 2, z: q.z, label: gate === gates.length - 1 ? 'Finish' : `${gate + 1} of ${gates.length}` }); }; aim(); for (const f of foes) f.mark = d.marker({ ref: f.v, icon: 'foe', tone: 'dark', small: true });
  const stop = d.every((dt) => {
    const me = p.vehicle; if (me !== boat) { off += dt; if (off > 14) d.fail('The race went on without you'); } else off = 0; if (boat.dead) { d.fail('The boat is a reef now'); return; }
    const o = T.near(boat.x, boat.z, s, 260); if (o.d < 90) s = Math.max(s, o.s); const q = T.at(gates[gate]), dg = hyp(q.x - boat.x, q.z - boat.z), cross = (boat.x - q.x) * Math.sin(q.yaw) + (boat.z - q.z) * Math.cos(q.yaw);
    if (dg < 34 && cross > -9 || dg < 15) { gate++; G.audio?.play?.('ui_note', { vol: 0.5 }); if (gate >= gates.length) { done = { won: true }; return; } aim(); } else if (cross > 45 && dg < 260 && helpT < G.time) { helpT = G.time + 9; G.hud?.note?.('You missed a buoy. Turn round.', { icon: 'flag', tone: 'warn' }); }
    const me2 = Math.min(s, gates[gate] + 5); let ahead = 0, live = 0;
    for (const f of foes) {
      if (f.out) { f.v.in && hold(f.v); if (f.sink) f.sink(dt); continue; } live++; f.run.update(dt); const r = f.run, share = r.s / T.len; if (r.s > me2) ahead++; if (r.done && !done) { done = { won: false, why: f.id === 'preben' ? 'Preben won. The other Preben was second' : `${f.name} was faster` }; }
      if (f.plug && share > 0.68 && r.s > 0) { quit(f, 'Hello? There is water in the boat. On the inside.'); f.sunk = true; } if (f.fuel && share > 0.4 && !f.fuelled) { f.fuelled = true; say('Preben, did you fill it with sun oil again?', 'Preben'); } if (f.fuelled && R() < dt * 3) G.fx?.burst?.('smoke', f.v.x, f.v.y + 0.8, f.v.z, { n: 6, size: 1.6 }); if (f.rope && R() < dt * 8) { const z = f.v; G.water?.splash?.(z.x - Math.sin(z.yaw) * 8, z.z - Math.cos(z.yaw) * 8, 1.6); }
      const gx = f.v.x - boat.x, gz = f.v.z - boat.z, dd = hyp(gx, gz); if (dd < 7.5 && f.v.hp < f.last - 6 && !(f.cool > G.time)) { f.cool = G.time + 1.5; f.hurt++; f.dizzy = G.time + 2.4; G.water?.splash?.(f.v.x, f.v.z, 3); if (f.hurt >= f.hits || f.v.hp < 260) quit(f, { roar: 'This is a company boat. I will have to write a report.', preben: 'We are only here because of the sandwiches!', unni: 'Well. That is one way to do it.', jarle: 'My hair is wet. I am out.' }[f.id]); else if (f.hurt === 1 && quiet < G.time) say({ roar: 'You touched the boat. Do not touch the boat.', preben: 'Oi! It is leased!', unni: 'I taught you to swim, girl. Do not make me regret it.', jarle: 'Woah. Rude.' }[f.id], f.name); } f.last = f.v.hp;
      if (f.id === 'roar') { const want = dd < 46 && Math.abs(r.s - s) < 26 ? o.side : f.side; r.side += (Math.max(-15, Math.min(15, want)) - r.side) * Math.min(1, dt * 0.8); if (dd < 26 && quiet < G.time && !f.barked) { f.barked = true; say('Roar here. Nothing personal. I have a list and you are on it.', 'Roar'); } }
    }
    if (!live && !done) done = { won: true, alone: true }; place = ahead + 1; const lead = foes.filter((f) => !f.out).reduce((a, f) => Math.max(a, f.run.s), 0); d.goal_ = place;
    G.hud?.meter?.('race', { label: `Place ${place} of ${live + 1}`, value: Math.max(0.02, me2 / T.len), tone: place === 1 ? 'good' : 'warm' }); if (last !== null && place < last && quiet < G.time) say(['And that is first place. In my day we waved.', 'Second place now. Respectable. My brother was always second.', 'Up to third.', 'Fourth now. Somebody has woken up.'][place - 1] || 'Well done.'); last = place;
    if (said < VHF.length && s / T.len > VHF[said][0] && quiet < G.time) { say(VHF[said][1]); said++; } void lead;
    if (bags && G.input.pressed('grab')) { const t = foes.filter((f) => !f.out && !(f.gulls > G.time) && hyp(f.v.x - boat.x, f.v.z - boat.z) < 60).sort((a, b) => hyp(a.v.x - boat.x, a.v.z - boat.z) - hyp(b.v.x - boat.x, b.v.z - boat.z))[0]; if (!t) { if (!(helpT > G.time)) { helpT = G.time + 3; G.hud?.note?.('Nobody near enough for a bag of shells', { icon: 'flag' }); } } else { bags--; d.other?.char?.play?.('throw', { upper: true, fade: 0.1 }); G.audio?.play?.('whoosh', { x: boat.x, y: 1, z: boat.z }); G.after(0.5, () => { if (d.dead) return; t.gulls = G.time + 7.5; new Flock(d, t.v, 7.5); G.fx?.burst?.('confetti', t.v.x, t.v.y + 1.4, t.v.z, { n: 14 }); }); G.hud?.note?.(bags ? `${bags} bags left` : 'No bags left', { icon: 'flag', sec: 2.4 }); if (quiet < G.time) say({ roar: 'Get off. Get off. That is a uniform.', preben: 'Preben! It has your sandwich!', unni: 'They only want the shells, poor things.', jarle: 'Birds! Actual birds!' }[t.id], t.name); } }
  });
  d.aside(async () => { await d.wait(7); if (!done) d.help('Ida has three bags of shrimp shells. {grab} throws one at the nearest boat', 7); });
  try { await d.until(() => done); } finally { stop(); m.remove(); for (const f of foes) { f.mark?.remove(); if (f.v.in) hold(f.v); } G.hud?.meter?.('race', null); } d.buoys = buoys; return done;
}
/** The starting line: everybody next to each other, looking down the course. */
export function lineUp(d, boat, foes) { const T = new Track(spline(COURSE, 6)); put(boat, { ...T.at(4, 0), y: 0.2 }, 0); for (const f of foes) put(f.v, { ...T.at(4, f.side), y: 0.2 }, 0); return T.at(4, 0); }
