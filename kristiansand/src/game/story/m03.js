// Room with a view. A waitress nobody hired, a model of the quay with small plastic people, a safe with a birthday in it,
// and a man outside who is very good at making other people's cars nervous.
import { G } from '../../core/G.js';
import { front, away, uniform, ground, putCar } from '../director.js';

const ID = 'hotel', door = (d, s = 0) => front(ID, d, s), kr = (n) => G.economy?.fmt?.(n) ?? `${n} kr`;
/** The kitchen door on the harbour side, and the one-way street behind the hotel. */
const BACK = { x: -2769.5, z: -343, yaw: -0.927 }, WAIT = { ...away(BACK, 6.6, 9), yaw: -2.47 }, CORNER = { ...away(BACK, 5, 22), yaw: -2.5 };
/** Henning Grevling's car: in front of the door, where it says it must not be. */
const SHOW = () => ({ ...door(3.9, 9), yaw: door(1).yaw - Math.PI / 2 }), CODE = [17, 5, 84];
const facing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z), put = (n, q) => { if (n.mode === 'sit') { if (n.isPlayer) n.stand?.(); else G.ai._leaveSeat?.(n); n.mode = 'foot'; } n.place(q.x, q.y ?? ground(q.x, q.z), q.z, q.yaw ?? n.yaw); };
const dress = () => { const p = G.player; G.leads.wearLook?.(uniform('waiter', 5, { sex: 'f' }), 'waiter'); p.char?.hold?.('tray', 'R'); };

