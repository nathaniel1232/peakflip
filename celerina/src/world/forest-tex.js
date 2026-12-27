// Branch and bark textures for the forest, baked once at start-up. Every branch is modelled needle by needle as
// real 3D strokes and photographed from above, so the cards carry true normals, occlusion and snow.
//   A: sqrt(albedo) of needles and wood, alpha = coverage
//   B: normal xy, snow lying on top, occlusion
import * as THREE from 'three';
import { fsMaterial, fsPass } from '../render/fsq.js';
import { NOISE_GLSL } from './terrain.js';
import { rng, smooth, lerp } from '../core/math.js';

export const TEX = { SPRUCE_A: 0, SPRUCE_B: 1, SPRUCE_HANG: 2, PINE_A: 3, PINE_B: 4, LARCH_A: 5, LARCH_B: 6, DEAD: 7, BARK: 8, BARK_LARCH: 9, WOOD: 10, SNOW: 11 };
const LAYERS = 12, W = 1024, H = 512, SS = 4;
/** Real size of each branch picture in metres: length along the branch, full width. */
export const SIZE = { 0: [2.3, 1.15], 1: [2.3, 1.15], 2: [2.3, 1.15], 3: [1.3, 0.65], 4: [1.3, 0.65], 5: [2.4, 1.2], 6: [2.4, 1.2], 7: [1.8, 0.9] };

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Growing list of tapered strokes in branch space: x along the branch, y across, z up. */
class Strokes {
  constructor(n = 60000) { this.n = 0; this.cap = n; this.d = new Float32Array(n * 14); }
  add(x0, y0, z0, r0, x1, y1, z1, r1, c, k, tx = 0, ty = 0, sh = 1) {
    if (this.n === this.cap) { const d = new Float32Array(this.d.length * 2); d.set(this.d); this.d = d; this.cap *= 2; }
    const d = this.d; let o = this.n++ * 14; d[o++] = x0; d[o++] = y0; d[o++] = z0; d[o++] = r0; d[o++] = x1; d[o++] = y1; d[o++] = z1; d[o++] = r1; d[o++] = c[0] * sh; d[o++] = c[1] * sh; d[o++] = c[2] * sh; d[o++] = k; d[o++] = tx; d[o] = ty;
  }
}
const NEEDLE = 0, WOOD = 1, SNOW = 2;

// ---- needles -----------------------------------------------------------------------------------------------------
/** Dresses a straight twig piece with needles. o: { gap, len, r, open (angle), cols, up } */
function dress(S, r, a, b, o) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 1e-5) return; const ux = dx / l, uy = dy / l, uz = dz / l, pl = Math.hypot(ux, uy) || 1, px = -uy / pl, py = ux / pl, n = Math.max(1, Math.round(l / o.gap));
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n, x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + dz * t, ph = r() * 6.2832, cs = Math.cos(ph), sn = Math.sin(ph) * 0.8 + 0.12, op = o.open * r.range(0.75, 1.2), co = Math.cos(op), si = Math.sin(op), ln = o.len * r.range(0.7, 1.12);
    const vx = ux * co + px * cs * si, vy = uy * co + py * cs * si, vz = uz * co + sn * si, c = o.cols[(r() * o.cols.length) | 0], sh = r.range(0.72, 1.2) * (0.72 + 0.28 * smooth(-0.6, 0.7, sn));
    S.add(x, y, z, o.r, x + vx * ln, y + vy * ln, z + vz * ln, o.r * 0.45, c, NEEDLE, px * cs * 0.75, py * cs * 0.75, sh);
  }
}
/** A twig as a bent polyline. Returns its points [x, y, z, angle]. */
function twigLine(x, y, z, ang, len, step, bend, drop, r, wob = 0.05) {
  const n = Math.max(2, Math.ceil(len / step)), h = len / n, p = [[x, y, z, ang]]; for (let i = 1; i <= n; i++) { ang += bend * h + (r() - 0.5) * wob; const t = i / n; x += Math.cos(ang) * h; y += Math.sin(ang) * h; z -= drop * h * t * 2; p.push([x, y, z, ang]); } return p;
}
const woodLine = (S, p, r0, r1, c, sh = 1) => { const n = p.length - 1; for (let i = 0; i < n; i++) S.add(p[i][0], p[i][1], p[i][2], lerp(r0, r1, i / n), p[i + 1][0], p[i + 1][1], p[i + 1][2], lerp(r0, r1, (i + 1) / n), c, WOOD, 0, 0, sh); };
/** Broken line of snow lying on a twig. */
function snowLine(S, r, p, r0, r1, from, to, gap, lift = 0.6) {
  const n = p.length - 1; let on = true; for (let i = 0; i < n; i++) { const t = i / n; if (r() < gap) on = !on; else if (!on && r() < 0.55) on = true; if (!on || t < from || t > to) continue; const a = lerp(r0, r1, t) * r.range(0.75, 1.25), b = lerp(r0, r1, t + 1 / n) * r.range(0.75, 1.25), j = () => (r() - 0.5) * r0 * 0.5; S.add(p[i][0] + j(), p[i][1] + j(), p[i][2] + a * lift, a, p[i + 1][0] + j(), p[i + 1][1] + j(), p[i + 1][2] + b * lift, b, [1, 1, 1], SNOW); }
}

