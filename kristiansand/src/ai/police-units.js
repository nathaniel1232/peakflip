// What every officer does, frame by frame: drive, get out, walk, search, hold back at a school, fly with the light, go home.
import { G } from '../core/G.js';
import { damp } from '../core/math.js';
import { nearEdge, wide } from './traffic-net.js';
import { again, arm, wheels } from './police-force.js';
import { say } from './police-talk.js';

const R = Math.random, hyp = Math.hypot, abs = Math.abs;
export const dark = () => { const h = G.tod; return h < 5 || h > 21.5 ? 1 : h < 6.5 ? (6.5 - h) / 1.5 : h > 20 ? (h - 20) / 1.5 : 0; };
/** Nobody shoots at or from a place near a school, a church or the pitch. */
const holy = (a, b) => !!(G.safe?.near?.(a.x, a.z, 25) || G.safe?.near?.(b.x, b.z, 25));

export function tick(P, dt) { for (const u of P.units) { const n = u.npc; if (!n || n.removed) continue; if (!u.leaving) unit(P, u, n, dt); n.update(dt); if (u.v && !u.v.removed && u.kind !== 'mate') { u.v.siren = !!P.level && !u.leaving; if (dark() > 0.3) u.v.lightsOn = true; } } }
/** Not yet where they are to look: lights on and go. */
const far = (P, v) => hyp(P.search.x - v.x, P.search.z - v.z) > Math.max(70, P.search.r);
function unit(P, u, n, dt) {
  const p = G.player; u.t += dt; if (!P.level) return; if (u.kind === 'heli') return fly(P, u, n, dt, p); if (!n.able) return; const chase = P.state === 'chase', d = n.distTo(p), v = u.v, inCar = p.mode === 'ride' && p.vehicle, pv = p.vehicle;
  // weapons: batons first, pistols late, none of it near children
  u.wt = (u.wt || 0) - dt; if (u.wt <= 0) { u.wt = 0.5; const want = P.calm ? null : u.gun ? 'pistol' : arm(P); if (n.weaponId !== want && (n.weaponId === 'pistol' || want === 'pistol' || !want || !n.weaponId)) { n.weaponId = want; n.take?.(want ? G.weaponsTable?.[want]?.item || want : null); } }
  if (chase && !(u.yell > G.time) && d < 40 && R() < dt * 0.3) { u.yell = G.time + 9; say(n, P.calm ? 'safe' : u.kind === 'boat' ? 'boat' : u.gun ? 'armed' : inCar && pv.speed < 3 && d < 14 ? 'car' : d < 14 && P.level <= 2 ? 'stop' : 'chase'); if (R() < 0.3) G.audio?.play('whistle', n._at?.() || n); }
  if (n.mode === 'ride') {
    if (!v || v.removed) return; if (n.act && n.act.k !== 'drive') { G.ai.release(n); n._calm(); n.act = null; } /* angry, but at the wheel: nobody boxes from a driver's seat */ if (u.kind === 'mate') { if (v.dead || v.driver === null || (abs(v.speed) < 1.5 && chase && d < 20 && (!inCar || pv.speed < 2.5) && !v.K.boat)) G.vehicles.exit(n); return; } if (u.kind === 'boat') { if (n.job?.k !== 'drive') wheels(P, u); n.job.style = far(P, v) || chase ? 'chase' : 'calm'; n.job.stop = 5; return; }
    const j = n.job; if (j?.k !== 'drive') { wheels(P, u); return; } j.style = chase || far(P, v) ? 'chase' : 'calm'; j.stop = 8; const lost = j.pilot?.lost || 0; if (lost > 5 && d > 55 && G.ai.crowd.hidden(v.x, v.y, v.z, 130)) { if (again(P, u, p)) return; } if (v.dead || v.hp < 180 || lost > 16) { G.vehicles.exit(n); u.lame = true; return; }
    if (chase && !inCar && d < 17 && abs(v.speed) < 4 && p.speed < 6.5) { v.in.throttle = 0; v.in.brake = 1; G.vehicles.exit(n); } else if (chase && inCar && pv.speed < 1 && d < 9 && abs(v.speed) < 1) { u.near = (u.near || 0) + dt; if (u.near > 1.2) { u.near = 0; v.in.throttle = 0; v.in.hand = 1; G.vehicles.exit(n); } } else u.near = 0; return;
  }
  if (n.mode === 'scene') return; if (u.kind === 'block' || u.kind === 'guard') { if (!(chase && d < 24)) { if (n.act?.k === 'attack') { G.ai.release(n); n._calm(); } const q = u.post; if (q && !n.job) { if (hyp(q.x - n.x, q.z - n.z) > 1.5) n.goTo(q.x, q.z, { r: 0.6, yaw: q.yaw }); else n.job = { k: 'stand', t: 0, yaw: q.yaw, T: 1e9, clips: ['idle_look', 'idle_look'], gap: 6 }; } return; } }
  // back to the car when the chase drives away
  const w = u.kind === 'mate' ? u.with?.v : v; if (w && !w.dead && !w.removed && !u.lame && n.mode === 'foot' && w.driver !== p && !w.K.boat && (d > 34 || (inCar && pv.speed > 5)) && n.distTo(w) < 45) { const seat = u.kind === 'mate' ? w.seats.findIndex((s, i) => i > 0 && !s) : w.driver ? -1 : 0; if (seat >= 0) { if (n.act?.k === 'attack') { G.ai.release(n); n._calm(); } n.act = null; if (n.distTo(w) > 3) { if (n.job?.k !== 'goto' || n.job.t > 5) n.goTo(w.x, w.z, { run: 2, r: 2.4 }); } else if (!G.vehicles.board?.seq?.has(n)) { n.job = null; G.vehicles.enter(n, w, seat); } return; } }
  if (G.vehicles.board?.seq?.has(n)) return;
  if (chase) {
    const still = p.speed < 0.7 && !p.striking && G.time - (p.lastSwing || -9) > 2.4, soft = P.calm || p.surrendered || (P.level <= 2 && !P.rough) || (P.level <= 3 && still && d < 5);
    if (soft) { if (n.act?.k === 'attack') { G.ai.release(n); n._calm(); } n.act = null; if (!n.job?.cop) n.job = { k: 'script', t: 0, cop: true, fn: up }; return; } // no blows: walk up and take the arm
    if (n.job) n._finish(false); if (n.act?.k !== 'attack') { n.act = null; P._aggro(n); } if (n.act) { n.act.brave = true; if (inCar && pv.speed < 1.5 && d < 3.4) n.act.cd = Math.max(n.act.cd || 0, 0.6); if (n.weaponId === 'pistol' && holy(p, n)) { n.weaponId = null; n.take?.(null); } }
    if (d > 170 && !v && G.ai.crowd.hidden(n.x, n.y, n.z, 150)) u.leaving = true;
  } else { if (n.act?.k === 'attack') { G.ai.release(n); n._calm(); } if (n.job?.cop) n.job = null; const g = P.goal(u), dg = hyp(g.x - n.x, g.z - n.z); if (dg > 4 && (!n.job || n.job.k !== 'goto')) n.goTo(g.x, g.z, { run: 1, r: 2.5 }); }
}
/** Up to the player without a blow. In a car: up to the driver's door. */
function up(n, dt) { const p = G.player, v = p.vehicle; let x = p.x, z = p.z; if (v && !v.K.two && !v.K.boat) { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), q = (n.x - v.x) * c - (n.z - v.z) * s >= 0 ? 1 : -1, w = v.hw + 0.7; x = v.x + c * w * q + s * 0.3; z = v.z - s * w * q + c * 0.3; } const d = hyp(x - n.x, z - n.z); if (d > (v ? 0.5 : 1.25)) n.step(x, z, d > 3.4 ? 2 : 1, dt); else n.foot.in.face = Math.atan2(p.x - n.x, p.z - n.z); return false; }
/** The helicopter: circles, holds its light on what it sees, loses you under a roof, a bridge or in a tunnel. */
function fly(P, u, n, dt, p) {
  const v = u.v; if (!v || v.removed) return; const chase = P.state === 'chase', g = chase ? null : P.goal(u), vx = p.vehicle?.vx ?? p.vx, vz = p.vehicle?.vz ?? p.vz, gx = chase ? P.lastX + vx * 1.4 : g.x, gz = chase ? P.lastZ + vz * 1.4 : g.z, a = G.time * 0.11 + n.id, r = 28 + Math.min(24, hyp(vx, vz)), tx = gx + Math.sin(a) * r, tz = gz + Math.cos(a) * r, W = G.world; if ((u.ht = (u.ht || 0) - dt) <= 0) { u.ht = 0.4; u.hy = Math.max(W.topAt(tx, tz), W.topAt(gx, gz), W.topAt((v.x + gx) / 2, (v.z + gz) / 2), W.topAt(v.x, v.z)); } v.autopilot = { x: tx, y: u.hy + 36, z: tz, face: Math.atan2(gx - v.x, gz - v.z) }; n.x = v.x; n.y = v.y; n.z = v.z; n.yaw = v.yaw; if (v.dead) { u.leaving = true; return; }
  const on = dark() > 0.25 || (G.weather?.v?.rain || 0) > 0.6 || (G.weather?.v?.fog || 0) > 0.5; if (on && G.lights) { const sx = u.sx = damp(u.sx ?? gx, P.seen ? p.x : gx + Math.sin(G.time * 0.7) * 9, 2.2, dt), sz = u.sz = damp(u.sz ?? gz, P.seen ? p.z : gz + Math.cos(G.time * 0.55) * 9, 2.2, dt), sy = W.topAt(sx, sz), dx = sx - v.x, dy = sy - v.y, dz = sz - v.z, l = hyp(dx, dy, dz) || 1, q = { x: v.x, y: v.y - 0.8, z: v.z, color: 0xe8f0ff, intensity: 9000, range: 130, priority: 9, spot: { dx: dx / l, dy: dy / l, dz: dz / l, angle: 0.13, penumbra: 0.4 } }; if (!u.light) u.light = G.lights.request(q); else u.light.set(q); v.beam = { x: sx, y: sy, z: sz }; } else if (u.light) { u.light.free(); u.light = null; v.beam = null; }
  if (P.level >= 6 && chase && P.seen && !P.calm && !holy(p, p)) { u.cd = (u.cd ?? 5) - dt; if (u.cd <= 0) { u.cd = 2.2 + R() * 2.6; const w = G.weaponsTable?.pistol; if (w) { const x = p.x - v.x, y = p.y + 2 - v.y, z = p.z - v.z, l = hyp(x, y, z); G.combat?.fire(n, w, v.x, v.y - 1, v.z, x / l, y / l, z / l, 0.06 + p.speed * 0.003); } } }
}
/** The chase is over: calm people walk and drive away until nobody looks. */
export function leave(P, u, dt, i) {
  const n = u.npc, p = G.player; if (!n) { P._drop(i); return; } u.gone = (u.gone || 0) + dt; if (u.light) { u.light.free(); u.light = null; if (u.v) u.v.beam = null; } if (n.act?.k === 'attack') n._calm(); const d = n.distTo(p); if (u.kind === 'heli' && u.v && !u.v.removed) { u.v.autopilot = { x: u.v.x + 200, y: u.v.y + 30, z: u.v.z - 200, face: 2 }; if (d > 380 || u.gone > 25) P._drop(i); return; } if (u.kind === 'mate' && u.with && P.units.includes(u.with) && n.mode === 'ride') return; if ((d > 45 && G.ai.crowd.hidden(n.x, n.y, n.z, 170)) || u.gone > 90 || d > 330) { P._drop(i); return; }
  if (!n.able) return; if (n.mode === 'ride' && n.job?.k === 'drive') { n.job.style = 'calm'; n.job.target = null; if (u.v) { u.v.siren = false; } } else if (n.mode === 'foot') { const v = u.v; if (u.kind !== 'mate' && v && !v.dead && !v.removed && !v.driver && !u.lame && n.distTo(v) < 40) { if (n.distTo(v) > 3) { if (n.job?.k !== 'goto') n.goTo(v.x, v.z, { r: 2.4 }); } else if (!G.vehicles.board?.seq?.has(n)) { n.job = null; G.vehicles.enter(n, v, 0); } } else if (!n.job) { const r = nearEdge(n.x + (n.x - p.x), n.z + (n.z - p.z), 90, wide), a = Math.atan2(n.x - p.x, n.z - p.z) + (R() - 0.5); if (r) n.goTo(n.x + Math.sin(a) * 50, n.z + Math.cos(a) * 50, { run: 0, r: 3 }); else n.goTo(n.x + Math.sin(a) * 30, n.z + Math.cos(a) * 30, { run: 0, r: 3 }); } else if (n.job.k === 'drive' && n.vehicle !== n.job.vehicle) n.job = null; }
}
