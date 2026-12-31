// Money and stolen goods. Both leads share one purse.
import { G } from '../core/G.js';

export const fmt = (n) => `${n < 0 ? '-' : ''}${Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')} kr`;
export class Economy {
  constructor() { this.cash = 1200; this.loot = []; this.earned = 0; this.spent = 0; this.fmt = fmt; this.prices = { beer: 109, shot: 95, cocktail: 169, champagne: 950, coffee: 49, water: 35, chocolate: 39, waffle: 45, shrimps: 189, hotdog: 55, icecream: 42, snack: 39, painkiller: 89, bribe: 1000 }; }
  add(n, why = '') { n = Math.round(n); if (!n) return; this.cash = Math.max(0, this.cash + n); if (n > 0) this.earned += n; else this.spent -= n; G.events.emit('money', { delta: n, total: this.cash, why }); }
  /** Pays when there is enough, otherwise says so and returns false. */
  spend(n, why = '') { n = Math.round(n); if (this.cash < n) { G.hud?.note?.(`You need ${fmt(n)}`, { tone: 'bad', icon: 'cash' }); G.audio?.play('ui_error', { vol: 0.5 }); return false; } this.cash -= n; this.spent += n; G.events.emit('money', { delta: -n, total: this.cash, why }); return true; }
  addLoot(o) { this.loot.push(o); G.events.emit('loot', { item: o, total: this.lootValue }); G.hud?.note?.(o.name, { icon: 'bag' }); }
  get lootValue() { let v = 0; for (const l of this.loot) v += l.value; return v; }
  /** Kåre takes everything and asks nothing. He keeps a third. */
  sellLoot(rate = 0.66) { const v = Math.round(this.lootValue * rate), n = this.loot.length; if (!n) return 0; this.loot.length = 0; this.add(v, `${n} stolen ${n === 1 ? 'thing' : 'things'}`); return v; }
}
