// What missions 5 to 8 are made of: the people with a look of their own, boats that are surely there, buoys, painted boards,
// and things that break when something heavy drives into them.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Kit } from '../../core/kit.js';
import { CAST } from './cast.js';

const hair = (style, color) => ({ style, color }), R = Math.random;
/** Used for everybody cast.js does not know (yet). */
const LOOKS = {
  Gudrun: { sex: 'f', height: 0.93, build: 0.5, skin: 0.2, age: 1, face: 1178, hair: hair('bun', 0xd8d4cb), beard: 0, outfit: 'casual', colors: { a: 0x2f4d6b, b: 0xe9e2d0, pants: 0x2c2a2b, boots: 0x3a2a20 }, head: 'none', eyes: 'glasses', extra: [] },
  Grevling: { sex: 'm', height: 1.02, build: 0.5, skin: 0.5, age: 0.6, face: 529, hair: hair('short', 0xc9c4ba), beard: 0, outfit: 'suit', colors: { a: 0xe6dfcf, b: 0xf4f1ea, pants: 0xe6dfcf, boots: 0x6d4b2d }, head: 'none', eyes: 'sunglasses', extra: [] },
  'Cecilie Krone': { sex: 'f', height: 1.0, build: 0.3, skin: 0.14, age: 0.5, face: 611, hair: hair('bob', 0xd9c48a), beard: 0, outfit: 'suit', colors: { a: 0x1f3342, b: 0xf0efea, pants: 0x1f3342, boots: 0x15110f }, head: 'none', eyes: 'glasses', extra: [] },
  Kåre: { sex: 'm', height: 0.98, build: 0.85, skin: 0.24, age: 0.68, face: 447, hair: hair('mullet', 0x8f8574), beard: 2, outfit: 'worker', colors: { a: 0x2f4d6b, b: 0x1d2c3d, pants: 0x2f4d6b, boots: 0x2a2019 }, head: 'cap', eyes: 'none', extra: [] },
  Siv: { sex: 'f', height: 1.0, build: 0.4, skin: 0.18, age: 0.4, face: 233, hair: hair('pony', 0x2b1d18), beard: 0, outfit: 'bar', colors: { a: 0x1d2a26, b: 0xd9d2c2, pants: 0x23262a, boots: 0x3b2a1e }, head: 'none', eyes: 'none', extra: [] },
  Dagfinn: { sex: 'm', height: 1.0, build: 0.6, skin: 0.4, age: 0.78, face: 319, hair: hair('curly', 0xd8d4cb), beard: 3, outfit: 'casual', colors: { a: 0x24344a, b: 0xe9e2d0, pants: 0x3a3630, boots: 0x2a2019 }, head: 'cap', eyes: 'none', extra: [] },
  Roar: { sex: 'm', height: 1.08, build: 1, skin: 0.22, age: 0.42, face: 839, hair: hair('buzz', 0x4a3422), beard: 1, outfit: 'suit', colors: { a: 0x17191d, b: 0xf0efea, pants: 0x17191d, boots: 0x0f0f10 }, head: 'none', eyes: 'none', extra: [] },
  'Inspector Rype': { sex: 'f', height: 0.98, build: 0.45, skin: 0.2, age: 0.7, face: 555, hair: hair('short', 0x9c9891), beard: 0, outfit: 'coat', colors: { a: 0x4a4436, b: 0x8d8570, pants: 0x2a2c30, boots: 0x231c17 }, head: 'none', eyes: 'none', extra: [] },
};
const lookOf = (name) => { const w = name.replace('Inspector ', '').split(' ').pop(); const k = Object.keys(CAST).find((q) => q === name || q.split(' ').includes(w)); return k ? CAST[k] : LOOKS[name]; };
/** { look } for a name, or nothing. For those who are spawned as foes. */
export const looks = (name) => { const l = lookOf(name); return l ? { look: l } : {}; };
/** Somebody from the story: folk(d, 'Grevling', { role, x, z, yaw }). Stands where they are put until told otherwise. */
export function folk(d, name, o = {}) { const l = lookOf(name), n = d.spawn({ role: 'local', temper: 'calm', team: 'staff', name, ...(l ? { look: l } : {}), ...o }); n.job = { k: 'stand', t: 0, yaw: n.yaw, clips: o.clips || [], gap: o.gap ?? 9 }; return n; }

