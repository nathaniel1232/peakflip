// Justvik kirke, 1996: yellow brick, a high middle under a lantern of glass, four gabled bays, a wing for the altar and a free-standing bell tower of steel.
// Frame: x along the church to the north east (altar), z to the south east (parking, main door), y = 0 the floor.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { SURF } from '../heightfield.js';
import { limitShadow } from '../../render/shadows.js';
import { WALL, ROOF } from '../plan.js';
import { earcut } from '../../../vendor/earcut.js';
import { Hero } from './hero.js';
import { Frame, Kit, kitMat, Solids, Cards, Panes, STAINED, Shell, SK, Walls, Doors, slab, shellGroup, LAMP, bx, bar, kitGroup, night } from './justvik-kit.js';

const BRICK = 0xd3b777, LIME = 0xefe9da, ROOFC = 0x4b4d4f, WOODC = 0xb98d58, FL = 0.42, EH = 3.9, T = 0.3;
const O = [[-16.2, -5.4], [-9.1, -5.4], [-9.1, -7.45], [-7.25, -7.45], [-7.25, -9.3], [-2.05, -9.3], [-2.05, -7.87], [2.05, -7.87], [2.05, -9.3], [7.25, -9.3], [7.25, -7.45], [9.1, -7.45], [9.1, -5.4], [16.2, -5.4], [16.2, 5.4], [9.1, 5.4], [9.1, 7.45], [7.25, 7.45], [7.25, 9.3], [2.05, 9.3], [2.05, 7.87], [-2.05, 7.87], [-2.05, 9.3], [-7.25, 9.3], [-7.25, 7.45], [-9.1, 7.45], [-9.1, 5.4], [-16.2, 5.4]];
// roof: the hip over the middle, wings along x, bays along z; the same surfaces a hand lower are the ceiling
const HX = 9.45, HZ = 7.8, LX = 2.6, LZ = 2.1, HY = 8.7, KX = (HY - EH) / (HX - LX), KZ = (HY - EH) / (HZ - LZ), WZ = 5.75, WK = 0.72, WR = EH + WZ * WK, WX = HX - (WR - EH) / KX, BC = 4.65, BW = 2.9, BK = 0.72, BR = EH + BW * BK, BZ = HZ - (BR - EH) / KZ;

export class Church extends Hero {
  constructor(o) {
    super('justvik-kirke', -454.8, -6712.5, { see: 1100, touch: 160, enter: 32, r: 18 }); this.o = o; const F = this.F = new Frame(-454.8, 8.02 + FL, -6712.5, 0.6357); this.X = new Solids(F); this.XI = new Solids(F); this.tower = [-13.5, 12.6];
    o.spots.church = F.spot(0, 11.4, Math.PI, -0.2); o.spots.altar = F.spot(8.8, 0, Math.PI / 2); this._layout();
  }
  clear(p) { this.o.bare(p, this.F.wx(this.tower[0], this.tower[1]), this.F.wz(this.tower[0], this.tower[1]), 6); }
  _layout() {
    const X = this.X, G0 = (u, v) => this.F.g(u, v); void G0; X.poly(O, 0, SURF.FLOOR); X.floor(17.2, 0, 2.4, 2.2, 0, SURF.FLOOR); X.floor(0, 9.15, 4.1, 2.7, 0, SURF.PAVE); X.ramp([0, 0, 10.45], [0, -0.36, 14], 4.1, SURF.PAVE, 0.05);
    for (const [a, b, c, d] of [[1, 2, 2.6, 8.4]]) { void a; void b; void c; void d; } // roof as a block that stops balls and birds
    X.box(0, 5.6, 0, 6, 1.6, 5); for (const s of [-1, 1]) { X.box(s * 13, 4.9, 0, 3.4, 1, 3.2); } const t = this.tower; for (const a of [-0.95, 0.95]) for (const b of [-0.95, 0.95]) X.post(t[0] + a, t[1] + b, 0.12, -1.5, 15);
  }
  solid(on) { this.X.set(on); }

