// Klut Bil og Båt: Kåre repairs, paints and buys. A car has to stand in his yard, a boat at the jetties next door. What the player keeps is remembered and stands where it was left.
import { G } from '../../core/G.js';
import { site, front } from '../../world/layout.js';
import { hud } from '../director.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)], kr = (n) => G.economy.fmt(n), say = (t, sec = 2.8) => hud().subtitle?.('Kåre', t, sec);
const COLORS = [['Bottle green', 0x1f3d2e], ['Gull grey', 0x8d9296], ['House white', 0xe9e7df], ['Barn red', 0x8c2b23], ['Harbour blue', 0x24476b], ['Whatever I have most of', 0xc9863a]], PAINT = 1500, KEEP = 6;
const POLICE = new Set(['police', 'police_van', 'police_boat', 'ambulance', 'bus', 'heli_police']);
/** What Kåre gives for a vehicle: a little for old ones, never much for good ones, less for every dent. */
export const worth = (v) => Math.round(Math.min(9000, 350 + (v.K?.price || 80000) * 0.003) * (0.35 + 0.65 * Math.max(0, Math.min(1, (v.hp - 150) / 800))) / 50) * 50;

export class Yard {
  constructor(acts) {
    this.acts = acts; this.kept = []; this.sold = 0; this.t = 0; this.item = null;
    G.events.on('missiondone', (e) => { if (e.id === 'wrongcar') for (const v of G.vehicles?.list || []) if (v.owner === 'player' && !v.K.boat && !v.removed) this.keep(v); });
  }
  get() { return { sold: this.sold, kept: this.kept.map((k) => this._where(k)) }; }
  set(v) { if (!v) return; this.sold = v.sold || 0; this.kept = (v.kept || []).map((k) => ({ ...k, v: null })); }
  _where(k) { const v = k.v; return v && !v.removed ? { kind: v.kind, color: v.color, x: v.x, y: v.y, z: v.z, yaw: v.yaw, hp: v.hp } : { kind: k.kind, color: k.color, x: k.x, y: k.y, z: k.z, yaw: k.yaw, hp: k.hp }; }
  mine() { return this.kept.filter((k) => !(k.v && (k.v.dead || k.v.removed))).map((k) => (k.v ? k.v : k)); }
  /** From now on it belongs to the player. */
  keep(v) { v.owner = 'player'; v.stolen = false; v.locked = false; v.persist = true; if (this.kept.some((k) => k.v === v)) return; this.kept.push({ v, kind: v.kind }); while (this.kept.length > KEEP) { const o = this.kept.shift(); if (o.v && !o.v.removed) { o.v.persist = false; o.v.owner = null; } } }

