// Blueprints of the big ones: Bulk Tung (lorry with a box) and Bulk Bybuss (12 m city bus with a flat floor, doors on the right).
// How to read them: plan-kit.js. The doors of the bus are parts 11 and 16 (front, right) and 10 and 17 (middle); pose.js moves them.
import { box, lathe, tube, pillow, curve, girdle, wipers, plateAt, handle, sidePrint, eye, strip, all, fix, circle, roundLamp, Surf } from './body.js';
import { at } from './decals.js';
import { BUS_SEATS } from './car-kinds.js';
import { F, R, SD, max, chrome, black, gloss, tail, brake, turn, white, badge, flatPrint, shape, sym } from './plan-kit.js';

const RED2 = 0xa01712, grey = { mat: 'plastic', color: 0x24282a }, steel = { mat: 'metal', color: 0x565b5e };
// ---- Bulk Tung -----------------------------------------------------------------------------------------------------------------------------------------
export const truck = {
  lampX: 0.95, lampY: 0.78,
  st: [4.25, 4.18, 4.0, 3.7, 3.35, 2.95, 2.6, 2.36], plan: [[4.25, 1.08], [4.16, 1.17], [3.95, 1.215], [3.5, 1.23], [2.4, 1.23], [2.36, 1.215]], bottom: [[4.25, 0.36], [3.6, 0.36], [2.36, 0.5]], tuck: 0.05, sill: [0.02, 0.46], low: [0, 0.72], waist: [0, 1.15],
  shoulder: [[4.25, 1.55, 0.008], [2.36, 1.55, 0.008]], belt: [[4.25, 1.72, 0.02], [2.36, 1.72, 0.02]], top: [[4.25, 2.66], [4.15, 2.84], [3.95, 2.98], [3.5, 3.08], [2.6, 3.12], [2.36, 3.1]], rail: [[4.25, 0.94, 2.5], [4.15, 1.02, 2.64], [3.95, 1.06, 2.75], [3.5, 1.085, 2.83], [2.6, 1.09, 2.86], [2.36, 1.08, 2.84]],
  bow: [0.12, 0.12, 0.1, 0.06, 0, 0, 0, 0], fz: [0.0, 0.03, 0.045, 0.05, 0.04, 0.0, -0.17], rz: [0.02, 0, 0, 0, 0, 0, 0], boxF: true, boxR: true, glassTo: 6, crease: [[4, 1, 7, 0.7], [6, 2, 7, 0.6], ['cap', 1, 6, 1.6], ['s7', 0, 6, 1.6]],
  arch: [0.6, 0.6], lip: [0.07, 0.035, grey], beam: false,
  glass: { side: [[3.86, 1.74, 0.06], [3.76, 2.2, 0.3], [3.62, 2.56, 0.12], [2.74, 2.62, 0.08], [2.72, 1.7, 0.08]], posts: [], front: [[0, 2.55], [0.7, 2.53], [0.94, 2.44, 0.1], [1.0, 1.66, 0.12], [0.55, 1.58], [0, 1.56]], frontZ: 3.95, slope: 0.7, trim: 0.03 }, tint: [0.6, 0.35, 0.3],
  door: [{ line: [[3.92, 1.0, 0.05], [3.9, 1.74, 0.05], [3.8, 2.24, 0.3], [3.64, 2.63, 0.12], [2.68, 2.69, 0.08], [2.66, 1.2, 0.04], [2.7, 1.12, 0.04]], swing: true, z: 3.1 }], lids: [{ f: F(shape([[-0.98, 1.47, 0.05], [0.98, 1.47, 0.05], [0.98, 0.98, 0.05], [-0.98, 0.98, 0.05]]), 4.0) }],
  clad: [{ f: (x, y, z) => y - 0.62, o: grey }],
  holes: [
    { kind: 'lamp', lamp: 'head', f: max(F(shape([[0.72, 0.9, 0.03], [0.95, 0.93, 0.03], [1.2, 0.97, 0.03], [1.2, 0.68, 0.04], [0.95, 0.66, 0.03], [0.74, 0.68, 0.03]]), 3.6), (x, y, z) => 3.97 - z), depth: 0.09, more: all(eye(0.85, 0.79, 0.055, 0.02), eye(1.0, 0.8, 0.048, 0.02), strip([[0.76, 0.7], [0.92, 0.69], [1.08, 0.7]])) },
    { kind: 'grille', f: F(sym([[0, 1.4], [0.78, 1.38, 0.05], [0.7, 1.04, 0.06], [0, 1.02]]), 4.0), depth: 0.05, color: 0x131517, bars: [5, 1.08, 1.34, 0.014], bar: { mat: 'gloss', color: 0x303437 }, more: (c) => badge(c, 'Bulk', 0, 1.21, c.zf(0, 1.21) + 0.012, 0.3, 0.21) },
    { kind: 'vent', f: F(sym([[0, 0.62], [0.6, 0.62, 0.03], [0.6, 0.48, 0.03], [0, 0.48]]), 4.0), depth: 0.05, mesh: 18, color: 0x121415 }],
  dual: true, rim: { rim: 0.29, style: 'steel', color: 0xb9bcbe, disc: 0.2, blocks: 60, hub: 0.12 }, cabin: { front: 3.98, rear: 2.5, dash: 3.62, stick: false, mirrorZ: 3.8, mirrorDrop: 0.55, seat: 0x2f3438, color: 0x2a2d30, back: 0.7 },
  extra(c) {
    const { b, near: n, lod } = c, z0 = 2.14, z1 = -4.24, W = 1.26, Y0 = 1.06, Y1 = 3.5, mz = (z0 + z1) / 2, L = z0 - z1, body = { mat: 'plastic', color: 0xeeeeea };
    // the box: panels, frame, shutter at the back
    b.add(box(W * 2 - 0.02, Y1 - Y0 - 0.06, L - 0.02, 0.02, 0).move(0, (Y0 + Y1) / 2, mz), body); const alu = { mat: 'metal', color: 0xa7acae }; for (const s of [1, -1]) { for (const y of [Y0 + 0.05, Y1 - 0.04]) b.add(box(0.03, 0.11, L, 0.008, 0).move(s * W, y, mz), alu); for (const z of [z0, z1]) b.add(box(0.05, Y1 - Y0, 0.05, 0.01, 0).move(s * (W - 0.01), (Y0 + Y1) / 2, z), alu); b.add(box(W * 2, 0.09, 0.03, 0.008, 0).move(0, Y1 - 0.04, s > 0 ? z0 : z1), alu); }
    if (lod < 2) { for (let i = 1; i < 9; i++) b.add(box(2.3, 0.012, 0.012, 0, 0).move(0, Y0 + 0.12 + i * 0.25, z1 - 0.004), { mat: 'matte', color: 0x9ea2a3 }); }
    const S = new Surf(), y0 = Y0 + 0.14, y1 = Y1 - 0.12; for (const s of [1, -1]) { const k = S.count; for (const [z, y, u, v] of [[z0 - 0.4, y0, 0, 0], [z0 - 0.4, y1, 0, 1], [z1 + 0.4, y1, 1, 1], [z1 + 0.4, y0, 1, 0]]) { const e = at('firm0', s > 0 ? u : 1 - u, v); S.vert(s * (W + 0.004), y, z, s, 0, 0, 1, e[0], e[1]); } S.quad(k, k + 1, k + 2, k + 3); } b.add(fix(S), { mat: 'decal', tag: 'livery' });
    // under it: frame, tank, side guards, lamps
    b.pair(box(0.09, 0.2, 6.6, 0.01, 0).move(0.42, 0.88, -0.9), steel); if (lod > 1) { b.add(box(2.2, 0.3, 1.9, 0, 0).move(0, 0.8, 0.5), grey); for (const s of [1, -1]) b.add(box(0.16, 0.2, 0.03, 0, 0).move(s * 1.1, 0.82, z1 - 0.02), { mat: 'lamp', color: 0xa01712, lamp: 'tail' }); return; }
    b.add(lathe([[-0.55, 0], [-0.55, 0.3], [0.55, 0.3], [0.55, 0]].reverse(), n ? 20 : 10, { axis: 'z', hard: 0.6 }).move(0.86, 0.72, 0.95), { mat: 'metal', color: 0xb5babc }); b.add(box(0.5, 0.5, 0.7, 0.03, n ? 1 : 0).move(-0.9, 0.72, 0.95), grey); b.pair(box(0.03, 0.12, 1.7, 0.008, 0).move(1.2, 0.72, -0.45), alu); b.pair(box(0.03, 0.12, 1.7, 0.008, 0).move(1.2, 0.98, -0.45), alu);
    b.pair(box(0.62, 0.03, 1.15, 0.01, 0).move(0.94, 1.0, -2.05), grey); b.add(box(2.3, 0.14, 0.08, 0.02, 0).move(0, 0.56, z1 + 0.05), { mat: 'metal', color: 0x6d7274 }); for (const s of [1, -1]) { const x = s * 1.0; b.add(box(0.36, 0.13, 0.04, 0.01, 0).move(x, 0.8, z1 + 0.0), black); b.add(box(0.12, 0.1, 0.02, 0.004, 0).move(x + s * 0.1, 0.8, z1 - 0.025), { mat: 'lamp', color: 0xb5150f, lamp: 'brake' }); b.add(box(0.1, 0.1, 0.02, 0.004, 0).move(x - s * 0.02, 0.8, z1 - 0.025), { mat: 'lamp', color: 0xc06a14, lamp: s > 0 ? 'indL' : 'indR' }); b.add(box(0.08, 0.1, 0.02, 0.004, 0).move(x - s * 0.12, 0.8, z1 - 0.025), { mat: 'lamp', color: RED2, lamp: 'tail' }); for (const z of [1.7, -0.3, -3.6]) b.add(box(0.012, 0.05, 0.1, 0.003, 0).move(s * (W + 0.012), 1.13, z), { mat: 'lamp', color: 0xc06a14, lamp: 'day' }); }
    // mirrors on arms, step, wind shield above the cab
    for (const s of [1, -1]) { const o = { ...black, part: n ? (s > 0 ? 10 : 11) : 0 }; b.add(tube(curve([[s * 1.2, 2.5, 3.8], [s * 1.42, 2.46, 3.98], [s * 1.44, 1.86, 3.98], [s * 1.23, 1.8, 3.82]], 2), 0.016, 6), o); b.add(box(0.22, 0.5, 0.1, 0.03, n ? 1 : 0).move(s * 1.44, 2.16, 3.96), o); if (n) b.add(box(0.18, 0.44, 0.006, 0.002, 0).move(s * 1.44, 2.16, 3.907), { mat: 'chrome', color: 0xb4babf, part: s > 0 ? 10 : 11 }); b.add(box(0.12, 0.05, 0.5, 0.01, 0).move(s * 1.16, 0.62, 3.55), { mat: 'metal', color: 0x8b9092 }); } b.add(box(1.7, 0.44, 0.05, 0.02, 0).turn(-0.62, 0, 0).move(0, 3.2, 2.85), { mat: 'paint' });
  },
  far(c) { const { b } = c; b.add(box(2.5, 2.38, 6.36, 0, 0).move(0, 2.28, -1.05), { mat: 'plastic', color: 0xeeeeea }); b.add(box(2.1, 0.4, 6.2, 0, 0).move(0, 0.86, -1.05), grey); flatPrint(c, 'firm0', 1.74, -3.84, 1.2, 3.38, 1.262, 'livery'); for (const s of [1, -1]) b.add(box(0.2, 0.14, 0.04, 0, 0).move(s * 1.05, 0.84, -4.25), { mat: 'lamp', color: 0xa01712, lamp: 'tail' }); },
  fine(c) { const { b } = c; wipers(c, 1.6, { at: [0.62, -0.18], len: 0.72 }); handle(c, 2.84, 1.3, [10, 11], black); plateAt(b, 0, 0.42, c.zf(0, 0.44) + 0.01); plateAt(b, 0, 0.72, -4.235, { back: true }); },
};


