// Grows the trees and bushes: trunk, limbs and leafy twigs as bent cards. Every model is built three times from the same crown:
// lod 0 and 1, which match when they cross-fade, and lod 2, a loose cloud of solid triangles that only throws shadows.
import * as THREE from 'three';
import { TEX } from './nature-tex.js';
import { rng, smooth, lerp, clamp, TAU } from '../core/math.js';

/** What a vertex belongs to. CARD is cut out by its texture, the rest is solid. */
export const KIND = { CARD: 0, WOOD: 1 };

/** Growable triangle mesh in the packed tree format. */
export class TreeMesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.d = []; this.ix = []; }
  get count() { return this.p.length / 3; }
  get tris() { return this.ix.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, layer, kind, ao = 1, flex = 0, phase = 0) { const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l * 127, ny / l * 127, nz / l * 127, clamp(ao, 0, 1) * 127); this.uv.push(u, v); this.d.push(kind * 32 + layer, clamp(flex, 0, 1) * 255, phase * 255, 0); return this.count - 1; }
  q(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(this.n.map(Math.round)), 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(this.d.map(Math.round)), 4)); g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.ix) : new Uint16Array(this.ix), 1)); return g; }
}
/** Centre line of a bough. o: { x, y, z, yaw, pitch, len, droop, lift (tip bends up), swing, roll } -> n + 1 frames { p, t (tangent), s (sideways), u (up) } */
function axis(o, n) {
  const out = [], h = o.len / n; let x = o.x, y = o.y, z = o.z; for (let i = 0; i <= n; i++) {
    const k = i / n, m = Math.min(1, k + 0.5 / n), pi = o.pitch - (o.droop || 0) * Math.pow(m, 1.25) + (o.lift || 0) * smooth(0.45, 1, m), ya = o.yaw + (o.swing || 0) * m, cp = Math.cos(pi), t = [Math.sin(ya) * cp, Math.sin(pi), Math.cos(ya) * cp], r = o.roll || 0, s0 = [Math.cos(ya), 0, -Math.sin(ya)], u0 = [-Math.sin(ya) * Math.sin(pi), cp, -Math.cos(ya) * Math.sin(pi)], cr = Math.cos(r), sr = Math.sin(r);
    out.push({ p: [x, y, z], t, s: [s0[0] * cr + u0[0] * sr, s0[1] * cr + u0[1] * sr, s0[2] * cr + u0[2] * sr], u: [u0[0] * cr - s0[0] * sr, u0[1] * cr - s0[1] * sr, u0[2] * cr - s0[2] * sr] }); x += t[0] * h; y += t[1] * h; z += t[2] * h;
  } return out;
}
const along = (ax, t) => { const n = ax.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, f | 0), k = f - i, a = ax[i], b = ax[i + 1], m = (q) => [lerp(a[q][0], b[q][0], k), lerp(a[q][1], b[q][1], k), lerp(a[q][2], b[q][2], k)]; return { p: m('p'), t: m('t'), s: m('s'), u: m('u') }; };
/** Card bent along an axis. o: { layer, half (half width), segs, fold (sides hang down, radians), cols 1|2, flex, phase, crown (function giving normal and occlusion), plane 'h'|'v', u0, u1 } */
function card(M, ax, o) {
  const segs = o.segs, two = o.cols === 2, base = M.count, cf = Math.cos(o.fold || 0), sf = Math.sin(o.fold || 0);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, f = along(ax, t), h = o.half, S = o.plane === 'v' ? f.u : f.s, U = o.plane === 'v' ? f.s : f.u, put = (a) => { const e = a * h, dn = Math.abs(a) * h * sf, x = f.p[0] + S[0] * e * cf - U[0] * dn, y = f.p[1] + S[1] * e * cf - U[1] * dn, z = f.p[2] + S[2] * e * cf - U[2] * dn, c = o.crown(x, y, z, t); return M.v(x, y, z, c[0], c[1], c[2], o.u0 !== undefined ? lerp(o.u0, o.u1, t) : t, 0.5 + 0.5 * a, o.layer, KIND.CARD, c[3], o.flex * t * t, o.phase); };
    put(-1); if (two) put(0); put(1);
  }
  const k = two ? 3 : 2; for (let i = 0; i < segs; i++) for (let j = 0; j < k - 1; j++) { const a = base + i * k + j; M.q(a, a + k, a + k + 1, a + 1); }
}
/** Shadow caster of one bough: a spine with two twigs on each side, 5 triangles. */
function blade(M, ax, half) {
  const h = (k) => { const q = Math.sin((ax[0].p[1] * 91.7 + ax[0].t[0] * 37.3 + k * 12.9)) * 43758.5; return q - Math.floor(q); }, v = (t, k) => { const c = along(ax, t); return M.v(c.p[0] + c.s[0] * k, c.p[1] + c.s[1] * k, c.p[2] + c.s[2] * k, 0, 1, 0, 0, 0, 0, KIND.WOOD); }, i = M.count;
  v(0, 0.045); v(0, -0.045); v(1, half * (h(4) - 0.5) * 0.5); for (let k = 0; k < 4; k++) { const s = k % 2 ? -1 : 1, t0 = 0.1 + k * 0.17 + 0.1 * h(k + 9), w = 0.24 + 0.08 * h(k + 13); v(t0, -s * half * 0.06); v(Math.min(1, t0 + w), -s * half * 0.06); v(Math.min(1, t0 + w * 0.6 + 0.12 + 0.24 * h(k + 17)), s * half * (0.62 + 0.62 * h(k + 21)) * (1.15 - 0.14 * k)); } for (let k = 0; k < 5; k++) M.ix.push(i + k * 3, i + k * 3 + 1, i + k * 3 + 2);
}
/** Hanging twigs under a spruce bough. */
function curtain(M, ax, o) {
  const base = M.count; for (let i = 0; i <= o.segs; i++) { const t = i / o.segs, f = along(ax, t), d = o.drop; for (const a of [0, 1]) { const x = f.p[0] + f.s[0] * o.skew * a * d, y = f.p[1] - a * d, z = f.p[2] + f.s[2] * o.skew * a * d, c = o.crown(x, y, z, t); M.v(x, y, z, c[0], c[1], c[2], t, a ? 0.5 + 0.435 - d / o.scale : 0.94, TEX.SPRUCE_HANG, KIND.CARD, c[3] * (a ? 0.92 : 0.6), o.flex * t * t + a * 0.1, o.phase); } }
  for (let i = 0; i < o.segs; i++) { const a = base + i * 2; M.q(a, a + 2, a + 3, a + 1); }
}
/** Round stem through frames { p, r }. */
function tube(M, pts, sides, layer, o = {}) {
  const v0 = M.count, n = pts.length; let len = 0; for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(n - 1, i + 1)].p, t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l; const ref = Math.abs(t[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]; let s = [t[1] * ref[2] - t[2] * ref[1], t[2] * ref[0] - t[0] * ref[2], t[0] * ref[1] - t[1] * ref[0]]; const sl = Math.hypot(...s); s = s.map((q) => q / sl); const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    if (i) len += Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1], pts[i].p[2] - pts[i - 1].p[2]);
    for (let j = 0; j <= sides; j++) { const an = j / sides * TAU, c = Math.cos(an), q = Math.sin(an), nx = s[0] * c + u[0] * q, ny = s[1] * c + u[1] * q, nz = s[2] * c + u[2] * q, r = pts[i].r * (o.lump ? 1 + o.lump(an, i) : 1); M.v(pts[i].p[0] + nx * r, pts[i].p[1] + ny * r, pts[i].p[2] + nz * r, nx, ny, nz, len / 2 + (o.u || 0), j / sides * (o.wrap || 1), layer, KIND.WOOD, o.ao ? o.ao(i / (n - 1)) : 0.7, (o.flex || 0) * (i / (n - 1)) ** 2, o.phase || 0); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = v0 + i * (sides + 1) + j; M.q(a, a + sides + 1, a + sides + 2, a + 1); }
}
/** Trunk centre line with a slow bend. Returns { at(y), rad(y), pts(n) } */
function stem(H, r0, r, o = {}) {
  const b = o.bend || 0, a1 = r() * TAU, a2 = r() * TAU, k1 = r.range(0.4, 1) * 0.035 * H * (1 + b * 4), k2 = r.range(0.3, 1) * 0.012 * H * (1 + b * 2), lean = o.lean || 0, la = o.leanAt ?? 0, x0 = o.x || 0, z0 = o.z || 0;
  const at = (y) => { const t = clamp(y / H, 0, 1), s = Math.sin(t * 2.3) * k1 * t, w = Math.sin(t * 7 + a2) * k2 * t; return [x0 + Math.sin(a1) * s + Math.cos(a1) * w + Math.sin(la) * lean * t * (0.5 + 0.5 * t) * H, y, z0 + Math.cos(a1) * s - Math.sin(a1) * w + Math.cos(la) * lean * t * (0.5 + 0.5 * t) * H]; };
  const rad = (y) => { const t = clamp(y / H, 0, 1); return r0 * (Math.pow(1 - t, 0.75) * 0.97 + 0.03) * (1 + 0.4 * Math.exp(-y / (r0 * 2.0))); };
  return { at, rad, pts: (n, y0 = -0.5, y1 = H) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), y = y0 + (y1 - y0) * (t * 0.7 + t * t * 0.3); return { p: at(Math.max(0, y)).map((q, k) => (k === 1 ? y : q)), r: rad(Math.max(0, y)) }; }) };
}
const spin = (r) => { let a = r() * TAU; return () => (a += 2.39996 + r.range(-0.25, 0.25)); };
const roots = (r) => { const p = r() * 6; return (a, i) => (i < 3 ? 0.16 * (1 - i / 3) * Math.sin(a * 3 + p) + 0.08 * Math.sin(a * 5 + p * 2) : 0.03 * Math.sin(a * 2 + i)); };

