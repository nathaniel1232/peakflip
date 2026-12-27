// Night shift. Seven tonnes, one private party, and a driver who is on his third fondue.
import { G } from '../../core/G.js';
import { pisteById } from '../../world/layout.js';
import { front, hud, onPiste } from '../director.js';

const P = pisteById.salastrains, hut = (d = 8, s = 0) => front('hutte', d, s), on = (s, o = 0) => onPiste(P, s, o), START = 790;
const PRICE = { vipfence: 1900, tent: 14500, statue: 40000, tower: 2300, hightable: 650 };
/** The patrol hut stands left of the piste and looks across it. */
export const depot = (out = 0, side = 0) => { const q = on(22, -21), y = q.yaw - Math.PI / 2, s = Math.sin(y), c = Math.cos(y); return { x: q.x + s * out + c * side, z: q.z + c * out - s * side, yaw: y }; };
export const setDepot = (d, S, shut) => { const q = depot(), y = G.world.heightAt(q.x, q.z); d.prop('depot', q.x, q.z, { yaw: q.yaw, y: y - 0.12 }); if (shut) { const g = depot(1.78); S.gate = d.prop('gate', g.x, g.z, { yaw: g.yaw, y: y - 0.1 }); } S.charges = [-0.75, 0, 0.75].map((o) => { const a = depot(-1.36, o); return d.prop('charge', a.x, a.z, { yaw: q.yaw, y: y + 0.86 }); }); S.depotY = y; };

export function party(d, S) { // everything Sternberg has paid for, on the only flat part of the piste
  const add = (k, s, o, e = {}) => { const q = on(s, o); return d.prop(k, q.x, q.z, { yaw: q.yaw, ...e }); };
  for (const s of [370, 309]) for (let i = -4; i <= 4; i++) add('vipfence', s, i * 3.02); for (const s of [360, 348, 336, 322]) for (const o of [-13.4, 13.4]) add('torch', s, o);
  add('tent', 350, -8); add('tent', 340, 8.5); add('statue', 326, 0, { yaw: on(326).yaw }); add('tower', 347, 1.6); const T = [[359, -5], [356, 5.5], [341, -3.5], [334, -7.5], [333, 6]].map(([s, o]) => add('hightable', s, o));
  S.guests = []; T.forEach((t, i) => { for (let k = 0; k < 2; k++) { const a = i * 1.7 + k * 2.4, x = t.x + Math.sin(a) * 0.85, z = t.z + Math.cos(a) * 0.85, n = d.spawn({ role: 'rich', temper: 'coward', x, z, yaw: a + Math.PI }); n.job = { k: 'stand', t: 0, yaw: a + Math.PI, clips: ['drink_shot', 'laugh', 'talk_a', 'toast', 'idle_look'], gap: 3 }; n.invuln = 1e6; S.guests.push(n); } });
  const b = on(374, 0); S.blaise = d.spawn({ role: 'guard', name: 'Blaise', team: 'staff', temper: 'hero', hp: 260, x: b.x, z: b.z, yaw: b.yaw }); S.blaise.invuln = 1e6; S.blaise.job = { k: 'stand', t: 0, yaw: b.yaw, clips: ['idle_look'], gap: 4 };
}

