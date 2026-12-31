// What happens around the player inside the school: furniture you bump into in the rooms nearby, seats, the lift, drinks, the clocks.
import { G } from '../../core/G.js';
import * as THREE from 'three';
import * as P from './kkg-plan.js';
import { box } from './kkg-solid.js';
import { KS } from './kkg-mat.js';
import { Proto } from './kkg-proto.js';

const { toLocal, toWorld, Y1, ROT } = P;
export class Life {
  constructor(school) {
    this.s = school; this.t = 0; this.near = new Set(); this.acts = []; const I = (o) => { const [x, z] = toWorld(o.u, o.v); this.acts.push(G.interact.add({ r: 1.4, key: 'use', ...o, x, z, y: Y1 + (o.y || 0) })); };
    /** One offer that moves along to the free seat nearest to the player. */
    this.seat = { x: 0, y: -99, z: 0, r: 1.0, h: 1, key: 'use', prio: -0.3, label: 'Sit down', when: (p) => !!this.seatAt && p.mode === 'foot', act: (p) => p.sit(this.seatAt) }; this.acts.push(G.interact.add(this.seat));
    const lift = P.byId['kkg-lift0']; for (const L of [0, 1]) for (const [v, inn] of [[-25.2, 0], [lift.cv, 1]]) I({ u: inn ? lift.cu : -16.15, v, y: L * P.STOREY, h: 1.2, label: inn ? (L ? 'Go down to the 1st floor' : 'Go up to the 2nd floor') : 'Take the lift', act: (p) => this._lift(p, L, 1 - L) });
    for (const r of P.rooms) { for (const w of r._spot?.vending || []) I({ u: w.u, v: w.v, y: w.y, r: 1.1, label: 'Buy a drink for 25 kr', act: (p) => { if (G.economy?.spend?.(25, 'Drink') !== false) { p.drink?.('soda'); G.audio?.play?.('ui_buy', { vol: 0.4 }); } } }); for (const w of r._spot?.water || []) I({ u: w.u, v: w.v, y: w.y, r: 1.0, label: 'Drink water', act: (p) => p.drink?.('water') }); }
    I({ u: -17.3, v: -4.4, r: 1.5, label: 'Buy lunch for 42 kr', when: () => G.tod > 7.5 && G.tod < 14.2, act: (p) => { if (G.economy?.spend?.(42, 'Lunch') !== false) p.eat?.(35); } });
    // hands of the clocks
    const c = school.fit.clocks || []; const p = new Proto(); p.set(KS.PLAIN, 0x141517, 0.5).box(0, -0.02, 0, 0.012, 1, 0.004, 0); const g = p.build(); g.setAttribute('iK', new THREE.InstancedBufferAttribute(new Uint8Array(c.length * 8).fill(255), 4, true)); this.hands = new THREE.InstancedMesh(g, school.fit.M.inst, Math.max(1, c.length * 2)); this.hands.frustumCulled = false; this.hands.name = 'kkg clocks'; this.clocks = c; this.min = -1; school.fit.group.add(this.hands);
  }
  _lift(p, from, to) { if (this.busy) return; this.busy = true; const go = async () => { await G.fade?.(1, 0.4); const r = P.byId['kkg-lift' + to], [x, z] = toWorld(r.cu, -25.1); p.place(x, Y1 + to * P.STOREY, z, ROT); await G.fade?.(0, 0.5); this.busy = false; }; go(); void from; }
  _hands() { const h = G.tod ?? 12, m = Math.floor(h * 60); if (m === this.min) return; this.min = m; const M = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(); this.clocks.forEach(([r, side, c, y], i) => { const o = 0.045, u = side === 'w' ? r.u0 + o : side === 'e' ? r.u1 - o : c, v = side === 'n' ? r.v0 + o : side === 's' ? r.v1 - o : c, yaw = { w: Math.PI / 2, e: -Math.PI / 2, n: 0, s: Math.PI }[side]; [[h / 12, 0.075], [h, 0.115]].forEach(([t, l], k) => { M.makeRotationY(yaw).setPosition(u, y, v); R.makeRotationZ(-t * Math.PI * 2); S.makeScale(k ? 1 : 1.5, l, 1); this.hands.setMatrixAt(i * 2 + k, M.multiply(R).multiply(S)); }); }); this.hands.instanceMatrix.needsUpdate = true; }
  update(dt) {
    if ((this.t -= dt) > 0 || !G.player) return; this.t = 0.2; this._hands(); const p = G.player, [u, v] = toLocal(p.x, p.z), y = p.y - Y1, on = this.s.on;
    // solid furniture of the rooms within reach
    for (const r of P.rooms) { if (!r._sol) continue; const d = Math.hypot(Math.max(r.u0 - u, 0, u - r.u1), Math.max(r.v0 - v, 0, v - r.v1)), n = on && d < 3.5 && y > r.y - 2.5 && y < r.y + r.h; if (n && !this.near.has(r)) { this.near.add(r); r._col = r._sol.map(([a, b, c, e, y0, y1]) => box(a, c, y0, y1, b, e, { thin: y1 - y0 < 1.3, tag: 'prop' })); } else if (!on || (!n && d > 6) || y < r.y - 3 || y > r.y + r.h + 0.6) this._drop(r); }
    // the seat nearest to the player
    this.seatAt = null; this.seat.y = -99; if (p.mode !== 'foot') return; const room = P.roomAt(u, v, y + 0.4); if (!room?._seat) return; let b = null, bd = 1.0; for (const s of room._seat) { const d = Math.hypot(s.u - u, s.v - v); if (d < bd && Math.abs(s.y - y) < 0.7) { bd = d; b = s; } } if (!b) return; const [x, z] = toWorld(b.u, b.v); let free = true; G.physics.actorsNear(x, z, 0.1, (a) => { if (a.ref !== p) free = false; }); if (!free) return; const q = this._q || (this._q = {}); q.x = x; q.z = z; q.y = Y1 + b.y; q.rot = b.yaw + ROT; q.kind = b.kind; q.h = b.h; const [ox, oz] = toWorld(u, v); q.outX = ox; q.outZ = oz; this.seatAt = q; this.seat.x = x; this.seat.z = z; this.seat.y = q.y;
  }
  _drop(r) { if (!this.near.delete(r)) return; for (const c of r._col) G.physics.remove(c); r._col = null; }
  free() { for (const r of [...this.near]) this._drop(r); for (const a of this.acts) G.interact.remove(a); this.hands.geometry.dispose(); this.hands.dispose(); }
}
