// Robbing one of the invented businesses. The clerk packs, the customers lie down, and somebody always has a telephone.
// Only rooms whose site is in sites.js, never on safe ground. The bank has its own mission and the hotel its own rules.
import { G } from '../../core/G.js';
import { clamp, wrapAngle } from '../../core/math.js';
import { site } from '../../world/layout.js';
import { hud } from '../director.js';
import { Holdup } from '../holdup.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
// money in the till, seconds the clerk needs, seconds until the police are at the door, and what lies behind glass
const TAKE = {
  kiosk: { cash: [900, 2200], pack: 7, time: 70 }, bakery: { cash: [700, 1800], pack: 6, time: 80 }, cafe: { cash: [1100, 2600], pack: 8, time: 75 }, pharmacy: { cash: [1500, 3200], pack: 8, time: 65 }, gear: { cash: [1800, 4200], pack: 10, time: 75 }, clothes: { cash: [2400, 5200], pack: 12, time: 65 }, boats: { cash: [1200, 2900], pack: 9, time: 110 }, bar: { cash: [3000, 7500], pack: 12, time: 80 },
  jewels: { cash: [3500, 8000], pack: 14, time: 55, glass: [['Gold seagull', 2600], ['A handful of rings', 7400], ['The Skagerak necklace', 21000], ['Watch with a depth meter', 4100]] },
};
const HELLO = ['Is this about the opening hours?', 'We take cards.', 'Not again. We had one in 1987.', 'My boss will be so relieved that it is not a tax inspection.'], SLOW = ['The drawer sticks when it is warm.', 'Do you need a receipt?', 'Do you want a bag? It is four kroner.', 'I am hurrying. This is me hurrying.'], BYE = ['Thank you for your visit.', 'Mind the step.', 'We open at ten tomorrow.'], NOT = new Set(['bank', 'hotel', 'grevling', 'home', 'klut', 'parcels']);
const takeOf = (r) => TAKE[site[r.site]?.sells] || TAKE[r.kind];

