// Pictures of twigs, barks and small plants, painted once at start-up. Every twig is modelled leaf by leaf as real 3D strokes and
// photographed from above, so the cards carry true normals and occlusion.
//   A: sqrt(albedo), alpha = coverage     B (half size): normal xy, leaf 1 | wood 0, occlusion
import * as THREE from 'three';
import { fsMaterial, fsPass } from '../render/fsq.js';
import { rng, smooth, lerp } from '../core/math.js';

export const TEX = { SPRUCE: 0, SPRUCE_HANG: 1, PINE_A: 2, PINE_B: 3, BIRCH: 4, OAK: 5, BROAD: 6, ROUND: 7, ROWAN: 8, JUNIPER: 9, DEAD: 10, BARK_PINE: 11, BARK_BIRCH: 12, BARK: 13, P0: 14, P1: 15, P2: 16, P3: 17, P4: 18 };
export const LAYERS = 19; const W = 1024, H = 512;
/** Real size of each twig picture in metres: length along the twig, full width. */
export const SIZE = { 0: [2.3, 1.15], 1: [2.3, 1.15], 2: [1.3, 0.65], 3: [1.3, 0.65], 4: [1.5, 0.75], 5: [1.5, 0.75], 6: [1.5, 0.75], 7: [1.3, 0.65], 8: [1.3, 0.65], 9: [1.0, 0.5], 10: [1.8, 0.9] };
/** Small plants: two per layer, side by side along u. Each is a square picture with the plant growing along +u. [layer, half 0|1, height in metres] */
export const PLANTS = { grass: [14, 0, 0.5], reed: [14, 1, 1.9], fern: [15, 0, 0.85], blueberry: [15, 1, 0.36], heather: [16, 0, 0.42], daisy: [16, 1, 0.55], clover: [17, 0, 0.26], fireweed: [17, 1, 1.35], rose: [18, 0, 0.8], litter: [18, 1, 0.5] };

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Growing list of tapered strokes in twig space: x along the twig, y across, z up. kind: 0 needle, 1 wood, 2 leaf, 3 lobed leaf, 4 disc */
class Strokes {
  constructor(n = 60000) { this.n = 0; this.cap = n; this.d = new Float32Array(n * 14); }
  add(x0, y0, z0, r0, x1, y1, z1, r1, c, k, tx = 0, ty = 0, sh = 1) {
    if (this.n === this.cap) { const d = new Float32Array(this.d.length * 2); d.set(this.d); this.d = d; this.cap *= 2; }
    const d = this.d; let o = this.n++ * 14; d[o++] = x0; d[o++] = y0; d[o++] = z0; d[o++] = r0; d[o++] = x1; d[o++] = y1; d[o++] = z1; d[o++] = r1; d[o++] = c[0] * sh; d[o++] = c[1] * sh; d[o++] = c[2] * sh; d[o++] = k; d[o++] = tx; d[o] = ty;
  }
  /** Leaf blade from its foot along angle a. w: half width */
  leaf(x, y, z, a, len, w, c, sh, r, lobed = false) { const dz = (r() - 0.55) * len * 0.8, s = Math.cos(Math.asin(Math.max(-0.95, Math.min(0.95, dz / len)))); this.add(x, y, z, w, x + Math.cos(a) * len * s, y + Math.sin(a) * len * s, z + dz, w, c, lobed ? 3 : 2, (r() - 0.5) * 1.1, (r() - 0.5) * 1.1, sh); }
}
const NEEDLE = 0, WOOD = 1, DISC = 4;

/** Dresses a straight twig piece with needles. o: { gap, len, r, open (angle), cols } */
function dress(S, r, a, b, o) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 1e-5) return; const ux = dx / l, uy = dy / l, uz = dz / l, pl = Math.hypot(ux, uy) || 1, px = -uy / pl, py = ux / pl, n = Math.max(1, Math.round(l / o.gap));
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n, x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + dz * t, ph = r() * 6.2832, cs = Math.cos(ph), sn = Math.sin(ph) * 0.8 + 0.12, op = o.open * r.range(0.75, 1.2), co = Math.cos(op), si = Math.sin(op), ln = o.len * r.range(0.7, 1.12);
    const vx = ux * co + px * cs * si, vy = uy * co + py * cs * si, vz = uz * co + sn * si, c = o.cols[(r() * o.cols.length) | 0], sh = r.range(0.72, 1.2) * (0.72 + 0.28 * smooth(-0.6, 0.7, sn));
    S.add(x, y, z, o.r, x + vx * ln, y + vy * ln, z + vz * ln, o.r * 0.45, c, NEEDLE, px * cs * 0.75, py * cs * 0.75, sh);
  }
}
/** A twig as a bent polyline: points [x, y, z, angle]. */
function twigLine(x, y, z, ang, len, step, bend, drop, r, wob = 0.05) {
  const n = Math.max(2, Math.ceil(len / step)), h = len / n, p = [[x, y, z, ang]]; for (let i = 1; i <= n; i++) { ang += bend * h + (r() - 0.5) * wob; const t = i / n; x += Math.cos(ang) * h; y += Math.sin(ang) * h; z -= drop * h * t * 2; p.push([x, y, z, ang]); } return p;
}
const woodLine = (S, p, r0, r1, c, sh = 1) => { const n = p.length - 1; for (let i = 0; i < n; i++) S.add(p[i][0], p[i][1], p[i][2], lerp(r0, r1, i / n), p[i + 1][0], p[i + 1][1], p[i + 1][2], lerp(r0, r1, (i + 1) / n), c, WOOD, 0, 0, sh); };