// ---- species -------------------------------------------------------------------------------------------------------
/** Norway spruce: drooping boughs that overlap like shingles. */
function spruce(M, r, lod, o) {
  const H = o.h, R = o.r, st = stem(H, o.trunk, r), next = spin(r), y0 = o.from * H; tube(M, st.pts(lod ? 5 : 12), lod === 2 ? 3 : lod ? 5 : 8, TEX.BARK, { wrap: 1, ao: (t) => (t < 0.04 ? 0.6 : 0.3 + 0.25 * t), lump: lod ? null : roots(r) });
  const reach = (y) => R * Math.pow(clamp(1 - (y - y0) / (H - y0), 0, 1), 0.78) * smooth(-0.14, 0.12, (y - y0) / (H - y0)) + 0.12, N = o.n;
  for (let i = 0; i < N; i++) {
    const t = Math.pow((i + r()) / N, 1.18), y = lerp(y0, H * 0.985, 1 - Math.pow(1 - t, 1.12)), k = (y - y0) / (H - y0), len = Math.max(0.24, reach(y) * r.range(0.7, 1.14)), yaw = next(), c = st.at(y), pitch = lerp(0.05, 0.8, Math.pow(k, 1.6)) + r.range(-0.14, 0.14), droop = lerp(0.85, 0.35, k) * r.range(0.75, 1.3) * o.load, big = len > 0.95, ph = r(), fl = Math.min(1, len / 2.2);
    const ax = axis({ x: c[0], y, z: c[2], yaw, pitch, len, droop, lift: 0.5 * r(), swing: r.range(-0.25, 0.25), roll: r.range(-0.22, 0.22) }, 5), q0 = reach(y) + 0.1;
    const crown = (x, yv, z) => { const dx = x - c[0], dz = z - c[2], l = Math.hypot(dx, dz) || 1, q = l / q0; return [dx / l, 0.45, dz / l, (0.16 + 0.84 * smooth(0.12, 0.95, q)) * (0.84 + 0.16 * k)]; };
    const half = len * 0.29 * r.range(0.9, 1.18), fold = r.range(0.3, 0.6), drop = r(), skew = r.range(-0.35, 0.35); if (lod && len < 0.55 && i % 2) continue; if (lod === 2) { blade(M, ax, half * 1.1); continue; }
    card(M, ax, { layer: TEX.SPRUCE, half, segs: lod ? (big ? 2 : 1) : big ? 4 : 3, cols: lod ? 1 : 2, fold, flex: fl, phase: ph, crown });
    if (len > 0.7) curtain(M, ax, { segs: lod ? 1 : big ? 3 : 2, drop: Math.min(0.6, len * 0.3) * (0.8 + 0.4 * drop), scale: 1.15 * Math.max(0.55, len / 2.3), skew, flex: fl, phase: ph, crown });
  }
  if (lod === 2) return;
  for (let i = 0, n = Math.round(H * (lod ? 0.9 : 1.5)); i < n; i++) { const k = (i + r()) / n, y = lerp(y0 + 0.3, H * 0.93, k), c = st.at(y), q = reach(y), len = Math.max(0.35, q * 0.62), ph = r(), ax = axis({ x: c[0], y: y + 0.12, z: c[2], yaw: r() * TAU, pitch: -0.15 + 0.5 * k, len, droop: 0.5 }, 2); card(M, ax, { layer: TEX.SPRUCE, half: Math.min(0.55, len * 0.5), segs: 1, cols: 1, flex: 0.1, phase: ph, crown: (x, yv, z) => { const l = Math.hypot(x - c[0], z - c[2]); return [x - c[0], 0.3, z - c[2] + 1e-3, 0.14 + 0.3 * l / (q + 0.1)]; }, plane: 'v' }); }
  const tp = st.at(H), sp = axis({ x: tp[0], y: H - 0.35, z: tp[2], yaw: 0, pitch: 1.5, len: 0.75 }, 2), cr = () => [0, 1, 0, 1]; for (const pl of ['h', 'v']) card(M, sp, { layer: TEX.SPRUCE, half: 0.12, segs: 1, cols: 1, flex: 0.3, phase: 0, crown: cr, plane: pl, u0: 0.55, u1: 1 });
}

