// Saving. Runs by itself after missions, purchases, sleep and every two quiet minutes. Works without storage too, just not for long.
import { G } from '../core/G.js';

const KEY = 'ski-outlaw-1';
const store = { get() { try { return localStorage.getItem(KEY); } catch { return this.mem || null; } }, set(v) { this.mem = v; try { localStorage.setItem(KEY, v); return true; } catch { return false; } }, del() { this.mem = null; try { localStorage.removeItem(KEY); } catch { /* no storage here */ } } };
export function peek() { try { const d = JSON.parse(store.get() || 'null'); return d && d.v === 1 ? d : null; } catch { return null; } }
export class Save {
  constructor() {
    this.parts = {}; this.data = peek(); this.t = 0; this.blocked = 0; const later = () => { this.t = Math.max(this.t, 112); }; for (const e of ['missiondone', 'outfit', 'collected', 'bought']) G.events.on(e, later);
    this.part('world', { get: () => ({ tod: G.tod, day: G.day }), set: (v) => { G.tod = v.tod; G.day = v.day; } });
    this.part('purse', { get: () => ({ cash: G.economy.cash, loot: G.economy.loot, earned: G.economy.earned }), set: (v) => { G.economy.cash = v.cash; G.economy.loot = v.loot || []; G.economy.earned = v.earned || 0; } });
    this.part('leads', { get: () => { const L = G.leads, p = G.player, s = JSON.parse(JSON.stringify(L.saved)), me = s[L.current], ok = p.mode === 'foot' || p.mode === 'ski' || p.mode === 'sit'; if (ok) { me.x = p.x; me.y = p.y; me.z = p.z; me.yaw = p.yaw; me.ski = p.mode === 'ski'; } me.hp = Math.max(40, p.hp); me.drunk = 0; me.inv = p.inv; me.weapon = p.weapon; return { cur: L.current, saved: s, stats: p.stats, items: p.items, locked: L.locked }; }, set: (v) => { const L = G.leads, p = G.player; for (const k in v.saved) Object.assign(L.saved[k], v.saved[k]); L.current = v.cur; L.locked = v.locked || null; Object.assign(p.stats, v.stats); Object.assign(p.items, v.items); const me = L.saved[v.cur]; p.name = v.cur === 'mila' ? 'Mila' : 'Reto'; if (me.inv) p.inv = { fists: {}, ...me.inv }; p.outfit = `${v.cur}-${me.outfit}`; p.setLook(L.look() || p.look || {}); p.hp = me.hp; p.mode = 'foot'; p.place(me.x, G.world.topAt(me.x, me.z, (me.y ?? 1e4) + 0.5, 1), me.z, me.yaw || 0); if (me.ski) p.toSkis(true); p.weapon = 'x'; p.equip(me.weapon && p.inv[me.weapon] ? me.weapon : 'fists'); p._gear(); } });
  }
  part(name, io) { this.parts[name] = io; }
  has() { return !!this.data; }
  get busy() { const p = G.player; return !!G.titled || this.blocked > 0 || !!G.missions?.active || !!G.activities?.active || !!G.police?.level || !p || p.dead || p.ko || p.mode === 'down' || p.mode === 'scene' || G.fate?.busy; }
  write(force = false) { if (this.off || (!force && this.busy)) return false; const d = { v: 1, at: Date.now(), parts: {} }; for (const k in this.parts) { try { d.parts[k] = this.parts[k].get(); } catch (e) { console.warn('save', k, e); if (this.data?.parts[k]) d.parts[k] = this.data.parts[k]; } } this.data = d; const ok = store.set(JSON.stringify(d)); this.t = 0; G.events.emit('saved', { ok }); return ok; }
  load() { this.data = peek() || this.data; if (!this.data) return false; for (const k in this.data.parts) { try { this.parts[k]?.set(this.data.parts[k]); } catch (e) { console.warn('load', k, e); } } return true; }
  reset() { if (this.off) return; store.del(); this.data = null; }
  update(dt) { this.t += dt; if (this.t > 120 && !this.busy) this.write(); }
}