export default {
  id: 'night-shift', name: 'Night shift', letter: 'N', lead: 'reto', pay: 0, after: ['ice-derby'], verb: 'Talk to Nonna', at: () => hut(3.4, -0.6),
  message: ['Nonna', 'The man who drives the big snow machine is here. He is eating fondue. I gave him the large pot. Come quietly.'],
  stages: [
    {
      at: () => ({ ...hut(4, -1), yaw: hut().yaw + Math.PI }), tod: 21.3,
      async run(d, S) {
        const p = d.p; d.law('off'); d.time(21.3); d.weather('fair'); if (p.onSkis) p.toFoot(true); const a = hut(1.5, -0.6), N = S.nonna = d.spawn({ role: 'nonna', name: 'Nonna', team: 'staff', temper: 'hero', hp: 300, ...a }), g = on(START, 6), cat = S.cat = d.car('groomer', g.x, g.z, g.yaw + Math.PI, { parked: true }); if (cat) { cat.locked = false; cat.lightsOn = true; cat.engineOn = true; }
        if (!S.again) await d.scene(async (c) => {
          d.place({ ...hut(3, -0.9), yaw: a.yaw + Math.PI }); c.face(p, N); c.face(N, p); c.over(p, N, { time: 4 }); await c.wait(0.5); await c.line(N, 'Gian is on his third fondue.', { cam: { ang: 0.35, dist: 1.4 } }); await c.line(p, 'How long do I have?', { over: N }); await c.line(N, 'Until I bring the coffee. I am an old woman. I walk slowly.', { cam: { ang: -0.35, dist: 1.3 }, clip: 'shrug' });
          await c.line(p, 'The avalanche charges are in the patrol hut, right at the top. At night only the machine goes up there.', { cam: { ang: 0.4, dist: 1.4 } }); await c.line(N, 'Then why are you still in my doorway?', { cam: { ang: 0.3, dist: 1.2 } }); if (cat) { c.shot({ pos: [g.x - 9, G.world.heightAt(g.x, g.z) + 2.1, g.z - 8], to: [g.x - 7, G.world.heightAt(g.x, g.z) + 1.7, g.z - 6.6], at: [g.x, G.world.heightAt(g.x, g.z) + 1.6, g.z], fov: 42, time: 2.6 }); await c.wait(2.5); }
        });
        if (!cat) { d.place({ ...depot(9), yaw: depot().yaw + Math.PI }); return; } party(d, S); setDepot(d, S, true); await d.getIn(cat, { text: 'Take the snow groomer' }); d.help('{up} to drive, {jump} lifts the blade. It does not stop for much', 6, 'cat1');
        // ---- the drive ----
        const at = () => P.path.near(p.x, p.z, 90)?.s ?? 999, said = new Set(), once = (k, f) => { if (!said.has(k)) { said.add(k); f().catch(() => {}); } }, radio = (t, m) => d.say('Control room', t, 0, m || 'calm'); let bill = 0, chase = false; d.offs.push(() => hud().meter?.('bill', null)); d.failIf(() => cat.dead, 'The machine is broken. So is the party');
        d.on('smashed', ({ prop, by }) => {
          if (!d.props.includes(prop) || !PRICE[prop.kind]) return; void by; bill += PRICE[prop.kind]; hud().meter?.('bill', { label: 'Sternberg\'s bill', text: G.economy?.fmt?.(bill) ?? `${bill} fr.`, value: Math.min(1, bill / 92000), tone: 'warm' }); S.bill = bill;
          if (prop.kind === 'vipfence') once('fence', async () => { await d.wait(0.8); await radio('Gian? That was not around.'); await d.say(p, 'It was around the other side.'); }); if (prop.kind === 'tower') once('tower', async () => { S.blaise.say('Not the champagne!', 2.4); }); if (prop.kind === 'statue') once('statue', async () => { G.slow(0.35, 0.9); await d.wait(1.5); await radio('Gian. Please tell me that was a tent.', 'angry'); await d.say(p, 'It was a tent.'); });
        });
        d.every(() => { // guests jump aside at the last moment, and Blaise finds out what seven tonnes are
          if (p.vehicle !== cat) return; for (const n of [S.blaise, ...S.guests]) { if (n.removed || n._ran) continue; const dx = n.x - cat.x, dz = n.z - cat.z, r = Math.hypot(dx, dz); if (r > 17) continue; const sy = Math.sin(cat.yaw), cy = Math.cos(cat.yaw), la = -dx * cy + dz * sy, side = la > 0 ? 1 : -1; if (n === S.blaise && r > 9.5) { if (!n._stop) { n._stop = true; n.char?.play('hands_up', { fade: 0.2 }); n.say('This slope is private tonight! Stop!', 2.6); } continue; } n._ran = true; n.job = null; const o = Math.min(17, 9 + Math.abs(la)), q = { x: cat.x - cy * side * o + sy * 5, z: cat.z + sy * side * o + cy * 5 }; n.goTo(q.x, q.z, { run: 2 }).then?.(() => { if (n !== S.blaise) n.flee(p, 25); }, () => {}); if (n !== S.blaise && Math.random() < 0.5) n.say(['My shoes!', 'Is this part of the show?', 'Do you know who I am?', 'Leontine will hear about this!', 'Save the bottle!'][Math.floor(Math.random() * 5)], 2.4); }
          const s = at(); if (s < 700) once('r1', async () => { await radio('Gian, you are early. Did you finish the fondue?'); await d.say(p, 'Mhm.'); await radio('You sound different.'); await d.say(p, 'Cheese.'); }); if (s < 520) once('r2', async () => { await radio('Remember, Frau Sternberg has her party on the flat part. Drive around it.'); await radio('The ice statue alone cost forty thousand.'); await d.say(p, 'Understood. Around.'); });
          if (!chase && s < 300 && bill > 0) { chase = true; guards(d, S, cat); }
        });
        G.audio?.music?.set?.('mission', 0.7); const q = depot(9); await d.reach(q, 15, { text: 'Drive up to the patrol hut', label: 'Patrol hut', icon: 'goal' }); if (!S.gate.broken) { d.goal('Open the doors. You have seven tonnes'); await d.until(() => S.gate.broken); } await d.wait(0.6);
      },
    },
    { // ---- three orange tins ----
      at: () => ({ ...depot(7, 2), yaw: depot().yaw + Math.PI }), tod: 21.6,
      async again(d, S) { setDepot(d, S, false); },
      async run(d, S) {
        const p = d.p; d.law('off'); if (!S.charges) setDepot(d, S, false); if (p.vehicle) { const w = d.until(() => !p.vehicle); d.goal('Get out'); d.help('{ride} to get out', 4, 'out'); await w; }
        await d.use({ ...depot(-0.55), y: S.depotY, rot: depot().yaw + Math.PI }, 'Take the charges', { text: 'Take three avalanche charges', r: 2, clip: 'steal_grab', sec: 0.9, icon: 'item' }); for (const c of S.charges) c.remove(); p.items.charges = 3; hud().note?.('Three avalanche charges', { icon: 'bag', tone: 'good' }); await d.say(p, 'Do not drop, do not shake, do not smoke. I will ski carefully.');
        G.audio?.play('alarm', { vol: 0.5, x: p.x, y: p.y + 3, z: p.z }); const men = S.men || []; for (const n of men) if (!n.removed) d.remove(n); const L = [on(2, 34), on(0, 28), on(6, 38)]; S.men = d.foes(L.map((q, i) => ({ role: 'guard', name: 'Palace guard', x: q.x, z: q.z, yaw: q.yaw, skis: true, onSkis: true, hp: 55, strength: 0.6, topSki: 21 + i * 1.6 }))); for (const n of S.men) n.topSki = 20 + Math.random() * 4 - (d.tries || 0) * 2;
        S.men[0].say('There he is! He has the tins!', 2.6); d.goal('Ski down to Nonna\'s hut'); d.help('{ride} to step into your skis', 5, 'skis'); G.audio?.music?.set?.('chase', 0.85); for (const n of S.men) { n.job = { k: 'stand', t: 0 }; } d.wait(2.6).then(() => { for (const n of S.men) if (!n.act) n.attack(p); }).catch(() => {});
        d.wait(7).then(() => d.help('{attack} left or right with your pole when they are beside you', 5, 'pole2')).catch(() => {}); d.wait(12).then(() => d.say(p, 'Careful. I am carrying the weather for tomorrow.')).catch(() => {});
        const q = hut(9, 1); await d.reach(q, 15, { label: 'Alp Giop', icon: 'nonna' }); G.audio?.music?.set?.('none');
      },
    },
    { // ---- coffee ----
      save: false,
      async run(d, S) {
        const p = d.p; d.law('off'); const a = hut(1.4, -0.6), N = S.nonna && !S.nonna.removed ? S.nonna : (S.nonna = d.spawn({ role: 'nonna', name: 'Nonna', team: 'staff', temper: 'hero', hp: 300, ...a })); N.job = null; const near = (S.men || []).filter((n) => !n.removed && n.able).slice(0, 2); for (const n of S.men || []) { n.mark?.remove(); n.mark = null; n.foe = false; if (!near.includes(n) && !n.removed) { n.quit = true; G.ai.release(n); } }
        await d.scene(async (c) => {
          await c.fade(1, 0.3); if (p.onSkis) p.toFoot(true); d.place({ ...hut(3.1, 0.5), yaw: a.yaw + Math.PI }); c.put(N, { ...a, yaw: a.yaw }); near.forEach((n, i) => { G.ai.release(n); n._calm?.(); if (n.onSkis) n.toFoot(true); const q = hut(7.4, -1.6 + i * 1.9); c.put(n, { ...q, yaw: q.yaw + Math.PI }); n.job = { k: 'stand', t: 0, yaw: q.yaw + Math.PI, clips: ['idle_look'], gap: 6 }; }); const g = hut(2.0, -2.2), I = d.spawn({ role: 'worker', name: 'Gian', team: 'staff', temper: 'calm', ...g }); I.job = { k: 'stand', t: 0, yaw: g.yaw, clips: ['idle_look'], gap: 9 }; await c.fade(0, 0.4);
          if (near.length) { c.face(p, near[0]); c.over(near[0], N, { time: 3.4, side: -1 }); await c.line(near[0], 'Madam. The man behind you stole a...'); await c.line(N, 'We are closed.', { cam: { ang: 0.25, dist: 1.25 }, mood: 'angry' }); await c.line(near[0], 'We only want to...', { cam: { ang: -0.35, dist: 1.5 } }); await c.line(N, 'Closed. And your boots are dirty.', { cam: { ang: -0.2, dist: 1.1 }, mood: 'angry' }); near.forEach((n) => { n.job = null; n.quit = true; const q = hut(26, 6); c.walk(n, q, { run: 1 }).catch(() => {}); }); await c.wait(0.9); }
          else { c.face(p, N); c.face(N, p); await c.line(N, 'Did anybody follow you?', { cam: { ang: 0.3, dist: 1.4 } }); await c.line(p, 'Not all the way.', { over: N }); }
          c.face(I, p); c.over(p, I, { time: 4.4 }); await c.line(I, 'Good evening. Has anybody seen my machine?', { clip: 'shrug' }); c.face(N, I); await c.line(N, 'Sit down, Gian. There is still the meringue.', { cam: { ang: 0.35, dist: 1.3 } }); await c.line(I, 'There is meringue?', { cam: { ang: 0.3, dist: 1.3 } });
        });
        if (S.bill) d.wait(3).then(() => d.text('Nonna', `A bill for ${G.economy?.fmt?.(S.bill) ?? S.bill} came to the hut. I used it to light the stove.`)).catch(() => {}); await d.wait(0.6); hud().meter?.('bill', null); G.missions.flags.bill = S.bill || 0; d.loot('Silver champagne bucket', 260, 'bucket');
      },
    },
  ],
};

