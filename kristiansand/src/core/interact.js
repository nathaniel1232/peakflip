// Things the player can do right here. Every system registers its spots; only the best one per key is offered, so prompts never pile up.
// There are thousands of spots in the city, so they lie in a grid. Those that move (ref) or reach far are kept apart and always checked.
import { G } from './G.js';
import { wrapAngle } from './math.js';

const CELL = 10, key = (x, z) => Math.floor(x / CELL) * 73856093 ^ Math.floor(z / CELL) * 19349663;
export class Interactions {
  constructor() { this.items = new Set(); this.now = { use: null, ride: null, talk: null }; this.prompts = []; this._out = [0, 1, 2].map(() => ({ key: '', label: '', hold: 0, t: 0 })); this.lock = 0; this.grid = new Map(); this.free = new Set(); this._bad = new WeakMap(); this._walk = null; }
  /**
   * { x, y, z } or { ref } (anything with x, y, z), r = reach, key = 'use' | 'ride' | 'talk', label = text or function(player),
   * act(player), when(player) = optional condition, prio = higher wins, hold = seconds the key must be held, face = must look at it,
   * h = how far above or below, through = also works through a wall.
   */
  add(it) { it.r ??= 1.8; it.key ??= 'use'; it.prio ??= 0; if (this.items.has(it)) return it; this.items.add(it); this._put(it); return it; }
  remove(it) { if (!it) return; this.items.delete(it); this._take(it); for (const k in this.now) if (this.now[k] === it) this.now[k] = null; }
  _put(it) { if (it.ref || !(it.r <= CELL) || !Number.isFinite(it.x)) { this.free.add(it); it._cell = null; return; } const k = it._cell = key(it.x, it.z), l = this.grid.get(k); if (l) l.push(it); else this.grid.set(k, [it]); }
  _take(it) { this.free.delete(it); if (it._cell === null || it._cell === undefined) return; const l = this.grid.get(it._cell), i = l ? l.indexOf(it) : -1; if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); if (!l.length) this.grid.delete(it._cell); } it._cell = null; }
  /** Some callers move their spot after adding it. A few are looked at each frame and filed again. */
  _tidy(n) { for (let i = 0; i < n; i++) { if (!this._walk) this._walk = this.items.values(); const q = this._walk.next(); if (q.done) { this._walk = null; return; } const it = q.value; if (it.ref ? !this.free.has(it) : it._cell !== null && it._cell !== key(it.x, it.z)) { this._take(it); this._put(it); } } }
  /** Somebody else's function must never stop the game. After three faults the spot is taken away. */
  _ask(it, f, p) { try { return f.call(it, p, it); } catch (e) { const n = (this._bad.get(it) || 0) + 1; this._bad.set(it, n); if (n === 1) console.warn('interact', it.id || (typeof it.label === 'string' ? it.label : it.key), e); if (n >= 3) this.remove(it); return undefined; } }
  /** A wall between the chest and the spot. Things in or on a wall (doors, tills) are fine. */
  _seen(it, o, p, d) { if (it.through || d < 0.8 || !G.physics) return true; if (G.realTime < it._seeT) return it._see; it._seeT = G.realTime + 0.22; const h = G.physics.raycast(p.x, p.y + 1.45, p.z, (o.x - p.x) / d, 0, (o.z - p.z) / d, { max: Math.max(0.1, d - 0.6), terrain: false, ignore: p }); it._see = !(h && h.ref?.tag === 'wall' && !h.ref.thin); return it._see; }

  update(dt, p) {
    const now = this.now; now.use = now.ride = now.talk = null; this.prompts.length = 0; this.social = null; this._tidy(30); if (this.lock > 0) { this.lock -= dt; return; }
    if (p.mode === 'lift' && p.able) { for (const o of G.lifts?.offers?.(p) || []) { const q = this._out[this.prompts.length]; if (!q) break; q.key = o[0]; q.label = o[1]; q.hold = o[2] || 0; q.t = o[2] ? Math.min(1, G.input.heldFor(o[0]) / o[2]) : 0; this.prompts.push(q); } return; }
    if (!p.canInteract) return; if (p.lock) { const o = this.social = G.ai?.options?.(p, p.lock) || []; for (let i = 0; i < o.length && i < 3; i++) { const q = this._out[i]; q.key = o[i][0]; q.label = o[i][1]; q.hold = 0; q.t = 0; this.prompts.push(q); } return; }
    const best = this._best || (this._best = { use: 0, ride: 0, talk: 0 }); best.use = best.ride = best.talk = 1e9; const vy = G.cam ? G.cam.viewYaw : p.yaw; for (const it of this.free) this._look(it, p, vy, best); const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.grid.get((cx + i) * 73856093 ^ (cz + j) * 19349663); if (l) for (let n = l.length - 1; n >= 0; n--) if (l[n]) this._look(l[n], p, vy, best); }
    for (const k in now) { const it = now[k]; if (!it) continue; const label = typeof it.label === 'function' ? this._ask(it, it.label, p) : it.label; if (!label) { now[k] = null; continue; } const q = this._out[this.prompts.length]; q.key = k; q.label = label; q.hold = it.hold || 0; q.t = it.hold ? Math.min(1, G.input.heldFor(k) / it.hold) : 0; this.prompts.push(q); }
  }
  _look(it, p, vy, best) {
    const o = it.ref || it, dx = o.x - p.x, dz = o.z - p.z, r = it.r; if (!(dx <= r && dx >= -r && dz <= r && dz >= -r)) return; const d = Math.sqrt(dx * dx + dz * dz); if (d > r || Math.abs((o.y ?? p.y) - p.y) > (it.h ?? 1.8)) return; const an = d > 0.5 ? Math.abs(wrapAngle(Math.atan2(dx, dz) - vy)) : 0; if (it.face && an > 1.2) return; const s = d + an * 0.5 - it.prio * 3; if (!(s < best[it.key])) return; if (it.when && !this._ask(it, it.when, p)) return; if (!this._seen(it, o, p, d)) return; best[it.key] = s; this.now[it.key] = it;
  }
  /** Runs the offer for this key if it was pressed. Returns true when something happened. */
  take(k, p) { const it = this.now[k]; if (!it) return false; const I = G.input; if (it.hold ? I.down(k) && I.heldFor(k) >= it.hold && !it._did : I.pressed(k)) { if (it.hold) { it._did = true; setTimeout(() => { it._did = false; }, 700); } this.lock = 0.15; this._ask(it, it.act, p); return true; } return !!it.hold && I.down(k); }
}
