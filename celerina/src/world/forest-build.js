// Grows the tree models: trunk, boughs as bent needle cards, snow pillows on top of them and the snow around the foot.
// Every tree is built three times from the same boughs: lod 0 and 1, which match when they cross-fade, and lod 2, a
// skeleton of solid blades that only throws shadows (no texture lookups, so it costs next to nothing).
import * as THREE from 'three';
import { TEX } from './forest-tex.js';
import { rng, smooth, lerp, clamp, TAU } from '../core/math.js';

/** What a vertex belongs to. CARD is cut out by its texture, the rest is solid. */
export const KIND = { CARD: 0, WOOD: 1, SNOW: 2, GROUND: 3 };

/** Growable triangle mesh in the packed forest format. */
export class TreeMesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.d = []; this.ix = []; }
  get count() { return this.p.length / 3; }
  get tris() { return this.ix.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, layer, kind, ao = 1, flex = 0, phase = 0, lift = 0) {
    const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l * 127, ny / l * 127, nz / l * 127, clamp(ao, 0, 1) * 127); this.uv.push(u, v); this.d.push(kind * 16 + layer, clamp(flex, 0, 1) * 255, phase * 255, clamp(lift * 100, 0, 255)); return this.count - 1;
  }
  q(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
  /** Smooth normals for the vertices from index v0 on, pointing up. */
  smooth(v0, i0, up = true) {
    const { p, n, ix } = this, N = this.count - v0, s = new Float64Array(N * 3); for (let i = i0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (up && ny < 0) { nx = -nx; ny = -ny; nz = -nz; } for (const k of [ix[i], ix[i + 1], ix[i + 2]]) { const o = (k - v0) * 3; if (o >= 0) { s[o] += nx; s[o + 1] += ny; s[o + 2] += nz; } } }
    for (let k = 0; k < N; k++) { const l = Math.hypot(s[k * 3], s[k * 3 + 1], s[k * 3 + 2]) || 1, o = (k + v0) * 4; n[o] = s[k * 3] / l * 127; n[o + 1] = s[k * 3 + 1] / l * 127; n[o + 2] = s[k * 3 + 2] / l * 127; }
  }
  /** Shuffles groups of k triangles from index i0 on. */
  shuffle(i0, k, r) { const g = k * 3, n = (this.ix.length - i0) / g | 0, a = this.ix; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); for (let q = 0; q < g; q++) { const x = i0 + i * g + q, y = i0 + j * g + q, t = a[x]; a[x] = a[y]; a[y] = t; } } }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(this.n.map(Math.round)), 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(this.d.map(Math.round)), 4)); g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.ix) : new Uint16Array(this.ix), 1)); return g;
  }
}

/**
 * Centre line of a bough. o: { x, y, z, yaw, pitch, len, droop, lift (tip bends up), swing, roll }
 * Returns n + 1 frames { p, t (tangent), s (sideways), u (up) }.
 */
function axis(o, n) {
  const out = [], h = o.len / n; let x = o.x, y = o.y, z = o.z; for (let i = 0; i <= n; i++) {
    const k = i / n, m = Math.min(1, k + 0.5 / n), pi = o.pitch - o.droop * Math.pow(m, 1.25) + (o.lift || 0) * smooth(0.45, 1, m), ya = o.yaw + (o.swing || 0) * m, cp = Math.cos(pi), t = [Math.sin(ya) * cp, Math.sin(pi), Math.cos(ya) * cp], r = o.roll || 0, s0 = [Math.cos(ya), 0, -Math.sin(ya)], u0 = [-Math.sin(ya) * Math.sin(pi), cp, -Math.cos(ya) * Math.sin(pi)], cr = Math.cos(r), sr = Math.sin(r);
    out.push({ p: [x, y, z], t, s: [s0[0] * cr + u0[0] * sr, s0[1] * cr + u0[1] * sr, s0[2] * cr + u0[2] * sr], u: [u0[0] * cr - s0[0] * sr, u0[1] * cr - s0[1] * sr, u0[2] * cr - s0[2] * sr] }); x += t[0] * h; y += t[1] * h; z += t[2] * h;
  } return out;
}
const along = (ax, t) => { const n = ax.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, f | 0), k = f - i, a = ax[i], b = ax[i + 1], m = (q) => [lerp(a[q][0], b[q][0], k), lerp(a[q][1], b[q][1], k), lerp(a[q][2], b[q][2], k)]; return { p: m('p'), t: m('t'), s: m('s'), u: m('u') }; };

/** Tight outline of the paint on every card for 1, 2 and 3 pieces, each [where along the bough, lower edge, upper edge]. Half of a full card is air, and air costs as much as needles. Made by tools/lab-forest-outline.mjs */
const OUTLINE = {
  [TEX.SPRUCE_A]: [[[0,0.953],[-0.953,-0.565],[0.993,0.362]],[[0,0.313,0.953],[-0.214,-0.913,-0.37],[0.129,0.884,0.205]],[[0,0.281,0.594,0.953],[-0.199,-0.855,-0.71,-0.291],[0.098,0.826,0.594,0.191]]],
  [TEX.SPRUCE_B]: [[[0,0.953],[-0.947,-0.42],[0.768,0.652]],[[0,0.438,0.953],[-0.475,-0.826,-0.199],[0.344,0.884,0.218]],[[0,0.25,0.625,0.953],[-0.077,-0.797,-0.623,-0.185],[0.165,0.768,0.681,0.171]]],
  [TEX.PINE_A]: [[[0,0.898],[-0.981,-0.913],[0.979,0.884]],[[0,0.406,0.898],[-0.708,-1,-0.722],[0.636,0.971,0.004]],[[0,0.25,0.406,0.898],[-0.11,-0.913,-1,-0.722],[0.627,0.855,0.971,0.004]]],
  [TEX.PINE_B]: [[[0,0.891],[-1,-1],[0.999,0.826]],[[0,0.594,0.891],[-1,-1,-0.451],[0.993,0.884,0.072]],[[0,0.125,0.594,0.891],[-0.11,-1,-1,-0.451],[0.538,0.971,0.884,0.072]]],
  [TEX.LARCH_A]: [[[0,0.969],[-0.981,-0.797],[0.745,1]],[[0,0.344,0.969],[-0.286,-1,-0.505],[0.394,0.942,0.69]],[[0,0.344,0.781,0.969],[-0.286,-1,-0.652,-0.221],[0.394,0.942,0.768,0.15]]],
  [TEX.LARCH_B]: [[[0,0.984],[-0.839,-0.71],[0.558,0.884]],[[0,0.469,0.984],[-0.212,-1,-0.271],[0.1,0.942,0.547]],[[0,0.313,0.719,0.984],[-0.156,-0.826,-0.71,-0.269],[0.034,0.71,0.768,0.343]]],
  [TEX.DEAD]: [[[0,0.961],[-0.37,-0.826],[0.99,0.739]],[[0,0.344,0.961],[-0.02,-0.71,-0.631],[0.141,0.913,0.357]],[[0,0.344,0.625,0.961],[-0.061,-0.681,-0.681,-0.442],[0.141,0.913,0.304,0.621]]],
};
/**
 * Needle card bent along an axis. o: { layer, half (half width), segs, fold (sides hang down, radians), cols 1|2, flex, phase, crown (function giving normal and occlusion), plane 'h'|'v', u0, u1 (only a part of the picture, then without the tight outline) }
 */
