// Wrong car. A silver sports car by the city beach, or possibly the other one, two police cars, a very long bridge,
// a tunnel, and a garage owner who has never finished a sentence about the law.
import { G } from '../../core/G.js';
import { front, away, uniform, ground, hud, putCar } from '../director.js';
import { nearestRoad } from '../../world/roads.js';
import '../masks.js';

const BEACH = { x: -1806.5, z: -524, yaw: 1.5 }, SIDE = { x: 0.981, z: -0.194 }, P0 = { x: -1779, z: -527.6, yaw: 0.19 };
/** Two silver cars side by side at the end of the street, noses to the road. */
const bay = (i) => ({ x: P0.x + SIDE.x * 3.1 * i, z: P0.z + SIDE.z * 3.1 * i, yaw: P0.yaw });
const TOWEL = { x: -1820.5, z: -541, yaw: 1.35 }, TOWEL2 = { x: -1821.5, z: -536.8, yaw: 1.2 };
/** In the middle of the second tunnel after Varoddbrua, and the road into Vågsbygdporten. */
const HOLE = { x: 1492.8, y: 42, z: -2326 }, PORT = { x: -4346, y: 17.6, z: -43.5, yaw: -0.985 };
const YARD = { x: -3939, z: 1739, yaw: -2.9 }, SILVER = 0xb9bec3, kr = (n) => G.economy?.fmt?.(n) ?? `${n} kr`;
const COLORS = [['Bottle green', 0x1f3d2e], ['Gull grey', 0x8d9296], ['Whatever you have most of', 0xc9863a]];
const inTunnel = () => { const p = G.player, r = nearestRoad(p.x, p.z, 10, (e) => e.car && (e.flag & 8), p.y); return !!r && Math.abs((r.y ?? p.y) - p.y) < 4.5; };
const cond = (c) => Math.max(0, Math.min(1, ((c?.hp ?? 1000) - 150) / 850));

/** The Vento speaks. It has been told that its owner is called Cecilie. */
function voice(d, car) {
  let t = 0, n = 0; const L = ['Cecilie, you are driving faster than the limit.', 'Cecilie, I have noted that.', 'Cecilie, shall I call a friend?', 'I am switching to sport mode. For your safety.', 'Cecilie, this is not like you.']; let hp = car.hp;
  return d.every((dt) => { t -= dt; if (t > 0 || d.p.vehicle !== car) return; if (car.hp < hp - 60) { hp = car.hp; t = 9; car.said = (car.said || 0) + 1; d.aside(() => d.say('The car', ['That was a wall, Cecilie.', 'I have called the workshop. They are crying.', 'We do not have to talk about it.'][(car.said - 1) % 3], 2.4)); return; } hp = car.hp; if (Math.abs(car.speed) > 26 && n < L.length) { t = 28; d.aside(() => d.say('The car', L[n++], 2.6)); } });
}
const vento = (d, q) => { d.clearCars(q.x, q.z, 5); return d.car('vento', q.x, q.z, q.yaw, { color: SILVER, locked: true, y: q.y }); };
/** For later stages: the same car, already ours, with the player in it. */
function mine(d, S, q) { if (S.car && !S.car.removed) return; const c = S.car = vento(d, q); if (!c) return; c.locked = false; c.owner = 'player'; c.hp = Math.max(c.hp ?? 0, G.missions.flags.ventohp ?? 1000); d.seat(d.p, c, 0); }