/** Scots pine: long bare trunk, orange above, dead stubs, and a rounded or flat crown made of separate plates of tufts. */
function pine(M, r, lod, o) {
  const H = o.h, R = o.r, st = stem(H, o.trunk, r, { bend: o.bend || 0, lean: o.lean || 0, leanAt: o.leanAt || 0 }), next = spin(r), y0 = o.from * H; tube(M, st.pts(lod ? 6 : 13), lod === 2 ? 3 : lod ? 5 : 9, TEX.BARK_PINE, { wrap: 1, ao: (t) => (t < 0.05 ? 0.7 : 0.95 - 0.5 * smooth(o.from, 1, t)), lump: lod ? null : roots(r) });
  const prof = (t) => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.35) / 0.68), o.flat || 2.6)), 0.55) * lerp(0.62, 1, smooth(0, 0.35, t)), reach = (y) => R * prof(clamp((y - y0) / (H - y0), 0, 1)) + 0.2;
  const crown = (px, py, pz, s) => (x, y, z) => { const c = st.at(clamp(y, 0, H)), dx = x - c[0], dz = z - c[2], l = Math.hypot(dx, dz) || 1e-3, t = clamp((y - y0) / (H - y0), 0, 1), q = l / reach(Math.min(y, H * 0.97)), cx = (x - px) / s, cy = (y - py) / s, cz = (z - pz) / s; return [dx / l * 0.7 + cx * 0.7, 0.45 + 0.5 * t + cy * 0.8, dz / l * 0.7 + cz * 0.7, (0.3 + 0.7 * smooth(0.25, 1.0, Math.max(q, smooth(0.8, 1, t)))) * clamp(0.72 + 0.5 * cy, 0.4, 1)]; };
  const brush = (x, y, z, yaw, pitch, len, cr) => {
    const ph = r(), ax = axis({ x, y, z, yaw, pitch, len, droop: r.range(-0.1, 0.25), lift: r.range(0.1, 0.5), swing: r.range(-0.3, 0.3), roll: r.range(-0.45, 0.45) }, 3), half = len * 0.4, fl = Math.min(0.8, len / 2.4), a = r() < 0.5, thin = r();
    if (lod === 2) { if (thin < 0.7) blade(M, ax, half * 1.2); return; } if (lod) { if (thin < 0.62) card(M, ax, { layer: a ? TEX.PINE_A : TEX.PINE_B, half: half * 1.35, segs: 1, cols: 1, flex: fl, phase: ph, crown: cr }); if (thin > 0.46) card(M, ax, { layer: a ? TEX.PINE_B : TEX.PINE_A, half: half * 1.3, segs: 1, cols: 1, flex: fl, phase: ph, crown: cr, plane: 'v' }); return; }
    card(M, ax, { layer: a ? TEX.PINE_A : TEX.PINE_B, half, segs: 2, cols: 2, fold: -0.3, flex: fl, phase: ph, crown: cr }); card(M, ax, { layer: a ? TEX.PINE_B : TEX.PINE_A, half: half * 0.85, segs: 1, cols: 1, flex: fl, phase: ph, crown: cr, plane: 'v' });
  };
  const n = o.n; for (let i = 0; i < n; i++) {
    const t = Math.pow((i + r()) / n, 0.86), y = lerp(y0, H * 0.96, t), yaw = next(), len = reach(y) * r.range(0.66, 1.14), c = st.at(y), pitch = lerp(-0.05, 0.85, Math.pow(t, 2.2)) + r.range(-0.14, 0.2), size = r.range(0.95, 1.3) * o.brush, inner = Math.max(0.05, len - size * 0.8), ax = axis({ x: c[0], y, z: c[2], yaw, pitch: pitch - 0.1, len: Math.max(0.12, inner), droop: 0.25, lift: 0.6, swing: r.range(-0.4, 0.4) }, 4), e = ax[4], p2 = Math.asin(clamp(e.t[1], -1, 1));
    if (inner > 0.4 && lod < 2) tube(M, (lod ? [0, 4] : [0, 2, 4]).map((k) => ({ p: ax[k].p, r: lerp(0.055, 0.02, k / 4) * Math.min(1.5, len / 1.9) })), 3, TEX.BARK_PINE, { ao: (k) => 0.45 + 0.2 * k, flex: 0.2 });
    // a plate of tufts at the end of the limb and beside it
    const cr = crown(e.p[0], e.p[1] + 0.1, e.p[2], size * 1.25); brush(e.p[0], e.p[1], e.p[2], yaw + r.range(-0.2, 0.2), p2 + r.range(0.05, 0.3), size, cr); let q = r() < 0.5 ? 1 : -1; const m = Math.round(clamp(len * 1.9, 2, 6)); for (let k = 0; k < m; k++) { const f = along(ax, lerp(1, 0.35, (k + r() * 0.6) / m)); brush(f.p[0], f.p[1], f.p[2], yaw + q * r.range(0.45, 1.5), p2 + r.range(0.0, 0.6), size * r.range(0.78, 1.05), cr); q = -q; }
  }
  for (let j = 0; j < 7; j++) { const c = st.at(H * 0.98), cr = crown(c[0], H, c[2], 1.4); brush(c[0], H * 0.98 - 0.5 + 0.1 * j, c[2], j * 2.1, r.range(0.6, 1.3), r.range(0.8, 1.1) * o.brush, cr); }
  // dead branches below the crown
  if (lod < 2) for (let i = 0, k = Math.round((o.stubs ?? 9) * (lod ? 0.5 : 1)); i < k; i++) { const y = lerp(H * 0.16, y0 * 1.05, (i + r()) / k), c = st.at(y), len = r.range(0.4, 1.7), ax = axis({ x: c[0], y, z: c[2], yaw: next(), pitch: r.range(-0.4, 0.2), len, droop: r.range(0, 0.4) }, 3); card(M, ax, { layer: TEX.DEAD, half: Math.max(0.14, len * 0.24), segs: 1, cols: 1, flex: 0.2, phase: r(), crown: () => [0, 1, 0, 0.8], plane: r() < 0.5 ? 'v' : 'h' }); }
}