// ---- branches ----------------------------------------------------------------------------------------------------
const SPRUCE = ['#2c3a28', '#253324', '#34452d', '#202d23', '#3d4b33'].map(lin), SPRUCE_WOOD = lin('#54412f');
function spruce(S, r) {
  const L = 2.3, ph = r() * 6, main = [], N = 40; for (let i = 0; i <= N; i++) { const t = i / N; main.push([0.0 + t * L * 0.93, Math.sin(t * 2.7 + ph) * 0.03 * t * 2, 0.03 - 0.05 * t * t, 0]); }
  const at = (t) => { const f = t * N, i = Math.min(N - 1, f | 0), k = f - i, a = main[i], b = main[i + 1]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
  woodLine(S, main, 0.014, 0.0035, SPRUCE_WOOD); const nd = { gap: 0.00165, len: 0.0225, r: 0.00125, open: 0.95, cols: SPRUCE };
  for (let i = 22; i < N; i++) dress(S, r, main[i], main[i + 1], nd);
  let side = r() < 0.5 ? 1 : -1; for (let s = 0.07; s < L * 0.92; s += r.range(0.026, 0.046)) {
    side = -side; const t = s / (L * 0.93), p = at(Math.min(0.999, t)), prof = smooth(-0.02, 0.26, t) * Math.pow(1 - t, 0.72) * 1.18, len = Math.min(0.545, (0.05 + 0.5 * prof) * r.range(0.72, 1.12)), a0 = side * (1.14 - 0.42 * t + r.range(-0.1, 0.1));
    const tw = twigLine(p[0], p[1], p[2] - 0.004, a0, len, 0.03, -side * r.range(0.35, 1.0), 0.16, r); woodLine(S, tw, 0.0042, 0.0014, SPRUCE_WOOD, r.range(0.8, 1.2)); const n = tw.length - 1;
    for (let k = 0; k < n; k++) { dress(S, r, tw[k], tw[k + 1], nd); const u = k / n; if (u > 0.08 && u < 0.88 && len > 0.1) for (const q of [1, -1]) { if (r() < 0.22) continue; const l2 = (0.028 + 0.105 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12))) * r.range(0.6, 1.15) * Math.min(1, len / 0.35), t2 = twigLine(tw[k][0], tw[k][1], tw[k][2] - 0.006, tw[k][3] + q * r.range(0.72, 1.0), l2, 0.04, -q * 1.5, 0.3, r); woodLine(S, t2, 0.0018, 0.001, SPRUCE_WOOD); for (let j = 0; j < t2.length - 1; j++) dress(S, r, t2[j], t2[j + 1], nd); } }
    if (r() < 0.84) snowLine(S, r, tw, r.range(0.017, 0.026), 0.0105, 0, r.range(0.3, 0.98), 0.16);
  }
  snowLine(S, r, main, 0.034, 0.015, 0.03, 0.94, 0.06);
}
/** Twigs that hang down from a branch, seen from the side. y = 0 is the branch at the top edge minus a margin. */
function hang(S, r) {
  const L = 2.3, top = 0.5, nd = { gap: 0.0018, len: 0.0225, r: 0.00125, open: 0.9, cols: SPRUCE }; const main = []; for (let i = 0; i <= 30; i++) main.push([i / 30 * L * 0.95, top + Math.sin(i * 0.3) * 0.008, 0, 0]); woodLine(S, main, 0.013, 0.004, SPRUCE_WOOD); for (let i = 0; i < 30; i++) dress(S, r, main[i], main[i + 1], nd);
  for (let s = 0.03; s < L * 0.95; s += r.range(0.022, 0.04)) {
    const t = s / L, len = (0.12 + 0.62 * smooth(0, 0.2, t) * Math.pow(1 - t, 0.6)) * r.range(0.45, 1.12), tw = twigLine(s, top, r.range(-0.05, 0.05), -1.57 + r.range(-0.3, 0.45), Math.min(len, 0.92), 0.035, r.range(-0.3, 0.3), 0, r, 0.09); woodLine(S, tw, 0.0032, 0.0012, SPRUCE_WOOD); const n = tw.length - 1;
    for (let k = 0; k < n; k++) { dress(S, r, tw[k], tw[k + 1], nd); if (k > 0 && k < n - 1 && r() < 0.8) { const q = r() < 0.5 ? 1 : -1, t2 = twigLine(tw[k][0], tw[k][1], tw[k][2], tw[k][3] + q * r.range(0.4, 0.8), r.range(0.04, 0.12), 0.04, -q * 2, 0, r); for (let j = 0; j < t2.length - 1; j++) dress(S, r, t2[j], t2[j + 1], nd); } }
  }
}
const PINE = ['#2d3c35', '#25302c', '#3a4944', '#202a28', '#48564f', '#323f39'].map(lin), PINE_WOOD = lin('#4a4037');
function pine(S, r, wide) {
  const nd = { gap: 0.00042, len: 0.071, r: 0.0011, open: 0.74, cols: PINE };
  const shoot = (x, y, z, ang, years, step, rad, gen) => {
    let a = ang; const home = -Math.sign(ang || 1); for (let i = 0; i < years; i++) {
      const last = years - i, ln = step * r.range(0.85, 1.12), edge = Math.abs(y) > 0.2 ? home * -Math.sign(y) * home * 1.6 * Math.sign(-a * y) : 0, p = twigLine(x, y, z, a, ln, 0.026, (gen ? home * r.range(0.5, 1.5) : 0) + r.range(-0.3, 0.3) + edge * 0, gen ? -0.1 : -0.03, r, 0.08), n = p.length - 1; woodLine(S, p, rad * (0.35 + 0.65 * last / years), rad * (0.35 + 0.65 * (last - 1) / years), PINE_WOOD, r.range(0.8, 1.15));
      if (last <= 3) for (let k = 0; k < n; k++) { const tip = last === 1 ? k / n : 0; dress(S, r, p[k], p[k + 1], { ...nd, open: lerp(0.98, 0.40, tip), gap: nd.gap * (last === 3 ? 2.2 : last === 2 ? 1.25 : 1), len: nd.len * (last === 1 ? lerp(1, 0.84, tip) : 1) }); }
      const e = p[n]; if (last <= 2) for (let q = 0; q < (last === 1 ? 2 : 1); q++) if (r() < 0.8) { const k = Math.min(n - 1, Math.floor(r.range(0, 0.62) * n)), w = r.range(0.019, 0.034); S.add(p[k][0], p[k][1], p[k][2] + 0.035, w, p[k + 1][0] + r.range(0, 0.02), p[k + 1][1], p[k + 1][2] + 0.035, w * r.range(0.6, 1), [1, 1, 1], SNOW); }
      if (r() < 0.55) snowLine(S, r, p, 0.02, 0.018, 0, 0.8, 0.3, 1.9);
      x = e[0]; y = e[1]; z = e[2]; a = e[3] * (gen ? 1 : 0.6);
      if (last > 1 && gen < 2) for (const q of [1, -1]) { if (gen && r() < 0.35) continue; shoot(x, y, z, a + q * r.range(0.55, 0.85) * wide, Math.max(1, last - 1 - (r() < 0.35 ? 1 : 0)), step * (gen ? 0.7 : 0.62), rad * 0.62, gen + 1); }
    }
  };
  shoot(0, 0, 0, 0, 5, 0.228, 0.0125, 0);
  for (const [s, q, y] of [[0.06, 1, 2], [0.11, -1, 2], [0.3, 1, 1], [0.36, -1, 1], [0.55, 1, 1], [0.62, -1, 1]]) shoot(s, 0, 0, q * 0.85 * wide, y, 0.13, 0.006, 1);
}
const LARCH = ['#8c7a60', '#7d6c56', '#9a876b', '#6f604c', '#a4916f'].map(lin), LARCH_OLD = lin('#675646'), KNOB = lin('#4c3b2c'), CONE = lin('#6a4a32');
function larch(S, r) {
  const L = 2.4, N = 48, ph = r() * 6, main = []; for (let i = 0; i <= N; i++) { const t = i / N; main.push([t * L * 0.96, Math.sin(t * 5 + ph) * 0.022 + Math.sin(t * 13 + ph) * 0.009, 0.02, 0]); }
  woodLine(S, main, 0.014, 0.0028, LARCH_OLD); snowLine(S, r, main, 0.0155, 0.006, 0.0, 0.9, 0.08, 1.1);
  const knobs = (p, every, rr) => { for (let k = 0; k < p.length - 1; k++) { const a = p[k], b = p[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / every)); for (let j = 0; j < n; j++) { const t = (j + r()) / n, q = r() < 0.5 ? 1 : -1, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), an = a[3] + q * 1.45; S.add(x, y, a[2], rr, x + Math.cos(an) * rr * 2.4, y + Math.sin(an) * rr * 2.4, a[2], rr * 0.75, KNOB, WOOD, 0, 0, r.range(0.8, 1.3)); } } };
  const sub = (x, y, z, ang, len, rad, gen, side) => {
    const p = twigLine(x, y, z, ang, len, 0.035, -side * r.range(0.2, 1.3), 0.05, r, 0.14), c = gen === 0 ? mix3(LARCH_OLD, LARCH[(r() * 5) | 0], 0.55) : LARCH[(r() * 5) | 0]; woodLine(S, p, rad, Math.max(0.0011, rad * 0.35), c, r.range(0.8, 1.2)); knobs(p, gen === 0 ? 0.021 : 0.026, gen === 0 ? 0.0032 : 0.0026); if (gen === 0) snowLine(S, r, p, 0.0085, 0.0045, 0, 0.62, 0.22, 1.0); else if (r() < 0.22) snowLine(S, r, p, 0.0055, 0.004, 0, 0.5, 0.2, 1.0);
    if (gen < 2) for (let k = 1; k < p.length - 1; k++) if (r() < (gen === 0 ? 0.62 : 0.34)) { const q = r() < 0.5 ? 1 : -1; sub(p[k][0], p[k][1], p[k][2], p[k][3] + q * r.range(0.45, 1.0), len * r.range(0.18, 0.5) * (gen ? 0.7 : 1), rad * 0.52, gen + 1, q); }
    if (gen < 2 && r() < 0.16) { const k = (r() * (p.length - 1)) | 0, e = p[k]; S.add(e[0], e[1], e[2], 0.009, e[0] + 0.004, e[1] + side * 0.022, e[2] + 0.01, 0.0065, CONE, WOOD, 0, 0, r.range(0.8, 1.2)); }
  };
  let side = 1; for (let s = 0.12; s < L * 0.95; s += r.range(0.045, 0.085)) { side = -side; const t = s / (L * 0.96), i = Math.min(N - 1, Math.floor(t * N)), m = main[i], len = Math.min(0.56, (0.1 + 0.52 * smooth(-0.05, 0.3, t) * Math.pow(1 - t, 0.55)) * r.range(0.6, 1.15)); sub(m[0], m[1], m[2], side * r.range(0.75, 1.15), len, 0.0052, 0, side); }
}
function dead(S, r) {
  const L = 1.8, N = 36, g = ['#8b867e', '#77716a', '#9b958b'].map(lin), li = ['#7f8a6c', '#95a07e'].map(lin), ph = r() * 6, main = []; for (let i = 0; i <= N; i++) { const t = i / N; main.push([t * L * 0.95, Math.sin(t * 6 + ph) * 0.03, 0.02, 0]); } woodLine(S, main, 0.015, 0.003, g[1]); snowLine(S, r, main, 0.017, 0.007, 0, 0.85, 0.12, 1.1);
  const sub = (x, y, z, ang, len, rad, gen, side) => { const p = twigLine(x, y, z, ang, len, 0.04, -side * r.range(-0.6, 1.2), 0.05, r, 0.3); woodLine(S, p, rad, rad * 0.3, g[(r() * 3) | 0], r.range(0.75, 1.15)); if (gen === 0) snowLine(S, r, p, 0.009, 0.005, 0, 0.7, 0.2, 1); if (gen < 2) for (let k = 1; k < p.length - 1; k++) if (r() < 0.3) { const q = r() < 0.5 ? 1 : -1; sub(p[k][0], p[k][1], p[k][2], p[k][3] + q * r.range(0.5, 1.1), len * r.range(0.2, 0.55), rad * 0.5, gen + 1, q); }
    if (r() < 0.6) for (let i = 0; i < 26; i++) { const k = (r() * p.length) | 0, e = p[k], a = r() * 6.28; S.add(e[0], e[1], e[2], 0.0012, e[0] + Math.cos(a) * r.range(0.01, 0.045), e[1] + Math.sin(a) * r.range(0.01, 0.045), e[2], 0.0006, li[(r() * 2) | 0], NEEDLE); } };
  let side = 1; for (let s = 0.15; s < L * 0.93; s += r.range(0.08, 0.17)) { side = -side; const t = s / (L * 0.95), m = main[Math.min(N - 1, Math.floor(t * N))]; sub(m[0], m[1], m[2], side * r.range(0.6, 1.25), Math.min(0.42, (0.08 + 0.42 * Math.pow(1 - t, 0.5)) * r.range(0.35, 1.1)), 0.0055, 0, side); }
}

