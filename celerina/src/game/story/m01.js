// First run. Down the mountain to Nonna's hut, throw the movers out, get the paper back.
import { G } from '../../core/G.js';
import { front, onPiste, hud } from '../director.js';
import { pisteById, landmark, PISTES } from '../../world/layout.js';
import { clamp } from '../../core/math.js';

const TOP = () => ({ ...onPiste(pisteById.nair, 26, 0), skis: true });
const hut = (out, side = 0) => front('hutte', out, side);
/** The hut people and things, wherever the player comes in. */
function setHut(d, S) {
  if (S.nonna && !S.nonna.removed) return; const at = (o, s, y = 0) => { const q = hut(o, s); return { x: q.x, z: q.z, yaw: q.yaw + y }; };
  S.nonna = d.spawn({ role: 'nonna', name: 'Nonna', hp: 400, temper: 'hero', strength: 0.7, ...at(2.4, 1.6) }); S.nonna.friend = G.player; S.stove = d.prop('stove', at(5.2, -0.8).x, at(5.2, -0.8).z, { yaw: hut(0).yaw + 0.5 }); d.prop('crate', at(6.8, -3.4).x, at(6.8, -3.4).z, { yaw: 0.4 }); d.prop('crate', at(7.7, -3.1).x, at(7.7, -3.1).z, { yaw: 1.1 });
  S.men = [d.spawn({ role: 'mover', name: 'Mover', team: 'foe', temper: 'hero', hp: 58, strength: 0.6, ...at(6.1, 0.3, 3.4) }), d.spawn({ role: 'mover', name: 'Foreman', team: 'foe', temper: 'hero', hp: 74, strength: 0.7, ...at(4.4, -1.9, 1.2) })];
  S.third = d.spawn({ role: 'suit', name: 'Man with the paper', team: 'foe', temper: 'coward', hp: 90, skis: true, ...at(8.2, 3.6, 2.6) }); S.third.job = { k: 'stand', t: 0, yaw: hut(0).yaw + Math.PI, clips: ['idle_look', 'idle_phone'], gap: 5 };
}

