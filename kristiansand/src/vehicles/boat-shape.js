// Shaping tools for boats, two wheels and the helicopter: surfaces between curves, planked and moulded hulls, outboards, cushions.
// Frame of a boat: left = +x, front = +z, y = 0 is the water line at rest. Imports nothing that leads back to kinds.js.
import { Surf, box, ball, lathe, tube, curve } from './sculpt.js';

/** Place of a picture in the atlas of decals.js. Loaded on the side because decals.js needs kinds.js. */
let atlas = null; import('./decals.js').then((m) => { atlas = m.at; }).catch(() => {});
export const at = (name, u, v) => { try { return atlas ? atlas(name, u, v) : null; } catch { return null; } };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Turns the triangles so that they agree with their normals. */
export function fix(S) { const P = S.p, N = S.n, T = S.t; for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const t = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = t; } } return S; }
/** Skin over rows of points. hint: roughly where it faces, a vector or a function of the place. angle: turns sharper than this stay sharp. */
export function ribs(rows, hint = [0, 1, 0], angle = 0.6) {
  const S = new Surf(), m = rows[0].length; rows.forEach((r, i) => r.forEach((p, j) => S.vert(p[0], p[1], p[2], 0, 1, 0, 1, i / (rows.length - 1), j / (m - 1)))); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m - 1; j++) { const k = i * m + j; S.quad(k, k + m, k + m + 1, k + 1); }
  const R = S.renormal(angle); let s = 0; for (let i = 0; i < R.t.length; i += 3) { const [a, b, c] = [R.t[i] * 3, R.t[i + 1] * 3, R.t[i + 2] * 3], P = R.p, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], h = typeof hint === 'function' ? hint(P[a], P[a + 1], P[a + 2]) : hint; s += (uy * vz - uz * vy) * h[0] + (uz * vx - ux * vz) * h[1] + (ux * vy - uy * vx) * h[2]; }
  return s < 0 ? R.flip() : R;
}
/** Surface between two curves with k steps. bulge(t) pushes the middle out sideways. */
export const between = (A, B, k = 1, hint, o = {}) => ribs(A.map((a, i) => { const r = []; for (let j = 0; j <= k; j++) { const t = j / k, p = mix(a, B[i], t); if (o.bulge) { const w = o.bulge * 4 * t * (1 - t) * Math.min(1, (a[0] + B[i][0]) * 2); p[0] += w; } r.push(p); } return r; }), hint, o.angle);
/** Flat face with a soft outline around its middle. */
export function fan(P, n) { const S = new Surf(); let x = 0, y = 0, z = 0; for (const p of P) { x += p[0] / P.length; y += p[1] / P.length; z += p[2] / P.length; } const c = S.vert(x, y, z, ...n), id = P.map((p) => S.vert(...p, ...n)); for (let i = 0; i < id.length; i++) S.tri(c, id[i], id[(i + 1) % id.length]); return fix(S); }
export const two = (S) => S.clone().append(S.clone().flip());

/**
 * Hull from stations, stern to bow: { sheer: [[x, y, z], ...], chine: [...], keel: [...] }, all lists equally long.
 * rails(n) gives the three curves; the rest cuts them and answers questions about the shape.
 */