// ---- baking ------------------------------------------------------------------------------------------------------
const VERT = /* glsl */`
in vec4 iA; in vec4 iB; in vec4 iC; in vec2 iT; uniform vec2 uSize; out vec2 vQ; out float vL; out vec4 vC; out vec3 vR; out vec2 vZ; out vec2 vD; out vec2 vT;
void main() { vec2 d = iB.xy - iA.xy; float l = length( d ); d = l > 1e-6 ? d / l : vec2( 1., 0. ); float t = position.x, cap = iC.w > .5 ? 1. : 0., r = mix( iA.w, iB.w, t ); vec2 n = vec2( - d.y, d.x ), p = mix( iA.xy, iB.xy, t ) + d * ( t * 2. - 1. ) * r * cap + n * position.y * r;
  vQ = vec2( t * l + ( t * 2. - 1. ) * r * cap, position.y ); vL = l; vC = iC; vR = vec3( iA.w, iB.w, r ); vZ = vec2( iA.z, iB.z ); vD = d; vT = iT; gl_Position = vec4( p.x / uSize.x * 2. - 1., p.y / uSize.y * 2., .5, 1. ); }`;
const FRAG = /* glsl */`
precision highp float; in vec2 vQ; in float vL; in vec4 vC; in vec3 vR; in vec2 vZ; in vec2 vD; in vec2 vT; uniform float uSnow; layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
void main() { if ( vC.w > 1.5 && uSnow < .5 ) discard; float t = clamp( vQ.x / max( vL, 1e-5 ), 0., 1. ), e = vQ.x < 0. ? vQ.x / vR.x : vQ.x > vL ? ( vQ.x - vL ) / vR.y : 0., k = 1. - vQ.y * vQ.y - e * e; if ( k < 0. ) discard; float nz = sqrt( k ), z = mix( vZ.x, vZ.y, t ) + vR.z * nz * ( vC.w > 1.5 ? .8 : 1. );
  vec2 n = vD * e + vec2( - vD.y, vD.x ) * vQ.y; if ( vC.w < .5 ) n = n * .45 + vT; vec3 N = normalize( vec3( n, max( nz, .15 ) ) ); float h = clamp( z * 1.6 + .5, 0., 1. );
  oA = vec4( sqrt( clamp( vC.rgb * ( .8 + .2 * nz ), 0., 1. ) ), 1. ); oB = vec4( N.xy * .5 + .5, vC.w > 1.5 ? 1. : 0., h );
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_FragDepth = h;
  #else
  gl_FragDepth = 1. - h;
  #endif
}`;

