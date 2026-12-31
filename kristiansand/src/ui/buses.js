// The buses of Kristiansand: twelve lines, a timetable that is always the same, and a list at every stop of where you can go from here.
import { G } from '../core/G.js';
import { busStops } from './poi.js';
import { landmark, CITY } from '../world/layout.js';
import { clockOf } from './dom.js';
import { blocked, ride } from '../game/travel.js';

export const TICKET = 46;
const D = (n) => CITY.districts.find((d) => d.n === n), L = (id) => landmark[id];
/** [number, where it ends, a place there, minutes between two buses] */
const LINES = [[1, 'City centre', () => L('bus'), 6], [2, 'Lund and KKG', () => L('kkg'), 8], [3, 'University', () => L('uia'), 10], [7, 'Vågsbygd', () => D('Vågsbygd'), 10], [9, 'Flekkerøy', () => L('flekkeroy'), 30], [12, 'Tinnheia', () => D('Tinnheia'), 15], [14, 'Hellemyr', () => D('Hellemyr'), 20], [18, 'Justvik', () => D('Justvik'), 20], [21, 'Søm', () => D('Søm'), 15], [24, 'Randesund', () => D('Randesund'), 20], [30, 'Dyreparken', () => L('zoo'), 15], [33, 'Hamresanden and Kjevik', () => L('hamresanden'), 30], [36, 'Tveit', () => D('Tveit'), 40], [41, 'Mosby', () => D('Mosby'), 30]];
let ends = null; const near = (x, z) => { let b = null, m = 1e9; for (const s of busStops()) { const d = Math.hypot(s.x - x, s.z - z); if (d < m) { m = d; b = s; } } return b; };
const lines = () => ends || (ends = LINES.map(([no, name, at, every]) => { const q = at() || L('bus'); return { no, name, every, stop: near(q.x, q.z) }; }).filter((l) => l.stop));
/** The nearest stop to a point with its distance. */
export function stopNear(x, z) { const s = near(x, z); if (!s) return null; const e = s.sides.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a)); return { stop: s, x: e[0], z: e[1], d: Math.hypot(e[0] - x, e[1] - z) }; }
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** When the next buses leave: [{ no, name, stop, wait: minutes, at: hour }], soonest first. Nothing runs between one and five at night. */
export function departures(stop, tod = G.tod) {
  const now = tod * 60; return lines().filter((l) => l.stop !== stop && Math.hypot(l.stop.x - stop.x, l.stop.z - stop.z) > 350).map((l) => { const every = l.every * (tod < 6 || tod > 19 ? 2 : 1), off = hash(stop.name + l.no) % every; let t = Math.ceil((now - off) / every) * every + off; const h = (t / 60) % 24; if (h >= 1 && h < 5) t = (tod >= 1 && tod < 5 ? 300 : t >= 1440 ? 1740 : 300) + off; return { no: l.no, name: l.name, stop: l.stop, wait: Math.round(t - now), at: (t / 60) % 24 }; }).sort((a, b) => a.wait - b.wait);
}
/** Minutes on the bus. */
const way = (a, b) => Math.round(3 + Math.hypot(a.x - b.x, a.z - b.z) * 1.35 / 520);
const SAID = ['Mind your step. And your manners.', 'End of the line. For you, at least.', 'Take your chewing gum with you.', 'Thank you for travelling. Statistically somebody has to.', 'Umbrellas are kept for one year. We have four hundred.'];
export function board(s) {
  const no = blocked(); if (no) { G.hud?.help?.(no, 2.5); return; } const list = departures(s); G.hud?.shop?.({ title: s.name, verb: 'Get on', once: true, icon: 'bus', items: () => list.map((q) => ({ name: q.name, note: `Line ${q.no}, ${q.wait < 1 ? 'here now' : q.wait < 60 ? `in ${q.wait} min` : `at ${clockOf(q.at)}`}. ${way(s, q.stop)} min on the bus`, price: TICKET, q })),
    buy: ({ q }) => { if ((G.economy?.cash || 0) < TICKET) return 'Not enough for a ticket'; setTimeout(() => { const a = q.stop.sides[0], p = q.stop, dx = a[0] - p.x, dz = a[1] - p.z; ride({ x: a[0], z: a[1], yaw: Math.hypot(dx, dz) > 1 ? Math.atan2(-dx, -dz) : 0 }, { how: 'bus', id: q.name, cost: TICKET, why: 'Bus ticket', hours: (q.wait + way(s, p)) / 60, sound: 'car_door', said: Math.random() < 0.5 ? ['Bus driver', SAID[Math.floor(Math.random() * SAID.length)]] : null }); }, 60); return true; } });
}
/** Keeps "Take the bus" on offer at the stops around the player. Called by the hud. */
export class Buses {
  constructor() { this.t = 0; this.on = new Map(); }
  update(raw, p) {
    if ((this.t -= raw) > 0 || !G.interact?.add || !G.world) return; this.t = 0.8; const M = this.on, foot = p.mode === 'foot' && !G.inside; for (const [k, it] of M) if (!foot || Math.hypot(it.x - p.x, it.z - p.z) > 45) { G.interact.remove(it); M.delete(k); } if (!foot) return;
    for (const s of busStops()) { if (Math.abs(s.x - p.x) > 460 || Math.abs(s.z - p.z) > 460) continue; for (const e of s.sides) { const k = e[0] * 8192 + e[1]; if (M.has(k) || Math.hypot(e[0] - p.x, e[1] - p.z) > 34) continue; const y = G.world.topAt(e[0], e[1], G.world.baseAt(e[0], e[1]) + 1); M.set(k, G.interact.add({ x: e[0], y: y + 1, z: e[1], r: 2.6, h: 2.4, key: 'use', prio: -2, label: `Bus from ${s.name}`, when: () => !G.missions?.active && !G.police?.level, act: () => board(s) })); } }
  }
}
