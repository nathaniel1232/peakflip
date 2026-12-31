// Things lying about that can be picked up, swung and thrown: oars, umbrellas, fishing rods, frying pans, chairs. Their models, who holds
// them (also other people), and where they lie. The hand frame is the one of gear.js: +y along the thumb, +z over the knuckles.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { addLadder } from './climb.js';
import { CARRY } from '../chars/motion-hold.js';
import { PALM } from '../chars/pose.js';

// ---- small models: boxes and turned shapes with a colour per part -------------------------------------------------------------
const C = new THREE.Color(), M = new THREE.Matrix4(), E = new THREE.Euler();
function build(parts) { // [geometry, colour, [x, y, z], [rx, ry, rz]]
  let n = 0; const L = parts.map(([g, col, p = [0, 0, 0], r = [0, 0, 0]]) => { const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(M.makeRotationFromEuler(E.set(...r)).setPosition(...p)); n += q.attributes.position.count; return [q, col]; }), P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3); let o = 0;
  for (const [q, col] of L) { P.set(q.attributes.position.array, o * 3); N.set(q.attributes.normal.array, o * 3); C.set(col); for (let i = 0; i < q.attributes.position.count; i++) { K[(o + i) * 3] = C.r; K[(o + i) * 3 + 1] = C.g; K[(o + i) * 3 + 2] = C.b; } o += q.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.computeBoundingSphere(); return g;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), WOOD = 0xa9794a, DARK = 0x2a2c2f, STEEL = 0x9da2a6;
