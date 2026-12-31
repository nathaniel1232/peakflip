// Honest work: driving a taxi, bringing parcels, delivering fish by boat and one bus line. All with the director: every step can be left with "Give up" in the menu.
import { G } from '../../core/G.js';
import { clamp } from '../../core/math.js';
import { front, site } from '../../world/layout.js';
import { route } from '../../world/roads.js';
import { hud, Stop, ground } from '../director.js';
import { TAXI, BUS, PARCELS, DEPOT, FISH } from './spots.js';

const R = Math.random, hyp = Math.hypot, pick = (a) => a[Math.floor(R() * a.length)], kr = (n) => G.economy.fmt(n), more = (a, b) => a > b;
const mix = (a) => { const l = [...a]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** Closes a shift: notes the best pay, one line in the middle of the picture. */
function finish(id, title, sum, won, note = '') { const r = G.activities.note(id, Math.round(sum), more); hud().banner?.(title, `${kr(sum)}${r.record ? ', your best shift' : ''}${note ? `. ${note}` : ''}`, won ? 'pass' : 'info'); return { won, sum }; }
/** A work car at the kerb with the player already on the way to it. */
function lend(d, kind, x, z, yaw, o = {}) { d.clearCars(x, z, 7); const c = d.car(kind, x, z, yaw, { locked: false, ...o }); if (!c) throw new Stop('No car today', 'fail'); c.owner = 'player'; c.dirt = 0.05; d.offs.push(() => { c.owner = null; }); return c; }
/** Somebody gets in, by the door when there is time, otherwise at once. */
async function board(d, n, v, i) { if (!v.seats || i >= v.seats.length || v.seats[i]) return false; n._finish?.(false); n.job = null; n.act = null; G.vehicles.enter(n, v, i, {}); await d.until(() => n.vehicle === v || v.removed, { timeout: 6 }); if (n.vehicle !== v && !v.removed) G.vehicles.enter(n, v, i, { instant: true }); return true; }
/** Somebody gets out and goes about their day. */
function alight(d, n, q) { if (!n || n.removed) return; G.vehicles.exit(n, {}); G.after(1.4, () => { if (n.removed) return; if (n.vehicle) G.vehicles.exit(n, { instant: true }); n.goTo?.(q.x + (R() - 0.5) * 4, q.z + (R() - 0.5) * 4, { r: 1.2 }); d.keep(n); n.cat = 'town'; n.leaving = true; }); }
const near = (q, r) => () => hyp(G.player.x - q.x, G.player.z - q.z) < r;

// ---- taxi -------------------------------------------------------------------------------------------------------------------------------------
const GUESTS = [
  ['tourist', ['Is this the way with the view?', 'In our country the sea is on the other side.']], ['old', ['I have lived here for eighty years. Turn left. No, the other left.', 'You drive like my late husband. He is not late because of that.']], ['banker', ['I am in a meeting. No, not with you.', 'If anybody asks, I was never in this car. Keep the receipt.']], ['nurse', ['Fourteen hours. Please do not hit anything, I would have to help.', 'I can smell waffles. Is that you?']],
  ['musician', ['Careful with the tuba. It is older than the bridge.', 'We play at eight. It is a quarter to nine.']], ['fisher', ['It is not me. It is the bag.', 'Do you mind mackerel? It is a bit late to ask.']], ['captain', ['On a boat this would be called a turn.', 'I get seasick in cars. Funny, that.']], ['teacher', ['My class was on time. That is how I know I am in the wrong class.', 'You should indicate. I will not say it again.']],
];
async function taxi(d) {
  const [, , x0, z0, y0] = TAXI[0], v = lend(d, 'taxi', x0, z0, y0), p = d.p; let sum = 0, stars = 0; d.help('Pick up the guest, drive carefully, be quick', 6, 'taxi'); await d.getIn(v, { text: 'Get into the taxi' }); let last = 0;
  for (let i = 0; i < 3; i++) {
    const L = TAXI.map((q, k) => ({ q, k, l: hyp(q[2] - v.x, q[3] - v.z) })).filter((o) => o.k !== last && (i || o.k)), A = pick(L.filter((o) => o.l > 150 && o.l < 1500).slice(0, 8).concat(L.sort((a, b) => a.l - b.l).slice(1, 3))), [an, , ax, az, , gx, gz] = A.q, [role, lines] = GUESTS[(G.day * 3 + i * 5 + Math.floor(R() * 3)) % GUESTS.length]; let n = null;
    const make = d.every(() => { if (!n && near({ x: ax, z: az }, 130)()) { n = d.extra({ role, x: gx, z: gz, yaw: Math.atan2(ax - gx, az - gz), clips: ['wave', 'check_watch', 'idle_look'], team: 'staff' }); n.friend = p; } }); await d.drive({ x: ax, z: az }, { text: `Pick up a guest at ${an}`, car: v, r: 9, stop: true, icon: 'taxi', label: an }); make(); if (n) await board(d, n, v, v.seats.length > 2 ? 2 : 1); G.audio?.play('car_door', { vol: 0.5 });
    const far = TAXI.map((q, k) => ({ q, k, l: route(ax, az, q[2], q[3])?.len ?? 0 })).filter((o) => o.k !== A.k && o.l > 700), B = pick(far.filter((o) => o.l < 5200).length ? far.filter((o) => o.l < 5200) : far), [bn, ba, bx, bz, , hx, hz] = B.q; last = B.k; const want = 26 + B.l / 11.5, t0 = d.t, hp = v.hp, fare = Math.round(80 + B.l / 1000 * 27);
    await d.say(n || 'Guest', `${ba}, please. ${bn}.`); d.gauge('fare', 'Patience', () => { const k = 1 - (d.t - t0) / want; return k > 0 ? { value: k, tone: k < 0.25 ? 'red' : 'good', text: '' } : null; }); const off = d.offs.at(-1);
    await d.drive({ x: bx, z: bz }, { text: `Drive to ${ba}`, car: v, r: 9, stop: true, icon: 'taxi', label: bn, lines: [[n || 'Guest', lines[0]], [n || 'Guest', lines[1]]] }); off(); const late = d.t - t0 > want, hurt = hp - v.hp, tip = Math.round((late ? 0 : fare * 0.25 * (1 - (d.t - t0) / want) + 40) * (hurt < 15 ? 1 : 0)); if (!late && hurt < 60) stars++; sum += fare + tip; G.audio?.play('cash_in', { vol: 0.6 }); d.pay(fare + tip, tip ? 'Fare and a tip' : 'Fare'); if (n) { alight(d, n, { x: hx, z: hz }); }
    await d.say(n || 'Guest', hurt > 120 ? 'I will walk home. And I live in Mandal.' : late ? 'I would have been faster with the bus.' : tip > 60 ? 'Keep the change. And the lane.' : 'Thank you for the ride.');
  }
  return finish('taxi', 'End of the shift', sum, stars >= 2, stars === 3 ? 'Three happy guests' : '');
}

// ---- parcels -----------------------------------------------------------------------------------------------------------------------------------
const THANKS = { skippertak: 'At last. Forty striped jumpers.', kalosje: 'New cups. The old ones went for a walk.', fiskekroken: 'It is ticking? Good. Then the clock survived.', bolla: 'Cinnamon. You smelled it, you did not say anything. I like you.', hotel: 'For room 214. We do not ask what it is.', 'kringla-grim': 'Four hundred sausages. It will be a quiet Tuesday.', glitter: 'Small box, big signature, please.', albuen: 'Plasters. You could have needed them on the way.', grevling: 'From a lawyer. Put it on the pile with the others.' };
async function parcels(d) {
  const v = lend(d, 'van', ...DEPOT), p = d.p, L = mix(PARCELS).slice(0, 4).sort((a, b) => (hyp(a[1] - DEPOT[0], a[2] - DEPOT[1]) - hyp(b[1] - DEPOT[0], b[2] - DEPOT[1]))); let sum = 0, fine = 0; await d.getIn(v, { text: 'Get into the van' }); d.help('Park near the door, then carry the parcel in your arms', 6, 'parcels');
  for (let i = 0; i < L.length; i++) {
    const [id, x, z] = L[i], S = site[id], door = front(id, 0.7), sec = 40 + (route(v.x, v.z, x, z)?.len ?? 1500) / 10, t0 = d.t; let on = true; d.gauge('late', 'On time', () => { const k = 1 - (d.t - t0) / sec; return on && k > 0 ? { value: k, tone: k < 0.25 ? 'red' : 'good' } : null; }); const off = d.offs.at(-1);
    await d.drive({ x, z }, { text: `Parcel ${i + 1} of ${L.length}: ${S.name}`, car: v, r: 24, stop: true, icon: 'parcel', label: S.name }); d.goal('Carry the parcel to the door'); await d.until(() => p.mode === 'foot' && !p.vehicle); p.take('bag'); G.audio?.play('cloth', { vol: 0.6 });
    await d.use({ x: door.x, z: door.z, y: ground(door.x, door.z, door.y + 1) }, 'Hand over the parcel', { r: 2.4, clip: 'push_door', sec: 0.7, icon: 'parcel' }); on = false; off(); p.take(null); const late = d.t - t0 > sec, pay = 260 + (late ? 0 : 140); if (!late) fine++; sum += pay; d.pay(pay, late ? 'Parcel' : 'Parcel, on time'); G.audio?.play('knock', { x: door.x, y: door.y + 1, z: door.z, vol: 0.8 }); d.aside(() => d.say(S.name, late ? `You are late. ${THANKS[id]}` : THANKS[id])); if (i < L.length - 1) await d.getIn(v, { text: 'Back to the van' });
  }
  await d.wait(3.5); return finish('parcels', 'All parcels delivered', sum, fine >= 3, fine === 4 ? 'All of them on time' : '');
}

// ---- fish by boat -------------------------------------------------------------------------------------------------------------------------------
async function fish(d) {
  const p = d.p, a = G.moor?.places.find((q) => q.name === 'Fiskebrygga')?.spots[0]; if (!a) throw new Stop('No boats today', 'fail'); const v = G.moor.spawn('Fiskebrygga', 'snekke', 0) || d.boat('snekke', a[0], a[1], a[2]); if (!v) throw new Stop('The boat is out', 'fail'); v.locked = false; v.owner = 'player'; v.persist = true; d.offs.push(() => { if (v.owner === 'player') { v.owner = null; v.persist = p.vehicle === v; } });
  const spot = (q) => { const s = G.moor.places.find((m) => m.name === q[0]).spots[q[1]]; return { x: s[0], z: s[1], y: 0 }; }, all = mix(FISH.filter((q) => hyp(spot(q).x - a[0], spot(q).z - a[1]) < 3200)).slice(0, 3); let at = { x: a[0], z: a[1] }; const L = []; while (all.length) { all.sort((q, w) => hyp(spot(q).x - at.x, spot(q).z - at.z) - hyp(spot(w).x - at.x, spot(w).z - at.z)); const q = all.shift(); L.push(q); at = spot(q); }
  await d.getIn(v, { text: 'Get into the boat' }); let ice = 1, sum = 0, fresh = 0, len = 0; at = { x: a[0], z: a[1] }; for (const q of L) { const s = spot(q); len += hyp(s.x - at.x, s.z - at.z); at = s; } const melt = 1 / (70 + len * 1.9 / 7.5), hot = d.every((dt) => { ice = Math.max(0, ice - dt * melt); }); d.gauge('ice', 'Ice', () => ({ value: ice, tone: ice < 0.25 ? 'red' : 'info' })); d.help('The fish lies on ice. Do not let it melt, and do not go swimming', 6, 'fish');
  for (let i = 0; i < L.length; i++) {
    const q = L[i], s = spot(q), n0 = v.hp; let who = null; const make = d.every(() => { if (!who && near(s, 140)()) { const y = G.world.topAt(s.x - 3, s.z, 4); void y; who = true; } }); await d.drive(s, { text: `Fish for ${q[2]}`, car: v, r: 15, stop: true, icon: 'fish', label: q[0], gone: 'The boat is gone, and so is the fish' }); make(); d.goal('Hand up the box'); G.audio?.play('winch', { vol: 0.4 }); await d.wait(1.6); G.audio?.play('splat', { vol: 0.5 }); const ok = ice > 0.02, pay = Math.round(ok ? 420 + 380 * ice : 180); if (ok) fresh++; sum += pay; d.pay(pay, 'Fish'); await d.say(q[0], !ok ? 'It is swimming again. In the box.' : n0 - v.hp > 80 ? 'Why is there a dent in the cod?' : pick(['Fresh. It is still offended.', 'That is a fish with good posture.', 'Tell Gudrun that hers are better. Do not tell her I said so.']));
  }
  hot(); return finish('fish', 'The last box is delivered', sum, fresh === 3, fresh === 3 ? 'All of it on ice' : '');
}

// ---- the Justvik bus --------------------------------------------------------------------------------------------------------------------------------
const ON = ['Is this the one to Justvik?', 'I have a ticket. I just do not have it here.', 'Has the bus always been this big?', 'Hello.', 'Two stops. I could walk. I will not walk.'], OFF = ['Thank you for the lift.', 'That was my stop. That was also my stop.', 'Tell the next one to turn the music down.', 'Bye.'];
async function bus(d) {
  const p = d.p, [, x0, z0, y0] = BUS[0], v = lend(d, 'bus', x0, z0, y0); let mood = 1, was = 0, sum = 0, riders = [], good = 0; await d.getIn(v, { text: 'Get into the bus' }); d.help('Stop at every stop. Brake softly, somebody is standing', 6, 'bus');
  const shake = d.every((dt) => { if (dt <= 0) return; const a = Math.abs((v.speed || 0) - was) / dt; was = v.speed || 0; if (p.vehicle === v && a > 6.5) mood = Math.max(0, mood - (a - 6) * 0.012 * Math.min(1, dt * 30)); else mood = Math.min(1, mood + dt * 0.006); }); d.gauge('mood', 'Comfort', () => ({ value: mood, tone: mood < 0.35 ? 'red' : mood < 0.7 ? 'warm' : 'good' }));
  for (let i = 0; i < BUS.length; i++) {
    const [name, x, z, , px, pz] = BUS[i], last = i === BUS.length - 1, wait = []; let said = false; const make = d.every(() => { if (wait.length || last || !near({ x, z }, 120)()) return; for (let k = 0; k < 1 + (i % 2) && riders.length + wait.length < v.seats.length - 1; k++) { const n = d.extra({ role: ['pupil', 'old', 'local', 'tourist'][(i + k) % 4], x: px + (k - 0.5) * 1.1, z: pz + (k - 0.5) * 0.9, yaw: Math.atan2(x - px, z - pz), clips: ['idle_phone', 'check_watch', 'idle_look'], team: 'staff' }); wait.push(n); } });
    if (i) await d.drive({ x, z }, { text: `Next stop: ${name}`, car: v, r: 8, stop: true, icon: 'bus', label: name }); else await d.until(() => wait.length, { timeout: 5 }); make(); d.goal('Doors open'); G.audio?.play('bus_door', { x: v.x, y: v.y + 1, z: v.z, vol: 0.9 }); const rest = []; for (const n of riders) if (last || R() < 0.4) { alight(d, n, { x: px, z: pz }); if (!said) { said = true; hud().bark?.(n, pick(OFF), 2.4); } } else rest.push(n); riders = rest; if (last && riders.length) riders = [];
    for (const n of wait) { const s = v.seats.findIndex((q, k) => k && !q); if (s < 1) break; if (await board(d, n, v, s)) riders.push(n); if (!said) { said = true; hud().bark?.(n, pick(ON), 2.4); } } await d.wait(last ? 2.2 : 1); G.audio?.play('bus_door', { x: v.x, y: v.y + 1, z: v.z, vol: 0.7, rate: 0.9 }); if (i) { const pay = Math.round(130 + 90 * mood); sum += pay; if (mood > 0.5) good++; d.pay(pay, name); }
  }
  shake(); return finish('bus', 'Justvik, end of the line', sum, good >= 5, mood > 0.85 ? 'Nobody spilled their coffee' : '');
}
void clamp;

export const JOBS = [
  { id: 'taxi', name: 'Taxi Sør', kind: 'job', icon: 'taxi', verb: 'Start a taxi shift', at: () => ({ x: TAXI[0][5], z: TAXI[0][6], yaw: TAXI[0][4] + Math.PI / 2 }), host: { name: 'Taxi Sør', role: 'driver', clips: ['idle_look', 'smoke', 'check_watch'] }, run: taxi },
  { id: 'parcels', name: 'Parcel round', kind: 'job', icon: 'parcel', verb: 'Take four parcels', when: () => G.tod > 7 && G.tod < 19, at: () => { const q = front('parcels', 1.4, 1.8); return { x: q.x, z: q.z, yaw: q.yaw }; }, host: { name: 'Pakke & Sånn', role: 'parcel', clips: ['idle_look', 'check_watch', 'point'] }, run: parcels },
  { id: 'fish', name: 'Fish delivery', kind: 'job', icon: 'fish', verb: 'Deliver fish by boat', when: () => G.tod > 5 && G.tod < 21, at: () => ({ x: -2697, z: -112, yaw: 0.6 }), host: { name: 'Olga', role: 'fisher', clips: ['idle_look', 'wave', 'laugh'] }, run: fish },
  { id: 'bus', name: 'The Justvik bus', kind: 'job', icon: 'bus', verb: 'Drive the bus to Justvik', when: () => G.tod > 5.5 && G.tod < 23.5, at: () => ({ x: BUS[0][4] + 1.4, z: BUS[0][5] + 0.4, yaw: -1.6 }), host: { name: 'Bus driver on a break', role: 'driver', clips: ['drink_beer', 'idle_look', 'check_watch'].slice(1) }, run: bus },
];