// ---- needles ---------------------------------------------------------------------------------------------------------
const SPRUCE = ['#35492b', '#2c3f27', '#415732', '#273823', '#4c6338'].map(lin), SPRUCE_WOOD = lin('#5a4631');
function spruce(S, r) {
  const L = 2.3, ph = r() * 6, main = [], N = 40; for (let i = 0; i <= N; i++) { const t = i / N; main.push([t * L * 0.93, Math.sin(t * 2.7 + ph) * 0.03 * t * 2, 0.03 - 0.05 * t * t, 0]); }
  const at = (t) => { const f = t * N, i = Math.min(N - 1, f | 0), k = f - i, a = main[i], b = main[i + 1]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
  woodLine(S, main, 0.014, 0.0035, SPRUCE_WOOD); const nd = { gap: 0.0022, len: 0.0225, r: 0.0015, open: 0.95, cols: SPRUCE };
  for (let i = 22; i < N; i++) dress(S, r, main[i], main[i + 1], nd);
  let side = r() < 0.5 ? 1 : -1; for (let s = 0.07; s < L * 0.92; s += r.range(0.026, 0.046)) {
    side = -side; const t = s / (L * 0.93), p = at(Math.min(0.999, t)), prof = smooth(-0.02, 0.26, t) * Math.pow(1 - t, 0.72) * 1.18, len = Math.min(0.545, (0.05 + 0.5 * prof) * r.range(0.72, 1.12)), a0 = side * (1.14 - 0.42 * t + r.range(-0.1, 0.1));
    const tw = twigLine(p[0], p[1], p[2] - 0.004, a0, len, 0.03, -side * r.range(0.35, 1.0), 0.16, r); woodLine(S, tw, 0.0042, 0.0014, SPRUCE_WOOD, r.range(0.8, 1.2)); const n = tw.length - 1;
    for (let k = 0; k < n; k++) { dress(S, r, tw[k], tw[k + 1], nd); const u = k / n; if (u > 0.08 && u < 0.88 && len > 0.1) for (const q of [1, -1]) { if (r() < 0.22) continue; const l2 = (0.028 + 0.105 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12))) * r.range(0.6, 1.15) * Math.min(1, len / 0.35), t2 = twigLine(tw[k][0], tw[k][1], tw[k][2] - 0.006, tw[k][3] + q * r.range(0.72, 1.0), l2, 0.04, -q * 1.5, 0.3, r); for (let j = 0; j < t2.length - 1; j++) dress(S, r, t2[j], t2[j + 1], nd); } }
  }
}
/** Twigs that hang down from a branch, seen from the side. */
function hang(S, r) {
  const L = 2.3, top = 0.5, nd = { gap: 0.0024, len: 0.0225, r: 0.0015, open: 0.9, cols: SPRUCE }; const main = []; for (let i = 0; i <= 30; i++) main.push([i / 30 * L * 0.95, top + Math.sin(i * 0.3) * 0.008, 0, 0]); woodLine(S, main, 0.013, 0.004, SPRUCE_WOOD); for (let i = 0; i < 30; i++) dress(S, r, main[i], main[i + 1], nd);
  for (let s = 0.03; s < L * 0.95; s += r.range(0.022, 0.04)) {
    const t = s / L, len = (0.12 + 0.62 * smooth(0, 0.2, t) * Math.pow(1 - t, 0.6)) * r.range(0.45, 1.12), tw = twigLine(s, top, r.range(-0.05, 0.05), -1.57 + r.range(-0.3, 0.45), Math.min(len, 0.92), 0.035, r.range(-0.3, 0.3), 0, r, 0.09); woodLine(S, tw, 0.0032, 0.0012, SPRUCE_WOOD); const n = tw.length - 1;
    for (let k = 0; k < n; k++) { dress(S, r, tw[k], tw[k + 1], nd); if (k > 0 && k < n - 1 && r() < 0.8) { const q = r() < 0.5 ? 1 : -1, t2 = twigLine(tw[k][0], tw[k][1], tw[k][2], tw[k][3] + q * r.range(0.4, 0.8), r.range(0.04, 0.12), 0.04, -q * 2, 0, r); for (let j = 0; j < t2.length - 1; j++) dress(S, r, t2[j], t2[j + 1], nd); } }
  }
}
const PINE = ['#4d6647', '#425a3f', '#5b744f', '#38503a', '#6b8357', '#536c4c'].map(lin), PINE_WOOD = lin('#7c573a');
function pine(S, r, wide) {
  const nd = { gap: 0.00062, len: 0.058, r: 0.0013, open: 0.78, cols: PINE };
  const shoot = (x, y, z, ang, years, step, rad, gen) => {
    let a = ang; const home = -Math.sign(ang || 1); for (let i = 0; i < years; i++) {
      const last = years - i, ln = step * r.range(0.85, 1.12), p = twigLine(x, y, z, a, ln, 0.026, (gen ? home * r.range(0.5, 1.5) : 0) + r.range(-0.3, 0.3), gen ? -0.1 : -0.03, r, 0.08), n = p.length - 1; woodLine(S, p, rad * (0.35 + 0.65 * last / years), rad * (0.35 + 0.65 * (last - 1) / years), PINE_WOOD, r.range(0.8, 1.15));
      if (last <= 3) for (let k = 0; k < n; k++) { const tip = last === 1 ? k / n : 0; dress(S, r, p[k], p[k + 1], { ...nd, open: lerp(0.98, 0.40, tip), gap: nd.gap * (last === 3 ? 2.2 : last === 2 ? 1.25 : 1), len: nd.len * (last === 1 ? lerp(1, 0.84, tip) : 1) }); }
      const e = p[n]; x = e[0]; y = e[1]; z = e[2]; a = e[3] * (gen ? 1 : 0.6);
      if (last > 1 && gen < 2) for (const q of [1, -1]) { if (gen && r() < 0.35) continue; shoot(x, y, z, a + q * r.range(0.55, 0.85) * wide, Math.max(1, last - 1 - (r() < 0.35 ? 1 : 0)), step * (gen ? 0.7 : 0.62), rad * 0.62, gen + 1); }
    }
  };
  shoot(0, 0, 0, 0, 5, 0.228, 0.0125, 0); for (const [s, q, y] of [[0.06, 1, 2], [0.11, -1, 2], [0.3, 1, 1], [0.36, -1, 1], [0.55, 1, 1], [0.62, -1, 1]]) shoot(s, 0, 0, q * 0.85 * wide, y, 0.13, 0.006, 1);
}
const JUNIPER = ['#5b7358', '#4a624c', '#6c8466', '#3e5544'].map(lin);
function juniper(S, r) {
  const L = 1.0, nd = { gap: 0.0013, len: 0.013, r: 0.0011, open: 0.95, cols: JUNIPER }, wood = lin('#6b4f38'), main = twigLine(0, 0, 0, 0, L * 0.95, 0.03, 0, 0, r, 0.05); woodLine(S, main, 0.008, 0.002, wood);
  const sub = (p, a, len, g) => { const t = twigLine(p[0], p[1], p[2] + r.range(-0.02, 0.02), a, len, 0.025, -Math.sign(a) * 1.2, 0, r, 0.1); woodLine(S, t, 0.003, 0.001, wood); for (let k = 0; k < t.length - 1; k++) { dress(S, r, t[k], t[k + 1], nd); if (g < 2 && r() < 0.75) sub(t[k], t[k][3] + (r() < 0.5 ? 1 : -1) * r.range(0.4, 0.8), len * r.range(0.25, 0.5), g + 1); } };
  for (let k = 0; k < main.length - 1; k++) { dress(S, r, main[k], main[k + 1], nd); const t = k / main.length; for (const q of [1, -1]) sub(main[k], q * r.range(0.45, 0.8), (0.08 + 0.24 * Math.sin(Math.PI * Math.min(1, t + 0.15))) * r.range(0.7, 1.1), 1); }
}

