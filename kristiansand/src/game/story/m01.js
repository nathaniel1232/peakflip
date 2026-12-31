// Home from sea. Off the boat at Fiskebrygga at ten past eight, two men with somebody else's freezer, a van through Kvadraturen,
// and a cash box that has to go home to Posebyen.
import { G } from '../../core/G.js';
import { front, away, hud, streets, ground, uniform, putCar } from '../director.js';

// the basin at Fiskebrygga: the stall stands on the south quay with its back to the blue house. Not on the north side: that is the ground of a church (safe.js), nobody can fight there
const STALL = { x: -2591.5, y: 1, z: -77.6, yaw: 2.94 }, QUAY = { x: -2611.2, z: -93.4, yaw: 1.29 }, BERTH = { x: -2604.7, z: -96.4, yaw: -1.52 }, SEA = { x: -2585, z: -97.4, yaw: -1.52 };
const KOMBI = { x: -2625.8, z: -114.6, yaw: -1.2 }, VAN = { x: -2636.2, z: -117.4, yaw: -1.17 };
/** Up from the quay, across the grid, past Gudrun's own front door and down to the river. */
const ROUND = [[-2673, -130], [-2553, -422], [-2513, -575], [-2417, -674], [-2312, -781], [-2368, -835], [-2423, -887], [-2486, -946], [-2388, -1047], [-2314, -1123], [-2249, -1073]];
const path = () => streets(ROUND, { top: 21, head: [[VAN.x, VAN.z], [-2641.5, -112], [-2657, -113.6]] });
const step = (d = 2.2, s = 0) => front('home', d, s);

function setQuay(d, S) {
  if (S.set) return; S.set = true; const at = (f, s, turn = 0) => away(STALL, f, s, turn);
  S.stall = d.prop('stall', STALL.x, STALL.z, { yaw: STALL.yaw }); d.propAt('crates', STALL, -0.4, 2.7, { yaw: 0.3 }); d.propAt('fishbox', STALL, 0.5, -2.1, { yaw: 1.4 }); d.propAt('pot', STALL, -0.6, -2.7, { yaw: 0.5 }); d.propAt('pot', STALL, -1.1, -2.3, { yaw: 1.9 });
  d.propAt('notice', STALL, 2.9, 4.6, { yaw: 0.35, text: 'This quay|is being|improved' }); d.propAt('fence', STALL, -0.6, 11.6, { yaw: 0.05 }); d.propAt('fence', STALL, -0.7, 15.1, { yaw: 0.02 }); const m = G.moor?.slots?.get?.('Fiskebrygga2'); if (m) { m.wait = G.time + 900; if (m.v && !m.v.driver) G.vehicles.remove(m.v); m.v = null; } // the boat that lies where Dagfinn comes in
  S.g = d.spawn({ role: 'local', name: 'Gudrun', hp: 400, temper: 'hero', strength: 0.7, team: 'staff', ...at(-0.95, 0.5) }); S.g.friend = G.player; S.g.job = { k: 'stand', t: 0, yaw: STALL.yaw, clips: ['talk_angry', 'point', 'idle_look'], gap: 2 };
  const [a, b] = S.men = [d.spawn({ role: 'thug', name: 'Jan Egil', look: uniform('grevling', 3, { sex: 'm', age: 0.55, build: 0.8 }), team: 'foe', temper: 'hero', hp: 62, strength: 0.65, ...at(2.1, -2.9, 1.5) }), d.spawn({ role: 'thug', name: 'Preben', look: uniform('grevling', 11, { sex: 'm', age: 0.12, build: 0.35 }), team: 'foe', temper: 'hero', hp: 44, strength: 0.5, ...at(2.3, -1.2, 1.5) })];
  S.geir = d.spawn({ role: 'thug', name: 'Geir', look: uniform('grevling', 21, { sex: 'm', age: 0.4 }), team: 'foe', temper: 'coward', hp: 160, ...at(1.55, 1.1, Math.PI) }); S.geir.job = { k: 'stand', t: 0, yaw: STALL.yaw + Math.PI, clips: ['idle_look', 'drink_beer'], gap: 3 };
  S.freezer = d.prop('freezer', a.x, a.z, { yaw: STALL.yaw, solid: false }); S.kombi = d.car('kombi', KOMBI.x, KOMBI.z, KOMBI.yaw, { color: 0x9c3b2e, owner: 'player', locked: false, dirt: 0.6 }); S.van = d.car('van', VAN.x, VAN.z, VAN.yaw, { color: 0x1d2b44, locked: true, firm: 0 });
  // a few people who are up early anyway
  d.extra({ x: -2614.6, z: -92.6, yaw: 1.4, clips: ['idle_phone', 'idle_look'] }); d.extra({ x: -2604.4, z: -82.2, yaw: 2.2, clips: ['talk_a', 'laugh', 'idle_look'], gap: 2 }); d.extra({ x: -2603.6, z: -83.4, yaw: -1.0, clips: ['talk_b', 'shrug', 'idle_look'], gap: 2 }); void b;
}
/** Two men and a freezer: it hangs between them until somebody says something. */
function carry(d, S) {
  const [a, b] = S.men, f = S.freezer, way = [away(STALL, 3.4, -5.5), away(STALL, 3.0, -3.0)]; let k = 0, go = true; for (const m of S.men) { m.job = null; m.phoneless = true; }
  const next = () => { if (!go || d.dead) return; const q = way[k++ % 2]; a.goTo(q.x, q.z, { r: 0.5 }).then((ok) => { if (ok && go) G.after(1.6, next); }); }; next(); let lag = 0;
  const off = d.every((dt) => { if (!go) return; lag -= dt; if (lag <= 0) { lag = 0.3; const q = away({ x: a.x, z: a.z, yaw: STALL.yaw }, 0, 1.5); if (Math.hypot(q.x - b.x, q.z - b.z) > 0.35) b.goTo(q.x, q.z, { r: 0.25 }); } f.move((a.x + b.x) / 2, Math.min(a.y, b.y) + 0.42 + Math.sin(d.t * 5) * 0.012, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2, { solid: false }); });
  return (drop) => { go = false; off(); for (const m of S.men) m._finish?.(false); if (drop) { f.move(f.x, ground(f.x, f.z), f.z, f.yaw, { solid: true }); G.audio?.play('crash_small', { x: f.x, y: f.y, z: f.z }); G.fx?.burst('impact', f.x, f.y + 0.1, f.z, { size: 1.5, color: 0xb9b2a4 }); G.cam?.addShake?.(0.15); } };
}

