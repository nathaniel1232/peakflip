// Money and stolen goods. Both leads share one purse.
import { G } from '../core/G.js';

export const fmt = (n) => `${n < 0 ? '-' : ''}${Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')} fr.`;
export class Economy {
  constructor() { this.cash = 340; this.loot = []; this.earned = 0; this.spent = 0; this.fmt = fmt; this.prices = { beer: 9, shot: 8, cocktail: 18, champagne: 95, gluhwein: 8, coffee: 5, water: 4, chocolate: 7, fondue: 34, rosti: 26, sausage: 12, snack: 6, painkiller: 14, bribe: 100 }; }
  add(n, why = '') { n = Math.round(n); if (!n) return; this.cash = Math.max(0, this.cash + n); if (n > 0) this.earned += n; else this.spent -= n; G.events.emit('money', { delta: n, total: this.cash, why }); }
  /** Pays when there is enough, otherwise says so and returns false. */
  spend(n, why = '') { n = Math.round(n); if (this.cash < n) { G.hud?.note?.(`You need ${fmt(n)}`, { tone: 'bad', icon: 'cash' }); G.audio?.play('ui_error', { vol: 0.5 }); return false; } this.cash -= n; this.spent += n; G.events.emit('money', { delta: -n, total: this.cash, why }); return true; }
  addLoot(o) { this.loot.push(o); G.events.emit('loot', { item: o, total: this.lootValue }); G.hud?.note?.(o.name, { icon: 'bag' }); }
  get lootValue() { let v = 0; for (const l of this.loot) v += l.value; return v; }
  /** Bieri takes everything and asks nothing. He keeps a third. */
  sellLoot(rate = 0.66) { const v = Math.round(this.lootValue * rate), n = this.loot.length; if (!n) return 0; this.loot.length = 0; this.add(v, `${n} stolen ${n === 1 ? 'thing' : 'things'}`); return v; }
}