// ---- leaves ----------------------------------------------------------------------------------------------------------
/** A leafy spray. o: { L, len, wide (half width per length), cols, wood, gap, sub (side twigs), lobed, bunch, droop } */
function spray(S, r, o) {
  const L = o.L, half = L * 0.25, ph = r() * 6, main = []; const N = 30; for (let i = 0; i <= N; i++) { const t = i / N; main.push([t * L * 0.9, Math.sin(t * 4 + ph) * 0.03 * L * t, 0, Math.cos(t * 4 + ph) * 0.1]); } woodLine(S, main, 0.0075, 0.002, o.wood);
  const leaves = (p, gap, a0) => { let q = 1; for (let k = 0; k < p.length - 1; k++) { const a = p[k], b = p[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / gap)); for (let j = 0; j < n; j++) { q = -q; const t = (j + r()) / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t) + r.range(-0.05, 0.09), an = a[3] + q * r.range(0.45, 1.25), ln = o.len * r.range(0.62, 1.12), st = ln * 0.3, c = o.cols[(r() * o.cols.length) | 0], sh = r.range(0.74, 1.2) * (z > 0.02 ? 1.06 : 0.86), x1 = x + Math.cos(an) * st, y1 = y + Math.sin(an) * st;
    if (o.maple) { for (const [d, k2] of [[-1.25, 0.62], [1.25, 0.62], [-0.62, 0.88], [0.62, 0.88], [0, 1]]) S.add(x1, y1, z, ln * 0.2 * k2, x1 + Math.cos(an + d) * ln * k2, y1 + Math.sin(an + d) * ln * k2, z + r.range(-0.01, 0.02), ln * 0.2 * k2, c, 3, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5, sh); }
    else if (o.pinnate) { const m = twigLine(x, y, z, an, ln, ln / 7, q * -0.8 / ln * 0.1, 0.05, r, 0.05); woodLine(S, m, 0.0012, 0.0008, c); for (let e = 1; e < m.length; e++) for (const v of e === m.length - 1 ? [0] : [1, -1]) S.leaf(m[e][0], m[e][1], m[e][2], m[e][3] + v * 1.05, ln * 0.34, ln * 0.05, c, sh * r.range(0.9, 1.1), r); }
    else S.leaf(x1, y1, z, an + r.range(-0.3, 0.3), ln, ln * o.wide, c, sh, r, o.lobed); } } };
  leaves(main.slice(8), o.gap, 0); let side = 1; for (let s = 0.06 * L; s < L * 0.86; s += o.sub * r.range(0.7, 1.3)) {
    side = -side; const t = s / (L * 0.9), m = main[Math.min(N - 1, Math.floor(t * N))], len = half * (0.35 + 0.95 * smooth(-0.05, 0.3, t) * Math.pow(1 - t, 0.45)) * r.range(0.7, 1.1), tw = twigLine(m[0], m[1], m[2], side * r.range(0.65, 1.1), len, 0.03, -side * r.range(0.2, 1.4), o.droop || 0, r, 0.12); woodLine(S, tw, 0.0032, 0.0011, o.wood); leaves(tw, o.gap, 0);
    if (len > 0.14) for (let k = 2; k < tw.length - 1; k += 2) if (r() < 0.6) { const v = r() < 0.5 ? 1 : -1, t2 = twigLine(tw[k][0], tw[k][1], tw[k][2] + r.range(-0.03, 0.04), tw[k][3] + v * r.range(0.5, 1), len * r.range(0.25, 0.5), 0.03, -v, 0, r, 0.1); woodLine(S, t2, 0.0016, 0.0009, o.wood); leaves(t2, o.gap, 0); }
  }
}
const BIRCH = ['#6d8a3c', '#5e7b34', '#7b9845', '#526e30', '#86a24e'].map(lin), OAK = ['#5a7430', '#4b642a', '#688238', '#40572a', '#738d40'].map(lin), BROAD = ['#527030', '#45612b', '#5f7e37', '#3b5427', '#6c8b40'].map(lin), ROUND = ['#647f45', '#55703b', '#738e50', '#4a6335', '#7f9958'].map(lin), ROWAN = ['#557338', '#486430', '#638243', '#3e572b'].map(lin);
function dead(S, r) {
  const L = 1.8, N = 36, g = ['#8a8078', '#766c64', '#9a9087'].map(lin), li = ['#8f9b7c', '#a5af90'].map(lin), ph = r() * 6, main = []; for (let i = 0; i <= N; i++) { const t = i / N; main.push([t * L * 0.95, Math.sin(t * 6 + ph) * 0.03, 0.02, 0]); } woodLine(S, main, 0.015, 0.003, g[1]);
  const sub = (x, y, z, ang, len, rad, gen, side) => { const p = twigLine(x, y, z, ang, len, 0.04, -side * r.range(-0.6, 1.2), 0.05, r, 0.3); woodLine(S, p, rad, rad * 0.3, g[(r() * 3) | 0], r.range(0.75, 1.15)); if (gen < 2) for (let k = 1; k < p.length - 1; k++) if (r() < 0.3) { const q = r() < 0.5 ? 1 : -1; sub(p[k][0], p[k][1], p[k][2], p[k][3] + q * r.range(0.5, 1.1), len * r.range(0.2, 0.55), rad * 0.5, gen + 1, q); }
    if (r() < 0.6) for (let i = 0; i < 26; i++) { const k = (r() * p.length) | 0, e = p[k], a = r() * 6.28; S.add(e[0], e[1], e[2], 0.0014, e[0] + Math.cos(a) * r.range(0.01, 0.045), e[1] + Math.sin(a) * r.range(0.01, 0.045), e[2], 0.0008, li[(r() * 2) | 0], NEEDLE); } };
  let side = 1; for (let s = 0.15; s < L * 0.93; s += r.range(0.08, 0.17)) { side = -side; const t = s / (L * 0.95), m = main[Math.min(N - 1, Math.floor(t * N))]; sub(m[0], m[1], m[2], side * r.range(0.6, 1.25), Math.min(0.42, (0.08 + 0.42 * Math.pow(1 - t, 0.5)) * r.range(0.35, 1.1)), 0.0055, 0, side); }
}

