// Fighting for everyone: fists, kicks, tackles, whatever lies about, things that fly, and a few guns.
// Players and NPCs go through the same functions, so what you can do to them they can do to you.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { wrapAngle, sat } from '../core/math.js';
import { SURF } from '../world/heightfield.js';
import { THINGS } from './things.js';

/** t = contact, end = free to act again (both seconds, clip speed 1), reach in m, arc = half angle in rad. */
export const MOVES = {
  punch_l: { t: 0.15, end: 0.34, reach: 1.25, arc: 0.8, dmg: 9, force: 1.1, type: 'punch', snd: 'punch', cost: 5, y: 1.5 },
  punch_r: { t: 0.17, end: 0.4, reach: 1.3, arc: 0.8, dmg: 12, force: 1.5, type: 'punch', snd: 'punch', cost: 6, y: 1.5 },
  headbutt: { t: 0.22, end: 0.6, reach: 1.1, arc: 0.6, dmg: 20, force: 2.4, type: 'punch', snd: 'punch', cost: 12, y: 1.6 },
  kick: { t: 0.26, end: 0.62, reach: 1.55, arc: 0.65, dmg: 16, force: 3.6, type: 'kick', snd: 'kick', cost: 11, y: 1.0 },
  punch_heavy: { t: 0.34, end: 0.78, reach: 1.4, arc: 0.75, dmg: 26, force: 4.8, type: 'punch', snd: 'kick', cost: 20, y: 1.55, knock: true },
  shove: { t: 0.18, end: 0.5, reach: 1.25, arc: 0.9, dmg: 2, force: 5, type: 'punch', snd: 'thud', cost: 8, y: 1.3 },
  swing_club: { t: 0.24, end: 0.6, reach: 1.75, arc: 1.0, dmg: 24, force: 3.4, type: 'club', snd: 'punch', cost: 10, y: 1.5 },
  swing_two: { t: 0.36, end: 0.85, reach: 2.0, arc: 1.2, dmg: 32, force: 5, type: 'club', snd: 'kick', cost: 16, y: 1.4, knock: true },
};
const club = (name, slot, item, scale, o = {}) => ({ name, slot, melee: true, item, combo: ['swing_club', 'swing_club'], heavy: 'swing_two', scale, thing: THINGS[item] ? item : null, thrownToo: true, ...o });
/** item: what the hand shows. pose: whose way of aiming it borrows. thing: a loose object of things.js. */
export const WEAPONS = {
  fists: { name: 'Bare hands', slot: 1, melee: true, combo: ['punch_l', 'punch_r', 'punch_l', 'kick'], heavy: 'punch_heavy' },
  snowball: { name: 'Bag of shrimps', slot: 2, thrown: true, item: 'shrimps', pose: 'snowball', thing: 'shrimps', speed: 21, dmg: 6, clip: 'throw_snow', rate: 0.6 },
  oar: club('Oar', 3, 'oar', 1.15, { combo: ['swing_two', 'swing_two'], reach: 0.55 }),
  rod: club('Fishing rod', 3, 'rod', 0.4, { reach: 0.6 }),
  umbrella: club('Umbrella', 3, 'umbrella', 0.6),
  pan: club('Frying pan', 3, 'pan', 1.2),
  wrench: club('Pipe wrench', 3, 'wrench', 1.25, { thrownToo: false }),
  baton: club('Baton', 3, 'baton', 1, { thrownToo: false }),
  bottle: club('Bottle', 4, 'bottle', 1.5, { combo: ['swing_club'], breaks: true, pose: 'champagne' }),
  chair: club('Folding chair', 4, 'chair', 1.35, { combo: ['swing_two'] }),
  pistol: { name: 'Pistol', slot: 5, gun: true, item: 'pistol', dmg: 30, rate: 0.17, mag: 12, spread: 0.012, range: 140, snd: 'pistol', kick: 0.028, reload: 1.4, hide: true },
  flare: { name: 'Flare gun', slot: 6, gun: true, item: 'flare_gun', dmg: 38, rate: 0.9, mag: 1, spread: 0.01, range: 90, snd: 'flare', kick: 0.04, reload: 1.3, projectile: 'flare', hide: true },
  shotgun: { name: 'Shotgun', slot: 7, gun: true, item: 'shotgun', dmg: 13, pellets: 8, rate: 0.85, mag: 5, spread: 0.055, range: 45, snd: 'shotgun', kick: 0.07, reload: 2.2, two: true },
  rifle: { name: 'Hunting rifle', slot: 7, gun: true, item: 'shotgun', thing: 'rifle', dmg: 62, rate: 1.15, mag: 4, spread: 0.0025, range: 320, snd: 'rifle', kick: 0.06, reload: 2.4, two: true, scoped: true },
};