export default {
  id: 'first-run', name: 'First run', letter: 'N', lead: 'reto', pay: 200, at: () => TOP(), after: [],
  stages: [
    { // ---- the top of Piz Nair, ten to eight ----
      at: TOP, tod: 7.83,
      async again(d, S) { S.short = true; },
      async run(d, S) {
        const p = d.p; G.tod = 7.83; G.weather?.force?.('clear', 900, true); d.place(TOP(), { skis: true }); d.law('off'); setHut(d, S);
        if (!S.short) await d.scene(async (c) => {
          const y = p.yaw, sx = Math.sin(y), cx = Math.cos(y); G.fade(0, 1.4); p.char?.play('phone_call', { upper: true, loop: true, fade: 0.01 }); const back = [p.x - sx * 5.5 - cx * 2.2, p.y + 2.1, p.z - cx * 5.5 + sx * 2.2];
          c.shot({ pos: back, to: [back[0] + sx * 1.3, back[1] - 0.25, back[2] + cx * 1.3], at: [p.x + sx * 9, p.y + 1.1, p.z + cx * 9], fov: 46, time: 5.2, shake: 0.5 }); await c.wait(1); await c.line(G.player, 'Nonna. It is not even eight.'); hud().subtitle('Nonna', 'Two men are in my kitchen. They are carrying out the stove.', 3.4); G.audio?.say?.({ name: 'Nonna', phone: true, sex: 'f', id: 78 }, 'angry', 3.6); await c.wait(1.1);
          c.on(p, { ang: 0.6, dist: 2, h: 1.5, fov: 32, time: 5.4, push: 0.25, dof: 1.5 }); await c.wait(2.3); await c.line(p, 'Which men?'); hud().subtitle('Nonna', 'Ugly ones. Come.', 1.8); await c.wait(1.7); p.char?.stop?.(0.2);
        }); else G.fade(0, 0.8);
        d.goal('Ski down to the Alp Giop hut'); d.help('Hold {up} to push off, {left} {right} to turn', 6, 'ski1'); const n = [[210, 'Nonna', 'They have the table now.'], [560, 'Nonna', 'One of them is eating my Bündnerfleisch.'], [900, 'Nonna', 'Now he asks if there is mustard. Mustard, Reto.'], [1330, 'Nonna', 'They found the good plates. Hurry.'], [1750, 'Nonna', 'I gave one a slap. He said thank you.']], t = [[90, '{down} to brake, {sprint} to skate for more speed', 'ski2'], [420, 'Hold {jump} and let go to jump', 'ski3'], [760, 'Hold {focus} to slow the world down when it gets tight', 'ski4']];
        const run = () => { const a = pisteById.nair.path.near(p.x, p.z, 120), b = pisteById.salastrains.path.near(p.x, p.z, 120); return a ? a.s : b ? 1650 + b.s : -1; }; let far = 0; const off = d.every(() => { far = Math.max(far, run()); if (n.length && far > n[0][0]) { const l = n.shift(); d.say(l[1], l[2]).catch(() => {}); } if (t.length && far > t[0][0]) { const l = t.shift(); if (p.mode === 'ski') d.help(l[1], 5, l[2]); } });
        const q = hut(11, 1); await d.reach(q, 20, { label: 'Alp Giop', icon: 'nonna' }); off();
      },
    },
    { // ---- the stove ----
      at: () => ({ ...hut(17, 3), yaw: hut(0).yaw + Math.PI, skis: false }),
      async run(d, S) {
        const p = d.p; d.law('off'); setHut(d, S); const [a, b] = S.men, N = S.nonna; if (p.onSkis) { p.ski.vx *= 0.3; p.ski.vz *= 0.3; }
        await d.scene(async (c) => {
          const m = hut(9.4, 0.6); if (p.onSkis) p.toFoot(true); p.place(m.x, G.world.topAt(m.x, m.z), m.z, m.yaw + Math.PI); c.face(a, N); c.face(b, N); c.face(N, b); const e = hut(12.5, 5.5), l = hut(3.2, -0.6); c.shot({ pos: [e.x, G.world.topAt(e.x, e.z) + 1.9, e.z], to: [e.x - 0.6, G.world.topAt(e.x, e.z) + 1.7, e.z - 0.6], at: [l.x, N.y + 1.2, l.z], fov: 40, time: 3.4 }); await c.wait(0.7);
          await c.line(N, 'This one walked over my clean floor. In boots.', { mood: 'angry', clip: 'talk_angry' }); await c.line(b, 'The hut stands on Sternberg land now, madam. We have a paper.', { over: N, clip: 'shrug' }); await c.line(N, 'I also have a paper. I wrap fish in it.', { cam: { ang: -0.35, dist: 1.5 }, mood: 'angry' });
          c.face(a, p); c.face(b, p); await c.line(p, 'Put the stove back.', { cam: { ang: 0.4, dist: 1.6 } }); await c.line(a, 'Or what?', { over: p }); await c.wait(0.4);
        });
        d.goal('Throw them out'); G.audio?.music?.set?.('tension', 0.7); d.help('{attack} to hit, hold it for a hard one', 5, 'fight1'); G.after(7, () => d.help('Hold {aim} to face somebody. Tap {jump} to slip a punch', 6, 'fight2')); for (const m of S.men) { m.foe = true; m.mark = d.marker({ ref: m, icon: 'foe', tone: 'red', small: true }); m.attack(p); } S.third.job = { k: 'stand', t: 0, clips: ['idle_look'], gap: 2 };
        N.job = null; d.wait(9).then(() => { if (!d.dead && N.able) { const f = S.men.find((m) => m.able); if (f) { N.weaponId = 'baton'; N.attack(f); N.say('Out of my kitchen.', 2); } } }).catch(() => {}); await d.down(S.men); if (N.act?.k === 'attack') { G.ai.release(N); N._calm(); }
      },
    },
    { // ---- the man with the paper ----
      at: () => { const s = pisteById.salastrains.path.near(landmark.hutte.x, landmark.hutte.z, 200)?.s ?? 797; return { ...onPiste(pisteById.salastrains, s - 6, 2), skis: true }; },
      async run(d, S) {
        const p = d.p, P = pisteById.salastrains, T0 = P.path.near(landmark.hutte.x, landmark.hutte.z, 200)?.s ?? 797; d.law('off'); setHut(d, S); const T = S.third, N = S.nonna; T.name = 'Sternberg clerk'; T.topSki = 24; const go = onPiste(P, T0 + 16, -2); if (S.again) { for (const m of S.men) d.remove(m); S.men = []; }
        T.place(go.x, G.world.topAt(go.x, go.z), go.z, go.yaw); T.toSkis(true); T.skiRun(P, T0 + 16, { speed: 10, wide: 0.35, stop: false }); T.job.v = 10; T.temper = 'coward'; T.bark = () => {};
        N.say('He has the deed. Reto, the deed.', 2.6); d.say(N, 'He has the deed. Reto, the deed!', 2.4, 'angry').catch(() => {}); S.mark = d.marker({ ref: T, icon: 'foe', tone: 'red', route: false, label: 'The deed' }); d.goal('Catch the man with the deed'); if (!p.onSkis) d.help('{ride} to step into your skis', 5, 'skis'); G.audio?.music?.set?.('chase', 0.8);
        let line = 0, told = false, second = false; const say = ['I only carry the papers!', 'I get paid by the hour!', 'I have a bad knee!', 'Can we not do this by email?']; d.every((dt) => { // he keeps just ahead, and gets tired
          if (T.removed || T.ko || T.mode === 'down') return; const dist = T.distTo(p), j = T.job; if (j?.k === 'ski') { const lead = dist < 9 ? 1.6 : dist < 25 ? 0.2 : dist > 70 ? -6 : -2.4; j.v = clamp(Math.max(8.5, (p.mode === 'ski' ? p.speed : 4) + lead - Math.min(4, d.t * 0.045)), 6.5, 23); } else if (!second && !T.act) { second = true; const q = pisteById.dorf; if (q.path.near(T.x, T.z, 160)) T.skiRun(q, null, { speed: 11, wide: 0.3, stop: true }); else T.skiTo(p.x, p.z); } line -= dt; if (line <= 0 && dist < 22) { line = 5 + Math.random() * 3; const l = say.shift(); if (l) T.say(l, 2.2); } if (!told && dist < 12 && p.mode === 'ski') { told = true; d.help('{attack} to swing your pole, or just run into him', 5, 'polehit'); }
        }); const lost = d.failIf(() => !T.removed && T.mode !== 'down' && !T.ko && T.distTo(p) > 330, 'The deed is gone'); await d.until(() => T.ko || T.dead || T.mode === 'down' || (T.mode === 'foot' && T.distTo(p) < 4 && d.t > 12) || T.act?.k === 'handsup'); lost(); T.persist = true; S.mark.remove(); T._finish(false); T.act = null; T.quit = true; const x = T.x + (p.x > T.x ? 0.9 : -0.9), z = T.z + 0.7; await d.wait(0.7); const paper = d.prop('paper', x, z, { yaw: 1 }); G.audio?.music?.set?.('none');
        await d.use({ x, z, y: paper.y }, 'Pick up the deed', { text: 'Take the deed back', r: 2.4, clip: 'pickup', sec: 0.9, icon: 'item' }); paper.remove(); if (T.able || T.mode === 'down') { T.surrender?.(6); }
        if (T.distTo(p) < 12 && !T.ko) await d.say(T, 'Take it. Tell your grandmother she hits very hard.', 0, 'scared'); await d.phone('Nonna', ['The stove is back. It has a scratch.', ['me', 'Who sent them, Nonna?'], 'Leontine Sternberg. She wants a private piste where my kitchen is.', ['me', 'She can want.'], 'Good boy. Eat something.']);
      },
    },
  ],
  finish() { G.weather?.release?.(); },
};
void PISTES;