/**
 * Broad-leaved tree or bush: limbs that end in clumps of leafy twigs, spread evenly over the crown.
 * o: { h, r, from, trunk (0: a bush), stems, clumps, size (of a clump), cards, layer, bark, prof(t 0..1), droop, bend, open (how ragged the outline is) }
 */
function broad(M, r, lod, o) {
  const H = o.h, R = o.r, S = o.stems || 1, y0 = o.from * H, stems = [];
  for (let s = 0; s < S; s++) { const a = s / S * TAU + r(), sp = S > 1 ? o.trunk * 1.6 : 0, st = stem(H * (s ? r.range(0.8, 0.95) : 0.96), o.trunk * (s ? 0.8 : 1), r, { bend: o.bend || 0, lean: S > 1 ? r.range(0.08, 0.18) : o.lean || 0, leanAt: a, x: Math.sin(a) * sp, z: Math.cos(a) * sp }); stems.push(st); if (o.trunk) tube(M, st.pts(lod ? 5 : 11, -0.5, H * 0.86), lod === 2 ? 3 : lod ? 5 : 9, o.bark, { wrap: Math.max(1, Math.round(o.trunk * 5)), ao: (t) => (t < 0.05 ? 0.7 : 0.9 - 0.55 * smooth(o.from, 1, t)), lump: lod ? null : roots(r) }); }
  const cum = [0]; for (let i = 0; i < 40; i++) cum.push(cum[i] + o.prof((i + 0.5) / 40) + 0.16); const inv = (u) => { const w = u * cum[40]; let i = 0; while (i < 39 && cum[i + 1] < w) i++; return (i + (w - cum[i]) / (cum[i + 1] - cum[i])) / 40; };
  const K = o.clumps, ph0 = r() * 6; for (let i = 0; i < K; i++) {
    const g = rng((o.seed * 7919 + i * 104729) >>> 0), t = clamp(inv((i + 0.2 + 0.6 * g()) / K), 0.01, 0.99), y = lerp(y0, H, t), yaw = i * 2.39996 + g.range(-0.35, 0.35), st = stems[i % S], c0 = st.at(y * 0.95), deep = i % 5 === 4, lump = 1 + (o.open || 0.16) * (Math.sin(yaw * 2 + ph0 + y * 0.9) * 0.6 + Math.sin(yaw * 5 + y * 1.7 + ph0 * 3) * 0.5), q = R * o.prof(t) * lump * (deep ? g.range(0.3, 0.62) : g.range(0.8, 1.0)), size = o.size * g.range(0.82, 1.22), dx = Math.sin(yaw), dz = Math.cos(yaw), cx = c0[0] + dx * q, cz = c0[2] + dz * q, cy = Math.min(y, H - size * 0.35);
    // direction outwards from the heart of the crown
    const hy = lerp(y0, H, 0.42); let ox = cx - c0[0], oy = (cy - hy) * (R / Math.max(1, H - y0)) * 1.7, oz = cz - c0[2]; const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol; const rim = deep ? 0.3 : 1, flex = clamp(q / 5, 0.12, 0.8);
    if (lod < 2 && o.trunk && q > 0.7 && i % (lod ? 5 : 2) === 0) { const ya = lerp(Math.max(y0 * 0.8, y - q * 0.95), y, 0.15), a = st.at(ya), m = [lerp(a[0], cx, 0.5) + g.range(-0.2, 0.2), lerp(ya, cy, 0.62) + 0.1, lerp(a[2], cz, 0.5) + g.range(-0.2, 0.2)], rb = clamp(o.trunk * 0.32 * Math.sqrt(q / R), 0.018, 0.16); tube(M, [{ p: a, r: rb }, { p: m, r: rb * 0.7 }, { p: [cx - ox * size * 0.3, cy - oy * size * 0.3, cz - oz * size * 0.3], r: rb * 0.3 }], lod ? 3 : 5, o.bark, { ao: (k) => 0.5 - 0.1 * k, flex: 0.12 }); }
    const crown = (x, yv, z) => { const a = (x - cx) / size, b = (yv - cy) / size, c = (z - cz) / size, d = a * ox + b * oy + c * oz; return [ox * 0.75 + a * 0.8, oy * 0.7 + 0.3 + b * 0.8, oz * 0.75 + c * 0.8, (0.26 + 0.74 * rim) * clamp(0.66 + 0.55 * d + 0.24 * b, 0.22, 1) * lerp(0.62, 1, smooth(0, 0.45, t))]; };
    if (lod === 2) { for (let k = 0; k < 3; k++) { const v = () => { const a = g() * TAU, u = g.range(-1, 1), w = Math.sqrt(1 - u * u) * size * 0.72; return M.v(cx + Math.cos(a) * w, cy + u * size * 0.62, cz + Math.sin(a) * w, 0, 1, 0, 0, 0, 0, KIND.WOOD); }, a = v(), b = v(), c = v(); M.ix.push(a, b, c); } continue; }
    const N = lod ? 2 : o.cards || 6, py = Math.atan2(ox, oz), pp = Math.asin(clamp(oy, -0.95, 0.95)); for (let k = 0; k < N; k++) {
      const len = size * (lod ? 1.75 : 1.32) * g.range(0.85, 1.15), wy = py + (lod ? (k ? 0.9 : -0.55) : (k / N * 2 - 1) * 1.5) + g.range(-0.4, 0.4), wp = pp * 0.75 + g.range(-0.5, 0.5) - (o.droop || 0) * g.range(0.5, 1.2), cp = Math.cos(wp), back = len * 0.52, off = lod ? 0 : size * 0.26, ax = axis({ x: cx - Math.sin(wy) * cp * back + g.range(-off, off), y: cy - Math.sin(wp) * back + g.range(-off, off), z: cz - Math.cos(wy) * cp * back + g.range(-off, off), yaw: wy, pitch: wp, len, droop: (o.droop || 0) * 0.9 + 0.2, lift: 0, swing: g.range(-0.3, 0.3), roll: g.range(-1.1, 1.1) }, 2);
      card(M, ax, { layer: o.layer, half: len * (lod ? 0.36 : 0.29), segs: lod ? 1 : 2, cols: 1, flex, phase: g(), crown, plane: k % 3 === 1 ? 'v' : 'h' });
    }
  }
}
const sinP = (a, b, c = 0) => (t) => Math.pow(Math.max(0, Math.sin(Math.PI * clamp(c + (1 - c) * Math.pow(t, a), 0, 1))), b);