function card(M, ax, o) {
  const E = o.u0 === undefined && OUTLINE[o.layer]?.[Math.min(o.segs, 3) - 1], segs = E ? E[0].length - 1 : o.segs, two = o.cols === 2, base = M.count; const cf = Math.cos(o.fold || 0), sf = Math.sin(o.fold || 0);
  for (let i = 0; i <= segs; i++) {
    const t = E ? E[0][i] : i / segs, f = along(ax, t), h = o.half, S = o.plane === 'v' ? f.u : f.s, U = o.plane === 'v' ? f.s : f.u, put = (a) => { const e = a * h, dn = Math.abs(a) * h * sf, x = f.p[0] + S[0] * e * cf - U[0] * dn, y = f.p[1] + S[1] * e * cf - U[1] * dn, z = f.p[2] + S[2] * e * cf - U[2] * dn, c = o.crown(x, y, z, t); return M.v(x, y, z, c[0], c[1], c[2], o.u0 !== undefined ? lerp(o.u0, o.u1, t) : t, 0.5 + 0.5 * a, o.layer, KIND.CARD, c[3], o.flex * t * t, o.phase); };
    put(E ? E[1][i] : -1); if (two) put(0); put(E ? E[2][i] : 1);
  }
  const k = two ? 3 : 2; for (let i = 0; i < segs; i++) for (let j = 0; j < k - 1; j++) { const a = base + i * k + j; M.q(a, a + k, a + k + 1, a + 1); }
}
/** Shadow caster of one bough: a spine with two twigs on each side, 5 triangles. */
function blade(M, ax, half) {
  const h = (k) => { const q = Math.sin((ax[0].p[1] * 91.7 + ax[0].t[0] * 37.3 + k * 12.9)) * 43758.5; return q - Math.floor(q); }, v = (t, k) => { const c = along(ax, t); return M.v(c.p[0] + c.s[0] * k, c.p[1] + c.s[1] * k, c.p[2] + c.s[2] * k, 0, 1, 0, 0, 0, 0, KIND.WOOD); }, i = M.count;
  v(0, 0.045); v(0, -0.045); v(1, half * (h(4) - 0.5) * 0.5); for (let k = 0; k < 4; k++) { const s = k % 2 ? -1 : 1, t0 = 0.1 + k * 0.17 + 0.1 * h(k + 9), w = 0.24 + 0.08 * h(k + 13); v(t0, -s * half * 0.06); v(Math.min(1, t0 + w), -s * half * 0.06); v(Math.min(1, t0 + w * 0.6 + 0.12 + 0.24 * h(k + 17)), s * half * (0.62 + 0.62 * h(k + 21)) * (1.15 - 0.14 * k)); } for (let k = 0; k < 5; k++) M.ix.push(i + k * 3, i + k * 3 + 1, i + k * 3 + 2);
}
/**
 * Finer caster for the trees close by: the twigs of one bough as plain triangles. Cut-out cards look the same but cost
 * ten times the fill in the sharpest cascade. type: 'larch' bare twigs all around, 'pine' brush, 'spruce' drooping fan.
 */