// ---- vehicles that may not be built yet --------------------------------------------------------------------------------------------
const NEAR = { boat: ['speedboat', 'daycruiser', 'dinghy', 'jetski', 'snekke', 'police_boat', 'sailboat'], loader: ['loader', 'truck', 'bus', 'groomer', 'van'], suv: ['adler', 'klotz', 'pickup', 'furka'], car: ['furka', 'kombi', 'lyn'], fast: ['vento', 'corsa', 'adler', 'furka'] };
/** The kind that was asked for, or the nearest one that exists. want: a kind, like: a group of NEAR. */
export function ride(d, want, like, q, o = {}) {
  const K = G.vehicles?.kinds || {}, list = [want, ...(NEAR[like] || [])].filter((k) => K[k] && (like !== 'boat' || K[k].boat)); for (const k of list) { const v = d.car(k, q.x, q.z, q.yaw || 0, { ...(like === 'boat' && { y: 0.3 }), ...o }); if (v && (like !== 'boat' || v.K?.boat)) return v; if (v) G.vehicles.remove(v); } return null;
}
/** Puts somebody into a seat at once. */
export const seat = (n, v, i = 0) => { if (v && n) { n._finish?.(false); n.act = null; G.vehicles.enter(n, v, i, { instant: true }); } return n; };

// ---- painted boards ----------------------------------------------------------------------------------------------------------------
/** A flat picture with words: lines [[text, size 0..1 of the height, colour], ...]. w, h in metres. Faces +z. */
export function board(w, h, lines, { ground = '#f3efe6', edge = null, res = 512, paint = null, glow = 0, both = false } = {}) {
  const c = document.createElement('canvas'), k = Math.min(1, h / w); c.width = res; c.height = Math.max(32, Math.round(res * k)); const g = c.getContext('2d'), H = c.height; g.fillStyle = ground; g.fillRect(0, 0, res, H); if (paint) paint(g, res, H); if (edge) { g.strokeStyle = edge; g.lineWidth = H * 0.05; g.strokeRect(H * 0.025, H * 0.025, res - H * 0.05, H - H * 0.05); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; const sum = lines.reduce((s, l) => s + l[1] * 1.25, 0); let y = H / 2 - sum * H / 2; for (const [t, s, col] of lines) { let px = s * H; g.font = `600 ${px}px "Segoe UI", system-ui, sans-serif`; const m = g.measureText(t).width; if (m > res * 0.9) { px *= res * 0.9 / m; g.font = `600 ${px}px "Segoe UI", system-ui, sans-serif`; } g.fillStyle = col || '#1d2a33'; g.fillText(t, res / 2, y + s * H * 0.62); y += s * H * 1.25; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: both ? THREE.DoubleSide : THREE.FrontSide, ...(glow ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow } : {}) })); m.receiveShadow = true; return m;
}