// ---- Bulk Bybuss ---------------------------------------------------------------------------------------------------------------------------------------------
const posts = [3.95, 2.45, 0.95, -0.55, -2.0, -3.45, -4.75]; export const LEAF = [[11, 5.02, 0.54], [16, 4.47, 0.54], [10, 0.755, 0.6], [17, 0.145, 0.6]]; // part, middle, width of the door leaves
export const bus = {
  lampX: 0.92, lampY: 0.74,
  st: [6.0, 5.9, 5.62, 5.2, 4.2, 2.6, 0.6, -1.4, -3.2, -4.8, -5.5, -5.88, -6.0], plan: [[6.0, 1.12], [5.88, 1.215], [5.6, 1.255], [5.0, 1.27], [-5.4, 1.27], [-5.85, 1.24], [-6.0, 1.16]], bottom: [[6.0, 0.32], [5, 0.28], [-4, 0.28], [-6, 0.42]], tuck: 0.05, sill: [0.02, 0.38], low: [0.0, 0.62], waist: [0.0, 0.92],
  shoulder: [[6, 1.12, 0.004], [-6, 1.12, 0.004]], belt: [[6, 1.24, 0.012], [-6, 1.24, 0.012]], top: [[6.0, 2.82], [5.9, 2.94], [5.6, 3.03], [5.0, 3.07], [-5.3, 3.07], [-5.85, 3.04], [-6, 2.96]], rail: [[6.0, 1.0, 2.66], [5.9, 1.1, 2.76], [5.6, 1.135, 2.82], [5.0, 1.15, 2.84], [-5.3, 1.15, 2.84], [-5.85, 1.12, 2.82], [-6, 1.04, 2.76]],
  bow: [0.12, 0.12, 0.1, 0.05, 0, 0, 0, 0, 0, 0, -0.02, -0.05, -0.06], fz: [-0.03, 0, 0.012, 0.012, 0.0, -0.01, -0.13], rz: [0.05, 0, 0, 0, 0, 0.01, 0.08], boxF: true, boxR: true, crease: [[4, 1, 12, 0.7], [6, 2, 11, 0.8], ['cap', 1, 6, 0.7]],
  arch: [0.575, 0.575], archUp: 0.02, lip: [0.045, 0.012, { mat: 'rubber', color: 0x17181a }], beam: false,
  glass: { side: [[5.62, 1.02, 0.12], [5.5, 2.62, 0.14], [-5.3, 2.62, 0.14], [-5.42, 1.3, 0.12], [3.9, 1.3, 0.05], [4.0, 1.02, 0.05]], posts: posts.map((z) => [z, 0.028, 0]), front: [[0, 2.5], [0.85, 2.48], [1.06, 2.4, 0.12], [1.1, 1.16, 0.14], [0.6, 1.06], [0, 1.04]], frontZ: 5.68, slope: 0.95, rear: [[0, 2.45], [0.85, 2.42, 0.12], [0.92, 1.72, 0.12], [0, 1.7]], rearZ: -5.7, trim: 0.03 }, tint: [0.72, 0.5, 0.4],
  door: [{ line: [[5.31, 0.4, 0.05], [5.31, 2.56, 0.05], [4.18, 2.56, 0.05], [4.18, 0.4, 0.05]], swing: true, z: 4.75 }, { line: [[1.07, 0.4, 0.05], [1.07, 2.56, 0.05], [-0.17, 2.56, 0.05], [-0.17, 0.4, 0.05]], swing: true, z: 0.45 }],
  lids: [{ f: SD(shape([[-1.0, 0.42, 0.03], [-1.0, 1.0, 0.03], [-1.8, 1.0, 0.03], [-1.8, 0.42, 0.03]])) }, { f: SD(shape([[-3.5, 0.42, 0.03], [-3.5, 1.1, 0.03], [-5.2, 1.1, 0.03], [-5.2, 0.42, 0.03]])) }, { f: R(shape([[-0.95, 1.5, 0.05], [0.95, 1.5, 0.05], [0.95, 0.62, 0.05], [-0.95, 0.62, 0.05]]), -5.6) }],
  clad: [{ f: (x, y, z) => y - 0.42, o: grey }, { f: (x, y, z) => Math.max(2.6 - y, y - 2.79, Math.abs(z) - 5.75, 0.9 - x), o: { mat: 'gloss', color: 0x16191b } }, { f: (x, y, z) => Math.max(Math.abs(y - 1.17) - 0.035, 5.4 - Math.abs(z) > 0 ? -1 : 1, 0.6 - x), o: { mat: 'gloss', color: 0xe9e4d2 } }],
  holes: [
    { kind: 'lamp', lamp: 'head', f: max(F(shape([[0.68, 0.86, 0.04], [0.95, 0.88, 0.03], [1.25, 0.92, 0.03], [1.25, 0.62, 0.05], [0.95, 0.6, 0.03], [0.7, 0.62, 0.04]]), 5.4), (x, y, z) => 5.66 - z), depth: 0.09, more: all(eye(0.8, 0.74, 0.058, 0.02), eye(0.965, 0.75, 0.05, 0.02), strip([[0.71, 0.64], [0.88, 0.63], [1.04, 0.64]])) },
    { kind: 'vent', f: F(sym([[0, 0.56], [0.62, 0.56, 0.04], [0.62, 0.44, 0.04], [0, 0.44]]), 5.6), depth: 0.05, mesh: 18, color: 0x121415 },
    { kind: 'vent', f: R(sym([[0, 1.3], [0.7, 1.3, 0.04], [0.7, 0.86, 0.04], [0, 0.86]]), -5.7), depth: 0.04, dir: [0, 0, 1], mesh: 16, color: 0x121415 },
    tail(R(shape([[1.0, 1.52, 0.03], [1.12, 1.52, 0.03], [1.14, 0.92, 0.03], [1.0, 0.92, 0.03]]), -5.6), { fields: [brake(0, 2, 1.36, 2), white(0, 2, 0, 1.04), turn(0, 2, 1.04, 1.16)] })],
  dual: true, rim: { rim: 0.29, style: 'steel', color: 0xc4c7c9, disc: 0.2, blocks: 64, hub: 0.12 }, cabin: { front: 5.72, rear: -5.6, dash: 5.32, only: 1, floor: 0.38, stick: false, mirrorZ: 5.55, mirrorDrop: 0.6, seat: 0x2a3b45, color: 0x33363a, lining: 0xd3d0c6, back: 0.7 },
  extra(c) {
    const { b, near: n, lod } = c; if (n) openRight(b); sidePrint(c, 'bus', 3.4, 1.5, 0.66, 0.94); girdle(c, 0.4, 0.14, 0.03, 5.0, { mat: grey, n: n ? 16 : 5 });
    for (const [p, z, w] of LEAF) leaf(b, n ? p : 0, z, w, lod); if (lod > 1) return;
    // floor, seats, poles: city buses are mostly poles
    const cloth = { mat: 'cloth', color: 0x2f5a78, ao: 0.6 }; b.add(box(2.3, 0.24, 4.85, 0.02, 0).move(0, 0.5, -3.1), { mat: 'plastic', color: 0x3a3f43, ao: 0.6 }); b.add(box(0.95, 0.24, 1.3, 0.02, 0).move(0.66, 0.5, 4.95), { mat: 'plastic', color: 0x3a3f43, ao: 0.6 });
    for (const [x, y, z, h] of BUS_SEATS) b.add(chair(h, n ? 1 : 0).move(x, y, z), cloth); b.add(box(0.03, 1.1, 1.0, 0.01, 0).move(0.2, 1.15, 4.35), { mat: 'plastic', color: 0x5f666a, ao: 0.7 });
    if (n) { const pole = { mat: 'gloss', color: 0xe3bd2c }; for (const [x, z] of [[-0.35, 4.1], [-0.35, 1.25], [-0.35, -0.35], [0.32, 1.5], [0.32, -0.3], [-0.32, -2.6], [0.32, -2.6]]) b.add(tube([[x, 0.38, z], [x, 2.8, z]], 0.017, 6), pole); for (const s of [1, -1]) b.add(tube([[s * 0.42, 2.25, 3.9], [s * 0.42, 2.25, -5.2]], 0.015, 5), pole); }
    b.add(box(1.7, 0.2, 0.05, 0.02, 0).uv((x, y, z, nx, ny, nz) => (nz > 0.5 ? at('route', x / 1.7 + 0.5, y / 0.2 + 0.5) : at('route', 0.02, 0.1))).move(0, 2.6, c.zf(0, 2.6) - 0.012), { mat: 'lamp', color: 0xffffff, lamp: 'sign', tag: 'uv' });
    { const S = box(0.02, 0.2, 1.1, 0.006, 0); S.uv((x, y, z, nx) => (nx < -0.5 ? at('route', z / 1.1 + 0.5, y / 0.2 + 0.5) : at('route', 0.02, 0.1))); b.add(S.move(-1.16, 2.45, 3.2), { mat: 'lamp', color: 0xffffff, lamp: 'sign', tag: 'uv' }); }
    for (const s of [1, -1]) { b.add(tube(curve([[s * 1.02, 2.62, 5.72], [s * 1.26, 2.6, 6.1], [s * 1.33, 2.42, 6.14]], 3), 0.022, n ? 7 : 4), black); b.add(box(0.2, 0.44, 0.1, 0.04, n ? 2 : 0).move(s * 1.33, 2.16, 6.14), black); if (n) b.add(box(0.15, 0.36, 0.006, 0.003, 0).move(s * 1.33, 2.16, 6.087), { mat: 'chrome', color: 0xb4babf }); }
    b.add(box(1.7, 0.24, 2.4, 0.05, n ? 1 : 0).move(0, 3.12, 1.6), { mat: 'plastic', color: 0xd9dcdc }); b.add(box(1.7, 0.2, 1.9, 0.05, n ? 1 : 0).move(0, 3.1, -3.4), { mat: 'plastic', color: 0xd9dcdc });
  },
  far(c) { flatPrint(c, 'bus', 3.4, 1.5, 0.66, 0.94, 1.276); },
  fine(c) { const { b } = c; wipers(c, 1.09, { at: [0.78, -0.14], len: 0.9 }); plateAt(b, 0, 0.5, c.zf(0, 0.5) + 0.03); plateAt(b, 0, 0.56, c.zb(0, 0.56) - 0.01, { back: true }); badge(c, 'Bulk', 0, 0.84, c.zf(0, 0.84) + 0.006, 0.22, 0.15); b.add(tube([[0.7, 0.34, -5.6], [0.7, 0.34, -6.02]], 0.05, 10), { mat: 'metal', color: 0x4b4e50 }); },
};
/** The body is made in one half and mirrored. Whatever was cut out for doors goes on the right (part 11) and belongs to the wall on the left (part 10). */
function openRight(b) { for (const D of [b.solid, b.clear]) { const T = []; for (let i = 0; i < D.t.length; i += 3) if (D.m[D.t[i] * 4] !== 11) T.push(D.t[i], D.t[i + 1], D.t[i + 2]); D.t = T; for (let i = 0; i < D.m.length; i += 4) if (D.m[i] === 10) D.m[i] = 0; } }
/** One leaf of a door: frame, glass, a yellow bar to hold. */
function leaf(b, part, z, w, lod) {
  const x = lod ? -1.276 : -1.252, y0 = 0.4, y1 = 2.55, h = y1 - y0, my = (y0 + y1) / 2, fr = { mat: 'gloss', color: 0x1b1f22, part }; if (lod > 1) { b.add(box(0.012, h, w, 0, 0).move(x, my, z), { mat: 'dark', color: 0x151b1f }); return; }
  if (lod) { b.add(box(0.02, h, w - 0.02, 0, 0).move(x, my, z), fr); b.add(box(0.006, h - 0.24, w - 0.14, 0, 0).move(x - 0.012, my, z), { mat: 'dark', color: 0x1b2328 }); return; }
  for (const s of [1, -1]) { b.add(box(0.035, h, 0.055, 0.008, 1).move(x, my, z + s * (w / 2 - 0.03)), fr); b.add(box(0.035, 0.09, w - 0.02, 0.008, 1).move(x, my + s * (h / 2 - 0.045), z), fr); } b.add(box(0.008, h - 0.16, w - 0.1, 0.002, 0).move(x, my, z), { mat: 'glass', color: 0xffffff, ao: 0.6, part }); b.add(tube([[x + 0.06, 0.95, z - w * 0.32], [x + 0.06, 1.5, z - w * 0.32]], 0.014, 6), { mat: 'gloss', color: 0xe3bd2c, part });
}
function chair(h, level) { const S = pillow([[h - 0.1, 0.2, -0.2, 0.2], [h, 0.205, -0.2, 0.21], [h + 0.02, 0.17, -0.16, 0.17]], level), T = pillow([[0, 0.19, -0.05, 0.02], [0.1, 0.205, -0.05, 0.025], [0.56, 0.2, -0.04, 0.012], [0.64, 0.13, -0.02, 0.005]], level).turn(-0.18, 0, 0).move(0, h, -0.2); S.append(T); S.append(box(0.05, h - 0.08, 0.05, 0, 0).move(0.08, (h - 0.08) / 2, 0)); return S; }
export const BIG = { truck, bus };
void circle; void roundLamp; void gloss; void chrome;