// ---- small plants: a unit square each, x is up from the ground, y sideways -.5 .. .5 -------------------------------------------
const GR = ['#7f9a4a', '#6d8a3e', '#93a95a', '#5c7835', '#a8b06a'].map(lin), STRAW = ['#b6a56c', '#c7b880', '#a4935c'].map(lin), P = {
  grass(S, r, X) { for (let i = 0; i < 95; i++) { const y = r.range(-0.2, 0.2), h = r.range(0.35, 0.93), straw = r() < 0.16, p = twigLine(X + 0.005, y, r.range(-0.1, 0.1), y * 1.6 + r.range(-0.3, 0.3), h, 0.09, r.range(-1.5, 1.5), 0, r, 0.05), c = straw ? STRAW[(r() * 3) | 0] : GR[(r() * 5) | 0], n = p.length - 1; for (let k = 0; k < n; k++) S.add(...p[k].slice(0, 3), 0.0062 * (1 - k / n * 0.55), ...p[k + 1].slice(0, 3), 0.0062 * (1 - (k + 1) / n * 0.85), c, WOOD, 0, 0, lerp(0.55, 1.12, k / n) * r.range(0.9, 1.1)); if (straw && h > 0.6) for (let k = 0; k < 16; k++) { const e = p[n], t = k / 16 * 0.16; S.add(e[0] - t, e[1], 0.05, 0.004, e[0] - t + 0.022, e[1] + (k % 2 ? 1 : -1) * 0.014, 0.06, 0.002, c, WOOD); } } },
  reed(S, r, X) { const c = ['#8a9a55', '#77883f', '#9caa66', '#66783a'].map(lin), pl = lin('#7c6350'); for (let i = 0; i < 26; i++) { const y = r.range(-0.36, 0.36), h = r.range(0.55, 0.94), z = r.range(-0.1, 0.1), p = twigLine(X, y, z, r.range(-0.07, 0.07), h, 0.09, r.range(-0.12, 0.12), 0, r, 0.02), n = p.length - 1, k0 = c[(r() * 4) | 0]; woodLine(S, p, 0.0042, 0.0022, k0, r.range(0.8, 1.1)); for (let k = 1; k < n; k++) { const q = k % 2 ? 1 : -1, l = r.range(0.16, 0.3), t = twigLine(p[k][0], p[k][1], z + 0.02, p[k][3] + q * r.range(0.3, 0.6), l, 0.05, q * r.range(0.5, 4), 0, r, 0.03), m = t.length - 1; for (let j = 0; j < m; j++) S.add(...t[j].slice(0, 3), 0.0068 * (1 - j / m * 0.7), ...t[j + 1].slice(0, 3), 0.0068 * (1 - (j + 1) / m * 0.95), k0, WOOD, 0, 0, r.range(0.85, 1.15)); } if (r() < 0.55) for (let k = 0; k < 34; k++) { const e = p[n], t = k / 34; S.add(e[0] - 0.1 * t, e[1], z + 0.03, 0.002, e[0] - 0.1 * t + 0.03, e[1] + r.range(-1, 1) * 0.02 * (0.4 + t), z + 0.04, 0.001, pl, WOOD, 0, 0, r.range(0.8, 1.3)); } } },
  fern(S, r, X) { const c = ['#5c7a3c', '#4f6d35', '#698645', '#43602f'].map(lin); for (let i = 0; i < 9; i++) { const a = lerp(-1.05, 1.05, (i + 0.5 * r()) / 8), l = r.range(0.72, 0.98), p = twigLine(X + 0.01, a * 0.03, (i % 3) * 0.05, a * 0.75, l, 0.022, a * 0.9 + r.range(-0.2, 0.2), 0, r, 0.02), n = p.length - 1, k0 = c[(r() * 4) | 0]; woodLine(S, p, 0.0045, 0.001, k0, 0.8); for (let k = 3; k < n; k++) { const t = k / n, w = 0.17 * Math.sin(Math.PI * Math.pow(t, 0.6)) * (1.05 - 0.4 * t) + 0.008; for (const q of [1, -1]) { const m = twigLine(p[k][0], p[k][1], p[k][2], p[k][3] + q * 1.15, w, 0.018, -q * 1.5, 0.1, r, 0.02), e = m.length - 1; for (let j = 0; j < e; j++) S.add(...m[j].slice(0, 3), 0.0085 * (1 - j / e * 0.6), ...m[j + 1].slice(0, 3), 0.0085 * (1 - (j + 1) / e * 0.9), k0, WOOD, (r() - 0.5) * 0.4, 0, r.range(0.8, 1.15)); } } } },
  blueberry(S, r, X) { const c = ['#7a9a48', '#69883c', '#8aa955', '#5b7834', '#a0a04c'].map(lin), w = lin('#5f6f3a'), b = lin('#39425f'); const grow = (x, y, z, a, l, g) => { const t = twigLine(x, y, z, a, l, 0.05, r.range(-2, 2), 0, r, 0.2); woodLine(S, t, 0.004, 0.0018, w); for (let k = 0; k < t.length; k++) { if (t[k][0] < X + 0.01 || Math.abs(t[k][1]) > 0.44) continue; if (g < 3 && r() < 0.5) grow(t[k][0], t[k][1], t[k][2] + r.range(-0.08, 0.08), t[k][3] * 0.7 + r.range(-0.9, 0.9), l * 0.55, g + 1); if (g) for (let j = 0; j < 2; j++) S.leaf(t[k][0], t[k][1], t[k][2] + r.range(-0.05, 0.08), t[k][3] + r.range(-1.3, 1.3), r.range(0.045, 0.075), 0.019, c[(r() * 5) | 0], lerp(0.55, 1.15, t[k][0] - X), r); if (g === 3 && r() < 0.012) S.add(t[k][0], t[k][1], 0.2, 0.012, t[k][0] + 0.001, t[k][1], 0.2, 0.012, b, DISC); } }; for (let i = 0; i < 11; i++) grow(X, r.range(-0.2, 0.2), 0, r.range(-0.6, 0.6), r.range(0.35, 0.62), 0); },
  heather(S, r, X) { const c = ['#5d7048', '#4d5f3e', '#6d7f52', '#7a6b4e'].map(lin), f = ['#a8728f', '#b9829c', '#96617e', '#8b6f63'].map(lin), w = lin('#5b4636'); for (let i = 0; i < 64; i++) { const y = r.range(-0.26, 0.26), h = r.range(0.45, 0.93), z = r.range(-0.1, 0.12), t = twigLine(X, y, z, y * 1.5 + r.range(-0.2, 0.2), h, 0.045, r.range(-0.8, 0.8), 0, r, 0.12), n = t.length - 1, bl = r() < 0.42; woodLine(S, t, 0.004, 0.0015, w); for (let k = 1; k <= n; k++) for (let j = 0; j < 9; j++) { const u = k / n, top = bl && u > 0.68, q = r.range(-1, 1), e = t[k], a = e[3] + q * 1.1; S.add(e[0] - r() * 0.045, e[1], z + 0.02, top ? 0.007 : 0.0035, e[0] + Math.cos(a) * 0.022, e[1] + Math.sin(a) * 0.022, z + 0.04, top ? 0.005 : 0.002, top ? f[(r() * 4) | 0] : c[(r() * 4) | 0], WOOD, 0, 0, lerp(0.5, 1.15, u)); } } },
  daisy(S, r, X) { P.grass.call(null, { add: (...a) => { if (a[0] < X + 0.55) S.add(...a); } }, r, X); const g = lin('#6d8840'), w = lin('#f0efe8'), ye = lin('#e0b02c'); for (let i = 0; i < 11; i++) { const y = r.range(-0.33, 0.33), h = r.range(0.55, 0.9), t = twigLine(X, y * 0.6, 0.1, y * 0.5, h, 0.09, r.range(-0.4, 0.4), 0, r, 0.04), e = t[t.length - 1]; woodLine(S, t, 0.0035, 0.0026, g); const a0 = r() * 6, sq = r.range(0.45, 1); for (let k = 0; k < 15; k++) { const a = a0 + k / 15 * 6.283; S.add(e[0] + Math.cos(a) * 0.01 * sq, e[1] + Math.sin(a) * 0.01, 0.2, 0.0075, e[0] + Math.cos(a) * 0.041 * sq, e[1] + Math.sin(a) * 0.041, 0.2, 0.0075, w, 2, 0, 0, r.range(0.88, 1)); } S.add(e[0], e[1], 0.24, 0.0135, e[0] + 0.001, e[1], 0.24, 0.0135, ye, DISC); } },
  clover(S, r, X) { const c = ['#5f8a3c', '#527a34', '#6e9a48'].map(lin), pk = ['#b9668c', '#c67c9c', '#e6e0d8', '#e6e0d8'].map(lin), ye = lin('#e3bd2e'); for (let i = 0; i < 90; i++) { const y = r.range(-0.42, 0.42), h = r.range(0.12, 0.62), t = twigLine(X, y * 0.9, 0, r.range(-0.3, 0.3), h, 0.1, r.range(-1, 1), 0, r, 0.05), e = t[t.length - 1]; woodLine(S, t, 0.0042, 0.003, c[0], 0.75); for (let k = 0; k < 3; k++) S.leaf(e[0], e[1], h * 0.2, r() * 6.283 + k * 2.09, r.range(0.055, 0.085), 0.03, c[(r() * 3) | 0], lerp(0.6, 1.1, h * 1.6), r); } for (let i = 0; i < 9; i++) { const y = r.range(-0.36, 0.36), h = r.range(0.5, 0.86), t = twigLine(X, y, 0.12, r.range(-0.15, 0.15), h, 0.1, 0, 0, r, 0.05), e = t[t.length - 1], f = r() < 0.25 ? null : pk[(r() * 4) | 0]; woodLine(S, t, 0.004, 0.003, c[1]); if (f) for (let k = 0; k < 44; k++) { const a = r() * 6.283, q = Math.sqrt(r()) * 0.04; S.add(e[0] + Math.cos(a) * q * 0.4, e[1] + Math.sin(a) * q * 0.4, 0.2, 0.006, e[0] + Math.cos(a) * q, e[1] + Math.sin(a) * q, 0.24, 0.005, f, WOOD, 0, 0, r.range(0.75, 1.15)); } else for (let k = 0; k < 5; k++) { const a = k * 1.2566; S.add(e[0], e[1], 0.2, 0.014, e[0] + Math.cos(a) * 0.02, e[1] + Math.sin(a) * 0.028, 0.2, 0.014, ye, DISC); } } },
  fireweed(S, r, X) { const c = ['#6f8d48', '#5f7c3e', '#80a055'].map(lin), f = ['#8f5580', '#7f4a72', '#9d6890'].map(lin), st = lin('#8a5546'); for (let i = 0; i < 8; i++) { const y = lerp(-0.33, 0.33, (i + 0.5) / 8) + r.range(-0.03, 0.03), h = r.range(0.66, 0.95), t = twigLine(X, y * 0.8, r.range(-0.1, 0.1), y * 0.25, h, 0.02, r.range(-0.2, 0.2), 0, r, 0.02), n = t.length - 1; woodLine(S, t, 0.0045, 0.002, st); for (let k = 2; k < n; k++) { const u = k / n; if (u < 0.6) for (const q of [1, -1]) { if (r() < 0.15) continue; S.leaf(t[k][0], t[k][1], t[k][2], t[k][3] + q * r.range(0.7, 1.2), r.range(0.07, 0.115), 0.0115, c[(r() * 3) | 0], r.range(0.75, 1.15), r); } else if (u < 0.93) for (let j = 0; j < 4; j++) { const a = t[k][3] + (j % 2 ? 1 : -1) * r.range(0.9, 1.6), l = 0.048 * (1.25 - u) * 1.9; S.add(t[k][0], t[k][1], t[k][2] + 0.03, 0.002, t[k][0] + Math.cos(a) * l * 0.7, t[k][1] + Math.sin(a) * l * 0.7, 0.05, 0.002, st, WOOD); for (let m = 0; m < 3; m++) S.leaf(t[k][0] + Math.cos(a) * l * 0.7, t[k][1] + Math.sin(a) * l * 0.7, 0.08, r() * 6.283, 0.022, 0.009, f[(r() * 3) | 0], r.range(0.8, 1.15), r); } else S.add(t[k][0], t[k][1], 0.05, 0.004, t[k][0] + 0.01, t[k][1] + r.range(-0.012, 0.012), 0.05, 0.003, f[1], WOOD); } } },
  rose(S, r, X) { const c = ['#46642f', '#3b5629', '#547539', '#31491f'].map(lin), w = lin('#4d4a2c'), grow = (x, y, z, a, l, g) => { const t = twigLine(x, y, z, a, l, 0.06, r.range(-1.6, 1.6), 0, r, 0.15); woodLine(S, t, 0.0045, 0.002, w); for (let k = 0; k < t.length; k++) { if (g < 2 && r() < 0.7) grow(t[k][0], t[k][1], t[k][2] + r.range(-0.08, 0.08), t[k][3] + r.range(-0.9, 0.9), l * 0.6, g + 1); for (let j = 0; j < 4; j++) S.leaf(t[k][0], t[k][1], t[k][2] + r.range(-0.08, 0.1), t[k][3] + r.range(-1.5, 1.5), r.range(0.05, 0.085), 0.02, c[(r() * 4) | 0], lerp(0.5, 1.15, t[k][0] - X), r); } if (g === 2 && r() < 0.42) { const e = t[t.length - 1]; for (let k = 0; k < 16; k++) { const a2 = r() * 6.283, q = Math.sqrt(r()) * 0.03; S.add(e[0] + Math.cos(a2) * q, e[1] + Math.sin(a2) * q, 0.24 + 0.05 * r(), 0.015, e[0] + Math.cos(a2) * q * 1.2, e[1] + Math.sin(a2) * q * 1.2, 0.25, 0.012, [1, 1, 1], DISC, Math.cos(a2) * 0.6, Math.sin(a2) * 0.6, r.range(0.65, 0.92)); } } }; for (let i = 0; i < 12; i++) grow(X, r.range(-0.24, 0.24), 0, r.range(-0.5, 0.5), r.range(0.45, 0.66), 0); },
  litter(S, r, X) { const c = ['#8a6b42', '#a07f50', '#75583a', '#6b7f45', '#b0925c'].map(lin); for (let i = 0; i < 40; i++) { const x = X + r(), y = r.range(-0.48, 0.48); S.leaf(x, y, 0, r() * 6.283, r.range(0.05, 0.1), 0.022, c[(r() * 5) | 0], r.range(0.7, 1.1), r, r() < 0.5); } },
};