export const robbery = {
  id: 'robbery', name: 'Robbery',
  /** Only invented shops and the bar. Kåre and Pakke & Sånn are friends of the house, the bank is a mission. */
  can: (r) => typeof r.site === 'string' && !!site[r.site] && !NOT.has(r.site) && !!takeOf(r) && !G.safe?.(r.x, r.z),
  async run(d, S, r) {
    if (!robbery.can(r)) return null; const p = d.p, a = r.anchors, c = r.clerk || r.bartender, T = takeOf(r); if (!c) return null; const t = a.till || { x: p.x, y: r.y, z: p.z, rot: p.yaw }, at = { x: t.x, y: t.floor ?? t.y, z: t.z };
    if (r.id === 'brottsjo' && c.name === 'Siv') { c.act = null; c.char?.stop?.(0.2); await d.say(c, 'You are holding that the wrong way round.'); await d.say(c, 'Sit down. I have not seen this.'); return null; }
    const others = (G.ai.crowd.room(r.id) || []).filter((n) => n !== c && n.able && !n.act && n.team !== 'police' && n.role !== 'bouncer'), X = new Holdup({ people: others, time: T.time * (0.9 + R() * 0.25), alarm: a.alarm || null, marker: (o) => d.marker(o), onEvent: (k) => { if (k !== 'up') hud().note?.(k === 'call' ? 'Somebody has called the police' : 'The alarm button', { icon: 'bell', tone: 'bad' }); if (k === 'alarm') G.audio?.play('alarm', { ...at, vol: 0.5 }); } }); d.offs.push(() => X.end());
    const crime = () => ({ kind: 'robbery', x: r.x, z: r.z, by: p, victim: c, heat: 2 }); G.activities.places.closed[r.id] = G.day; c.persist = true; c._finish?.(false); c.act = null; c.team = 'hostage'; let done = 0, bored = 0, taken = 0, packed = false, sec = -1; d.offs.push(() => { c.persist = false; c.team = 'staff'; c.job = null; if (c.able && !c.removed) { c.char?.hold(null, 'R'); c.cower?.(8); } });
    c.job = { k: 'script', t: 0, fn: (n) => { n.foot.in.x = n.foot.in.z = 0; n.foot.in.face = Math.atan2(t.x - n.x, t.z - n.z) || n.yaw; const clip = packed ? 'hands_up' : 'serve_bar'; if (n.char && n.char.clip !== clip) n.char.play(clip, { loop: true, fade: 0.25, speed: packed ? 1 : 1.35 }); return false; } }; d.goal('Keep an eye on the clerk'); d.aside(() => d.say(c, pick(HELLO))); d.music('tension', 0.7);
    // ---- packing goes on only while somebody is being threatened
    d.every((dt) => {
      X.update(dt, { here: G.inside === r.id }); const s = Math.ceil(X.time); if (s !== sec) { sec = s; hud().meter?.('police', s > 0 ? { label: 'The police are here in', text: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, value: clamp(X.time / X.max, 0, 1), tone: s < 15 ? 'red' : s < 35 ? 'warm' : 'info' } : null); } if (packed || !c.able) return;
      const look = c.distTo(p) < 7 && Math.abs(wrapAngle(Math.atan2(c.x - p.x, c.z - p.z) - G.cam.viewYaw)) < 0.8; done += dt * (look ? (p.aiming || p.lock === c ? 1.35 : 1) : 0.35) / T.pack; bored = look ? 0 : bored + dt; if (bored > 7 && !S.press && R() < dt * 0.3) { S.press = true; X.time -= 22; hud().note?.('The clerk has found the button', { icon: 'bell', tone: 'bad' }); } if (done > 0.45 && !S.slow) { S.slow = true; c.say(pick(SLOW), 2.4); } hud().meter?.('pack', { label: 'Till', value: Math.min(1, done), tone: 'good' }); if (done >= 1) { packed = true; hud().meter?.('pack', null); c.say(pick(BYE), 2.2); }
    }); d.offs.push(() => { hud().meter?.('police', null); hud().meter?.('pack', null); });
    // ---- glass cases
    const cases = T.glass && (a.cases?.length ? a.cases : null); if (cases) cases.slice(0, T.glass.length).forEach((q, i) => {
      const it = G.interact.add({ x: q.x, y: (q.floor ?? q.y) + 1, z: q.z, r: 1.6, key: 'use', prio: 8, label: `Smash the glass`, act: () => { G.interact.remove(it); p.char?.play('swing_club', { fade: 0.08 }); G.after(0.3, () => { const f = { x: q.x + Math.sin(q.rot) * 0.8, y: (q.floor ?? q.y) + 1, z: q.z + Math.cos(q.rot) * 0.8 }, [name, value] = T.glass[i]; G.audio?.play('glass_break', { ...f, vol: 1 }); G.fx?.burst?.('glass', f.x, f.y, f.z, { n: 50, floor: f.y - 1 }); if (!S.glass) { S.glass = true; G.audio?.play('alarm', { ...f, vol: 0.5 }); X.time = Math.min(X.time, 26); } const g = G.interact.add({ x: q.x, y: f.y, z: q.z, r: 1.7, key: 'use', prio: 9, label: `Take ${name.startsWith('The ') || name.startsWith('A ') ? name[0].toLowerCase() + name.slice(1) : `the ${name[0].toLowerCase()}${name.slice(1)}`}`, act: () => { G.interact.remove(g); p.char?.play('steal_grab', { upper: true, fade: 0.08 }); G.economy.addLoot({ id: 'loot', name, value }); taken += value; } }); d.offs.push(() => G.interact.remove(g)); }); } }); d.offs.push(() => G.interact.remove(it));
    });
    d.aside(async () => { await d.until(() => packed || !c.able); d.goal('Take the money'); await d.use(at, 'Take the money', { r: 2.3, clip: 'steal_grab', sec: 0.5, icon: 'cash', hold: c.able ? 0 : 1.6 }); const [lo, hi] = T.cash, n = Math.round((lo + R() * (hi - lo)) * (c.able ? 1 : 0.6)); G.economy.add(n, r.name); taken += n; G.audio?.play('cash_in'); d.goal('Leave'); S.cash = true; });
    let gone = 0; await d.until(() => { gone = G.inside === r.id ? 0 : gone + G.dt; if (X.time <= 0 && !S.cops) { S.cops = true; G.police?.report?.(crime(), c); } return gone > 1.2; }); d.goal(null); if (!S.cops) { if (X.calls || S.press || !c.able) G.police?.report?.(crime(), c); else c.call?.(crime()); } if (taken > 0) G.events.emit('stole', { what: 'till', from: r.id, value: taken }); return { won: !!S.cash, taken };
  },
};
