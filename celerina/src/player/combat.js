// Fighting for everyone: fists, kicks, tackles, ski poles, bottles, snowballs and a few guns.
// Players and NPCs go through the same functions, so what you can do to them they can do to you.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Toys } from './toys.js';
import { clamp, wrapAngle, sat } from '../core/math.js';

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
const BE = new THREE.Euler();
export const WEAPONS = {
  fists: { name: 'Bare hands', slot: 1, melee: true, combo: ['punch_l', 'punch_r', 'kick'], heavy: 'punch_heavy' },
  snowball: { name: 'Snowball', slot: 2, thrown: true, item: 'snowball', speed: 23, dmg: 6, clip: 'throw_snow', rate: 0.55 },
  pole: { name: 'Ski pole', slot: 3, melee: true, item: 'pole_R', combo: ['swing_club', 'swing_club'], heavy: 'swing_two', scale: 0.85 },
  wrench: { name: 'Lift wrench', slot: 3, melee: true, item: 'wrench', combo: ['swing_club', 'swing_club'], heavy: 'swing_two', scale: 1.25 },
  baton: { name: 'Baton', slot: 3, melee: true, item: 'baton', combo: ['swing_club', 'swing_club'], heavy: 'swing_two', scale: 1 },
  bottle: { name: 'Champagne bottle', slot: 4, melee: true, item: 'champagne', combo: ['swing_club'], heavy: 'swing_two', scale: 1.5, breaks: true, thrownToo: true },
  yodel: { name: 'Yodel', slot: 2, cast: true, rate: 2.2 },
  pistol: { name: 'Pistol', slot: 5, gun: true, item: 'pistol', dmg: 30, rate: 0.17, mag: 12, spread: 0.012, range: 140, snd: 'pistol', kick: 0.028, reload: 1.4, hide: true },
  flare: { name: 'Flare gun', slot: 6, gun: true, item: 'flare_gun', dmg: 38, rate: 0.9, mag: 1, spread: 0.01, range: 90, snd: 'flare', kick: 0.04, reload: 1.3, projectile: 'flare', hide: true },
  shotgun: { name: 'Avalanche shotgun', slot: 7, gun: true, item: 'shotgun', dmg: 13, pellets: 8, rate: 0.85, mag: 5, spread: 0.055, range: 45, snd: 'shotgun', kick: 0.07, reload: 2.2, two: true },
  cheese: { name: 'Cheese cannon', slot: 8, gun: true, item: 'shotgun', dmg: 0, rate: 0.55, mag: 6, spread: 0.02, range: 90, snd: 'flare', kick: 0.04, reload: 1.6, projectile: 'cheese', two: true, toy: true },
  cow: { name: 'Cow launcher', slot: 8, gun: true, item: 'shotgun', dmg: 0, rate: 0.9, mag: 3, spread: 0.02, range: 90, snd: 'flare', kick: 0.07, reload: 1.9, projectile: 'cow', two: true, toy: true },
  rocket: { name: 'Firework launcher', slot: 6, gun: true, item: 'flare_gun', dmg: 0, rate: 0.4, mag: 5, spread: 0.02, range: 90, snd: 'flare', kick: 0.03, reload: 1.3, projectile: 'rocket', toy: true },
  rope: { name: 'Rope gun', slot: 7, gun: true, item: 'flare_gun', dmg: 0, rate: 0.6, mag: 9, spread: 0, range: 130, snd: 'dryfire', kick: 0.02, reload: 0.5, projectile: 'rope', toy: true },
};

