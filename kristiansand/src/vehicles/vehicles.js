// All vehicles of the game. spawn, remove, nearest, enter, exit; update() moves them, carries people, draws, lights and cleans up.
import { POLY } from '../render/look.js';
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { clamp, lerp, sat } from '../core/math.js';
import { KINDS, FIRMS, nearestKind } from './kinds.js';
import { Fleet, WIDE, put } from './fleet.js';
import { buildModels } from './models.js';
import { paint } from './decals.js';
import { Vehicle } from './vehicle.js';
import { Board } from './board.js';
import { stand, setAt, publish, rotOf, setWet } from './drive.js';
import { sea } from './float.js';
import { skidTime } from './skids.js';
import { pair } from './crash.js';
import { pose } from './pose.js';
import './loader.js';
import './heli.js';

const hyp = Math.hypot;
export class Vehicles {
  constructor(scene) { this.scene = scene; this.list = []; this.kinds = KINDS; this.firms = FIRMS; this.fleet = new Fleet(scene); this.board = new Board(this); this.rows = []; this.t = 0; this.item = null; this.near = null; this.lights = {}; this.stats = { awake: 0, lod: [0, 0, 0, 0] }; }
  /** Builds the models. Takes a second or two, so call it behind the loading screen. */
  async build(step = null, only = null) { const t = performance.now(); this.fleet.load(await buildModels(only, step), paint(THREE, G.renderer)); this.buildMs = performance.now() - t; this.fleet.list = this.list; this._prompt(); return this; }

