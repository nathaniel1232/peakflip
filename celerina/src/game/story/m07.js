// Powder day. Three orange tins, one storm, and a mountain that takes instructions loosely.
import { G } from '../../core/G.js';
import { pisteById, ROADS } from '../../world/layout.js';
import { front, hud, onPiste } from '../director.js';
import { Avalanche } from '../avalanche.js';

const P = pisteById.suvretta, on = (s, o = 0) => onPiste(P, s, o), SPOTS = [[212, -9], [300, 11], [331, -3]], SAFE = [468, 22], HALF = P.path.length;
const top = (q) => G.world.topAt(q.x, q.z), road = (s, o = 0) => onPiste(ROADS.find((r) => r.id === 'suvretta2'), s, o);
const storm = (d) => { d.weather('storm'); const o = G.ai.density; if (o > 0.02) { G.ai.density = 0.01; d.offs.push(() => { G.ai.density = o; }); } };
const tin = (d, s, o) => { const q = on(s, o); return d.prop('charge', q.x, q.z, { yaw: q.yaw, y: top(q) - 0.12 }); };

export default {
  id: 'powder-day', name: 'Powder day', letter: 'P', lead: 'reto', pay: 0, after: ['night-shift'], verb: 'Call Mila', at: () => front('pizNair', 7, 3),
  message: ['Mila', 'It is snowing sideways and every lift is closed. Perfect. Meet me on the phone, at the top of Piz Nair.'],
  stages: [
    {
      at: () => ({ ...front('pizNair', 7, 3) }), tod: 14.2,
      async run(d, S) {
        const p = d.p; d.law('off'); d.time(14.2); storm(d); if (p.onSkis) p.toFoot(true); p.items.charges = 3;
        if (!S.again) await d.scene(async (c) => {
          d.place(front('pizNair', 7, 3)); const y = p.yaw, a = [p.x + Math.sin(y + 0.5) * 6.5, p.y + 1.2, p.z + Math.cos(y + 0.5) * 6.5], b = [p.x + Math.sin(y + 0.3) * 2.3, p.y + 1.6, p.z + Math.cos(y + 0.3) * 2.3]; c.shot({ pos: a, to: b, at: [p.x, p.y + 1.5, p.z], fov: 38, time: 5.5, dof: 1 }); p.char?.play('phone_call', { loop: true, upper: true, fade: 0.3 }); await c.wait(0.8); await c.line(p, 'There is nobody up here.'); await c.line('Mila', 'That is what closed means.'); await c.line('Mila', 'The van leaves the bank at three and takes the road under the black run. I want that road full of snow. Not the van. The road.', { cam: null });
          c.on(p, { ang: -0.45, dist: 1.5, time: 5 }); await c.line(p, 'I drop the tins in a row, stand well to the side and press the button. Then a small amount of snow goes down.'); await c.line('Mila', 'How small?'); await c.line(p, 'I repair lifts, Mila. I am guessing.', { cam: { ang: 0.4, dist: 1.25 } });
        });
        let n = 0; const plant = async ([s, o], text) => { const q = on(s, o); await d.use({ ...q, y: top(q) }, 'Drop a charge', { text, r: 9, icon: 'goal' }); const h = { x: p.x + p.vx * 0.25, z: p.z + p.vz * 0.25 }; d.prop('charge', h.x, h.z, { yaw: q.yaw, y: top(h) - 0.12 }); p.items.charges = 2 - n; n++; G.fx?.burst('snowpuff', h.x, top(h) + 0.2, h.z, { size: 0.7 }); G.audio?.play('beep', { vol: 0.5, x: h.x, y: top(h), z: h.z }); hud().note?.(n < 3 ? `${3 - n} to go` : 'All three are blinking', { icon: 'goal', tone: 'info' }); };
        if (!p.onSkis) d.help('{ride} to step into your skis', 5, 'skis'); d.wait(9).then(() => d.say(p, 'I cannot see my own skis. They are there, I can feel them.')).catch(() => {}); await plant(SPOTS[0], 'Drop the first charge');
        // ---- somebody is on duty ----
        const w = on(SPOTS[1][0] + 5, SPOTS[1][1] - 3), N = d.spawn({ role: 'medic', name: 'Piste patrol', team: 'staff', temper: 'calm', x: w.x, z: w.z, yaw: w.yaw + Math.PI, skis: true, onSkis: true }); N.job = { k: 'stand', t: 0, yaw: w.yaw + Math.PI }; await d.reach(on(...SPOTS[1]), 9, { text: 'Drop the second charge', stop: true });
        await d.say(N, 'Hey! This slope has been closed since noon!'); const k = await d.choose(['I know. I am closing it.', 'Could you hold this for a moment?'], { sec: 15 }); if (k === 0) { await d.say(p, 'I know. I am closing it.'); await d.say(N, 'I closed it already. With a rope.'); await d.say(p, 'I brought something stronger than a rope.'); await d.say(N, 'Why does it blink?', 0, 'scared'); } else { await d.say(p, 'Could you hold this for a moment?'); N.char?.hold?.('charge', 'R'); await d.say(N, 'What is it?'); await d.say(p, 'Tomorrow\'s weather.'); await d.say(N, 'Why does it blink?', 0, 'scared'); }
        N.topSki = 26; N.skiRun(P, SPOTS[1][0] + 5, { speed: 21, wide: 0.2, stop: false }); N.job.v = 21; d.wait(1.2).then(() => N.say('I am off duty!', 2.4)).catch(() => {}); G.after(14, () => { if (!N.removed) d.remove(N); }); await plant(SPOTS[1], 'Drop the second charge'); await plant(SPOTS[2], 'Drop the last charge at the edge');
        d.say('Mila', 'The van is on the road. Two men, two bags. You have one minute.').catch(() => {}); const q = on(...SAFE); await d.use({ ...q, y: top(q) }, 'Press the button', { text: 'Get well to the side, below the edge', r: 9, icon: 'goal' }); S.fresh = true;
      },
    },
    { // ---- a small amount of snow ----
      at: () => ({ ...on(SAFE[0], 14), skis: true }), tod: 14.9,
      async run(d, S) {
        const p = d.p; d.law('off'); storm(d); if (!d.props.length) for (const s of SPOTS) tin(d, ...s); const tins = d.props.filter((q) => q.kind === 'charge'), A = new Avalanche({ path: P.path, s: 322, end: HALF - 130, width: 34, gap: 32 + (d.tries || 0) * 14 }); A.mesh.visible = false; let live = false; d.every((dt) => { if (live) A.update(dt); }); d.offs.push(() => { if (A.state === 'rest') G.missions.litter.push(A); else A.dispose(); });
        const bang = (q, k = 1.5) => { G.fx?.explosion(q.x, q.y + 0.4, q.z, k); G.fx?.burst('snowpuff', q.x, q.y + 1.5, q.z, { size: 5, n: 26, speed: 9 }); G.audio?.play('explosion', { x: q.x, y: q.y, z: q.z, vol: 1 }); G.cam?.addShake?.(0.5); q.remove(); };
        if (S.fresh) await d.scene(async (c) => {
          const s0 = on(SAFE[0], 19); if (!p.onSkis) p.toSkis(true); p.place(s0.x, top(s0), s0.z, s0.yaw + 2.5); p.ski.reset?.(s0.x, s0.z, s0.yaw + 2.5, 0); c.on(p, { ang: 0.4, dist: 1.9, time: 2.6 }); await c.line(p, 'Three. Two. I always forget what comes after two.');
          const v = on(372, -27); c.shot({ pos: [v.x, top(v) + 7, v.z], at: [on(318).x, top(on(318)) + 3, on(318).z], fov: 52, time: 5, shake: 0.6 }); for (const q of tins) { if (c.skip) break; bang(q); await c.wait(0.55); } await c.wait(0.9); c.on(p, { ang: -0.35, dist: 1.5, time: 3 }); await c.line(p, 'That was not so...'); live = true; A.mesh.visible = true; G.audio?.play('snow_crack', { vol: 1 }); G.cam?.addShake?.(0.4);
          const w = on(415, -24), t = on(345, 4); c.shot({ pos: [w.x, top(w) + 5, w.z], to: [on(424, -20).x, top(on(424, -20)) + 3.6, on(424, -20).z], at: [t.x, top(t) + 6, t.z], fov: 58, time: 4.4, shake: 1.2 }); await c.wait(3.6); const L = on(480, 24); c.shot({ pos: [L.x, top(L) + 1.7, L.z], at: [p.x, p.y + 1.5, p.z], atTo: [on(420, 6).x, top(on(420, 6)) + 9, on(420, 6).z], fov: 46, time: 3, shake: 0.9 }); await c.line(p, 'It was supposed to go left.'); await c.line('Mila', 'Reto? What was that noise?'); await c.line(p, 'Weather.', { cam: { ang: 0.35, dist: 1.4 } });
        }); else { for (const q of [...tins]) bang(q, 1); }
        if (!live) { live = true; A.mesh.visible = true; } A.s = Math.max(A.s, 372); A.s = Math.min(A.s, 392); A.t = Math.max(A.t, 2); A.grow = 1; const g = on(SAFE[0], 14); if (!p.onSkis) p.toSkis(true); p.place(g.x, top(g), g.z, g.yaw); p.ski.reset?.(g.x, g.z, g.yaw, 10); p.ski.vx = Math.sin(g.yaw) * 10; p.ski.vz = Math.cos(g.yaw) * 10; p.still = false; G.cam.yaw = g.yaw; G.cam.cut(); S.fresh = false;
        d.goal('Outrun the avalanche'); G.audio?.music?.set?.('heist', 1); d.help('{up} to tuck. Fast is safe, for once', 5, 'av1'); d.failIf(() => A.caught(p), 'The mountain was faster'); d.offs.push(() => hud().meter?.('snow', null)); let tick = 0; d.every((dt) => { tick -= dt; if (tick > 0) return; tick = 0.2; const m = Math.round(A.gap); hud().meter?.('snow', A.state === 'run' && m > -5 ? { label: 'Avalanche', text: `${Math.max(0, m)} m behind you`, value: Math.min(1, Math.max(0, 1 - m / 110)), tone: m < 22 ? 'red' : 'warm' } : null); });
        const talk = async () => { await d.wait(6); await d.say('Mila', 'Reto, the men in the van have stopped. They are looking up at something.'); await d.say(p, 'At what?'); await d.say('Mila', 'At you.'); await d.wait(9); await d.say('Mila', 'You said a small amount.'); await d.say(p, 'I said I was guessing!'); await d.wait(9); await d.say('Mila', 'Left of the big larch. No. The other left.'); await d.wait(6); await d.say(p, 'If I live I will write a letter to the tin factory.'); }; talk().catch(() => {});
        await d.until(() => A.state !== 'run'); hud().meter?.('snow', null); d.goal(null); G.audio?.music?.set?.('none'); const e = on(HALF - 12, 0); if (Math.hypot(p.x - e.x, p.z - e.z) > 200) await d.reach(e, 60, { text: 'Ski down to the road' }); await d.until(() => p.speed < 7, { timeout: 5 });
        // ---- the road is closed ----
        await d.scene(async (c) => {
          const y = p.yaw, s = Math.sin(y), k = Math.cos(y); if (p.onSkis) { p.ski.vx = p.ski.vz = 0; } c.shot({ pos: [p.x + s * 3.2 + k * 0.7, p.y + 1.1, p.z + k * 3.2 - s * 0.7], to: [p.x + s * 2.2 + k * 0.5, p.y + 1.4, p.z + k * 2.2 - s * 0.5], at: [p.x, p.y + 1.45, p.z], fov: 40, time: 5.6, dof: 0.6, shake: 0.7 }); const f = d.every(() => { for (let i = 0; i < 2; i++) G.fx?.add(0, p.x - s * (6 + Math.random() * 6) + (Math.random() - 0.5) * 9, p.y + 0.5 + Math.random() * 3, p.z - k * (6 + Math.random() * 6) + (Math.random() - 0.5) * 9, s * 5, 0.8, k * 5, 2.2, 1.6, 4.6, 0.86, 0.89, 0.94, 0.55, 0.5, 0, 0.2, -1e3); }); await c.wait(2.6); f(); await c.line('Mila', 'Reto? Are you alive?'); await c.line(p, 'I am a snowman.', { cam: { ang: 0.3, dist: 1.3 } }); await c.line('Mila', 'Good. Wait. You have to see this.'); await c.fade(1, 0.5);
          const w = road(66), yy = top(w); d.prop('snowwall', w.x, w.z, { yaw: w.yaw, y: yy }); const v = road(49, 2.2), V = d.car('van', v.x, v.z, v.yaw, { parked: true, color: 0x2a3038 }), a = road(54.6, 0.4), b = road(55, 3.4), A1 = d.spawn({ role: 'guard', name: 'Driver', team: 'staff', x: a.x, z: a.z, yaw: a.yaw }), B1 = d.spawn({ role: 'guard', name: 'Guard', team: 'staff', x: b.x, z: b.z, yaw: b.yaw }); for (const n of [A1, B1]) n.job = { k: 'stand', t: 0, yaw: n.yaw, clips: ['idle_cold'], gap: 6 }; void V;
          c.put(p, { ...road(34, 9), yaw: road(34).yaw }); await c.wait(0.4); const o = road(41, -5.5), o2 = road(45, -4.6); c.shot({ pos: [o.x, top(o) + 1.9, o.z], to: [o2.x, top(o2) + 1.7, o2.z], at: [road(58).x, yy + 2.1, road(58).z], fov: 44, time: 6 }); await c.fade(0, 0.7); await c.line(A1, 'The road was open this morning.'); await c.line(B1, 'It is still open. Under there.', { cam: { ang: 0.5, dist: 1.6 } }); A1.char?.play('phone_call', { loop: true, upper: true }); await c.line(A1, 'Dr. Habicht? We have a small delay. About five metres.', { cam: { ang: -0.45, dist: 1.5 } }); await c.line('Mila', 'They are turning around. The money goes up in the cable car, tonight at six.'); await c.line('Reto', 'I need a screwdriver and a nap.'); await c.line('Mila', 'You get the screwdriver.'); await c.fade(1, 0.6); const h = front('suvrettahouse', 12, 0); d.place(h); await c.fade(0, 0.7);
        }); p.items.charges = 0; G.missions.flags.roadClosed = G.day;
      },
    },
  ],
};