  outside() {
    const out = this.F.group(), S = new Shell(), K = new Kit(), P = new Panes(), SG = new Panes(), C = new Cards(); this.cv = SG; const W = this.W = new Walls(S, K, P, null); W.frame = 0x4a4d4e; const first = !this.walled; if (first) { this.walled = true; W.X = this.X; } // colliders only once
    const win = (s, w, y, h, o = {}) => ({ s, w, y, h, k: 'window', nx: 3, ny: 2, ...o }), L = { out: [WALL.BRICK, BRICK], in: [WALL.PLASTER, LIME], t: T, seed: 7, v0: 1 };
    const bay = [win(2.6, 2.7, 0.7, 2.75)], opens = { 0: [win(2.3, 1.1, 0.9, 1.7, { nx: 1, ny: 1 }), win(5, 1.1, 0.9, 1.7, { nx: 1, ny: 1 })], 4: bay, 8: bay, 6: [win(2.05, 1.5, 0.7, 2.75, { nx: 2 })], 12: [win(3.5, 0.7, 0.6, 2.9, { nx: 1 }), win(5.3, 0.7, 0.6, 2.9, { nx: 1 })], 14: [win(1.8, 0.7, 0.6, 2.9, { nx: 1 }), win(3.6, 0.7, 0.6, 2.9, { nx: 1 })], 18: bay, 22: bay, 20: [{ s: 2.05, w: 3.1, y: 0, h: 2.75, k: 'door', nx: 1, top: 2.2, id: 'main' }], 26: [win(2.1, 1.1, 0.9, 1.7, { nx: 1, ny: 1 }), win(4.8, 1.1, 0.9, 1.7, { nx: 1, ny: 1 })] };
    W.outline(O, 0, EH, opens, { ...L, skip: [13, 27] }); // the two ends follow with their gables
    S.set(0, SK.BASE, 0x8f8c84); for (let i = 0; i < O.length; i++) { const a = O[i], b = O[(i + 1) % O.length]; S.quad([b[0], -1.4, b[1]], [a[0], -1.4, a[1]], [a[0], 0, a[1]], [b[0], 0, b[1]]); }
    // end walls with gables and the narrow niche in each
    for (const s of [1, -1]) {
      const x = s * 16.2, N0 = 1.1, NT = 6.3, top = EH + 5.4 * WK, gy = (z) => EH + (5.4 - Math.abs(z)) * WK; const poly = (pts, d, front) => face(S, pts.map(([z, y]) => [x + d, y, z]), front ? s : -s, 0, front ? [WALL.BRICK, SK.WALL, BRICK] : [WALL.PLASTER, SK.WALL, LIME], (p) => [p[2] * s + 20, p[1] + 1]);
      for (const q of [1, -1]) { const p = [[q * N0, 0], [q * 5.4, 0], [q * 5.4, EH], [q * N0, gy(N0)]]; poly(p, 0, true); poly(p, -s * T, false); if (first) this.X.wall(x - s * T / 2, q * N0, x - s * T / 2, q * 5.4, -0.6, EH + 1, T / 2); } poly([[-N0, NT], [N0, NT], [N0, gy(N0)], [0, top], [-N0, gy(N0)]], 0, true); poly([[-N0, NT], [N0, NT], [N0, gy(N0)], [0, top], [-N0, gy(N0)]], -s * T, false);
      const a = [x - s * T, -s * N0], b = [s * 18.2, -s * N0], c = [s * 18.2, s * N0], d = [x - s * T, s * N0], M = { ...L, seed: 9 }; W.part(a, b, 0, NT, [], M); W.part(c, d, 0, NT, [], M); W.part(b, c, 0, NT, [{ s: 1.1, w: 1.3, y: 0.9, h: 4.9, k: 'window', nx: 1, ny: 1, pane: s > 0 ? stained : null }], M); S.set(ROOF.SEAM, SK.ROOF, 0x3f4143); S.box(s * 17.2, NT, 0, 1.2, 0.14, 1.3); S.set(0, SK.BASE, 0x8f8c84); S.box(s * 17.2, -1.4, 0, 1.0, 1.38, 1.08);
    }
    // gables of the four bays
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const x0 = sx * BC, z = sz * 9.3, p = [[x0 - 2.6, EH], [x0 + 2.6, EH], [x0, EH + 2.6 * BK]]; face(S, p.map(([x, y]) => [x, y, z]), 0, sz, [WALL.BRICK, SK.WALL, BRICK], (q) => [q[0] * -sz + 20, q[1] + 1]); face(S, p.map(([x, y]) => [x, y, z - sz * T]), 0, -sz, [WALL.PLASTER, SK.WALL, LIME], (q) => [q[0] + 20, q[1] + 1]); }
    this._roof(S, 0.16, true); this._lantern(S, K, P);
    // eaves, gutters, bargeboards
    const TR = 0x5b5d5e; for (const s of [-1, 1]) { for (const q of [-1, 1]) { bar(K, [s * 16.62, EH - 0.1, q * WZ], [s * 16.62, WR + 0.12, 0], 0.07, TR, 'satin', 4); bar(K, [s * 9.4, EH + 0.02, q * (WZ + 0.06)], [s * 16.6, EH + 0.02, q * (WZ + 0.06)], 0.07, 0x3f4244, 'dull', 6); for (const e of [-1, 1]) bar(K, [q * BC + e * BW, EH - 0.1, s * 9.72], [q * BC, BR + 0.12, s * 9.72], 0.06, TR, 'satin', 4); bar(K, [q * 9.3, 0.1 - FL, s * 7.62], [q * 9.3, EH, s * 7.62], 0.045, 0x3f4244, 'dull', 6); bar(K, [q * 16.35, -FL, s * 5.55], [q * 16.35, EH, s * 5.55], 0.045, 0x3f4244, 'dull', 6); } }
    // porch over the main door, with the name
    K.box(4.5, 0.2, 2.5, { x: 0, y: 3.12, z: 9.1, color: 0x55585a, mat: 'satin', r: 0 }); for (const q of [-1.9, 1.9]) bar(K, [q, 0, 10.1], [q, 3.05, 10.1], 0.06, 0x3f4244, 'dull', 8); C.up('kirke', 0, 2.98, 10.37, 1.7, 0.28, 0); bx(K, 4.1, 0.9, 2.6, 0, -0.91, 9.1, 0xa19e95); for (const q of [-2.05, 2.05]) { K.box(0.12, 0.5, 3.6, { x: q, y: -0.38, z: 12.2, rx: 0.1, color: 0x9c998f, r: 0 }); } K.box(4.1, 0.1, 3.62, { x: 0, y: -0.235, z: 12.2, rx: Math.atan(0.36 / 3.55), color: 0xa5a299, r: 0 });
    bx(K, 0.08, 1.5, 0.08, 3.6, -0.4, 12.4, 0x4a4d4e, 'dull'); bx(K, 0.08, 1.5, 0.08, 5.2, -0.4, 12.4, 0x4a4d4e, 'dull'); bx(K, 1.7, 0.6, 0.06, 4.4, 0.55, 12.4, 0x4a4338, 'satin'); C.up('kirke', 4.4, 0.6, 12.44, 1.6, 0.44, 0); this._tower(K);
    const sh = shellGroup(S, 561); out.add(sh, kitGroup(K, 3)); const c = C.build(1); if (c) out.add(c); const p = P.build(); if (p) out.add(p); const g = SG.build(STAINED); if (g) out.add(g); return out;
  }
  /** Roof surfaces. up: metres above the theoretical planes, out = true the covering, false the lining seen from inside. */
  _roof(S, up, out) {
    const o = out ? 0 : -0.3, skin = out ? [ROOF.FLATTILE, SK.ROOF, ROOFC] : [WALL.PANEL, SK.WALL, 0xe6dcc6], F = (P, y, dx, dz, k) => face(S, P.map(([x, z]) => [x, y(x, z) + up, z]), 0, 0, skin, (p) => { const u = p[0] * dz - p[2] * dx, v = -(p[0] * dx + p[2] * dz) * Math.sqrt(1 + k * k); return [u + 40, v + 40]; }, out ? 1 : -1);
    const E = WX, hx = HX + o, hz = HZ + o; for (const s of [1, -1]) { // middle: four sides with the wings and bays cut out of them
      F([[s * hx, hz], [s * LX, LZ], [s * LX, -LZ], [s * hx, -hz], [s * hx, -WZ], [s * E, 0], [s * hx, WZ]], (x) => EH + (HX - Math.abs(x)) * KX, s, 0, KX);
      F([[-hx, s * hz], [-BC - BW, s * hz], [-BC, s * BZ], [-BC + BW, s * hz], [BC - BW, s * hz], [BC, s * BZ], [BC + BW, s * hz], [hx, s * hz], [LX, s * LZ], [-LX, s * LZ]], (x, z) => EH + (HZ - Math.abs(z)) * KZ, 0, s, KZ);
      const w = out ? 16.6 : 16.0; for (const q of [1, -1]) F([[s * w, q * (WZ + o)], [s * w, 0], [s * E, 0], [s * HX, q * WZ]].concat(o ? [[s * HX, q * (WZ + o)]] : []), (x, z) => EH + (WZ - Math.abs(z)) * WK, 0, q, WK);
      const b = out ? 9.7 : 9.05; for (const c of [-BC, BC]) for (const q of [1, -1]) F([[c + q * (BW + o), s * b], [c, s * b], [c, s * BZ], [c + q * BW, s * HZ]].concat(o ? [[c + q * (BW + o), s * HZ]] : []), (x) => EH + (BW - Math.abs(x - c)) * BK, q, 0, BK); }
  }
  _lantern(S, K, P) {
    const y0 = HY + 0.05, y1 = HY + 1.35, c = [[LX, -LZ], [LX, LZ], [-LX, LZ], [-LX, -LZ]]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; P.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]); const n = i & 1 ? 5 : 4; for (let k = 0; k <= n; k++) bar(K, [a[0] + (b[0] - a[0]) * k / n, y0, a[1] + (b[1] - a[1]) * k / n], [a[0] + (b[0] - a[0]) * k / n, y1, a[1] + (b[1] - a[1]) * k / n], 0.045, 0x4a4d4e, 'satin', 4); for (const y of [y0 + 0.02, y1]) bar(K, [a[0], y, a[1]], [b[0], y, b[1]], 0.06, 0x4a4d4e, 'satin', 4);
      face(S, [[a[0] * 1.14, y1, a[1] * 1.16], [b[0] * 1.14, y1, b[1] * 1.16], [0, y1 + 1.5, 0]], 0, 0, [ROOF.SEAM, SK.ROOF, 0x44474a], (p) => (i & 1 ? [p[0] + 40, p[1] * 2] : [p[2] + 40, p[1] * 2]), 1); } slab(S, [[-2.9, -2.4], [2.9, -2.4], [2.9, 2.4], [-2.9, 2.4]], y1 - 0.02, false);
    bar(K, [0, y1 + 1.4, 0], [0, y1 + 3.4, 0], 0.035, 0xb9bcbc, 'metal', 6); bar(K, [-0.5, y1 + 2.8, 0], [0.5, y1 + 2.8, 0], 0.035, 0xb9bcbc, 'metal', 6);
  }
  /** Bell tower: four steel legs, rings, braces, three bells and a small roof. About 16 m. */
  _tower(K) {
    const [tx, tz] = this.tower, C = 0x6d7577, H = 15, g = this.F.g(tx, tz) - 0.3, w = (y) => 0.98 - 0.02 * y, L = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (i, y) => [tx + L[i & 3][0] * w(y), y, tz + L[i & 3][1] * w(y)]; for (let i = 0; i < 4; i++) { const a = P(i, g), b = P(i, H); K.box(0.17, H - g, 0.17, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, rx: L[i][1] * -0.02, rz: L[i][0] * 0.02, color: C, mat: 'satin', r: 0 }); bx(K, 0.42, 0.4, 0.42, a[0], g - 0.1, a[2], 0x9a978e); }
    const lv = [0.1, 2.6, 5.1, 7.6, 10.1, 12, 14.8]; for (let k = 0; k < lv.length; k++) for (let i = 0; i < 4; i++) { bar(K, P(i, lv[k]), P(i + 1, lv[k]), 0.045, C, 'satin', 4); if (k < 4) { bar(K, P(i, lv[k]), P(i + 1, lv[k + 1]), 0.018, C, 'satin', 4); bar(K, P(i + 1, lv[k]), P(i, lv[k + 1]), 0.018, C, 'satin', 4); } }
    for (const [y, r] of [[13.6, 0.44], [12.9, 0.0], [11.4, 0.34], [10.75, 0.27]]) { if (!r) continue; bar(K, [tx - w(y), y + r * 1.1, tz], [tx + w(y), y + r * 1.1, tz], 0.05, C, 'satin', 4); K.turn([[0.02, r * 0.95], [r * 0.45, r * 0.9], [r * 0.55, r * 0.6], [r * 0.62, r * 0.1], [r * 0.8, -r * 0.5], [r, -r * 0.8], [r * 0.93, -r * 0.8], [r * 0.7, -r * 0.45]], { n: 14, x: tx, y, z: tz, color: 0xa5793f, mat: 'dull' }); }
    K.geo(new THREE.ConeGeometry(1.35, 1.1, 4, 1), { x: tx, y: H + 0.62, z: tz, ry: Math.PI / 4, color: 0x44474a, mat: 'satin' }); bx(K, 1.75, 0.08, 1.75, tx, H, tz, 0x55585a, 'satin'); bar(K, [tx, H + 1, tz], [tx, H + 2.5, tz], 0.03, 0xb9bcbc, 'metal', 6); bar(K, [tx - 0.36, H + 2.05, tz], [tx + 0.36, H + 2.05, tz], 0.03, 0xb9bcbc, 'metal', 6);
  }

  // ---- inside ----------------------------------------------------------------------------------------------------------------------------
  inside() {
    const g = this.F.group(), S = new Shell(), K = new Kit(), C = new Cards(), L = new Kit(), X = this.XI, F = this.F; X.defs.length = 0;
    // floor of dark tiles, ceiling of light boards, the white wall towards the rooms at the back
    S.set(WALL.TILEWALL, SK.WALL, 0x8d8579); slab(S, O.map(([x, z]) => [x * 0.995, z * 0.995]), 0.012, true, 40); S.quad([16, 0.012, 1.1], [18, 0.012, 1.1], [18, 0.012, -1.1], [16, 0.012, -1.1], 0, 50); this._roof(S, -0.24, false); const PX = -9.05, pw = [[-5.4, 0], [5.4, 0], [5.4, EH], [0, EH + 5.4 * WK], [-5.4, EH]]; face(S, pw.map(([z, y]) => [PX, y, z]), 1, 0, [WALL.PLASTER, SK.WALL, LIME], (p) => [p[2] + 20, p[1] + 1]); X.wall(PX - 0.1, -5.4, PX - 0.1, 5.4, 0, 6, 0.1);
    // glued beams under the edges of the roof
    const B = (a, b, w = 0.16, h = 0.34) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz), q = Math.hypot(dx, dz); K.box(w, h, l, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, rx: -Math.atan2(dy, q), ry: Math.atan2(dx, dz), order: 'YXZ', color: WOODC, mat: 'wood', r: 0 }); }, Y = -0.42;
    for (const s of [-1, 1]) for (const q of [-1, 1]) { B([s * 9.0, EH + 0.1 + Y, q * 7.4], [s * LX, HY + Y, q * LZ]); B([s * 9.0, EH + 0.2 + Y, q * 5.45], [s * WX, WR + Y, 0]); for (const e of [-1, 1]) B([s * BC + e * 2.55, EH + 0.2 + Y, q * 7.5], [s * BC, BR + Y, q * BZ], 0.12, 0.24); bx(K, 0.24, 3.6, 0.24, s * 8.95, 0, q * 5.5, WOODC, 'wood'); X.box(s * 8.95, 1.8, q * 5.5, 0.13, 1.8, 0.13); }
    for (const q of [-1, 1]) { B([-LX, HY - 0.3, q * LZ], [LX, HY - 0.3, q * LZ]); B([q * LX, HY - 0.3, -LZ], [q * LX, HY - 0.3, LZ]); B([-9.0, 3.72, q * 5.45], [-9.0, 3.72, q * 5.44]); B([9, 3.62, q * 5.45], [16, 3.62, q * 5.3], 0.14, 0.26); } for (const x of [12, 15]) for (const q of [-1, 1]) B([x, EH + Y + 0.05, q * 5.5], [x, WR + Y, 0], 0.12, 0.24);
    // the altar end: two broad steps, table, lectern, font, cross in front of the coloured glass
    bx(K, 5.6, 0.15, 9.4, 13.3, 0, 0, 0x7f7468, 'matte'); bx(K, 4.4, 0.15, 7.4, 13.9, 0.15, 0, 0x8a7f72, 'matte'); X.floor(13.3, 0, 5.6, 9.4, 0.15, SURF.FLOOR); X.floor(13.9, 0, 4.4, 7.4, 0.3, SURF.FLOOR); bx(K, 0.8, 0.07, 2.4, 14.3, 1.23, 0, WOODC, 'wood'); for (const q of [-0.85, 0.85]) bx(K, 0.5, 0.93, 0.14, 14.3, 0.3, q, WOODC, 'wood'); bx(K, 0.84, 0.012, 0.9, 14.3, 1.3, 0, 0xf4f1e8, 'cloth'); bx(K, 0.02, 0.5, 0.9, 13.885, 0.81, 0, 0x2e6b45, 'cloth'); X.box(14.3, 0.8, 0, 0.42, 0.5, 1.2); for (const q of [-0.8, 0.8]) { k_candle(K, L, 14.3, 1.3, q); }
    bar(K, [16.35, 1.6, 0], [16.35, 5.3, 0], 0.055, WOODC, 'wood', 4); bar(K, [16.35, 4.25, -0.85], [16.35, 4.25, 0.85], 0.055, WOODC, 'wood', 4); bx(K, 0.5, 1.05, 0.55, 11.9, 0.3, -3.2, WOODC, 'wood'); K.box(0.5, 0.04, 0.62, { x: 11.9, y: 1.4, z: -3.2, rz: -0.35, color: 0xa0764a, mat: 'wood', r: 0 }); X.box(11.9, 0.9, -3.2, 0.3, 0.6, 0.35); K.turn([[0.28, 0], [0.24, 0.06], [0.1, 0.2], [0.09, 0.7], [0.3, 0.86], [0.34, 0.95], [0.3, 0.95], [0.05, 0.86]], { n: 18, x: 11.4, y: 0.15, z: 3.3, color: 0xb9b2a4, mat: 'satin' }); X.post(11.4, 3.3, 0.3, 0, 1.1); C.up('hymn', 16.03 - 0.02, 1.7, 3.6, 0.5, 0.66, -Math.PI / 2);
    // organ, piano, book shelf by the door, children's corner
    bx(K, 1.1, 1.3, 3.2, -8.4, 0, 0, WOODC, 'wood'); bx(K, 0.9, 0.12, 3.4, -8.5, 1.3, 0, 0xa0764a, 'wood'); for (let i = 0; i < 17; i++) { const q = (i - 8) / 8, h = 1.5 + 1.5 * Math.abs(Math.cos(q * 2.4)); K.cyl(0.075, 0.075, h, { n: 8, x: -8.55, y: 1.42 + h / 2, z: q * 1.52, color: 0xc4c6c6, mat: 'dull' }); K.cyl(0.075, 0.015, 0.14, { n: 8, x: -8.55, y: 1.42, z: q * 1.52, color: 0xb5b7b7, mat: 'dull' }); } bx(K, 0.35, 0.5, 1.1, -7.9, 0, 0, 0x8a6a42, 'wood'); bx(K, 0.3, 0.05, 1.3, -7.75, 0.86, 0, 0xf0ede2, 'satin'); X.box(-8.35, 2, 0, 0.7, 2, 1.7);
    bx(K, 1.45, 1.2, 0.6, 7.6, 0, -6.6, 0x1e1a18, 'gloss'); bx(K, 1.35, 0.05, 0.28, 7.6, 0.72, -6.2, 0xefece2, 'satin'); X.box(7.6, 0.6, -6.55, 0.75, 0.6, 0.45); bx(K, 0.34, 1.5, 1.5, -1.72, 0, 6.6, WOODC, 'wood'); for (let i = 0; i < 24; i++) bx(K, 0.2, 0.2, 0.045, -1.52, 0.35 + (i >> 3) * 0.42, 6.02 + (i & 7) * 0.16, [0x6b2f2a, 0x2b3f57, 0x3b5a45][i % 3], 'satin'); X.box(-1.72, 0.75, 6.6, 0.2, 0.75, 0.75);
    // hanging lamps
    for (const [x, z] of [[-5, -3.4], [-5, 3.4], [0, -3.4], [0, 3.4], [5, -3.4], [5, 3.4], [12.6, -2.6], [12.6, 2.6]]) { const y = x > 9 ? 3.6 : 3.7; bar(K, [x, y + 0.25, z], [x, y + 2, z], 0.008, 0x3a3d3e, 'dull', 4); K.cyl(0.09, 0.2, 0.24, { n: 12, x, y: y + 0.12, z, color: 0x3a3d3e, mat: 'satin', open: true }); L.ball(0.11, { n: 8, x, y, z, color: 0xffd9a0 }); }
    // chairs in two halves with an aisle, looking towards the altar
    const seats = [], M = []; for (const x0 of [-6.2, 1.7]) for (let r = 0; r < 6; r++) for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) { const x = x0 + r * 0.95, z = s * (1.05 + i * 0.58); M.push([x, z]); if (i === 1 + (r % 3) || i === 5) seats.push(F.spot(x, z, Math.PI / 2, 0, { kind: 'chair' })); } X.box(x0 + r * 0.95 - 0.05, 0.42, s * (1.05 + 3 * 0.58), 0.2, 0.42, 2, 0, { tag: 'prop', thin: true }); }
    const ck = new Kit(); bx(ck, 0.44, 0.04, 0.44, 0, 0.43, 0, 0x7e2f2c, 'satin'); for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) bx(ck, 0.032, a < 0 ? 0.86 : 0.43, 0.032, a, 0, b, WOODC, 'wood'); bx(ck, 0.025, 0.2, 0.42, -0.2, 0.64, 0, WOODC, 'wood'); const geos = ck.geos(); const E4 = new THREE.Matrix4(); for (const n in geos) { const m = new THREE.InstancedMesh(geos[n], kitMat(n), M.length); M.forEach(([x, z], i) => m.setMatrixAt(i, E4.makeTranslation(x, 0, z))); m.castShadow = m.receiveShadow = true; limitShadow(m, 0); m.name = 'jv-chairs'; g.add(m); }
    g.add(shellGroup(S, 561, 1), kitGroup(K, 1)); const c = C.build(0); if (c) g.add(c); const l = L.build({ cast: false, receive: false }); l.traverse((m) => { if (m.isMesh) m.material = kitMat('glow'); }); g.add(l); X.set(true);
    this.doors = new Doors(F, g); const d = this.W.doors.find((q) => q.id === 'main'); if (d) this.doors.add({ ...d, w: 1.9 }, { color: 0x5d4a34, glass: true }); this._sides(g);
    const c0 = F.spot(0, 0), c1 = F.spot(13.6, 0); this.rooms = [G.rooms?.add?.({ id: 'justvik-kirke', name: 'Justvik kirke', kind: 'church', x: c0.x, y: c0.y, z: c0.z, rot: F.rot, w: 18.2, d: 18.6, h: 9.9, outline: O.slice(1, 13).concat(O.slice(15, 27)).map((p) => F.w(...p)), light: [0.62, 0.58, 0.5], night: [0.5, 0.38, 0.24], public: true, anchors: { entry: F.spot(0, 6.4, Math.PI), out: F.spot(0, 11.5, 0, -0.1), clerk: null, altar: F.spot(12.9, 0, -Math.PI / 2, 0.15), seats, customers: [F.spot(3.5, 0, Math.PI / 2), F.spot(-3.5, 6.2, Math.PI)] } }), G.rooms?.add?.({ id: 'justvik-kor', name: 'Justvik kirke', kind: 'church', x: c1.x, y: c1.y, z: c1.z, rot: F.rot, w: 9.2, d: 10.8, h: 7.6, light: [0.6, 0.55, 0.52], night: [0.5, 0.38, 0.24], public: true, anchors: {} })];
    const t = this.tower, bs = F.spot(t[0], t[1], 0, this.F.g(t[0], t[1]) + 1); this.its = [G.interact.add({ x: bs.x, y: bs.y, z: bs.z, r: 2.2, label: 'Ring the bell', act: () => this.ring(3), when: () => !(this.rung > G.time) }), G.interact.add({ ...F.spot(11.9, -2.6, 0, 1), r: 1.5, label: 'Read the open book', act: () => G.hud?.help?.('Justvik kirke was opened in 1996. The coloured glass is from 1999, the organ from 2000.', 6, 'jv-kirke') })]; return g;
  }
  /** Fixed glass beside the door leaves. */
  _sides(g) { const k = new Kit(), z = 7.87 - T * 0.45; for (const q of [-1, 1]) { bx(k, 0.06, 2.2, 0.07, q * 0.98, 0, z, 0x5d4a34, 'satin'); bx(k, 0.55, 0.08, 0.05, q * 1.25, 0, z, 0x5d4a34, 'satin'); this.XI.wall(q * 0.98, z, q * 1.55, z, 0, 2.2, 0.04, { thin: true }); } const p = new Panes(); for (const q of [-1, 1]) p.quad([q * 1.26 - 0.26, 0.05, z], [q * 1.26 + 0.26, 0.05, z], [q * 1.26 + 0.26, 2.2, z], [q * 1.26 - 0.26, 2.2, z]); g.add(kitGroup(k, 0), p.build()); }
  ring(n = 1) { this.rung = G.time + n * 2.4; const [u, v] = this.tower, s = this.F.spot(u, v, 0, 12); for (let i = 0; i < n; i++) G.after(i * 2.2, () => G.audio?.play?.('church_bell', { x: s.x, y: s.y, z: s.z, vol: 0.9, rate: 1.08 })); }
  /** Bells at noon and at five in the afternoon. */
  live() { const h = Math.floor(G.tod); if (this.h !== undefined && h !== this.h && (h === 12 || h === 17) && !G.paused) this.ring(4); this.h = h; }
  closed() { this.XI.set(false); this.doors?.free(); this.doors = null; for (const r of this.rooms || []) if (r) G.rooms.remove(r); this.rooms = null; for (const i of this.its || []) G.interact.remove(i); this.its = null; }
  tick(dt) { this.doors?.update(dt); }
}
void night; void LAMP;
/** Any flat face from 3D points: turned so it looks towards nx, nz, or up (flip 1) or down (flip -1). skin [skin, kind, colour], uv(p) -> [u, v] */
export function face(S, P, nx, nz, skin, uv, flip = 0) {
  let ax = 0, ay = 0, az = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; ax += (a[1] - b[1]) * (a[2] + b[2]); ay += (a[2] - b[2]) * (a[0] + b[0]); az += (a[0] - b[0]) * (a[1] + b[1]); } const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; const want = flip ? ay * flip : ax * nx + az * nz; if (want < 0) { ax = -ax; ay = -ay; az = -az; }
  const X = Math.abs(ax), Y = Math.abs(ay), Z = Math.abs(az), f = []; for (const p of P) if (Y >= X && Y >= Z) f.push(p[0], p[2]); else if (X >= Z) f.push(p[2], p[1]); else f.push(p[0], p[1]); const T = earcut(f); S.set(skin[0], skin[1], skin[2], 5); const i0 = S.n; for (const p of P) S.v(p[0], p[1], p[2], ax, ay, az, ...uv(p));
  for (let i = 0; i < T.length; i += 3) { const a = P[T[i]], b = P[T[i + 1]], c = P[T[i + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], d = (uy * wz - uz * wy) * ax + (uz * wx - ux * wz) * ay + (ux * wy - uy * wx) * az; if (d > 0) S.tri(i0 + T[i], i0 + T[i + 1], i0 + T[i + 2]); else S.tri(i0 + T[i], i0 + T[i + 2], i0 + T[i + 1]); }
}
function k_candle(K, L, x, y, z) { K.cyl(0.06, 0.08, 0.03, { n: 10, x, y: y + 0.015, z, color: 0xc2a255, mat: 'metal' }); K.cyl(0.025, 0.025, 0.24, { n: 8, x, y: y + 0.15, z, color: 0xf3eedc }); L.ball(0.02, { n: 6, x, y: y + 0.3, z, sy: 1.8, color: 0xffb648 }); }
/** Window of coloured glass: a sun over the sea, in broad pieces with lead between them. Our own drawing. */
function stained(w, on, a, b, y0, y1, d) {
  const cs = ['#1c4f8f', '#2c7ab0', '#4fa3c4', '#e8b53c', '#d9742e', '#b8323a', '#3a8a5a', '#8fc7d6', '#f0dca0'], N = 5, M = 14, W = b - a, H = y1 - y0, V = []; const R = (i, j) => { const q = Math.sin(i * 91.7 + j * 47.3) * 43758.5; return q - Math.floor(q); }; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) V.push([a + W * (i + (i && i < N ? (R(i, j) - 0.5) * 0.6 : 0)) / N, y0 + H * (j + (j && j < M ? (R(j + 9, i) - 0.5) * 0.7 : 0)) / M]);
  const col = (s, y) => { const u = (s - a) / W - 0.5, v = (y - y0) / H, r = Math.hypot(u * W, (v - 0.68) * H); if (r < 0.42) return cs[8]; if (r < 0.72) return cs[3]; if (r < 1.05) return cs[4]; if (r < 1.3) return cs[5]; if (v < 0.42) return cs[(Math.floor(v * 17 + Math.sin(u * 7) * 1.3) & 3) === 3 ? 6 : Math.abs(Math.floor(v * 17 + Math.sin(u * 7) * 1.3)) % 3]; return v > 0.86 ? cs[0] : cs[(Math.floor(u * 9 + v * 11) & 1) ? 7 : 2]; };
  const SGp = G.justvik.church.cv; for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = V[j * (N + 1) + i], q = V[j * (N + 1) + i + 1], r = V[(j + 1) * (N + 1) + i + 1], t = V[(j + 1) * (N + 1) + i], P = (z) => on(z[0], z[1], d), flip = (i * 7 + j) & 1; if (flip) { SGp.tri(P(q), P(p), P(t), col((p[0] + q[0] + t[0]) / 3, (p[1] + q[1] + t[1]) / 3)); SGp.tri(P(q), P(t), P(r), col((r[0] + q[0] + t[0]) / 3, (r[1] + q[1] + t[1]) / 3)); } else { SGp.tri(P(q), P(p), P(r), col((p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3)); SGp.tri(P(p), P(t), P(r), col((p[0] + r[0] + t[0]) / 3, (p[1] + r[1] + t[1]) / 3)); }
    for (const [m, n] of [[p, q], [p, t], flip ? [q, t] : [p, r]]) { const A = on(m[0], m[1], d + 0.005), Z = on(n[0], n[1], d + 0.005); bar(w.K, A, Z, 0.008, 0x2a2c2d, 'dull', 3); } }
}