// ---- things --------------------------------------------------------------------------------------------------------------------------
/** Base of everything here. d.props looks after it: update(dt) runs while light is set, remove() takes it away. */
export class Thing {
  constructor(d, x, y, z, yaw = 0) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.group = new THREE.Group(); this.group.position.set(x, y, z); this.group.rotation.y = yaw; this.col = []; this.patch = []; this.gone = false; this.light = null; G.scene.add(this.group); d?.props.push(this); }
  /** World place of a point of this thing: u to its left, v ahead, h up. */
  at(u, v, h = 0, o = {}) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); o.x = this.x + u * c + v * s; o.y = this.y + h; o.z = this.z - u * s + v * c; o.yaw = this.yaw; return o; }
  box(u, v, h, hx, hy, hz, { rot = 0, tag = 'prop', data = null } = {}) { const q = this.at(u, v, h); const c = G.physics.addBox({ x: q.x, y: q.y, z: q.z, rot: this.yaw + rot, hx, hy, hz, tag, data }); this.col.push(c); return c; }
  floor(u, v, h, w, l, o = {}) { const q = this.at(u, v, h); this.patch.push(G.world.addPlatform({ x: q.x, z: q.z, rot: this.yaw, w, d: l, y: q.y, ...o })); }
  ramp(a, b, w, o = {}) { const p = this.at(...a), q = this.at(...b); this.patch.push(G.world.addRamp({ a: [p.x, p.y, p.z], b: [q.x, q.y, q.z], w, ...o })); }
  update() {}
  solid(on = false) { if (!on) { for (const c of this.col) G.physics.remove(c); for (const p of this.patch) G.world.removePatch(p); this.col.length = this.patch.length = 0; } }
  remove() { if (this.gone) return; this.gone = true; this.solid(false); G.scene.remove(this.group); this.group.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); } }); this.lamps?.forEach((l) => l.free?.()); }
}
/** A racing mark on the water, 1.6 m high. It lies on the waves and leans when a wave or a boat pushes it. */
export class Buoy extends Thing {
  constructor(d, x, z, { color = 0xe2571c, num = 0 } = {}) { super(d, x, 0, z, R() * 6); const k = new Kit(); k.turn([[0, -0.5], [0.5, -0.42], [0.72, -0.05], [0.7, 0.22], [0.42, 0.55], [0.3, 1.25], [0.0, 1.32]], { n: 20, color, mat: 'satin' }).ring(0.72, 0.05, { y: 0.02, rx: Math.PI / 2, color: 0x23272b, mat: 'dull', n: 20 }).cyl(0.02, 0.02, 0.9, { y: 1.7, color: 0xb9bdc0, mat: 'metal', n: 6 }).box(0.5, 0.3, 0.012, { y: 2.0, x: 0.26, color: num % 2 ? 0xf3f1ea : color, mat: 'cloth' }).ball(0.06, { y: 2.18, color: 0xfff0cf, mat: 'glow', n: 8 }); this.group.add(k.build()); this.light = { t: 0 }; this.ph = R() * 6; this.lean = 0; this.kick = 0; }
  update(dt) { const y = G.water?.heightAt?.(this.x, this.z); this.y = y > -50 ? y : 0; const p = G.player, d = Math.hypot(p.x - this.x, p.z - this.z); if (d > 400) return; if (d < 5 && p.speed > 4) this.kick = 1; this.kick = Math.max(0, this.kick - dt * 0.5); const t = G.time * 1.3 + this.ph, a = 0.07 + this.kick * 0.5; this.group.position.y = this.y; this.group.rotation.x = Math.sin(t) * a; this.group.rotation.z = Math.sin(t * 0.83 + 1) * a; }
}
/** What is built from a Kit and comes apart when it is hit harder than breaks (m/s). cost: what it was worth. onBreak(this, v, by). */
export class Breakable extends Thing {
  constructor(d, q, make, { hx, hy, hz, breaks = 2.2, mass = 60, cost = 0, name = '', burst = ['smoke'], sound = 'crash_big', onBreak = null, lift = 1.4, tag = 'prop' }) { super(d, q.x, q.y ?? G.world.topAt(q.x, q.z, G.world.baseAt(q.x, q.z) + 1), q.z, q.yaw || 0); this.half = [hx, hy, hz]; this.breaks = breaks; this.mass = mass; this.cost = cost; this.name = name; this.burst = burst; this.sound = sound; this.onBreak = onBreak; this.up = lift; const k = new Kit(), extra = make(k); this.body = k.build(); this.group.add(this.body); if (extra?.isObject3D) this.body.add(extra); this.data = { prop: this, onHit: (h) => this.hit((h.amount || 0) * 0.05, h.by), onCrash: (v, by) => this.hit(v, by) }; this.box(0, 0, hy, hx, hy, hz, { tag, data: this.data }); }
  hit(v, by) { if (this.broken) return true; if (v < this.breaks) return false; this.smash(v, by); return true; }
  smash(v = 5, by = null) {
    if (this.broken) return; this.broken = true; this.solid(false); const [hx, hy, hz] = this.half, a = by ? Math.atan2(this.x - by.x, this.z - by.z) : R() * 6.28, sp = Math.min(v, 9), at = { x: this.x, y: this.y + hy, z: this.z };
    G.audio?.play?.(this.sound, at); for (const b of this.burst) G.fx?.burst?.(b, at.x, at.y, at.z, { n: 14, size: 1.6 }); const off = new THREE.Group(); off.position.set(at.x, at.y, at.z); off.quaternion.copy(this.group.quaternion); this.group.remove(this.body); this.body.position.y = -hy; off.add(this.body); G.scene.add(off); this.loose = off;
    this.phys = G.physics.addBody({ mesh: off, ...at, hx, hy, hz: Math.max(0.07, hz), mass: this.mass, vx: Math.sin(a) * sp * 0.55, vy: this.up + sp * 0.12, vz: Math.cos(a) * sp * 0.55, wx: (R() - 0.5) * 3, wy: (R() - 0.5) * 2, wz: (R() - 0.5) * 3, bounce: 0.15, quat: off.quaternion.toArray(), life: 90, onEnd: () => G.scene.remove(off) }); G.events.emit('smashed', { prop: this, by, v }); this.onBreak?.(this, v, by);
  }
  remove() { if (this.phys) G.physics.removeBody?.(this.phys); if (this.loose) G.scene.remove(this.loose); super.remove(); }
}

