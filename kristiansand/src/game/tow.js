// The tow truck of the city. It takes what is burnt, broken or left in the middle of the road, and it is always on time, which is what people dislike about it.
import { G } from '../core/G.js';
import { nearEdge, arc, lane, at, busy } from '../ai/traffic-net.js';

const hyp = Math.hypot, _p = {};
const ASK = ['Your car stood in the bus lane. Now it does not.', 'We have your car. It is behind Klut. Bring a waffle.', 'Somebody parked on a zebra crossing. It was you.'];
export class Tow {
  constructor() { this.t = 6; this.list = []; this.job = null; this.told = 0; }
  /** Is this vehicle in the way or beyond repair? Returns seconds until it may be fetched, or null. */
  wants(v, p) { if (v.removed || v.driver || v.rail || v.unit || v.persist || v.tc || v.parked || v === p.vehicle || v.K.boat || v.K.air || v.K.two || v.seats.some(Boolean) || hyp(v.vx, v.vz) > 0.3) return null; if (v.dead) return v.fire > 0 ? null : 25; if (v.hp < 250) return 40; const q = nearEdge(v.x, v.z, 8, busy, v.y); if (q && q.d < q.e.w / 2 - 0.4) return v === p.lastRide || v.owner === 'player' ? 240 : 55; return null; }
  update(dt, p) {
    if (this.job) this._run(this.job, dt, p); if ((this.t -= dt) > 0) return; this.t = 2; if (!G.vehicles || G.ai?.quiet) return; for (const v of G.vehicles.list) { const w = this.wants(v, p); if (w === null) { v.towT = 0; continue; } v.towT = (v.towT || 0) + 2; if (v.towT < w || this.job) continue; const d = hyp(v.x - p.x, v.z - p.z); if (d > 45 && G.ai.crowd.hidden(v.x, v.y, v.z, 90)) { this._gone(v, p); return; } if (d < 130 && !(G.wanted?.level > 0) && this._send(v)) return; }
  }
  _gone(v, p) { if (v === p.lastRide || v.owner === 'player') { if (G.time - this.told > 300) { this.told = G.time; G.phone?.message?.('Klut Bil og Båt', ASK[Math.floor(Math.random() * ASK.length)]); } } G.vehicles.remove(v); }
  /** A lorry in the normal traffic that stops beside the wreck. */
  _send(v) {
    const T = G.ai.traffic, q = nearEdge(v.x, v.z, 12, busy, v.y); if (!T?.launch || !q || q.e.len < 30) return false; for (const d of q.e.one ? [q.e.one] : [q.side >= 0 ? 1 : -1, q.side >= 0 ? -1 : 1]) { const a = arc(q.e, d), l = lane(a, 0), u = (d > 0 ? q.s : q.e.len - q.s) - a.t0, stop = u - 9; if (stop < 6 || stop > l.L - 2) continue; let start = a, t = Math.max(3, stop - 90); at(lane(start, 0), t, _p); if (!G.ai.crowd.hidden(_p.x, _p.y, _p.z, 120)) { t = 3; at(lane(start, 0), t, _p); if (!G.ai.crowd.hidden(_p.x, _p.y, _p.z, 120)) continue; } if (stop - t < 8 || !T.sim.free(start, 0, t, 16)) continue; const c = T.launch('truck', 'truck', start, 0, t); if (!c) return false; const J = this.job = { c, v, st: 'come', t: 0 }; c.v.color !== 0xe0a21b && c.v.setColor?.(0xe0a21b); c.m.halt = { arc: a, t: stop, time: 7, done: () => { J.st = 'haul'; J.t = 0; } }; return true; } return false;
  }
  _run(J, dt, p) {
    const { c, v } = J; J.t += dt; if (v.removed || c.v.removed || c.st !== 'rail' || v.driver || v.persist) { this._end(J); return; } if (J.st === 'come') { if (c.m.dwell > 0.4) { c.v.alarm = 0; c.v.turnT = 0.3; c.v.turnS = Math.sin(G.time * 5) > 0 ? 1 : -1; if (!J.hook) { J.hook = true; G.audio?.play('kneel_fix', { x: v.x, y: v.y, z: v.z }); if (c.npc) c.npc.say?.('Is this yours? Never mind. It is mine now.'); } } if (J.t > 60) this._end(J); return; }
    // on the rope: the wreck rolls behind the lorry, nose first
    const w = c.v, s = Math.sin(w.yaw), k = Math.cos(w.yaw), hx = w.x - s * (w.hl + 0.9), hz = w.z - k * (w.hl + 0.9), L = v.hl + 0.4; let dx = hx - v.x, dz = hz - v.z; const d = hyp(dx, dz) || 1; if (d > L && d < L + 14) { dx /= d; dz /= d; const pull = Math.min(d - L, (d > L + 0.6 ? 2.4 : 40) * dt + w.speed * dt), x = v.x + dx * pull, z = v.z + dz * pull; v.wake(); v.persist = false; v.x = x; v.z = z; const want = Math.atan2(dx, dz); let e = want - v.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); v.yaw += e * Math.min(1, dt * (0.6 + w.speed * 0.5)); v.vx = v.vz = 0; } const far = hyp(v.x - p.x, v.z - p.z); if ((far > 60 && G.ai.crowd.hidden(v.x, v.y, v.z, 110)) || far > 170) { this._gone(v, p); this._end(J); } else if (J.t > 90 || d > L + 14) this._end(J);
  }
  _end(J) { if (J.c.m) J.c.m.halt = null; this.job = null; J.v.towT = 0; }
}
