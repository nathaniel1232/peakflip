// Room service. Mila goes in at the back, Reto complains at the front.
import { G } from '../../core/G.js';
import { front, doorAt, hud } from '../director.js';

const back = (out = 3, side = 0) => doorAt('palaceback', 'palaceback-door', out, side);
const uniform = () => ({ outfit: 'worker', colors: { a: 0x20262d, b: 0xf2efe6, pants: 0x20262d, boots: 0x15171a, gloves: 0xf2efe6, head: 0x20262d }, head: 'none', eyes: 'none', extra: [] });
/** Two men who walk up and down between two points of a room. */
function patrol(d, room, list, o = {}) { return list.map(([a, b], i) => { const A = d.spot(room, a[0], a[1]), B = d.spot(room, b[0], b[1]), n = d.spawn({ role: 'guard', name: 'Security', team: 'guard', temper: 'hero', hp: 80, strength: 0.75, x: A.x, y: A.y, z: A.z, yaw: A.rot, ...o }); const step = () => { if (n.removed || d.dead || n.act) return; const q = n._to === B ? A : B; n._to = q; n.goTo(q.x, q.z, { yaw: q.rot }).then((ok) => { if (ok) d.wait(2 + i + Math.random() * 2).then(step).catch(() => {}); }).catch(() => {}); }; G.after(i * 1.7, step); return n; }); }
const drinkUp = [
  ['The snow in front of my window is crooked.', 'Crooked, sir?', 'It leans to the left. Like the tower.'],
  ['My pillow is softer than my neighbour\'s.', 'You would like his pillow, sir?', 'I would like him to have mine.'],
  ['The lift is too quiet. I never know if it is coming.', 'We could ring a bell, sir.', 'Then it would be too loud.'],
  ['The mountain blocks the sun at three.', 'It has done so for some time, sir.', 'And nobody did anything about it.'],
];
const polite = [['Lovely lobby.', 'Thank you, sir.', 'Is all of it real?'], ['Do you have a map?', 'Of course, sir.', 'Of the hotel.']];