function fine(M, ax, half, type, r, fl = 0, ph = 0) {
  const v = (t, a, b) => { const k = Math.min(1, t), c = along(ax, k); return M.v(c.p[0] + c.s[0] * a + c.u[0] * b, c.p[1] + c.s[1] * a + c.u[1] * b, c.p[2] + c.s[2] * a + c.u[2] * b, 0, 1, 0, 0, 0, 0, KIND.WOOD, 1, fl * k * k, ph); }, tri = (a, b, c) => M.ix.push(a, b, c);
  if (type === 'larch') { // thin spine, twigs on all sides
    const w = 0.014 + 0.02 * half, a = v(0, w, 0), b = v(0, -w, 0), c = v(0.5, w * 0.7, 0), d = v(0.5, -w * 0.7, 0), e = v(1, 0, 0); tri(a, b, c); tri(b, d, c); tri(c, d, e);
    const L = half / 0.3; for (let k = 0, n = Math.round(clamp(L * 3.4, 4, 10)); k < n; k++) { // every twig carries three short ones
      const t = 0.08 + 0.86 * (k + r()) / n, q = r.range(-0.75, 0.75) + (k % 2 ? 0 : Math.PI), l = half * r.range(0.6, 1.1) * (1.15 - 0.62 * t), x = Math.cos(q) * l, y = Math.sin(q) * l - l * 0.22, d = 0.55 * l / L, g = 0.02 / L; tri(v(t - g, 0, 0), v(t + g, 0, 0), v(t + d, x, y));
      for (let m = 0; m < 3; m++) { const f = 0.2 + 0.26 * m + 0.1 * r(), e = (m + k) % 2 ? 0.38 : -0.24, h = r.range(0.8, 1.45), w = 0.085; tri(v(t + d * (f - w), x * (f - w), y * (f - w)), v(t + d * (f + w), x * (f + w), y * (f + w)), v(t + d * f + e * h * l / L, x * (f + 0.2 * h), y * (f + 0.2 * h) - 0.07 * l)); } } return;
  }
  if (type === 'spruce') { // two hanging wings, a serrated edge and a few twigs straight down
    const f = r.range(0.35, 0.6), i = v(0.03, 0, 0), j = v(1, 0, 0); for (const s of [-1, 1]) { const w1 = half * r.range(0.5, 0.68), w2 = half * r.range(0.36, 0.52), a = v(0.36, s * w1, -w1 * f), b = v(0.74, s * w2, -w2 * f); tri(i, a, b); tri(i, b, j); for (let k = 0; k < 3; k++) { const t = 0.2 + 0.22 * k + 0.08 * r(), l = half * r.range(0.75, 1.02) * (1.05 - 0.55 * t); tri(v(t, s * l * 0.4, -l * f * 0.4), v(t + 0.17, s * l * 0.4, -l * f * 0.4), v(t + 0.2, s * l, -l * f)); } }
    for (let k = 0; k < 3; k++) { const t = 0.2 + 0.25 * k + 0.1 * r(), d = Math.min(0.5, half * r.range(0.6, 1.1)); tri(v(t - 0.07, 0, 0), v(t + 0.07, 0, 0), v(t, half * r.range(-0.12, 0.12), -d)); } return;
  }
  const q0 = r() * Math.PI; for (let k = 0; k < 2; k++) { // pine: two crossed brushes with loose tufts
    const q = q0 + k * 1.57 + r.range(-0.3, 0.3), c = Math.cos(q), s = Math.sin(q), at = (t, e) => v(t, c * e, s * e), a = at(0.1, 0), b = at(r.range(0.5, 0.7), half * r.range(0.5, 0.72)), d = at(r.range(0.5, 0.7), -half * r.range(0.5, 0.72)), e = at(1, 0); tri(a, b, d); tri(b, e, d);
    for (let g = 0; g < 3; g++) { const m = g % 2 ? -1 : 1, t = r.range(0.35, 0.8), l = half * r.range(0.8, 1.15); tri(at(t - 0.02, m * l * 0.3), at(t + 0.2, m * l * 0.3), at(t + 0.24, m * l)); }
  }
}
/** Hanging twigs under a bough. */
function curtain(M, ax, o) {
  const base = M.count; for (let i = 0; i <= o.segs; i++) { const t = i / o.segs, f = along(ax, t), d = o.drop; for (const a of [0, 1]) { const x = f.p[0] + f.s[0] * o.skew * a * d, y = f.p[1] - a * d, z = f.p[2] + f.s[2] * o.skew * a * d, c = o.crown(x, y, z, t); M.v(x, y, z, c[0], c[1], c[2], t, a ? 0.5 + 0.435 - d / o.scale : 0.94, TEX.SPRUCE_HANG, KIND.CARD, c[3] * (a ? 0.92 : 0.6), o.flex * t * t + a * 0.1, o.phase); } }
  for (let i = 0; i < o.segs; i++) { const a = base + i * 2; M.q(a, a + 2, a + 3, a + 1); }
}
/** Pillow of snow lying along a bough. o: { from, to, half, thick, segs, rows (3|4 quads across), sag, r, ao } */
function pillow(M, ax, o) {
  const v0 = M.count, i0 = M.ix.length, r = o.r, k = o.rows + 1, X = o.rows === 4 ? [-1, -0.62, 0, 0.62, 1] : o.rows === 2 ? [-1, 0, 1] : [-1, -0.45, 0.45, 1], Y = o.rows === 4 ? [-0.25, 0.68, 1, 0.68, -0.25] : o.rows === 2 ? [-0.2, 1, -0.2] : [-0.25, 0.92, 0.92, -0.25], off = r.range(-0.12, 0.12);
  for (let i = 0; i <= o.segs; i++) {
    const g = i / o.segs, t = lerp(o.from, o.to, g), f = along(ax, t), pr = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(g * 2 - 1), 3)), 0.55), w = o.half * (0.18 + 0.82 * pr) * o.shape(t) * r.range(0.86, 1.14), h = o.thick * (0.1 + 0.9 * pr) * r.range(0.72, 1.25), sf = Math.sin(o.sag), cf = Math.cos(o.sag), end = i === 0 ? -0.04 : i === o.segs ? 0.05 : 0;
    for (let j = 0; j < k; j++) { const a = X[j] + (j && j < k - 1 ? r.range(-0.12, 0.12) + off : 0), e = a * w, dn = Math.abs(a) * w * sf, up = h * Y[j] * (j && j < k - 1 ? r.range(0.85, 1.12) : 1), x = f.p[0] + f.s[0] * e * cf - f.u[0] * dn + f.t[0] * end, y = f.p[1] + f.s[1] * e * cf - f.u[1] * dn + f.t[1] * end + up, z = f.p[2] + f.s[2] * e * cf - f.u[2] * dn + f.t[2] * end; M.v(x, y, z, 0, 1, 0, g, X[j], TEX.SNOW, KIND.SNOW, o.ao(x, y, z, t), o.flex * t * t, o.phase, Math.max(0, up) + 0.02); }
  }
  for (let i = 0; i < o.segs; i++) for (let j = 0; j < k - 1; j++) { const a = v0 + i * k + j; M.q(a, a + 1, a + k + 1, a + k); }
  M.smooth(v0, i0);
}
/** Pillow of the middle models: a low pyramid along a bough, 4 triangles. */
function cushion(M, ax, o) {
  const a = along(ax, o.from), b = along(ax, o.to), c = along(ax, (o.from + o.to) / 2), v0 = M.count, i0 = M.ix.length, dn = Math.sin(o.sag) * o.half, tm = (o.from + o.to) / 2, put = (p, x, y, z, e, t, l) => M.v(p[0] + x, p[1] + y, p[2] + z, 0, 1, 0, 0.5, e, TEX.SNOW, KIND.SNOW, o.ao, o.flex * t * t, o.phase, l);
  put(a.p, 0, 0, 0, 0.9, o.from, 0.03); put(c.p, c.s[0] * o.half, c.s[1] * o.half - dn, c.s[2] * o.half, 0.9, tm, 0.03); put(b.p, 0, 0, 0, 0.9, o.to, 0.03); put(c.p, -c.s[0] * o.half, -c.s[1] * o.half - dn, -c.s[2] * o.half, 0.9, tm, 0.03); put(c.p, 0, o.thick, 0, 0, tm, o.thick);
  for (let k = 0; k < 4; k++) M.ix.push(v0 + k, v0 + (k + 1) % 4, v0 + 4); M.smooth(v0, i0);
}
/** Cushion of snow. rx, rz: half sizes, h: height, K: corners, rings 1|2 */
function dome(M, x, y, z, yaw, rx, rz, h, K, rings, r, flex, phase, ao) {
  const v0 = M.count, i0 = M.ix.length, ph = r() * 6, c = Math.cos(yaw), s = Math.sin(yaw); M.v(x + (r() - 0.5) * rx * 0.3, y + h, z + (r() - 0.5) * rz * 0.3, 0, 1, 0, 0.5, 0, TEX.SNOW, KIND.SNOW, 1, flex, phase, h + 0.03); const R = rings === 2 ? [[0.62, 0.78], [1, -0.05]] : [[1, 0]];
  for (const [q, f] of R) for (let j = 0; j < K; j++) { const a = j / K * TAU + ph, k = q * r.range(0.8, 1.2), u = Math.cos(a) * rx * k, v = Math.sin(a) * rz * k, up = h * f * r.range(0.85, 1.15); M.v(x + u * c + v * s, y + up, z - u * s + v * c, 0, 1, 0, 0.5, q, TEX.SNOW, KIND.SNOW, f > 0.5 ? 1 : ao, flex, phase, Math.max(0, up) + 0.03); }
  for (let j = 0; j < K; j++) M.ix.push(v0, v0 + 1 + (j + 1) % K, v0 + 1 + j); if (rings === 2) for (let j = 0; j < K; j++) { const a = v0 + 1 + j, b = v0 + 1 + (j + 1) % K; M.q(a, b, b + K, a + K); } M.smooth(v0, i0);
}
/** Round stem through frames given as { p, r }. sides 3..10 */
function tube(M, pts, sides, layer, o = {}) {
  const v0 = M.count, n = pts.length; let len = 0; for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(n - 1, i + 1)].p, t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l; const ref = Math.abs(t[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]; let s = [t[1] * ref[2] - t[2] * ref[1], t[2] * ref[0] - t[0] * ref[2], t[0] * ref[1] - t[1] * ref[0]]; const sl = Math.hypot(...s); s = s.map((q) => q / sl); const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    if (i) len += Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1], pts[i].p[2] - pts[i - 1].p[2]);
    for (let j = 0; j <= sides; j++) { const an = j / sides * TAU, c = Math.cos(an), q = Math.sin(an), nx = s[0] * c + u[0] * q, ny = s[1] * c + u[1] * q, nz = s[2] * c + u[2] * q, r = pts[i].r * (o.lump ? 1 + o.lump(an, i) : 1); M.v(pts[i].p[0] + nx * r, pts[i].p[1] + ny * r, pts[i].p[2] + nz * r, nx, ny, nz, len / 2 + (o.u || 0), j / sides * (o.wrap || 1), layer, KIND.WOOD, o.ao ? o.ao(i / (n - 1)) : 0.7, (o.flex || 0) * (i / (n - 1)) ** 2, o.phase || 0); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = v0 + i * (sides + 1) + j; M.q(a, a + sides + 1, a + sides + 2, a + 1); }
}
/** Snow around the foot: a low rim with a shallow well at the trunk. */
function foot(M, r, rad, size, lod) {
  if (lod >= 2) return;
  const v0 = M.count, i0 = M.ix.length, S = lod ? 7 : 14, g = 0.5 + size * 0.5, R = lod ? [[rad * 0.7, 0.12, 0], [rad + size * 0.5, 0.13, 0.5], [rad + size * 1.15, -0.1, 1]] : [[rad * 0.6, 0.06, 0], [rad + size * 0.2, 0.1, 0.2], [rad + size * 0.46, 0.16, 0.45], [rad + size * 0.8, 0.07, 0.72], [rad + size * 1.25, -0.08, 1]], ph = r() * 6;
  for (let i = 0; i < R.length; i++) for (let j = 0; j <= S; j++) { const a = (j % S) / S * TAU, k = 1 + 0.2 * Math.sin(a * 2 + ph) + 0.1 * Math.sin(a * 3 + ph * 2), q = R[i][0] * (i ? k : 1); M.v(Math.sin(a) * q, R[i][1] * g * (i && i < R.length - 1 ? 0.8 + 0.4 * Math.sin(a + ph) : 1), Math.cos(a) * q, 0, 1, 0, R[i][2], 0, TEX.SNOW, KIND.GROUND, i ? 1 : 0.55); }
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < S; j++) { const a = v0 + i * (S + 1) + j; M.q(a, a + S + 1, a + S + 2, a + 1); }
  M.smooth(v0, i0);
}
/** Trunk centre line with a slow bend. Returns { at(y), pts(n) } */
function stem(H, r0, r, o = {}) {
  const b = o.bend || 0, a1 = r() * TAU, a2 = r() * TAU, k1 = r.range(0.4, 1) * 0.035 * H * (1 + b * 4), k2 = r.range(0.3, 1) * 0.012 * H, lean = o.lean || 0, la = o.leanAt ?? 0;
  const at = (y) => { const t = clamp(y / H, 0, 1), s = Math.sin(t * 2.3) * k1 * t, w = Math.sin(t * 7 + a2) * k2 * t; return [Math.sin(a1) * s + Math.cos(a1) * w + Math.sin(la) * lean * t * t * H, y, Math.cos(a1) * s - Math.sin(a1) * w + Math.cos(la) * lean * t * t * H]; };
  const rad = (y) => { const t = clamp(y / H, 0, 1); return r0 * (Math.pow(1 - t, 0.85) * 0.97 + 0.03) * (1 + 0.34 * Math.exp(-y / (r0 * 2.4))); };
  return { at, rad, pts: (n, y0 = -0.5, y1 = H) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), y = y0 + (y1 - y0) * (t * 0.7 + t * t * 0.3); return { p: at(Math.max(0, y)).map((q, k) => (k === 1 ? y : q)), r: rad(Math.max(0, y)) }; }) };
}
const spin = (r) => { let a = r() * TAU; return () => (a += 2.39996 + r.range(-0.25, 0.25)); };

