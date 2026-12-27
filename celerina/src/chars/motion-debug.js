// Stand-in for people.js: a jointed mannequin with the same slot interface. Used by the motion lab and whenever the real
// bodies are missing. Left limbs are blue, right limbs orange, so poses can be read in a still picture.
import * as THREE from 'three';
import { BI, NB, REST } from './skeleton.js';

const MAXS = 320;
/** Tube with round ends through rings [x, y, z, rx, rz] (rest pose metres), y mostly along the tube. */
function tube(rings, col, seg = 14) {
  const pos = [], idx = [], cols = [], c = new THREE.Color(col), n = rings.length; const dir = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const all = []; const p = (i) => new THREE.Vector3(...rings[i].slice(0, 3)); const cap = 4;
  for (let i = 0; i < n; i++) { a.copy(p(Math.max(0, i - 1))); b.copy(p(Math.min(n - 1, i + 1))); dir.subVectors(b, a).normalize(); const r = rings[i]; const add = (off, k) => all.push([p(i).addScaledVector(dir, off), dir.clone(), r[3] * k, r[4] * k]);
    if (i === 0) for (let j = 0; j < cap; j++) { const t = (j / cap) * Math.PI / 2; add(-Math.min(r[3], r[4]) * Math.cos(t), Math.max(0.02, Math.sin(t))); } add(0, 1); if (i === n - 1) for (let j = cap - 1; j >= 0; j--) { const t = (j / cap) * Math.PI / 2; add(Math.min(r[3], r[4]) * Math.cos(t), Math.max(0.02, Math.sin(t))); } }
  for (const [o, d, rx, rz] of all) { u.set(1, 0, 0).addScaledVector(d, -d.x); if (u.lengthSq() < 0.05) u.set(0, 0, 1).addScaledVector(d, -d.z); u.normalize(); v.crossVectors(u, d).normalize(); for (let j = 0; j <= seg; j++) { const t = (j / seg) * Math.PI * 2, q = o.clone().addScaledVector(u, Math.cos(t) * rx).addScaledVector(v, Math.sin(t) * rz); pos.push(q.x, q.y, q.z); cols.push(c.r, c.g, c.b); } }
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < seg; j++) { const k = i * (seg + 1) + j; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function merge(list) { const pos = [], nor = [], col = [], idx = []; let o = 0; for (const g of list) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); for (const i of g.index.array) idx.push(i + o); o += g.attributes.position.count; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; }
function solid(g, col, x = 0, y = 0, z = 0) { g = g.clone(); g.translate(x, y, z); const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); if (!g.index) g.setIndex([...Array(n).keys()]); return g; }

