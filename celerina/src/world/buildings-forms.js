// Forms that every house is made of: roofs with their snow, walls with real holes, balconies, steps, chimneys, awnings, terraces.
import { m, Builder } from './buildings-mesh.js';
import { TX } from './buildings-tex.js';
import { WS, RK } from './buildings-mat.js';
import { SIGN } from './buildings-paint.js';
import { SURF } from './heightfield.js';
import { clamp } from '../core/math.js';

export const C = { white: 0xf2ede2, cream: 0xeee0c0, ochre: 0xe2bc80, pink: 0xe9c8b2, green: 0xcfd8bd, grey: 0xd2d0c8, yellow: 0xedd593, apricot: 0xe7ba93, terra: 0xd6a582, rose: 0xddb8a8, stone: 0xffffff, dark: 0x3a2a20, larch: 0x7a5236, sun: 0x9a6a42, old: 0x6d5a48, black: 0x2a211c, iron: 0x26282c, rust: 0x7a4632, copper: 0xffffff };
export const mat = {
  soffit: m(TX.BOARD, 0x7f6550), darkSoffit: m(TX.BOARD, 0x5a3f2c), fascia: m(TX.WOOD, 0x5c4230), slab: m(TX.SLAB, 0xffffff, { k: 4, q: 0.55 }), slate: m(TX.SLATE, 0xffffff, { k: 4, q: 0.4 }), shingle: m(TX.SHINGLE, 0xffffff, { k: 4, q: 0.5 }), copper: m(TX.COPPER, 0xffffff, { k: 4, q: 0.3 }), seam: m(TX.SEAM, 0x9a9ea2, { k: 4, q: 0.35 }), granite: m(TX.GRANITE, 0xffffff), rubble: m(TX.RUBBLE, 0xffffff), ashlar: m(TX.ASHLAR, 0xffffff), beton: m(TX.BETON, 0xffffff), deck: m(TX.DECK, 0xffffff), iron: m(TX.METAL, 0x2a2c30), white: m(TX.LIME, C.white),
};
const beamC = 0x6a4a32;

/** Snow on canopies, bays and porches carries people too, as far as it is a rectangle of some size. Main roofs bring a finer surface of their own. */
Builder.prototype.walk = function (e0, e1, t1, t0, t) {
  const P = [e0, e1, t1, t0], U = P.map((p) => p[0]), V = P.map((p) => p[2]), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), A = (u1 - u0) * (v1 - v0); if (A < 2.6 || A > 400 || Math.min(e0[1], t0[1]) < 1.9) return;
  const same = (a, b) => Math.abs(a - b) < 0.06, up = t * 0.93; if (same(e0[2], e1[2]) && same(t0[2], t1[2]) && same(Math.min(e0[0], e1[0]), Math.min(t0[0], t1[0])) && !same(e0[2], t0[2])) walkable(this, u0, u1, v0, v1, (u, v) => e0[1] + (t0[1] - e0[1]) * (v - e0[2]) / (t0[2] - e0[2]) + up); else if (same(e0[0], e1[0]) && same(t0[0], t1[0]) && same(Math.min(e0[2], e1[2]), Math.min(t0[2], t1[2])) && !same(e0[0], t0[0])) walkable(this, u0, u1, v0, v1, (u) => e0[1] + (t0[1] - e0[1]) * (u - e0[0]) / (t0[0] - e0[0]) + up);
};
const main = (fn) => (B, ...a) => { const q = B._main; B._main = true; try { return fn(B, ...a); } finally { B._main = q; } };
export const gable = main(gable0), slopes = main(slopes0), flat = main(flat0);

// ---- roofs --------------------------------------------------------------------------------------------------------------
/** Height function of a roof for walking and skiing, given in house coordinates. */
export function walkable(B, u0, u1, v0, v1, f, surface = SURF.SNOW) {
  const x = B.x, z = B.z, c = B.c, s = B.s, y = B.y, P = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [B.X(u, v), B.Z(u, v)]), X = P.map((p) => p[0]), Z = P.map((p) => p[1]);
  B.sink.world?.addPatch({ minX: Math.min(...X), maxX: Math.max(...X), minZ: Math.min(...Z), maxZ: Math.max(...Z), surface, data: null, height: (px, pz) => { const dx = px - x, dz = pz - z, u = dx * c - dz * s, v = dx * s + dz * c; return u < u0 || u > u1 || v < v0 || v > v1 ? -Infinity : y + f(u, v); } });
}
/**
 * Gable roof, ridge along v (the gable looks out of the front). axis 'u' turns it.
 * w, d: walls. y: top of the walls. rise. over, overG: overhang at eaves and gables. t: thickness. snow: depth in metres, slip: bare strip at the eaves.
 */