// ---- species -------------------------------------------------------------------------------------------------------
/** Norway spruce: drooping boughs that overlap like shingles, each with snow along its back. */
function spruce(M, r, lod, o) {
  const H = o.h, R = o.r, st = stem(H, o.trunk, r), next = spin(r), y0 = o.from * H; tube(M, st.pts(lod ? 5 : 12), lod === 2 ? 3 : lod ? 5 : 7, TEX.BARK, { wrap: 1, ao: (t) => (t < 0.04 ? 0.6 : 0.22 + 0.25 * t) });
  const reach = (y) => R * Math.pow(clamp(1 - (y - y0) / (H - y0), 0, 1), 0.78) * smooth(-0.14, 0.12, (y - y0) / (H - y0)) + 0.12, N = o.n;
  for (let i = 0; i < N; i++) {
    const t = Math.pow((i + r()) / N, 1.18), y = lerp(y0, H * 0.985, 1 - Math.pow(1 - t, 1.12)), k = (y - y0) / (H - y0), len = Math.max(0.24, reach(y) * r.range(0.7, 1.14)), yaw = next(), c = st.at(y), pitch = lerp(0.05, 0.8, Math.pow(k, 1.6)) + r.range(-0.14, 0.14), droop = lerp(0.92, 0.5, k) * r.range(0.75, 1.3) * o.load, big = len > 0.95, ph = r(), fl = Math.min(1, len / 2.2);
    const ax = axis({ x: c[0], y, z: c[2], yaw, pitch, len, droop, lift: 0.4 * r(), swing: r.range(-0.25, 0.25), roll: r.range(-0.22, 0.22) }, 5), q0 = reach(y) + 0.1;
    const crown = (x, yv, z) => { const dx = x - c[0], dz = z - c[2], l = Math.hypot(dx, dz) || 1, q = l / q0; return [dx / l, 0.45, dz / l, (0.16 + 0.84 * smooth(0.12, 0.95, q)) * (0.84 + 0.16 * k)]; };
    const half = len * 0.29 * r.range(0.9, 1.18), fold = r.range(0.3, 0.6), layer = r() < 0.5 ? TEX.SPRUCE_A : TEX.SPRUCE_B, sr = rng((r() * 1e9) | 0), drop = r(), skew = r.range(-0.35, 0.35); if (lod && len < 0.55 && i % 2) continue; if (lod === 2) { blade(M, ax, half * 1.1); continue; } if (lod === 3) { fine(M, ax, half, 'spruce', sr, fl, ph); continue; }
    card(M, ax, { layer, half, segs: lod ? (big ? 2 : 1) : big ? 4 : 3, cols: lod ? 1 : 2, fold, flex: fl, phase: ph, crown });
    if (len > 0.7) curtain(M, ax, { segs: lod ? 1 : big ? 3 : 2, drop: Math.min(0.6, len * 0.3) * (0.8 + 0.4 * drop), scale: 1.15 * Math.max(0.55, len / 2.3), skew, flex: fl, phase: ph, crown });
    const from = sr.range(0.05, 0.16), to = sr.range(0.74, 0.92), thick = (0.05 + 0.062 * len) * o.snow; if (lod) { cushion(M, ax, { from, to, half: half * 0.62, thick: thick * 1.1, sag: fold * 0.7, ao: 0.9, flex: fl, phase: ph }); continue; }
    const lump = [0, 1, 2, 3, 4, 5, 6].map(() => sr.range(0.62, 1.3)); pillow(M, ax, { from, to, half: half * 0.44, thick, segs: big ? 5 : 3, rows: 3, sag: fold * 0.7, r: sr, len, shape: (t2) => (1.05 - 0.45 * t2) * lump[Math.round(t2 * 6)], ao: (x, yv, z, t2) => 0.55 + 0.45 * smooth(0, 0.6, t2), flex: fl, phase: ph });
  }
  if (lod === 2) return;
  // dark twigs close to the trunk close the gaps between the boughs
  for (let i = 0, n = Math.round(H * 1.5); i < n; i++) { const k = (i + r()) / n, y = lerp(y0 + 0.3, H * 0.93, k), c = st.at(y), q = reach(y), len = Math.max(0.35, q * 0.62), ph = r(), ax = axis({ x: c[0], y: y + 0.12, z: c[2], yaw: r() * TAU, pitch: -0.15 + 0.5 * k, len, droop: 0.5, lift: 0 }, 2); if (lod === 3) { fine(M, ax, Math.min(0.5, len * 0.45), 'pine', r, 0.1, ph); continue; } card(M, ax, { layer: TEX.SPRUCE_B, half: Math.min(0.55, len * 0.5), segs: 1, cols: 1, flex: 0.1, phase: ph, crown: (x, yv, z) => { const l = Math.hypot(x - c[0], z - c[2]); return [x - c[0], 0.3, z - c[2] + 1e-3, 0.14 + 0.3 * l / (q + 0.1)]; }, plane: 'v' }); }
  const tp = st.at(H), sp = axis({ x: tp[0], y: H - 0.35, z: tp[2], yaw: 0, pitch: 1.5, len: 0.75, droop: 0, lift: 0 }, 2), cr = () => [0, 1, 0, 1]; if (lod === 3) { fine(M, sp, 0.1, 'pine', r); return; } for (const pl of ['h', 'v']) card(M, sp, { layer: TEX.SPRUCE_A, half: 0.12, segs: 1, cols: 1, flex: 0.3, phase: 0, crown: cr, plane: pl, u0: 0.55, u1: 1 });
  foot(M, r, o.trunk, o.foot, lod);
}

