// Happy hour. Meet Mila, drink, dance, a brawl, and out before the paperwork.
import { G } from '../../core/G.js';
import { front, hud } from '../director.js';

const door = (d = 8, s = 0) => front('vollgas', d, s);
function inside(d, S) { // the people this mission needs in the bar
  const st = (i) => d.spot('vollgas', 'stools', i); S.seat = S.seat || st(2); S.seatM = S.seatM || st(3); S.onna = S.onna?.removed === false ? S.onna : d.staff('vollgas', 'bartender', { role: 'bartender', name: 'Onna' }); S.onna.name = 'Onna'; for (const q of [S.seat, S.seatM]) if (q.taken) { G.ai.remove(q.taken); q.taken = null; }
}
const mila = (d, q) => { const n = d.join({ x: q.x, y: q.y, z: q.z, yaw: q.rot || 0, onSkis: false }, { follow: false, scripted: true }); return n; };

export default {
  id: 'happy-hour', name: 'Happy hour', letter: 'O', lead: 'reto', pay: 150, after: ['first-run'], allowDrunk: true, at: () => door(6, 3), verb: 'Go in for a drink', message: ['Onna', 'You threw two men off a terrace with a stove? Come by Vollgas. The first one is on the house.'],
  stages: [
    {
      at: () => ({ ...door(8), yaw: door().yaw + Math.PI }), tod: 16.1,
      async run(d, S) {
        const p = d.p; await d.black(0.5); if (p.onSkis) p.toFoot(true); d.time(16.1); d.law('off'); d.place({ ...door(8), yaw: door().yaw + Math.PI }); await d.wait(0.6); inside(d, S); const M = mila(d, S.seatM); M.job = { k: 'sit', t: 0, seat: S.seatM, clips: ['sit_talk', 'drink_beer'] }; M.char?.hold('cocktail', 'R'); G.audio?.music?.set?.('bar', 0.8); await d.clear(0.8);
        await d.use(S.seat, 'Sit down at the bar', { text: 'Find a place at the bar', r: 1.7 }); if (!S.seat.missing) p.sit(S.seat);
        await d.scene(async (c) => {
          c.face(S.onna, p); c.over(p, S.onna, { side: -1, time: 5 }); S.onna.char?.play('serve_bar', { fade: 0.2 }); await c.line(S.onna, 'There he is. The man who threw out a stove.', { mood: 'calm' }); await c.line(p, 'The stove stayed. The men left.', { cam: { ang: 0.35, dist: 1.4 } }); await c.line(S.onna, 'On the house. The next one costs nine francs, like the air in here.', { over: p, clip: 'serve_bar' }); p.char?.hold('beer', 'R'); p.char?.play('drink_beer', { upper: true }); p.drink('beer'); await c.wait(1.2);
          await c.line(M, 'Grey jackets, badly ironed. Those were Sternberg people.', { cam: { ang: -0.4, dist: 1.35 }, look: p }); await c.line(p, 'And you are?', { over: M }); await c.line(M, 'Mila. I clean at the Palace. You would be amazed what people leave lying around.', { cam: { ang: -0.3, dist: 1.25 }, look: p }); await c.line(p, 'I fix lifts. You would be amazed how often they stop.', { cam: { ang: 0.4, dist: 1.4 }, look: M }); await c.line(M, 'I do not talk business with sober people. Onna. Three each.', { cam: { ang: -0.35, dist: 1.3 }, clip: 'sit_talk' });
        });
        d.goal('Keep up with Mila'); const r = await d.mini('drink', { rounds: 3, rival: 'Mila' }); for (let i = 0; i < 3; i++) p.drink('shot'); if (p.drunk > 0.8) p.drunk = 0.8; p.char?.hold(null, 'R'); await d.say(M, r?.win ? 'Fine. You can hold a glass. Can you hold a rhythm?' : 'You drink like a tourist. Do you dance like one too?'); const k = await d.choose(['Dance with her', 'Talk business'], { sec: 12 });
        if (k === 0) { p.stand(); M._finish(false); M.job = null; const a = d.spot('vollgas', 'dance', 0), b = d.spot('vollgas', 'dance', 1); M.mode = 'foot'; d.place({ x: a.x, y: a.y, z: a.z, yaw: a.rot || 0 }); d.place({ x: b.x, y: b.y, z: b.z, yaw: Math.atan2(a.x - b.x, a.z - b.z) }, { who: M }); M.anim('dance_b', { loop: true }); p.char?.play('dance_a', { loop: true, fade: 0.2 }); p.foot.yaw = p.yaw = Math.atan2(b.x - a.x, b.z - a.z); p.busy = 60; const q = await d.mini('dance', { sec: 22 }); p.busy = 0; p.char?.stop(0.3); M.char?.stop(0.3); await d.say(M, (q?.score ?? 0) > 0.6 ? 'All right. The lift man can move.' : 'That was not dancing. That was falling with music.'); S.danced = true; } else await d.say(M, 'Straight to business. How Swiss.');
        await d.say(M, 'Leontine Sternberg keeps her papers in room 214. I dust that room.');
      },
    },
    { // ---- the brawl ----
      at: () => null, async again(d, S) { d.place({ ...door(8), yaw: door().yaw + Math.PI }); inside(d, S); const a = d.spot('vollgas', 'dance', 0), b = d.spot('vollgas', 'dance', 1); d.place({ x: a.x, y: a.y, z: a.z, yaw: a.rot || 0 }); mila(d, b); d.p.drunk = 0.4; },
      async run(d, S) {
        const p = d.p; d.law('off'); inside(d, S); const M = d.other || mila(d, d.spot('vollgas', 'dance', 1)), e = d.spot('vollgas', 'entry'); if (p.mode === 'sit') p.stand(); if (M.mode === 'sit') { M._finish(false); G.ai._leaveSeat(M); M.job = null; } M.char?.hold(null, 'R'); const E = (f, s) => ({ x: e.x + Math.sin(e.rot || 0) * f + Math.cos(e.rot || 0) * s, z: e.z + Math.cos(e.rot || 0) * f - Math.sin(e.rot || 0) * s, y: e.y, yaw: e.rot || 0 });
        const B = d.spawn({ role: 'bouncer', name: 'Blaise', team: 'foe', temper: 'hero', hp: 150, strength: 1.15, ...E(0.4, 0) }), men = [d.spawn({ role: 'mover', name: 'Mover', team: 'foe', temper: 'hero', hp: 56, strength: 0.6, ...E(0.1, -1) }), d.spawn({ role: 'mover', name: 'Mover', team: 'foe', temper: 'hero', hp: 56, strength: 0.6, ...E(0.1, 1) }), d.spawn({ role: 'mover', name: 'Foreman', team: 'foe', temper: 'hero', hp: 64, strength: 0.65, ...E(-0.9, 0.3) })]; G.audio?.music?.set?.('none');
        await d.scene(async (c) => {
          c.on(B, { ang: 0.1, dist: 2.6, h: 1.3, look: 1.45, time: 4.4, push: 0.5 }); c.face(B, p); await c.wait(0.5); await c.line(B, 'Which one of you hurt my colleague with a grandmother?', { mood: 'angry' }); c.face(p, B); c.face(M, B); await c.line(p, 'The grandmother hurt him by herself.', { cam: { ang: -0.35, dist: 1.5 } }); await c.line(S.onna, 'Not in here. Whoever breaks a glass pays for it.', { cam: { ang: 0.3, dist: 1.6 }, mood: 'angry' }); await c.line(M, 'How much is a glass?', { cam: { ang: 0.35, dist: 1.4 } }); await c.line(S.onna, 'Nine francs.', { cam: { ang: 0.3, dist: 1.5 } }); await c.line(M, 'I have a twenty.', { cam: { ang: 0.3, dist: 1.25 }, clip: 'shrug' });
        });
        M.weaponId = 'bottle'; M.char?.hold('champagne', 'R'); M.attack(men[0]); M.scripted = false; G.audio?.music?.set?.('bar', 1); d.goal('Win the argument'); for (const m of [...men, B]) { m.foe = true; m.mark = d.marker({ ref: m, icon: 'foe', tone: 'red', small: true }); } men.forEach((m, i) => { d.wait(0.3 + i * 0.7).then(() => m.able && m.attack(i === 0 ? M : p)).catch(() => {}); }); if (!p.inv.bottle) { p.give('bottle'); d.help('There is a champagne bottle in your weapon wheel. Hold {wheel}', 6, 'wheel1'); }
        for (const n of G.ai.crowd.room('vollgas')) if (n.able && !n.team && Math.random() < 0.7) { G.after(Math.random() * 3, () => { if (!n.able) return; if (n.mode === 'sit') G.ai._leaveSeat(n); n.job = null; if (n.temper === 'hot') n.attack(men.find((m) => m.able) || B); else if (Math.random() < 0.4) n.film(p, 14); else n.char?.play('cheer', { loop: true }); }); }
        d.wait(6).then(() => { if (B.able) { B.say('I just had this jacket cleaned.'); B.attack(p); } }).catch(() => {}); await d.down([...men, B]); if (G.economy) { const n = 9 * (2 + Math.floor(Math.random() * 6)); G.economy.add(-Math.min(n, G.economy.cash), 'Broken glasses'); }
      },
    },
    { // ---- the back way ----
      save: false,
      async run(d, S) {
        const p = d.p; inside(d, S); const M = d.other; d.law(null); await d.say(S.onna, 'Somebody has called the police. Out the back, both of you.'); G.police?.set?.(1); if (G.police) G.police.lockdown = { max: 2, mission: true }; const w = d.spot('vollgas', 'wardrobe'), b = w.missing ? d.spot('vollgas', 'backdoor') : w; d.help('The police only know what a witness told them: your jacket and your face', 7, 'wanted1');
        await d.use(b, 'Borrow a jacket', { text: 'Take a jacket from the cloakroom', r: 1.9, clip: 'pickup', sec: 0.8 }); const l = G.leads.random?.(Math.random, 'tourist'); if (l) G.leads.wearLook(l, 'borrowed'); else { p.outfit = 'borrowed'; G.events.emit('outfit', {}); } G.police?.forget?.('outfit'); if (M) { M.scripted = false; M.follow(p); M.say('Suits you. Whose is it?', 2.5); }
        d.goal('Get away from the searched area', { sub: 'Do not run past an officer' }); await d.until(() => !G.police?.level); await d.wait(1);
      },
    },
    { // ---- a plan ----
      save: false,
      async run(d) {
        const p = d.p, M = d.other; if (M && M.distTo(p) < 25 && M.able) { await d.talk([[M, 'Not bad. For a lift man.'], [p, 'And room 214?'], [M, 'Tomorrow. You make noise at the front, I go in at the back.'], [p, 'What kind of noise?'], [M, 'You will think of something. You seem to be good at it.']]); } else await d.phone('Mila', ['Not bad. For a lift man.', ['me', 'And room 214?'], 'Tomorrow. You make noise at the front, I go in at the back.']); d.help('Press {swap} to switch between Reto and Mila whenever it is quiet', 8, 'swap1'); G.leads.saved.mila = { ...G.leads.saved.mila, ...front('palace', 16, 24) };
      },
    },
  ],
};
void hud;