function gable0(B, o) {
  if (o.axis === 'u') { B.frame(o.cu || 0, 0, o.cv || 0, Math.PI / 2, () => gable(B, { ...o, axis: 'v', w: o.d, d: o.w, cu: 0, cv: 0 })); return; }
  if (o.cu || o.cv) { B.frame(o.cu || 0, 0, o.cv || 0, 0, () => gable(B, { ...o, cu: 0, cv: 0 })); return; }
  const { w, d, y, rise, over = 0.8, overG = 0.7, t = 0.28, M = mat.slab, S = mat.soffit, F = mat.fascia, snow = 0.55, slip = 0 } = o, k = rise / (w / 2), ue = w / 2 + over, ye = y - over * k, yr = y + rise, vf = d / 2 + (o.front ?? overG), vb = -d / 2 - (o.back ?? overG);
  for (const s of [1, -1]) {
    const a = s > 0 ? vf : vb, b = s > 0 ? vb : vf, e0 = [s * ue, ye + t, a], e1 = [s * ue, ye + t, b], t1 = [0, yr + t, b], t0 = [0, yr + t, a]; if (slip || snow <= 0) B.poly([e0, e1, t1, t0], M); else { const q = 0.9 / ue, i0 = [s * ue * (1 - q), ye + t + k * ue * q, a], i1 = [s * ue * (1 - q), ye + t + k * ue * q, b]; B.poly([e0, e1, i1, i0], M); }
    B.poly([[s * ue, ye, b], [s * ue, ye, a], [0, yr, a], [0, yr, b]], S); B.poly([[s * ue, ye, a], [s * ue, ye, b], e1, e0], F); // underside, edge board
    B.poly(s > 0 ? [[ue, ye, vf], [ue, ye + t, vf], [0, yr + t, vf], [0, yr, vf]] : [[-ue, ye, vf], [0, yr, vf], [0, yr + t, vf], [-ue, ye + t, vf]], F, null, [0, 0, 1]); B.poly(s > 0 ? [[ue, ye, vb], [0, yr, vb], [0, yr + t, vb], [ue, ye + t, vb]] : [[-ue, ye, vb], [-ue, ye + t, vb], [0, yr + t, vb], [0, yr, vb]], F, null, [0, 0, -1]);
    if (snow > 0) B.snowPlane(e0, e1, t1, t0, snow, { b: 'free', l: 'free', r: 'free', t: 'join', over: o.lip ?? 0.2, slip }); B.castSlab([[s * ue, ye, b], [s * ue, ye, a], [0, yr, a], [0, yr, b]].reverse(), t + snow * 0.7);
  }
  walkable(B, -ue, ue, vb, vf, (u) => yr + t + snow * 0.93 - Math.abs(u) * k);
  if (o.purlins !== 0) { const n = o.purlins || 5, c = o.beam || beamC; for (const [v, e] of [[d / 2, o.front ?? overG], [-d / 2, o.back ?? overG]]) if (e > 0.35) for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : (i / (n - 1) * 2 - 1) * (w / 2 - 0.1), l = e - 0.1; B.part('beam', u, yr - Math.abs(u) * k - 0.26, v + Math.sign(v) * l / 2, 0, { sx: 0.18, sy: 0.24, sz: l, c, to: 110 }); } }
  if (o.gutters !== false) for (const s of [1, -1]) gutter(B, [s * ue, s > 0 ? vf : vb], [s * ue, s > 0 ? vb : vf], ye + t * 0.75, o.gutterC, o.ice);
  B.ridge = yr + t + snow;
}
/** Gutter with icicles along an edge, a to b left to right seen from outside. */
export function gutter(B, a, b, y, c = 0x7a5a44, ice = 0.6) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L)), f = B.face(a, b), yaw = Math.atan2(f.nu, f.nv); for (let i = 0; i < n; i++) { const p = f.p((i + 0.5) / n * L); B.part('gutter', p[0], y, p[1], yaw, { sx: L / n, c }); } icicles(B, a, b, y - 0.05, ice, 0.09); }
export function icicles(B, a, b, y, k = 0.6, out = 0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L)), f = B.face(a, b), yaw = Math.atan2(f.nu, f.nv), south = Math.cos(B.rot + yaw) * 0.35 + 0.65; let on = B.rnd() < k * south, left = 1 + B.rnd() * 4; for (let i = 0; i < n; i++) { if (--left < 0) { on = B.rnd() < k * south; left = 1 + B.rnd() * (on ? 5 : 3); } if (!on || B.rnd() < 0.12) continue; const p = f.p((i + 0.5) / n * L, out); B.part('icicles' + Math.floor(B.rnd() * 3), p[0], y, p[1], yaw + (B.rnd() < 0.5 ? Math.PI : 0), { sx: L / n, sy: 0.35 + 0.9 * B.rnd() * south, sz: 1 }); } }