// ---- baking ------------------------------------------------------------------------------------------------------
const VERT = /* glsl */`
in vec4 iA; in vec4 iB; in vec4 iC; in vec2 iT; uniform vec2 uSize; out vec2 vQ; out float vL; out vec4 vC; out vec3 vR; out vec2 vZ; out vec2 vD; out vec2 vT;
void main() { vec2 d = iB.xy - iA.xy; float l = length( d ); d = l > 1e-6 ? d / l : vec2( 1., 0. ); bool leaf = iC.w > 1.5 && iC.w < 3.5; float t = position.x, cap = iC.w > .5 && ! leaf ? 1. : 0., r = mix( iA.w, iB.w, t ); vec2 n = vec2( - d.y, d.x ), p = mix( iA.xy, iB.xy, t ) + d * ( t * 2. - 1. ) * r * cap + n * position.y * r;
  vQ = vec2( t * l + ( t * 2. - 1. ) * r * cap, position.y ); vL = l; vC = iC; vR = vec3( iA.w, iB.w, r ); vZ = vec2( iA.z, iB.z ); vD = d; vT = iT; gl_Position = vec4( p.x / uSize.x * 2. - 1., p.y / uSize.y * 2., .5, 1. ); }`;
const FRAG = /* glsl */`
precision highp float; in vec2 vQ; in float vL; in vec4 vC; in vec3 vR; in vec2 vZ; in vec2 vD; in vec2 vT; layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
void main() { float t = clamp( vQ.x / max( vL, 1e-5 ), 0., 1. ); vec2 pd = vec2( - vD.y, vD.x ); vec3 N; float z, sh = 1., lf = 0.;
  if ( vC.w > 1.5 && vC.w < 3.5 ) { float w = pow( sin( 3.1416 * pow( t, vC.w > 2.5 ? 1.25 : .72 ) ), vC.w > 2.5 ? .62 : .8 ); if ( vC.w > 2.5 ) w *= .74 + .26 * abs( cos( t * 11. ) ); float y = vQ.y / max( w, .02 ); if ( abs( y ) > 1. ) discard; N = normalize( vec3( pd * ( sign( y ) * .32 + y * .2 ) + vT, 1. ) ); sh = mix( 1.22, 1., smoothstep( .02, .12, abs( y ) ) ) * ( .94 + .1 * sin( ( t * 26. - abs( y ) * 5. ) ) ); z = mix( vZ.x, vZ.y, t ) + .004 * ( 1. - y * y ); lf = 1.; }
  else { float e = vQ.x < 0. ? vQ.x / vR.x : vQ.x > vL ? ( vQ.x - vL ) / vR.y : 0., k = 1. - vQ.y * vQ.y - e * e; if ( k < 0. ) discard; float nz = sqrt( k ); z = mix( vZ.x, vZ.y, t ) + vR.z * nz; vec2 n = vD * e + pd * vQ.y; if ( vC.w < .5 ) n = n * .45 + vT; N = normalize( vec3( n + ( vC.w > 3.5 ? vT : vec2( 0. ) ), max( nz, .15 ) ) ); sh = .8 + .2 * nz; lf = vC.w < .5 ? 1. : 0.; }
  float h = clamp( z * 1.6 + .5, 0., 1. ); oA = vec4( sqrt( clamp( vC.rgb * sh, 0., 1. ) ), 1. ); oB = vec4( N.xy * .5 + .5, lf, h );
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_FragDepth = h;
  #else
  gl_FragDepth = 1. - h;
  #endif
}`;
export const NOISE_GLSL = /* glsl */`
vec2 pGrad( vec2 i, vec2 per ) { i = mod( i, per ); vec3 q = fract( vec3( i.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); vec2 r = fract( ( q.xx + q.yz ) * q.zy ) * 2. - 1.; return normalize( r + 1e-4 ); }
float pNoise( vec2 p, vec2 per ) { vec2 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6. - 15. ) + 10. ); return 1.4 * mix( mix( dot( pGrad( i, per ), f ), dot( pGrad( i + vec2( 1, 0 ), per ), f - vec2( 1, 0 ) ), u.x ), mix( dot( pGrad( i + vec2( 0, 1 ), per ), f - vec2( 0, 1 ) ), dot( pGrad( i + 1., per ), f - 1. ), u.x ), u.y ); }
float pNoise( vec2 p, float per ) { return pNoise( p, vec2( per ) ); }
`;
/** Bends whatever would leave the picture back in, so no twig ends in a straight cut. */
function squeeze(S, m) { const d = S.d, k = m * 0.62, w = m - k, f = (y) => { const a = Math.abs(y); return a <= k ? y : Math.sign(y) * (k + w * (1 - Math.exp(-(a - k) / w))); }; for (let i = 0; i < S.n; i++) { d[i * 14 + 1] = f(d[i * 14 + 1]); d[i * 14 + 5] = f(d[i * 14 + 5]); } }

