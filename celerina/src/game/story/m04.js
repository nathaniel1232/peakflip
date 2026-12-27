// Wrong car. A silver Vento, a dog called Rappen, and a garage without questions.
import { G } from '../../core/G.js';
import { front, doorAt, hud } from '../director.js';

const spot = () => front('kulm', 9, 11);
const bark = (n = 1) => { for (let i = 0; i < n; i++) G.audio?.play('dog_bark', { vol: 0.7, delay: i * 0.28, rate: 1.15 + Math.random() * 0.2 }); };
function spawnCar(d, S) { if (S.car && !S.car.removed) return S.car; const q = spot(); S.car = d.car('corsa', q.x, q.z, q.yaw + 1.57, { parked: true, color: 0xc9ced2 }); return S.car; }

export default {
  id: 'wrong-car', name: 'Wrong car', letter: 'B', lead: 'reto', pay: 0, after: ['room-service'], verb: 'Talk to Bieri', at: () => front('garage', 5, -6),
  message: ['Bieri', 'I have a customer for a silver Vento Corsa. One stands outside the Kuhlhorn every evening. I am only saying that it stands there.'],
  stages: [
    {
      at: () => front('garage', 5, -5), tod: 17.6,
      async run(d, S) {
        const p = d.p; d.law('off'); d.time(17.6); if (p.onSkis) p.toFoot(true); const f = front('garage', 2.2, -6.5), B = S.bieri = d.spawn({ role: 'worker', name: 'Bieri', team: 'staff', temper: 'calm', hp: 200, x: f.x, z: f.z, yaw: f.yaw }); d.place({ ...front('garage', 4, -5.6), yaw: f.yaw + Math.PI });
        if (!S.again) await d.scene(async (c) => { c.face(p, B); c.face(B, p); c.over(p, B, { time: 4.5 }); await c.wait(0.4); await c.line(B, 'I do not steal cars. I am allergic to paperwork.'); await c.line(p, 'But you know somebody.', { cam: { ang: 0.4, dist: 1.4 } }); await c.line(B, 'I know a car. Silver Vento, belongs to a banker, stands outside the Kuhlhorn from six.', { cam: { ang: -0.35, dist: 1.4 }, clip: 'point' }); await c.line(p, 'Habicht.', { cam: { ang: 0.35, dist: 1.2 } }); await c.line(B, 'I did not hear a name. Bring it here without company, and I paint it any colour you like.', { cam: { ang: -0.3, dist: 1.3 }, clip: 'talk_a' }); });
        const car = spawnCar(d, S); if (car) car.locked = true; const q = spot(); await d.reach(q, 26, { text: 'Go to the Hotel Kuhlhorn', label: 'Kuhlhorn', icon: 'car' }); spawnCar(d, S); const v = front('kulm', 5, 4), V = d.spawn({ role: 'guard', name: 'Valet', team: 'guard', temper: 'normal', hp: 60, x: v.x, z: v.z, yaw: v.yaw }); V.job = { k: 'stand', t: 0, clips: ['idle_cold', 'idle_phone', 'smoke'], gap: 5, yaw: v.yaw }; d.help('Wait until nobody looks, or do not care', 5, 'car1'); await d.getIn(S.car, { text: 'Take the silver Vento' });
      },
    },
    { // ---- not alone in the car ----
      save: false,
      async run(d, S) {
        const p = d.p, car = S.car; await d.wait(0.8); bark(2); await d.wait(1.3); await d.say(p, 'That is not the engine.'); bark(1); d.law(null); if (G.police) { G.police.set(2); G.police.lockdown = { max: 3, mission: true }; Object.assign(G.police.known, { vehicle: true }); G.police.kVehicle = car; }
        d.failIf(() => car && car.dead, 'The car is gone. So is the dog\'s basket'); let next = 6, was = car?.hp ?? 0, fast = false; const say = ['The dog looks out of the window.', 'The dog sighs.', 'The dog has found the emergency biscuits.']; d.every((dt) => { if (!car || p.vehicle !== car) return; next -= dt; if (car.hp < was - 25) { was = car.hp; bark(3); next = 5; } was = Math.min(was, car.hp); if (!fast && Math.abs(car.speed) > 30) { fast = true; G.audio?.play('dog_happy', { vol: 0.7 }); d.say('Rappen', 'The dog approves.', 2).catch(() => {}); } if (next < 0) { next = 13 + Math.random() * 9; bark(1); const l = say.shift(); if (l) d.say('Rappen', l, 2.4).catch(() => {}); } });
        d.goal('Lose the police'); d.wait(5).then(async () => { G.audio?.play('phone_ring', { vol: 0.5 }); await d.wait(1.4); await d.say('Dr. Habicht', 'Good evening. You are sitting in my car.'); await d.say(p, 'It drives very well.'); await d.say('Dr. Habicht', 'It is insured. The dog is not. His name is Rappen and he eats at eight.'); }).catch(() => {}); d.help('They look for this car. Get out of their circle, or change the car', 7, 'wanted3'); await d.until(() => !G.police?.level); await d.wait(2);
      },
    },
    { // ---- the dog ----
      at: () => ({ ...spot() }), async again(d, S) { S.again = true; const car = spawnCar(d, S); if (car) { car.locked = false; G.vehicles.enter(d.p, car, 0, { instant: true }); } },
      async run(d, S) {
        const p = d.p; d.law('off'); await d.phone('Dr. Habicht', ['I will wait at the lake with 800 francs. For the dog.', ['me', 'And the car?'], 'The car has never asked me for a walk.']); const k = await d.choose(['Bring the dog back', 'Keep the dog'], { sec: 20 }); G.missions.flags.dog = k === 0 ? 'habicht' : 'nonna';
        if (k === 0) {
          const q = { x: 868, z: 1066 }, H = d.spawn({ role: 'rich', name: 'Dr. Habicht', team: 'staff', temper: 'coward', hp: 200, x: q.x + 4, z: q.z + 3, yaw: 2.4 }); H.job = { k: 'stand', t: 0, clips: ['idle_cold', 'idle_look'], gap: 4 }; await d.reach(q, 9, { text: 'Bring Rappen to the lake', label: 'Dr. Habicht', stop: true }); await d.scene(async (c) => { c.face(H, p); c.on(H, { ang: 0.3, dist: 2, time: 4 }); await c.wait(0.3); bark(2); await c.line(H, 'There he is. Did he eat?'); await c.line(p, 'Your seat, mostly.', { cam: { ang: 0.4, dist: 1.6 } }); await c.line(H, 'I will tell you something for that. On Sunday Sternberg signs. After that the hut, the lift and the forest belong to her.', { cam: { ang: -0.35, dist: 1.4 } }); await c.line(H, 'And where the money comes from is locked in my cellar. I should not have said cellar.', { cam: { ang: 0.3, dist: 1.25 } }); }); d.pay(800, 'Dog returned'); H.goTo(q.x + 40, q.z + 20, {}).catch?.(() => {});
        } else { await d.phone('Nonna', ['A dog? What does it eat?', ['me', 'Leather, so far.'], 'Then it can stay. Bring it on Sunday. I have a sofa from Sternberg\'s people.']); }
        if (p.vehicle !== S.car) await d.getIn(S.car, { text: 'Get back into the Vento' }); const g = front('garage', 7, 5); await d.reach(g, 8, { text: 'Bring the car to Bieri', label: 'Garage Bieri', icon: 'garage', route: true });
        const B = d.spawn({ role: 'worker', name: 'Bieri', team: 'staff', temper: 'calm', hp: 200, ...front('garage', 1.8, 1.4) }); B.say('Inside, inside. Before somebody admires it.', 3); const c0 = d.spot('garage', 'carSpot'); if (!c0.missing) await d.reach(c0, 3.4, { text: 'Drive in', icon: 'car', stop: true }); await d.black(0.6); const col = [0xb3261e, 0x1f3a5c, 0x1d2a22, 0xe7b53a]; const pick = await d.choose(['Signal red', 'Night blue', 'Dark green', 'Taxi yellow'], { sec: 20 }); S.car?.setColor?.(col[pick] ?? col[0]); S.car?.repair?.(); G.police?.forget?.('vehicle'); await d.wait(0.6); await d.clear(0.8); G.audio?.play('spray', { vol: 0.5 });
        await d.say(B, 'New colour, new plate, new life. The customer changed his mind, by the way. You can keep it.'); d.pay(1200, 'Bieri'); if (S.car) { S.car.stolen = false; S.car.owner = 'player'; d.keep(S.car); } (G.garage ||= { cars: [] }); G.missions.flags.garage = true; await d.say(B, 'Bring me others. I pay by the kilo, a little more if they have doors.'); d.help('Bieri buys stolen cars and snowmobiles, and paints yours so nobody recognises it', 8, 'garage1');
      },
    },
  ],
};
void doorAt; void hud;
