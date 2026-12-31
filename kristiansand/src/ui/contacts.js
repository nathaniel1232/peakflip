// The people in the phone and what they do for you.
import { G } from '../core/G.js';
import { front, landmark } from '../world/layout.js';
import { nearestRoad } from '../world/roads.js';
import { WEATHER_NAME } from '../render/weather.js';
import { LEADS } from '../player/leads.js';
import { STOPS, fare, fareTo, blocked, travel, taxiTo, waterNear } from '../game/travel.js';
import { el, kr, clockOf } from './dom.js';
import { events, placeOf } from './town.js';

const any = (L) => L[Math.floor(Math.random() * L.length)], cash = () => G.economy?.cash || 0;
/** Somebody is known once their chapter is done. Without that chapter in the game, or in creative mode, everybody is. */
const known = (id) => !!G.creative || !G.missions?.by?.[id] || G.missions.done.has(id);
export const otherId = () => G.leads?.other || 'ida';
export const PEOPLE = {
  gudrun: { name: 'Gudrun', sub: 'Your grandmother. Shrimps and waffles', icon: 'waffle', when: () => true }, other: { get name() { return LEADS[otherId()]?.name || 'Ida'; }, get sub() { return otherId() === 'ida' ? 'Knows every back door' : 'Drives, mostly'; }, icon: 'friend', when: () => known('brottsjo') }, kare: { name: 'Kåre', sub: 'Klut Bil og Båt', icon: 'garage', when: () => known('wrongcar') },
  siv: { name: 'Siv', sub: 'Bar Brottsjø. Knows everything first', icon: 'bar', when: () => known('brottsjo') }, dagfinn: { name: 'Dagfinn', sub: 'Skipper. Has time', icon: 'anchor', when: () => known('fastwater') }, taxi: { name: 'Taxi Sør', sub: 'Anywhere with a road', icon: 'taxi', when: () => true },
};
export const contacts = () => Object.entries(PEOPLE).filter(([, c]) => c.when());

/** Puts a car at the side of the nearest street, out of sight if it can. Resolves the vehicle or null. */
export function deliverCar(kind) {
  const p = G.player, K = G.vehicles?.kinds?.[kind]; if (!K) return null; const L = []; for (let i = 0; i < 14; i++) { const a = (G.cam?.viewYaw || 0) + Math.PI + (i % 2 ? 1 : -1) * i * 0.24, r = 12 + i * 3, q = nearestRoad(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 40, (e) => e.car && !(e.flag & 12), p.y); if (!q) continue; const off = Math.max(1.3, (q.edge.w || 6) / 2 - 1.2), x = q.x - q.tz * off, z = q.z + q.tx * off, d = Math.hypot(x - p.x, z - p.z); if (d > 7 && d < 90) L.push([d, x, z, Math.atan2(q.tx, q.tz)]); } L.sort((a, b) => a[0] - b[0]);
  for (const [, x, z, yaw] of L) { const y = G.world.topAt(x, z, G.world.baseAt(x, z) + 1); if (Math.abs(y - p.y) > 9 || G.physics.capsule({ x, y: y + 0.3, z }, 1.2, 1.5) || (G.vehicles.nearest?.(x, z, 4.5))) continue; const v = G.vehicles.spawn(kind, x, z, yaw, { parked: true, locked: false }); if (v) return v; } return null;
}
export function deliverBoat(kind) { const p = G.player, q = waterNear(p.x, p.z, 1.3, 420); if (!q || !G.vehicles?.kinds?.[kind]) return null; return G.vehicles.spawn(kind, q.x, q.z, q.yaw, { y: q.y, parked: true, locked: false }) || null; }
const ready = (v, text, ic) => { v.persist = true; v.mine = true; G.after(500, () => { if (v !== G.player.vehicle) v.persist = false; }); G.hud?.waypoint?.(v.x, v.z); G.hud?.note?.(text, { icon: ic, tone: 'good' }); G.audio?.play?.('horn', { x: v.x, y: v.y + 1, z: v.z, vol: 0.8 }); };