/** Renders all layers. ss: how much larger the twigs are drawn first. Returns { a, b }: two texture arrays with mipmaps. */
export function bakeNatureTextures(renderer, ss = 3) {
  const old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc); const lod = Math.log2(ss);
  const big = new THREE.WebGLRenderTarget(W * ss, H * ss, { count: 2, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  const arr = (w, h) => { const rt = new THREE.WebGLArrayRenderTarget(w, h, LAYERS, { depthBuffer: false }), t = rt.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return rt; };
  const outA = arr(W, H), outB = arr(W / 2, H / 2), quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSize: { value: new THREE.Vector2(1, 1) } }, blending: THREE.NoBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // resolve: box filter, colour bled into the empty parts, occlusion from the height picture
  const pA = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tA; void main() { float a = textureLod( tA, vUv, ${lod.toFixed(2)} ).a; vec3 c = vec3( .2 ); for ( int m = 1; m < 10; m ++ ) { vec4 q = textureLod( tA, vUv, float( m ) ); if ( q.a > .04 ) { c = q.rgb / q.a; break; } } gl_FragColor = vec4( c, a ); }`, { tA: { value: big.textures[0] } });
  const pB = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tN; uniform sampler2D tA; uniform vec2 uSize;
    void main() { vec4 q = vec4( .5, .5, 0., .5 ); for ( int m = ${Math.round(lod + 1)}; m < 9; m ++ ) { float a = textureLod( tA, vUv, float( m ) ).a; if ( a > .04 ) { q = textureLod( tN, vUv, float( m ) ) / a; break; } }
      float h = q.a, oc = 0.; for ( int i = 0; i < 20; i ++ ) { float r = ( float( i ) + .5 ) / 20., an = float( i ) * 2.39996; vec2 o = vec2( cos( an ), sin( an ) ) * ( .012 + .11 * r * r ) / uSize; float lv = ${lod.toFixed(2)} + 3. * r, a = textureLod( tA, vUv + o, lv ).a; if ( a > .1 ) { float d = textureLod( tN, vUv + o, lv ).a / a - h; oc += smoothstep( .004, .045, d ) * a; } }
      gl_FragColor = vec4( q.rg, q.b, clamp( 1. - 1.25 * oc / 20., 0., 1. ) ); }`, { tN: { value: big.textures[1] }, tA: { value: big.textures[0] }, uSize: { value: new THREE.Vector2() } });
  const put = (rt, layer, m) => { rt.texture.mipmapsAutoUpdate = layer === LAYERS - 1; fsPass(renderer, m, rt, layer); };
  // bark. u runs along the trunk (2 m), v around it (1 m)
  const bark = fsMaterial(/* glsl */`varying vec2 vUv; uniform int uK; uniform int uOut; ${NOISE_GLSL}
    float f5( vec2 p, vec2 per ) { float s = 0., a = .5; for ( int i = 0; i < 5; i ++ ) { s += a * pNoise( p * per, per ); a *= .5; per *= 2.; } return s; }
    float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
    vec2 cells( vec2 p, vec2 per ) { vec2 b = floor( p ), f = p - b; float d1 = 9., d2 = 9., id = 0.; for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( float( i ), float( j ) ), c = mod( b + g, per ), o = g + .1 + .8 * vec2( h2( c ), h2( c + 17.3 ) ) - f; float d = dot( o, o ); if ( d < d1 ) { d2 = d1; d1 = d; id = h2( c + 5.1 ); } else if ( d < d2 ) d2 = d; } return vec2( sqrt( d2 ) - sqrt( d1 ), id ); }
    vec4 col( vec2 u ) { vec2 w = vec2( pNoise( u * 6., 6. ), pNoise( u * 6. + 31., 6. ) );
      if ( uK == 0 ) { // pine: thick plates with deep cracks. The shader turns the upper trunk orange
        vec2 q = u + w * vec2( .02, .03 ) + vec2( 0., pNoise( u * 23., 23. ) * .009 ); vec2 a = cells( q * vec2( 8., 10. ), vec2( 8., 10. ) ), b = cells( q * vec2( 26., 30. ) + w * .6, vec2( 26., 30. ) ); float n = f5( u, vec2( 32. ) );
        float h = .5 * smoothstep( .02, .4, a.x + n * .25 ) + .26 * smoothstep( .0, .45, b.x + n * .2 ) * ( .4 + .6 * b.y ) + .24 * n + .1; vec3 c = mix( vec3( .075, .052, .042 ), mix( vec3( .20, .145, .115 ), vec3( .29, .23, .195 ), b.y ), smoothstep( .1, .72, h ) ); return vec4( c, h ); }
      if ( uK == 1 ) { // birch: white paper, black lens marks across, dark rough patches
        float l = 0.; vec2 q = ( u + w * .03 ) * vec2( 22., 5. ); for ( int i = 0; i < 3; i ++ ) { float m = float( i + 1 ); vec2 p = q * m + float( i ) * 7., per = vec2( 22., 5. ) * m, c = floor( p ), f = fract( p ); float k = h2( mod( c, per ) + float( i ) * 9. ), y0 = h2( mod( c, per ) + 3.3 ), x0 = h2( mod( c, per ) + 8.1 ); l = max( l, step( .62, k ) * ( 1. - smoothstep( .04, .13 * k + .04, abs( f.x - .2 - .6 * x0 ) ) ) * ( 1. - smoothstep( .1 + .2 * y0, .16 + .26 * y0, abs( f.y - .3 - .4 * y0 ) ) ) * ( .5 + .5 * x0 ) ); }
        float n = f5( u, vec2( 24. ) ), pt = smoothstep( .28, .42, pNoise( u * vec2( 7., 3. ) + w * .5, vec2( 7., 3. ) ) + n * .3 ); vec3 c = mix( vec3( .66, .645, .60 ), vec3( .52, .47, .41 ), smoothstep( -.2, .5, pNoise( u * vec2( 5., 2. ) + 4., vec2( 5., 2. ) ) ) * .6 ) * ( .92 + n * .25 ); c = mix( c, vec3( .06, .052, .045 ), max( l * .85, pt * ( .75 + n * .5 ) ) ); return vec4( c, .6 + n * .15 - l * .15 + pt * n * .8 ); }
      // grey bark with long furrows, for oak, maple, linden, aspen, spruce
      vec2 q = u + w * vec2( .02, .035 ) + vec2( 0., pNoise( u * 23., 23. ) * .009 ); vec2 a = cells( q * vec2( 7., 14. ), vec2( 7., 14. ) ), b = cells( q * vec2( 26., 38. ) + w * .6, vec2( 26., 38. ) ); float n = f5( u, vec2( 32. ) );
      float h = .5 * smoothstep( .02, .55, a.x + n * .3 ) + .26 * smoothstep( .0, .45, b.x + n * .2 ) * ( .4 + .6 * b.y ) + .24 * n + .1; vec3 c = mix( vec3( .06, .052, .044 ), mix( vec3( .17, .155, .135 ), vec3( .24, .225, .20 ), b.y ), smoothstep( .1, .72, h ) ); c = mix( c, vec3( .20, .225, .15 ), smoothstep( .1, .5, pNoise( u * 7. + 4., 7. ) ) * .45 ); return vec4( c, h ); }
    void main() { vec4 c = col( vUv ); if ( uOut == 0 ) { gl_FragColor = vec4( sqrt( c.rgb ), 1. ); return; } vec2 e = vec2( 1. / 1024., 1. / 512. ); float k = uK == 1 ? .8 : 1.6, dx = ( col( fract( vUv + vec2( e.x, 0. ) ) ).a - col( fract( vUv - vec2( e.x, 0. ) ) ).a ) * k, dy = ( col( fract( vUv + vec2( 0., e.y ) ) ).a - col( fract( vUv - vec2( 0., e.y ) ) ).a ) * k; vec3 N = normalize( vec3( - dx, - dy, .5 ) ); gl_FragColor = vec4( N.xy * .5 + .5, 0., smoothstep( -.1, .6, c.a ) * .6 + .4 ); }`, { uK: { value: 0 }, uOut: { value: 0 } });
  const wood = lin('#6a5138'), make = [[spruce, 11], [hang, 5], [(s, r) => pine(s, r, 1), 3], [(s, r) => pine(s, r, 1.18), 17],
    [(s, r) => spray(s, r, { L: 1.5, len: 0.056, wide: 0.36, cols: BIRCH, wood: lin('#5a4438'), gap: 0.018, sub: 0.055, droop: 0.1 }), 7], [(s, r) => spray(s, r, { L: 1.5, len: 0.105, wide: 0.29, cols: OAK, wood, gap: 0.026, sub: 0.075, lobed: true }), 13],
    [(s, r) => spray(s, r, { L: 1.5, len: 0.092, wide: 0.42, cols: BROAD, wood, gap: 0.029, sub: 0.075 }), 19], [(s, r) => spray(s, r, { L: 1.3, len: 0.052, wide: 0.44, cols: ROUND, wood, gap: 0.018, sub: 0.055 }), 29], [(s, r) => spray(s, r, { L: 1.3, len: 0.15, wide: 0.1, cols: ROWAN, wood, gap: 0.06, sub: 0.11, pinnate: true }), 31], [juniper, 37], [dead, 9]];
  const paint = (i, S, w, h) => {
    const ib = new THREE.InstancedInterleavedBuffer(S.d.subarray(0, S.n * 14), 14, 1); for (const [k, n, o] of [['iA', 4, 0], ['iB', 4, 4], ['iC', 4, 8], ['iT', 2, 12]]) quad.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, n, o)); quad.instanceCount = S.n; quad._maxInstanceCount = undefined; mat.uniforms.uSize.value.set(w, h); renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(big); renderer.clear(true, true, false); renderer.render(scene, cam); pB.uniforms.uSize.value.set(w, h); put(outA, i, pA); put(outB, i, pB); bakeNatureTextures.strokes = (bakeNatureTextures.strokes || 0) + S.n;
  };
  make.forEach(([fn, seed], i) => { const S = new Strokes(); fn(S, rng(seed)); squeeze(S, SIZE[i][1] / 2 * 0.985); paint(i, S, SIZE[i][0], SIZE[i][1]); });
  for (let k = 0; k < 3; k++) { bark.uniforms.uK.value = k; bark.uniforms.uOut.value = 0; put(outA, TEX.BARK_PINE + k, bark); bark.uniforms.uOut.value = 1; put(outB, TEX.BARK_PINE + k, bark); }
  for (let l = 14; l < LAYERS; l++) { const S = new Strokes(20000); for (const k in PLANTS) if (PLANTS[k][0] === l) P[k](S, rng(l * 31 + PLANTS[k][1]), PLANTS[k][1]); squeeze(S, 0.5 * 0.985); paint(l, S, 2, 1); }
  renderer.setClearColor(cc, ca); renderer.setRenderTarget(old); for (const m of [mat, pA, pB, bark]) m.dispose(); quad.dispose(); big.dispose();
  return { a: outA.texture, b: outB.texture, rtA: outA, rtB: outB };
}
