// Top cabin. Four men, two bags, sixty square feet, and nobody has asked how to get down again.
import { G } from '../../core/G.js';
import { pisteById, LIFTS } from '../../world/layout.js';
import { clamp, wrapAngle } from '../../core/math.js';
import { front, hud, onPiste } from '../director.js';
import { StageCabin } from '../cabin.js';

const N = LIFTS.find((l) => l.id === 'nair'), T = 0.3, YAW = Math.atan2(N.b[0] - N.a[0], N.b[1] - N.a[1]), SPOT = { x: N.a[0] + (N.b[0] - N.a[0]) * T, z: N.a[1] + (N.b[1] - N.a[1]) * T };
const hang = (d, S) => { const C = S.C = new StageCabin(SPOT.x, SPOT.z, YAW, G.world.heightAt(SPOT.x, SPOT.z) + 29, 0.3); G.lifts?.hide?.('nair', true); d.offs.push(() => { G.lifts?.hide?.('nair', false); if (d.dead?.kind === 'end') G.missions.litter.push(C); else { C.remove(); S.C = null; } }); return C; };
/** A place in the cabin: u metres to its left, v metres uphill, up = on the roof. */
const at = (C, u, v, up = false) => { const s = Math.sin(C.yaw), c = Math.cos(C.yaw); return { x: C.x + u * c + v * s, z: C.z - u * s + v * c, y: up ? C.roof : C.floor, yaw: C.yaw }; };
const P3 = (C, u, h, v, up) => { const q = at(C, u, v, up); return [q.x, q.y + h, q.z]; };
const wind = (d) => { const o = G.ai.density; G.ai.density = 0.01; d.offs.push(() => { G.ai.density = o; }); d.weather('cloudy'); };