/** Two of Blaise's men on snowmobiles. They cannot stop the machine, but they do not know that. */
function guards(d, S, cat) {
  S.men = []; for (let i = 0; i < 2; i++) { const q = on(372 + i * 7, i ? 7 : -7), v = d.car('snowmobile', q.x, q.z, q.yaw + Math.PI, { color: 0x15181b }); if (!v) return; const n = d.foes([{ role: 'guard', name: 'Palace guard', x: q.x, z: q.z, yaw: q.yaw, hp: 55, strength: 0.6 }])[0]; G.vehicles.enter(n, v, 0, { instant: true }); n.job = { k: 'drive', t: 0, vehicle: v, target: cat, style: 'chase' }; S.men.push(n); }
  G.audio?.music?.set?.('chase', 0.8); d.say('Blaise', 'After him! And somebody call Frau Sternberg. Not me.').catch(() => {}); let t = 5; d.every((dt) => { t -= dt; if (t > 0) return; t = 6 + Math.random() * 4; const n = S.men.find((m) => m.able && m.vehicle && m.distTo(cat) < 14); n?.say(['Stop the machine!', 'You are under... private arrest!', 'It does not stop, Blaise!', 'I hit it. Nothing happened.'][Math.floor(Math.random() * 4)], 2.3); });
}