const SHAPES = {
  oar: () => [[cyl(0.02, 0.022, 1.5), WOOD, [0, 0.42, 0]], [box(0.15, 0.5, 0.018), 0xb88853, [0, 1.38, 0]], [box(0.152, 0.13, 0.02), 0xb23a2a, [0, 1.6, 0]], [cyl(0.026, 0.026, 0.12), DARK, [0, 0.5, 0]], [cyl(0.018, 0.016, 0.14), 0x8b6238, [0, -0.38, 0]]],
  rod: () => [[cyl(0.012, 0.014, 0.42), 0xc49a62, [0, -0.02, 0]], [cyl(0.0035, 0.009, 1.7, 6), 0x23364a, [0, 1.03, 0]], [cyl(0.03, 0.03, 0.05, 14), DARK, [0, 0.12, 0.05], [0, 0, Math.PI / 2]], [box(0.006, 0.05, 0.05), STEEL, [0.035, 0.12, 0.06]], ...[0.5, 0.9, 1.3, 1.7].map((y) => [new THREE.TorusGeometry(0.011, 0.002, 5, 8), STEEL, [0, y, 0.012], [Math.PI / 2, 0, 0]])],
  umbrella: () => [[cyl(0.007, 0.007, 0.86, 8), STEEL, [0, 0.4, 0]], [lathe([[0.008, 0.18], [0.034, 0.22], [0.03, 0.5], [0.014, 0.8], [0.006, 0.84]], 9), 0x1f4b6e], [new THREE.TorusGeometry(0.035, 0.009, 7, 10, Math.PI), 0x6b4326, [0.035, -0.03, 0], [Math.PI, 0, 0]], [cyl(0.004, 0.002, 0.07, 6), STEEL, [0, 0.87, 0]]],
  pan: () => [[cyl(0.011, 0.013, 0.2), DARK, [0, 0, 0]], [box(0.02, 0.03, 0.012), STEEL, [0, 0.11, 0]], [lathe([[0, -0.004], [0.115, -0.004], [0.138, 0.034], [0.142, 0.034], [0.119, -0.011], [0, -0.011]], 22), 0x3a3c3f, [0, 0.255, 0], [Math.PI / 2, 0, 0]]],
  chair: () => [[box(0.4, 0.03, 0.4), 0xc9ced2, [0, 0.12, 0.12], [0.5, 0, 0]], ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => [cyl(0.012, 0.012, 0.46, 7), STEEL, [x, 0.12 + 0.25 * Math.cos(0.5) + z * -0.48, 0.12 + 0.2 + z * 0.88], [0.5, 0, 0]]), [box(0.4, 0.05, 0.025), 0xc9ced2, [0, 0.0, -0.2], [0.5, 0, 0]], [box(0.4, 0.05, 0.025), 0xc9ced2, [0, -0.13, -0.27], [0.5, 0, 0]], [cyl(0.012, 0.012, 0.5, 7), STEEL, [-0.19, -0.02, -0.19], [0.5, 0, 0]], [cyl(0.012, 0.012, 0.5, 7), STEEL, [0.19, -0.02, -0.19], [0.5, 0, 0]]],
  shrimps: () => [[lathe([[0, -0.06], [0.04, -0.055], [0.05, 0.02], [0.044, 0.075], [0.052, 0.09]], 8), 0xd9d2bf], ...[[0.02, 0.085, 0.01], [-0.02, 0.09, 0.015], [0, 0.095, -0.02], [0.025, 0.09, -0.02]].map((p, i) => [new THREE.TorusGeometry(0.016, 0.008, 5, 7, 4), 0xe88a66, p, [i, i * 2, 0]])],
  rifle: () => [[box(0.03, 0.05, 0.5), 0x6a4427, [0, -0.005, 0.2]], [box(0.034, 0.1, 0.3), 0x6a4427, [0, -0.045, -0.2], [0.12, 0, 0]], [cyl(0.009, 0.011, 0.62), DARK, [0, 0.035, 0.52], [Math.PI / 2, 0, 0]], [cyl(0.018, 0.018, 0.24, 12), DARK, [0, 0.085, 0.06], [Math.PI / 2, 0, 0]], [cyl(0.024, 0.018, 0.05, 12), DARK, [0, 0.085, 0.2], [Math.PI / 2, 0, 0]], [box(0.022, 0.06, 0.08), DARK, [0, -0.045, 0.04]]],
};
/** half sizes for the loose body, uses before it gives up, sound of a blow, words */
export const THINGS = {
  oar: { h: [0.06, 1.0, 0.03], uses: 16, snd: 'hit_wood', name: 'Oar', mid: 0.6 }, rod: { h: [0.03, 0.9, 0.04], uses: 6, snd: 'hit_whip', name: 'Fishing rod', mid: 0.7 }, umbrella: { h: [0.04, 0.44, 0.04], uses: 5, snd: 'hit_soft', name: 'Umbrella', mid: 0.4 },
  pan: { h: [0.14, 0.24, 0.03], uses: 60, snd: 'hit_pan', name: 'Frying pan', mid: 0.14 }, chair: { h: [0.2, 0.32, 0.24], uses: 3, snd: 'hit_wood', name: 'Folding chair', mid: 0.05 }, bottle: { item: true, h: [0.045, 0.13, 0.045], uses: 1, snd: 'punch', name: 'Bottle', mid: 0 }, shrimps: { h: [0.05, 0.08, 0.05], uses: 1, snd: 'hit_soft', name: 'Bag of shrimps', mid: 0 }, rifle: { h: [0.03, 0.08, 0.5], uses: 1e9, snd: 'hit_wood', name: 'Hunting rifle', mid: 0 },
};
SHAPES.bottle = () => [[lathe([[0, -0.12], [0.036, -0.118], [0.037, 0.02], [0.034, 0.045], [0.014, 0.08], [0.013, 0.125], [0.016, 0.128], [0, 0.13]], 14), 0x1f3a22], [cyl(0.0375, 0.0375, 0.07, 14), 0xe8dfc8, [0, -0.05, 0]]];
// how the arm carries them: over the shoulder, at the side, in front
Object.assign(CARRY, { oar: { p: [0.02, -0.2, 0.16], t: [0.1, 0.78, -0.62], k: [-0.3, 0.55, 0.6], c: 0.9, w: 0.92 }, chair: { p: [0.08, -0.36, 0.16], t: [0.1, 0.9, 0.3], k: [-0.2, -0.3, 0.9], c: 0.95, w: 0.9 }, rod: { p: [0.05, -0.36, 0.22], t: [0.05, 0.85, 0.5], k: [-0.2, -0.4, 0.9], c: 0.9, w: 0.8 }, umbrella: { p: [0.08, -0.46, 0.12], t: [0, 0.35, 0.93], k: [0, -0.93, 0.35], c: 0.9, w: 0.7 }, pan: { p: [0.08, -0.42, 0.18], t: [-0.1, 0.5, 0.85], k: [-0.1, -0.85, 0.5], c: 0.9, w: 0.7 }, shrimps: { p: [0.07, -0.32, 0.22], t: 'up', k: [-0.4, 0, 0.9], c: 0.6, w: 0.7 }, rifle: CARRY.shotgun }, CARRY.oar && { oar: CARRY.oar });