export class Hull {
  constructor(o) { Object.assign(this, o); this._c = new Map(); }
  rail(name, n) { const k = name + n; let r = this._c.get(k); if (!r) { r = curve(this[name], n); for (const p of r) p[0] = Math.max(0, p[0]); this._c.set(k, r); } return r; }
  /** Point of a curve at a z. */
  on(name, z) { const r = this.rail(name, 8); if (z <= r[0][2]) return r[0].slice(); for (let i = 1; i < r.length; i++) if (r[i][2] >= z) { const a = r[i - 1], b = r[i]; return mix(a, b, (z - a[2]) / (b[2] - a[2] || 1)); } return r[r.length - 1].slice(); }
  /** The sheer line between two places, moved in by `inn` and up by `up`. */
  edge(z0, z1, n, inn = 0, up = 0) { const out = []; for (let i = 0; i <= n; i++) { const p = this.on('sheer', z0 + (z1 - z0) * i / n); out.push([Math.max(0, p[0] - inn), p[1] + up, p[2]]); } return out; }
  /**
   * Bottom, sides, stripe and transom. o: n steps per station, bottom colour, side material, stripe { y0, y1, color }, planks n (clinker), rail radius and colour.
   */
  skin(b, o) {
    const n = o.n, K = this.rail('keel', n), C = this.rail('chine', n), S = this.rail('sheer', n), out = (x, y) => [1, y < 0.1 ? -0.6 : 0.1, 0], side = o.side || { mat: 'paint' }, low = { mat: 'matte', color: o.bottom ?? 0x5a2622, ao: 0.8 };
    b.pair(between(K, C, o.far ? 1 : 2, (x) => [0.4, -1, 0], { bulge: this.round || 0 }), low); // everything below the turn of the bilge
    if (o.planks) { const m = o.planks, rows = (j, d) => C.map((c, i) => { const p = mix(c, S[i], j / m), q = Math.min(1, p[0] * 4); p[0] += (this.belly || 0) * 4 * (j / m) * (1 - j / m) * q + d * q; return p; }); for (let j = 0; j < m; j++) { b.pair(between(rows(j, 0.013), rows(j + 1, 0.001), 1, out), j === m - 1 && o.top ? o.top : side); b.pair(between(rows(j, 0.013), rows(j, -0.002), 1, [0, -1, 0]), { ...side, ao: 0.35 }); } }
    else b.pair(between(C, S, o.far ? 1 : 3, out, { bulge: this.belly || 0 }), side);
    if (o.stripe && !o.far) for (const s of [].concat(o.stripe)) { const pick = (y) => C.map((c, i) => { const p = mix(c, S[i], Math.min(1, Math.max(0, y))); const t = Math.min(1, Math.max(0, y)); p[0] += (this.belly || 0) * 4 * t * (1 - t) * Math.min(1, (c[0] + S[i][0]) * 2) + (p[0] > 0.02 ? 0.004 : 0.001); return p; }); b.pair(between(pick(s.a), pick(s.b), 1, out), { mat: s.mat || 'gloss', color: s.color, ao: 1 }); }
    if (!o.pointed) { const k = K[0], c = C[0], e = S[0], T = [[0, k[1], k[2]]], arc = (A, B, w, m) => { for (let i = 1; i <= m; i++) { const t = i / m, p = mix(A, B, t); p[0] += w * 4 * t * (1 - t) * Math.min(1, (A[0] + B[0]) * 2); T.push(p); } }; arc(k, c, this.round || 0, 2); arc(c, e, this.belly || 0, o.far ? 2 : 6); T.push([0, e[1] + (o.arch || 0), e[2]]); b.pair(ribs([T, T.map((p) => [0, p[1], p[2]])], [0, 0, -1], 0.4), o.transom || side); }
    if (o.rail) { const r = o.rail.r ?? 0.03, P = S.map((p) => [p[0] + r * 0.35 * (p[0] > 0.02 ? 1 : 0), p[1] - (o.rail.drop ?? 0), p[2]]); b.pair(tube(P, r, o.far ? 4 : o.rail.n ?? 7, { flat: o.rail.flat ?? 1.2 }), { mat: o.rail.mat || 'rubber', color: o.rail.color ?? 0x26282a }); }
  }
  /** Deck between two places over the full width. crown: how much higher the middle is. */
  deck(b, z0, z1, n, o) { const E = this.edge(z0, z1, n, o.inn ?? 0, o.up ?? 0.01), k = o.k ?? 3; b.pair(ribs(E.map((p) => { const r = []; for (let j = 0; j <= k; j++) { const t = 1 - j / k; r.push([p[0] * t, p[1] + (o.crown ?? 0.05) * (1 - t * t) * Math.min(1, p[0] * 1.6), p[2]]); } return r; }), [0, 1, 0], 0.7), o); }
  /** Side deck and inner side around an open space with a floor. w: width of the side deck, floor: height, wall: how far the inner side leans in, front and back: crown of the decks that end there. */
  well(b, z0, z1, n, o) {
    const E = this.edge(z0, z1, n, 0, o.up ?? 0.01), w = o.w ?? 0.16, I = E.map((p) => [Math.max(0.02, p[0] - w), p[1] + (o.rise ?? 0), p[2]]), F = I.map((p) => { const c = this.on('chine', p[2]), s = this.on('sheer', p[2]), t = Math.min(1, Math.max(0, (o.floor - c[1]) / (s[1] - c[1] || 1))), most = c[0] + (s[0] - c[0]) * t - 0.04; return [Math.max(0.02, Math.min(p[0] - (o.wall ?? 0.03), most)), o.floor, p[2]]; });
    b.pair(between(E, I, 1, [0, 1, 0]), o.cap); b.pair(between(I, F, o.far ? 1 : 2, [-1, 0, 0]), { ao: 0.6, ...o.inner }); b.pair(between(F, F.map((p) => [0, p[1], p[2]]), 1, [0, 1, 0]), { ao: 0.6, ...o.deck });
    for (const [q, s] of [[0, 1], [n, -1]]) { if (s < 0 ? o.openFront : o.openBack) continue; const a = I[q], f = F[q], e = E[q][0], c = (s < 0 ? o.front : o.back) ?? 0, U = [], D = []; for (let k = 0; k <= 3; k++) { const x = a[0] * (1 - k / 3), t = x / e; U.push([x, a[1] + c * (1 - t * t) * Math.min(1, e * 1.6) - (k ? 0 : 0.002), a[2]]); D.push([f[0] * (1 - k / 3), f[1], f[2]]); } b.pair(ribs([U, D], [0, 0, s], 0.4), { ao: 0.6, ...o.inner }); } return { I, F };
  }
  /** Seams of a planked deck: thin dark lines along the boat. */
  seams(b, z0, z1, y, xs, o = {}) { for (const x of xs) { const S = box(0.008, 0.003, z1 - z0, 0, 0).move(x, y + 0.0015, (z0 + z1) / 2); if (x) b.pair(S, { mat: 'matte', color: o.color ?? 0x2a1d14 }); else b.add(S, { mat: 'matte', color: o.color ?? 0x2a1d14 }); } }
}