/** All models. h: height in metres as built, r: crown radius, trunk: radius at the foot. sp: what it counts as, rad: factor for the trunk collider (0: walk through). */
export const TREES = [
  { id: 'pineA', sp: 'pine', fn: pine, seed: 101, h: 14.5, r: 3.3, trunk: 0.2, from: 0.52, n: 30, brush: 1.12 },
  { id: 'pineB', sp: 'pine', fn: pine, seed: 211, h: 16.5, r: 3.8, trunk: 0.26, from: 0.6, n: 31, brush: 1.22, bend: 0.12, flat: 3.4 },
  { id: 'pineC', sp: 'pine', fn: pine, seed: 307, h: 7, r: 2.7, trunk: 0.17, from: 0.3, n: 24, brush: 1.0, bend: 0.4, lean: 0.12, leanAt: 0.6, flat: 4, stubs: 4 },
  { id: 'spruceA', sp: 'spruce', fn: spruce, seed: 701, h: 18, r: 2.9, trunk: 0.21, from: 0.06, n: 150, load: 1 },
  { id: 'spruceB', sp: 'spruce', fn: spruce, seed: 809, h: 9, r: 1.9, trunk: 0.11, from: 0.03, n: 100, load: 1.1 },
  { id: 'birchA', sp: 'birch', fn: broad, seed: 401, h: 14, r: 2.7, trunk: 0.14, from: 0.26, clumps: 116, size: 0.95, cards: 5, layer: TEX.BIRCH, bark: TEX.BARK_BIRCH, prof: sinP(0.72, 0.75, 0.06), droop: 0.55, bend: 0.14, open: 0.24 },
  { id: 'birchB', sp: 'birch', fn: broad, seed: 503, h: 9, r: 2.4, trunk: 0.09, from: 0.16, stems: 3, clumps: 70, size: 0.95, layer: TEX.BIRCH, bark: TEX.BARK_BIRCH, prof: sinP(0.8, 0.7, 0.08), droop: 0.4, open: 0.24 },
  { id: 'oakA', sp: 'oak', fn: broad, seed: 601, h: 12.5, r: 4.9, trunk: 0.32, from: 0.2, clumps: 128, size: 1.45, layer: TEX.OAK, bark: TEX.BARK, prof: sinP(0.8, 0.5, 0.1), bend: 0.2, open: 0.3 },
  { id: 'oakB', sp: 'oak', fn: broad, seed: 607, h: 8, r: 3.3, trunk: 0.17, from: 0.18, clumps: 80, size: 1.2, layer: TEX.OAK, bark: TEX.BARK, prof: sinP(0.8, 0.5, 0.1), bend: 0.35, lean: 0.06, open: 0.32 },
  { id: 'aspen', sp: 'aspen', fn: broad, seed: 613, h: 15, r: 2.4, trunk: 0.16, from: 0.34, clumps: 76, size: 1.1, layer: TEX.ROUND, bark: TEX.BARK, prof: sinP(0.75, 0.6, 0.08), open: 0.26 },
  { id: 'rowan', sp: 'rowan', fn: broad, seed: 617, h: 6, r: 2.1, trunk: 0.075, from: 0.2, stems: 3, clumps: 54, size: 1.0, layer: TEX.ROWAN, bark: TEX.BARK, prof: sinP(0.7, 0.55, 0.1), open: 0.2 },
  { id: 'linden', sp: 'linden', fn: broad, seed: 619, h: 13, r: 3.6, trunk: 0.26, from: 0.17, clumps: 150, size: 1.18, cards: 5, layer: TEX.BROAD, bark: TEX.BARK, prof: sinP(0.62, 0.55, 0.1), open: 0.12 },
  { id: 'maple', sp: 'maple', fn: broad, seed: 631, h: 11, r: 4.1, trunk: 0.24, from: 0.2, clumps: 176, size: 1.12, cards: 5, layer: TEX.BROAD, bark: TEX.BARK, prof: sinP(0.72, 0.5, 0.1), open: 0.1 },
  { id: 'youngP', sp: 'young', fn: pine, seed: 1009, h: 3.2, r: 0.85, trunk: 0.05, from: 0.1, n: 17, brush: 0.62, stubs: 0 },
  { id: 'juniper', sp: 'bush', fn: broad, seed: 1013, h: 2.3, r: 0.72, trunk: 0, from: 0, clumps: 30, size: 0.58, cards: 5, layer: TEX.JUNIPER, bark: TEX.BARK, prof: sinP(0.6, 0.6, 0.22), droop: -0.9, open: 0.25 },
  { id: 'hazel', sp: 'bush', fn: broad, seed: 1019, h: 3, r: 1.7, trunk: 0.03, from: 0.05, stems: 5, clumps: 44, size: 0.95, layer: TEX.ROUND, bark: TEX.BARK, prof: sinP(0.6, 0.5, 0.2), open: 0.24 },
  { id: 'shrub', sp: 'bush', fn: broad, seed: 1021, h: 1.5, r: 1.0, trunk: 0, from: 0, clumps: 34, size: 0.62, cards: 5, layer: TEX.BROAD, bark: TEX.BARK, prof: sinP(0.55, 0.45, 0.25), open: 0.16 },
];
export const MODEL = Object.fromEntries(TREES.map((t, i) => [t.id, i]));

