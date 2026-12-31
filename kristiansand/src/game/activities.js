// Everything to do when nobody tells you to. One thing runs at a time, the rest waits on the map.
import { G } from '../core/G.js';
import { Director, Stop, hud } from './director.js';
import { RACES } from './acts/races.js';
import { JOBS } from './acts/jobs.js';
import { JUST } from './acts/just.js';
import { KKG } from './acts/kkg.js';
import { Places } from './acts/places.js';
import { Jumps, Bells } from './acts/finds.js';
import { Chance } from './acts/chance.js';
import { Street } from './acts/street.js';

export class Activities {
  constructor() {
    this.active = null; this.d = null; this.t = 1; this.log = {}; this.offers = new Map(); this.busyT = 0; this.list = [...RACES, ...JOBS, ...JUST, ...KKG]; this.by = Object.fromEntries(this.list.map((a) => [a.id, a]));
    this.places = new Places(this); this.jumps = new Jumps(this); this.buoys = this.bells = new Bells(this); this.chance = new Chance(this); this.street = new Street(); this.parts = [this.places, this.jumps, this.bells, this.chance, this.street];
    G.events.on('respawn', () => this.stop('')); G.events.on('mission', (e) => { if (e.state === 'start') this.stop(''); });
    G.save?.part?.('activities', { get: () => ({ log: this.log, bells: this.bells.get(), jumps: this.jumps.get(), places: this.places.get() }), set: (v) => { this.log = v.log || {}; this.bells.set(v.bells); this.jumps.set(v.jumps); this.places.set(v.places); } });
  }
  /** Nothing bigger is going on. */
  get free() { const p = G.player; return !this.active && !G.missions?.active && !G.missions?.busy && !G.fate?.busy && !G.scene2d && !G.leads?.busy && p.able; }
  /** Best result so far of a race or a job. */
  best(id) { return this.log[id]?.best ?? null; }
  note(id, best, better = (a, b) => a < b) { const l = this.log[id] || (this.log[id] = { n: 0 }); l.n++; const rec = best !== undefined && (l.best === undefined || better(best, l.best)), old = l.best; if (rec) l.best = best; return { first: l.n === 1, record: rec && old !== undefined, old }; }
  /** 0..1 over everything there is, for the statistics on the phone. */
  get progress() { const M = G.missions, a = M ? M.done.size / Math.max(1, M.list.length) : 0, w = this.list.filter((q) => this.log[q.id]?.won).length / Math.max(1, this.list.length), b = this.bells.found.size / this.bells.total, j = this.jumps.count / this.jumps.total; return 0.4 * a + 0.24 * w + 0.18 * b + 0.18 * j; }

  /** Runs one activity from the list, or a definition that is not on the map. Resolves with its result, null when it was broken off. */
  async start(what, arg) {
    const def = typeof what === 'string' ? this.by[what] : what; if (!def || !this.free) return null; this.active = def; const o = this.offers.get(def.id), host = o?.host && !o.host.removed ? o.host : null; if (host) o.host = null; arg ||= { host }; this._clear(); const d = this.d = new Director(G.missions, def), S = d.S = {}; let out = null, why = null, dark = false; const bk = d.black, cl = d.clear; d.black = (s) => { dark = true; return bk.call(d, s); }; d.clear = (s) => { dark = false; return cl.call(d, s); }; G.events.emit('activity', { id: def.id, state: 'start' });
    try { out = (await def.run(d, S, arg)) ?? true; } catch (e) { why = e instanceof Stop ? e : new Stop('That did not work', 'error'); if (!(e instanceof Stop)) console.error('activity', def.id, e); }
    d.end(); if ((dark || G.pipeline.fx.fade > 0.01) && !G.fate?.busy) G.fade(0, 0.5); // broken off while the picture was black
    if (host && !host.removed) { host.persist = false; host.cat = 'town'; } this.d = null; this.active = null; this.t = 2; G.player.still = false; if (why?.why && why.kind !== 'abort') { hud().note?.(why.why, { tone: 'bad', icon: 'flag' }); G.audio?.play('ui_error', { vol: 0.5 }); } if (out) { const l = this.log[def.id] || (this.log[def.id] = { n: 0 }); if (out.won) l.won = true; } G.events.emit('activity', { id: def.id, state: out ? 'done' : 'off', out }); return out;
  }
  stop(why = 'You left') { this.d?.fail(why, why ? 'fail' : 'abort'); }

  update(dt) {
    if (dt <= 0 || G.titled) return; const d = this.d; if (d) { d.update(dt); d.cut?.update(G.rawDt); } for (const q of this.parts) q.update(dt); this.t -= dt; if (this.t > 0) return; this.t = 0.5; const free = this.free && !G.police?.level, p = G.player;
    for (const a of this.list) { const on = free && (!a.when || a.when()), o = this.offers.get(a.id); if (on && !o) this._offer(a); else if (!on && o) this._drop(a.id); } for (const [id, o] of this.offers) this._host(this.by[id], o, p);
  }
  _offer(a) {
    const q = a.at(); if (!q) return; const y = q.y ?? G.world.topAt(q.x, q.z), mark = hud().marker({ x: q.x, y: y + 1.5, z: q.z, icon: a.icon || 'race', label: a.name, map: true, quiet: true }), o = { q: { ...q, y }, mark, host: null };
    o.item = G.interact.add({ x: q.x, y: y + 1, z: q.z, r: 2.6, h: 2.4, key: 'use', prio: 4, label: () => a.verb, when: () => this.free && !G.police?.level && !(o.host && !o.host.able), act: () => this.start(a.id) }); this.offers.set(a.id, o);
  }
  /** Somebody who stands there and can be asked. */
  _host(a, o, p) {
    const d = Math.hypot(o.q.x - p.x, o.q.z - p.z); if (!a.host) return; if (!o.host && d < 90 && G.ai) { const s = o.q.yaw || 0, n = o.host = G.ai.spawn({ role: a.host.role || 'local', name: a.host.name || '', temper: 'calm', x: o.q.x + Math.sin(s + 1.5) * 1.1, z: o.q.z + Math.cos(s + 1.5) * 1.1, y: o.q.y, yaw: s, persist: true }); n.job = { k: 'stand', t: 0, yaw: s, clips: a.host.clips || ['idle_look', 'idle_phone', 'wave'], gap: 7 }; if (a.host.item) n.take?.(a.host.item); } else if (o.host && (d > 130 || o.host.removed)) { if (!o.host.removed) G.ai.remove(o.host); o.host = null; }
  }
  _drop(id) { const o = this.offers.get(id); if (!o) return; o.mark?.remove?.(); G.interact.remove(o.item); if (o.host && !o.host.removed) { o.host.persist = false; o.host.cat = 'town'; } this.offers.delete(id); }
  _clear() { for (const id of [...this.offers.keys()]) this._drop(id); }
}