/** Outboard engine around its steering pin: the pin is the origin, the leg goes down into the water. */
export function outboard(b, lod, o = {}) {
  const s = o.s ?? 1, p = o.part ?? 0, near = !lod, P = (S, q) => { S.scale(s); if (o.x || o.y || o.z) S.move(o.x || 0, o.y || 0, o.z || 0); b.add(S, { part: p, ...q }); }, dark = { mat: 'gloss', color: o.color ?? 0x1b1e21 };
  const ring = (y, w, z0, z1) => { const r = [], n = lod === 2 ? 6 : near ? 14 : 9; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 0.62; r.push([Math.sign(q) * Math.abs(q) ** e * w, y, (z0 + z1) / 2 + Math.sign(c) * Math.abs(c) ** e * (z1 - z0) / 2]); } return r; };
  const out = (x, y, z) => [x, (y - 0.3) * 0.4, z + 0.28]; P(ribs([ring(0.02, 0.1, -0.42, -0.1), ring(0.04, 0.15, -0.5, -0.04), ring(0.3, 0.165, -0.56, -0.03), ring(0.5, 0.15, -0.54, -0.06), ring(0.58, 0.11, -0.46, -0.12), ring(0.6, 0.02, -0.34, -0.24)], out, 0.9), dark); if (lod < 2) P(ribs([ring(0.2, 0.166, -0.555, -0.03), ring(0.24, 0.168, -0.562, -0.028)], out), { mat: 'gloss', color: o.band ?? 0xd9d6cc });
  P(ribs([ring(0.03, 0.07, -0.38, -0.12), ring(-0.4, 0.055, -0.36, -0.14), ring(-0.72, 0.035, -0.36, -0.12)], (x, y, z) => [x, 0, z + 0.25], 0.9), dark); if (lod < 2) { P(box(0.2, 0.014, 0.42, 0.005, 0).move(0, -0.46, -0.3), dark); P(ball(0.055, 0.055, 0.2, near ? 12 : 7, near ? 7 : 5).move(0, -0.72, -0.24), dark); P(box(0.012, 0.18, 0.12, 0.004, 0).move(0, -0.86, -0.26), dark); P(box(0.22, 0.26, 0.1, 0.02, 0).move(0, -0.1, -0.02), { mat: 'plastic', color: 0x202326 }); }
}
/** Three blades around the z axis at the origin. */
export function screw(r, near, n = 3) { const S = new Surf(); for (let i = 0; i < n; i++) { const L = ribs([0.15, 0.55, 0.9, 1].map((t) => { const w = r * [0.16, 0.42, 0.34, 0.08][[0.15, 0.55, 0.9, 1].indexOf(t)]; return [[-w, r * t, -w * 0.7], [w, r * t, w * 0.7]]; }), [0.5, 0, 1]); S.append(two(L).turn(0, 0, i / n * Math.PI * 2)); } if (near) S.append(lathe([[-0.07, 0.01], [-0.05, r * 0.2], [0.05, r * 0.24], [0.06, 0.01]].reverse(), 10, { axis: 'z' })); return fix(S); }
/** Cushion: a soft box standing on y. */
export const pad = (w, h, d, x, y, z, near, rx = 0) => box(w, h, d, near ? Math.min(0.045, h * 0.45) : 0, near ? 1 : 0).turn(rx, 0, 0).move(x, y + h / 2, z);
/** Steering wheel around the origin, tilted by a, for a part of its own. */
export function helm(b, r, part, near, o = {}) { const n = near ? 20 : 9, L = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; L.push([Math.cos(a) * r, Math.sin(a) * r, 0]); } b.add(tube(L, 0.014, near ? 7 : 4, { closed: true }), { mat: o.mat || 'plastic', color: o.color ?? 0x17191b, part }); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; b.add(tube([[0, 0, 0.03], [Math.cos(a) * r, Math.sin(a) * r, 0]], 0.009, 5), { mat: 'metal', color: 0xb9bdbf, part }); } }
/** Fender hanging on a line. */
export const fender = (b, x, y, z, near, color = 0x2c4a6e) => { b.add(lathe([[-0.26, 0.02], [-0.23, 0.08], [-0.15, 0.1], [0.15, 0.1], [0.23, 0.08], [0.26, 0.02]].reverse(), near ? 12 : 6, { axis: 'y' }).move(x, y, z), { mat: 'plastic', color: 0xe9e8e2 }); if (near) { b.add(tube([[x, y + 0.24, z], [x * 0.985, y + 0.52, z]], 0.007, 4), { mat: 'cloth', color }); } };
/** Handrail on posts along points. */
export const railing = (b, pts, h, near, o = {}) => { const r = o.r ?? 0.013, q = { mat: 'chrome', color: 0xd4d8da }; b.pair(tube(near ? curve(pts, 4) : pts, r, near ? 7 : 4), q); for (const i of o.posts || pts.map((_, i) => i)) { const p = pts[i]; if (p[0] > 0.02) b.pair(tube([[p[0], p[1], p[2]], [p[0] + (o.out ?? 0), p[1] - h, p[2]]], r * 0.85, near ? 6 : 3), q); } };
/** Writes a picture of the atlas on a flat piece: corners low front, low back, high back, high front as seen from outside. */
export const print = (b, name, P, n, o = {}) => { const e = [at(name, 0, 0), at(name, 1, 0), at(name, 1, 1), at(name, 0, 1)]; if (!e[0]) return; const S = new Surf(); P.forEach((p, i) => S.vert(...p, ...n, 1, e[i][0], e[i][1])); S.quad(0, 1, 2, 3); b.add(fix(S), { mat: 'decal', tag: 'uv', ...o }); };