export default {
  id: 'home', name: 'Home from sea', letter: 'G', lead: 'tarjei', pay: 500, after: [], at: () => ({ ...QUAY }), verb: 'Go ashore',
  stages: [
    { // ---- ten past eight, Fiskebrygga ----
      at: () => ({ ...QUAY }), tod: 8.17,
      async again(d, S) { S.short = true; },
      async run(d, S) {
        const p = d.p; G.tod = 8.17; d.weather('clear', 1200); G.sky?.refresh?.(G.camera); d.law('off'); d.place(QUAY); setQuay(d, S); S.end = carry(d, S);
        S.boat = d.boat('snekke', S.short ? BERTH.x : SEA.x, S.short ? BERTH.z : SEA.z, S.short ? BERTH.yaw : SEA.yaw, { owner: 'Dagfinn' }); S.dag = d.spawn({ role: 'local', name: 'Dagfinn', team: 'staff', x: BERTH.x, z: BERTH.z, y: 0.6, yaw: BERTH.yaw }); d.seat(S.dag, S.boat, 0);
        if (!S.short) await d.scene(async (c) => {
          p.char?.hold?.('bag', 'R'); const b = S.boat || BERTH; let run = !!S.boat; const off = d.every((dt) => { if (!run) return; const I = S.boat.in, l = Math.hypot(BERTH.x - S.boat.x, BERTH.z - S.boat.z); if (I) { I.throttle = l > 7 ? 0.5 : 0; I.brake = l < 5 ? 0.7 : 0; I.steer = 0; } void dt; });
          G.fade(0, 1.2); hud().banner('Sørland Outlaw', 'Fiskebrygga, ten past eight'); c.shot({ pos: { x: -2612.2, z: -90.6, h: 1.5 }, to: { x: -2611.4, z: -91.4, h: 1.5 }, at: [b.x, 0.9, b.z], atTo: [BERTH.x, 1.2, BERTH.z], fov: 40, fovTo: 36, time: 3.6, shake: 0.5 }); G.audio?.play('gulls', { x: b.x, y: 6, z: b.z, vol: 0.6 }); await c.wait(0.7); await c.line(S.dag, 'Four years, and you come home with the same bag.', { sec: 2.6 });
          run = false; if (S.boat) { S.boat.in.throttle = 0; if (Math.hypot(BERTH.x - S.boat.x, BERTH.z - S.boat.z) > 3) putCar(S.boat, BERTH.x, BERTH.z, BERTH.yaw, 0.3); } off(); await c.line(p, 'It is a good bag.', { cam: { ang: 0.55, dist: 1.9, h: 1.45, push: 0.2 }, sec: 1.7 });
          const [a, m] = S.men; c.face(p, a); c.shot({ pos: { x: p.x - 1.6, z: p.z - 0.3, h: 1.75 }, to: { x: p.x - 1.0, z: p.z + 0.1, h: 1.7 }, at: { x: (a.x + m.x) / 2, z: (a.z + m.z) / 2, h: 1.1 }, fov: 30, fovTo: 24, time: 2.8 }); await c.line(S.g, 'Not by the lid. That lid is older than you are.', { mood: 'angry', sec: 2.6 }); p.char?.hold?.(null, 'R');
        }); else G.fade(0, 0.6);
        p.yaw = p.foot.yaw = QUAY.yaw - 0.35; G.cam.yaw = p.yaw; d.goal("Go to Gudrun's stall"); d.help('{up} {left} {down} {right} to walk, hold {sprint} to run', 6, 'walk');
        d.aside(async () => { await d.wait(1.4); if (!S.short) await d.talk([[S.men[1], 'Sorry.'], [S.g, 'Do not say sorry to me with my freezer in your hands.', 'angry'], [S.men[1], 'Sorry.']]); }); d.every(() => { if (S.dag?.able && S.boat && !S.waved && p.distTo?.(S.boat) > 9) { S.waved = true; S.dag.say('Say hello to Gudrun. From a distance.', 3); } });
        await d.reach(away(STALL, 4.6, -0.8), 4.4, { icon: 'goal', label: 'Gudrun' });
      },
    },
    { // ---- the freezer ----
      at: () => away(STALL, 7.5, 1.5, Math.PI), tod: 8.2,
      async run(d, S) {
        const p = d.p; d.law('off'); setQuay(d, S); if (!S.end) S.end = carry(d, S); const [a, b] = S.men, g = S.g, f = S.freezer; let pick = 0;
        if (!S.again) await d.scene(async (c) => {
          const m = away(STALL, 4.4, 0.9, Math.PI); c.put(p, m); c.put(g, away(STALL, 1.5, 0.2)); c.face(g, a); c.face(p, g); const e = away(STALL, 7.6, 3.4), l = away(STALL, 1.6, -1.8); c.shot({ pos: { ...e, y: undefined, h: 1.9 }, to: { ...away(STALL, 7.0, 2.9), y: undefined, h: 1.75 }, at: { ...l, y: undefined, h: 1.1 }, fov: 42, time: 2.8 }); await c.wait(1.2);
          S.end(false); c.face(a, g); c.face(b, g); f.move((a.x + b.x) / 2, Math.min(a.y, b.y) + 0.42, (a.z + b.z) / 2, f.yaw, { solid: false });
          await c.line(a, 'From the first of August there are no stalls here. It is in the letter.', { over: g }); await c.line(g, 'I used the letter for herring. It was very absorbent.', { cam: { ang: -0.4, dist: 1.5 }, clip: 'shrug' });
          await c.line(b, 'We are only moving it.', { cam: { ang: 0.4, dist: 1.6 } }); c.face(a, p); c.face(b, p); c.face(g, p); await c.line(a, 'And who are you?', { over: p }); await c.line(g, 'My grandson. He is four years late.', { cam: { ang: 0.35, dist: 1.55 } }); c.shot({ pos: { ...away(STALL, 1.2, 0.9), y: undefined, h: 1.7 }, at: p, fov: 32, time: 8, dof: 1 });
          pick = await d.choose(['Put it down', 'Let me take one end'], { sec: 7 }); c.skip = false;
          if (pick === 1) { await c.line(p, 'That looks heavy. Let me take one end.', { cam: { ang: -0.35, dist: 1.6 } }); c.put(p, away({ x: b.x, z: b.z, yaw: Math.atan2(b.x - a.x, b.z - a.z) }, 0.55, 0, Math.PI)); c.two(a, p, { side: -1, dist: 2.6, time: 3 }); await c.line(a, 'Finally. Somebody with manners.', { sec: 1.6 }); p.char?.play('shove', { fade: 0.08 }); await c.wait(0.3); S.end(true); const s = Math.atan2(a.x - p.x, a.z - p.z); f.smash(5, p); a.hurt?.({ type: 'melee', amount: 26, by: p, dx: Math.sin(s), dz: Math.cos(s), force: 6, knock: true }); G.slow?.(0.35, 0.7); await c.wait(1.1); }
          else { await c.line(p, 'Put it down.', { cam: { ang: -0.35, dist: 1.6 } }); await c.line(b, 'Here?', { over: p, sec: 1.1 }); c.shot({ pos: { ...away(STALL, 6.4, -4.4), y: undefined, h: 0.9 }, at: { x: f.x, z: f.z, h: 0.5 }, fov: 36, time: 2.2 }); await c.wait(0.25); S.end(true); await c.wait(1.1); await c.line(a, 'Not like that, Preben.', { sec: 1.4 }); }
        }); else S.end(true);
        d.goal('Throw them out'); d.music('tension', 0.7); d.help('{attack} to hit, hold it for a hard one', 5, 'fight1'); G.after(7, () => { if (!d.dead) d.help('Hold {aim} to face somebody, tap {jump} to slip a punch', 6, 'fight2'); });
        for (const m of S.men) { m.phoneless = true; m.foe = true; m.mark = d.marker({ ref: m, icon: 'foe', tone: 'red', small: true }); } G.after(pick === 1 ? 1.4 : 0.1, () => { if (!d.dead) for (const m of S.men) if (m.able) m.attack(p); }); d.crowd('look', { sec: 12 });
        g.job = null; c0(d, g, away(STALL, 1.3, 0.6)); d.aside(async () => { await d.talk([[g, 'Not the face. He needs it to understand things.'], [b, 'I am only here on trial!', 'scared']]); await d.wait(4); await d.say(g, 'Left. No, your other left.'); });
        G.after(9, () => { if (!d.dead && S.geir.able) { S.geir.job = null; S.geir.goTo(VAN.x + 2.2, VAN.z - 1.6, { run: 0 }); } });
        await d.down(S.men); d.music(null); await d.wait(0.7);
      },
    },
    { // ---- the van through Kvadraturen ----
      at: () => ({ x: KOMBI.x + 1.2, z: KOMBI.z + 2.6, yaw: KOMBI.yaw + 0.9 }), tod: 8.25,
      async run(d, S) {
        const p = d.p; d.law('off'); setQuay(d, S); const { geir: n, g, van, kombi } = S, way = path(); if (S.again) for (const m of S.men) d.remove(m); if (!van || !kombi || !way) { S.free = true; return; } S.end?.(!S.freezer.col.length);
        await d.scene(async (c) => {
          n.act = null; c.put(n, away(VAN, 0.2, 2.1, -1.6)); n.char?.hold?.('suitcase', 'R'); c.pass(n, { ...away(VAN, 3.5, 6.2), y: undefined, h: 1.5 }, { time: 2.6, fov: 32 }); await c.line(n, 'I only drive.', { sec: 1.5 }); n.char?.hold?.(null, 'R'); d.seat(n, van, 0); van.engineOn = true;
          c.face(g, p); await c.line(g, 'My cash box! Tarjei, that is the whole of June!', { cam: { ang: 0.35, dist: 1.5 }, mood: 'angry', sec: 2.4 }); if (!S.again) await c.line(g, 'Take the car. The key is in it. It has been in it for four years.', { cam: { ang: -0.3, dist: 1.7 }, sec: 3 });
        });
        d.crowd('look', { x: VAN.x, z: VAN.z }); d.help('{ride} to get into a car', 5, 'car1'); let off = false; const D = { t: 0 }; const wait = d.every((dt) => { D.t += dt; if (!off && D.t > 5.5 && p.vehicle !== kombi) { off = true; n.say('Sorry about this!', 2); } });
        const lead = d.auto(van, way, { v: 0.42 }); await d.getIn(kombi, { text: 'Take the old hatchback' }); wait(); lead.end(); const D2 = lead.i; d.music('chase', 0.8); d.help('{up} to drive, {down} to brake, {jump} for the handbrake', 6, 'car2');
        const rest = trim(way, D2), res = await d.chase(van, rest, { text: "Get Gudrun's cash box back", lost: 'The van got away', ram: 4, onRam: (k) => { n.say(['Not the van! It is leased!', 'I have a bad neck!', 'I will be blamed for that one!', 'All right! All right!'][k - 1], 2); }, lines: [
          ['Gudrun', 'Are you behind him?'], ['me', 'Yes.'], ['Gudrun', 'Then stop talking and drive.'], ['Gudrun', 'My good scissors are in that box as well.'], ['me', 'Whose jackets were those?'], ['Gudrun', 'Grevling Eiendom. They want flats on the quay. With private water.'], ['me', 'Water is not private.'], ['Gudrun', 'I said that. He wrote it down.'], ['me', 'He is driving past your house now.'], ['Gudrun', 'Is the kitchen window open?'], ['me', 'Yes.'], ['Gudrun', 'Then it will be cold in there.'],
        ] });
        d.music(null); S.res = res; d.goal('Get the cash box'); await d.until(() => Math.abs(van.speed) < 1.5, { timeout: 4 }); G.after(0.5, () => { if (!d.dead && n.vehicle) G.vehicles.exit(n, {}); });
        await d.reach(van, 9, { icon: 'item', stop: true }); if (p.vehicle) { d.goal('Get out and talk to him'); d.help('{ride} to get out', 4, 'car3'); } await d.reach(n, 5, { mode: 'foot', until: () => n.ko });
        const talk = !n.ko && !n.dead; if (talk) { n._drop?.(); n.act = null; n.quit = true; } await d.scene(async (c) => {
          if (!talk) { c.on(p, { ang: 0.5, dist: 2, time: 2.4 }); await c.line(p, 'He will want his jacket back when he wakes up.'); return; } if (n.vehicle) G.vehicles.exit(n, { instant: true }); const m = away({ x: n.x, z: n.z, yaw: Math.atan2(p.x - n.x, p.z - n.z) }, 1.6); c.put(p, { x: m.x, z: m.z }); c.face(p, n); c.face(n, p); n.char?.play('hands_up', { loop: true, fade: 0.1 }); c.two(n, p, { dist: 2.4, time: 3.2 });
          await c.line(n, res === 'end' ? 'There is a river here.' : 'I took the box by mistake.', { mood: 'scared' }); await c.line(p, res === 'end' ? 'It has been there for a while.' : 'And drove away by mistake.', { over: n }); n.char?.stop?.(0.2); await c.line(n, 'One thing led to another. Here. The scissors are inside. I looked.', { over: p, clip: 'shrug' }); c.shot({ pos: { ...away(p, -0.9, 0.7), y: p.y + 1.7 }, at: n, fov: 32, time: 8 });
          const k = await d.choose(['Go home, Geir', 'Leave the jacket here'], { sec: 7 }); c.skip = false; if (k === 1) { G.missions.flags.jacket = true; await c.line(p, 'Leave the jacket here.', { over: n }); await c.line(n, 'It has my name on the inside.', { over: p }); await c.line(p, 'Then I am Geir.', { cam: { ang: 0.4, dist: 1.5 } }); n.setLook({ ...n.look, outfit: 'casual', colors: { ...n.look?.colors, a: 0x9fb7c9 } }); } else { await c.line(p, 'Go home, Geir.', { over: n }); await c.line(n, 'How did you know my name?', { over: p }); await c.line(p, 'It is on the jacket.', { cam: { ang: 0.4, dist: 1.5 } }); }
        }); if (talk) { n.job = null; n.flee(p, 14); } S.free = true;
      },
    },
    { // ---- Posebyen ----
      at: () => ({ x: -2262, z: -1080, yaw: 0.7 }), tod: 8.6,
      async again(d, S) { S.kombi = d.car('kombi', -2256, -1080, -0.75, { color: 0x9c3b2e, owner: 'player' }); },
      async run(d, S) {
        const p = d.p, H = step(3.4), kerb = { ...step(6.2, 1), y: ground(step(6.2, 1).x, step(6.2, 1).z) }; d.law('off'); if (!S.kombi && G.vehicles) S.kombi = p.vehicle; const g = S.g && !S.g.removed ? S.g : (S.g = d.spawn({ role: 'local', name: 'Gudrun', hp: 400, team: 'staff', temper: 'hero', ...step(1.2) })); g.persist = true; g.friend = p; g.act = g.job = null; { const q = step(1.2); g.place(q.x, q.y, q.z, q.yaw); }
        d.help('{map} opens the map', 5, 'map'); await d.drive(kerb, { r: 9, text: 'Bring the cash box home to Posebyen', label: 'Home', icon: 'home', lines: [['me', 'I have the box.'], ['Gudrun', 'Count it.'], ['me', 'I am driving.'], ['Gudrun', 'Then count it at the lights.'], ['me', 'Who is buying the quay?'], ['Gudrun', 'Henning Grevling. He is always just asking.'], ['Gudrun', 'I took a taxi. I am home already. Wipe your feet.']] });
        if (p.vehicle) await d.until(() => !p.vehicle || Math.abs(p.speed) < 1, { timeout: 5 }); g.act = null; g.job = { k: 'stand', t: 0, yaw: H.yaw, clips: ['idle_look'], gap: 5 }; if (g.vehicle) G.vehicles.exit(g, { instant: true });
        await d.scene(async (c) => {
          if (p.vehicle) G.vehicles.exit(p, { instant: true }); c.put(g, step(1.3)); c.put(p, { ...step(3.3, 0.5), yaw: H.yaw + Math.PI }); c.face(g, p); c.face(p, g); c.shot({ pos: { ...step(8.5, 5.5), y: undefined, h: 1.4 }, to: { ...step(7.6, 4.6), y: undefined, h: 1.6 }, at: { ...step(0.6), y: undefined, h: 1.9 }, fov: 44, time: 3.2 }); await c.wait(1.4);
          await c.line(g, 'It is forty-five kroner short.', { over: p }); await c.line(p, 'He had a waffle.', { over: g }); await c.line(g, 'Then it is not short.', { cam: { ang: 0.4, dist: 1.5 } }); await c.line(g, 'Your room is as you left it. I have rented it to a student. He is away until August.', { cam: { ang: -0.35, dist: 1.6 } });
          await c.line(p, 'And the quay?', { over: g }); await c.line(g, 'They sent this. Fifteen pages. They want me to sign that I have understood it.', { over: p, clip: 'point' }); await c.line(p, 'What did you sign?', { over: g, sec: 1.6 }); await c.line(g, 'One waffle, forty-five kroner. Now eat something.', { cam: { ang: 0.3, dist: 1.4 } });
        });
        const R = await d.open('home'); const bed = d.spot('home', 'bed'), wd = d.spot('home', 'wardrobe'); g.job = null; if (R) { const e = d.spot('home', 'entry'); g.goTo(e.x, e.z, { r: 0.8 }); await d.reach({ ...bed, y: R.y }, Math.max(4, Math.min(R.w, R.d) * 0.6), { text: 'Go inside', icon: 'home', route: false, until: () => G.rooms?.current === 'home' }); void wd; d.help('A bed is for sleeping and saving. The wardrobe is for being somebody else.', 7); await d.wait(2.5); } else d.help('This is home. You can sleep, save and change here.', 6);
        d.text('Gudrun', 'I have put 500 in your jacket. For petrol. And a shirt.');
      },
    },
  ],
  finish(G) { const s = G.leads?.saved; if (s?.ida) Object.assign(s.ida, front('brottsjo', 3, 2)); },
};
/** Sends somebody there without waiting. */
const c0 = (d, n, q) => { n.goTo(q.x, q.z, { run: 1 }).then(() => { if (!n.removed && !d.dead) n.job = { k: 'stand', t: 0, clips: ['talk_angry', 'point', 'clap'], gap: 2 }; }); };
/** The rest of a lane from point i on. */
function trim(L, i) { i = Math.min(i, L.n - 4); const c = (a) => a.slice(i), s = c(L.s).map((v) => v - L.s[i]); return { n: L.n - i, x: c(L.x), y: c(L.y), z: c(L.z), v: c(L.v), s, len: s.at(-1) }; }
