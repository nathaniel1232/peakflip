// The cheapest version of a car, for the far end of the street: the control cage of the body with fewer stations, painted windows, four
// stubs for wheels and a few lamps. About 350 triangles, so that a queue on the E18 costs next to nothing.
import { shape, box, lathe, sym, hull } from './body.js';
import { Build } from './build.js';

const WINDOW = { mat: 'dark', color: 0x101416 };
export function tiny(P, K) {
  const b = new Build(), n = P.st.length, keep = P.st.map((_, i) => i).filter((i) => i === 0 || i === n - 1 || i === (P.glassFrom ?? 5) || (i % 2 === 1 && i !== 3) || P.crease?.some(([k]) => k === 's' + i)), st = keep.map((i) => P.st[i]), bow = keep.map((i) => P.bow[i]), at = (i) => { let k = keep.findIndex((q) => q >= i); return k < 0 ? keep.length - 1 : k; };
  const crease = (P.crease || []).filter(([k]) => typeof k !== 'string' || k === 'cap' || keep.includes(+k.slice(1))).map(([k, a, c, s]) => (typeof k === 'number' ? [k, at(a), at(c), s] : k === 'cap' ? [k, a, c, s] : ['s' + at(+k.slice(1)), a, c, s]));
  const S = hull({ ...P, st, bow, crease, glassFrom: 0, glassTo: 0 }, 0), G = P.glass || {}, fs = G.side && shape(G.side, 2), ff = G.front && sym(G.front), fr = G.rear && sym(G.rear), clad = P.clad || [];
  // every triangle gets one colour, decided at its middle
  const sets = new Map(), T = S.t, V = S.p; for (let i = 0; i < T.length; i += 3) { const m = [0, 1, 2].map((k) => (V[T[i] * 3 + k] + V[T[i + 1] * 3 + k] + V[T[i + 2] * 3 + k]) / 3), nx = S.n[T[i] * 3], nz = S.n[T[i] * 3 + 2]; let o = P.skin || { mat: 'paint' }; const c = clad.find((q) => q.f(...m) < 0); if (c) o = c.o; if ((fs && nx > 0.45 && Math.abs(nz) < 0.7 && fs(m[2], m[1]) < 0.03) || (ff && nz > 0.25 && m[2] > (G.frontZ ?? 0.05) - 0.3 && ff(m[0], m[1]) < 0.02) || (fr && nz < -0.25 && m[2] < (G.rearZ ?? -1.2) + 0.3 && fr(m[0], m[1]) < 0.02)) o = WINDOW; let q = sets.get(o); if (!q) sets.set(o, q = []); q.push(i); }
  for (const [o, L] of sets) { const Q = S.clone(); Q.t = L.flatMap((i) => [T[i], T[i + 1], T[i + 2]]); b.pair(compact(Q), o); }
  for (let i = 0; i < 4; i++) { const f = i < 2, s = i & 1 ? -1 : 1, w = K.tyre[f ? 0 : 1] / 2, x = s * K.track[f ? 0 : 1]; b.add(lathe([[w, 0], [w, K.R * 0.62], [w, K.R], [-w, K.R]].reverse(), 8, { hard: 0.3 }).turn(0, s < 0 ? Math.PI : 0, 0).move(x, K.R, K.axles[f ? 0 : 1]), { mat: 'rubber', color: 0x1b1c1d }); }
  const lx = P.lampX ?? 0.62, ly = P.lampY ?? 0.72, z0 = P.st[0], z1 = P.st[n - 1]; for (const s of [1, -1]) { b.add(box(0.24, 0.1, 0.05, 0, 0).move(s * lx, ly, z0 - 0.09), { mat: 'lamp', color: 0xdfe6ea, lamp: 'head' }); b.add(box(0.2, 0.12, 0.05, 0, 0).move(s * (lx + 0.06), ly + 0.14, z1 + 0.05), { mat: 'lamp', color: 0xa01712, lamp: 'tail' }); }
  if (P.far) P.far({ b, B: P, K, lod: 3, near: false }); return b;
}
/** Drops the points nobody uses. */
function compact(S) { const map = new Map(), p = [], n = [], s = [], u = []; S.t = S.t.map((i) => { let k = map.get(i); if (k === undefined) { map.set(i, k = map.size); for (let j = 0; j < 3; j++) { p.push(S.p[i * 3 + j]); n.push(S.n[i * 3 + j]); } s.push(S.s[i]); u.push(S.u[i * 2], S.u[i * 2 + 1]); } return k; }); S.p = p; S.n = n; S.s = s; S.u = u; return S; }