export default {
  id: 'wrongcar', name: 'Wrong car', letter: 'K', lead: 'tarjei', pay: 1500, after: ['view'], verb: 'Call Kåre', at: () => ({ ...BEACH }),
  message: ['Kåre', 'I hear you are home. There is a car by Bystranda that is not being ... used. Silver. If it should come to Vågsbygd I would not ... ask.'],
  stages: [
    { // ---- the beach ----
      tod: 14.1, at: () => ({ ...BEACH }),
      async run(d, S) {
        const p = d.p; d.law('off'); if (!S.again && (G.tod < 10 || G.tod > 17.5)) { await d.black(0.5); d.time(14.1); d.clear(0.6); } const [a, b] = S.two = [vento(d, bay(0)), vento(d, bay(1))];
        // the owner is swimming; the key is in her shoe, her friend is asleep next to it and wakes up easily
        d.prop('towel', TOWEL.x, TOWEL.z, { yaw: TOWEL.yaw, color: 0x7a2e4a }); d.prop('towel', TOWEL2.x, TOWEL2.z, { yaw: TOWEL2.yaw, color: 0x2f7a6f }); d.prop('parasol', TOWEL2.x - 0.9, TOWEL2.z - 1.3); const sh = away(TOWEL, -0.5, 0.95), key = d.prop('keys', sh.x, sh.z, { color: 0x15181b });
        const nap = S.nap = d.spawn({ role: 'local', name: 'Man with a hat', look: uniform('swimmer', 6, { sex: 'm', age: 0.7, build: 0.9 }), team: 'staff', temper: 'calm', x: TOWEL2.x + 0.9, z: TOWEL2.z + 0.2, yaw: 1.5 }), kid = d.spawn({ role: 'local', name: 'Kiosk queue', team: 'staff', temper: 'calm', x: TOWEL.x + 8, z: TOWEL.z - 5.5, yaw: -1.4 }); nap.job = { k: 'loop', t: 0, clip: 'sleep_ground', yaw: 1.5 }; nap.blind = true; kid.job = { k: 'stand', t: 0, clips: ['idle_phone', 'idle_look'], gap: 3 };
        if (!S.again) await d.scene(async (c) => {
          p.char?.play('phone_call', { upper: true, loop: true, fade: 0.1 }); c.shot({ pos: { x: BEACH.x - 9, z: BEACH.z - 7, h: 1.6 }, to: { x: BEACH.x - 6, z: BEACH.z - 5, h: 1.6 }, at: p, fov: 42, time: 4.4 }); await c.wait(0.6); await c.line('Kåre', 'It is silver. Italian. The owner has not been, let us say...', { sec: 2.6 }); await c.line(p, 'Paying?', { sec: 1 }); await c.line('Kåre', 'I did not say that. I said that he has not been.', { sec: 2.4 });
          c.on(p, { ang: 0.4, dist: 1.7, time: 4.4 }); await c.line(p, 'Does he know that it is being collected?', { sec: 2 }); await c.line('Kåre', 'That is the part where the law is a little bit...', { sec: 2.2 }); const m = { x: (bay(0).x + bay(1).x) / 2, z: (bay(0).z + bay(1).z) / 2 }; if (a && b) { c.shot({ pos: { x: m.x - 1.2, z: m.z + 8.5, h: 1.2 }, to: { x: m.x + 1.2, z: m.z + 7.8, h: 1.2 }, at: { ...m, h: 0.6 }, fov: 34, time: 5.4 }); await c.line(p, 'Kåre. There are two.', { sec: 1.6 }); await c.line('Kåre', 'Then it is the one that...', { sec: 1.6 }); G.audio?.play('ui_back', { vol: 0.5 }); await c.wait(0.7); await c.line(p, 'Kåre?', { sec: 1.2 }); }
        });
        d.goal('Take a silver car', { sub: 'A key on the beach is quieter than a broken lock' }); d.help('A broken lock is loud and people look up. A key is only a key', 7, 'lock'); const got = () => p.vehicle === a || p.vehicle === b; let quiet = false, woken = false; const marks = [a, b].filter(Boolean).map((c) => d.marker({ ref: c, icon: 'car', small: true }));
        const off = d.sneak([nap, kid], { range: 7, ask: 'Is that your towel?', onSeen: (w) => { woken = true; nap.blind = false; w?.say?.('Thief! That is not your shoe!', 2.4); d.crowd('look', { r: 25, sec: 6 }); d.crowd('film', { r: 25, n: 2, sec: 9 }); } });
        d.aside(async () => { let near = 0; d.every((dt) => { if (nap.blind && p.distTo(nap) < 3.2 && !p.sneak && p.speed > 1) { near += dt; if (near > 0.9) { nap.blind = false; nap.job = { k: 'stand', t: 0, clips: ['idle_look'], gap: 3 }; nap.say('Is it raining?', 2); } } }); if (!(await d.use({ x: sh.x, y: key.y, z: sh.z }, 'Take the key from the shoe', { r: 1.6, icon: 'item', clip: 'pickup', sec: 0.8, until: got }))) return; key.remove(); quiet = !woken; off(); const w = a || b; if (w) { w.locked = false; w.owner = 'player'; const f = d.every(() => { w.lightsOn = Math.sin(d.t * 9) > 0; }); G.audio?.play('lock', { x: w.x, y: w.y + 1, z: w.z, vol: 0.8 }); G.after(1.6, () => { f(); if (!w.removed) w.lightsOn = false; }); } marks[1]?.remove(); d.goal('Get into the car that answers'); d.to = w; await d.say(p, 'The key says C. K. on it. It must be somebody\'s initials.'); });
        await d.until(got); d.to = null; off(); marks.forEach((m) => m.remove()); S.car = p.vehicle; S.car.owner = 'player'; G.missions.flags.ventohp = 1000; S.loud = !quiet; if (!quiet) { G.audio?.play('alarm', { x: S.car.x, y: 1.5, z: S.car.z, vol: 0.6 }); d.crowd('look', { r: 30, sec: 5 }); }
        await d.wait(1); await d.talk([['The car', 'Welcome back, Cecilie. Your seat is where you like it.'], ['me', 'Kåre. Who is Cecilie?']]);
      },
    },
    { // ---- the long way round ----
      tod: 14.3, at: () => ({ ...bay(0), x: bay(0).x + 0.4, z: bay(0).z + 5.6, yaw: 1.76 }),
      async again(d, S) { const q = { ...bay(0), x: bay(0).x + 0.6, z: bay(0).z + 6.2, yaw: 1.76 }; mine(d, S, q); S.loud = true; },
      async run(d, S) {
        const p = d.p, car = S.car; if (!car) return; d.law(null); const P = G.police; d.hunt(2, { max: 3, known: { vehicle: true, face: false, outfit: false } }); if (P && 'kVehicle' in P) P.kVehicle = car; d.music('chase', 0.8); const off = voice(d, car), g = d.gauge('paint', 'Paintwork', () => (p.vehicle === car ? { value: cond(car), tone: cond(car) < 0.4 ? 'red' : 'warm' } : null)); d.help('A car they know is worse than a face they know. Tunnels have no windows', 8, 'tunnel');
        d.failIf(() => car.dead || car.hp < 60, 'There is nothing left to paint'); d.aside(async () => { await d.wait(2); await d.talk([['Kåre', 'What colour are the seats?'], ['me', 'White.'], ['Kåre', 'Then it is the other... how far away from it are you?'], ['me', 'I am in it, Kåre. With two police cars.'], ['Kåre', 'Do not come here with them. Take the long bridge. There is a tunnel on the other side where the radio is...'], ['me', 'Is what?'], ['Kåre', 'Exactly.']]); });
        let t = 0, lost = false, chk = 0, under = false; await d.drive(HOLE, { car, r: 45, stop: false, text: 'Lose the police: over Varoddbrua and into the tunnel', label: 'Tunnel', gone: 'There is nothing left to paint', until: () => { if (G.police && !G.police.level) t += G.dt; else t = 0; if (t > 2.5) lost = true; return lost; } });
        if (!lost && P?.level) { d.goal('Stay in the tunnel until they are gone'); await d.until(() => { chk -= G.dt; if (chk <= 0) { chk = 0.25; under = inTunnel(); } const close = G.vehicles?.nearest?.(p.x, p.z, 45, (v) => v.kind?.startsWith?.('police') && !!v.driver); t = under && !close ? t + G.dt : Math.max(0, t - G.dt); hud().meter?.('radio', { label: 'Police radio', value: Math.max(0, 1 - t / 4) }); return t > 4 || !P.level; }, { timeout: 70 }); hud().meter?.('radio', null); P.clear?.('tunnel'); }
        if (P?.lockdown?.mission) P.lockdown = null; off(); g(); d.music(null); G.missions.flags.ventohp = car.hp; await d.talk(lost ? [['me', 'They are gone. I did not even need the bridge.'], ['Kåre', 'Oh. I had already told my wife about the...'], ['me', 'The what?'], ['Kåre', 'Nothing. Drive calmly now.']] : [['me', 'They have stopped looking.'], ['Kåre', 'A police radio in a tunnel is, well.'], ['Kåre', 'Drive calmly now. Like somebody who has a boat.']]); S.passed = true;
      },
    },
    { // ---- hands free ----
      tod: 14.8, at: () => ({ ...PORT }),
      async again(d, S) { mine(d, S, PORT); },
      async run(d, S) {
        const p = d.p, car = S.car; if (!car) return; d.law('off'); if (!S.again) { await d.bring(PORT, { car, tod: Math.max(G.tod, 14.8), hold: true }); await d.clear(0.8); } const off = voice(d, car), g = d.gauge('paint', 'Paintwork', () => (p.vehicle === car ? { value: cond(car) } : null)); let rung = false;
        d.aside(async () => { await d.wait(5); G.audio?.play('phone_ring', { vol: 0.5 }); await d.say('The car', 'Henning is calling. I am answering for you, Cecilie.'); rung = true; const H = 'Henning Grevling'; await d.talk([[H, 'Cecilie. I am just asking. The eleven million. They are in your vault until the fourth?'], ['me', 'Mm.'], [H, 'You sound as if you have a cold.'], ['me', 'Mm-hm.'], [H, 'And nobody has asked about the cabins that are not there?'], ['me', 'Mm-mm.'], [H, 'Good. Drink something warm. And do not lend your car to anybody.'], ['The car', 'Shall I save this conversation, Cecilie?'], ['me', 'Yes, please.']]); S.saved = true; });
        const y = { ...YARD, y: ground(YARD.x, YARD.z) }; await d.drive(y, { car, r: 9, text: 'Bring the car to Klut Bil og Båt in Vågsbygd', label: 'Klut', icon: 'garage', gone: 'There is nothing left to paint' }); off(); g(); G.missions.flags.ventohp = car.hp; G.missions.flags.bankcall = true; void rung;
      },
    },
    { // ---- Klut ----
      tod: 15.2, at: () => ({ ...YARD }),
      async again(d, S) { mine(d, S, YARD); },
      async run(d, S) {
        const p = d.p, car = S.car; if (!car) return; d.law('off'); const q = front('klut', 2.4, -2), K = d.spawn({ role: 'worker', name: 'Kåre', team: 'staff', temper: 'calm', hp: 200, x: q.x, z: q.z, y: q.y, yaw: q.yaw }), share = cond(car), pay = Math.round((1000 + 3500 * share) / 50) * 50; K.friend = p; let pick = 0; const D = 4.1;
        await d.scene(async (c) => {
          if (p.vehicle) G.vehicles.exit(p, { instant: true }); const at = away(q, 1.9, 0.9); p.place(at.x, ground(at.x, at.z, q.y + 0.6), at.z, q.yaw + Math.PI); c.face(K, p); c.face(p, K); car.in && (car.in.brake = 1); c.shot({ pos: { x: car.x + 4.6, z: car.z + 3.4, h: 1.1 }, to: { x: car.x + 3.4, z: car.z + 4.4, h: 1.3 }, at: { x: (car.x + K.x) / 2, z: (car.z + K.z) / 2, h: 0.9 }, fov: 44, time: 3.6 }); await c.wait(0.8);
          await c.line(K, 'That is not the car.', { sec: 1.6 }); await c.line(p, 'It is silver. It was by the beach.', { over: K }); await c.line(K, 'That is the car of Cecilie Krone. She is the whole bank. If anybody sees this here, I am...', { cam: { ang: 0.35, dist: 1.5 }, clip: 'talk_angry' }); await c.line(p, 'You are what?', { over: K, sec: 1.2 }); await c.line(K, share > 0.75 ? 'It is very clean, though.' : share > 0.35 ? 'It has been hit from three sides. By what?' : 'Is that a car door on the back seat?', { cam: { ang: -0.3, dist: 1.6 } }); if (share <= 0.75) await c.line(p, 'By Kristiansand.', { over: K, sec: 1.5 });
          c.over(p, K, { time: 12 }); pick = await d.choose(COLORS.map((x) => x[0]), { sec: 10 }); c.skip = false; await c.line(p, `${COLORS[pick][0]}.`, { cam: { ang: 0.3, dist: 1.6 }, sec: 1.5 }); await c.fade(1, 0.5); for (let i = 0; i < 3; i++) { G.audio?.play('spray', { vol: 0.5 }); G.audio?.play('winch', { vol: 0.3 }); await c.wait(0.55); }
          putCar(car, YARD.x, YARD.z, YARD.yaw, ground(YARD.x, YARD.z) + 0.3); car.repair?.(); car.setColor?.(COLORS[pick][1]); car.owner = 'player'; car.stolen = false; G.police?.forget?.('vehicle'); G.tod += 0.8; const r = away({ x: car.x, z: car.z, yaw: car.yaw }, -D, 0.9), h1 = d.prop('gullhead', r.x, r.z, { solid: false }), r2 = away({ x: car.x, z: car.z, yaw: car.yaw }, -D, 0.35), h2 = d.prop('gullhead', r2.x, r2.z, { solid: false, yaw: 0.5 }); for (const h of [h1, h2]) h.move(h.x, h.y + 0.12, h.z, car.yaw + Math.PI + (h === h2 ? 0.5 : -0.3));
          const k = away({ x: car.x, z: car.z, yaw: car.yaw }, -D - 1.2, -0.7), t2 = away({ x: car.x, z: car.z, yaw: car.yaw }, -D - 1.4, 0.9); c.put(K, { ...k, y: ground(k.x, k.z) }); c.put(p, { ...t2, y: ground(t2.x, t2.z) }); c.face(p, K); c.face(K, p); c.shot({ pos: { x: car.x + 5.2, z: car.z + 3.8, h: 1.3 }, to: { x: car.x + 4.2, z: car.z + 4.8, h: 1.2 }, at: { x: car.x, z: car.z, h: 0.7 }, fov: 40, time: 3.4 }); await c.fade(0, 0.7); await c.wait(1.6);
          await c.line(K, 'These were in the boot. Two gulls. It says "Måkebanken, family day".', { over: p }); await c.line(p, 'Do people wear those? Inside the bank?', { over: K }); await c.line(K, 'Once a year. I do not see why you would...', { cam: { ang: 0.35, dist: 1.5 } }); await c.line(p, 'Keep them for me.', { cam: { ang: -0.35, dist: 1.5 }, sec: 1.4 }); await c.line(K, 'I have not heard that. I have not heard anything since 1998.', { over: p });
        });
        G.missions.flags.heads = true; d.pay(pay, 'Klut Bil og Båt'); d.keep(car); d.goal(null); await d.say(K, `${kr(pay)}. And if anybody asks, the car is...`); await d.say(p, `${COLORS[pick][0].startsWith('What') ? 'Orange' : COLORS[pick][0]}. Yes.`); d.help('Kåre buys, paints and repairs. A new colour makes the police forget a car', 7); d.text('Ida', S.saved || G.missions.flags.bankcall ? 'Eleven million in the vault until the fourth. You got that from a car?' : 'You stole WHAT?');
      },
    },
  ],
  finish(G) { delete G.missions.flags.ventohp; },
};