export default {
  id: 'room-service', name: 'Room service', letter: 'M', lead: 'mila', pay: 0, after: ['happy-hour'], verb: 'Meet Reto', at: () => back(9, 2),
  message: ['Mila', 'Palace, back door, after lunch. Wear something you can shout in.'],
  stages: [
    { // ---- the back door ----
      at: () => back(5), tod: 14.2,
      async run(d, S) {
        const p = d.p; d.time(14.2); d.law('off'); if (p.onSkis) p.toFoot(true); const q = back(3.4), r = back(3.2, 1.7); d.place(q); const R = d.join({ ...r, yaw: q.yaw - 1.4, onSkis: false }, { follow: false, scripted: true });
        if (!S.again) await d.scene(async (c) => {
          c.face(p, R); c.face(R, p); c.over(R, p, { time: 6, side: -1 }); await c.wait(0.4); await c.line(p, 'Staff door. Nobody looks at a person who carries towels.'); await c.line(R, 'And what do I carry?', { cam: { ang: 0.4, dist: 1.4 } }); await c.line(p, 'A complaint. Go to the reception and make it a long one.', { cam: { ang: -0.35, dist: 1.4 } }); await c.line(R, 'About what?', { cam: { ang: 0.4, dist: 1.35 }, clip: 'shrug' }); await c.line(p, 'It is a five star hotel. They will help you find something.', { cam: { ang: -0.3, dist: 1.3 } });
        }); const f = front('palace', 9, 3); R.goTo(r.x + (f.x - r.x) * 0.2, r.z + (f.z - r.z) * 0.2, { run: 1 }).catch?.(() => {});
        const go = async () => { const g = patrol(d, 'palaceback', [[['guards', 0], ['guards', 1]]]), L = d.spot('palaceback', 'laundry'); S.guards = g; let out = false; const stop = d.sneak(g, { range: 11, onSeen: (n) => { out = n || true; } }); d.help('Hold {crouch} to move quietly. They only see what is in front of them', 7, 'sneak1'); let done = false; d.use(L, 'Put on a uniform', { text: 'Find something to wear', clip: 'pickup', sec: 0.8, r: 1.8 }).then(() => { done = true; }).catch(() => {}); await d.until(() => done || out); stop(); if (done) return true; const n = out.say ? out : g[0]; n._finish?.(false); n.say?.('Guests use the front. Out you go.', 2.5); await d.wait(1.4); await d.black(0.5); for (const x of g) d.remove(x); d.place(back(2.6)); for (const x of [...G.interact.items]) if (x.prio === 9) G.interact.remove(x); await d.clear(0.6); return false; };
        S.uni = false; while (!S.uni) S.uni = await go(); G.leads.wearLook(uniform(), 'uniform'); d.help('In uniform only a close look is a risk. Walk, do not run', 7, 'sneak2'); const stop = d.sneak(S.guards, { disguised: () => true, onSeen: (n) => { n?.say?.('New girl? Walk slower. This is a hotel.', 2.6); } });
        const K = d.spot('palaceback', 'office'), M = S.man = d.spawn({ role: 'rich', name: 'Hotel manager', team: 'staff', temper: 'coward', ...pos(d.spot('palaceback', 'manager')) }); M.job = { k: 'stand', t: 0, clips: ['idle_phone', 'idle_look'], gap: 6, yaw: M.yaw }; await d.reach(K, 2.6, { text: 'Look into the manager\'s office', icon: 'goal' }); stop();
        await d.say(p, 'He is sitting on his keys. Reto, now would be good.');
      },
    },
    { // ---- the complaint ----
      save: false,
      async run(d, S) {
        G.leads.saved.reto = { ...G.leads.saved.reto, ...front('palace', 5, 0), yaw: front('palace').yaw + Math.PI, ski: false }; d.other?.place?.(front('palace', 5, 0).x, 1e4, front('palace', 5, 0).z, 0); await d.be('reto'); const p = d.p, M = d.other, C = d.staff('palace', 'clerk', { role: 'bartender', name: 'Receptionist' }); C.name = 'Receptionist'; if (M) { M.scripted = true; const o = d.spot('palaceback', 'office'); M.place(o.x, o.y, o.z, o.rot || 0); M.job = null; M.setLook({ ...M.look, ...uniform() }); }
        const desk = d.spot('palace', 'bell'), q = desk.missing ? { ...d.spot('palace', 'clerk') } : desk; await d.use(q, 'Ring the bell', { text: 'Complain at the reception', r: 2.4 }); G.audio?.play('bells', { x: q.x, y: q.y + 1, z: q.z, vol: 0.4, rate: 2 }); let noise = 0.1; const show = () => hud().meter?.('noise', { label: 'Everybody is looking', value: Math.min(1, noise), tone: 'warm' }); show(); await d.say(C, 'Welcome to the Sternberg Palace, sir. How may I help?'); const L = [...drinkUp].sort(() => Math.random() - 0.5), P = [...polite]; d.goal('Make enough noise that the manager comes out');
        while (noise < 1) { const a = L.shift() || drinkUp[Math.floor(Math.random() * 4)], b = L.shift() || drinkUp[Math.floor(Math.random() * 4)], n = P.shift(), opt = [a, b, ...(n ? [n] : [])], k = await d.choose(opt.map((o) => o[0]), { sec: 14 }), t = opt[k] || a; await d.talk([[p, t[0]], [C, t[1]], [p, t[2]]]); if (t === n) noise += 0.05; else { noise += 0.32; L.push(...(t === a ? [b] : [a])); for (const g of G.ai.crowd.room('palace')) if (g.able && g !== C && Math.random() < 0.6) { g.eyeing = G.time + 6; g.eyeOn = p; if (Math.random() < 0.3) g.bark('stare'); } } show(); }
        await d.say(p, 'I want to speak to somebody with a bigger desk.', 0, 'angry'); const Y = S.man; if (Y && !Y.removed) { const e = d.spot('palace', 'stand', 0); Y.place(e.x, e.y, e.z, e.rot || 0); Y.job = null; Y.goTo(q.x + 1.4, q.z + 0.8).catch?.(() => {}); d.say(Y, 'Sir, please. There are people eating.').catch(() => {}); } hud().meter?.('noise', null); await d.wait(2.4); G.leads.saved.reto = { ...G.leads.saved.reto, ...front('palace', 8, -5) };
      },
    },
    { // ---- the master key and room 214 ----
      at: () => null, async again(d, S) { if (G.leads.current !== 'mila') G.leads._swap(d.p, 'mila', null, 'reto'); const o = d.spot('palaceback', 'office'); d.place(o); G.leads.wearLook(uniform(), 'uniform'); S.again = true; },
      async run(d, S) {
        const o = d.spot('palaceback', 'office'); if (G.leads.current !== 'mila') { G.leads.saved.mila = { ...G.leads.saved.mila, x: o.x, y: o.y, z: o.z, yaw: o.rot || 0, ski: false }; await d.be('mila'); G.leads.wearLook(uniform(), 'uniform'); } G.leads.lock('mila'); if (d.other) d.other.scripted = true; d.law('off'); const p = d.p;
        await d.use(d.spot('palaceback', 'key'), 'Take the master key', { text: 'Take the master key', clip: 'pickup', sec: 0.6, icon: 'item' }); hud().note?.('Master key', { icon: 'key' }); const g = patrol(d, 'suite', [[['corridor', 0], ['corridor', 3]]]), stop = d.sneak(g, { disguised: () => p.outfit === 'uniform', onSeen: (n) => { n?.say?.('Second floor is done already.', 2.5); } });
        const D = d.spot('suite', 'suiteDoor'); await d.use(D, 'Unlock room 214', { text: 'Take the service stairs to room 214', r: 1.8, clip: 'push_door', sec: 0.6, icon: 'goal' }); G.town?.inside?.door?.('suite-214')?.open?.(1); stop(); d.goal('Find what Sternberg is hiding'); await d.use(d.spot('suite', 'safe'), 'Open the safe', { r: 1.7, text: 'There is a safe behind the painting' }); let r = null; while (!r?.win) { r = await d.mini('safe', {}); if (!r?.win) await d.use(d.spot('suite', 'safe'), 'Try again', { r: 1.7 }); }
        d.pay(2400, 'Room 214'); d.loot('Sternberg necklace', 1800, 'necklace'); S.plan = true;
        await d.scene(async (c) => { c.on(p, { ang: -0.5, dist: 1.5, time: 4 }); await c.wait(0.3); await c.line(p, 'A private piste. From the top of the mountain to her breakfast table.', { cam: { ang: -0.45, dist: 1.35 } }); await c.line(p, 'Straight through a kitchen. Paid for by Bank Edelweiss.', { cam: { ang: 0.35, dist: 1.25 } }); });
        const e = d.spot('suite', 'suiteDoor'), B = d.spawn({ role: 'bouncer', name: 'Blaise', team: 'foe', temper: 'hero', hp: 170, strength: 1.2, x: e.x, y: e.y, z: e.z, yaw: Math.atan2(p.x - e.x, p.z - e.z) }); S.B = B; await d.say(B, 'Housekeeping does not open safes.', 1.8, 'angry'); await d.say(B, 'Wait. You are the bottle.', 1.6, 'angry'); B.foe = true; B.mark = d.marker({ ref: B, icon: 'foe', tone: 'red', small: true }); B.attack(p, { giveUp: 90 });
      },
    },
    { // ---- out ----
      save: false,
      async run(d, S) {
        const p = d.p, b = d.spot('suite', 'balcony'); d.goal('Get out of the hotel'); const m = d.marker({ x: b.x, y: b.y + 1.3, z: b.z, icon: 'goal', label: 'Balcony' }), st = d.spot('suite', 'stairs'), m2 = d.marker({ x: st.x, y: st.y + 1.3, z: st.z, icon: 'goal', label: 'Stairs' }); let jumped = false; const it = G.interact.add({ x: b.x, y: b.y + 1, z: b.z, r: 1.7, key: 'use', prio: 9, label: 'Jump into the snow', act: () => { jumped = true; } }); d.offs.push(() => G.interact.remove(it)); G.audio?.play('alarm', { x: b.x, y: b.y, z: b.z });
        d.wait(9).then(() => { d.law(null); if (G.police && !G.police.level) { G.police.set(2); G.police.lockdown = { max: 2, mission: true }; } hud().help?.('The police are looking for a maid', 4); }).catch(() => {}); const lobby = () => { const h = G.inside; return !h || !['palace', 'palaceback', 'suite'].includes(h); };
        await d.until(() => jumped || (lobby() && d.t > 3)); G.interact.remove(it); m.remove(); m2.remove(); if (jumped) { const l = front('palace', 5.5, 19), y = G.world.topAt(l.x, l.z); p.place(b.x + Math.sin(l.yaw) * 1.4, b.y + 0.4, b.z + Math.cos(l.yaw) * 1.4, l.yaw); p.foot.reset(p.x, p.z, l.yaw, b.y + 0.4); p.invuln = 3; p.knockdown(Math.sin(l.yaw) * 4.2, 2.4, Math.cos(l.yaw) * 4.2); await d.until(() => p.y < y + 1.2, { timeout: 3 }); G.fx?.burst('snowpuff', p.x, y + 0.3, p.z, { size: 3 }); G.audio?.play('ski_land', { vol: 0.9 }); G.cam.addShake?.(0.5); G.leads.stats && (G.leads.stats.jump = 1); }
        const o = d.other; if (o && o.distTo(p) > 40) { const f = front('palace', 12, 14); o.place(f.x, G.world.topAt(f.x, f.z), f.z, f.yaw); } if (o) { o.scripted = false; o.follow(p); o.say?.('Your skis are here. Down to the lake.', 3); } p.hasSkis = true; p._gear?.(); d.help('{ride} to step into your skis', 4, 'skis'); if (!S.changed) { d.help('Change clothes in the safe house or take a jacket, and they stop looking for a maid', 7, 'wanted2'); }
        await d.lose(2, { max: 3 }); G.leads.wear(G.leads.saved.mila.outfit || 0); if (o && o.able && o.distTo(p) < 40) await d.talk([[o, 'Did you find the towels?'], [p, 'I found your grandmother\'s kitchen. It is a finish line.'], [o, 'Whose signature is that?'], [p, 'Dr. Habicht. He owns the bank and a very silver car.']]); else await d.phone('Reto', ['Did you find the towels?', ['me', 'I found your grandmother\'s kitchen. It is a finish line.'], 'Who pays for that?', ['me', 'Dr. Habicht. He owns the bank and a very silver car.']]);
      },
    },
  ],
};
const pos = (q) => ({ x: q.x, y: q.y, z: q.z, yaw: q.rot || q.yaw || 0 });