const GREY = 0x9aa3ad, DARK = 0x4a525c, SKIN = 0xd9a884, BLUE = 0x3f7fd0, NAVY = 0x27558f, ORANGE = 0xe08a3a, RUST = 0xa85a1c;
function parts() {
  const at = (n) => REST[BI[n]], out = {}, A = Math.SQRT1_2;
  out.hips = tube([[0, 0.865, 0, 0.12, 0.085], [0, 0.92, -0.005, 0.158, 0.108], [0, 0.99, -0.005, 0.15, 0.102], [0, 1.06, 0, 0.134, 0.094]], DARK);
  out.spine = tube([[0, 1.06, 0, 0.133, 0.094], [0, 1.15, 0.004, 0.134, 0.097], [0, 1.25, 0.004, 0.146, 0.105]], GREY);
  out.chest = merge([tube([[0, 1.24, 0.004, 0.146, 0.105], [0, 1.33, 0.004, 0.165, 0.118], [0, 1.41, -0.004, 0.158, 0.108], [0, 1.465, -0.012, 0.108, 0.078]], GREY), solid(new THREE.BoxGeometry(0.1, 0.09, 0.012), 0xd23b3b, 0, 1.35, 0.122)]);
  out.neck = tube([[0, 1.47, -0.018, 0.052, 0.054], [0, 1.58, 0, 0.05, 0.054]], SKIN);
  { const s = new THREE.SphereGeometry(1, 18, 14); s.scale(0.076, 0.116, 0.096); const hd = solid(s, SKIN, 0, 1.685, 0.012), c = hd.attributes.color, p = hd.attributes.position, h = new THREE.Color(0x3a2a20); for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.735 - (p.getZ(i) - 0.012) * -0.35 || p.getZ(i) < -0.022) c.setXYZ(i, h.r, h.g, h.b);
    out.head = merge([hd, solid(new THREE.ConeGeometry(0.016, 0.045, 8).rotateX(Math.PI / 2 + 0.5), SKIN, 0, 1.676, 0.118), solid(new THREE.SphereGeometry(0.011, 8, 6), 0x101418, 0.03, 1.702, 0.097), solid(new THREE.SphereGeometry(0.011, 8, 6), 0x101418, -0.03, 1.702, 0.097)]); }
  out.jaw = tube([[0, 1.625, 0.03, 0.045, 0.045], [0, 1.6, 0.075, 0.026, 0.022]], SKIN, 10);
  for (const [n, s, c, d] of [['L', 1, BLUE, NAVY], ['R', -1, ORANGE, RUST]]) {
    const cl = at('clav' + n), ar = at('arm' + n), fo = at('fore' + n), ha = at('hand' + n), fi = at('fingers' + n), th = at('thumb' + n), tg = at('thigh' + n), sh = at('shin' + n), ft = at('foot' + n), to = at('toe' + n);
    out['clav' + n] = tube([[cl[0] + 0.02 * s, cl[1] - 0.025, cl[2], 0.05, 0.06], [ar[0], ar[1] - 0.004, ar[2], 0.062, 0.062]], c);
    out['arm' + n] = tube([[...ar, 0.056, 0.056], [ar[0] * 0.5 + fo[0] * 0.5, ar[1] * 0.5 + fo[1] * 0.5, ar[2], 0.05, 0.052], [...fo, 0.041, 0.041]], c);
    out['fore' + n] = tube([[...fo, 0.042, 0.042], [fo[0] * 0.7 + ha[0] * 0.3, fo[1] * 0.7 + ha[1] * 0.3, fo[2], 0.043, 0.043], [...ha, 0.029, 0.029]], d);
    out['hand' + n] = tube([[...ha, 0.026, 0.02], [ha[0] * 0.4 + fi[0] * 0.6, ha[1] * 0.4 + fi[1] * 0.6, ha[2], 0.018, 0.043], [...fi, 0.016, 0.042]], SKIN, 10);
    out['fingers' + n] = tube([[...fi, 0.015, 0.04], [fi[0] + 0.045 * A * s, fi[1] - 0.045 * A, fi[2], 0.013, 0.037], [fi[0] + 0.082 * A * s, fi[1] - 0.082 * A, fi[2], 0.009, 0.03]], SKIN, 10);
    out['thumb' + n] = tube([[...th, 0.014, 0.014], [th[0] + 0.032 * s, th[1] - 0.034, th[2] + 0.03, 0.011, 0.011]], SKIN, 8);
    out['thigh' + n] = tube([[tg[0] - 0.004 * s, tg[1] - 0.01, tg[2], 0.083, 0.088], [tg[0], 0.72, 0.004, 0.073, 0.08], [...sh, 0.053, 0.056]], c);
    out['shin' + n] = tube([[...sh, 0.054, 0.057], [sh[0], 0.36, -0.014, 0.053, 0.06], [ft[0], ft[1] + 0.02, ft[2], 0.037, 0.043]], d);
    out['foot' + n] = tube([[ft[0], 0.052, -0.055, 0.036, 0.05], [ft[0], 0.052, 0.02, 0.04, 0.05], [to[0], 0.036, to[2], 0.046, 0.035]], 0x2b2f36, 12);
    out['toe' + n] = tube([[to[0], 0.034, to[2], 0.045, 0.033], [to[0], 0.028, to[2] + 0.05, 0.038, 0.026]], 0x2b2f36, 12);
  }
  for (const k in out) { const r = REST[BI[k]]; out[k].translate(-r[0], -r[1], -r[2]); } return out;
}
function items() {
  const box = (w, h, d, c, x = 0, y = 0, z = 0) => solid(new THREE.BoxGeometry(w, h, d), c, x, y, z), cyl = (r0, r1, h, c, x = 0, y = 0, z = 0) => solid(new THREE.CylinderGeometry(r0, r1, h, 10), c, x, y, z), o = {};
  const ski = (c) => { const g = new THREE.BoxGeometry(0.07, 0.014, 1.7, 1, 1, 34), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) + 0.05, w = 0.86 + 0.5 * Math.pow(Math.abs(z) / 0.85, 1.6); let y = p.getY(i) - 0.045; if (z > 0.68) y += Math.pow((z - 0.68) / 0.22, 2) * 0.09; if (z < -0.75) y += Math.pow((-z - 0.75) / 0.1, 2) * 0.02; p.setXYZ(i, p.getX(i) * w, y, z); } g.computeVertexNormals(); return merge([solid(g, c), box(0.06, 0.035, 0.1, 0x222222, 0, -0.02, 0.15), box(0.06, 0.05, 0.08, 0x222222, 0, -0.012, -0.15)]); };
  o.ski_L = ski(0x2a62b8); o.ski_R = ski(0xc05a18);
  const pole = (c) => merge([cyl(0.008, 0.006, 1.2, c, 0, -0.6, 0), cyl(0.017, 0.015, 0.13, 0x111111, 0, 0, 0), cyl(0.034, 0.034, 0.008, 0x111111, 0, -1.13, 0)]); o.pole_L = pole(0x2a62b8); o.pole_R = pole(0xc05a18);
  o.snowboard = merge([box(0.27, 0.014, 1.55, 0x9a3fb0, 0, -0.045, 0)]); o.beer = merge([cyl(0.04, 0.034, 0.15, 0xe0a52a, 0, 0.02, 0), cyl(0.042, 0.042, 0.03, 0xffffff, 0, 0.1, 0)]); o.shot_glass = cyl(0.02, 0.016, 0.06, 0xe8f0f6); o.champagne = merge([cyl(0.022, 0.012, 0.13, 0xf0d890, 0, 0.09, 0), cyl(0.004, 0.004, 0.09, 0xffffff, 0, -0.01, 0)]); o.cocktail = o.champagne; o.phone = box(0.012, 0.15, 0.075, 0x15181c, 0, 0.02, 0); o.snowball = solid(new THREE.SphereGeometry(0.045, 10, 8), 0xf4f8ff, 0, 0, 0.01);
  o.pistol = merge([box(0.026, 0.035, 0.19, 0x22252a, 0, 0.045, 0.08), box(0.026, 0.1, 0.045, 0x22252a, 0, -0.01, 0)]); o.flare_gun = o.pistol; o.shotgun = merge([box(0.035, 0.05, 0.75, 0x2a2420, 0, 0.03, 0.28), box(0.035, 0.09, 0.3, 0x5a3a20, 0, -0.02, -0.18)]); o.baton = cyl(0.014, 0.014, 0.55, 0x18181a, 0, 0.2, 0); o.club_ski = merge([box(0.07, 1.6, 0.014, 0xc05a18, 0, 0.45, 0)]); o.wrench = cyl(0.014, 0.02, 0.34, 0x8a9096, 0, 0.12, 0); o.torch = cyl(0.026, 0.018, 0.2, 0x222222, 0, 0.05, 0); o.microphone = merge([cyl(0.013, 0.01, 0.16, 0x222222), solid(new THREE.SphereGeometry(0.026, 10, 8), 0x888888, 0, 0.1, 0)]);
  o.bag = box(0.12, 0.36, 0.3, 0x6a4a30, 0, 0, 0.2); o.cash = box(0.02, 0.07, 0.14, 0x4f8f5a, 0, 0, 0.03); o.cigarette = cyl(0.004, 0.004, 0.08, 0xffffff, 0, 0.02, 0.08); o.binoculars = box(0.12, 0.05, 0.1, 0x222222, 0, 0.03, 0.02); o.walkie = box(0.03, 0.15, 0.05, 0x222222, 0, 0.03, 0); o.flag = merge([cyl(0.009, 0.009, 1.2, 0x999999, 0, 0.4, 0), box(0.01, 0.35, 0.5, 0xd02020, 0, 0.8, 0.25)]); o.mug = cyl(0.04, 0.036, 0.09, 0xd8d0c0); o.tray = box(0.012, 0.3, 0.3, 0xaaaaaa, 0.035, 0, 0.03); o.suitcase = box(0.18, 0.62, 0.46, 0x5a3322, 0, 0, 0.28); o.backpack = box(0.3, 0.42, 0.16, 0x3a5a3a); o.fire_extinguisher = cyl(0.07, 0.07, 0.42, 0xc02020, 0, -0.2, 0);
  { const tube = (r, h, c, z) => solid(new THREE.CylinderGeometry(r, r, h, 18).rotateX(Math.PI / 2), c, 0, 0, z); o.charge = merge([tube(0.09, 0.34, 0xe2571c, 0.25), tube(0.093, 0.03, 0x15181b, 0.15), box(0.05, 0.1, 0.12, 0x20262b, 0.09, 0, 0.22), solid(new THREE.SphereGeometry(0.014, 8, 6), 0xff2a1a, 0.12, 0, 0.19), box(0.014, 0.1, 0.014, 0x20262b), box(0.008, 0.008, 0.09, 0x20262b, 0, 0.05, 0.045), box(0.008, 0.008, 0.09, 0x20262b, 0, -0.05, 0.045)]); } // hangs from a wire handle
  return o;
}

