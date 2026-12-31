// Brottsjø. Coffee with somebody who laughs at the wrong moment, five men in navy jackets, a bill that grows by itself,
// and a police inspector with a coffee of her own.
import { G } from '../../core/G.js';
import { front, away, uniform, ground } from '../director.js';

const ID = 'brottsjo', door = (d, s = 0) => front(ID, d, s), kr = (n) => G.economy?.fmt?.(n) ?? `${n} kr`;
/** Where Kirkegata ends, thirty metres from the door: as close as a car gets. */
const KERB = { x: -2688.6, z: -741.2, yaw: -0.8 };
/** A quieter corner of the shopping street, away from the police car. */
const MARKENS = { x: -2707, z: -601 };
const facing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
/** On the floor by the first stool: the anchor itself is as high as the seat. */
const stool = (d) => { const R = d.room(ID); return R ? { ...d.spot(ID, 'stools', 0), y: R.y } : door(2.6, -1.1); };
const mid = (d) => { const R = d.room(ID); return R ? { x: R.x, y: R.y, z: R.z } : door(4); };

/** Siv behind the bar, Ida in front of it, a few people who came for a quiet beer. */
async function setBar(d, S) {
  if (S.set) return; S.set = true; const R = S.R = await d.open(ID), sp = (n, i = 0) => d.spot(ID, n, i);
  if (!R) { for (const s of [-3.4, 3.2]) d.propAt('bartable', door(3.6, s), 0, 0); d.propAt('crates', door(1.2, -5), 0, 0, { yaw: 0.2 }); } else for (let i = 0; i < 2; i++) { const q = sp('dance', i * 2); d.prop('bartable', q.x, q.z, { y: q.y ?? R.y, yaw: i }); }
  S.siv = d.staff(ID, 'clerk', { role: 'staff', name: 'Siv', hp: 300, temper: 'hero', strength: 0.9 }); S.siv.persist = true; const st = sp('stools', 1), i = d.join({ x: st.x, y: st.y, z: st.z, yaw: st.yaw }, { follow: false, scripted: true }); S.ida = i; if (R && !st.guess) i.job = { k: 'sit', t: 0, seat: { kind: 'bar', ...st }, clips: ['sit_talk', 'laugh', 'drink_beer'] }; else { const f = door(2.4, 0.4); if (!R) i.place(f.x, f.y, f.z, f.yaw + 2.2); i.job = { k: 'stand', t: 0, clips: ['laugh', 'idle_look'], gap: 3 }; }
  S.guests = []; for (let k = 0; k < 5; k++) { const q = sp(R ? 'seats' : 'customers', k * 2 + 3); S.guests.push(d.extra(R && !q.guess ? { x: q.x, y: q.y, z: q.z, yaw: q.yaw, seat: { kind: 'chair', ...q }, clips: ['drink_beer', 'sit_talk', 'laugh'] } : { x: q.x, y: q.y, z: q.z, yaw: facing(q, mid(d)), clips: ['drink_beer', 'talk_a', 'laugh'], gap: 3 })); }
}
/** On her feet and on the player's side. */
const standIda = (d, S) => { const i = S.ida; if (i.mode === 'sit') G.ai._leaveSeat?.(i); if (i.mode === 'sit') i.mode = 'foot'; i.seatRef = null; i.job = null; };
const place = (n, q) => { if (n.isPlayer && n.mode === 'sit') n.stand?.(); n.place(q.x, q.y ?? ground(q.x, q.z), q.z, q.yaw ?? n.yaw); };