const rect = (u0, u1, v0, v1, y) => [[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]];
/** Four slopes between a lower and an upper rectangle [u0, u1, v0, v1]: hipped and mansard roofs. snow 0 = only patches of old snow. */
function slopes0(B, lo, y0, hi, y1, o = {}) {
  const { M = mat.slate, snow = 0, F = mat.fascia, S = mat.soffit, t = 0.22, wall = null } = o, a = rect(...lo, y0), b = rect(...hi, y1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, wT = Math.hypot(b[j][0] - b[i][0], b[j][2] - b[i][2]), P = wT < 0.02 ? [a[i], a[j], b[i]] : [a[i], a[j], b[j], b[i]]; B.poly(P, M); if (snow > 0) B.snowPlane(a[i], a[j], b[j], b[i], snow, { b: 'free', l: 'join', r: 'join', t: 'join', over: 0.18, slip: o.slip || 0 }); if (t > 0) B.wall([a[i][0], a[i][2]], [a[j][0], a[j][2]], y0 - t, y0, F); if (o.gutters !== false && t > 0) gutter(B, [a[i][0], a[i][2]], [a[j][0], a[j][2]], y0 - 0.05, o.gutterC, o.ice ?? 0.5); }
  if (wall && t > 0) { const W = rect(...wall, y0 - t), E = rect(...lo, y0 - t); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.poly([W[i], W[j], E[j], E[i]].reverse(), S, null, [0, -1, 0]); } }
  const A = a.map((p) => [p[0], p[1] - t, p[2]]), K = B.K; K.need(8, 36); { const i = K.n; for (const q of [...A, ...b.map((p) => [p[0], p[1] + snow * 0.7, p[2]])]) K.pos(...B.at(...q)); for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; K.tri(i + q, i + r, i + 4 + r); K.tri(i + q, i + 4 + r, i + 4 + q); } K.tri(i, i + 3, i + 2); K.tri(i, i + 2, i + 1); K.tri(i + 4, i + 5, i + 6); K.tri(i + 4, i + 6, i + 7); }
  const [u0, u1, v0, v1] = lo, [p0, p1, q0, q1] = hi, H = y1 - y0, S4 = [u1 - p1, p0 - u0, v1 - q1, q0 - v0].map((q) => (q > 0.01 ? H / q : 1e6)); walkable(B, u0, u1, v0, v1, (u, v) => y0 + snow * 0.93 + Math.min(H, (u1 - u) * S4[0], (u - u0) * S4[1], (v1 - v) * S4[2], (v - v0) * S4[3]));
}
/** Hipped roof over a rectangle, ridge along the longer side. */
export function hip(B, o) { const { w, d, y, rise, over = 0.7, cu = 0, cv = 0 } = o, a = w / 2 + over, b = d / 2 + over, r = Math.min(a, b) * (o.cut ?? 1); slopes(B, [cu - a, cu + a, cv - b, cv + b], y + 0.02, [cu - a + r, cu + a - r + 1e-3 * (w >= d ? 0 : 1), cv - b + r, cv + b - r + 1e-3 * (w >= d ? 1 : 0)], y + rise, { ...o, wall: [cu - w / 2, cu + w / 2, cv - d / 2, cv + d / 2] }); B.ridge = y + rise + (o.snow || 0); }
/** Flat roof behind a parapet. */
function flat0(B, o) {
  const { u0, u1, v0, v1, y, h = 0.55, t = 0.3, M, cap = mat.granite, snow = 0.5, lip = 0.06 } = o, P = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], I = [[u0 + t, v1 - t], [u1 - t, v1 - t], [u1 - t, v0 + t], [u0 + t, v0 + t]], top = y + h;
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (M) B.wall(P[i], P[j], y, top, M); B.wall(I[j], I[i], y, top, M || cap); }
  const o1 = P.map((p, i) => [p[0] + (i === 1 || i === 2 ? lip : -lip), p[1] + (i < 2 ? lip : -lip)]), n1 = I.map((p, i) => [p[0] + (i === 1 || i === 2 ? -lip : lip), p[1] + (i < 2 ? -lip : lip)]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, a = o1[i], b = o1[j], c = n1[j], e = n1[i]; B.wall(a, b, top, top + 0.09, cap); B.wall(c, e, top, top + 0.09, cap); B.poly([[a[0], top + 0.09, a[1]], [b[0], top + 0.09, b[1]], [c[0], top + 0.09, c[1]], [e[0], top + 0.09, e[1]]], cap, null, [0, 1, 0]); B.poly([[a[0], top, a[1]], [P[i][0], top, P[i][1]], [P[j][0], top, P[j][1]], [b[0], top, b[1]]], cap, null, [0, -1, 0]); }
  const cs = Math.min(0.22, snow * 0.5); for (const [a, b, c, e] of [[u0 - lip, u1 + lip, v1 - t, v1 + lip], [u0 - lip, u1 + lip, v0 - lip, v0 + t], [u0 - lip, u0 + t, v0 + t, v1 - t], [u1 - t, u1 + lip, v0 + t, v1 - t]]) B.snowPlane([a, top + 0.09, e], [b, top + 0.09, e], [b, top + 0.09, c], [a, top + 0.09, c], cs, { b: 'free', t: 'free', l: b - a > e - c ? 'free' : 'join', r: b - a > e - c ? 'free' : 'join', over: 0.02, step: 3.2 });
  if (snow > 0) { const g = (q) => Math.max(2.4, q / 7); B.snowPlane([u0 + t, y, v1 - t], [u1 - t, y, v1 - t], [u1 - t, y, v0 + t], [u0 + t, y, v0 + t], Math.min(snow, h + 0.05), { b: 'join', t: 'join', l: 'join', r: 'join', step: g(Math.max(u1 - u0, v1 - v0)) }); } else B.poly([[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]], cap, null, [0, 1, 0]);
  walkable(B, u0, u1, v0, v1, (u, v) => (u < u0 + t || u > u1 - t || v < v0 + t || v > v1 - t ? top + 0.09 + cs * 0.8 : y + Math.min(snow, h + 0.05) * 0.93)); B.ridge = top + 0.2;
}
/** Chimney with a stone lid on little feet. y0: where it leaves the roof, h: height above that. */
export function chimney(B, u, v, y0, h, o = {}) {
  const w = o.w || 0.8, d = o.d || 0.65, M = o.M || m(TX.ROUGH, 0xe9e2d4), t = y0 + h; B.box(u - w / 2, u + w / 2, y0 - 1.6, t, v - d / 2, v + d / 2, M, { no: 'd' }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(u + a * (w / 2 - 0.09) - 0.07, u + a * (w / 2 - 0.09) + 0.07, t, t + 0.24, v + b * (d / 2 - 0.09) - 0.07, v + b * (d / 2 - 0.09) + 0.07, M, { no: 'td' }); B.box(u - w / 2 - 0.1, u + w / 2 + 0.1, t + 0.24, t + 0.31, v - d / 2 - 0.1, v + d / 2 + 0.1, mat.granite); B.cap(u - w / 2 - 0.09, u + w / 2 + 0.09, v - d / 2 - 0.09, v + d / 2 + 0.09, t + 0.31, 0.3); B.castBox(u - w / 2, u + w / 2, y0 - 1, t + 0.5, v - d / 2, v + d / 2); if (o.smoke !== false && B.rnd() < (o.smoke || 0.4)) { const p = B.at(u, t + 0.35, v); B.sink.smoke(p, w); }
  B.solid(u - w / 2, u + w / 2, y0 - 1, t + 0.4, v - d / 2, v + d / 2);
}

// ---- walls with holes ------------------------------------------------------------------------------------------------------
/** Wall along a face with rectangular holes [{ s, y, w, h }] (middles). */
export function cutWall(B, f, y0, y1, holes, M) {
  holes = holes.filter((h) => h.y + h.h / 2 > y0 && h.y - h.h / 2 < y1).map((h) => { const a = Math.max(y0, h.y - h.h / 2), b = Math.min(y1, h.y + h.h / 2); return { s: h.s, w: h.w, y: (a + b) / 2, h: b - a }; }); const X = [0, f.L]; for (const h of holes) X.push(clamp(h.s - h.w / 2, 0, f.L), clamp(h.s + h.w / 2, 0, f.L)); X.sort((a, b) => a - b); for (let i = 0; i < X.length - 1; i++) { const a = X[i], b = X[i + 1]; if (b - a < 1e-3) continue; const mid = (a + b) / 2, H = holes.filter((h) => Math.abs(h.s - mid) < h.w / 2).sort((p, q) => p.y - q.y); let y = y0; const put = (p, q) => { if (q - p > 1e-3) B.wall(f.p(a), f.p(b), p, q, M, f.s0 + a); }; for (const h of H) { put(y, h.y - h.h / 2); y = Math.max(y, h.y + h.h / 2); } put(y, y1); }
}
export const box3 = (B, f, s0, s1, y0, y1, o0, o1, M, no) => { const a = f.p(s0, o0), b = f.p(s1, o0), c = f.p(s1, o1), d = f.p(s0, o1); if (!no?.includes('f')) B.wall(d, c, y0, y1, M, f.s0 + s0); if (!no?.includes('l')) B.wall(c, b, y0, y1, M); if (!no?.includes('r')) B.wall(a, d, y0, y1, M); if (!no?.includes('t')) B.poly([[d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], M, null, [0, 1, 0]); if (!no?.includes('d')) B.poly([[a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y0, c[1]], [d[0], y0, d[1]]], M, null, [0, -1, 0]); if (no?.includes('B')) B.wall(b, a, y0, y1, M); };
/** Bar or ledge lying on a face from s0 to s1, sticking out from o0 to o1. */
export const ledge = (B, f, s0, s1, y0, y1, out, M, inn = 0) => box3(B, f, s0, s1, y0, y1, inn, out, M);
/** Inner sides of a hole, from the wall's outside down to depth t. */
export function reveal(B, f, h, t, M, sill = M) { const a = h.s - h.w / 2, b = h.s + h.w / 2, y0 = h.y - h.h / 2, y1 = h.y + h.h / 2; B.wall(f.p(a, 0), f.p(a, -t), y0, y1, M); B.wall(f.p(b, -t), f.p(b, 0), y0, y1, M); const p = [f.p(a, 0), f.p(b, 0), f.p(b, -t), f.p(a, -t)]; B.poly(p.map((q) => [q[0], y0, q[1]]), sill, null, [0, 1, 0]); B.poly([...p].reverse().map((q) => [q[0], y1, q[1]]), M, null, [0, -1, 0]); }
/** Window frame with bars and real glass inside a hole. at = depth of the glass behind the wall face. */
export function glazing(B, f, h, at, FM, cols = 2, rows = 1, bw = 0.055) {
  const a = h.s - h.w / 2, b = h.s + h.w / 2, y0 = h.y - h.h / 2, y1 = h.y + h.h / 2, fw = 0.07, d0 = -at - 0.03, d1 = -at + 0.03, bar = (s0, s1, p, q) => box3(B, f, s0, s1, p, q, d0, d1, FM, 'B'); bar(a, a + fw, y0, y1); bar(b - fw, b, y0, y1); bar(a + fw, b - fw, y0, y0 + fw); bar(a + fw, b - fw, y1 - fw, y1); for (let i = 1; i < cols; i++) { const s = a + h.w * i / cols; bar(s - bw / 2, s + bw / 2, y0 + fw, y1 - fw); } for (let i = 1; i < rows; i++) { const y = y0 + h.h * i / rows; bar(a + fw, b - fw, y - bw / 2, y + bw / 2); } B.glass(f, a + fw, b - fw, y0 + fw, y1 - fw, -at);
}

/**
 * Cuts the doors and windows of the rooms in this house. faces: { front, back, left, right } from B.face, wall() draws each with its holes.
 * o: { wall: m, rev: m, frame: m, style(kind) }
 */
export function roomHoles(B, plan, side, f, o = {}) {
  const holes = [], FM = o.frame || m(TX.PAINT, 0x5a3a26), RM = o.rev || o.wall, at = (q) => (side === 'front' ? plan.u + q.at : side === 'back' ? plan.u + q.at : plan.v + q.at), t = side === 'front' ? f.a[1] - (plan.v + plan.d / 2) : side === 'back' ? plan.v - plan.d / 2 - f.a[1] : side === 'left' ? f.a[0] - (plan.u + plan.w / 2) : plan.u - plan.w / 2 - f.a[0], sOf = (q) => (side === 'front' ? at(q) - f.a[0] : side === 'back' ? f.a[0] - at(q) : side === 'left' ? f.a[1] - at(q) : at(q) - f.a[1]); if (t > 3) return holes; const inside = (h) => h.s - h.w / 2 > 0 && h.s + h.w / 2 < f.L;
  const shop = plan.kind === 'shop';
  for (const w of plan.windows) if (w.side === side) { const h = { s: sOf(w), y: plan.floor + w.sill + w.h / 2, w: w.w, h: w.h }; if (!inside(h)) continue; holes.push(h); reveal(B, f, h, t, RM, o.sill || mat.granite); glazing(B, f, h, shop ? 0.1 : Math.min(0.2, t * 0.5), FM, w.w > 2.2 ? (shop ? 2 : 3) : shop ? 1 : 2, shop ? 1 : w.h > 2.4 ? 3 : 2, shop ? 0.04 : 0.05); B.plug(f, h.s, h.y, h.w, h.h, { style: shop ? WS.SHOP : w.h > 2.4 ? WS.GRAND : WS.CASEMENT, depth: 0.14, fc: o.fc ?? 0x5a3a26, room: shop ? (o.goods ?? RK.STORE) : o.room ?? RK.DINE, wall: o.wall, lit: 1 }, { on: 1 }); if (shop || o.lampAt) { const p = f.p(h.s, 1.1); B.lamp(p[0], h.y, p[1], 0xffcf90, shop ? 0.55 : 0.3, 4.5); } }
  for (const d of plan.doors) if (d.side === side && !d.closed && d.kind !== 'lift' && d.kind !== 'stairs') { const h = { s: sOf(d), y: plan.floor + d.h / 2, w: d.w, h: d.h, door: d }; if (!inside(h)) continue; holes.push(h); { const p = f.p(h.s, 0); B.frame(p[0], 0, p[1], Math.atan2(f.nu, f.nv), () => B.sink.platform(B, 0, -t / 2, d.w + 0.1, t + 0.3, plan.floor, d.kind === 'gate' ? SURF.ROCK : SURF.WOOD)); } // the floor inside the thickness of the wall
    reveal(B, f, h, t, RM, mat.granite); box3(B, f, h.s - h.w / 2 - 0.12, h.s - h.w / 2, plan.floor, plan.floor + d.h + 0.12, -0.02, 0.05, o.trim || FM); box3(B, f, h.s + h.w / 2, h.s + h.w / 2 + 0.12, plan.floor, plan.floor + d.h + 0.12, -0.02, 0.05, o.trim || FM); box3(B, f, h.s - h.w / 2, h.s + h.w / 2, plan.floor + d.h, plan.floor + d.h + 0.12, -0.02, 0.05, o.trim || FM); B.plug(f, h.s, h.y, h.w, h.h, { style: d.kind === 'glass' ? WS.DOOR : d.kind === 'gate' ? WS.GARAGE : WS.DOOR, depth: Math.min(0.2, t * 0.6), fc: d.kind === 'gate' ? 0x7a8a8c : o.dc ?? 0x5a3a26, room: RK.DARK, wall: o.wall }); if (o.steps !== false) { const p = f.p(h.s, 0); steps(B, p[0], p[1], Math.atan2(f.nu, f.nv), d.w + (d.w > 3 ? 0.4 : 0.9), plan.floor, { M: o.stepM }); } }
  return holes;
}

// ---- steps, decks, railings -----------------------------------------------------------------------------------------------
/** Stairs from the ground up to height y in front of a wall point, looking out along yaw. Returns the length used. */
export function steps(B, u, v, yaw, w, y, o = {}) {
  const su = Math.sin(yaw), sv = Math.cos(yaw), run = 0.31, land = o.land ?? 0.5, M = o.M || mat.granite; let n = 0; for (let k = 0; k < 14; k++) { const g = B.ground(u + su * (land + (k + 0.5) * run), v + sv * (land + (k + 0.5) * run)); n = k; if (y - (k + 1) * 0.17 <= g - 0.02) break; } const g0 = B.ground(u + su * land, v + sv * land); if (y - g0 < 0.05) return 0;
  B.frame(u, 0, v, yaw, () => {
    B.box(-w / 2, w / 2, Math.min(-1.2, g0 - 0.6), y, 0, land, M, { no: 'bd' }); for (let k = 0; k < n; k++) { const z = land + k * run, h = y - (k + 1) * 0.17; B.box(-w / 2, w / 2, h - 1.2, h, z, z + run, M, { no: 'bd' }); } const sink = B.sink, yb = y - n * 0.17; sink.platform(B, 0, land / 2 + 0.02, w, land + 0.1, y, o.surface ?? SURF.ROCK); if (n) sink.ramp(B, [0, y, land], [0, yb, land + n * run], w, o.surface ?? SURF.ROCK);
    if (n > 3 || o.rail) for (const s of [-1, 1]) { const L = Math.hypot(n * run, n * 0.17); if (L < 0.4) continue; B.part('handrail', s * (w / 2 - 0.06), y, land, 0, { tilt: Math.atan2(n * 0.17, n * run), sz: L, c: C.iron }); for (const k of [0, n]) B.part('post', s * (w / 2 - 0.06), y - k * 0.17 - 0.02, land + k * run, 0, { sx: 0.3, sz: 0.3, c: C.iron, sy: 0.96 }); }
  }); return land + n * run;
}
/** Railing from a to b ([u, v]), foot at height y, out of 1 m pieces. gaps: [[from, to]] along the line in metres */
export function railing(B, a, b, y, part = 'rail', c = C.iron, o = {}) { const f = B.face(a, b), n = Math.max(1, Math.round(f.L / (o.step || 1))), yaw = Math.atan2(f.nu, f.nv), l = f.L / n; let run = null; const wall = (s0, s1) => { const p = f.p((s0 + s1) / 2), q = (s1 - s0) / 2; B.frame(p[0], 0, p[1], yaw, () => B.solid(-q, q, y - 0.1, y + 1.0, -0.05, 0.05, { thin: true })); }; for (let i = 0; i < n; i++) { const s = (i + 0.5) * l; if (o.gaps?.some(([p, q]) => s > p && s < q)) { if (run !== null && o.solid !== false) wall(run, i * l); run = null; continue; } if (run === null) run = i * l; const p = f.p(s); B.part(part, p[0], y, p[1], yaw, { sx: l, sy: o.sy || 1, c, to: o.to }); } if (run !== null && o.solid !== false) wall(run, f.L); }
/** Balcony on a face: slab, brackets, railing. */
export function balcony(B, f, s, y, w, d, o = {}) {
  const M = o.M || mat.granite, t = o.t || 0.16; box3(B, f, s - w / 2, s + w / 2, y - t, y, 0, d, M); if (o.brackets !== 0) { const n = o.brackets || Math.max(2, Math.round(w / 1.6)); for (let i = 0; i < n; i++) { const p = s - w / 2 + 0.2 + (w - 0.4) * (n === 1 ? 0.5 : i / (n - 1)), a = f.p(p - 0.07, 0), b = f.p(p + 0.07, 0), q = f.p(p - 0.07, d * 0.72), r = f.p(p + 0.07, d * 0.72), BM = o.BM || M; B.poly([[a[0], y - t - 0.42, a[1]], [b[0], y - t - 0.42, b[1]], [r[0], y - t - 0.06, r[1]], [q[0], y - t - 0.06, q[1]]], BM); B.poly([[r[0], y - t - 0.06, r[1]], [b[0], y - t - 0.42, b[1]], [b[0], y - t, b[1]], [r[0], y - t, r[1]]], BM); B.poly([[a[0], y - t - 0.42, a[1]], [q[0], y - t - 0.06, q[1]], [q[0], y - t, q[1]], [a[0], y - t, a[1]]], BM); } }
  const a = f.p(s - w / 2 + 0.04, d - 0.05), b = f.p(s + w / 2 - 0.04, d - 0.05), a0 = f.p(s - w / 2 + 0.04, 0.02), b0 = f.p(s + w / 2 - 0.04, 0.02), R = o.rail || 'rail', c = o.c ?? C.iron, sn = o.snow ?? 0.14; railing(B, a, b, y, R, c, { solid: false }); railing(B, b, b0, y, R, c, { solid: false }); railing(B, a0, a, y, R, c, { solid: false });
  const keep = B._main; B._main = o.solid !== false; if (sn > 0) { const p = [f.p(s - w / 2 + 0.1, d - 0.12), f.p(s + w / 2 - 0.1, d - 0.12), f.p(s + w / 2 - 0.1, 0.02), f.p(s - w / 2 + 0.1, 0.02)]; B.snowPlane([p[0][0], y, p[0][1]], [p[1][0], y, p[1][1]], [p[2][0], y, p[2][1]], [p[3][0], y, p[3][1]], sn, { b: 'join', l: 'join', r: 'join', t: 'join', step: 3 }); } B._main = keep;
  if (o.solid !== false) { const p = f.p(s, d / 2); B.frame(p[0], 0, p[1], Math.atan2(f.nu, f.nv), () => { B.solid(-w / 2, w / 2, y - t, y, -d / 2, d / 2); B.solid(-w / 2, w / 2, y, y + 1, d / 2 - 0.08, d / 2, { thin: true }); B.sink.platform(B, 0, 0, w, d, y + sn * 0.8, SURF.SNOW); }); }
  { const p = f.p(s, d / 2); B.frame(p[0], 0, p[1], Math.atan2(f.nu, f.nv), () => B.castBox(-w / 2, w / 2, y - t, y + 0.25, -d / 2 - 0.05, d / 2)); }
}
/** Awning: sloping cloth with a hanging front. */
export function awning(B, f, s, y, w, out, drop, M, val = 0.22) { const a = f.p(s - w / 2, 0.02), b = f.p(s + w / 2, 0.02), c = f.p(s + w / 2, out), d = f.p(s - w / 2, out), y1 = y - drop, L = Math.hypot(out, drop), P = [[d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y, b[1]], [a[0], y, a[1]]], uv = [[0, 0], [w, 0], [w, L], [0, L]]; B.poly(P, M, uv); B.poly([P[3], P[2], P[1], P[0]].map((p) => [p[0], p[1] - 0.015, p[2]]), M, [uv[3], uv[2], uv[1], uv[0]]); const n = Math.max(2, Math.round(w / 0.34)); for (let i = 0; i < n; i++) { const p = f.p(s - w / 2 + i / n * w, out), q = f.p(s - w / 2 + (i + 1) / n * w, out), r = f.p(s - w / 2 + (i + 0.5) / n * w, out), u0 = i / n * w, u1 = (i + 1) / n * w, um = (u0 + u1) / 2, F = [[p[0], y1, p[1]], [p[0], y1 - val * 0.7, p[1]], [r[0], y1 - val, r[1]], [q[0], y1 - val * 0.7, q[1]], [q[0], y1, q[1]]], T = [[u0, 0], [u0, -val], [um, -val], [u1, -val], [u1, 0]]; B.poly(F, M, T, [f.nu, 0, f.nv]); B.poly([...F].reverse(), M, [...T].reverse(), [-f.nu, 0, -f.nv]); } if (B.rnd() < 0.8) main(() => B.snowPlane([d[0], y1 + 0.01, d[1]], [c[0], y1 + 0.01, c[1]], [b[0], y + 0.01, b[1]], [a[0], y + 0.01, a[1]], 0.07 + 0.09 * B.rnd(), { b: 'free', l: 'free', r: 'free', t: 'join', over: 0.02, slip: 0.25, step: 2 }))(B); }
/** Free-standing letters on a face: middle s, foot y, letter height h. light: colour they glow in, c: colour of the letters. */
export function letters(B, f, s, y, h, name, c, light = 0xffe2b0, o = {}) { const S = SIGN[name]; if (!S) { console.warn('no sign', name); return 0; } const p = f.p(s, o.out ?? 0.08), w = h * S.w / S.h * (o.wide || 1); B.part('letters', p[0], y, p[1], Math.atan2(f.nu, f.nv), { sx: w, sy: h, sz: 1, c: light, d: c, sign: S.code, to: Math.min(900, 160 + h * 380) }); return w; }
export function board(B, f, s, y, w, h, name, c, d, o = {}) { const S = SIGN[name]; if (!S) { console.warn('no sign', name); return; } const p = f.p(s, o.out ?? 0); B.part('board', p[0], y, p[1], Math.atan2(f.nu, f.nv), { sx: w, sy: h, sz: 1, c, d, sign: S.code, roll: o.roll || 0 }); }
/** Hanging sign on an arm. */
export function hangSign(B, f, s, y, kind, c, d) { const S = SIGN['round-' + kind] || SIGN['round-gifts'], p = f.p(s, 0); B.part('signarm', p[0], y, p[1], Math.atan2(f.nu, f.nv), { c, d, sign: S.code }); }
/** Timber deck with a skirt, walkable. Rectangle in house coordinates, top at y. rail: list of [side, gaps], sides f b l r. */
export function deck(B, u0, u1, v0, v1, y, o = {}) {
  const M = o.M || mat.deck, E = o.E || m(TX.WOOD, 0x6a4c34), g = Math.min(B.ground(u0, v1), B.ground(u1, v1), B.ground((u0 + u1) / 2, v1), B.ground(u0, v0), B.ground(u1, v0)) - 0.6; B.poly([[u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0]], M, null, [0, 1, 0]); const S = o.skirt || m(TX.BOARD, 0x5a4230), P = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]; for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; if (i === 2 && o.back !== true) continue; B.wall(a, b, y - 0.22, y, E); B.wall(a, b, Math.min(g, y - 0.3), y - 0.22, S); } B.castBox(u0, u1, y - 0.5, y - 0.02, v0, v1); B.sink.platform(B, (u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0, y, o.surface ?? SURF.WOOD); const side = { f: [P[0], P[1]], l: [P[1], P[2]], b: [P[2], P[3]], r: [P[3], P[0]] }; for (const [k, gaps] of o.rails || []) railing(B, ...side[k], y, o.rail || 'terrace', o.c ?? 0x8a6a4a, { gaps });
}

/**
 * Collision of a massive house with rooms in it: everything is solid except the room boxes and the doorways that lead out of them.
 * box: [u0, u1, v0, v1] of the walls, from y0 to H. extra: more empty boxes [u0, u1, v0, v1, y0, y1].
 */
export function solidRooms(B, box, y0, H, plans, extra = []) {
  const [a0, a1, b0, b1] = box, open = [...extra]; for (const p of plans) { const U0 = p.u - p.w / 2, U1 = p.u + p.w / 2, V0 = p.v - p.d / 2, V1 = p.v + p.d / 2; open.push([U0, U1, V0, V1, p.floor - 0.12, p.floor + p.h]); for (const d of p.doors) { if (d.closed || d.kind === 'lift' || d.kind === 'stairs') continue; const y = [p.floor - 0.12, p.floor + d.h], h = d.w / 2; if (d.side === 'front') open.push([p.u + d.at - h, p.u + d.at + h, V1 - 0.01, b1 + 0.01, ...y]); else if (d.side === 'back') open.push([p.u + d.at - h, p.u + d.at + h, b0 - 0.01, V0 + 0.01, ...y]); else if (d.side === 'left') open.push([U1 - 0.01, a1 + 0.01, p.v + d.at - h, p.v + d.at + h, ...y]); else open.push([a0 - 0.01, U0 + 0.01, p.v + d.at - h, p.v + d.at + h, ...y]); } }
  const cut = (a, b, i, j) => [...new Set([a, b, ...open.flatMap((o) => [o[i], o[j]])].map((q) => clamp(q, a, b)))].sort((p, q) => p - q), Us = cut(a0, a1, 0, 1), Vs = cut(b0, b1, 2, 3); const spans = (u, v) => { const L = open.filter((o) => u > o[0] && u < o[1] && v > o[2] && v < o[3]).map((o) => [o[4], o[5]]).sort((p, q) => p[0] - q[0]), out = []; let y = y0; for (const [p, q] of L) { if (p > y + 0.05) out.push([y, p]); y = Math.max(y, q); } if (H > y + 0.05) out.push([y, H]); return out; };
  // equal neighbours melt into one box, first along u, then along v
  const rows = []; for (let j = 0; j < Vs.length - 1; j++) { if (Vs[j + 1] - Vs[j] < 0.02) continue; const row = []; for (let i = 0; i < Us.length - 1; i++) { if (Us[i + 1] - Us[i] < 0.02) continue; const sp = spans((Us[i] + Us[i + 1]) / 2, (Vs[j] + Vs[j + 1]) / 2), k = JSON.stringify(sp), last = row[row.length - 1]; if (last && last.k === k) last.u1 = Us[i + 1]; else row.push({ u0: Us[i], u1: Us[i + 1], k, sp }); } const id = JSON.stringify(row.map((r) => [r.u0, r.u1, r.k])), prev = rows[rows.length - 1]; if (prev && prev.id === id) prev.v1 = Vs[j + 1]; else rows.push({ id, row, v0: Vs[j], v1: Vs[j + 1] }); }
  let n = 0; for (const r of rows) for (const c of r.row) for (const [p, q] of c.sp) { B.solid(c.u0, c.u1, p, q, r.v0, r.v1, { tag: 'house' }); n++; } return n;
}

// ---- battlements, pointed roofs, stepped gables ------------------------------------------------------------------------------
/** Battlements around a rectangle, top of the wall at y. */
export function crenels(B, u0, u1, v0, v1, y, o = {}) {
  const { M, t = 0.45, h = 0.85, mh = 0.9, mw = 0.95, snow = 0.24 } = o, P = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]; for (let i = 0; i < 4; i++) { const f = B.face(P[i], P[(i + 1) % 4]), n = Math.max(2, Math.round(f.L / (mw * 1.95))), p = f.L / n, yaw = Math.atan2(f.nu, f.nv); box3(B, f, 0, f.L, y, y + h, -t, 0, M, 'dB'); for (let k = 0; k < n; k++) { const s = (k + 0.5) * p; box3(B, f, s - mw / 2, s + mw / 2, y + h, y + h + mh, -t, 0.03, M, 'dB'); if (snow > 0) { const q = f.p(s, -t / 2); B.frame(q[0], 0, q[1], yaw, () => B.cap(-mw / 2 - 0.03, mw / 2 + 0.03, -t / 2 - 0.03, t / 2 + 0.05, y + h + mh, snow)); } } }
  B.castBox(u0, u1, y - 0.2, y + h + mh * 0.5, v0, v1);
}
/** Pointed roof over a circle or polygon, with a gilded ball on top. */
export function cone(B, u, v, r, y, h, n, M, o = {}) { const P = B.ngon(u, v, r + (o.over ?? 0.35), n, o.a0 ?? Math.PI / n); B.prism(P, y, y + h, M, { round: n > 8, r1: 0, cu: u, cv: v }); B.poly([...P].reverse().map((q) => [q[0], y, q[1]]), mat.darkSoffit, null, [0, -1, 0]); B.castPrism(P, y, y + h, 0.02, u, v); if (o.top !== 0) B.part(o.top || 'vane', u, y + h - 0.12, v, 0, { s: o.ts || 1 }); }
/** Gable wall standing up from a face, outline [[half width, height], ...] from bottom to top, with thickness and coping. */
export function shapeGable(B, f, s, y, prof, M, o = {}) {
  const t = o.t || 0.45, C2 = o.cap || mat.granite, at = (k, h, out) => { const p = f.p(s + k, out); return [p[0], y + h, p[1]]; }; for (let i = 0; i < prof.length - 1; i++) { const [a, h0] = prof[i], [b, h1] = prof[i + 1]; if (h1 - h0 > 1e-3) { const F = b > 0.01 ? [at(-a, h0, 0), at(a, h0, 0), at(b, h1, 0), at(-b, h1, 0)] : [at(-a, h0, 0), at(a, h0, 0), at(0, h1, 0)], K = b > 0.01 ? [at(a, h0, -t), at(-a, h0, -t), at(-b, h1, -t), at(b, h1, -t)] : [at(a, h0, -t), at(-a, h0, -t), at(0, h1, -t)]; B.poly(F, M, F.map((p, k) => [f.s0 + s + (k === 0 ? -a : k === 1 ? a : k === 2 ? b : -b), p[1]])); B.poly(K, M); }
    const e = 0.07; B.poly([at(a, h0, e), at(a, h0, -t - e), at(b, h1, -t - e), at(b, h1, e)], C2); B.poly([at(-a, h0, -t - e), at(-a, h0, e), at(-b, h1, e), at(-b, h1, -t - e)], C2); if (o.snow !== 0 && Math.abs(a - b) > 0.25) for (const q of [1, -1]) { const A = at(q * a, h0, 0), D = at(q * b, h1, 0), n = [f.nu, f.nv]; const P = (z, out) => [z[0] + n[0] * out, z[1] + 0.01, z[2] + n[1] * out]; if (q > 0) B.snowPlane(P(A, 0.05), P(A, -t - 0.05), P(D, -t - 0.05), P(D, 0.05), 0.2, { b: 'free', l: 'free', r: 'free', t: 'free', over: 0.03, step: 2 }); else B.snowPlane(P(A, -t - 0.05), P(A, 0.05), P(D, 0.05), P(D, -t - 0.05), 0.2, { b: 'free', l: 'free', r: 'free', t: 'free', over: 0.03, step: 2 }); } }
  const top = prof[prof.length - 1][1], wide = prof[0][0]; { const a = at(-wide, 0, 0), b = at(wide, 0, 0), c = at(0, top, 0); B.castSlab([[a[0], a[1], a[2]], [b[0], b[1], b[2]], [c[0], c[1], c[2]]].map((q) => [q[0] - f.nu * t, q[1], q[2] - f.nv * t]), 0.3); }
}