  /** The last vehicle in the yard, or a boat at the jetties. */
  car() {
    const s = site.klut, B = site.boats; if (!s || !G.vehicles) return null; let b = null, d = 1e9; const p = G.player; for (const v of G.vehicles.list) { if (v === this._gone || v.dead || v.sunk || v.removed || (v.driver && v.driver !== p) || v.moored || (v.parked && v.owner !== 'player' && !v.stolen)) continue; const l = Math.hypot(v.x - s.x, v.z - s.z), ok = v.K.boat ? Math.hypot(v.x - B.x, v.z - B.z) < 170 && (v.stolen || v.lastDriver === p) : l < 34; if (!ok || v === this.acts.places.hired?.v || v.mission) continue; const e = l * (v.stolen || v.lastDriver === p || v.owner === 'player' ? 0.2 : 1); if (e < d) { d = e; b = v; } } return b;
  }
  label() { const v = this.car(), n = G.economy.loot.length; return v ? `Ask Kåre about the ${v.K.name}` : n ? `Sell what you found, ${kr(G.economy.lootValue * 0.66)}` : 'Ask what he is buying'; }
  /** Everything Kåre does, as one list. */
  desk() {
    const v = this.car(); if (!v && !G.economy.loot.length) return say(pick(['Cars, boats, watches. Nothing that eats.', 'Bring me something with an engine. Legally speaking I have not said that.', 'I buy anything. Almost anything. The last goat was a mistake.']));
    const items = () => {
      const L = [], c = this.car(); if (G.economy.loot.length) L.push({ id: 'loot', name: `Sell what you found, ${kr(G.economy.lootValue * 0.66)}`, price: 0, tag: `${G.economy.loot.length} things`, note: 'He keeps a third and asks nothing' }); if (!c) return L; const hurt = 1000 - c.hp, mine = c.owner === 'player';
      if (hurt > 20) L.push({ id: 'fix', name: 'Repair it', price: this.bill(c), note: hurt > 500 ? 'It has been hit from three sides' : 'A dent or two' });
      if (!POLICE.has(c.kind)) { L.push({ id: 'sell', name: `Sell it, ${kr(worth(c))}`, price: 0, tag: 'Sell', note: mine ? 'It is yours. Are you sure?' : 'He will find it a new home' }); if (!mine && !c.K.boat) L.push({ id: 'keep', name: 'New papers', price: 2500, note: 'From now on it is yours. In a way' }); if (!c.K.two) COLORS.forEach(([name, hex], i) => L.push({ id: `c${i}`, hex, name, price: PAINT, note: 'A new colour makes the police forget a car', disabled: c.color === hex })); } return L;
    };
    return hud().shop?.({ title: site.klut.name, items, verb: 'Do it', buy: (i) => this.do(i) });
  }
  bill(v) { return Math.max(200, Math.round((1000 - v.hp) * 3 / 50) * 50); }
  do(i) {
    const E = G.economy; if (i.id === 'loot') { E.sellLoot(); G.audio?.play('cash_in'); say(pick(['I never saw this. Nice, though.', 'It fell off a boat. They always do.', 'Next time without the name engraved.'])); return true; } const v = this.car(); if (!v) return 'It is gone';
    if (i.id === 'sell') { const n = worth(v), p = G.player; if (p.vehicle === v) return 'Get out first'; E.add(n, `${v.K.name}, sold`); this.sold++; this.kept = this.kept.filter((k) => k.v !== v); G.events.emit('sold', { kind: v.kind, n }); G.audio?.play('cash_in'); say(pick([`${kr(n)}. And the car was never here, because if it was, then I am...`, 'My cousin in Vennesla has been looking for exactly this. As of now.', 'It has a child seat. I will not ask. I will sell it separately.'])); v.persist = false; this._gone = v; G.after(2.5, () => { if (!v.removed) G.vehicles.remove(v); }); return true; }
    if (i.id === 'fix') { if (!E.spend(this.bill(v), 'Repair')) return 'Too expensive'; v.repair?.(); G.audio?.play('winch', { vol: 0.5 }); say('Good as new. New was also not very good.'); return true; }
    if (i.id === 'keep') { if (!E.spend(2500, 'New papers')) return 'Too expensive'; this.keep(v); G.police?.forget?.('vehicle'); say('Here are the papers. Do not hold them up to the light.'); return true; }
    if (i.hex !== undefined) { if (!E.spend(PAINT, 'New colour')) return 'Too expensive'; v.setColor?.(i.hex); v.repair?.(); this.keep(v); G.police?.forget?.('vehicle'); G.audio?.play('spray', { vol: 0.6 }); G.fx?.burst?.('smoke', v.x, v.y + 1, v.z, { n: 14, size: 1.4 }); say(pick(['Two layers. Do not lean on it before Thursday.', 'I painted over the number too. It was in the way.'])); return true; } return 'Not today';
  }
  /** What the player owns stands where it was left, but only while somebody is near enough to see it. */
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.9; const p = G.player, own = p.vehicle; if (own?.owner === 'player' && !own.K.boat && this.acts.free && own !== this.acts.places.hired?.v) this.keep(own); if (!this.item && site.klut?.x !== undefined) { const q = front('klut', 2.2, 2.2); this.item = G.interact.add({ x: q.x, y: q.y + 1, z: q.z, r: 2.6, h: 2.4, key: 'use', prio: 1, label: () => this.label(), when: () => this.acts.free && !G.police?.level && G.tod > 7 && G.tod < 23, act: () => this.desk() }); }
    for (const k of this.kept) {
      const v = k.v; if (v && !v.removed) { if (v.dead && Math.hypot(v.x - p.x, v.z - p.z) > 200) { v.persist = false; k.v = null; k.lost = true; } else if (Math.hypot(v.x - p.x, v.z - p.z) > 420) { Object.assign(k, this._where(k)); v.persist = false; G.vehicles.remove(v); k.v = null; } continue; }
      if (v?.removed) { k.v = null; if (k.x === undefined) k.lost = true; } if (k.lost || k.x === undefined) continue; if (Math.hypot(k.x - p.x, k.z - p.z) < 260 && G.world.topAt && !G.missions?.busy) { const c = G.vehicles?.spawn(k.kind, k.x, k.z, k.yaw, { color: k.color, parked: true, y: k.y + 0.3 }); if (c) { if (k.hp) c.hp = k.hp; c.owner = 'player'; c.persist = true; k.v = c; } }
    } if (this.kept.some((k) => k.lost)) this.kept = this.kept.filter((k) => !k.lost);
  }
}