const D = new THREE.Vector3(), O = new THREE.Vector3(), M = new THREE.Matrix4();
export class Combat {
  constructor(scene) {
    this.toys = new Toys(scene); this.jobs = []; this.shots = []; this.scene = scene; const g = new THREE.IcosahedronGeometry(0.055, 2), n = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.9 }); this.balls = new THREE.InstancedMesh(g, n, 24); this.balls.count = 0; this.balls.frustumCulled = false; this.balls.castShadow = false; scene.add(this.balls); const f = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.05, 1), new THREE.MeshStandardMaterial({ color: 0x220300, emissive: 0xff3a12, emissiveIntensity: 60 }), 6); this.flares = f; f.count = 0; f.frustumCulled = false; scene.add(f); const b = new THREE.InstancedMesh(new THREE.BoxGeometry(0.21, 0.11, 0.29), new THREE.MeshStandardMaterial({ color: 0xcfcabd, roughness: 0.95 }), 12); this.packs = b; b.count = 0; b.frustumCulled = false; b.castShadow = true; scene.add(b);
  }
  /** Contact time from the animation when it is known, so sound and picture meet. */
  _time(move) { const c = G.chars?.clipInfo?.(move); return c && c.contact ? c.contact : MOVES[move].t; }

  /** Start a melee move. target is optional; without one the best person in front is used. Returns seconds until free. */
  melee(who, move, { target = null, scale = 1, breaks = false } = {}) {
    const m = MOVES[move]; if (!m) return 0; const tgt = target || this.pick(who, 2.3, 1.25), speed = who.isPlayer ? 1.12 : 1; if (tgt) { const a = Math.atan2(tgt.x - who.x, tgt.z - who.z), d = who.distTo(tgt); who.foot.yaw = who.yaw = a; if (d > m.reach * 0.72 && d < 2.6 && who.mode === 'foot') { const push = Math.min(4.6, (d - 0.75) / this._time(move)); who.foot.vx = Math.sin(a) * push; who.foot.vz = Math.cos(a) * push; } }
    who.char?.play(move, { fade: 0.06, speed }); G.audio?.play('whoosh', { x: who.x, y: who.y + 1.3, z: who.z, vol: 0.35, delay: Math.max(0, this._time(move) / speed - 0.09), rate: 0.9 + Math.random() * 0.2 }); this.jobs.push({ who, move, m, t: this._time(move) / speed, scale, breaks }); who.stamina = Math.max(0, (who.stamina ?? 100) - m.cost); return m.end / speed;
  }
  /** Best target in front: close and near the middle of the view. */
  pick(who, range, arc, yaw = who.yaw) { let best = null, bs = 1e9; G.physics.actorsNear(who.x, who.z, range, (a) => { const o = a.ref; if (o === who || a.type !== 'char' || o.dead || o.ko || o.mode === 'down' || o.friend === who) return; const d = Math.hypot(o.x - who.x, o.z - who.z), an = Math.abs(wrapAngle(Math.atan2(o.x - who.x, o.z - who.z) - yaw)); if (an > arc || Math.abs(o.y - who.y) > 1.4) return; const s = d + an * 1.1 - (o.hostileTo === who ? 0.6 : 0); if (s < bs) { bs = s; best = o; } }); return best; }

  _strike(j) {
    const w = j.who, m = j.m; if (!w.able && w.mode !== 'ski') return; let n = 0; const tired = w.stamina !== undefined && w.stamina < 5 ? 0.55 : 1; const list = this._l || (this._l = []); list.length = 0; G.physics.actorsNear(w.x, w.z, m.reach, (a) => list.push(a)); for (const a of list) { const o = a.ref; if (o === w || Math.abs(a.y - w.y) > 1.5) continue; const an = Math.abs(wrapAngle(Math.atan2(a.x - w.x, a.z - w.z) - w.yaw)); if (an > m.arc && Math.hypot(a.x - w.x, a.z - w.z) > 0.5) continue;
      if (a.type === 'vehicle') { o.bash?.(m.dmg * j.scale, w); G.audio?.play('crash_small', { x: a.x, y: w.y + 1, z: a.z, vol: 0.4 }); n++; break; } if (o.mode === 'down' && m.type !== 'kick' && !j.scale) continue; const x = (w.x + o.x * 2) / 3, z = (w.z + o.z * 2) / 3, y = w.y + (o.mode === 'down' ? 0.4 : m.y), dx = o.x - w.x, dz = o.z - w.z, dealt = o.hurt({ amount: m.dmg * j.scale * tired * (w.isPlayer ? 1 : w.strength ?? 0.8), type: m.type, by: w, x, y, z, dx, dz, force: m.force * (0.7 + 0.3 * j.scale) * tired, knock: m.knock && tired === 1 }); G.audio?.play(m.snd, { x, y, z, vol: 0.75, rate: 0.92 + Math.random() * 0.16 }); G.fx?.burst('impact', x, y, z, { size: 0.7, speed: 0.7 }); n++;
      if (w.isPlayer) { G.cam?.addShake(0.16 + m.dmg * 0.008); G.stop?.(0.045 + (m.knock ? 0.04 : 0)); G.input?.rumble(0.5, 0.3, 90); } else if (o.isPlayer) { G.cam?.addShake(0.3 + m.dmg * 0.012); G.input?.rumble(0.8, 0.6, 140); } if (dealt && j.breaks) { G.audio?.play('glass_break', { x, y, z }); G.fx?.burst('glass', x, y, z, { color: 0x1d3a1e, floor: w.y }); G.fx?.burst('splash', x, y, z, { color: 0xe8d28a, floor: w.y }); w.onWeaponBroke?.(); break; } if (n >= 2) break; }
    if (!n) this._hitWorld(w, m, j);
  }
  _hitWorld(w, m, j) { const s = Math.sin(w.yaw), c = Math.cos(w.yaw), h = G.physics.raycast(w.x, w.y + 1.3, w.z, s, 0, c, { max: m.reach, terrain: false, ignore: w }); if (!h) return; G.fx?.burst('impact', h.x, h.y, h.z, { size: 0.5 }); G.audio?.play('thud', { x: h.x, y: h.y, z: h.z, vol: 0.5 }); const r = h.ref; if (r?.data?.onHit) r.data.onHit({ by: w, amount: m.dmg * j.scale, type: m.type, x: h.x, y: h.y, z: h.z }); }

  /** Skier to skier: a swing while riding past, or just running somebody over. */
  poleHit(who, target, scale = 1) { const side = Math.sign(wrapAngle(Math.atan2(target.x - who.x, target.z - who.z) - who.yaw)) || 1, v = Math.hypot(who.vx - target.vx, who.vz - target.vz); if (who.char) { who.char.ski[side > 0 ? 'poleL' : 'poleR'] = 1; who.char.play('swing_club', { upper: true, fade: 0.05, speed: 1.3 }); } this.jobs.push({ who, t: 0.13, side: true, target, v, scale }); return 0.45; }
  _pole(j) { const w = j.who, o = j.target; if (o.dead || w.distTo(o) > 3) return; const dx = o.x - w.x, dz = o.z - w.z, l = Math.hypot(dx, dz) || 1, y = w.y + 1.25; o.hurt({ amount: (14 + j.v * 0.7) * j.scale, type: 'ski', by: w, x: o.x, y, z: o.z, dx: dx / l + w.vx * 0.06, dz: dz / l + w.vz * 0.06, force: j.scale < 0.5 ? 1.5 : 3.2 + j.v * 0.2, knock: j.scale >= 0.5 }); G.audio?.play('punch', { x: o.x, y, z: o.z, vol: 0.8 }); if (w.isPlayer) { G.cam?.addShake(0.28); G.stop?.(0.05); } }

  /** Dive into someone at speed. Both go down, the other one harder. */
  tackle(who, target) { const v = Math.max(5, who.speed), a = Math.atan2(target.x - who.x, target.z - who.z), sx = Math.sin(a), sz = Math.cos(a); target.hurt({ amount: 16 + v * 1.4, type: 'tackle', by: who, dx: sx, dz: sz, force: v * 0.95, knock: true }); G.audio?.play('bodyfall', { x: target.x, y: target.y + 0.6, z: target.z }); if (who.isPlayer) { G.cam?.addShake(0.4); G.stop?.(0.06); } who.char?.play('tackle', { fade: 0.05 }); who.busy = Math.max(who.busy, 0.75); }

  // ---- things that fly -----------------------------------------------------------------------------------------------
  throwAt(who, kind, ox, oy, oz, dx, dy, dz, speed) { this.shots.push({ who, kind, x: ox, y: oy, z: oz, vx: dx * speed + who.vx * 0.7, vy: dy * speed, vz: dz * speed + who.vz * 0.7, life: kind === 'flare' ? 7 : 5, stuck: false, light: kind === 'flare' ? G.lights?.request({ x: ox, y: oy, z: oz, color: 0xff4a22, intensity: 180, range: 32, priority: 5, until: 8 }) : null }); }

  /**
   * Fire a gun. dir must be normalised. Returns true when something was hit. acc: extra spread for NPCs.
   */
  fire(who, w, ox, oy, oz, dx, dy, dz, acc = 0) {
    const mz = this.muzzle(who, O); G.audio?.play(w.snd, { x: mz.x, y: mz.y, z: mz.z, vol: 1, rate: 0.96 + Math.random() * 0.08 }); G.fx?.burst('muzzle', mz.x + dx * 0.15, mz.y + dy * 0.15, mz.z + dz * 0.15, { size: w.pellets ? 1.5 : 0.9 }); G.events.emit('noise', { x: who.x, y: who.y, z: who.z, r: w.toy ? 0.1 : w.projectile ? 70 : 170, kind: w.toy ? 'toy' : 'gun', by: who });
    if (w.toy) { this.toys.launch(who, w.projectile, mz.x, mz.y, mz.z, dx, dy + 0.03, dz); return false; } if (w.projectile) { this.throwAt(who, 'flare', mz.x, mz.y, mz.z, dx, dy + 0.03, dz, 46); return false; } let any = false; for (let i = 0; i < (w.pellets || 1); i++) {
      const s = w.spread + acc, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * s; D.set(dx, dy, dz); const ux = -dz, uz = dx, ul = Math.hypot(ux, uz) || 1; D.x += (ux / ul) * Math.cos(a) * r; D.z += (uz / ul) * Math.cos(a) * r; D.y += Math.sin(a) * r; D.normalize(); const h = G.physics.raycast(ox, oy, oz, D.x, D.y, D.z, { max: w.range, actors: true, bodies: true, ignore: who.vehicle ? new Set([who, who.vehicle, who.actor]) : who }); if (!h) continue; any = true; if (i === 0 && who.isPlayer && (G.creative?.boom || G.antics?.on.boom)) this.explode(h.x, h.y + 0.2, h.z, 0.8, who);
      if (h.kind === 'actor') { const o = h.ref.ref; if (h.ref.type === 'vehicle') { o.shot?.(w.dmg, h, who); G.fx?.burst('spark', h.x, h.y, h.z, { n: 6, speed: 0.6 }); G.audio?.play('ricochet', { x: h.x, y: h.y, z: h.z, vol: 0.5 }); } else { const head = h.y > o.y + 1.5 && o.mode !== 'down', limb = h.y < o.y + 0.75; o.hurt({ amount: w.dmg * (head ? 3 : limb ? 0.6 : 1) * (1 - 0.5 * sat(h.t / w.range)), type: 'bullet', by: who, x: h.x, y: h.y, z: h.z, dx: D.x, dz: D.z, force: w.pellets ? 1.6 : 1.4, knock: limb && Math.random() < 0.6 }); G.fx?.burst('snowpuff', h.x, h.y, h.z, { size: 0.32, n: 5 }); who.onGunHit?.(o, head); } }
      else if (h.kind === 'body') { const b = h.ref; b.asleep = false; b.vx += D.x * 3; b.vy += 1.5; b.vz += D.z * 3; b.onHit?.(8, b); } else if (h.kind === 'terrain') G.fx?.burst('snowpuff', h.x, h.y, h.z, { size: 0.45, n: 6 }); else { const r2 = h.ref; G.fx?.burst('impact', h.x, h.y, h.z, { size: 0.8 }); G.fx?.decal('hole', h.x, h.y, h.z, h.nx, h.ny, h.nz, 0.035); if (Math.random() < 0.35) G.audio?.play('ricochet', { x: h.x, y: h.y, z: h.z, vol: 0.45 }); if (r2?.tag === 'tree') G.forest?.shake?.(h.x, h.z, 0.4); r2?.data?.onHit?.({ by: who, amount: w.dmg, type: 'bullet', x: h.x, y: h.y, z: h.z }); }
    } return any;
  }
  muzzle(who, out) { if (who.char?.bone) { who.char.bone('handR', M); const e = M.elements; out.set(e[12], e[13], e[14]); if (Math.hypot(out.x - who.x, out.z - who.z) < 2 && Math.abs(out.y - who.y) < 3) return out; } return out.set(who.x + Math.sin(who.yaw) * 0.5 - Math.cos(who.yaw) * 0.2, who.y + 1.45, who.z + Math.cos(who.yaw) * 0.5 + Math.sin(who.yaw) * 0.2); }

  explode(x, y, z, size, by = null) {
    G.fx?.explosion(x, y, z, size); const R = 5.5 * size; G.events.emit('noise', { x, y, z, r: 260, kind: 'explosion', by }); const l = []; G.physics.actorsNear(x, z, R, (a) => l.push(a)); for (const a of l) { const d = Math.hypot(a.x - x, a.y - y, a.z - z), k = 1 - sat(d / R); if (k <= 0) continue; const dx = (a.x - x) / (d || 1), dz = (a.z - z) / (d || 1); if (a.type === 'vehicle') a.ref.shot?.(220 * k, { x: a.x, y: a.y + 0.5, z: a.z }, by); else a.ref.hurt({ amount: 130 * k * k, type: 'explosion', by, x: a.x, y: a.y + 1, z: a.z, dx, dz, force: 4 + 13 * k, knock: true }); } G.physics.wake(x, z, R, (Math.random() - 0.5) * 4, 5, (Math.random() - 0.5) * 4);
  }

  update(dt) {
    this.toys.update(dt); for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; j.t -= dt; if (j.t > 0) continue; this.jobs.splice(i, 1); if (j.side) this._pole(j); else this._strike(j); }
    let nb = 0, nf = 0, nq = 0; for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt; if (s.life <= 0) { s.light?.free(); this.shots.splice(i, 1); continue; } if (!s.stuck) { s.vy -= 9.81 * dt * (s.kind === 'flare' ? 0.28 : 1); const v = Math.hypot(s.vx, s.vy, s.vz), l = v * dt, h = l > 1e-4 ? G.physics.raycast(s.x, s.y, s.z, s.vx / v, s.vy / v, s.vz / v, { max: l + 0.05, actors: true, ignore: s.who }) : null; if (h) { this._land(s, h, v); if (s.kind !== 'flare') { this.shots.splice(i, 1); continue; } s.stuck = true; s.x = h.x; s.y = h.y + 0.06; s.z = h.z; if (h.kind === 'actor') s.on = h.ref; } else { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; } }
      if (s.on) { s.x = s.on.x; s.y = s.on.y + 1; s.z = s.on.z; } M.makeTranslation(s.x, s.y, s.z); if (s.kind === 'flare') { if (nf < 6) this.flares.setMatrixAt(nf++, M); s.light?.set({ x: s.x, y: s.y + 0.15, z: s.z, intensity: 150 + Math.random() * 90 }); if (Math.random() < dt * 34) G.fx?.burst('smoke', s.x, s.y, s.z, { n: 1, size: 0.6, color: 0x9a3a2a }); if (Math.random() < dt * 30) G.fx?.burst('spark', s.x, s.y, s.z, { n: 2, speed: 0.35 }); } else if (s.kind === 'bundle') { if (nq < 12) { M.makeRotationFromEuler(BE.set(s.life * 9, s.life * 3, 0)).setPosition(s.x, s.y, s.z); this.packs.setMatrixAt(nq++, M); } } else if (nb < 24) this.balls.setMatrixAt(nb++, M); }
    this.packs.count = nq; if (nq) this.packs.instanceMatrix.needsUpdate = true; this.balls.count = nb; this.flares.count = nf; if (nb) this.balls.instanceMatrix.needsUpdate = true; if (nf) this.flares.instanceMatrix.needsUpdate = true;
  }
  _land(s, h, v) {
    const ax = s.vx / v, az = s.vz / v; if (s.who?.isPlayer && (G.creative?.boom || G.antics?.on.boom)) this.explode(h.x, h.y + 0.2, h.z, 0.8, s.who); if (h.kind !== 'actor' && s.kind !== 'flare') h.ref?.data?.onHit?.({ by: s.who, amount: s.kind === 'snowball' ? 6 : 20, type: s.kind, x: h.x, y: h.y, z: h.z }); if (s.kind === 'snowball') { G.fx?.burst('snowpuff', h.x, h.y, h.z, { size: 0.5, n: 8 }); G.audio?.play('step_snow', { x: h.x, y: h.y, z: h.z, vol: 0.7, rate: 1.3 }); if (h.kind === 'actor' && h.ref.type === 'char') { const o = h.ref.ref, head = h.y > o.y + 1.45; o.hurt({ amount: head ? 8 : 4, type: 'snowball', by: s.who, x: h.x, y: h.y, z: h.z, dx: ax, dz: az, force: head ? 1.6 : 0.9 }); s.who.onSnowball?.(o, head); } else if (h.ref?.tag === 'tree') G.forest?.shake?.(h.x, h.z, 0.25); }
    else if (s.kind === 'bottle') { G.fx?.burst('glass', h.x, h.y, h.z, { color: 0x1d3a1e }); G.fx?.burst('splash', h.x, h.y, h.z, { color: 0xe8d28a }); G.audio?.play('glass_break', { x: h.x, y: h.y, z: h.z }); G.events.emit('noise', { x: h.x, y: h.y, z: h.z, r: 22, kind: 'bottle', by: s.who }); if (h.kind === 'actor' && h.ref.type === 'char') h.ref.ref.hurt({ amount: 26, type: 'club', by: s.who, x: h.x, y: h.y, z: h.z, dx: ax, dz: az, force: 3.4, knock: true }); }
    else if (s.kind === 'bundle') { // a kilo of yesterday's newspaper
      G.fx?.burst('feathers', h.x, h.y + 0.2, h.z, { n: 34, speed: 1.7, floor: h.y - 1.2 }); G.audio?.play('bodyfall', { x: h.x, y: h.y, z: h.z, vol: 0.6, rate: 1.5 }); const o = h.kind === 'actor' ? (h.ref.type === 'char' ? h.ref.ref : h.ref.ref.driver) : null; if (o && o !== s.who && !o.loyal) { if (o.vehicle) { const c = o.vehicle; G.vehicles?.exit?.(o, { instant: true }); o.knockdown?.(c.vx * 0.6 + ax * 2, 2.4, c.vz * 0.6 + az * 2); } o.hurt({ amount: 16, type: 'club', by: s.who, x: h.x, y: h.y, z: h.z, dx: ax, dz: az, force: 3, knock: true }); s.who.onSnowball?.(o, true); } }
    else if (s.kind === 'flare') { G.audio?.play('fire', { x: h.x, y: h.y, z: h.z }); G.fx?.burst('fire', h.x, h.y, h.z, { n: 10 }); if (h.kind === 'actor') { if (h.ref.type === 'char') h.ref.ref.hurt({ amount: 38, type: 'bullet', by: s.who, x: h.x, y: h.y, z: h.z, dx: ax, dz: az, force: 4.5, knock: true }); else h.ref.ref.shot?.(160, h, s.who); } }
  }
}
void clamp;