const NOT = new Set(['pupil', 'child', 'kid', 'footballer', 'teacher']);
/** Nobody under 20, no pupil and nobody on school, church or football ground is ever hurt, whoever tries. */
export function spared(o, by = null) { if (!o) return true; if (o.spared || NOT.has(o.role) || (typeof o.age === 'number' && o.age > 1 && o.age < 20) || o.child) return true; const s = G.safe; if (typeof s !== 'function') return false; return !!s(o.x, o.z) || !!(by && s(by.x, by.z)); }

const D = new THREE.Vector3(), O = new THREE.Vector3(), M = new THREE.Matrix4(), BE = new THREE.Euler();
const DUST = { [SURF.GRASS]: 0x5d5238, [SURF.FOREST]: 0x4d4230, [SURF.SAND]: 0xc4ad82, [SURF.WOOD]: 0x8d6f4c, [SURF.TURF]: 0x33413a };
export class Combat {
  constructor(scene) {
    this.jobs = []; this.shots = []; this.scene = scene; const im = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; scene.add(q); return q; };
    const bag = new THREE.CylinderGeometry(0.05, 0.035, 0.13, 8); this.balls = im(bag, new THREE.MeshStandardMaterial({ color: 0xd9d2bf, roughness: 0.9 }), 24); this.flares = im(new THREE.IcosahedronGeometry(0.05, 1), new THREE.MeshStandardMaterial({ color: 0x220300, emissive: 0xff3a12, emissiveIntensity: 60 }), 6); this.packs = im(new THREE.BoxGeometry(0.21, 0.11, 0.29), new THREE.MeshStandardMaterial({ color: 0xcfcabd, roughness: 0.95 }), 12); this.packs.castShadow = true;
  }
  /** Contact time from the animation when it is known, so sound and picture meet. */
  _time(move) { const c = G.chars?.clipInfo?.(move); return c && c.contact ? c.contact : MOVES[move].t; }

  /** Start a melee move. target is optional; without one the best person in front is used. Returns seconds until free. */
  melee(who, move, { target = null, scale = 1, breaks = false } = {}) {
    const m = MOVES[move]; if (!m) return 0; const w = WEAPONS[who.isPlayer ? who.weapon : who.weaponId], reach = m.reach + (m.type === 'club' ? w?.reach || 0 : 0), tgt = target || this.pick(who, 2.3 + (w?.reach || 0), 1.25), speed = who.isPlayer ? 1.12 : 1;
    if (tgt) { const a = Math.atan2(tgt.x - who.x, tgt.z - who.z), d = who.distTo(tgt); who.foot.yaw = who.yaw = a; if (d > reach * 0.72 && d < 2.6 && who.mode === 'foot') { const push = Math.min(4.6, (d - 0.75) / this._time(move)); who.foot.vx = Math.sin(a) * push; who.foot.vz = Math.cos(a) * push; } }
    who.char?.play(move, { fade: 0.06, speed }); G.audio?.play(m.type === 'club' ? 'swing_club' : 'whoosh', { x: who.x, y: who.y + 1.3, z: who.z, vol: 0.35, delay: Math.max(0, this._time(move) / speed - 0.09), rate: 0.9 + Math.random() * 0.2 }); this.jobs.push({ who, move, m, reach, t: this._time(move) / speed, scale, breaks, snd: m.type === 'club' && w?.thing ? THINGS[w.thing].snd : m.snd }); who.stamina = Math.max(0, (who.stamina ?? 100) - m.cost); return m.end / speed;
  }
  /** Best target in front: close and near the middle of the view. People who are spared are never picked. */
  pick(who, range, arc, yaw = who.yaw) { let best = null, bs = 1e9; G.physics.actorsNear(who.x, who.z, range, (a) => { const o = a.ref; if (o === who || a.type !== 'char' || o.dead || o.ko || o.mode === 'down' || o.friend === who) return; const d = Math.hypot(o.x - who.x, o.z - who.z), an = Math.abs(wrapAngle(Math.atan2(o.x - who.x, o.z - who.z) - yaw)); if (an > arc || Math.abs(o.y - who.y) > 1.4) return; const s = d + an * 1.1 - (o.hostileTo === who ? 0.6 : 0); if (s < bs && !spared(o, who)) { bs = s; best = o; } }); return best; }

  _strike(j) {
    const w = j.who, m = j.m; if (!w.able || w.removed) return; let n = 0; const tired = w.stamina !== undefined && w.stamina < 5 ? 0.55 : 1, list = this._l || (this._l = []); list.length = 0; G.physics.actorsNear(w.x, w.z, j.reach, (a) => list.push(a));
    for (const a of list) {
      const o = a.ref; if (o === w || Math.abs(a.y - w.y) > 1.5) continue; const an = Math.abs(wrapAngle(Math.atan2(a.x - w.x, a.z - w.z) - w.yaw)); if (an > m.arc && Math.hypot(a.x - w.x, a.z - w.z) > 0.5) continue;
      if (a.type === 'vehicle') { if (G.safe?.(w.x, w.z)) continue; o.bash?.(m.dmg * j.scale, w); G.audio?.play('crash_small', { x: a.x, y: w.y + 1, z: a.z, vol: 0.4 }); w.onBlow?.(j, o); n++; break; } if (spared(o, w) || (o.mode === 'down' && m.type !== 'kick' && !j.scale)) continue;
      const x = (w.x + o.x * 2) / 3, z = (w.z + o.z * 2) / 3, y = w.y + (o.mode === 'down' ? 0.4 : m.y), dx = o.x - w.x, dz = o.z - w.z, dealt = o.hurt({ amount: m.dmg * j.scale * tired * (w.isPlayer ? 1 : w.strength ?? 0.8), type: m.type, by: w, x, y, z, dx, dz, force: m.force * (0.7 + 0.3 * j.scale) * tired, knock: m.knock && tired === 1 }); G.audio?.play(j.snd, { x, y, z, vol: 0.75, rate: 0.92 + Math.random() * 0.16 }); G.fx?.burst('impact', x, y, z, { size: 0.7, speed: 0.7 }); n++;
      if (w.isPlayer) { G.cam?.addShake(0.16 + m.dmg * 0.008); G.stop?.(0.045 + (m.knock ? 0.04 : 0)); G.input?.rumble(0.5, 0.3, 90); } else if (o.isPlayer) { G.cam?.addShake(0.3 + m.dmg * 0.012); G.input?.rumble(0.8, 0.6, 140); } if (dealt && j.breaks) { this._smash(x, y, z, w.y); w.onWeaponBroke?.(); break; } if (dealt) w.onBlow?.(j, o); if (n >= 2) break;
    }
    if (!n) this._hitWorld(w, m, j);
  }
  _smash(x, y, z, floor) { G.audio?.play('glass_break', { x, y, z }); G.fx?.burst('glass', x, y, z, { color: 0x1d3a1e, floor }); G.fx?.burst('splash', x, y, z, { color: 0xe8d28a, floor }); }
  _hitWorld(w, m, j) { const s = Math.sin(w.yaw), c = Math.cos(w.yaw), h = G.physics.raycast(w.x, w.y + 1.3, w.z, s, 0, c, { max: j.reach, terrain: false, ignore: w }); if (!h) return; G.fx?.burst('impact', h.x, h.y, h.z, { size: 0.5 }); G.audio?.play(j.snd === m.snd ? 'thud' : j.snd, { x: h.x, y: h.y, z: h.z, vol: 0.5 }); w.onBlow?.(j, null); const r = h.ref; if (r?.tag === 'tree') G.nature?.shake?.(h.x, h.z, 0.4); if (r?.data?.onHit && !G.safe?.(h.x, h.z)) r.data.onHit({ by: w, amount: m.dmg * j.scale, type: m.type, x: h.x, y: h.y, z: h.z }); }

  /** Left over from skiing: a swing in passing, now also from a bicycle or a moped. */
  poleHit(who, target, scale = 1) { who.char?.play('swing_club', { upper: true, fade: 0.05, speed: 1.3 }); this.jobs.push({ who, t: 0.13, side: true, target, v: Math.hypot(who.vx - target.vx, who.vz - target.vz), scale }); return 0.45; }
  _side(j) { const w = j.who, o = j.target; if (o.dead || w.distTo(o) > 3 || spared(o, w)) return; const dx = o.x - w.x, dz = o.z - w.z, l = Math.hypot(dx, dz) || 1, y = w.y + 1.25; o.hurt({ amount: (12 + j.v * 0.7) * j.scale, type: 'club', by: w, x: o.x, y, z: o.z, dx: dx / l + w.vx * 0.06, dz: dz / l + w.vz * 0.06, force: j.scale < 0.5 ? 1.5 : 3.2 + j.v * 0.2, knock: j.scale >= 0.5 }); G.audio?.play('punch', { x: o.x, y, z: o.z, vol: 0.8 }); if (w.isPlayer) { G.cam?.addShake(0.28); G.stop?.(0.05); } }

  /** Dive into someone at speed. Both go down, the other one harder. */
  tackle(who, target) { if (spared(target, who)) return; const v = Math.max(5, who.speed), a = Math.atan2(target.x - who.x, target.z - who.z), sx = Math.sin(a), sz = Math.cos(a); target.hurt({ amount: 14 + v * 1.4, type: 'tackle', by: who, dx: sx, dz: sz, force: v * 0.95, knock: true }); G.audio?.play('bodyfall', { x: target.x, y: target.y + 0.6, z: target.z }); if (who.isPlayer) { G.cam?.addShake(0.4); G.stop?.(0.06); } who.char?.play('tackle', { fade: 0.05 }); who.busy = Math.max(who.busy, 0.75); }

  // ---- things that fly -----------------------------------------------------------------------------------------------
  /** kind: 'snowball' (the shrimps), 'bottle', 'bundle', 'flare' or a name from things.js. o.uses: how much the thing has left. */
  throwAt(who, kind, ox, oy, oz, dx, dy, dz, speed, o = {}) {
    const s = { who, kind, x: ox, y: oy, z: oz, vx: dx * speed + who.vx * 0.7, vy: dy * speed, vz: dz * speed + who.vz * 0.7, life: kind === 'flare' ? 7 : 5, stuck: false, light: kind === 'flare' ? G.lights?.request({ x: ox, y: oy, z: oz, color: 0xff4a22, intensity: 180, range: 32, priority: 5, until: 8 }) : null, ...o }; if (kind !== 'snowball' && THINGS[kind] && G.things) { s.mesh = G.things.mesh(kind); this.scene.add(s.mesh); } this.shots.push(s); return s;
  }

  /**
   * Fire a gun. dir must be normalised. Returns true when something was hit. acc: extra spread for NPCs.
   */
  fire(who, w, ox, oy, oz, dx, dy, dz, acc = 0) {
    if (G.safe?.(who.x, who.z)) return false; const mz = this.muzzle(who, O); G.audio?.play(w.snd, { x: mz.x, y: mz.y, z: mz.z, vol: 1, rate: 0.96 + Math.random() * 0.08 }); G.fx?.burst('muzzle', mz.x + dx * 0.15, mz.y + dy * 0.15, mz.z + dz * 0.15, { size: w.pellets || w.scoped ? 1.5 : 0.9 }); G.events.emit('noise', { x: who.x, y: who.y, z: who.z, r: w.projectile ? 70 : w.scoped ? 230 : 170, kind: 'gun', by: who });
    if (w.projectile) { this.throwAt(who, 'flare', mz.x, mz.y, mz.z, dx, dy + 0.03, dz, 46); return false; } let any = false; const skip = who.vehicle ? new Set([who, who.vehicle, who.actor]) : who;
    for (let i = 0; i < (w.pellets || 1); i++) {
      const s = w.spread + acc, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * s; D.set(dx, dy, dz); const ux = -dz, uz = dx, ul = Math.hypot(ux, uz) || 1; D.x += (ux / ul) * Math.cos(a) * r; D.z += (uz / ul) * Math.cos(a) * r; D.y += Math.sin(a) * r; D.normalize(); const h = G.physics.raycast(ox, oy, oz, D.x, D.y, D.z, { max: w.range, actors: true, bodies: true, ignore: skip }), wt = this._water(ox, oy, oz, D, h ? h.t : w.range); if (wt) { G.fx?.burst('splash', wt.x, wt.y, wt.z, { color: 0xd8eef2, n: 14, speed: 1.6 }); G.water?.splash?.(wt.x, wt.z, 0.35); if (i < 2) G.audio?.play('bullet_water', { x: wt.x, y: wt.y, z: wt.z, vol: 0.6 }); continue; } if (!h) continue; any = true; if (i === 0 && who.isPlayer && G.creative?.boom) this.explode(h.x, h.y + 0.2, h.z, 0.8, who);
      if (h.kind === 'actor') this._shotActor(h, w, who); else if (h.kind === 'body') { const b = h.ref; b.asleep = false; b.vx += D.x * 3; b.vy += 1.5; b.vz += D.z * 3; b.onHit?.(8, b); } else if (h.kind === 'terrain') this._dust(h, 0.8); else { const r2 = h.ref; G.fx?.burst('impact', h.x, h.y, h.z, { size: 0.8 }); G.fx?.decal('hole', h.x, h.y, h.z, h.nx, h.ny, h.nz, 0.035); if (Math.random() < 0.35) G.audio?.play('ricochet', { x: h.x, y: h.y, z: h.z, vol: 0.45 }); if (r2?.tag === 'tree') G.nature?.shake?.(h.x, h.z, 0.4); if (!G.safe?.(h.x, h.z)) r2?.data?.onHit?.({ by: who, amount: w.dmg, type: 'bullet', x: h.x, y: h.y, z: h.z }); }
    } return any;
  }
  _shotActor(h, w, who) {
    const o = h.ref.ref; if (h.ref.type === 'vehicle') { if (!G.safe?.(o.x, o.z)) o.shot?.(w.dmg, h, who); G.fx?.burst('spark', h.x, h.y, h.z, { n: 6, speed: 0.6 }); G.audio?.play('ricochet', { x: h.x, y: h.y, z: h.z, vol: 0.5 }); return; } if (spared(o, who)) return;
    const head = h.y > o.y + 1.5 && o.mode !== 'down', limb = h.y < o.y + 0.75; o.hurt({ amount: w.dmg * (head ? 3 : limb ? 0.6 : 1) * (1 - 0.5 * sat(h.t / w.range)), type: 'bullet', by: who, x: h.x, y: h.y, z: h.z, dx: D.x, dz: D.z, force: w.pellets ? 1.6 : 1.4, knock: (limb && Math.random() < 0.6) || w.scoped }); G.fx?.burst('impact', h.x, h.y, h.z, { size: 0.6, speed: 0.5 }); who.onGunHit?.(o, head);
  }
  _dust(h, k) { const c = DUST[G.world.surfaceAt?.(h.x, h.z)] ?? 0x8b8780; G.fx?.burst('impact', h.x, h.y + 0.03, h.z, { size: k * 1.3, color: c }); }
  /** Where a line goes into the water before it hits anything: { x, y, z } or null. */
  _water(ox, oy, oz, d, max) { if (d.y > -0.004) return null; const W = G.world, t = oy / -d.y; if (oy > 0 && t < max) { const x = ox + d.x * t, z = oz + d.z * t; if (W.waterAt(x, z) === 0 && W.topAt(x, z, 0.5, 0.2) < 0) return { x, y: 0.02, z }; } return null; }
  muzzle(who, out) { if (who.char?.bone) { who.char.bone('handR', M); const e = M.elements; out.set(e[12], e[13], e[14]); if (Math.hypot(out.x - who.x, out.z - who.z) < 2 && Math.abs(out.y - who.y) < 3) return out; } return out.set(who.x + Math.sin(who.yaw) * 0.5 - Math.cos(who.yaw) * 0.2, who.y + 1.45, who.z + Math.cos(who.yaw) * 0.5 + Math.sin(who.yaw) * 0.2); }

  explode(x, y, z, size, by = null) {
    G.fx?.explosion(x, y, z, size); const R = 5.5 * size; G.events.emit('noise', { x, y, z, r: 260, kind: 'explosion', by }); const l = []; G.physics.actorsNear(x, z, R, (a) => l.push(a)); for (const a of l) { const d = Math.hypot(a.x - x, a.y - y, a.z - z), k = 1 - sat(d / R); if (k <= 0) continue; const dx = (a.x - x) / (d || 1), dz = (a.z - z) / (d || 1); if (a.type === 'vehicle') { if (!G.safe?.(a.x, a.z)) a.ref.shot?.(220 * k, { x: a.x, y: a.y + 0.5, z: a.z }, by); } else if (!spared(a.ref)) a.ref.hurt({ amount: 130 * k * k, type: 'explosion', by, x: a.x, y: a.y + 1, z: a.z, dx, dz, force: 4 + 13 * k, knock: true }); } G.physics.wake(x, z, R, (Math.random() - 0.5) * 4, 5, (Math.random() - 0.5) * 4);
  }

  update(dt) {
    for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; j.t -= dt; if (j.t > 0) continue; this.jobs.splice(i, 1); if (j.side) this._side(j); else this._strike(j); }
    let nb = 0, nf = 0, nq = 0; const done = (i, s) => { s.light?.free(); if (s.mesh) this.scene.remove(s.mesh); this.shots.splice(i, 1); }; for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt; if (s.life <= 0) { done(i, s); continue; }
      if (!s.stuck) { s.vy -= 9.81 * dt * (s.kind === 'flare' ? 0.28 : 1); const v = Math.hypot(s.vx, s.vy, s.vz), l = v * dt, h = l > 1e-4 ? G.physics.raycast(s.x, s.y, s.z, s.vx / v, s.vy / v, s.vz / v, { max: l + 0.05, actors: true, ignore: s.who }) : null, wy = h ? -Infinity : G.world.waterAt?.(s.x, s.z) ?? -Infinity; if (h) { this._land(s, h, v); if (s.kind !== 'flare') { done(i, s); continue; } s.stuck = true; s.x = h.x; s.y = h.y + 0.06; s.z = h.z; if (h.kind === 'actor') s.on = h.ref; } else if (s.y < wy) { this._wet(s, wy); done(i, s); continue; } else { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; } }
      if (s.on) { s.x = s.on.x; s.y = s.on.y + 1; s.z = s.on.z; } M.makeTranslation(s.x, s.y, s.z);
      if (s.kind === 'flare') { if (nf < 6) this.flares.setMatrixAt(nf++, M); s.light?.set({ x: s.x, y: s.y + 0.15, z: s.z, intensity: 150 + Math.random() * 90 }); if (Math.random() < dt * 34) G.fx?.burst('smoke', s.x, s.y, s.z, { n: 1, size: 0.6, color: 0x9a3a2a }); if (Math.random() < dt * 30) G.fx?.burst('spark', s.x, s.y, s.z, { n: 2, speed: 0.35 }); }
      else if (s.mesh) { s.mesh.position.set(s.x, s.y, s.z); s.mesh.rotation.set(s.life * 11, s.life * 2, 0); } else { M.makeRotationFromEuler(BE.set(s.life * 9, s.life * 3, 0)).setPosition(s.x, s.y, s.z); if (s.kind === 'bundle') { if (nq < 12) this.packs.setMatrixAt(nq++, M); } else if (nb < 24) this.balls.setMatrixAt(nb++, M); } }
    this.packs.count = nq; if (nq) this.packs.instanceMatrix.needsUpdate = true; this.balls.count = nb; this.flares.count = nf; if (nb) this.balls.instanceMatrix.needsUpdate = true; if (nf) this.flares.instanceMatrix.needsUpdate = true; G.things?.update?.(dt);
  }
  _wet(s, y) { G.fx?.burst('splash', s.x, y, s.z, { color: 0xd8eef2, n: 20 }); G.water?.splash?.(s.x, s.z, 0.5); G.audio?.play('plop', { x: s.x, y, z: s.z, vol: 0.6 }); if (THINGS[s.kind] && s.kind !== 'snowball' && s.kind !== 'bottle') G.things?.add(s.kind, { x: s.x, y: y - 0.1, z: s.z, uses: s.uses }); }
  _land(s, h, v) {
    const ax = s.vx / v, az = s.vz / v, A = G.audio, at = { x: h.x, y: h.y, z: h.z }; if (s.who?.isPlayer && G.creative?.boom) this.explode(h.x, h.y + 0.2, h.z, 0.8, s.who); const o = h.kind === 'actor' && h.ref.type === 'char' && !spared(h.ref.ref, s.who) ? h.ref.ref : null, blow = (amount, type, force, knock) => o?.hurt({ amount, type, by: s.who, ...at, dx: ax, dz: az, force, knock });
    if (s.kind === 'snowball') { G.fx?.burst('splash', h.x, h.y, h.z, { color: 0xe88a66, n: 22, speed: 1.2 }); A?.play('splat', { ...at, vol: 0.7 }); if (o) { const head = h.y > o.y + 1.45; blow(head ? 8 : 4, 'snowball', head ? 1.6 : 0.9); s.who.onSnowball?.(o, head); } G.events.emit('shrimps', at); if (Math.random() < 0.6) A?.play('gull', { x: h.x, y: h.y + 9, z: h.z, vol: 0.6, delay: 0.7 }); }
    else if (s.kind === 'bottle') { this._smash(h.x, h.y, h.z); G.events.emit('noise', { ...at, r: 22, kind: 'bottle', by: s.who }); blow(26, 'club', 3.4, true); }
    else if (s.kind === 'bundle') { // a kilo of yesterday's newspaper
      G.fx?.burst('feathers', h.x, h.y + 0.2, h.z, { n: 34, speed: 1.7, floor: h.y - 1.2 }); A?.play('bodyfall', { ...at, vol: 0.6, rate: 1.5 }); const q = h.kind === 'actor' ? (h.ref.type === 'char' ? h.ref.ref : h.ref.ref.driver) : null; if (q && q !== s.who && !q.loyal && !spared(q, s.who)) { if (q.vehicle) { const c = q.vehicle; G.vehicles?.exit?.(q, { instant: true }); q.knockdown?.(c.vx * 0.6 + ax * 2, 2.4, c.vz * 0.6 + az * 2); } q.hurt({ amount: 16, type: 'club', by: s.who, ...at, dx: ax, dz: az, force: 3, knock: true }); s.who.onSnowball?.(q, true); } }
    else if (s.kind === 'flare') { A?.play('fire', at); G.fx?.burst('fire', h.x, h.y, h.z, { n: 10 }); if (o) blow(38, 'bullet', 4.5, true); else if (h.kind === 'actor' && h.ref.type === 'vehicle' && !G.safe?.(h.x, h.z)) h.ref.ref.shot?.(160, h, s.who); }
    else if (THINGS[s.kind]) { const T = THINGS[s.kind], sc = WEAPONS[s.kind]?.scale || 0.8; A?.play(T.snd, { ...at, vol: 0.8 }); G.fx?.burst('impact', h.x, h.y, h.z, { size: 0.6 }); G.events.emit('noise', { ...at, r: 18, kind: 'thing', by: s.who }); if (o) { blow(18 * sc, 'club', 2 + 2 * sc, sc > 1); s.who.onSnowball?.(o, h.y > o.y + 1.45); } else if (h.kind === 'actor' && h.ref.type === 'vehicle') h.ref.ref.bash?.(10 * sc, s.who); else if (h.kind === 'static' && !G.safe?.(h.x, h.z)) h.ref?.data?.onHit?.({ by: s.who, amount: 14 * sc, type: 'club', ...at }); G.things?.add(s.kind, { x: h.x - ax * 0.15, y: h.y, z: h.z - az * 0.15, vx: -ax * 1.5, vy: 1, vz: -az * 1.5, uses: (s.uses ?? T.uses) - 1 }); }
  }
}