export default {
  id: 'top-cabin', name: 'Top cabin', letter: 'T', lead: 'mila', pay: 0, after: ['powder-day'], verb: 'Talk to Reto', at: () => front('corviglia', 7, -7),
  message: ['Reto', 'The money goes up with the last cable car. I have the screwdriver. Meet me at the station on Corviglia.'],
  stages: [
    {
      at: () => front('corviglia', 7, -7), tod: 17.2,
      async run(d, S) {
        const p = d.p; d.law('off'); d.time(17.2); wind(d); if (p.onSkis) p.toFoot(true); const q = front('corviglia', 5.4, -7), R = d.join({ x: q.x, z: q.z, yaw: q.yaw, onSkis: false }, { follow: false, scripted: true });
        if (!S.again) await d.scene(async (c) => {
          d.place({ ...front('corviglia', 7, -7), yaw: q.yaw + Math.PI }); c.face(R, p); c.face(p, R); c.over(p, R, { time: 4.4 }); await c.wait(0.4); await c.line(p, 'How many?', { over: R }); await c.line(R, 'Three men, two bags and Blaise.', { cam: { ang: 0.35, dist: 1.4 } }); await c.line(p, 'Is Blaise heavy?', { cam: { ang: -0.35, dist: 1.4 } }); await c.line(R, 'The sign says sixty persons, or one Blaise in a bad mood.', { over: p });
          await c.line(R, 'I stop it halfway. You have as long as they need to find the telephone.', { cam: { ang: 0.3, dist: 1.3 }, clip: 'point' }); await c.line(p, 'And how do I get down?', { over: R }); await c.line(R, 'I am still working on that part.', { cam: { ang: -0.3, dist: 1.2 }, clip: 'shrug' });
        });
        await d.black(0.7); G.leads?.leave?.(); hang(d, S); S.fresh = true; const C = S.C; d.place(at(C, -0.9, 0.4, true)); await d.wait(0.4);
      },
    },
    { // ---- through the roof ----
      at: (d) => at(d.S.C || hang(d, d.S), -0.9, 0.4, true), tod: 17.35,
      async run(d, S) {
        const p = d.p, C = S.C; d.law('off'); wind(d); if (p.onSkis) p.toFoot(true); S.men = [[0.9, -1.9, 'Guard'], [-0.75, -2.3, 'Guard'], [0.85, 1.7, 'Guard']].map(([u, v, name]) => { const q = at(C, u, v), n = d.spawn({ role: 'guard', name, team: 'foe', temper: 'hero', hp: 52, strength: 0.62, ...q, yaw: Math.random() * 6 }); n.job = { k: 'stand', t: 0, clips: ['idle_look', 'idle_phone'], gap: 4 }; return n; }); const bags = [[0.2, -2.9], [-0.55, -2.95]].map(([u, v]) => { const q = at(C, u, v); return d.prop('bag', q.x, q.z, { y: q.y, yaw: C.yaw + u, color: 0x2a3036 }); });
        d.failIf(() => p.y < C.floor - 5, 'The valley was further down than it looked'); G.audio?.music?.set?.('tension', 0.7); await d.clear(0.8); S.wind = G.audio?.loop?.('wind_high', { vol: 0.6 }); d.offs.push(() => S.wind?.stop?.());
        if (S.fresh) { await d.scene(async (c) => { const a = P3(C, 16, 5, -13), b = P3(C, 11, 3.6, -8); c.shot({ pos: a, to: b, at: P3(C, 0, 0.6, 0, true), fov: 44, time: 5.4, shake: 0.8 }); await c.line('Reto', 'It stands. They are looking at each other.'); await c.line(p, 'Can they hear me?'); await c.line('Reto', 'They hear a cable car. It always makes noises.', { cam: null }); }); S.fresh = false; }
        await d.use(at(C, -0.7, 2.1, true), 'Open the hatch', { r: 1.5, text: 'Drop in through the roof hatch' });
        await d.scene(async (c) => {
          const [a, b, e] = S.men, h = at(C, -0.5, 1.5); for (const n of S.men) c.face(n, h); c.shot({ pos: P3(C, 1.3, 2.2, -2.9), at: P3(C, -0.5, 1.9, 1.5), fov: 62, time: 3.4 }); G.audio?.play('metal_door', { ...h, vol: 0.6 }); await c.line(a, 'What was that?'); await c.line(b, 'Ice.'); G.audio?.play('metal_door', { ...h, vol: 1 }); d.place(h); p.yaw = C.yaw + Math.PI; p.foot.yaw = p.yaw; p.foot.y = h.y + 0.78; p.foot.grounded = false; p.foot.vy = -2.4; c.shot({ pos: P3(C, 1.2, 1.1, -2.6), at: P3(C, -0.5, 1.3, 1.5), fov: 54, time: 3 }); await c.wait(0.8); await c.line(p, 'Tickets, please.', { cam: { ang: 0.3, dist: 1.3, h: 1.4 } }); await c.line(e, 'Blaise! The bags!', { mood: 'angry' });
        });
        for (const b of bags) b.remove(); d.goal('Clear the cabin'); G.audio?.music?.set?.('action', 0.9); for (const m of S.men) { m.foe = true; m.job = null; m.mark = d.marker({ ref: m, icon: 'foe', tone: 'red', small: true }); m.attack(p); } let sway = 0; d.on('hit', () => { sway = 1; }); d.every((dt) => { sway = Math.max(0, sway - dt * 0.7); C.group.rotation.z = Math.sin(G.time * 2.1) * (0.004 + sway * 0.012); }); await d.down(S.men); C.group.rotation.z = 0; await d.wait(0.7);
      },
    },
    { // ---- on top ----
      at: (d) => at(d.S.C || hang(d, d.S), -0.7, 1.6), tod: 17.5,
      async run(d, S) {
        const p = d.p, C = S.C; d.law('off'); wind(d); const offRule = d.failIf(() => p.y < C.floor - 5, 'The valley was further down than it looked'); const q = at(C, 0.7, -2.2, true), B = d.spawn({ role: 'guard', name: 'Blaise', team: 'foe', temper: 'hero', hp: 165, strength: 1.05, ...q, yaw: C.yaw }); B.job = { k: 'stand', t: 0, yaw: C.yaw, clips: ['idle_look'], gap: 5 }; const bags = [[-0.9, -2.9], [-0.2, -2.95]].map(([u, v]) => { const g = at(C, u, v, true); return d.prop('bag', g.x, g.z, { y: g.y, yaw: C.yaw + u, color: 0x2a3036 }); }); G.audio?.music?.set?.('tension', 0.8);
        d.say('Blaise', 'The bags are up here, room service.').catch(() => {}); await d.use(at(C, -0.7, 1.9), 'Climb onto the roof', { r: 1.6, text: 'Go after the bags' });
        await d.scene(async (c) => {
          await c.fade(1, 0.2); d.place({ ...at(C, -0.6, 1.4, true), yaw: C.yaw + Math.PI }); c.face(p, B); c.face(B, p); await c.fade(0, 0.25); c.over(p, B, { time: 5, back: 1.1, h: 1.9 }); await c.line(B, 'Room two hundred and fourteen. You left towels on the floor.'); await c.line(p, 'You left the safe open.', { over: B }); await c.line(B, 'I weigh a hundred and thirty kilos and this thing hangs on two ropes. Do you really want to do this up here?', { cam: { ang: 0.35, dist: 1.5 } }); await c.line(p, 'I have done worse in worse shoes.', { cam: { ang: -0.35, dist: 1.4 } });
        });
        B.foe = true; B.job = null; B.mark = d.marker({ ref: B, icon: 'foe', tone: 'red', small: true }); B.attack(p); d.goal('Get the bags from Blaise'); d.help('He is slow. Tap {jump} to slip his punch, then hit back', 6, 'blaise'); G.audio?.music?.set?.('action', 1); await d.down([B]); B.quit = true; await d.wait(0.5);
        await d.scene(async (c) => { const s = at(C, 0.9, -1.4, true); if (B.mode === 'down') { B.char?.reset?.(); B.mode = 'foot'; B.downT = 0; } B.ko = false; B.hp = 40; c.put(B, { ...s, yaw: C.yaw }); B.char?.play('cower', { loop: true, fade: 0 }); d.place({ ...at(C, -0.3, -0.6, true), yaw: C.yaw + Math.PI }); c.face(p, B); c.shot({ pos: P3(C, -1.5, 1.7, -2.9, true), at: P3(C, 0.7, 0.8, -1.4, true), fov: 46, time: 6 }); await c.line(B, 'Take them. My back is finished.', { mood: 'scared' }); await c.line(p, 'Put ice on it.'); await c.line(B, 'Very funny. Everything up here is ice.'); }); B.job = { k: 'loop', t: 0, clip: 'cower' }; B.persist = true;
        await d.use({ ...at(C, -0.5, -2.6, true) }, 'Take the bags', { r: 1.7, text: 'Take the bags', clip: 'pickup', sec: 0.7, icon: 'item' }); for (const b of bags) b.remove(); p.items.bags = 2;
        // ---- how deep is the snow ----
        await d.talk([['Reto', 'They have found the telephone. The cabin moves again in half a minute.'], [p, 'And then?'], ['Reto', 'Then you arrive at a station with twelve guards and a buffet.'], [p, 'Reto. How do I get down?'], ['Reto', 'How deep is the snow under you?'], [p, 'Deep.'], ['Reto', 'That is how.']]); offRule(); C.open(); d.goal('Jump'); d.help('Run over the edge. {jump} if you want to do it properly', 6, 'jump'); let nag = 0; const o = d.every((dt) => { nag += dt; if (nag > 14) { nag = -30; d.say('Reto', 'I am not saying hurry. I am saying they have a telephone and a crank.').catch(() => {}); } }); await d.until(() => p.y < C.roof - 2.2); o(); p.invuln = 14; G.audio?.music?.set?.('none'); G.slow(0.4, 1.5); d.say(p, 'I hate this paaaaart!', 1.6, 'scared').catch(() => {}); G.audio?.play('whoosh', { vol: 1 });
        await d.until(() => p.y - G.world.heightAt(p.x, p.z) < 0.6 || p.mode === 'down', { timeout: 9 }); const y = G.world.heightAt(p.x, p.z); for (let i = 0; i < 7; i++) G.fx?.burst('snowpuff', p.x + (Math.random() - 0.5) * 2.4, y + 0.2, p.z + (Math.random() - 0.5) * 2.4, { size: 2 + Math.random() * 3.4, n: 20, speed: 1.6 }); G.audio?.play('land_deep', { x: p.x, y, z: p.z, vol: 1 }); G.cam?.addShake?.(1); p.hp = Math.max(p.hp, 60); await d.wait(1.3); await d.black(0.5);
      },
    },
    { // ---- yesterday's news ----
      at: () => ({ x: SPOT.x + 6, z: SPOT.z + 9, yaw: 1.4 }), tod: 17.7,
      async run(d, S) {
        const p = d.p; d.law('off'); wind(d); const q = { x: SPOT.x + 6, z: SPOT.z + 9, yaw: 1.4 }; if (p.mode === 'down') { p.char?.reset?.(); p.mode = 'foot'; p.downT = 0; } d.place(q); p.invuln = 1; const v = S.sled = d.car('snowmobile', q.x + 3.4, q.z + 1, q.yaw, { color: 0xb3261e }), M = d.join({ x: q.x + 1.6, z: q.z + 0.3, yaw: q.yaw, onSkis: !v }, { follow: !v, scripted: !!v }); await d.wait(0.3); d.clear(0.7).catch(() => {});
        if (!S.again) await d.scene(async (c) => { p.char?.play('getup_front', { fade: 0 }); const y = p.y; c.shot({ pos: [p.x + 3, y + 0.8, p.z + 2.6], at: [p.x, y + 0.9, p.z], fov: 42, time: 4.4 }); await c.wait(1.2); await c.line(M, 'Nine points. You did not close your legs.'); c.face(M, p); c.face(p, M); await c.line(p, 'Drive.', { cam: { ang: 0.3, dist: 1.3 }, mood: 'angry' }); });
        const home = front('chalet', 8, 2); if (!v) { await skiAway(d, S, home); await kitchen(d, S, M, home); return; }
        await ride(d, S, M, v, home); await kitchen(d, S, M, home);
      },
    },
  ],
};

