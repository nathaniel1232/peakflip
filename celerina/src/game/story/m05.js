// Ice derby. A rope, a snowmobile and a handshake that is worth more than the prize.
import { G } from '../../core/G.js';
import { front, hud } from '../director.js';
import { Skijor } from '../skijor.js';
import { SURF } from '../../world/heightfield.js';

const camp = (d = 10, s = 0) => front('whiteturf', d, s), PAY = [3000, 1500, 800];
const SAY = {
  up: ['The lift man is coming!', 'He overtakes! With a rope and no insurance!', 'Somebody has oiled the lift man!', 'Look at him. He does this between two repairs.'],
  down: ['And there goes the lift man. Backwards.', 'The lift man looks at the view.', 'He is waiting for the next lift, I think.'],
  fall: ['He is examining the ice. Very thorough.', 'That is not how you hold a rope.', 'The ice is fine, thank you for asking.'],
  last: ['Last lap! Hold on to your champagne!'],
};

export default {
  id: 'ice-derby', name: 'Ice derby', letter: 'M', lead: 'reto', pay: 0, after: ['wrong-car'], verb: 'Talk to Mila', at: () => camp(13, 3),
  message: ['Mila', 'Sternberg gives a race on the lake. Skiers behind snowmobiles. The first three get to shake her hand. I would like you to shake it slowly.'],
  stages: [
    {
      at: () => ({ ...camp(13, 2), yaw: camp().yaw + Math.PI }), tod: 13.1,
      async run(d, S) {
        const p = d.p; d.law('off'); d.time(13.1); d.weather('fair'); if (p.onSkis) p.toFoot(true); const f = camp(14, 4), M = d.join({ x: f.x, z: f.z, yaw: f.yaw + 2.4, onSkis: false }, { follow: false, scripted: true }), speaker = (t, m) => d.say('Race speaker', t, 0, m || 'happy').catch(() => {});
        if (!S.again) await d.scene(async (c) => {
          d.place({ ...camp(13, 2.4), yaw: camp().yaw }); c.face(p, M); c.face(M, p); c.over(M, p, { time: 4.4, side: -1 }); await c.wait(0.4); await c.line(M, 'I drive. You hold the rope.', { cam: { ang: 0.4, dist: 1.5 } }); await c.line(p, 'Do you know how to drive one of these?', { over: M }); await c.line(M, 'I have been watching for ten minutes.', { cam: { ang: 0.35, dist: 1.35 }, clip: 'shrug' });
          await c.line(p, 'And if I win?', { cam: { ang: -0.4, dist: 1.4 } }); await c.line(M, 'Then Sternberg shakes your hand and smiles for the cameras. Her bag hangs on the left side. So do I.', { cam: { ang: 0.3, dist: 1.25 } }); await c.line(M, 'The first three is enough. I am not romantic.', { cam: { ang: -0.35, dist: 1.4 } });
        });
        await d.black(0.5); const R = new Skijor({ laps: 2, driver: M, level: Math.max(0.35, 1 - (d.tries || 0) * 0.3), spawn: (o) => d.spawn(o), car: (...a) => d.car(...a) }); d.offs.push(() => { if (R.state !== 'gone') R.dispose(); }); d.every((dt) => R.update(dt)); p.still = true; await d.wait(0.5); await d.clear(0.7); const g = R.me.skier, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), y = p.y;
        if (!S.again) await d.scene(async (c) => {
          c.shot({ pos: [p.x + sy * 44 + cy * 7, y + 1.3, p.z + cy * 44 - sy * 7], to: [p.x + sy * 20 + cy * 8, y + 1.5, p.z + cy * 20 - sy * 8], at: [p.x + sy * 8, y + 1.1, p.z + cy * 8], fov: 34, time: 6.4, dof: 0.6 }); await c.line('Race speaker', 'Ladies, gentlemen, shareholders. Two laps on the ice.'); await c.line('Race speaker', 'Elbows are allowed. Lawyers are not.'); c.on(R.me.driver || g, { ang: 0.5, dist: 2.2, time: 2.4 }); await c.line(M, 'Hold tight, lift man.');
        }); p.still = true;
        d.goal('Finish in the first three'); await d.with(Promise.resolve(hud().countdown?.(3))); p.still = false; R.go(); G.audio?.play('race_start', { vol: 0.8 }); G.audio?.music?.set?.('chase', 0.9); d.help('{left} and {right} swing you out on the rope', 5, 'sj1'); d.wait(8).then(() => d.help('Ski between the flags and Mila gets faster', 6, 'sj2')).catch(() => {}); d.wait(19).then(() => d.help('{attack} for your elbows', 5, 'sj3')).catch(() => {});
        let place = R.me.place, quiet = 7, falls = 0, last = false; const used = {}, call = (k) => { const l = SAY[k], i = (used[k] = (used[k] ?? -1) + 1); if (l[i % l.length] && quiet <= 0) { quiet = 8; speaker(l[i % l.length]); } }; d.every((dt) => { if (R.state !== 'race') return; quiet -= dt; const m = R.me; if (m.falls > falls) { falls = m.falls; quiet = 0; call('fall'); } else if (m.place < place) call('up'); else if (m.place > place) call('down'); place = m.place; if (!last && m.lap === R.laps) { last = true; quiet = 0; call('last'); } });
        await d.until(() => R.state === 'done'); G.slow(0.4, 1.1); G.audio?.play('race_end', { vol: 0.8 }); G.audio?.music?.set?.('none'); S.place = R.place; if (R.place > 3) { await d.wait(1.2); d.fail('Only the first three get to shake her hand'); } speaker(['The lift man! The lift man wins! Somebody hold my fur!', 'Second! By the length of a rope!', 'Third place! Still on the podium, still on his feet!'][R.place - 1]); await d.wait(2.6); await d.black(0.8); p.still = false; R.dispose(); G.missions.flags.derby = R.place;
      },
    },
    { // ---- the handshake ----
      at: () => camp(8, 0),
      async run(d, S) {
        const p = d.p; d.law('off'); const place = S.place || G.missions.flags.derby || 1, C = camp(6.6, 0), yaw = C.yaw, s = Math.sin(yaw), c0 = Math.cos(yaw), at = (f, l) => ({ x: C.x + s * f + c0 * l, z: C.z + c0 * f - s * l }), step = [[0, 0.62], [1.02, 0.42], [-1.02, 0.28]], y = G.world.topAt(C.x, C.z); d.prop('podium', C.x, C.z, { yaw, y });
        for (const [u, h] of step) { const q = at(0, u), t = G.world.addPlatform({ x: q.x, z: q.z, rot: yaw, w: 1, d: 0.9, y: y + h, surface: SURF.WOOD }); d.offs.push(() => G.world.removePatch(t)); }
        if (p.onSkis) p.toFoot(true); const on = (i, who) => { const q = at(0, step[i][0]); who.place(q.x, y + step[i][1], q.z, yaw); if (who.foot) who.foot.reset(q.x, q.z, yaw, y + step[i][1]); }; on(place - 1, p); [0, 1, 2].filter((i) => i !== place - 1).forEach((i) => { const n = d.spawn({ role: 'racer', name: 'Rider', ...at(3, i) }); n.job = { k: 'stand', t: 0, yaw, clips: ['clap', 'wave'], gap: 5 }; on(i, n); });
        const me = at(1.25, step[place - 1][0]), L = d.spawn({ role: 'rich', name: 'Leontine Sternberg', team: 'staff', temper: 'calm', hp: 300, ...me, yaw: yaw + Math.PI }), m = at(1.75, step[place - 1][0] - 0.85), M = d.join({ ...m, yaw: yaw + 2.6, onSkis: false }, { follow: false, scripted: true }), sp = d.spawn({ role: 'rich', name: 'Race speaker', ...at(0.6, 2.4), yaw: yaw + 0.5 }); sp.char?.hold?.('microphone', 'R'); d.prop('cup', at(0.9, -2.1).x, at(0.9, -2.1).z, { yaw });
        const crowd = []; for (let i = 0; i < 11; i++) { const a = -1.05 + i * 0.21, r = 5 + (i % 3) * 0.9, q = at(Math.cos(a) * r, Math.sin(a) * r), n = d.spawn({ role: ['rich', 'tourist', 'barguest'][i % 3], ...q, yaw: Math.atan2(C.x - q.x, C.z - q.z) }); n.job = { k: 'stand', t: 0, yaw: n.yaw, clips: ['clap', 'film', 'cheer', 'idle_cold'], gap: 3 }; crowd.push(n); }
        await d.wait(0.4); d.clear(0.9).catch(() => {});
        await d.scene(async (c) => {
          const w = at(9.5, 4.2), w2 = at(7.2, 3.1); c.shot({ pos: [w.x, y + 2.3, w.z], to: [w2.x, y + 2, w2.z], at: [C.x, y + 1.5, C.z], fov: 40, time: 5.4 }); await c.line(sp, ['First place, with a rope and without a contract: Reto Caduff!', 'Second place, and first in the hearts of the lift company: Reto Caduff!', 'Third place, which is also a place: Reto Caduff!'][place - 1]);
          await c.line(L, 'Caduff. I remember that name. You fell so beautifully.', { cam: { ang: 0.35, dist: 1.5 }, look: p }); await c.line(p, 'The binding opened at a hundred and thirty.', { cam: { ang: -0.3, dist: 1.4, h: 1.5 } }); await c.line(L, 'It was a test. Tests have results.', { cam: { ang: 0.25, dist: 1.2 } }); p.char?.play('wave', { upper: true });
          const b = at(2.6, step[place - 1][0] - 1.9); c.shot({ pos: [b.x, y + 1.25, b.z], at: [m.x * 0.6 + me.x * 0.4, y + 1.0, m.z * 0.6 + me.z * 0.4], fov: 30, time: 3.6, dof: 2 }); M.char?.play('steal_grab', { fade: 0.15 }); await c.wait(0.6); await c.line(L, 'On Sunday I buy your grandmother\'s view. Smile. They are taking pictures.');
          await c.line(p, 'You have a firm handshake.', { cam: { ang: 0.35, dist: 1.3, h: 1.5 } }); await c.line(L, 'I am counting your fingers. One never knows.', { cam: { ang: -0.3, dist: 1.25 }, clip: 'laugh' }); await c.fade(1, 0.6);
          const q = camp(20, 14); c.put(p, { x: q.x, z: q.z, yaw: q.yaw }); c.put(M, { x: q.x + s * 1.3, z: q.z + c0 * 1.3, yaw: q.yaw + Math.PI }); c.face(p, M); c.face(M, p); await c.wait(0.3); c.over(p, M, { time: 6 }); await c.fade(0, 0.6); M.char?.hold?.('phone', 'R');
          await c.line(M, 'Six seconds. I needed four.', { cam: { ang: 0.35, dist: 1.4 } }); await c.line(p, 'What do we have?', { cam: { ang: -0.4, dist: 1.5 } }); await c.line(M, 'Her telephone. The code is her own birthday. She sent herself flowers.', { over: p }); await c.line(M, 'On Saturday Habicht pays her for Sunday. Cash, in two bags, by road, over the pass.', { cam: { ang: 0.3, dist: 1.25 } }); await c.line(p, 'And if the road is closed?', { over: M }); await c.line(M, 'Then it goes over the mountain. With the cable car.', { cam: { ang: -0.35, dist: 1.3 } }); await c.line(p, 'I repair that cable car.', { cam: { ang: 0.35, dist: 1.2 } }); await c.line(M, 'I know. Why do you think I drive you around?', { cam: { ang: 0.3, dist: 1.2 }, clip: 'laugh' });
        }); M.char?.hold?.(null, 'R'); d.pay(PAY[place - 1], 'Ice derby'); if (place === 1) d.loot('Golden marmot', 900, 'marmot');
      },
    },
  ],
};