/** Swiss stone pine: dense rounded crown of upturned tufts with cushions of snow, often several tops when old. */
function pine(M, r, lod, o) {
  const H = o.h, R = o.r, st = stem(H, o.trunk, r, { bend: o.bend || 0, lean: o.lean || 0, leanAt: o.leanAt || 0 }), next = spin(r), y0 = o.from * H; tube(M, st.pts(lod ? 5 : 11), lod === 2 ? 3 : lod ? 5 : 7, TEX.BARK, { wrap: 1, ao: (t) => (t < 0.05 ? 0.6 : 0.2 + 0.15 * t) });
  const prof = (t) => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.32) / 0.7), 2)), 0.62) * lerp(0.66, 1, smooth(0, 0.32, t)), reach = (y) => R * prof(clamp((y - y0) / (H - y0), 0, 1)) + 0.16, flag = o.flag || 0;
  const crown = (x, y, z) => { const c = st.at(clamp(y, 0, H)), dx = x - c[0], dz = z - c[2], l = Math.hypot(dx, dz) || 1e-3, t = clamp((y - y0) / (H - y0), 0, 1), q = l / reach(Math.min(y, H * 0.97)), up = lerp(0.25, 1.1, smooth(0.45, 1, t)); return [dx / l, up, dz / l, 0.14 + 0.86 * smooth(0.35, 1.0, Math.max(q, smooth(0.84, 1, t))) * (0.82 + 0.18 * t)]; };
  const brush = (x, y, z, yaw, pitch, len) => {
    const ph = r(), ax = axis({ x, y, z, yaw, pitch, len, droop: r.range(-0.1, 0.3) * o.load, lift: r.range(0.1, 0.5), swing: r.range(-0.3, 0.3), roll: r.range(-0.45, 0.45) }, 3), half = len * 0.4, fl = Math.min(0.8, len / 2.4), a = r() < 0.5, thin = r(), sr = rng((r() * 1e9) | 0); if (lod === 2) { if (thin < 0.64) blade(M, ax, half * 1.24); return; } if (lod === 3) { fine(M, ax, half, 'pine', sr, fl, ph); return; } if (lod) { if (thin < 0.58) card(M, ax, { layer: a ? TEX.PINE_A : TEX.PINE_B, half: half * 1.46, segs: 1, cols: 1, flex: fl, phase: ph, crown }); if (thin > 0.5) card(M, ax, { layer: a ? TEX.PINE_B : TEX.PINE_A, half: half * 1.42, segs: 1, cols: 1, flex: fl, phase: ph, crown, plane: 'v' }); } else {
    card(M, ax, { layer: a ? TEX.PINE_A : TEX.PINE_B, half, segs: 2, cols: 2, fold: -0.3, flex: fl, phase: ph, crown }); card(M, ax, { layer: a ? TEX.PINE_B : TEX.PINE_A, half: half * 0.85, segs: 1, cols: 1, flex: fl, phase: ph, crown, plane: 'v' });
    }
    // a lump of snow in the crook of the upturned brush, needles stick out around it
    const flat = Math.cos(pitch + 0.15), t = sr.range(0.36, 0.6), big = sr(); if (flat < 0.5 || big < (lod ? 0.46 : 0.3)) return; const f = along(ax, t), k = lerp(0.6, 1.15, big) * o.snow * (lod ? 1.12 : 1); dome(M, f.p[0], f.p[1] + len * 0.015, f.p[2], yaw, half * sr.range(0.5, 0.78) * k, len * sr.range(0.2, 0.32) * k, len * sr.range(0.13, 0.22) * k, lod ? 4 : 6, lod ? 1 : 2, sr, fl * t * t, ph, 0.75);
  };
  const n = o.n; for (let i = 0; i < n; i++) {
    const t = Math.pow((i + r()) / n, 0.9), y = lerp(y0, H * 0.96, t), yaw = next(), side = flag ? lerp(1, 0.28, 0.5 - 0.5 * Math.cos(yaw - (o.leanAt || 0))) : 1; if (flag && side < 0.45 && r() < 0.6) continue;
    const len = reach(y) * r.range(0.72, 1.12) * side, c = st.at(y), pitch = lerp(-0.05, 0.95, Math.pow(t, 1.8)) + r.range(-0.12, 0.18), size = r.range(0.95, 1.3) * o.brush * lerp(1, 0.88, t), inner = Math.max(0.05, len - size * 0.9), ax = axis({ x: c[0], y, z: c[2], yaw, pitch: pitch - 0.1, len: Math.max(0.12, inner), droop: 0.3 * o.load, lift: 0.35 }, 3), e = ax[3], p2 = Math.asin(clamp(e.t[1], -1, 1));
    if (inner > 0.45 && !lod) tube(M, [0, 2, 3].map((k) => ({ p: ax[k].p, r: lerp(0.034, 0.015, k / 3) * Math.min(1.3, len / 1.8) })), 3, TEX.BARK, { ao: (k) => 0.16 + 0.25 * k, flex: 0.3 });
    brush(e.p[0], e.p[1], e.p[2], yaw + r.range(-0.2, 0.2), p2 + r.range(0.05, 0.3), size); let q = r() < 0.5 ? 1 : -1; const m = Math.round(clamp(len * 1.75, 1, 4)); for (let k = 0; k < m; k++) { const f = along(ax, lerp(0.95, 0.3, (k + r() * 0.6) / m)); brush(f.p[0], f.p[1], f.p[2], yaw + q * r.range(0.5, 1.05), p2 + r.range(0.05, 0.5), size * r.range(0.78, 1)); q = -q; }
  }
  if (lod !== 2) for (let i = 0, m = Math.round(H * 1.7); i < m; i++) { const k = (i + r()) / m, y = lerp(y0 + 0.2, H * 0.9, k), c = st.at(y), q = reach(y), len = Math.max(0.4, q * 0.6), ph = r(), ax = axis({ x: c[0], y, z: c[2], yaw: r() * TAU, pitch: r.range(0.1, 0.7), len, droop: 0.2, lift: 0 }, 2); if (lod === 3) { fine(M, ax, Math.min(0.55, len * 0.4), 'pine', r, 0.1, ph); continue; } card(M, ax, { layer: r() < 0.5 ? TEX.PINE_A : TEX.PINE_B, half: Math.min(0.65, len * 0.45), segs: 1, cols: 1, flex: 0.1, phase: ph, crown: (x, yv, z) => { const l = Math.hypot(x - c[0], z - c[2]); return [x - c[0], 0.3, z - c[2] + 1e-3, 0.13 + 0.3 * l / (q + 0.1)]; }, plane: 'v' }); }
  for (let k = 0; k < (o.tops || 1); k++) { const a = k / (o.tops || 1) * TAU + 1, d = k ? r.range(0.25, 0.5) * R : 0, y = H * (k ? r.range(0.86, 0.95) : 0.98), c = st.at(y); for (let j = 0; j < 3; j++) brush(c[0] + Math.sin(a) * d, y - 0.4, c[2] + Math.cos(a) * d, a + j * 2.1, r.range(1.0, 1.4), r.range(0.8, 1.05) * o.brush); }
  foot(M, r, o.trunk, o.foot, lod);
}