const PM = new THREE.Matrix4().fromArray(PALM[1]), H = new THREE.Matrix4();
export class Things {
  constructor(scene) {
    this.scene = scene; this.geo = {}; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }); this.list = []; this.held = []; this.pool = {}; this._t = 0; this._spots = null;
    G.late?.add?.(() => this.late()); G.events.on('room-open', (r) => this._room(r)); G.events.on('ko', (e) => this._lost(e.target)); G.events.on('death', (e) => this._lost(e.target));
  }
  shape(k) { return this.geo[k] || (this.geo[k] = build(SHAPES[k]())); }
  mesh(k) { const m = new THREE.Mesh(this.shape(k), this.mat); m.castShadow = true; m.receiveShadow = true; m.name = 'thing-' + k; return m; }
  /** Puts a thing into the world. o = { x, y, z, yaw, vx, vy, vz, ammo, life }. It can be picked up with the use key. */
  add(k, o) {
    const T = THINGS[k]; if (!T) return null; if (this.list.length > 40) this.remove(this.list.find((q) => !q.keep) || this.list[0]); const mesh = this.mesh(k), lying = o.lying ?? true, yaw = o.yaw ?? Math.random() * 6.28, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(lying ? Math.PI / 2 : 0, yaw, 0, 'YXZ')); this.scene.add(mesh);
    const it = { k, mesh, uses: o.uses ?? T.uses, ammo: o.ammo || 0, x: o.x, y: o.y, z: o.z, t: 0, keep: !!o.keep, life: o.life ?? Infinity }; const b = it.body = G.physics?.addBody({ mesh, x: o.x, y: o.y + 0.12, z: o.z, hx: T.h[0], hy: T.h[1], hz: T.h[2], mass: 2.5, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, wx: o.vx ? 4 : 0, wz: o.vz ? 5 : 0, quat: [q.x, q.y, q.z, q.w], bounce: 0.3, friction: 0.6, onHit: (v) => G.audio?.play(k === 'pan' ? 'hit_pan' : 'crash_small', { x: it.x, y: it.y, z: it.z, vol: Math.min(0.5, v * 0.07), rate: 1.4 }) });
    mesh.position.set(o.x, o.y + 0.12, o.z); mesh.quaternion.copy(q); it.offer = G.interact?.add({ ref: it, r: 1.5, h: 1.6, key: 'use', prio: 0.05, label: `Pick up the ${T.name.toLowerCase()}`, when: (p) => p.mode === 'foot' && !p.act && !p.disarmed && !p.vehicle, act: (p) => this.pick(it, p) }); this.list.push(it); if (!b) it.body = it; return it;
  }
  pick(it, p) { if (it.gone) return; p.char?.play('pickup', { fade: 0.15 }); p.busy = 0.45; G.after(0.32, () => { if (it.gone) return; const w = G.weaponsTable?.[it.k === 'shrimps' ? 'snowball' : it.k]; this.remove(it); if (!w) return; const id = it.k === 'shrimps' ? 'snowball' : it.k, old = p.weapon; if (THINGS[old] && old !== 'bottle' && old !== id && !G.weaponsTable[old].gun) p.dropWeapon?.(false); const h = p.give(id, it.ammo); h.uses = it.uses; p.equip(id); G.audio?.play('cloth', { vol: 0.4 }); G.events.emit('pickup', { kind: it.k }); }); }
  remove(it) { if (!it || it.gone) return; it.gone = true; const i = this.list.indexOf(it); if (i >= 0) this.list.splice(i, 1); this.scene.remove(it.mesh); if (it.body !== it) G.physics?.removeBody(it.body); G.interact?.remove(it.offer); }
  update(dt) {
    const p = G.player; for (let i = this.list.length - 1; i >= 0; i--) { const it = this.list[i]; it.t += dt; if (it.body !== it) { it.x = it.body.x; it.y = it.body.y; it.z = it.body.z; } const w = G.world.waterAt?.(it.x, it.z); if (w !== undefined && w > -Infinity && it.y < w - 0.02 && it.body.vy !== undefined) { it.body.vy += (it.k === 'pan' || it.k === 'rifle' ? 2 : 16) * dt; it.body.vx *= 1 - dt; it.body.vy *= 1 - 2.5 * dt; it.body.vz *= 1 - dt; it.body.asleep = false; } if (p && it.t > it.life && Math.hypot(it.x - p.x, it.z - p.z) > 25) this.remove(it); else if (!it.keep && p && Math.hypot(it.x - p.x, it.z - p.z) > 260) this.remove(it); }
    this._t -= dt; if (this._t < 0) { this._t = 1.5; this._seed(p); this._rungs(p); }
  }
  /** Draws what people hold when gear.js has no model for it. */
  late() {
    let n = 0; const own = G.chars?.people?.partId || {}; for (const c of G.chars?.list || []) { const k = c.itemR; if (!k || !SHAPES[k] || own['item:' + k] !== undefined || !c.visible || c.lod > 2) continue; let h = this.held[n]; if (!h || h.k !== k) { if (h) this.scene.remove(h.m); h = this.held[n] = { k, m: this.mesh(k) }; h.m.matrixAutoUpdate = false; this.scene.add(h.m); } n++; const it = c.slot?.items?.find((q) => q.name === k); if (it) h.m.matrix.fromArray(it.m); else { c.bone('handR', H); h.m.matrix.multiplyMatrices(H, PM); } h.m.matrixWorldNeedsUpdate = true; h.m.visible = true; if (n > 12) break; }
    for (let i = n; i < this.held.length; i++) this.held[i].m.visible = false;
  }
  /** Somebody goes down: what was in the hand lies on the ground. */
  _lost(o) { if (!o || o.isPlayer || !o.weaponId || o.gaveUp) return; const k = THINGS[o.weaponId] ? o.weaponId : null; if (!k) return; o.gaveUp = true; this.add(k, { x: o.x + 0.4, y: o.y + 0.8, z: o.z, vx: 1, vy: 1.5, life: 60 }); o.weaponId = null; o.take?.(null); }
  // ---- where they lie ------------------------------------------------------------------------------------------------------
  _room(r) {
    const A = r.anchors || {}, L = { bar: ['bottle', 'chair'], safehouse: ['pan', 'umbrella'], garage: ['oar'], hut: ['oar'], cabin: ['oar', 'pan'], kitchen: ['pan'], depot: ['umbrella'], lobby: ['umbrella'] }[r.kind]; if (!L) return; const at = [A.things, A.props, A.backdoor, A.wardrobe, A.entry].flat().filter(Boolean); L.forEach((k, i) => { const q = at[i % Math.max(1, at.length)]; if (!q) return; const s = (i ? 1 : -1) * 0.9, a = q.rot || 0, x = q.x + Math.cos(a) * s, z = q.z - Math.sin(a) * s; if (r.outline || G.rooms?.has?.(r, { x, y: q.y + 0.2, z })) { const it = this.add(k, { x, y: q.y, z, keep: true }); if (it) (r._things ||= []).push(it); } }); const off = G.events.on('room-close', (c) => { if (c !== r) return; off(); for (const it of r._things || []) this.remove(it); r._things = null; });
  }
  /** The yellow ladders along the quays belong to the harbour: those near enough can be climbed. */
  _rungs(p) {
    const K = G.coast?.harbour?.packs; if (!p || !K) return; const on = this.rungs || (this.rungs = new Map()); for (const H of K.values()) { if (!H.done) continue; const L = H._rungs || (H._rungs = H.things.filter((q) => q.k === 'ladder')); for (const q of L) { if (on.has(q) || Math.abs(q.x - p.x) > 45 || Math.abs(q.z - p.z) > 45) continue; const yaw = q.yaw + Math.PI, s = Math.sin(yaw), c = Math.cos(yaw), w = G.world.waterAt(q.x - s * 0.8, q.z - c * 0.8), y1 = G.world.topAt(q.x + s * 0.5, q.z + c * 0.5, q.y + 0.4, 0.3); if (!(w > -100) || y1 < w + 0.35) { on.set(q, []); continue; } on.set(q, addLadder({ x: q.x, z: q.z, yaw, y0: Math.max(w, q.y - 2.6), y1 })); } }
    for (const [q, L] of on) if (Math.abs(q.x - p.x) > 70 || Math.abs(q.z - p.z) > 70) { for (const it of L) G.interact?.remove(it); on.delete(q); }
  }
  /** Outside: an oar at some berths, a rod on some jetties, an umbrella by the beach. One place in five, always the same ones. */
  _seed(p) {
    if (!p || !G.coast) return; const B = G.coast.berths; if (!B?.length) return; this._used ||= new Set(); for (let i = 0; i < B.length; i++) { const b = B[i], x = b.jx ?? b.x, z = b.jz ?? b.z, d = Math.hypot(x - p.x, z - p.z); if (d > 70 || d < 12) continue; const id = Math.round(x) * 40009 + Math.round(z), h = Math.abs(Math.sin(id * 0.7131) * 9973) % 1; if (h > 0.22 || this._used.has(id)) continue; this._used.add(id); const y = G.world.topAt(x, z, (b.jy ?? 0.6) + 0.7, 0.2); if (y < 0.15 || this.list.some((q) => Math.hypot(q.x - x, q.z - z) < 25)) continue; this.add(h < 0.13 ? 'oar' : 'rod', { x, y: y + 0.05, z }); return; }
  }
}