/** What stands behind the hotel: the caterer's van, a rail of jackets, two people with an opinion about them. */
function setBack(d, S) {
  if (S.back) return; S.back = true; S.kombi = S.kombi || d.car('kombi', WAIT.x, WAIT.z, WAIT.yaw, { color: 0x9c3b2e, owner: 'player' }); S.truck = d.car('van', away(BACK, 3.0, -8.5).x, away(BACK, 3.0, -8.5).z, WAIT.yaw, { color: 0xf3f1ea, locked: true, parked: true });
  const r = away(BACK, 2.2, -4.2); S.rail = d.prop('rail', r.x, r.z, { yaw: BACK.yaw, n: 7 }); d.propAt('crates', BACK, 1.0, 3.2, { yaw: 0.1 }); d.propAt('crate', BACK, 1.6, 5.2, { yaw: 0.5 });
  S.boss = d.spawn({ role: 'staff', name: 'Catering manager', look: uniform('waiter', 8, { sex: 'f', age: 0.6 }), team: 'staff', temper: 'calm', ...away(BACK, 1.4, -1.6, -0.9) }); S.mattis = d.spawn({ role: 'staff', name: 'Mattis', look: uniform('waiter', 14, { sex: 'm', age: 0.08 }), team: 'staff', temper: 'calm', ...away(BACK, 3.4, 4.0, 0.7) }); S.mattis.job = { k: 'stand', t: 0, yaw: BACK.yaw + 0.7, clips: ['smoke', 'idle_phone'], gap: 1 };
  // she counts jackets, walks to the van and comes back
  let k = 0; const walk = () => { if (d.dead || S.dressed || S.boss.removed) return; const q = [away(BACK, 1.4, -1.6), away(BACK, 3.2, -5.6)][k++ % 2]; S.boss.goTo(q.x, q.z, { r: 0.5, yaw: k % 2 ? BACK.yaw - 1.2 : BACK.yaw + 2.6 }).then((ok) => { if (ok) G.after(4.5, walk); }); }; G.after(2, walk);
}
/** The big room behind the lobby (interior-plan.js: salon). f of at() then points to its door from the corridor. */
function salon(R) { const H = R?.house, q = H?.L?.rooms?.find((r) => r.lv === 0 && r.use === 'salon' && !r.shut); if (!q) return null; let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const [u, v] of q.P) { a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); e = Math.max(e, v); } const U = (a + c) / 2, V = (b + e) / 2; return { x: H.wx(U, V), y: R.y, z: H.wz(U, V), yaw: R.rot + Math.PI, w: c - a - 0.7, d: e - b - 0.7 }; }
/** The party: Grevling, his bank, his model, and people who hold a glass for a living. */
async function setParty(d, S) {
  if (S.party) return; S.party = true; const R = S.R = await d.open(ID), sp = (n, i = 0) => d.spot(ID, n, i), hall = salon(R), o = hall || { x: R?.x ?? door(5).x, y: R?.y ?? door(5).y, z: R?.z ?? door(5).z, yaw: R?.rot ?? door(5).yaw }, w = hall ? hall.w : R ? Math.min(R.w, 15) : 14, h = hall ? hall.d : R ? Math.min(R.d, 12) : 7, at = (f, s, turn = 0) => { const q = away(o, f * h * 0.5, s * w * 0.5, turn); return { ...q, y: R ? R.y : ground(q.x, q.z) }; }; S.at = at;
  const pr = (k, q, x = {}) => d.prop(k, q.x, q.z, { y: q.y, yaw: q.yaw, ...x }); S.model = pr('model', at(-0.1, 0.05)); pr('easel', at(-0.45, 0.42, -0.5)); pr('buffet', at(-0.72, -0.35)); pr('tower', at(0.3, 0.55)); pr('hightable', at(0.42, -0.5)); pr('hightable', at(-0.3, -0.72)); pr('hightable', at(0.1, 0.8));
  const H = S.henning = d.spawn({ role: 'rich', name: 'Henning Grevling', team: 'staff', temper: 'calm', ...at(-0.32, 0.0) }), C = S.cecilie = d.spawn({ role: 'rich', name: 'Cecilie Krone', team: 'staff', temper: 'calm', ...at(-0.22, 0.38, -0.7) }); H.char?.hold?.('cocktail', 'R'); H.job = { k: 'stand', t: 0, clips: ['talk_a', 'talk_b', 'point', 'laugh'], gap: 2 }; C.job = { k: 'stand', t: 0, clips: ['idle_look', 'shrug', 'toast'], gap: 4 };
  S.guests = [[0.36, -0.36, 2.6], [0.5, -0.62, 0.6], [0.05, 0.66, -1.4], [0.2, 0.9, -2.2], [-0.2, -0.6, 1.2], [-0.42, -0.82, 0.8], [0.3, 0.32, 2.9]].map(([f, s, a], i) => { const n = d.extra({ role: 'rich', team: 'staff', temper: 'calm', ...at(f, s, a), clips: [['toast', 'laugh'], ['talk_a', 'idle_look'], ['talk_b', 'toast'], ['laugh', 'idle_phone']][i % 4], gap: 3 }); n.char?.hold?.('cocktail', 'R'); return n; });
  const g = sp('safe'), gq = R && !g.guess ? away(g, 1.6, 1.1) : at(-0.75, 0.62); S.guard = d.spawn({ role: 'guard', name: 'Torbjørn', look: uniform('guard', 4, { sex: 'm', build: 0.9 }), team: 'staff', temper: 'calm', hp: 90, x: gq.x, y: gq.y, z: gq.z, yaw: R ? facing(gq, R) : o.yaw }); S.guard.phoneless = true; S.guard.job = { k: 'stand', t: 0, yaw: S.guard.yaw, clips: ['idle_look'], gap: 7 }; S.safe = R && !g.guess ? g : { ...at(-0.92, 0.75), rot: o.yaw };
  if (!R || g.guess) { S.box = pr('strongbox', { ...S.safe, yaw: S.safe.rot }); }
  if (hall && sp('backdoor').guess) pr('kitchendoor', { ...away(o, -h * 0.5 - 0.31, -0.8 * w * 0.5), y: R.y, yaw: o.yaw }, { solid: false });
}
/** Tarjei outside: first behind the hotel, later wherever he is needed. */
const wait = (d, S, q) => { const t = S.tj = d.join(q, { follow: false, scripted: true }); t.job = { k: 'stand', t: 0, yaw: q.yaw, clips: ['idle_look', 'idle_phone'], gap: 4 }; return t; };