/** One stage. Its rules, bars, marks and offers end with it, so that nothing of it turns up in the next one. */
export const part = (run) => async (d, S) => {
  let over = false; const had = new Set(d.watch), marks = new Set(d.marks), ends = [], { gauge, use } = d; d.gauge = (...a) => { const e = gauge.apply(d, a); ends.push(e); return e; }; d.use = (q, l, o = {}) => use.call(d, q, l, { ...o, until: () => over || o.until?.() });
  try { return await run(d, S); } finally { over = true; delete d.gauge; delete d.use; if (!d.dead) { for (const e of ends) e(); d.watch = d.watch.filter((w) => had.has(w)); for (const m of [...d.marks]) if (!marks.has(m)) m.remove(); G.hud?.timer?.(null); } }
};

/** The player stands in a car or boat: d.use does not work there, so this waits for the key itself. */
export async function press(d, key, text, { when = () => true, timeout = Infinity } = {}) { d.help(`${text} {${key}}`, 5); return d.until(() => when() && G.input.pressed(key), { timeout }); }
/** Feet on the ground at a place, never on a roof. */
export const ground = (x, z, yaw = 0, dy = 1) => ({ x, z, y: G.world.topAt(x, z, G.world.baseAt(x, z) + dy), yaw });
/** Play as somebody from here on: changes places at once when both are there, else goes the long way. */
export async function as(d, id) { if (G.leads.current !== id) { const p = G.player, alone = !G.leads.partner; G.leads.lock(null); if (alone) G.leads.join?.({ x: p.x + 1, y: p.y, z: p.z + 1 }); /* the other one may be anywhere in town, and the scene is here */ if (G.leads.partner) G.leads.trade(); if (G.leads.current !== id) await d.be(id, { fast: true }); if (alone) G.leads.leave?.(); } G.leads.lock(id); }
/** Under black: loads the streets round a place when they are far away. */
export async function goTo(d, q, far = 120) { if (Math.hypot(q.x - G.player.x, q.z - G.player.z) > far) await d.bring(q, { hold: true }); else d.place(q); }