/** European larch in winter: bare ochre twigs, thin lines of snow. */
function larch(M, r, lod, o) {
  const H = o.h, R = o.r, st = stem(H, o.trunk, r, { bend: o.bend || 0 }), next = spin(r), y0 = o.from * H; tube(M, st.pts(lod ? 6 : 14), lod === 2 ? 3 : lod ? 5 : 8, TEX.BARK_LARCH, { wrap: 1, ao: (t) => 0.5 + 0.35 * t, lump: lod ? null : (a, i) => 0.05 * Math.sin(a * 3 + i * 1.7) });
  const reach = (y) => { const t = clamp((y - y0) / (H - y0), 0, 1); return R * Math.pow(1 - t, 0.74) * lerp(0.7, 1, smooth(0, 0.2, t)) + 0.15; }, crown = (x, y, z) => { const c = st.at(clamp(y, 0, H)), dx = x - c[0], dz = z - c[2], l = Math.hypot(dx, dz) || 1e-3; return [dx / l, 0.5, dz / l, 0.55 + 0.45 * smooth(0, 0.8, l / reach(Math.min(y, H)))]; };
  const n = o.n; for (let i = 0; i < n; i++) {
    const t = Math.pow((i + r() * 0.8) / n, 0.92), y = lerp(y0, H * 0.975, t), yaw = next(), len = Math.max(0.3, reach(y) * r.range(0.5, 1.2)), c = st.at(y), ph = r(), ax = axis({ x: c[0], y, z: c[2], yaw, pitch: lerp(-0.1, 0.72, Math.pow(t, 1.8)) + r.range(-0.2, 0.2), len, droop: r.range(0.25, 0.7), lift: r.range(0.35, 0.95), swing: r.range(-0.4, 0.4), roll: r.range(-0.5, 0.5) }, 5), a = r() < 0.5, half = Math.max(0.2, len * 0.3), fl = Math.min(1, len / 2.6), th = r(), sr = rng((r() * 1e9) | 0); if (lod === 2) { blade(M, ax, half * 0.42); continue; } if (lod === 3) { fine(M, ax, half, 'larch', sr, fl, ph); continue; }
    card(M, ax, { layer: a ? TEX.LARCH_A : TEX.LARCH_B, half, segs: lod ? (len > 1.2 ? 2 : 1) : 3, cols: 1, flex: fl, phase: ph, crown }); if (!lod || th < 1) card(M, ax, { layer: a ? TEX.LARCH_B : TEX.LARCH_A, half: half * 1.05, segs: lod ? 1 : 3, cols: 1, flex: fl, phase: ph, crown, plane: 'v' });
    if (!lod) { const rb = Math.min(0.036, 0.011 + 0.0095 * len) * o.wood; if (len > 0.55) tube(M, [0, 1, 3, 5].map((k) => ({ p: ax[k].p, r: rb * (1 - k / 5.6) })), 3, TEX.BARK_LARCH, { ao: () => 0.7, flex: fl, phase: ph }); if (len > 0.8) pillow(M, ax, { from: 0.02, to: sr.range(0.45, 0.8), half: rb * 1.25, thick: rb * 1.6 * o.snow, segs: 3, rows: 3, sag: 0, r: sr, len, shape: (k) => 1 - 0.55 * k, ao: () => 1, flex: fl, phase: ph }); }
  }
  foot(M, r, o.trunk, o.foot, lod);
}