/** The page of one person: { title, intro, items }. ph = the phone. */
export function person(ph, id) {
  const c = PEOPLE[id], no = blocked(), items = []; let intro = null; const p = G.player, say = (t) => { ph.close(); G.audio?.play?.('phone_ring', { vol: 0.3 }); G.after(0.9, () => G.hud?.subtitle?.(c.name, t, 2 + t.length * 0.05)); }, buy = (n, why, f) => { if (G.economy?.spend?.(n, why)) f(); else G.audio?.play?.('ui_error', { vol: 0.4 }); }, add = (name, o) => items.push(ph._row(name, o)), way = (q, name) => { G.hud?.waypoint?.(q.x, q.z); G.hud?.note?.(`Route to ${name || q.name}`, { icon: 'waypoint' }); };
  if (id === 'taxi') {
    intro = no || 'Taxi Sør. Where to?'; const W = G.hud?.way, go = (name, ic, f, act) => add(name, { ic, right: kr(f), dim: !!no || f > cash(), act: () => { if (no || f > cash()) { G.audio?.play?.('ui_error', { vol: 0.4 }); return; } ph.close(); act(); } }); if (W) go('My mark on the map', 'waypoint', fareTo(W), () => taxiTo({ x: W.x, z: W.z })); for (const s of STOPS) { const q = s.at(); if (Math.hypot(q.x - p.x, q.z - p.z) < 120) continue; go(s.name, s.icon, fare(s), () => travel(s)); }
  } else if (id === 'gudrun') {
    const M = G.missions, q = M?.available?.()[0], at = q && M.place(q); add('What should I do?', { ic: 'goal', dim: !!M?.active, act: () => { if (M?.active) return say('Finish what you are doing. Then call.'); if (!q) return say('You have done enough. Come and eat.'); if (at) way(at, q.name); say(q.lead === 'ida' ? 'The girl has a plan. Listen to her.' : any(['Work does not come to you. Go.', 'You are still sitting there?', 'I marked it. Even you can read a map.'])); } }); add('Are there any waffles?', { ic: 'waffle', act: () => { way(front('fishquay', 1), 'Fiskebrygga'); say(G.tod > 9 && G.tod < 17 ? 'There are always waffles. Bring your own patience.' : 'At this hour? Yes. But I will talk about it.'); } });
    add('How are you?', { ic: 'heart', act: () => say(any(['Old. And you are thin.', 'I peeled eleven kilos of shrimps today. Ask my hands.', 'A man in a suit smiled at me. I am keeping an eye on it.', 'Fine. Nobody has tried to buy me since lunch.'])) });
  } else if (id === 'siv') {
    intro = 'She hears things.'; const B = G.activities?.buoys || G.activities?.bells, lost = B?.spots?.map((s, i) => ({ s, i })).filter((q) => !B.found?.has?.(q.i)) || []; add('Where is something lost?', { ic: 'buoy', right: kr(100), dim: cash() < 100, act: () => { if (!lost.length) return say('Nothing is lost any more. You found it all.'); buy(100, 'Siv', () => { const s = lost.sort((a, b) => Math.hypot(a.s.x - p.x, a.s.z - p.z) - Math.hypot(b.s.x - p.x, b.s.z - p.z))[0].s; way(s, 'a lost buoy'); say('Somebody saw something orange there. It was not a tourist.'); }); } });
    add('What is on today?', { ic: 'feed', act: () => { const e = events().find((q) => q.at > G.tod); if (!e) return say('Only this bar. It is enough.'); way(placeOf(e.id)); say(`${e.name}, ${clockOf(e.at)}. ${e.note}.`); } }); add('Is it full tonight?', { ic: 'bar', act: () => { way(front('brottsjo', 1), 'Bar Brottsjø'); say(G.tod > 15 || G.tod < 2 ? 'Everybody is here. Come before the good songs are over.' : 'We open at three. Drink some water until then.'); } });
  } else if (id === 'kare') {
    intro = no || 'I deliver. The rest, legally speaking, is …'; for (const [kind, name, n, ic, t] of [['kombi', 'A car, any car', 1200, 'car', 'Two minutes. The papers are in the'], ['motorbike', 'Something with two wheels', 1500, 'bike', 'It is quick. If anybody asks who owns it,'], ['vento', 'Something fast', 4500, 'speed', 'A beauty. According to the law she is,']]) if (G.vehicles?.kinds?.[kind]) add(name, { ic, right: kr(n), dim: !!no || cash() < n, act: () => { if (no) return; buy(n, 'Klut Bil og Båt', () => { say(`${t} …`); G.after(7, () => { const v = deliverCar(kind); if (v) ready(v, 'Your car is at the kerb', ic); else { G.economy.add(n, 'Klut, refund'); ph.message('Kåre', 'No street anywhere near you. You have the money back. Do not get used to it.'); } }); }); } });
    add('Where are you?', { ic: 'garage', act: () => { way(front('klut', 1), 'Klut Bil og Båt'); say('In the yard, in Vågsbygd. If somebody in uniform asks, then I am …'); } });
  } else if (id === 'dagfinn') {
    intro = no || 'He answers after eleven rings.'; for (const [kind, name, n, ic] of [['snekke', 'A wooden boat, where I am', 700, 'boat'], ['speedboat', 'A fast boat, where I am', 2400, 'speed']]) if (G.vehicles?.kinds?.[kind]) add(name, { ic, right: kr(n), dim: !!no || cash() < n, act: () => { if (no) return; if (!waterNear(p.x, p.z, 1.3, 420)) return say('You are standing on land. I can hear it.'); buy(n, 'Dønning Båtutleie', () => { say('She is on her way. In 1987 I waited three days for a …'); G.after(8, () => { const v = deliverBoat(kind); if (v) ready(v, 'Your boat is in the water', ic); else { G.economy.add(n, 'Dønning, refund'); ph.message('Dagfinn', 'Too shallow. The money is on its way back. It is a slow boat too.'); } }); }); } });
    add('How is the sea?', { ic: 'swim', act: () => { const k = G.weather?.kind || 'clear', t = { storm: 'Do not. Even I am ashore, and I do not know how to be ashore.', fog: 'I cannot see it. That is usually a sign.', rain: 'Wet on both sides today.', clear: 'Like a floor. It was like this in 1987 too, and then …', fair: 'A little chop. Good for the stomach.', cloudy: 'Grey and honest.' }[k]; say(t || `${WEATHER_NAME[k] || 'Calm'}.`); } }); add('Rent a boat', { ic: 'anchor', act: () => { if (landmark.boats) way(front('boats', 1), 'Dønning Båtutleie'); say('Come by. Bring time.'); } });
  } else if (id === 'other') {
    const L = G.leads, n = L?.partner && !L.partner.removed ? L.partner : null, ida = otherId() === 'ida'; if (L) { add(`Be ${c.name}`, { ic: 'other', dim: !L.canSwitch, act: () => { if (!L.canSwitch) return; ph.close(); L.switchTo(); } });
      if (!n) add('Come with me', { ic: 'partner', dim: !!no, act: () => { if (no) return; say(ida ? 'Give me a minute. I am near.' : 'On my way.'); G.after(5, () => { if (L.partner || blocked()) return; let q = null; for (let i = 0; i < 14 && !q; i++) { const a = G.cam.viewYaw + Math.PI + (Math.random() - 0.5) * 1.6, r = 18 + i * 2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = G.world.topAt(x, z, p.y + 1.5); if (Math.abs(y - p.y) < 6 && !(G.world.depthAt?.(x, z) > 0.4) && !G.physics.capsule({ x, y, z }, 0.45, 1.8)) q = { x, z, y, yaw: a + Math.PI }; } L.join(q || {}); }); } });
      else add('See you later', { ic: 'back', act: () => { say(ida ? 'Do not get caught without me.' : 'Fine. I had things to do anyway.'); n.act = null; n.goTo?.(n.x + (n.x - p.x || 1) * 12, n.z + (n.z - p.z || 1) * 12, { run: false, r: 3 }); G.after(9, () => { if (L.partner === n) L.leave(); }); } });
      add('What are you up to?', { ic: 'messages', act: () => say(ida ? any(['Hanging lamps for people who will not look up.', 'I found a back door. It has a front door behind it.', 'Football at Justvik. We are losing beautifully.']) : any(['There is a noise in the engine. We are talking about it.', 'Helping Gudrun. That means standing still and being told.', 'Driving. Within reason.'])) }); }
  }
  return { title: c.name, items, body: [...(intro ? [el('p', 'say', intro)] : []), ...items] };
}