/** Shadow casters: trunk first, then the boughs in random order, so that a part of the list is a thinner tree. */
function loose(M) { const T = [], W = []; for (let i = 0; i < M.ix.length; i += 3) (M.d[M.ix[i] * 4] % 32 >= TEX.BARK_PINE ? W : T).push(M.ix.slice(i, i + 3)); const r = rng(5); for (let i = T.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0, o = T[i]; T[i] = T[j]; T[j] = o; } M.ix = [...W, ...T].flat(); }
/** Several trees in one, for the pictures of the far woods. */
function grove(trees, parts, id) {
  const M = new TreeMesh(); for (const [m, x, z, s, a] of parts) { const g = trees[MODEL[m]].lods[1], b = M.count, P = g.attributes.position.array, N = g.attributes.aN.array, V = g.attributes.uv.array, D = g.attributes.aD.array, c = Math.cos(a), q = Math.sin(a); for (let i = 0; i < P.length / 3; i++) { M.p.push(x + (c * P[i * 3] + q * P[i * 3 + 2]) * s, P[i * 3 + 1] * s, z + (c * P[i * 3 + 2] - q * P[i * 3]) * s); const nx = N[i * 4], nz = N[i * 4 + 2]; M.n.push(c * nx + q * nz, N[i * 4 + 1], c * nz - q * nx, N[i * 4 + 3]); M.uv.push(V[i * 2], V[i * 2 + 1]); M.d.push(D[i * 4], D[i * 4 + 1], D[i * 4 + 2], 0); } for (const i of g.index.array) M.ix.push(b + i); }
  let top = 0, wide = 0; for (let i = 0; i < M.p.length; i += 3) { top = Math.max(top, M.p[i + 1]); wide = Math.max(wide, Math.hypot(M.p[i], M.p[i + 2])); } return { id, sp: 'grove', h: top, r: wide, trunk: 0, shot: M.geometry(), lods: [], tris: [], top, wide, low: -0.5 };
}
export const GROVES = [['groveP', [['pineA', 0, 1, 1, 0], ['pineB', 6, 5, 0.9, 1], ['pineA', -7, 4, 1.05, 2], ['spruceA', 3, -7, 0.85, 3], ['pineB', -5, -6, 0.85, 4], ['birchA', 9, -3, 0.95, 5], ['pineC', -11, -1, 1.2, 1], ['pineA', 1, 11, 0.9, 5], ['spruceB', 11, 2, 1.1, 2], ['pineA', -3, -12, 0.95, 2.5]]], ['groveL', [['birchA', 0, 0, 1, 0], ['oakA', 7, 4, 0.95, 1], ['pineA', -6, 5, 0.95, 2], ['birchA', 4, -7, 0.9, 3], ['oakB', -6, -5, 1.15, 4], ['aspen', 10, -5, 0.85, 5], ['birchB', -11, 1, 1.05, 1], ['oakB', 1, 11, 1.1, 5], ['spruceA', -2, -12, 0.7, 2]]]];
export function buildGroves(trees) { return GROVES.map(([id, parts]) => grove(trees, parts, id)); }

/** Builds all levels of every model. Returns [{ ...def, lods: [near, middle, caster], tris: [], top, low, wide }] */
export function buildTrees() {
  return TREES.map((o) => {
    const lods = [], tris = []; let top = 0, wide = 0, low = 0;
    for (const lod of [0, 1, 2]) { const M = new TreeMesh(); o.fn(M, rng(o.seed), lod, o); if (lod === 2) loose(M); lods.push(M.geometry()); tris.push(M.tris); if (!lod) for (let i = 0; i < M.p.length; i += 3) { top = Math.max(top, M.p[i + 1]); low = Math.min(low, M.p[i + 1]); wide = Math.max(wide, Math.hypot(M.p[i], M.p[i + 2])); } }
    return { ...o, lods, tris, top, wide, low };
  });
}