/** Dead standing tree with a broken top. */
function snag(M, r, lod, o) {
  const H = o.h, st = stem(H * 1.25, o.trunk, r, { bend: 0.2 }), next = spin(r), pts = st.pts(lod ? 5 : 12, -0.5, H); pts[pts.length - 1].r *= 0.35; tube(M, pts, lod === 2 ? 3 : lod ? 5 : 8, TEX.WOOD, { wrap: 1, ao: () => 0.85, lump: lod ? null : (a, i) => 0.09 * Math.sin(a * 2 + i) });
  const crown = (x, y, z) => { const l = Math.hypot(x, z) || 1; return [x / l, 0.4, z / l, 0.9]; };
  for (let i = 0; i < o.n; i++) { const t = (i + r()) / o.n, y = lerp(H * 0.12, H * 0.96, t), yaw = next(), len = lerp(o.r, o.r * 0.45, t) * r.range(0.25, 1), c = st.at(y), ph = r(), ax = axis({ x: c[0], y, z: c[2], yaw, pitch: r.range(-0.35, 0.35), len, droop: r.range(0, 0.5), lift: r.range(0, 0.5), swing: r.range(-0.5, 0.5) }, 4), vert = r() < 0.5; if (lod === 2) { blade(M, ax, len * 0.05); continue; } if (lod === 3) { fine(M, ax, len * 0.16, 'larch', r); continue; } card(M, ax, { layer: TEX.DEAD, half: Math.max(0.14, len * 0.26), segs: 2, cols: 1, flex: 0.2, phase: ph, crown, plane: vert ? 'v' : 'h' }); if (!lod) tube(M, [0, 1, 2, 4].map((k) => ({ p: ax[k].p, r: 0.026 * (1 - k / 4.6) })), 3, TEX.WOOD, { ao: () => 0.8 }); }
  foot(M, r, o.trunk, o.foot, lod);
}