export default {
  id: 'view', name: 'Room with a view', letter: 'V', lead: 'ida', both: true, pay: 3500, after: ['brottsjo'], verb: 'Go to work', at: () => ({ ...CORNER }),
  message: ['Siv', 'Hotel Skagerak is short of waiters tonight. I said I knew somebody with experience. Behind the hotel, half past seven. Do not laugh.'],
  stages: [
    { // ---- a jacket ----
      tod: 19.4, at: () => ({ ...CORNER }),
      async run(d, S) {
        await d.be('ida', { fast: true }); const p = d.p; d.law('off'); if (G.tod < 19.4 || G.tod > 22) { await d.black(0.4); d.time(19.4); } d.place(CORNER); setBack(d, S); const t = wait(d, S, { ...away(CORNER, 1.7, 0.3), yaw: CORNER.yaw + Math.PI }), { boss, mattis } = S; d.clear(0.6);
        if (!S.again) await d.scene(async (c) => {
          c.face(p, t); c.face(t, p); c.two(p, t, { dist: 2.4, time: 3.4 }); await c.line(p, 'How do I look?', { sec: 1.5 }); await c.line(t, 'Like somebody who is going to drop something.', { over: p }); await c.line(p, 'That is plan B.', { cam: { ang: 0.35, dist: 1.4 }, clip: 'laugh', mood: 'happy' }); await c.line(t, 'What is plan A?', { over: p, sec: 1.4 }); await c.line(p, 'Jacket, key, safe, kitchen. Then you.', { over: t }); await c.line(t, 'In that order?', { cam: { ang: -0.35, dist: 1.5 }, sec: 1.4 }); await c.line(p, 'I hope so.', { over: t, sec: 1.4 });
        });
        d.goal('Get a waiter\'s jacket'); d.help('Hold {crouch} to move quietly. A jacket hangs behind the van', 6, 'sneak'); let way = '', seen_ = false; const near = () => !!way, off = d.sneak([boss, mattis], { range: 9, ask: 'Hello?', onSeen: () => { seen_ = true; way = way || 'boss'; } });
        const go = [d.use(S.rail, 'Take a jacket', { r: 1.9, icon: 'clothes', until: near }).then((ok) => { if (ok) way = way || 'rail'; }), d.use(mattis, 'Talk to the waiter', { r: 2.2, icon: 'goal', until: near }).then((ok) => { if (ok) way = way || 'mattis'; })]; go.forEach((q) => q.catch(() => {})); await d.until(near); off(); S.dressed = true;
        if (way === 'mattis') await d.scene(async (c) => { mattis._finish?.(false); c.put(p, away(mattis, 1.4, 0)); c.face(p, mattis); c.face(mattis, p); await c.line(mattis, 'I have been here since Tuesday. Is it still Tuesday?', { over: p }); const pay = !G.economy || G.economy.cash >= 300; await c.line(p, pay ? `It is Saturday. Here is ${kr(300)}. Go home.` : 'It is Saturday. Go home. I owe you one.', { over: mattis }); if (pay) G.economy?.spend?.(300, 'Mattis'); await c.line(mattis, 'You need the jacket. And watch out for Torbjørn. He has the master key in his jacket. He lost it twice in June.', { cam: { ang: 0.35, dist: 1.5 } }); S.tip = true; });
        else if (way === 'boss') await d.scene(async (c) => { boss._finish?.(false); c.put(boss, away(p, 1.5, 0)); c.face(boss, p); c.face(p, boss); await c.line(boss, 'There you are. You were supposed to be here at six.', { over: p, mood: 'angry' }); await c.line(p, 'I was held up.', { over: boss, sec: 1.4 }); await c.line(boss, 'Put this on. Smile with the mouth closed. And I am watching you.', { cam: { ang: -0.3, dist: 1.5 } }); });
        else { p.char?.play?.('steal_grab', { upper: true }); await d.wait(0.5); await d.say(p, 'It has a name tag. I am Rolf.', 0, 'happy'); }
        S.watched = way === 'boss'; await d.black(0.35); dress(); if (mattis.able) { mattis.job = null; d.remove(mattis); } await d.clear(0.4);
        await d.use({ ...away(BACK, 0.7, 0), y: ground(away(BACK, 0.9).x, away(BACK, 0.9).z) }, 'Go in through the kitchen', { r: 2, text: 'Go in through the kitchen', icon: 'goal' });
      },
    },
    { // ---- small plastic people ----
      tod: 19.7, at: () => ({ ...door(2.4) }),
      async again(d, S) { await setParty(d, S); dress(); put(d.p, { ...S.at(-0.6, -0.62), yaw: S.at(0, 0).yaw }); },
      async run(d, S) {
        await d.be('ida', { fast: true }); const p = d.p; d.law('off'); if (!S.again) await d.black(0.4); setBack(d, S); await setParty(d, S); S.dressed = true; if (S.boss?.able) d.remove(S.boss); const { at, henning: H, cecilie: C, guard: T, guests } = S; if (!S.tj || S.tj.removed) wait(d, S, { ...away(SHOW(), 3, 9), y: door(1).y }); else put(S.tj, { ...away(SHOW(), 3, 9), y: undefined }); if (!S.show) S.show = d.car('adler', SHOW().x, SHOW().z, SHOW().yaw, { color: 0x14171b, locked: true });
        put(p, { ...at(-0.6, -0.62), yaw: at(0, 0).yaw }); p.char?.hold?.('tray', 'R'); d.clear(0.5);
        if (!S.again) await d.scene(async (c) => {
          const e = at(0.75, -0.55), f = at(0.45, -0.3); for (const g of guests) c.face(g, H); c.shot({ pos: { ...e, h: 1.9 }, to: { ...f, h: 1.7 }, at: { x: H.x, y: H.y, z: H.z, h: 1.4 }, fov: 48, fovTo: 40, time: 4.6 }); await c.line(H, 'Friends. I am just asking. What is a quay without fish?', { sec: 3 }); await c.line(H, 'It is a promenade.', { cam: { ang: 0.3, dist: 1.8 }, clip: 'toast', sec: 1.8 }); d.crowd('cheer', { x: H.x, z: H.z, r: 14, n: 4, sec: 2 }); await c.wait(0.5);
          c.on(p, { ang: 0.4, dist: 1.5, time: 2.6 }); p.char?.play('laugh', { fade: 0.1 }); G.audio?.say?.(p, 'happy', 1.2); await c.wait(1.5); c.face(H, p); for (const g of guests) c.face(g, p); await c.line(H, 'The staff is enjoying itself. That is how I want it.', { cam: { ang: 0.25, dist: 1.6 } });
        });
        // three glasses, three things worth hearing
        const talk = [[C, 'Glass for the bank', [[C, 'He uses the same number for everything. The day he got his first boat.'], ['me', 'How sweet.'], [C, 'It is a security risk.']]], [H, 'Glass for the host', [[H, 'Seventeenth of May, eighty-four. My first boat. I have had thirty since. Do you have a boat?'], ['me', 'I have a tray.'], [H, 'I am just asking.']]], [guests[2], 'Glass for the gentleman', [[guests[2], 'Fourteen million, and you can hear the ferry. Is that a small plastic dog?'], ['me', 'That is the neighbour.']]]]; guests[2].name = 'Guest';
        let served = 0, knows = 0, chat = 0; const t0 = d.t; d.goal('Serve champagne and listen', { sub: '0 of 3' }); d.help('Walk calmly. A waitress who runs is a waitress people remember', 6, 'calm'); const off = d.sneak([T, H, C], { disguised: () => true, label: 'Suspicion', calm: () => chat > 0 || d.t - t0 < 6, onSeen: (w) => d.fail(`${w?.name || 'Somebody'} asked who hired you`) }); if (S.watched) off.add(0.15);
        const jobs = talk.map(([n, label, L]) => d.use(n, label, { r: 1.9, icon: 'bar' }).then(async () => { n.job = null; const f = facing(n, p); n.yaw = n.foot.yaw = f; p.char?.play('serve_bar', { upper: true, fade: 0.15 }); G.audio?.play('bottle_clink', { x: n.x, y: n.y + 1, z: n.z }); if (L[0][0] !== guests[2]) knows++; chat++; try { await d.talk(L); } finally { chat--; } n.job = { k: 'stand', t: 0, clips: ['toast', 'talk_a', 'idle_look'], gap: 3 }; served++; d.goal('Serve champagne and listen', { sub: `${served} of 3` }); })); jobs.forEach((q) => q.catch(() => {})); await d.until(() => served >= 3); G.missions.flags.code = knows >= 2; off();
        d.text('Tarjei', 'I am outside. There is a very large car here that belongs to him. It looks nervous.');
        await d.talk([['me', 'Safe behind the guard. Key in his jacket. And he does not look away.']]);
        // two ways to make a guard look away
        let how = ''; d.goal('Get the guard away from the safe'); d.help('{swap} lets Tarjei do something about it', 7, 'swap1'); const until = () => !!how; const s1 = d.use(T, 'Spill a glass on him', { r: 1.9, icon: 'bar', until }).then((ok) => { if (ok) how = how || 'spill'; }); s1.catch(() => {}); const s2 = d.until(() => how || G.input.pressed('swap')).then(() => { how = how || 'swap'; }); s2.catch(() => {}); await d.until(until);
        if (how === 'spill') { p.char?.play('serve_bar', { upper: true, fade: 0.1 }); G.fx?.burst('champagne', p.x + Math.sin(p.yaw) * 0.6, p.y + 1.2, p.z + Math.cos(p.yaw) * 0.6, { n: 14, dir: { x: Math.sin(p.yaw), y: 0.3, z: Math.cos(p.yaw) } }); await d.talk([[T, 'This is a rented jacket.', 'angry'], ['me', 'Then it is not your problem. Cold water. Quickly, before it dries.'], [T, 'Do not let anybody near that door.'], ['me', 'I would not dream of it.']]); d.crowd('look', { r: 12, sec: 3 }); T.job = null; const e = [d.spot(ID, 'toilet'), d.spot(ID, 'entry')].find((q) => !q.guess) || door(2); T.goTo(e.x, e.z, { run: 1 }).then(() => { if (!T.removed) T.blind = true; }); S.how = 'spill'; await d.wait(3); T.blind = true; return; }
        S.how = 'swap'; await outside(d, S);
      },
    },
    { // ---- seventeenth of May ----
      tod: 20.0, at: () => ({ ...door(2.4) }),
      async again(d, S) { S.how = 'again'; await setParty(d, S); dress(); put(d.p, { ...S.at(-0.4, 0.3), yaw: S.at(0, 0).yaw + Math.PI }); },
      async run(d, S) {
        await d.be('ida', { fast: true }); const p = d.p; d.law('off'); setBack(d, S); await setParty(d, S); S.dressed = true; const { guard: T, henning: H, cecilie: C, safe, at } = S; T.blind = true; if (S.how !== 'spill') put(T, { ...door(6, 14), y: undefined }); p.char?.hold?.('tray', 'R');
        const ch = away({ x: safe.x, y: safe.y, z: safe.z, yaw: safe.rot ?? 0 }, 1.5, -1.3), key = d.prop('keys', ch.x, ch.z, { y: (ch.y ?? ground(ch.x, ch.z)) + 0.005 }); const off = d.sneak([H, C], { disguised: () => p.outfit === 'waiter', onSeen: (w) => d.fail(`${w?.name || 'Somebody'} asked what you were doing there`) });
        await d.use({ x: ch.x, y: key.y, z: ch.z }, 'Take the master key', { r: 1.8, text: 'Take the key from the guard\'s jacket', icon: 'item', clip: 'pickup', sec: 0.8 }); key.remove(); await d.say(p, 'He lost it again. July this time.', 0, 'happy');
        const spot = away({ x: safe.x, y: safe.y, z: safe.z, yaw: safe.rot ?? 0 }, 0.9), knows = G.missions.flags.code; let open = false; for (let k = 0; !open; k++) { await d.use({ ...spot, rot: (safe.rot ?? 0) + Math.PI }, 'Open the safe', { r: 1.8, text: 'Open the safe', icon: 'item' }); if (knows) d.help('Seventeenth of May, eighty-four: 17, 5, 84', 8); const r = await d.mini('safe', { numbers: CODE, sec: 75 }); open = !!r?.win; if (!open) { off.add(0.3); await d.say(p, k ? 'It is a day. In May. Everybody knows that day.' : 'Not that one.'); } }
        off(); let take = 0; await d.scene(async (c) => {
          put(p, { ...spot, yaw: (safe.rot ?? 0) + Math.PI }); p.char?.hold?.('folder', 'R'); c.on(p, { ang: 0.7, dist: 1.6, h: 1.4, time: 4 }); await c.line(p, 'An option on the whole quay. Signed by the bank. It runs out on the fourth of August.', { mood: 'calm' }); await c.line(p, 'And an envelope. "For the harbour board, with best wishes."', { cam: { ang: -0.5, dist: 1.4 } }); c.on(p, { ang: 0.2, dist: 1.5, time: 12 });
          take = await d.choose(['Photograph the papers, close the door', `Take the papers and the envelope (${kr(12000)})`], { sec: 10 }); c.skip = false; if (take) { p.char?.play('steal_grab', { fade: 0.1 }); await c.wait(0.6); } else { p.char?.play('selfie', { fade: 0.15 }); G.audio?.play('camera_click', { vol: 0.6 }); await c.wait(1.2); }
        }); S.take = take; G.missions.flags.envelope = !!take; if (take) { d.pay(12000, 'The harbour board'); G.audio?.play('alarm', { x: safe.x, y: 2, z: safe.z, vol: 0.7 }); }
        // the toast, and the laugh
        await d.scene(async (c) => {
          const e = at(0.5, 0.2); p.char?.hold?.('tray', 'R'); put(p, { ...at(-0.55, -0.3), yaw: at(0, 0).yaw }); c.face(H, S.guests[0]); c.shot({ pos: { ...e, h: 1.7 }, at: { x: H.x, y: H.y, z: H.z, h: 1.4 }, fov: 40, time: 3.6 }); await c.line(H, 'To the people who used to work here. May they enjoy the view.', { clip: 'toast', sec: 3 }); c.on(p, { ang: 0.35, dist: 1.35, time: 2.8 }); p.char?.play('laugh', { fade: 0.1 }); G.audio?.say?.(p, 'happy', 1.6); await c.wait(1.7);
          const r = S.roar = d.spawn({ role: 'bouncer', name: 'Roar Bjelke', team: 'foe', temper: 'hero', hp: 118, strength: 0.95, ...at(0.86, 0.0, Math.PI) }); r.phoneless = true; c.face(r, p); c.face(p, r); await c.line(r, 'I know that laugh. That laugh owes me a tooth.', { cam: { ang: 0.3, dist: 1.8 }, mood: 'angry' }); await c.line(p, 'It is a common laugh.', { cam: { ang: -0.3, dist: 1.4 }, sec: 1.6 });
        });
      },
    },
    { // ---- through the kitchen ----
      tod: 20.2, at: () => ({ ...door(2.4) }),
      async again(d, S) { await setParty(d, S); dress(); put(d.p, { ...S.at(-0.55, -0.3), yaw: S.at(0, 0).yaw + Math.PI }); S.roar = d.spawn({ role: 'bouncer', name: 'Roar Bjelke', team: 'foe', temper: 'hero', hp: 118, strength: 0.95, ...S.at(0.86, 0.0, Math.PI) }); S.roar.phoneless = true; },
      async run(d, S) {
        await d.be('ida', { fast: true }); const p = d.p, r = S.roar; d.law('off'); setBack(d, S); await setParty(d, S); if (S.boss && !S.boss.removed) d.remove(S.boss); if (S.mattis && !S.mattis.removed) d.remove(S.mattis); p.char?.hold?.(null, 'R'); r.job = null; r.quit = false; r.attack(p, { giveUp: 200 }); r.foe = true; r.mark = d.marker({ ref: r, icon: 'foe', tone: 'red', small: true }); d.crowd('look', { r: 15, sec: 8 }); d.music('chase', 0.7);
        const kombi = S.kombi, tj = S.tj && !S.tj.removed ? S.tj : wait(d, S, { ...WAIT }); if (tj.vehicle) G.vehicles.exit(tj, { instant: true }); put(tj, { ...away(WAIT, 0, 1.6) }); if (kombi) d.seat(tj, kombi, 1);
        const b = d.spot(ID, 'backdoor'), kitchen = S.R ? (b.guess ? S.at(-0.9, -0.8) : b) : away(BACK, 1); d.help('{sprint} to run. Guests are obstacles with opinions', 5); d.aside(async () => { await d.wait(1.5); await d.say(r, 'Stop the waitress!', 1.6, 'angry'); await d.say(S.henning, 'Roar. Not near the model.', 2); });
        await d.use({ x: kitchen.x, y: kitchen.y, z: kitchen.z }, 'Out through the kitchen', { r: 2.1, text: 'Out through the kitchen', icon: 'goal' }); if (S.R) { await d.black(0.25); put(p, { ...away(BACK, 1.4), y: undefined }); G.cam.yaw = p.yaw; G.cam.cut(); await d.clear(0.3); if (r.able) G.after(3.2, () => { if (!d.dead && r.able) { put(r, { ...away(BACK, 1.0), y: undefined }); r.attack(p, { giveUp: 200 }); } }); }
        d.aside(() => d.say(tj, 'You drive. I have read what it says about me in the insurance.', 3)); if (kombi) await d.getIn(kombi, { text: 'Get into the car' }); d.music('chase', 0.9);
        const men = [S.show || d.car('adler', SHOW().x, SHOW().z, SHOW().yaw, { color: 0x14171b })].filter(Boolean), q = away(BACK, 5.5, 34); S.show = men[0]; if (men[0]) { if (r.mark) { r.mark.remove(); r.mark = null; } r.act = null; r._finish?.(false); const n = r.able ? r : S.guard; n.act = null; putCar(men[0], q.x, q.z, -2.47); men[0].locked = false; d.seat(n, men[0], 0); const P = d.pursue(men[0], { v: S.take ? 1.08 : 0.98 }); const m = d.marker({ ref: men[0], icon: 'foe', tone: 'red' }); d.help('{jump} is the handbrake. Narrow streets are for small cars', 5, 'hand');
          d.aside(async () => { await d.wait(2.5); await d.talk([[tj, 'Brake.'], ['me', 'No.'], [tj, 'I was not asking for me. I was asking for the corner.'], ['me', 'Stop pressing pedals. You do not have any.'], [tj, 'I sold the ones I had.']]); }); await d.shake([P], { far: 115, sec: 3.5, text: 'Shake off the big car' }); m.remove(); } d.music(null);
        const H = front('home', 6); await d.drive({ ...H, y: ground(H.x, H.z) }, { r: 10, car: null, text: 'Home to Posebyen', label: 'Home', icon: 'home', lines: [['me', 'He does not own the quay. He has an option.'], [tj, 'What is the difference?'], ['me', 'Eleven million. By the fourth of August.'], [tj, 'Where does he get eleven million?'], ['me', 'From a bank that lends money to cabins that do not exist.']] });
        await d.scene(async (c) => {
          if (p.vehicle) G.vehicles.exit(p, { instant: true }); if (tj.vehicle) G.vehicles.exit(tj, { instant: true }); put(p, { ...front('home', 2.6, 0.7) }); put(tj, { ...front('home', 2.6, -0.8) }); c.face(p, tj); c.face(tj, p); c.shot({ pos: { ...front('home', 7.5, 4.5), y: undefined, h: 1.5 }, to: { ...front('home', 6.6, 3.8), y: undefined, h: 1.6 }, at: { ...front('home', 1.6), y: undefined, h: 1.6 }, fov: 40, time: 3 }); await c.wait(0.8);
          await c.line(tj, 'So if the eleven million never get there...', { over: p }); await c.line(p, 'Then it is a quay with fish.', { over: tj }); await c.line(tj, 'That is a robbery, Ida.', { cam: { ang: -0.35, dist: 1.5 } }); await c.line(p, 'I am just asking.', { cam: { ang: 0.35, dist: 1.35 }, clip: 'laugh', mood: 'happy' });
        });
      },
    },
  ],
  finish(G) { const L = G.leads; if (L && G.player.outfit === 'waiter') L.wear?.(L.saved[L.current].outfit); },
};
/** Tarjei and the nervous car. The guard has to come out, and has to come far enough. */
async function outside(d, S) {
  const { guard: T, tj } = S, car = S.show; if (tj) { const q = away(SHOW(), 3.4, 9); put(tj, { ...q, y: undefined, yaw: facing(q, SHOW()) }); } await d.be('tarjei'); const p = d.p, ida = d.other; if (ida) { ida.scripted = true; ida.act = null; ida.job = { k: 'stand', t: 0, clips: ['serve_bar', 'idle_look'], gap: 3 }; ida.char?.hold?.('tray', 'R'); }
  await d.say(p, 'That is a lot of car for one man.'); d.goal("Make Grevling's car complain"); d.help('{attack} works on cars as well', 5); const hp0 = car?.hp ?? 0; let loud = false; const u = car ? d.use(away({ x: car.x, y: ground(car.x, car.z), z: car.z, yaw: car.yaw }, 1.2, 1.3), 'Sit down on the bonnet', { r: 2.2, icon: 'car', until: () => loud }) : Promise.resolve(true); u.then(() => { loud = true; }).catch(() => {}); await d.until(() => loud || (car && car.hp < hp0 - 0.5)); loud = true;
  const at = { x: car?.x ?? p.x, y: (car?.y ?? p.y) + 1, z: car?.z ?? p.z }; let on = true, t = 0; const off = d.every((dt) => { t -= dt; if (on && t <= 0) { t = 0.9; G.audio?.play('horn', { ...at, vol: 0.7 }); if (car) car.lightsOn = !car.lightsOn; } }); G.events.emit('noise', { ...at, r: 40, kind: 'bottle', by: p }); d.crowd('look', { r: 25, sec: 5 }); await d.wait(1.6);
  const o = door(1.4); put(T, { ...o }); T.job = null; T.blind = false; G.ai._leaveSeat?.(T); await d.scene(async (c) => { c.face(T, p); c.face(p, T); await c.line(T, 'Get away from that car!', { cam: { ang: 0.3, dist: 2 }, mood: 'angry', sec: 1.6 }); await c.line(p, 'Which car?', { cam: { ang: -0.35, dist: 1.6 }, sec: 1.3 }); });
  T.follow(p, { dist: 1.3 }); T.job.k = 'follow'; d.goal('Lead the guard away from the hotel'); const m = d.marker({ ref: T, icon: 'foe', tone: 'red', small: true }); let swing = 0; const chase = d.every((dt) => { swing -= dt; if (T.able && T.distTo(p) < 1.7 && swing <= 0 && !p.vehicle) { swing = 2.6; T.char?.play('steal_grab', { upper: true, fade: 0.1 }); T.say(['I will count to three!', 'Two!', 'It is a figure of speech!'][Math.min(2, S.count = (S.count ?? -1) + 1)], 1.6); if (S.count > 5) d.fail('The guard got hold of you'); } });
  d.aside(async () => { await d.wait(3); await d.talk([[T, 'I have shoes with leather soles!', 'angry'], ['me', 'Then you should not run in them.']]); }); const far = () => Math.hypot(p.x - o.x, p.z - o.z) > 48; await d.until(() => T.ko || (far() && p.able)); on = false; off(); chase(); m.remove(); if (T.able) { T.job = { k: 'stand', t: 0, clips: ['vomit', 'idle_look'], gap: 5 }; T.say('Give me a moment.', 2.5); } T.blind = true; if (car) car.lightsOn = false;
  await d.say(p, 'Ida. Your guard is out of breath.'); d.help('{swap} back to Ida', 4); await d.until(() => G.input.pressed('swap'), { timeout: 6 }); await d.be('ida'); const q = d.other; if (q) { q.scripted = true; q.act = null; q.job = null; S.tj = q; }
}