let seq = 0;
class Slot {
  constructor(o, look, tier) { this.o = o; this.id = seq++; this.look = look; this.tier = tier; this.world = new Float32Array(NB * 16); this.visible = true; this.dirty = false; this.x = this.y = this.z = 0; this.face = { blink: 0, mouth: 0, smile: 0, brow: 0, lookX: 0, lookY: 0, cold: 0 }; this.snow = 0; this.items = []; this.tint = null; }
  setLook(l) { this.look = l; }
}
/** Plain shapes for skis, poles and hand props. Also stands in for models that gear.js does not have (yet). has(name): already drawn elsewhere. */
export class DebugGear {
  constructor(parent, has = null) {
    const it = items(), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }); this.items = {}; this.list = [];
    for (const k in it) { if (has?.(k)) continue; const im = new THREE.InstancedMesh(it[k], m, MAXS); im.name = 'spare ' + k; im.frustumCulled = false; im.castShadow = true; im.count = 0; im.visible = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(im); this.items[k] = im; this.list.push(im); }
  }
  update(slots) {
    const L = this.list; for (let i = 0; i < L.length; i++) L[i].count = 0;
    for (let i = 0; i < slots.length; i++) { const s = slots[i], t = s.items; if (!s.visible) continue; for (let j = 0; j < t.length; j++) { const im = this.items[t[j].name]; if (im && im.count < MAXS) im.instanceMatrix.array.set(t[j].m, im.count++ * 16); } }
    for (let i = 0; i < L.length; i++) { const im = L[i]; im.visible = im.count > 0; if (im.visible) im.instanceMatrix.needsUpdate = true; }
  }
}
export class DebugPeople {
  constructor(renderer, scene) {
    this.slots = []; this.scene = scene; const m = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), p = parts(); this.parts = []; this.group = new THREE.Group(); this.group.name = 'debug-people'; scene.add(this.group);
    for (const k in p) { const im = new THREE.InstancedMesh(p[k], m, MAXS); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); this.parts.push({ im, b: BI[k] }); }
    this.gear = new DebugGear(this.group);
  }
  async load() { return this; }
  add(look, tier) { const s = new Slot(this, look, tier); this.slots.push(s); return s; }
  remove(s) { const i = this.slots.indexOf(s); if (i >= 0) this.slots.splice(i, 1); }
  update() {
    let n = 0; const W = new THREE.Color(1, 1, 1);
    for (const s of this.slots) { if (!s.visible || n >= MAXS) continue; for (const p of this.parts) { p.im.instanceMatrix.array.set(s.world.subarray(p.b * 16, p.b * 16 + 16), n * 16); p.im.setColorAt(n, s.tint || W); } n++; }
    for (const p of this.parts) { p.im.count = n; p.im.instanceMatrix.needsUpdate = true; if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true; } this.gear.update(this.slots);
  }
}