/** Reto drives, Mila sits behind him and finds out what is in the bags. */
async function ride(d, S, M, v, home) {
  const p = d.p, I = G.input, route = [pisteById.nair, pisteById.salastrains], R = { i: 0, s: 0, done: false }, foes = S.foes = []; G.vehicles.enter(M, v, 0, { instant: true }); G.vehicles.enter(p, v, 1, { instant: true }); v.lightsOn = true;
  const steer = (c, x, z, want) => { const e = wrapAngle(Math.atan2(x - c.x, z - c.z) - c.yaw), k = c.in; k.steer = clamp(-e * 2.1, -1, 1); const dv = want - c.speed; k.throttle = clamp(dv * 0.4 + 0.25, 0, 1); k.brake = dv < -2 ? clamp(-dv * 0.2, 0, 1) : 0; k.hand = 0; };
  M.job = { k: 'script', t: 0, fn: () => { const P = route[R.i].path, n = P.near(v.x, v.z, 320); if (!n) return false; R.s = n.s; if (n.s > P.length - 22) { if (R.i < route.length - 1) R.i++; else R.done = true; } if (R.done) { steer(v, home.x, home.z, Math.hypot(home.x - v.x, home.z - v.z) > 30 ? 13 : 5); return false; } const a = P.at(Math.min(P.length, n.s + 8 + Math.abs(v.speed) * 0.7), {}), sw = Math.sin(G.time * 0.5) * 2.4; steer(v, a.x - a.tz * sw, a.z + a.tx * sw, n.d > 30 ? 13 : 18.5); return false; } };
  // ---- throwing ----
  G.cam.free = true; G.cam.yaw = v.yaw + Math.PI * 0.94; G.cam.pitch = 0.1; G.cam.cut(); d.offs.push(() => { G.cam.free = false; G.reticle = false; }); let cd = 0, armed = false; const thrown = () => { const c = G.cam.dir, m = { x: p.x, y: p.y + 1.25, z: p.z }, sp = 27; let best = null, ba = 0.24; for (const n of foes) { if (n.removed || !n.vehicle) continue; const dx = n.x - m.x, dy = n.y + 0.9 - m.y, dz = n.z - m.z, l = Math.hypot(dx, dy, dz); if (l > 42) continue; const a = Math.acos(clamp((dx * c.x + dy * c.y + dz * c.z) / l, -1, 1)); if (a < ba) { ba = a; best = n; } } let dx = c.x, dy = c.y + 0.12, dz = c.z; if (best) { const b = best.vehicle, t = Math.hypot(b.x - m.x, b.z - m.z) / sp; dx = b.x + b.vx * t - p.vx * 0.7 * t - m.x; dz = b.z + b.vz * t - p.vz * 0.7 * t - m.z; dy = b.y + 1.0 - m.y + 4.9 * t * t; } const l = Math.hypot(dx, dy, dz) || 1; G.combat.throwAt(p, 'bundle', m.x, m.y, m.z, dx / l, dy / l, dz / l, sp); p.char?.play('throw', { upper: true, fade: 0.05, speed: 1.5 }); G.audio?.play('whoosh', { x: m.x, y: m.y, z: m.z, vol: 0.7 }); };
  d.every((dt) => { cd -= dt; if (armed && cd <= 0 && I.enabled && I.pressed('attack')) { cd = 0.42; thrown(); } });
  // ---- Blaise's colleagues ----
  let wave = 0, next = 9, side = 1; d.failIf(() => v.dead, 'The snowmobile is gone'); d.every((dt) => {
    next -= dt; const alive = foes.filter((n) => !n.removed && n.able && n.vehicle); if (next <= 0 && !R.done && wave < 6 && alive.length < 3) { wave++; next = 9; const P = route[R.i].path; for (let i = 0; i < (wave > 2 ? 2 : 1); i++) { side = -side; const s0 = Math.max(2, R.s - 46 - i * 9), g = onPiste(route[R.i], s0, side * 5), c = d.car('snowmobile', g.x, g.z, g.yaw, { color: 0x15181b }); if (!c) return; const n = d.foes([{ role: 'guard', name: 'Guard', x: g.x, z: g.z, yaw: g.yaw, hp: 30 }])[0]; G.vehicles.enter(n, c, 0, { instant: true }); c.vx = Math.sin(g.yaw) * 22; c.vz = Math.cos(g.yaw) * 22; c.speed = 22; c.lightsOn = true; n.slot = side; n.near = 0; n.job = { k: 'script', t: 0, fn: (m, h) => chase(m, h) }; foes.push(n); void P; } }
  });
  const chase = (n, dt) => { const c = n.vehicle; if (!c) return true; const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), out = n.near > 0 ? 1.7 : 3.6, back = n.near > 0 ? -0.3 : 4.5, x = v.x - sy * back - cy * n.slot * out + v.vx * 0.55, z = v.z - cy * back + sy * n.slot * out + v.vz * 0.55, dist = Math.hypot(c.x - v.x, c.z - v.z), al = (v.x - c.x) * sy + (v.z - c.z) * cy; steer(c, x, z, clamp(v.speed + (al - back) * 0.7, 6, 27)); n.t2 = (n.t2 || 0) + dt; if (dist < 6.5 && n.t2 > 3) n.near = 1; if (dist < 2.6 && !(n.ram > G.time)) { n.ram = G.time + 2.4; v.vx -= -cy * n.slot * 2.2; v.vz -= sy * n.slot * 2.2; G.cam.addShake(0.6); G.audio?.play('crash_small', { x: v.x, y: v.y + 0.5, z: v.z }); p.hurt({ amount: 7, type: 'shove', by: n, dx: 0, dz: 0, force: 0 }); } return false; };
  d.on('ko', ({ target }) => { if (foes.includes(target)) { target.mark?.remove(); target.foe = false; } }); d.on('hit', ({ target }) => { if (foes.includes(target) && !target.vehicle) { target.quit = true; target.foe = false; target.mark?.remove(); target.mark = null; } });
  d.goal('Hold on'); G.audio?.music?.set?.('chase', 0.9); await d.talk([[p, 'Reto?'], [M, 'What?'], [p, 'How much is in here?'], [M, 'Four hundred thousand. Why?'], [p, 'It is newspaper.'], [M, 'What?'], [p, 'Newspaper! All of it!'], [M, 'Which one?'], [p, 'Does it matter?'], [M, 'Then throw it!']]); armed = true; G.reticle = true; d.goal('Throw the newspapers at them'); d.help('Look around with the mouse, {attack} to throw', 6, 'news'); let k = 0; d.on('hit', ({ target }) => { if (!foes.includes(target)) return; k++; const l = { 1: [p, 'Extra! Extra!'], 3: [M, 'What does it say?'], 4: [p, 'Property prices!'], 6: [p, 'Sport section!'] }[k]; if (l) d.say(...l).catch(() => {}); });
  await d.until(() => R.done && Math.hypot(v.x - home.x, v.z - home.z) < 22, { timeout: 190 }); armed = false; G.reticle = false; G.cam.free = false; for (const n of foes) { if (!n.removed && n.vehicle) { n.job = null; n.vehicle.in.throttle = 0; n.vehicle.in.brake = 1; } n.mark?.remove(); n.mark = null; n.foe = false; n.quit = true; } G.audio?.music?.set?.('none'); await d.black(0.6); G.vehicles.exit(p, { instant: true }); G.vehicles.exit(M, { instant: true }); M.job = null; v.vx = v.vz = v.speed = 0;
}
/** The same way home on skis, for when there is nothing to sit on. */
async function skiAway(d, S, home) { const p = d.p; if (!p.onSkis) p.toSkis(true); S.foes = d.foes([-9, 9].map((o, i) => { const q = onPiste(pisteById.nair, 1200 - i * 12, o); return { role: 'guard', name: 'Guard', x: q.x, z: q.z, yaw: q.yaw, skis: true, onSkis: true, hp: 45, strength: 0.6 }; })); for (const n of S.foes) { n.topSki = 22; n.attack(p); } G.audio?.music?.set?.('chase', 0.9); d.goal('Ski home with the bags'); await d.reach(home, 26, { label: 'Safe house', icon: 'home' }); for (const n of S.foes) { n.quit = true; n.foe = false; n.mark?.remove(); G.ai.release(n); } await d.black(0.6); }
/** Two people, two bags, no money. */
async function kitchen(d, S, M, home) {
  const p = d.p, a = front('chalet', 3.2, 1.4), b = front('chalet', 3.2, 0.2); if (p.onSkis) p.toFoot(true); if (M.onSkis) M.toFoot(true); for (const n of S.foes || []) if (!n.removed) d.remove(n); p.items.bags = 0; void home;
  await d.scene(async (c) => {
    c.put(M, a); d.place(b); c.face(p, M); c.face(M, p); const g = front('chalet', 3.9, 0.8); d.prop('bag', g.x, g.z, { color: 0x2a3036, yaw: 0.6 }); d.prop('paper', g.x + 0.5, g.z + 0.3, { yaw: 1 }); await c.wait(0.3); c.over(p, M, { time: 5, side: -1 }); await c.fade(0, 0.7); await c.line(M, 'We have stolen the news.'); await c.line(p, 'And this. It was at the bottom.', { over: M, clip: 'point' }); await c.line(M, 'A key.', { cam: { ang: 0.3, dist: 1.3 } }); await c.line(p, 'A key for a time lock. It needs two of them. Habicht wears the other one around his neck.', { cam: { ang: -0.35, dist: 1.4 } }); await c.line(M, 'So the money never left the bank.', { over: p }); await c.line(p, 'Tomorrow at eleven they open the vault for Sternberg. Somebody has to count it.', { cam: { ang: 0.3, dist: 1.25 } }); await c.line(M, 'I am good at counting.', { cam: { ang: -0.3, dist: 1.25 } }); await c.line(p, 'You are good at falling. I count.', { over: M });
  }); p.items.vaultkey = 1; hud().note?.('Vault key, one of two', { icon: 'key', tone: 'good' });
}
