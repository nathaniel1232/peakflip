// Things the player can do right here. Every system registers its spots; only the best one is offered, so prompts never pile up.
import { G } from './G.js';
import { wrapAngle } from './math.js';

export class Interactions {
  constructor() { this.items = new Set(); this.now = { use: null, ride: null, talk: null }; this.prompts = []; this._out = [{ key: '', label: '' }, { key: '', label: '' }, { key: '', label: '' }]; this.lock = 0; }
  /**
   * { x, y, z } or { ref } (anything with x, y, z), r = reach, key = 'use' | 'ride' | 'talk', label = text or function(player),
   * act(player), when(player) = optional condition, prio = higher wins, hold = seconds the key must be held, face = must look at it,
   * fast = can be done while skiing past at any speed.
   */
  add(it) { it.r ??= 1.8; it.key ??= 'use'; it.prio ??= 0; this.items.add(it); return it; }
  remove(it) { this.items.delete(it); if (it) for (const k in this.now) if (this.now[k] === it) this.now[k] = null; }

  update(dt, p) {
    const now = this.now; now.use = now.ride = now.talk = null; this.prompts.length = 0; if (this.lock > 0) { this.lock -= dt; return; } if (p.mode === 'lift' && p.able) { for (const o of G.lifts?.offers?.(p) || []) { const q = this._out[this.prompts.length]; if (!q) break; q.key = o[0]; q.label = o[1]; q.hold = o[2]; q.t = o[2] ? Math.min(1, G.input.heldFor(o[0]) / o[2]) : 0; this.prompts.push(q); } return; } const quick = !p.canInteract; if (quick && !(p.able && p.mode === 'ski' && !G.scene2d)) return;
    const q0 = p.lock || (p.mode === 'foot' && p.victim); if (q0) { const o = this.social = G.ai?.options?.(p, q0) || []; for (let i = 0; i < o.length && i < 3; i++) { const q = this._out[i]; q.key = o[i][0]; q.label = o[i][1]; q.hold = 0; q.t = 0; this.prompts.push(q); } return; }
    let su = 1e9, sr = 1e9, st = 1e9; const vy = G.cam ? G.cam.viewYaw : p.yaw; for (const it of this.items) {
      if (quick && !it.fast) continue; const o = it.ref || it, dx = o.x - p.x, dz = o.z - p.z, r = it.r; if (dx > r || dx < -r || dz > r || dz < -r) continue; const d = Math.sqrt(dx * dx + dz * dz); if (d > r || Math.abs((o.y ?? p.y) - p.y) > (it.h ?? 1.8)) continue; const an = d > 0.5 ? Math.abs(wrapAngle(Math.atan2(dx, dz) - vy)) : 0; if (it.face && an > 1.2) continue; if (it.when && !it.when(p)) continue; const s = d + an * 0.5 - it.prio * 3;
      if (it.key === 'use') { if (s < su) { su = s; now.use = it; } } else if (it.key === 'ride') { if (s < sr) { sr = s; now.ride = it; } } else if (s < st) { st = s; now.talk = it; }
    }
    for (const k in now) { const it = now[k]; if (!it) continue; const q = this._out[this.prompts.length]; q.key = k; q.label = typeof it.label === 'function' ? it.label(p) : it.label; q.hold = it.hold || 0; q.t = it.hold ? Math.min(1, G.input.heldFor(k) / it.hold) : 0; if (q.label) this.prompts.push(q); }
  }
  /** Runs the offer for this key if it was pressed. Returns true when something happened. */
  take(key, p) { const it = this.now[key]; if (!it) return false; const I = G.input; if (it.hold ? I.down(key) && I.heldFor(key) >= it.hold && !it._did : I.pressed(key)) { if (it.hold) { it._did = true; const off = () => { it._did = false; }; setTimeout(off, 700); } this.lock = 0.15; it.act(p, it); return true; } return !!it.hold && I.down(key); }
}
