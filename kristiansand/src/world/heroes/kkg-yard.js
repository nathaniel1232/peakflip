// The grounds of the school: forecourt with bicycle stands and bicycles, the terrace in front of the seating stair, benches, flag pole, sand courts. Seen up to 330 m.
// Small things are lent from the street builder (G.street.store), so they share its models, its fading and its draw calls.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Hero } from './hero.js';
import { Shell, SK } from '../shell.js';
import { Bag } from '../street-store.js';
import { WALL } from '../plan.js';
import { GC, rnd } from '../data.js';
import { SURF } from '../heightfield.js';
import * as P from './kkg-plan.js';
import { slab } from './kkg-build.js';
import { box, patch } from './kkg-solid.js';
import { pave } from './kkg-ground.js';

const { toWorld, Y1, ROT, ORG } = P, PI = Math.PI, BIKES = [0x1f2428, 0x9a2f2a, 0x2f5a7a, 0xd9d6cc, 0x3f6b4a, 0xd8a83a, 0x5b6368, 0x7a4a8a, 0x111315];
/** Terrace in front of the south windows: level with the canteen, two steps down to the lawn. */
const T = { u0: -58.4, u1: -13.6, v1: 5.2, y: -0.06 };
export class Yard extends Hero {
  constructor(kkg) {
    const [x, z] = toWorld(-20, 0); super('kkg yard', x, z, { see: 330, touch: 180, r: 40 }); this.kkg = kkg; this.group.position.set(ORG[0], Y1, ORG[1]); this.group.rotation.y = ROT; this.group.updateMatrixWorld(true); this.bag = null; this.seats = [];
    // paving: forecourt from the main entrance around the bicycle stands, the way to the south door, the yard in the corner of the two wings, the strip at the north door
    pave(GC.PAVE, 0, -29.5, 31.5, 0.5); pave(GC.PAVE, -38.2, 5.2, -31.8, 17); pave(GC.PAVE, -64, -40.5, -24.3, -26.1); pave(GC.PAVE, 3.2, 0.5, 9.5, 10.5); pave(GC.SAND, -86, -77, -40, -49);
  }
  clear(Q) { Q(-2, -31, 33, 12); Q(-66, -42, -24, -26); Q(-88, -79, -38, -47); Q(-40, 5, -30, 18); }
  ground(u, v) { const [x, z] = toWorld(u, v); return G.world.baseAt(x, z) - Y1; }
  outside() {
    const S = new Shell(6000), flat = (c) => S.set(0, SK.TRIM, c, 0, 0).size(0, 0), conc = (c = 0xb5b0a6) => S.set(WALL.CONCRETE, SK.WALL, c, 0, 0, 0).size(0.001, 3, 9, 0), g = this.ground.bind(this);
    // terrace with two steps along its whole length, low seat walls at both ends
    conc(0xc2beb4); slab(S, T.u0, -2.6, 0.02, T.u1, T.y, T.v1, 'y-v-'); for (const k of [1, 2]) slab(S, T.u0 + 2, -1.6, T.v1, T.u1 - 0.0, T.y - k * 0.17, T.v1 + k * 0.42, 'y-v-'); conc(); slab(S, T.u0, T.y, 0.4, T.u0 + 0.45, T.y + 0.45, T.v1, 'y-'); slab(S, T.u1 - 0.45, T.y, 0.4, T.u1, T.y + 0.45, T.v1, 'y-'); S.set(WALL.BOARD, SK.TRIM, 0xb98f5e, 0, 0); slab(S, T.u0 - 0.02, T.y + 0.45, 0.38, T.u0 + 0.47, T.y + 0.5, T.v1 + 0.02); slab(S, T.u1 - 0.47, T.y + 0.45, 0.38, T.u1 + 0.02, T.y + 0.5, T.v1 + 0.02);
    // way out of the basement level at the west end, ramp beside the main entrance
    conc(); for (const [u, v, ax] of [[P.LINES.W0, -10, 0], [P.LINES.W0, -23.9, 0], [-12.25, P.LINES.NN, 1], [P.LINES.NU - 1.3, -46.4, 0], [P.LINES.NU - 1.2, -70.25, 0]]) { const y0 = ax ? g(u, v - 1.2) : g(u - 1.2, v), h = -0.02 - y0, n = Math.max(1, Math.round(h / 0.17)); for (let i = 0; i < n; i++) { const o = 0.9 + (n - 1 - i) * 0.32, y = y0 + h * (i + 1) / n; if (ax) slab(S, u - 1.1, y0 - 0.4, v - o, u + 1.1, y, v, 'y-'); else slab(S, u - o, y0 - 0.4, v - 1.1, u, y, v + 1.1, 'y-'); } }
    // seats made of concrete and oak on the forecourt, the drain in front of the doors
    for (const [u, v, a, b] of [[6.2, -28.4, 3.2, 0.5], [2.2, -14, 0.5, 4.2], [2.2, -6.5, 0.5, 4.2]]) { const y = g(u, v); conc(0xc2beb4); slab(S, u - a / 2, y - 0.3, v - b / 2, u + a / 2, y + 0.4, v + b / 2, 'y-'); flat(0x9b7850); slab(S, u - a / 2 - 0.02, y + 0.4, v - b / 2 - 0.02, u + a / 2 + 0.02, y + 0.45, v + b / 2 + 0.02, 'y-'); } flat(0x55595b); slab(S, 0.5, -0.17, -25.6, 0.7, -0.135, -22.2, 'y-');
    // sand courts: edge boards, nets on posts, lines
    for (let k = 0; k < 3; k++) { const v = -54.3 - k * 8.9, u = -63; for (const s of [-1, 1]) { flat(0x3a6ea5); const y = g(u, v); slab(S, u - 8, y + 0.01, v + s * 4 - 0.03, u + 8, y + 0.02, v + s * 4 + 0.03); slab(S, u + s * 8 - 0.03, y + 0.01, v - 4, u + s * 8 + 0.03, y + 0.02, v + 4); flat(0x8f9699); S.box(u, y - 0.2, v + s * 4.6, 0.05, 2.75, 0.05); } const y = g(u, v); flat(0xe0b23e); slab(S, u - 0.012, y + 2.36, v - 4.5, u + 0.012, y + 2.43, v + 4.5); slab(S, u - 0.012, y + 1.43, v - 4.5, u + 0.012, y + 1.49, v + 4.5); flat(0x2f3336); for (let i = -14; i <= 14; i++) slab(S, u - 0.004, y + 1.49, v + i * 0.3 - 0.004, u + 0.004, y + 2.36, v + i * 0.3 + 0.004, 'y-y+'); for (let j = 1; j < 4; j++) slab(S, u - 0.004, y + 1.43 + j * 0.23, v - 4.45, u + 0.004, y + 1.44 + j * 0.23, v + 4.45, 'u-'); } S.set(WALL.BOARD, SK.TRIM, 0x8a6a48, 0, 0); for (const [a, b, c, d] of [[-86.1, -77.1, -39.9, -76.95], [-86.1, -49.05, -39.9, -48.9], [-86.1, -77, -85.95, -49], [-40.05, -77, -39.9, -49]]) slab(S, a, g((a + c) / 2, (b + d) / 2) - 0.3, b, c, g((a + c) / 2, (b + d) / 2) + 0.12, d, 'y-');
    const m = G.houses.mesh(S.done(), 1); m.name = 'kkg yard'; const o = new THREE.Group(); o.add(m, this._sign()); this._things(); return o;
  }
  /** Name of the school in plain dark letters over the main entrance and on the south side. */
  _sign() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#2e3032'; x.font = '500 50px Arial, Helvetica, sans-serif'; x.textBaseline = 'middle'; x.fillText('Kristiansand katedralskole Gimle', 6, 34); const w = x.measureText('Kristiansand katedralskole Gimle').width + 12, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.tex = t;
    const g = new THREE.BufferGeometry(), p = [], n = [], u = [], i = []; const H = 0.46, W = H * w / 64, add = (a, b, c0, d, nn) => { const k = p.length / 3; p.push(...a, ...b, ...c0, ...d); for (let q = 0; q < 4; q++) n.push(...nn); const e = w / 1024; u.push(0, 0, e, 0, e, 1, 0, 1); i.push(k, k + 1, k + 2, k, k + 2, k + 3); }; const y = 7.04, o = 0.412; add([o, y, -8.6], [o, y, -8.6 - W], [o, y + H, -8.6 - W], [o, y + H, -8.6], [1, 0, 0]); add([-13.4, y, o], [-13.4 + W, y, o], [-13.4 + W, y + H, o], [-13.4, y + H, o], [0, 0, 1]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(i); this.mat ||= new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.5 }); this.mat.map = t; const m = new THREE.Mesh(g, this.mat); m.name = 'kkg name'; m.receiveShadow = true; return m;
  }
  /** Bicycles, stands, benches, flag, lamps from the street store. */
  _things() {
    const st = G.street?.store; if (!st || !G.street.ok) { this.late = true; return; } this.late = false; const [bx, bz] = toWorld(0, 0), B = this.bag = new Bag(bx - 128, bz - 128); const R = rnd(41), put = (n, u, v, yaw, o) => { const [x, z] = toWorld(u, v); return B.put(n, x, G.world.baseAt(x, z), z, yaw + ROT, o); };
    // wall loops in four double rows beside the main entrance: nearly every place is taken
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const u = 10.4 + j * 4.7, v = -21.6 + i * 3.6; if (j === 1 && i === 3) continue; put('hoops', u, v, PI / 2); for (let k = 0; k < 5; k++) for (const s of [-1, 1]) if (R() < (j < 2 ? 0.8 : 0.5)) put('bike', u + s * 0.14 + (s > 0 ? 0.42 : -0.42), v - 1.4 + k * 0.7 + s * 0.13, PI / 2 + (s > 0 ? PI : 0) + (R() - 0.5) * 0.16, { p: BIKES[R() * BIKES.length | 0] }); }
    put('flagPole', 5.8, 3.2, 0); { const [x, z] = toWorld(5.8, 3.2); B.put('flag', x, G.world.baseAt(x, z) + 7.75, z, 0); }
    for (const [u, v, y] of [[13, -28.2, 0], [19, -28.2, 0], [28.6, -24, -PI / 2], [-46, -39.4, 0], [-54, -39.4, 0], [-36, 9.8, PI / 2], [-29.6, 12, -PI / 2]]) { put('bench', u, v, y); const [x, z] = toWorld(u, v); this.seats.push({ x, z, y: G.world.baseAt(x, z), rot: y + ROT, kind: 'bench', h: 0.46 }); } for (const [u, v] of [[-52, 12], [-46.5, 14.5], [-24, 13], [-33, -33], [-42, -34.5]]) put('picnic', u, v, R() * 3); for (const [u, v] of [[2.0, -20.2], [-32.4, 6.4], [-32.2, -27.6], [27.5, -28]]) put('bin', u, v, 0); put('info', 3.0, -29.2, PI / 2); for (const [u, v] of [[4.4, 1.2], [6.2, 1.2], [8, 1.2]]) put('bollard', u, v, 0); for (const [u, v] of [[4.2, -18.8], [-56.5, 2.2], [-15.6, 2.2]]) { const q = put('planter', u, v, 0); if (v > 0) q.y = Y1 + T.y; }
    for (const s of st.close(B)) void s; for (const s of st.arm(B)) void s;
  }
  solid(on) {
    if (!on) { for (const c of this.cols) G.physics.remove(c); for (const p of this.pats) G.world.removePatch(p); this.cols = this.pats = null; return; } const g = this.ground.bind(this); this.cols = [box(T.u0, T.u0 + 0.45, -2, T.y + 0.5, 0.4, T.v1, { thin: true }), box(T.u1 - 0.45, T.u1, -2, T.y + 0.5, 0.4, T.v1, { thin: true }), box(T.u0, T.u0 + 2, -2.6, T.y - 0.1, T.v1 - 0.4, T.v1, { thin: true })]; this.pats = [patch(T.u0, 0, T.u1, T.v1, () => T.y, { surface: SURF.PAVE }), patch(T.u0 + 2, T.v1, T.u1, T.v1 + 0.42, () => T.y - 0.17, { surface: SURF.PAVE }), patch(T.u0 + 2, T.v1 + 0.42, T.u1, T.v1 + 0.84, () => T.y - 0.34, { surface: SURF.PAVE })];
    for (const [u, v, a, b] of [[6.2, -28.4, 3.2, 0.5], [2.2, -14, 0.5, 4.2], [2.2, -6.5, 0.5, 4.2]]) { const y = g(u, v); this.cols.push(box(u - a / 2, u + a / 2, y - 0.3, y + 0.45, v - b / 2, v + b / 2, { thin: true })); } for (const [u, v, ax] of [[P.LINES.W0, -10, 0], [P.LINES.W0, -23.9, 0], [-12.25, P.LINES.NN, 1], [P.LINES.NU - 1.3, -46.4, 0], [P.LINES.NU - 1.2, -70.25, 0]]) { const y0 = ax ? g(u, v - 1.2) : g(u - 1.2, v), h = -0.02 - y0, n = Math.max(1, Math.round(h / 0.17)), L = 0.9 + (n - 1) * 0.32; this.pats.push(ax ? patch(u - 1.1, v - L, u + 1.1, v + 0.1, (p, q) => y0 + h * Math.min(1, (q - (v - L)) / (L - 0.9 + 1e-3) + 1 / n)) : patch(u - L, v - 1.1, u + 0.1, v + 1.1, (p) => y0 + h * Math.min(1, (p - (u - L)) / (L - 0.9 + 1e-3) + 1 / n))); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const [x, z] = toWorld(-63, -54.3 - k * 8.9 + s * 4.6); this.cols.push(G.physics.addCylinder({ x, z, y0: 19, y1: 22.4, r: 0.06, thin: true })); } for (const v of [-26.2, -19.8]) { const [x, z] = toWorld(2.85, v); this.cols.push(G.physics.addCylinder({ x, z, y0: 19, y1: 23, r: 0.1, thin: true })); }
  }
  update(dt, x, z) { super.update(dt, x, z); if (this.out && this.late) this._things(); if (!this.out && this.bag) { G.street.store.drop(this.bag); this.bag = null; this.seats.length = 0; this.tex?.dispose(); } }
}
