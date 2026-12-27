// Everything on the map that is always there: doors you can walk through and stations you can leave from.
import { PLAN, hostOf, toWorld, opening } from '../world/rooms.js';
import { LIFTS } from '../world/layout.js';

const KIND = { bar: ['bar', 'Drinks, dancing and arm wrestling'], hut: ['nonna', 'Something warm to eat'], bank: ['bank', 'Money lives here'], garage: ['garage', 'Bieri buys what you find'], safehouse: ['home', 'Sleep, change, put things away'], lobby: ['bag', 'A hotel with very soft carpets'] }, SELLS = { ski: ['ski', 'Skis and better skis'], clothes: ['clothes', 'New clothes, new person'], pharmacy: ['heal', 'Painkillers'], kiosk: ['shop', 'Snacks and small things'], bakery: ['shop', 'Fresh every morning'], cafe: ['shop', 'Coffee and cake'], fondue: ['nonna', 'Cheese, delivered'], wine: ['bottle', 'Bottles, full ones'], watches: ['clock', 'Expensive minutes'], jewels: ['gem', 'Small, bright, insured'], gallery: ['frame', 'Art that nobody understands'] };
const ONE = { police: ['police', 'They keep your things if you lose them'], clinic: ['heal', 'Repairs people'] };
let list = null;
/** { id, name, icon, note, x, z, cat: 'shops' | 'lifts' } */
export function poi() {
  if (list) return list; list = []; for (const p of PLAN) { const k = p.kind === 'shop' ? SELLS[p.sells] || ['shop', ''] : KIND[p.kind] || ONE[p.id], h = hostOf(p); if (!k || !h) continue; const d = p.doors[0], o = opening(p, d), w = toWorld(h, o.u + Math.sin(o.yaw) * 1.5, o.v + Math.cos(o.yaw) * 1.5); list.push({ id: p.id, name: p.name, icon: k[0], note: k[1], x: w.x, z: w.z, cat: 'shops', big: !!p.landmark }); }
  const seen = new Set(); for (const l of LIFTS) { const [from, to] = l.name.split(' - '), k = from + Math.round(l.a[0] / 60); if (seen.has(k)) continue; seen.add(k); list.push({ id: 'lift-' + l.id, name: `${from} to ${to}`, icon: 'lift', note: { funicular: 'Funicular', cablecar: 'Cable car', gondola: 'Gondola', chair: 'Chairlift' }[l.kind] || 'Lift', x: l.a[0], z: l.a[1], cat: 'lifts', big: true }); } return list;
}