  /**
   * kind = key of KINDS. o = { color, locked, owner, parked, plate, firm, y (height hint), air (metres above the ground), dirt }.
   * An unknown kind becomes the nearest one there is. Returns the vehicle, or null when there is no room for another one.
   */
  spawn(kind, x, z, yaw = 0, o = {}) {
    kind = KINDS[kind] ? kind : nearestKind(String(kind)); const K = KINDS[kind]; let row = this.fleet.take(); if (row < 0) { const old = [...this.list].filter((v) => !v.persist && !v.driver && !v.people.length && v.camD > 60).sort((a, b) => b.camD - a.camD)[0]; if (!old) return null; this.remove(old); row = this.fleet.take(); } const v = new Vehicle(this, kind, K, o); v.row = row; v.model = this.fleet.models[kind]; const w = G.world; stand(v, w, x, z, yaw, o.y ?? null, o.air || 0); if (o.air) { setAt(v, x, w.topAt(x, z) + o.air, z); publish(v); if (K.air) v.rotor = 1; v.engineOn = true; } else publish(v); const c = G.camera?.position; v.camD = c ? hyp(x - c.x, v.y - c.y, z - c.z) : 0; this.list.push(v); v.report(); if (v.parked) { v.still = 1; v.sleep(); } this._write(v); return v;
  }
  remove(v) { if (!v || v.removed) return; for (const p of v.people) { if (p.vehicle === v) { if (p.removed) p.vehicle = null; else this.board.leave(p, true); } } v.removed = true; v.hush(); if (v.box) { G.physics?.remove(v.box); v.box = null; } G.physics?.dropActor(v.actor); this.fleet.give(v.row); const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1); for (const k in v.lights || {}) v.lights[k]?.free?.(); v.lights = null; if (this.near === v) this.near = null; }
  /** Nearest vehicle to a point for which filter(v) is true. */
  nearest(x, z, r = 8, filter = null) { let best = null, bd = r; for (const v of this.list) { const d = hyp(v.x - x, v.z - z); if (d < bd && !v.removed && (!filter || filter(v))) { bd = d; best = v; } } return best; }
  /** Walks to the door, opens it, pulls out whoever sits there, sits down. seat 0 = driver. instant: at once. */
  enter(person, v, seat = 0, o = {}) { return this.board.enter(person, v, seat, o); }
  /** Out of the vehicle, at speed as a jump. Returns the vehicle. */
  exit(person, o = {}) { return this.board.exit(person, o); }

  update(dt) {
    if (!this.fleet.opaque || dt <= 0) return; this.t += dt; setWet(G.weather?.wet || 0); if (!sea.wave && G.water?.heightAt) sea.wave = (x, z) => G.water.heightAt(x, z); skidTime(); const L = this.list, world = G.world, cam = G.camera, c = cam.position, P = G.player, zoom = Math.tan(cam.fov * 0.00873) / 0.554; let awake = 0; for (let i = L.length - 1; i >= 0; i--) { const v = L[i]; if (!v.awake && (v.vx || v.vz || v.in.throttle)) v.wake(); if (v.awake) { awake++; v.tick(dt, world); } else if (typeof v.K.idle === 'function' && v.camD < 160 && v.K.idle(v, dt)) { v.dirty = true; if (v.crew) v.carry(dt); } } this.stats.awake = awake;
    for (let i = 0; i < L.length; i++) { const v = L[i]; if (!v.awake || (v.K.air && v.high > 6)) continue; for (let j = 0; j < L.length; j++) { const u = L[j]; if (u === v || (u.awake && j < i) || (u.K.air && u.high > 6)) continue; pair(v, u); } }
    this.board.update(dt); for (const v of L) { v.camD = hyp(v.x - c.x, v.y + 0.8 - c.y, v.z - c.z) * zoom; if (v.awake || v.crew) v.carry(dt); } L.sort(near); let n0 = 0, n1 = 0; const S = this.stats.lod; S[0] = S[1] = S[2] = S[3] = 0; const rows = this.rows; rows.length = 0;
    // near model: your own and one more, about 45 thousand triangles each. Across the street: eight with 10 thousand. Down the road 2.8 thousand, beyond that 540.
    for (let i = 0; i < L.length; i++) { const v = L[i], r = v.reach * 0.6, a = v.lod, d = v.camD - r; let l = POLY ? (d < (a <= 1 ? 11 : 9) && n1 < 3 ? 1 : d < (a <= 2 ? 46 : 41) ? 2 : 3) : d < (a === 0 ? 9 : 7.5) && n0 < 2 ? 0 : d < (a <= 1 ? 34 : 30) && n1 < 8 ? 1 : d < (a <= 2 ? 98 : 90) ? 2 : 3;
      if (POLY && v.driver?.isPlayer) l = Math.min(l, 1); if ((!POLY && v.driver?.isPlayer) || (l === 1 && d < (POLY ? 9 : 22) && v.door[0] + v.door[1] + v.hood + v.trunk > 0.01 && n0 < (POLY ? 1 : 3))) l = 0; if (this.forceLod !== undefined) l = this.forceLod; if (l === 0) n0++; else if (l === 1) n1++; if (l !== a) { v.lod = l; v.dirty = true; } S[l]++; v.hidden = v.camD > 1300; v.after(dt); v.sound(i); if (v.dirty && !v.hidden) { this._write(v); rows.push(v.row); } }
    this._loose(); this.fleet.upload(rows); this._offer(P); this._lamps(P); if ((this.tidyT = (this.tidyT || 0) + dt) > 1) { this.tidyT = 0; this._tidy(P); }
    const pv = P?.vehicle; if (G.pipeline) { if (pv) { G.pipeline.focusR = 2.8 * pv.size + 1; this._focus = true; } else if (this._focus) { G.pipeline.focusR = 1.4; this._focus = false; } }
  }
  _write(v) { v.dirty = false; pose(v, this.fleet.data); }

  // ---- what F does -----------------------------------------------------------------------------------------------------------------------------
  _prompt() { if (!G.interact) return; this.item = G.interact.add({ x: 0, y: -999, z: 0, r: 2.9, h: 2.6, key: 'ride', prio: 0, when: (p) => !!this.near && !p.vehicle && !this.board.seq.has(p), label: (p) => this._label(p), act: (p) => this.enter(p, this.near, 0) }); }
  _label(p) { const v = this.near; if (!v) return ''; const d = v.driver; if (d && d !== p.friend) return v.K.enter === 'mount' ? 'Pull the rider off' : `Take the ${v.K.boat ? 'boat' : v.K.gates ? 'bus' : v.K.big ? 'truck' : 'car'}`; if (v.locked && v.owner !== 'player') return 'Break the lock'; return v.K.enter === 'mount' ? 'Get on' : v.K.boat ? 'Step aboard' : v.K.enter === 'climb' ? 'Climb in' : v.K.gates ? 'Take the bus' : 'Get in'; }
  _offer(p) { const it = this.item; if (!it) return; this.near = null; it.y = -999; if (!p || p.vehicle || p.mode !== 'foot' && p.mode !== 'ski') return; let best = 3; for (const v of this.list) { if (v.camD > 40 && hyp(v.x - p.x, v.z - p.z) > 12) continue; const dx = v.x - p.x, dz = v.z - p.z; if (dx * dx + dz * dz > (v.reach + 3) ** 2 || v.dead || v.flood > 0.5 || hyp(v.vx, v.vz) > 4.5 || v.seats[0]?.isPlayer) continue; for (let i = 0; i < Math.min(2, v.seats.length); i++) { if (i && v.K.enter !== 'car') break; const s = this.board.spot(v, i, v.K.enter !== 'car' && !v.K.gates && !v.K.doors ? ((p.x - v.x) * Math.cos(v.yaw) - (p.z - v.z) * Math.sin(v.yaw) > 0 ? 1 : -1) : undefined, _s), d = hyp(s.x - p.x, s.z - p.z) + i * 0.4; if (d < best) { best = d; this.near = v; it.x = lerp(s.x, v.x, 0.25); it.y = p.y; it.z = lerp(s.z, v.z, 0.25); } } } }

  // ---- light: one real lamp for the player's vehicle, one for the nearest other one, blue light for the nearest police car ------------------------------
  _spot(key, v, prio, dark) {
    const Q = G.lights, L = this.lights, ok = v && !v.removed && v.lightsOn && !v.dead && !(v.broke & 1) && dark > 0.12; let h = L[key]; if (!ok || (h && h.v !== v)) { if (h) { h.q.free?.(); L[key] = h = null; } if (!ok) return; } // from above the bonnet, looking a little up and brightest in the middle of the cone: lights the road evenly from four metres on and burns nothing out
    const R = v.R, K = v.K, fly = K.air, tall = K.hgt > 2, z = fly ? 1.7 : K.heavy ? 1.6 : tall ? v.hl + v.off + 0.1 : v.hl - 1.9, y = K.heavy ? 3.1 : fly ? 0.35 : 2.2, up = K.heavy ? 0.12 : fly ? -0.5 : 0.16, o = key === 'own' ? _l : _l2; o.x = v.x + R[1] * y + R[2] * z; o.y = v.y + R[4] * y + R[5] * z; o.z = v.z + R[7] * y + R[8] * z; o.intensity = (fly ? 700 : 520) * dark; o.range = 85; o.color = K.old ? 0xffe2b8 : 0xf6f1e6; o.priority = prio; o.spot.dx = R[2] + R[1] * up; o.spot.dy = R[5] + R[4] * up; o.spot.dz = R[8] + R[7] * up; o.spot.angle = K.heavy ? 0.85 : fly ? 0.45 : 0.52; o.spot.penumbra = 1; if (!h) L[key] = { v, q: Q.request({ ...o }) }; else h.q.set?.(o);
  }
  _lamps(p) {
    const Q = G.lights, L = this.lights, dark = sat(U.uNight.value * 1.4 + (G.weather?.v?.rain || 0) * 0.3); if (!Q) return; const pv = p?.vehicle || null; let other = null, cop = null; if (dark > 0.1) for (const v of this.list) { if (v.camD > 90) break; if (!other && v !== pv && v.lightsOn && !v.dead) other = v; if (!cop && v.siren && !v.dead && !v.K.air) cop = v; } this._spot('own', pv, 6, dark); this._spot('other', other, 2, dark); const h = L.blue, o = _b; if (cop) { o.x = cop.x; o.y = cop.y + cop.K.hgt + 0.25; o.z = cop.z; o.intensity = 210 * (cop.lamp[6] + cop.lamp[7]) * dark; if (!h || h.v !== cop) { h?.q.free?.(); L.blue = { v: cop, q: Q.request({ ...o }) }; } else h.q.set?.(o); } else if (h) { h.q.free?.(); L.blue = null; }
  }

  // ---- order -----------------------------------------------------------------------------------------------------------------------------------
  /** Takes away what nobody will miss. */
  _tidy(p) { const cr = G.ai?.crowd; for (const v of [...this.list]) { if (v.sunk && v.sunkT > 12 && !v.persist && v.owner !== 'player' && (v.camD > 60 || v.y < (v.sea || 0) - 4)) { this.remove(v); continue; } if (v.persist || v.driver || v.people.length || v.unit || v.owner === 'player' || v === p?.lastRide) continue; if (v.parked && !v.dead) continue; const d = p ? hyp(v.x - p.x, v.z - p.z) : 0; if (d > (v.dead ? 70 : 170) && (v.camD > 420 || !cr?.hidden || cr.hidden(v.x, v.y + 1, v.z, 60))) this.remove(v); } }

  // ---- parts that came off ------------------------------------------------------------------------------------------------------------------------
  /** The part flies on its own for a while. It keeps the paint, dirt and dents it had. */
  loosePart(v, part) {
    const F = this.fleet, m = v.model, b = m?.box[part], P = G.physics; if (!b || !P?.addBody || v.camD > 150 || !(m.lod[1].po[part] || m.lod[0].po[part])) return; if (F.bits.length > 11) P.removeBody(F.bits[0].body), this._bitOff(F.bits[0]); const row = F.take(); if (row < 0) return; const n = WIDE * 4; this._write(v); F.data.copyWithin(row * n, v.row * n, (v.row + 1) * n); const K = v.K, wheel = part > 0 && part < 5 && v.type === 'car', o = wheel ? [(part & 1 ? 1 : -1) * K.track[part < 3 ? 0 : 1], K.R, K.axles[part < 3 ? 0 : 1]] : v.type === 'heli' && part === 1 ? [0, 2.95, 0] : [0, 0, 0], x = o[0] + b[0], y = o[1] + b[1], z = o[2] + b[2], w = v.world(x, y, z), l = hyp(x, z) || 1, R = v.R, k = 1.2 + Math.random() * 2, ux = (R[0] * x + R[2] * z) / l * k, uz = (R[6] * x + R[8] * z) / l * k, r = () => (Math.random() - 0.5) * 7;
    const bit = { model: m, row, part, c: b, r: hyp(b[3], b[4], b[5]) + 0.1, x: w.x, y: w.y, z: w.z, camD: v.camD, still: false, body: null }; bit.body = P.addBody({ x: w.x, y: w.y + 0.06, z: w.z, quat: v.q, hx: clamp(b[3], 0.05, 1.5), hy: clamp(b[4], 0.05, 0.6), hz: clamp(b[5], 0.05, 1.5), mass: wheel ? 22 : v.type === 'heli' ? 70 : 9, bounce: wheel ? 0.45 : 0.2, friction: 0.5, life: 26, vx: v.vx * 0.85 + ux, vy: v.vy + 1.5 + Math.random() * 1.8, vz: v.vz * 0.85 + uz, wx: r(), wy: r(), wz: r(), onHit: (s) => { if (bit.camD < 45) G.audio?.play('crash_small', { x: bit.x, y: bit.y, z: bit.z, vol: sat(s / 14), rate: 1.4 }); }, onEnd: () => this._bitOff(bit) }); F.bits.push(bit);
  }
  _bitOff(b) { const L = this.fleet.bits, i = L.indexOf(b); if (i < 0) return; L.splice(i, 1); this.fleet.give(b.row); }
  _loose() { const c = G.camera.position; for (const b of this.fleet.bits) { const q = b.body, p = b.c, R = _R; b.camD = hyp(q.x - c.x, q.y - c.y, q.z - c.z); if (q.asleep && b.still) continue; b.still = q.asleep; b.x = q.x; b.y = q.y; b.z = q.z; rotOf(q.q, R); put(this.fleet.data, b.row, b.part, R, q.x - R[0] * p[0] - R[1] * p[1] - R[2] * p[2], q.y - R[3] * p[0] - R[4] * p[1] - R[5] * p[2], q.z - R[6] * p[0] - R[7] * p[1] - R[8] * p[2]); this.rows.push(b.row); } }
  rotorOff(v) { this.loosePart(v, 1); v.off14 |= 2; }
}
const near = (a, b) => a.camD - b.camD, _s = {}, _l = { spot: {} }, _l2 = { spot: {} }, _b = { x: 0, y: 0, z: 0, color: 0x2f62ff, intensity: 0, range: 26, priority: 3 }, _R = new Float64Array(9);