/** Bends whatever would leave the picture back in, so no twig ends in a straight cut. */
function squeeze(S, m) { const d = S.d, k = m * 0.62, w = m - k, f = (y) => { const a = Math.abs(y); return a <= k ? y : Math.sign(y) * (k + w * (1 - Math.exp(-(a - k) / w))); }; for (let i = 0; i < S.n; i++) { d[i * 14 + 1] = f(d[i * 14 + 1]); d[i * 14 + 5] = f(d[i * 14 + 5]); } }

/** Renders all layers. Returns { a, b }: two texture arrays with mipmaps. */
export function bakeForestTextures(renderer) {
  const old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc);
  const big = (n) => new THREE.WebGLRenderTarget(W * SS, H * SS, { count: 2, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true, ...n });
  const arr = () => { const rt = new THREE.WebGLArrayRenderTarget(W, H, LAYERS, { depthBuffer: false }); const t = rt.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return rt; };
  const bare = big(), snowy = big(), outA = arr(), outB = arr();
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSize: { value: new THREE.Vector2(1, 1) }, uSnow: { value: 0 } }, blending: THREE.NoBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // resolve: box filter, colour bled into the empty parts, occlusion from the height picture
  const FIELD = /* glsl */`uniform sampler2D tS; uniform vec4 uS; ${NOISE_GLSL}
    float sf( vec2 u ) { float s = 0.; for ( int i = 0; i < 6; i ++ ) { float a = float( i ) * 1.0472; vec2 o = vec2( cos( a ), sin( a ) * 2. ) * uS.y; s += textureLod( tS, u + o, uS.x ).b; } s = s / 6. * .62 + textureLod( tS, u, uS.x + 1.4 ).b * .5; vec2 g = u * vec2( 2., 1. ); return s + ( pNoise( g * 26., 52. ) * .5 + pNoise( g * 61., 122. ) * .5 ) * uS.z; }`;
  const uS = { value: new THREE.Vector4() };
  const pA = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tA; ${FIELD}
    void main() { float a = textureLod( tA, vUv, 2. ).a, s = smoothstep( uS.w - .1, uS.w + .1, sf( vUv ) ); vec3 c = vec3( .2 ); for ( int m = 2; m < 10; m ++ ) { vec4 q = textureLod( tA, vUv, float( m ) ); if ( q.a > .04 ) { c = q.rgb / q.a; break; } } gl_FragColor = vec4( c, max( a, s ) ); }`, { tA: { value: bare.textures[0] }, tS: { value: snowy.textures[1] }, uS });
  const pB = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tN; uniform sampler2D tNA; uniform sampler2D tSA; uniform vec2 uSize; ${FIELD}
    void main() { vec2 e = vec2( 2. / 1024., 2. / 512. ); float f = sf( vUv ), s = smoothstep( uS.w - .1, uS.w + .1, f ); vec2 g = vec2( sf( vUv - vec2( e.x, 0. ) ) - sf( vUv + vec2( e.x, 0. ) ), sf( vUv - vec2( 0., e.y ) ) - sf( vUv + vec2( 0., e.y ) ) ) * 3.4;
      vec4 q = vec4( .5, .5, 0., .5 ); for ( int m = 2; m < 9; m ++ ) { float a = textureLod( tNA, vUv, float( m ) ).a; if ( a > .04 ) { q = textureLod( tN, vUv, float( m ) ) / a; break; } }
      vec2 n = mix( q.rg * 2. - 1., g / sqrt( 1. + dot( g, g ) ), s ); float h = q.a + s * .03, oc = 0.; for ( int i = 0; i < 28; i ++ ) { float r = ( float( i ) + .5 ) / 28., an = float( i ) * 2.39996; vec2 o = vec2( cos( an ), sin( an ) ) * ( .012 + .11 * r * r ) / uSize; float lv = 2. + 3. * r, a = textureLod( tSA, vUv + o, lv ).a; if ( a > .1 ) { float d = textureLod( tS, vUv + o, lv ).a / a - h; oc += smoothstep( .004, .045, d ) * a; } }
      gl_FragColor = vec4( n * .5 + .5, s, clamp( 1. - 1.25 * oc / 28., 0., 1. ) ); }`, { tN: { value: bare.textures[1] }, tNA: { value: bare.textures[0] }, tS: { value: snowy.textures[1] }, tSA: { value: snowy.textures[0] }, uSize: { value: new THREE.Vector2() }, uS });
  const put = (rt, layer, m) => { rt.texture.mipmapsAutoUpdate = layer === LAYERS - 1; fsPass(renderer, m, rt, layer); };
  // snow smoothing per picture: mip level, tap radius, noise, threshold
  const make = [[spruce, 11, 3.6, 0.005, 0.2, 0.5], [spruce, 23, 3.6, 0.005, 0.2, 0.5], [hang, 5, 3.6, 0.005, 0, 0.5], [(s, r) => pine(s, r, 1), 3, 4, 0.0075, 0.24, 0.5], [(s, r) => pine(s, r, 1.18), 17, 4, 0.0075, 0.24, 0.5], [larch, 7, 2, 0.001, 0.12, 0.46], [larch, 41, 2, 0.001, 0.12, 0.46], [dead, 9, 2, 0.001, 0.12, 0.46]];
  make.forEach(([fn, seed, ...sm], i) => {
    uS.value.fromArray(sm);
    const S = new Strokes(); fn(S, rng(seed)); squeeze(S, SIZE[i][1] / 2 * 0.985); const ib = new THREE.InstancedInterleavedBuffer(S.d.subarray(0, S.n * 14), 14, 1); for (const [k, n, o] of [['iA', 4, 0], ['iB', 4, 4], ['iC', 4, 8], ['iT', 2, 12]]) quad.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, n, o)); quad.instanceCount = S.n; quad._maxInstanceCount = undefined;
    mat.uniforms.uSize.value.set(SIZE[i][0], SIZE[i][1]); renderer.setClearColor(0x000000, 0);
    for (const [rt, s] of [[bare, 0], [snowy, 1]]) { mat.uniforms.uSnow.value = s; renderer.setRenderTarget(rt); renderer.clear(true, true, false); renderer.render(scene, cam); }
    pB.uniforms.uSize.value.set(SIZE[i][0], SIZE[i][1]); put(outA, i, pA); put(outB, i, pB); bakeForestTextures.strokes = (bakeForestTextures.strokes || 0) + S.n;
  });
  // bark, weathered wood and the surface of settled snow. u runs along the trunk (2 m), v around it
  const bark = fsMaterial(/* glsl */`varying vec2 vUv; uniform int uK; uniform int uOut; ${NOISE_GLSL}
    float f5( vec2 p, vec2 per ) { float s = 0., a = .5; for ( int i = 0; i < 5; i ++ ) { s += a * pNoise( p * per, per.x < per.y ? per.x : per.y ); a *= .5; per *= 2.; } return s; }
    float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
    // cells with their own count per axis. x: distance to the border, y: random id
    vec2 cells( vec2 p, vec2 per ) { vec2 b = floor( p ), f = p - b; float d1 = 9., d2 = 9., id = 0.; for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( float( i ), float( j ) ), c = mod( b + g, per ), o = g + .1 + .8 * vec2( h2( c ), h2( c + 17.3 ) ) - f; float d = dot( o, o ); if ( d < d1 ) { d2 = d1; d1 = d; id = h2( c + 5.1 ); } else if ( d < d2 ) d2 = d; } return vec2( sqrt( d2 ) - sqrt( d1 ), id ); }
    vec4 col( vec2 u ) { // rgb, height
      vec2 w = vec2( pNoise( u * vec2( 6., 6. ), 6. ), pNoise( u * vec2( 6., 6. ) + 31., 6. ) );
      if ( uK == 0 ) { // loose scales, longer than wide
        vec2 q = u + w * vec2( .012, .02 ); vec2 a = cells( q * vec2( 13., 15. ), vec2( 13., 15. ) ), b = cells( q * vec2( 30., 34. ) + w * .5, vec2( 30., 34. ) ), d = cells( q * vec2( 68., 80. ), vec2( 68., 80. ) ); float n = f5( u, vec2( 32., 32. ) );
        float h = .30 * smoothstep( .0, .5, a.x + n * .25 ) + .34 * smoothstep( .0, .4, b.x + n * .3 ) * ( .5 + .5 * b.y ) + .2 * smoothstep( .0, .5, d.x ) * d.y + .22 * n + .12; vec3 c = mix( vec3( .088, .072, .061 ), mix( vec3( .150, .124, .106 ), vec3( .205, .178, .156 ), b.y ), smoothstep( .12, .7, h ) );
        c = mix( c, vec3( .20, .135, .092 ), smoothstep( .72, 1., b.y ) * .5 ); c = mix( c, vec3( .175, .195, .145 ), smoothstep( .05, .5, pNoise( u * 9. + 4., 9. ) ) * .3 ); return vec4( c * ( .86 + .3 * d.y ), h ); }
      if ( uK == 1 ) { // deep furrows that run along the trunk between flat, scaly ridges
        vec2 q = u + w * vec2( .02, .035 ) + vec2( 0., pNoise( u * 23., 23. ) * .009 ); vec2 a = cells( q * vec2( 7., 13. ), vec2( 7., 13. ) ), b = cells( q * vec2( 26., 38. ) + w * .6, vec2( 26., 38. ) ); float n = f5( u, vec2( 32., 32. ) );
        float h = .5 * smoothstep( .02, .55, a.x + n * .3 ) + .26 * smoothstep( .0, .45, b.x + n * .2 ) * ( .4 + .6 * b.y ) + .24 * n + .1; vec3 c = mix( vec3( .072, .050, .042 ), mix( vec3( .158, .112, .090 ), vec3( .215, .170, .145 ), b.y ), smoothstep( .1, .72, h ) ); return vec4( c, h ); }
      if ( uK == 2 ) { float g = pNoise( vec2( u.x * 8., u.y * 64. + w.x * 1.5 ), 64. ) * .5 + pNoise( vec2( u.x * 16., u.y * 128. + w.x * 3. ), 128. ) * .35, cr = smoothstep( .72, .9, pNoise( vec2( u.x * 4., u.y * 24. + w.y ), 24. ) * .5 + .5 ); float h = .6 + g * .4 - cr * .5; vec3 c = mix( vec3( .11, .10, .092 ), vec3( .34, .325, .30 ), clamp( h, 0., 1. ) ); return vec4( c, h ); }
      float n = pNoise( u * 8., 8. ) * .5 + pNoise( u * 16., 16. ) * .28 + pNoise( u * 40., 40. ) * .14 + pNoise( u * 110., 110. ) * .07; return vec4( vec3( .9 ), n * .5 + .5 ); }
    void main() { vec4 c = col( vUv ); if ( uOut == 0 ) { gl_FragColor = vec4( sqrt( c.rgb ), 1. ); return; } vec2 e = vec2( 1. / 1024., 1. / 512. ); float k = uK == 3 ? 2.2 : 1.6, dx = ( col( fract( vUv + vec2( e.x, 0. ) ) ).a - col( fract( vUv - vec2( e.x, 0. ) ) ).a ) * k, dy = ( col( fract( vUv + vec2( 0., e.y ) ) ).a - col( fract( vUv - vec2( 0., e.y ) ) ).a ) * k; vec3 N = normalize( vec3( - dx, - dy, .5 ) ); gl_FragColor = vec4( N.xy * .5 + .5, 0., smoothstep( -.1, .6, c.a ) * .6 + .4 ); }`, { uK: { value: 0 }, uOut: { value: 0 } });
  for (let k = 0; k < 4; k++) { bark.uniforms.uK.value = k; bark.uniforms.uOut.value = 0; put(outA, 8 + k, bark); bark.uniforms.uOut.value = 1; put(outB, 8 + k, bark); }
  renderer.setClearColor(cc, ca); renderer.setRenderTarget(old); for (const m of [mat, pA, pB, bark]) m.dispose(); quad.dispose(); bare.dispose(); snowy.dispose();
  return { a: outA.texture, b: outB.texture, rtA: outA, rtB: outB };
}