export default {
  id: 'brottsjo', name: 'Brottsjø', letter: 'I', lead: 'tarjei', pay: 1200, after: ['home'], verb: 'Go in', allowDrunk: true, at: () => ({ ...door(5, 2.5), yaw: door(5).yaw + Math.PI }),
  message: ['Gudrun', 'A girl was at the door. She laughed at the freezer. She says it is about Grevling. Bar Brottsjø, half past four. Comb your hair.'],
  stages: [
    { // ---- half past four ----
      tod: 16.5, at: () => ({ ...door(5, 2.5), yaw: door(5).yaw + Math.PI }),
      async run(d, S) {
        const p = d.p; d.law('off'); if (G.tod < 16.5 || G.tod > 20) { await d.black(0.5); d.time(16.5); } await setBar(d, S); d.clear(0.6); const { siv, ida, R } = S, q = stool(d); siv.friend = ida.friend = p;
        await d.reach({ x: ida.x, y: ida.y, z: ida.z }, R ? 3.4 : 2.6, { text: 'Find the girl who laughed at the freezer', label: 'Bar Brottsjø', icon: 'bar', route: false });
        let k = 0; await d.scene(async (c) => {
          place(p, { ...q, yaw: facing(q, siv) }); c.face(ida, p); c.face(siv, p); c.two(p, ida, { side: -1, dist: 2.3, h: 1.6, time: 3 }); await c.line(siv, "You are Gudrun's. You have her way of not saying hello.", { sec: 2.8 }); await c.line(p, 'Hello.', { over: siv, sec: 1.2 }); await c.line(siv, 'There it is. What are you having?', { cam: { ang: 0.35, dist: 1.5 } }); await c.line(p, 'Coffee.', { over: siv, sec: 1.1 });
          c.face(p, ida); await c.line(ida, 'I heard about the stall. That is just awful.', { cam: { ang: 0.3, dist: 1.4 }, clip: 'laugh', mood: 'happy' }); await c.line(ida, 'Sorry. It comes out when it wants to.', { over: p }); await c.line(p, 'Have we met?', { cam: { ang: -0.3, dist: 1.5 } }); await c.line(ida, 'Once. You drove through my father\'s boathouse.', { over: p }); await c.line(p, 'That was the brakes.', { over: ida }); await c.line(ida, 'He calls it the drive-in now.', { cam: { ang: 0.4, dist: 1.35 }, clip: 'laugh' });
          c.two(p, ida, { side: -1, dist: 2.5, time: 9 }); k = await d.choose(['Coffee, as I said', 'Three small ones. The slower one pays'], { sec: 8 }); c.skip = false;
        });
        if (k === 1) { const r = await d.mini('drink', { rival: 'Ida', rounds: 3, skill: 0.5 }); if (r?.win) { p.drink?.('beer'); await d.say(ida, 'Four years on a ship. I should have thought about that.'); G.missions.flags.drank = 1; } else { G.economy?.spend?.(3 * 109, 'Bar Brottsjø'); await d.say(ida, `That is ${kr(327)}. And one for the boathouse.`); G.missions.flags.drank = 0; } } else { p.drink?.('coffee'); await d.say(siv, 'Coffee. Half past four on a Thursday. I will put it on the wall.'); }
        await d.scene(async (c) => {
          c.face(p, ida); c.face(ida, p); await c.line(ida, 'I hang lights for concerts. On Saturday I hang them for Henning Grevling. Hotel Skagerak.', { over: p }); await c.line(ida, 'He has a model of the new quay. With small plastic people.', { cam: { ang: 0.35, dist: 1.4 } }); await c.line(p, 'Is there a stall?', { over: ida }); await c.line(ida, 'There is a small plastic tree.', { over: p }); G.audio?.play('door_open', { x: q.x, y: q.y, z: q.z, vol: 0.8 }); await c.line(siv, 'And there is a big plastic man. Do not look round.', { cam: { ang: -0.2, dist: 1.5 } });
        });
      },
    },
    { // ---- Roar and his jackets ----
      tod: 16.7, at: (d) => { const q = stool(d); return { ...q, yaw: q.yaw }; },
      async run(d, S) {
        const p = d.p; d.law('off'); await setBar(d, S); const { siv, ida, R } = S, e = R ? d.spot(ID, 'entry') : door(8, 1), m = mid(d), into = R ? facing(e, m) : door(1).yaw + Math.PI, slot = (f, s) => away({ x: e.x, y: e.y, z: e.z, yaw: into }, f, s), flags = G.missions.flags; standIda(d, S); siv.friend = ida.friend = p; if (R && !G.inside) { place(p, { ...stool(d), yaw: facing(stool(d), siv) }); G.cam.cut?.(); }
        const men = [[0.6, 1.0], [0.4, -1.1], [-0.2, 1.9], [-0.3, -1.9]].map(([f, s], i) => { const q = slot(R ? f : f, s); return d.spawn({ role: 'thug', name: ['Torleif', 'Kim', 'Bjarte', 'Even'][i], look: uniform('grevling', 31 + i * 7, { sex: 'm' }), team: 'foe', temper: 'hero', hp: [58, 50, 54, 46][i], strength: 0.6, x: q.x, y: q.y, z: q.z, yaw: into }); }), rq = slot(1.5, 0), roar = d.spawn({ role: 'bouncer', name: 'Roar Bjelke', team: 'foe', temper: 'hero', hp: 118, strength: 1, x: rq.x, y: rq.y, z: rq.z, yaw: into }); for (const n of [...men, roar]) { n.phoneless = true; n.job = { k: 'stand', t: 0, clips: ['idle_look'], gap: 6 }; }
        let k = 0; if (!S.again) { await d.scene(async (c) => {
          c.face(p, roar); c.face(ida, roar); c.shot({ pos: { ...slot(3.6, 1.5), h: 1.25 }, to: { ...slot(3.2, 1.1), h: 1.35 }, at: { x: roar.x, y: roar.y, z: roar.z, h: 1.45 }, fov: 40, time: 3 }); await c.wait(0.8); roar.char?.play('point', { fade: 0.2 }); await c.line(roar, 'Good afternoon. That picture is hanging crooked.', { sec: 2.4 }); await c.line(siv, 'It is a picture of a ship. It is supposed to.', { cam: { ang: 0.3, dist: 1.6 } });
          await c.line(roar, flags.jacket ? 'One of my men came home without his jacket. He was cold. It is July.' : 'One of my men came home with a freezer lid for a face. Who here is good with freezers?', { cam: { ang: -0.35, dist: 1.7 } }); d.crowd('look', { x: p.x, z: p.z, r: 14, sec: 9 }); c.on(p, { ang: 0.4, dist: 1.8, time: 2.6 }); await c.wait(1.2); await c.line(ida, 'Everybody is looking at you.', { cam: { ang: 0.3, dist: 1.5 }, clip: 'laugh', sec: 1.8 }); c.over(p, roar, { time: 12 });
          k = await d.choose(['That was me', `A round for the gentlemen (${kr(436)})`, 'He left through the kitchen'], { sec: 8 }); c.skip = false; if (k === 1 && !(G.economy ? G.economy.spend(436, 'A round') : true)) k = 0;
          if (k === 0) { await c.line(p, 'That was me.', { cam: { ang: 0.35, dist: 1.5 }, sec: 1.4 }); await c.line(roar, 'Thank you. That saves a lot of talking.', { over: p }); }
          else if (k === 1) { await c.line(p, 'Siv. Four beers for the gentlemen. They have been carrying things.', { cam: { ang: 0.35, dist: 1.5 } }); await c.line(men[2], 'It is quite warm outside, Roar.', { cam: { ang: 0.3, dist: 1.6 } }); await c.line(roar, 'We are working, Bjarte.', { cam: { ang: -0.3, dist: 1.6 } }); await c.line(men[3], 'We could work sitting down.', { cam: { ang: -0.3, dist: 1.6 } }); }
          else { await c.line(p, 'He left through the kitchen.', { cam: { ang: 0.35, dist: 1.5 } }); await c.line(roar, 'Even. The kitchen.', { over: p }); men[3].goTo(m.x, m.z, { run: 1 }); await c.wait(0.9); await c.line(roar, 'And you are standing on my foot because?', { over: p }); }
        }); }
        const drinkers = k === 1 ? [men[2], men[3]] : k === 2 ? [men[3]] : []; for (const n of drinkers) { n.quit = true; n.team = null; const q = d.spot(ID, k === 2 ? 'backdoor' : 'customers', men.indexOf(n) + 2); if (k === 2) { n.goTo(q.x, q.z, { run: 1 }).then(() => { if (!d.dead && !n.removed) d.remove(n); }); } else n.goTo(q.x, q.z, { r: 1.1 }).then(() => { if (!n.removed) { n.char?.hold?.('beer', 'R'); n.job = { k: 'stand', t: 0, clips: ['drink_beer', 'cheer', 'laugh'], gap: 2 }; } }); }
        const foes = men.filter((n) => !drinkers.includes(n)); if (k === 2) { roar.stagger = 1.6; roar.hp -= 22; roar.char?.play('hit_head', { fade: 0.05 }); }
        // the bill: everything that breaks is written down
        let bill = 0, said = 0; const add = (n) => { bill += n; }; d.on('smashed', () => add(1180)); d.on('hit', (e) => { if (e.target?.team === 'foe') add(35); else if (e.target === siv) add(500); }); d.on('noise', (e) => { if (e.kind === 'bottle') add(189); }); const off = d.gauge('bill', "Siv's bill", () => ({ text: kr(bill) })); d.every(() => { const t = [[1200, 'That was my good table.'], [3000, 'Table two. I am writing.'], [5200, 'Keep going. I wanted a new floor.']][said]; if (t && bill > t[0]) { said++; siv.say(t[1], 2.4); } });
        d.goal('Throw them out of the bar'); d.music('fight', 0.8); d.help('A bottle is a weapon, once. {grab} picks up and throws', 5, 'bottle'); ida.scripted = false; ida.follow(p); for (const n of [...foes, ...(foes.length < 3 ? [roar] : [])]) { n.job = null; n.foe = true; n.mark = d.marker({ ref: n, icon: 'foe', tone: 'red', small: true }); n.attack(p); } ida.attack(foes.at(-1)); d.crowd('scatter', { r: 9, n: 2 }); G.after(1.2, () => d.crowd('film', { r: 18, n: 2, sec: 14 }));
        d.aside(async () => { await d.wait(3); await d.say(ida, 'Sorry! I am not laughing at you!', 2.2); await d.wait(7); await d.say(siv, 'Not the picture!', 1.6); });
        await d.until(() => foes.filter((n) => n.ko || n.dead || n.quit || n.removed || n.act?.k === 'handsup').length >= Math.min(2, foes.length)); // he loses his temper once per mission
        if (!roar.foe && roar.able) { await d.scene(async (c) => { roar._finish(false); c.face(roar, p); await c.line(roar, 'All right. Hold this. It is wool.', { cam: { ang: -0.3, dist: 1.9, push: 0.4 }, clip: 'shrug', mood: 'angry' }); roar.setLook({ ...roar.look, outfit: 'casual', colors: { ...roar.look?.colors, a: 0xf0efea } }); await c.line(siv, 'I will hang it next to the coffee.', { cam: { ang: 0.3, dist: 1.6 }, sec: 1.8 }); }); roar.job = null; roar.foe = true; roar.mark = d.marker({ ref: roar, icon: 'foe', tone: 'red', small: true }); roar.attack(p); for (const n of foes) if (n.able && !n.quit) n.attack(p); }
        await d.down([...foes, roar]); off(); d.music(null); flags.bill = bill; await d.wait(0.8); S.fought = true; if (ida.act) ida._calm();
        await d.scene(async (c) => {
          const a = stool(d); place(p, { ...a, yaw: facing(a, siv) }); place(ida, away({ ...a, yaw: facing(a, siv) }, 0, 1.3)); c.face(ida, siv); c.face(siv, p); siv.act = null; await c.line(siv, `${kr(bill)}. I send it to Grevling Eiendom. They like large numbers.`, { cam: { ang: 0.35, dist: 1.6 } }); await c.line(siv, 'The police will be here in two minutes. I called them myself. It is in the licence.', { over: p }); await c.line(p, 'What did you tell them?', { over: siv }); await c.line(siv, 'A man in that shirt. So take another one from lost property, or be quick.', { cam: { ang: -0.3, dist: 1.5 } });
        });
      },
    },
    { // ---- before the paperwork ----
      tod: 16.9, at: (d) => { const q = stool(d); return { ...q, yaw: q.yaw + Math.PI }; },
      async run(d, S) {
        const p = d.p; await setBar(d, S); const { siv, ida, R } = S; standIda(d, S); if (R && S.again && !G.inside) { place(p, { ...stool(d), yaw: facing(stool(d), siv) + Math.PI }); G.cam.cut?.(); } ida.scripted = false; ida.friend = p; ida.act = null; ida.follow(p); const b = R ? d.spot(ID, 'backdoor') : door(1.6, 4.4), rail = d.prop('rail', b.x, b.z, { y: b.y, yaw: (b.yaw || 0) + Math.PI / 2, n: 5, solid: false }), out = front(ID, 2.2), left = () => (R ? !G.inside && p.distTo(out) > 2 : p.distTo(out) > 15); let changed = false;
        S.car = d.car('police', KERB.x, KERB.z, KERB.yaw, { locked: true }); const ry = d.spawn({ role: 'police', name: 'Inspector Rype', team: 'staff', temper: 'calm', hp: 200, x: KERB.x + 1.6, z: KERB.z + 1.8, yaw: door(1).yaw + Math.PI }); ry.char?.hold?.('mug', 'R'); if (S.car) { S.car.siren = false; S.car.lightsOn = true; } S.ry = ry;
        d.goal('Leave before the police are here'); d.text('Siv', 'Back room, on the left. The yellow one has been here since 2019.'); const clock = d.t + 40, stop = d.gauge('police', 'Police', () => (left() || changed === 'gone' ? null : { value: Math.min(1, 1 - (clock - d.t) / 40), text: `${Math.max(0, Math.ceil(clock - d.t))} s`, tone: clock - d.t < 12 ? 'red' : 'warm' }));
        d.aside(async () => { if (!(await d.use({ x: b.x, y: b.y, z: b.z }, 'Take something from lost property', { icon: 'clothes', until: left }))) return; await d.black(0.25); G.leads.wearLook?.({ ...(p.look || {}), outfit: 'casual', colors: { ...(p.look?.colors || {}), a: 0xe2b93a, b: 0xf3f1ea } }, 'lost'); changed = true; await d.clear(0.35); await d.say(ida, 'You look like a parasol.'); });
        await d.until(() => left() || d.t > clock); stop(); rail.move(rail.x, rail.y - 50, rail.z);
        const late = !left(); if (late) { ry.goTo(out.x, out.z, { run: 0 }); }
        d.law(null); d.hunt(changed && !late ? 1 : 2, { max: 2, known: { outfit: !changed, face: false, vehicle: false } }); if (changed) G.police?.forget?.('outfit');
        if (!S.again && !late) await d.scene(async (c) => { const f = away(ry, 0.1, 0); ry._finish?.(false); c.shot({ pos: { ...away(KERB, 3.4, 3.2), h: 1.5 }, to: { ...away(KERB, 2.9, 2.8), h: 1.55 }, at: { x: f.x, z: f.z, h: 1.45 }, fov: 34, time: 5.5 }); await c.wait(0.5); await c.line(ry, 'Five men asleep, one bill, and nobody saw anything.', { sec: 2.8 }); await c.line(ry, 'It must be Thursday.', { cam: { ang: 0.3, dist: 1.4 }, sec: 1.6 }); });
        const s0 = front(ID, 1); ry.goTo(s0.x, s0.z, { run: 0 }); d.goal(changed ? 'Walk away as if it were your shirt' : 'Get out of the searched area'); d.help(changed ? 'They look for the other shirt. Walk, do not run, and keep your distance' : 'They search where you were last seen. Get out of that circle and out of sight', 7); G.after(9, () => { if (!d.dead && G.police?.level) d.help('Side streets, back yards and other clothes make them forget faster', 6); });
        d.aside(async () => { await d.wait(5); await d.talk([[ida, 'Do we run?'], ['me', changed ? 'We walk.' : 'We walk quickly.'], [ida, 'My father walks like that too. Away from boathouses.']]); });
        await d.until(() => !G.police?.level); if (G.police?.lockdown?.mission) G.police.lockdown = null; await d.wait(0.6); if (p.distTo(ry) < 32 || p.distTo(out) < 26 || G.inside) await d.reach(MARKENS, 8, { text: 'Walk down to Markens with Ida', label: 'Markens', until: () => p.distTo(ry) > 90 && p.distTo(out) > 90 }); const end = [[ida, 'That is the most fun I have had in a bar since they took away the karaoke.'], ['me', 'What do you want, Ida?'], [ida, 'Grevling bought my father\'s boathouse. What was left of it. He paid with a promise.'], ['me', 'And on Saturday?'], [ida, 'On Saturday they need a waitress. I can carry a tray and a grudge at the same time.'], ['me', 'And me?'], [ida, 'You wait outside in a car. I hear you are good at starting them.']];
        if (p.vehicle || p.mode !== 'foot' || !p.able || ida.distTo(p) > 40) await d.talk(end); else await d.scene(async (c) => { const q = away(p, 1.5, 0); place(ida, { x: q.x, y: ground(q.x, q.z, p.y + 0.6), z: q.z, yaw: p.yaw + Math.PI }); ida._finish?.(false); c.face(p, ida); c.two(p, ida, { dist: 2.6, time: 3.4 }); let i = 0; for (const [w, t] of end) { const a = w === 'me' ? p : w, b2 = a === p ? ida : p; await c.line(a, t, i++ ? (i % 3 ? { over: b2 } : { cam: { ang: a === p ? -0.35 : 0.35, dist: 1.5 } }) : { clip: 'laugh' }); } });
        d.help('{swap} switches between Tarjei and Ida when nobody is after you', 8); void siv;
      },
    },
  ],
};