/** All tree models. h: height in metres of the model as built, r: crown radius, trunk: radius at the foot, n: boughs. */
export const TREES = [
  { id: 'pineA', sp: 'pine', fn: pine, seed: 101, h: 12, r: 2.35, trunk: 0.19, from: 0.1, n: 66, brush: 1, load: 1, snow: 1, foot: 0.95 },
  { id: 'pineB', sp: 'pine', fn: pine, seed: 211, h: 14.5, r: 2.6, trunk: 0.23, from: 0.14, n: 76, brush: 1.08, load: 1.15, snow: 1.1, foot: 1.05, tops: 2 },
  { id: 'pineC', sp: 'pine', fn: pine, seed: 307, h: 10, r: 2.6, trunk: 0.22, from: 0.12, n: 60, brush: 1.08, load: 1.2, snow: 1.15, foot: 1, tops: 3, bend: 0.25 },
  { id: 'larchA', sp: 'larch', fn: larch, seed: 401, h: 17, r: 2.9, trunk: 0.2, from: 0.14, n: 118, wood: 1, snow: 1, foot: 0.85 },
  { id: 'larchB', sp: 'larch', fn: larch, seed: 503, h: 15, r: 3.3, trunk: 0.23, from: 0.1, n: 112, wood: 1.15, snow: 1.1, foot: 0.95, bend: 0.25 },
  { id: 'larchC', sp: 'larch', fn: larch, seed: 601, h: 12, r: 2.2, trunk: 0.14, from: 0.12, n: 92, wood: 0.85, snow: 1, foot: 0.7 },
  { id: 'spruceA', sp: 'spruce', fn: spruce, seed: 701, h: 16, r: 2.6, trunk: 0.19, from: 0.05, n: 150, load: 1, snow: 1, foot: 0.9 },
  { id: 'spruceB', sp: 'spruce', fn: spruce, seed: 809, h: 13, r: 2.45, trunk: 0.17, from: 0.04, n: 132, load: 1.25, snow: 1.25, foot: 0.85 },
  { id: 'youngS', sp: 'young', fn: spruce, seed: 907, h: 3.4, r: 1.05, trunk: 0.05, from: 0.05, n: 56, load: 1.1, snow: 1.15, foot: 0.45 },
  { id: 'youngP', sp: 'young', fn: pine, seed: 1009, h: 3.2, r: 0.8, trunk: 0.06, from: 0.08, n: 24, brush: 0.62, load: 1, snow: 1.2, foot: 0.45 },
  { id: 'windA', sp: 'wind', fn: pine, seed: 1103, h: 3.6, r: 1.6, trunk: 0.13, from: 0.12, n: 32, brush: 0.74, load: 0.9, snow: 0.9, foot: 0.7, bend: 0.5, lean: 0.28, leanAt: 0, flag: 1 },
  { id: 'windB', sp: 'wind', fn: spruce, seed: 1201, h: 4.2, r: 1.2, trunk: 0.1, from: 0.03, n: 62, load: 1.3, snow: 1.1, foot: 0.6 },
  { id: 'snag', sp: 'snag', fn: snag, seed: 1301, h: 8.5, r: 1.9, trunk: 0.15, n: 20, foot: 0.75 },
];

/** Rows of the outline used by the far shadow casters. */
export const ROWS = 12;
/** Builds all levels of every model. Returns [{ ...def, lods: [near, middle, coarse caster, fine caster], tris: [], top, low, wide, outline: radius at ROWS heights }] */
export function buildTrees() {
  return TREES.map((o) => {
    const lods = [], tris = [], outline = new Float32Array(ROWS); let top = 0, wide = 0, low = 0;
    for (const lod of [0, 1, 2, 3]) {
      const M = new TreeMesh(); o.fn(M, rng(o.seed), lod, o); if (lod === 2) M.shuffle((o.sp === 'larch' ? 5 : 4) * 6 * 3, 5, rng(7)); lods.push(M.geometry()); tris.push(M.tris); if (lod) continue;
      for (let i = 0; i < M.p.length; i += 3) { if ((M.d[i / 3 * 4] >> 4) === KIND.GROUND) continue; top = Math.max(top, M.p[i + 1]); low = Math.min(low, M.p[i + 1]); wide = Math.max(wide, Math.hypot(M.p[i], M.p[i + 2])); }
      const hits = Array.from({ length: ROWS }, () => []); for (let i = 0; i < M.p.length; i += 3) { if ((M.d[i / 3 * 4] >> 4) === KIND.GROUND) continue; const k = clamp(Math.round(M.p[i + 1] / top * (ROWS - 1)), 0, ROWS - 1); hits[k].push(Math.hypot(M.p[i], M.p[i + 2])); } hits.forEach((h, k) => { h.sort((a, b) => a - b); outline[k] = h.length ? h[Math.floor(h.length * 0.9)] : 0.05; });
    }
    return { ...o, lods, tris, top, wide, low, outline };
  });
}