// ---- furniture outside --------------------------------------------------------------------------------------------------------
/** One seat for the lists of the town and of a terrace T = { seats, tables, stand, bar }. y = height of the floor, h = seat height. */
export function seatAt(B, T, u, v, yaw, y, kind, h = 0.45) { const p = B.at(u, y, v), s = { x: p[0], y: p[1], z: p[2], rot: B.rot + yaw, kind, h }; B.sink.town.benches.push(s); T?.seats.push(s); }
export function tableAt(B, T, u, v, y) { const p = B.at(u, y, v), s = { x: p[0], y: p[1], z: p[2] }; B.sink.town.tables.push(s); T?.tables.push(s); }
export function standAt(B, T, u, v, yaw, y) { const p = B.at(u, y, v); T?.stand.push({ x: p[0], y: p[1], z: p[2], rot: B.rot + yaw }); }
export const newTerrace = (B, id) => (B.sink.terraces[id] = { seats: [], tables: [], stand: [], bar: null });
export function rackAt(B, u, v, yaw, y, n = 8, skis = 6) { B.part('skirack', u, y, v, yaw); const p = B.at(u, y, v); B.sink.rack(p[0], p[1], p[2], B.rot + yaw, n); B.frame(u, 0, v, yaw, () => { B.solid(-1.25, 1.25, y, y + 1.05, -0.12, 0.12, { thin: true }); for (let i = 0; i < skis; i++) B.part('skis', -1.05 + i * 0.42 + B.rnd() * 0.1, y, (i % 2 ? 0.2 : -0.2), i % 2 ? Math.PI : 0, { c: [0xc22f26, 0x1f4f86, 0xe8b020, 0x20262c, 0xe9e9e4, 0x3a7a4a][Math.floor(B.rnd() * 6)] }); }); }
/** Long table with two benches (length along u). */
export function beerTable(B, T, u, v, y, yaw = 0, o = {}) { B.frame(u, 0, v, yaw, () => { B.part('beertable', 0, y, 0, 0); tableAt(B, T, 0, 0, y); if (B.rnd() < (o.set ?? 0.7)) B.part('setting', (B.rnd() - 0.5) * 1.1, y + 0.77, 0, B.rnd() * 3); B.solid(-1.1, 1.1, y, y + 0.77, -0.35, 0.35, { thin: true, tag: 'table' }); for (const s of [-1, 1]) { B.part('beerbench', 0, y, s * 0.72, 0); B.solid(-1.1, 1.1, y, y + 0.45, s * 0.72 - 0.13, s * 0.72 + 0.13, { thin: true, tag: 'table' }); for (const q of [-0.6, 0.6]) seatAt(B, T, q, s * 0.72, s > 0 ? Math.PI : 0, y, 'bench', 0.45); } }); }
/** Small table with chairs and sheepskins. */
export function cafeTable(B, T, u, v, y, yaw = 0, o = {}) { const n = o.n || 3, c = o.c ?? 0x7a5236; B.part('table', u, y, v, yaw, { c }); tableAt(B, T, u, v, y); if (B.rnd() < (o.set ?? 0.7)) B.part('setting', u, y + 0.76, v, B.rnd() * 3); B.solid(u - 0.42, u + 0.42, y, y + 0.76, v - 0.42, v + 0.42, { thin: true, tag: 'table' }); for (let i = 0; i < n; i++) { const a = yaw + (o.a0 || 0) + i / n * Math.PI * 2, x = u + Math.sin(a) * 0.72, z = v + Math.cos(a) * 0.72; B.part('chair', x, y, z, a + Math.PI, { c }); if (o.fur) B.part('fur', x, y, z, a + Math.PI); seatAt(B, T, x, z, a + Math.PI, y, 'chair', 0.45); } }
export function deckChair(B, T, u, v, y, yaw, c = 0xc8362a, d = 0xf0ead8) { B.part('deckchair', u, y, v, yaw, { c, d }); seatAt(B, T, u, v, yaw, y, 'deck', 0.32); }
export function benchAt(B, T, u, v, y, yaw) { B.part('bench', u, y, v, yaw); B.frame(u, 0, v, yaw, () => { B.solid(-0.9, 0.9, y, y + 0.48, 0.02, 0.46, { thin: true, tag: 'table' }); for (const q of [-0.45, 0.45]) seatAt(B, T, q, 0.24, 0, y, 'bench', 0.48); }); }
/** String of warm bulbs between two points [u, y, v], hanging through a little. */
export function fairyLine(B, a, b, sag = 0.35) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.round(L)), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]); let p = a; for (let i = 1; i <= n; i++) { const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], l = L / n; B.part('fairy', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, yaw, { sx: l, roll: Math.atan2(q[1] - p[1], l) }); p = q; } }
