// Turns the rooms of interior-plan.js into meshes, colliders, lamps and places for people. Pure, runs in interior-worker.js.
//   buildPart(I, lv, which, unit) -> { main, glass, leaves, boxes, lamps, spots, tris }      which: 'core' (halls, stairs, corridors) or 'rest'
//   buildShell(plan, open) -> arrays for G.houses.mesh, with holes where the rooms of the open parts have windows and doors
// Everything here is in the local frame of interior-plan.js: x = u, z = v, y = metres above the ground of the building.
import { area, bbox, inside, cut, thick } from './interior-plan.js';
import { FKit } from './interior-kit.js';
import { F, SIZE } from './furniture.js';
import { fit } from './interior-fit.js';
import { Shell, drawShell } from './shell.js';
import { PANE, FRAMES } from './plan.js';
import { rnd } from './data.js';

export const LMAX = 2.5, SLAB = 0.24;
const PI = Math.PI, hash = (s) => { const q = Math.sin(s * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
export { thick };

/** Outline of a room moved inwards: [{ u, v, du, dv, L, nu, nv, t }], one entry per wall, turning u -> v. */
export function inset(P, to, ti) {
  let E = []; const n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.u - a.u, b.v - a.v); if (L < 0.03) continue; const du = (b.u - a.u) / L, dv = (b.v - a.v) / L, d = a.t >= 0 ? to : ti; E.push({ pu: a.u - dv * d, pv: a.v + du * d, du, dv, t: a.t, d, len: L }); }
  for (let pass = 0; pass < 12; pass++) {
    const m = E.length, V = []; if (m < 3) return null; for (let i = 0; i < m; i++) { const a = E[(i + m - 1) % m], b = E[i], x = a.du * b.dv - a.dv * b.du; if (Math.abs(x) < 0.05) { // nearly straight on: a small step if the walls are not equally thick
        const e = [b.pu, b.pv], s = (e[0] - a.pu) * a.du + (e[1] - a.pv) * a.dv; V.push([[a.pu + a.du * s, a.pv + a.dv * s], e]); } else { const wu = b.pu - a.pu, wv = b.pv - a.pv, s = (wu * b.dv - wv * b.du) / x; const q = [a.pu + a.du * s, a.pv + a.dv * s]; V.push([q, q]); } }
    let bad = -1, w = 1e-3; for (let i = 0; i < m; i++) { const a = V[i][1], b = V[(i + 1) % m][0], s = (b[0] - a[0]) * E[i].du + (b[1] - a[1]) * E[i].dv; if (s < w) { w = s; bad = i; } } if (bad >= 0) { E.splice(bad, 1); continue; }
    const out = []; for (let i = 0; i < m; i++) { const a = V[i][1], b = V[(i + 1) % m][0], b2 = V[(i + 1) % m][1], e = E[i]; out.push({ u: a[0], v: a[1], du: e.du, dv: e.dv, L: Math.hypot(b[0] - a[0], b[1] - a[1]), nu: -e.dv, nv: e.du, t: e.t }); const g = Math.hypot(b2[0] - b[0], b2[1] - b[1]); if (g > 0.004) { const du = (b2[0] - b[0]) / g, dv = (b2[1] - b[1]) / g; out.push({ u: b[0], v: b[1], du, dv, L: g, nu: -dv, nv: du, t: -9999 }); } }
    return out;
  } return null;
}
// ---- colours of rooms ------------------------------------------------------------------------------------------------------------
const WARMW = [0xe9e4d8, 0xe4ddcd, 0xdfe0da, 0xe8e6df], TINT = [0xb9c4bb, 0xa9b8c0, 0xc9b9a4, 0xd3c3a8, 0x9fb0a6, 0xc4b2a6, 0xb7bcb8, 0xd8cdb4], WOODF = [0xb98d5c, 0xc49a68, 0xa87c4e, 0xcdb083, 0x8f6a45], pickOf = (r, l) => l[Math.min(l.length - 1, (r() * l.length) | 0)];
/** Floor, walls and ceiling of a room: { f: [mat, colour, seed], w: [mat, colour, seed], c: [mat, colour], low: optional other wall below 1 m, skirt } */
function skin(R, plan, h) {
  const r = rnd(plan.b.seed * 3 + R.id * 17 + (R.flat ?? 0) * 7), hr = rnd(plan.b.seed + 40 + (R.flat ?? 0) * 13 + R.unit), use = R.use, old = plan.type === 'pose' || plan.type === 'sorland' || plan.type === 'swiss' || plan.type === 'townwood', home = plan.kind === 'home' || R.flat !== undefined, oak = pickOf(hr, WOODF), base = pickOf(hr, WARMW), white = 0xf0ede6, S = { f: ['floor', oak, 40], w: ['plaster', base, 1], c: ['plaster', white, 0], skirt: 0xeeebe3 };
  if (use === 'bath' || use === 'wc' || use === 'changing' || use === 'laundry') { const d = r() < 0.45; S.f = ['tile', pickOf(r, [0x8d9294, 0x6f7678, 0xb3aea4, 0x55595b]), d ? 1 : 2]; S.w = use === 'laundry' ? ['plaster', 0xe4e2da, 0] : ['tile', pickOf(r, [0xe8e8e3, 0xdfe5e4, 0xd8d5cb, 0xc9d3d1]), d ? 0 : 1]; S.skirt = 0; return S; }
  if (home) {
    if (old) { const q = r(); if (q < 0.5) S.w = ['panel', pickOf(r, [0xe6e2d6, 0xc9d0c6, 0xbcc8ca, 0xd9cdb4, 0xe9e6de]), 3]; else if (q < 0.8) S.w = ['wallpaper', pickOf(r, [0xb5bfae, 0xc6b9a0, 0xa9b6bb, 0xcbb6a8, 0xbfae8c]), 3 + ((r() * 9) | 0)]; S.f = ['floor', pickOf(hr, [0xb58a58, 0xa87c4e, 0x8c8f8b, 0xc7a877]), 200]; S.c = ['panel', white, 2]; } else if (r() < 0.45) S.w = ['plaster', pickOf(r, TINT), 1]; else if (r() < 0.25) S.w = ['wallpaper', pickOf(r, TINT), 3 + ((r() * 9) | 0)];
    if (plan.type === 'seventies' && r() < 0.3) S.w = ['panel', 0xb88a55, 5]; if (use === 'hall' && r() < 0.4) S.f = ['tile', pickOf(r, [0x6f7678, 0x8d8a82, 0x4d5052]), 2]; if (use === 'kitchen' && r() < 0.3) S.f = ['tile', pickOf(r, [0xa8a49a, 0x7d8284]), 2]; if (plan.cls === 'cabin') { S.w = ['panel', 0xc49a68, 5]; S.c = ['panel', 0xcfa877, 5]; } if (use === 'storage') S.w = ['plaster', 0xe4e2da, 0]; return S;
  }
  const conc = [0x9a9a96, 0xa5a29a, 0x8b8d8c];
  switch (use) {
    case 'stair': S.f = ['marble', pickOf(hr, [0x8f8d86, 0x7c8080, 0xa39d90]), 3]; S.w = ['plaster', pickOf(hr, [0xe3dfd2, 0xd5d9d2, 0xdcd3c0]), 1]; S.low = ['satin', pickOf(hr, [0x8fa39a, 0x9aa9b2, 0xb7a789, 0xa6aca6]), 0]; break;
    case 'lobby': case 'salon': S.f = ['marble', pickOf(hr, [0xb3aea3, 0x8d8f8d, 0xc2bbab]), 3]; S.w = ['plaster', 0xe8e5dc, 0]; if (h > 2.8) S.c = ['ceiltile', 0xf0efe9, 0]; break;
    case 'corridor': case 'office': case 'open': case 'meeting': case 'copy': case 'kitchenette': case 'staff': case 'exam': case 'ward': S.f = use === 'ward' || use === 'exam' || plan.cls === 'school' || use === 'kitchenette' || use === 'staff' ? ['carpet', pickOf(hr, [0x8f9b96, 0x9a9f95, 0x7f8f96]), 0] : hr() < 0.5 ? ['carpet', pickOf(hr, [0x53585c, 0x5d625e, 0x4a5560, 0x6a6459]), 0] : ['floor', oak, 40]; if (S.f[0] === 'carpet' && S.f[1] > 0x700000) S.f[0] = 'marble'; S.w = ['plaster', use === 'meeting' ? pickOf(r, TINT) : 0xe9e7e0, 0]; S.c = ['ceiltile', 0xf0efe9, 0]; break;
    case 'class': case 'play': S.f = ['marble', pickOf(hr, [0x9aa39a, 0xa39a86, 0x8b9aa2]), 3]; S.w = ['plaster', pickOf(r, [0xe9e6dc, 0xdfe5df, 0xe9e1cd]), 0]; S.c = ['ceiltile', 0xf0efe9, 0]; break;
    case 'room': case 'dining': S.f = ['carpet', pickOf(hr, [0x5b4c4a, 0x4a5560, 0x6a5f50, 0x57504a]), 0]; S.w = ['wallpaper', pickOf(hr, TINT), 4]; break;
    case 'shop': { const k = R.sells || 'shop'; if (k === 'grocery' || k === 'kiosk' || k === 'gas' || k === 'pharmacy' || k === 'fastfood') { S.f = ['tile', pickOf(hr, [0xb9b7af, 0xa9a9a4, 0xc4c0b4]), 3]; S.w = ['plaster', 0xe6e5df, 0]; S.c = ['ceiltile', 0xf0efe9, 0]; } else if (k === 'bar') { S.f = ['floor', 0x6b4a30, 200]; S.w = pickOf(r, [['brick', 0x8a5242, 1], ['panel', 0x4a3a2c, 5], ['plaster', 0x4f5b52, 1]]); S.c = ['plaster', 0x3a3632, 0]; S.skirt = 0x3a2c20; } else if (k === 'restaurant' || k === 'cafe' || k === 'bakery') { S.f = pickOf(r, [['floor', oak, 200], ['herring', oak, 2], ['tile', 0x8d8a82, 1]]); S.w = pickOf(r, [['brick', 0xa07058, 1], ['plaster', pickOf(r, TINT), 1], ['panel', 0xd9d3c4, 3]]); } else { S.f = pickOf(r, [['floor', oak, 40], ['herring', oak, 2], ['concrete', 0xa5a29a, 1], ['marble', 0xb3aea3, 3]]); S.w = ['plaster', pickOf(r, [0xeae7df, 0xe2e0d8, 0xd8dbd6]), 0]; } break; }
    case 'nave': S.f = ['floor', 0xb08a5c, 200]; S.w = [plan.look.wall === 2 || plan.look.wall === 6 ? 'plaster' : 'panel', 0xeae6da, 3]; S.c = ['panel', 0xd9d4c4, 3]; break;
    case 'gym': S.f = ['court', 0xc79a62, 3]; S.w = ['panel', 0xc9a877, 5]; S.c = ['sheet', 0xdcdcd6, 0]; S.skirt = 0; break;
    case 'garage': case 'shed': case 'boats': case 'barn': S.f = [use === 'barn' || use === 'boats' ? 'floor' : 'concrete', use === 'barn' || use === 'boats' ? 0x8a7256 : pickOf(r, conc), 200]; S.w = use === 'garage' && r() < 0.5 ? ['plaster', 0xdedbd2, 0] : ['panel', pickOf(r, [0xb59468, 0xa88a62, 0xc2a57a]), 5]; S.c = ['panel', 0xb0946c, 5]; S.skirt = 0; break;
    default: S.f = ['concrete', pickOf(r, conc), 1]; S.w = [plan.cls === 'warehouse' || plan.cls === 'industrial' ? 'sheet' : 'concrete', 0xc9cbc8, 0]; S.c = ['sheet', 0xc4c6c3, 0]; S.skirt = 0; if (use === 'back' || use === 'storage' || use === 'wc') { S.w = ['plaster', 0xe2e0d8, 0]; S.c = ['ceiltile', 0xeeece5, 0]; }
  }
  return S;
}
/** Triangles cut until no edge is longer than m, without gaps. */
function finer(P, T, m) { let L = []; for (let i = 0; i < T.length; i += 3) L.push([P[T[i]], P[T[i + 1]], P[T[i + 2]]]); const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; for (let g = 0; g < 7; g++) { const N = []; let any = false; for (const [a, b, c] of L) { const x = d(a, b) > m, y = d(b, c) > m, z = d(c, a) > m; if (!x && !y && !z) { N.push([a, b, c]); continue; } any = true; const p = mid(a, b), q = mid(b, c), r = mid(c, a); if (x && y && z) N.push([a, p, r], [p, b, q], [r, q, c], [p, q, r]); else if (x && y) N.push([p, b, q], [a, p, q], [a, q, c]); else if (y && z) N.push([q, c, r], [b, q, r], [a, b, r]); else if (z && x) N.push([a, p, r], [p, b, c], [p, c, r]); else if (x) N.push([a, p, c], [p, b, c]); else if (y) N.push([a, b, q], [a, q, c]); else N.push([a, b, r], [b, c, r]); } L = N; if (!any) break; } return L; }

/** Is this opening shown open when these parts are built? */
export const partKey = (lv, which, unit) => lv + which + unit;
const ROOFY = new Set(['nave', 'barn', 'boats', 'store', 'work', 'gym']);

export function buildPart(I, lv, which, unit) {
  const plan = I.plan, { b, levels, look } = plan, T = thick(plan), k = new FKit(24000), out = { leaves: [], boxes: [], lamps: [], spots: [], rooms: [], bal: [] }, Y0 = levels[lv].y, top = lv === levels.length - 1, HH = levels[lv].h, r0 = rnd(b.seed + lv * 31 + (which === 'core' ? 0 : 7) + unit * 13);
  const rooms = I.rooms.filter((R) => R.lv === lv && !R.shut && (which === 'core') === R.core && (R.unit === unit || I.kind === 'shop' || R.core && I.kind !== 'home' && I.units.length < 2)); const E = I.C.E;
  const live = (R) => R && !R.shut && R.lv === lv && (R.unit === unit || I.kind === 'shop');
  for (const R of rooms) {
    const W = inset(R.P, T, 0.05); if (!W) continue; const h = Math.max(2, top ? Math.min(HH, plan.wh - Y0) - 0.12 : HH - SLAB), Y1 = Y0 + h, S = skin(R, plan, h), poly = W.map((e) => ({ u: e.u, v: e.v })), PP = W.map((e) => [e.u, e.v]), st = R.stair !== undefined ? I.stairs[R.stair] : null; R.h = h; const nM = k.B.n, nG = k.G?.n || 0, wins = [], doorsIn = [], ch = Math.max(0.7, Math.min(1.6, Math.sqrt(area(R.P)) / 5));
    // --- openings of every wall: [s0, s1, low, high, door]
    for (const e of W) {
      e.gaps = []; if (e.t >= 0) { const Q = E[e.t], a0 = (e.u - Q.u) * Q.tu + (e.v - Q.v) * Q.tv; for (const o of Q.e.opens) { if (o.lv !== lv) continue; const s0 = Math.max(0.02, o.s - o.w / 2 - a0), s1 = Math.min(e.L - 0.02, o.s + o.w / 2 - a0); if (s1 - s0 < 0.12) continue; const door = o.k === 'door' || o.k === 'gate', walk = door || o.k === 'balcony', q = [s0, s1, walk ? Y0 : Math.max(Y0 + 0.02, o.y), Math.min(Y1 - 0.04, o.y + o.h), walk, o.k === 'shop' && plan.kind === 'shop']; if (q[3] - q[2] < 0.2) continue; q.o = o; q.a0 = a0; const c = o.s - a0; q.own = c > 0 && c <= e.L; e.gaps.push(q); const wu = e.u + e.du * (s0 + s1) / 2, wv = e.v + e.dv * (s0 + s1) / 2; wins.push({ u: wu, v: wv, y: (q[2] + q[3]) / 2, nu: e.nu, nv: e.nv, A: (s1 - s0) * (q[3] - q[2]) * (door && !o.glass ? 0 : 0.8) }); if (walk && q.own) doorsIn.push({ u: wu, v: wv, iu: e.nu, iv: e.nv, w: s1 - s0, out: door, gate: o.k === 'gate' }); } }
      else if (e.t > -9999) for (const d of R.doors) { if (d.wall !== -e.t - 1) continue; const ax = I.W[d.wall].ax, p0 = ax ? e.u : e.v, sg = ax ? e.du : e.dv, c = (d.q - p0) * Math.sign(sg); if (c < 0 || c > e.L) continue; const q = [c - d.w / 2, c + d.w / 2, Y0, Math.min(Y1 - 0.05, Y0 + d.h), true]; q.d = d; e.gaps.push(q); doorsIn.push({ u: e.u + e.du * c, v: e.v + e.dv * c, iu: e.nu, iv: e.nv, w: d.w, d }); if (d.kind === 'open' || d.kind === 'glass') wins.push({ u: e.u + e.du * c, v: e.v + e.dv * c, y: Y0 + 1, nu: e.nu, nv: e.nv, A: d.w * 0.8 }); }
      e.gaps.sort((a, c) => a[0] - c[0]);
    }
    // --- walls
    const band = S.low && h > 1.6 ? Y0 + 1.25 : 0; for (const e of W) {
      const at = (s, y, o = 0) => [e.u + e.du * s + e.nu * o, y, e.v + e.dv * s + e.nv * o], cuts = [0, e.L]; for (const g of e.gaps) cuts.push(g[0], g[1]); cuts.sort((a, c) => a - c); const piece = (s0, s1, y0, y1) => { if (y1 - y0 < 0.004) return; if (band && y0 < band && y1 > band) { piece(s0, s1, y0, band); piece(s0, s1, band, y1); return; } const q = band && y1 <= band ? S.low : S.w; k.quad(at(s1, y0), at(s0, y0), at(s0, y1), at(s1, y1), { mat: q[0], color: q[1], seed: q[2], nu: Math.max(1, Math.round((s1 - s0) / ch)), nv: Math.max(1, Math.round((y1 - y0) / ch)), u0: e.L - s1, v0: y0 - Y0 }); };
      for (let i = 0; i + 1 < cuts.length; i++) { const s0 = cuts[i], s1 = cuts[i + 1]; if (s1 - s0 < 0.003) continue; const m = (s0 + s1) / 2; let y = Y0; for (const g of e.gaps.filter((q) => q[0] < m && q[1] > m).sort((a, c) => a[2] - c[2])) { piece(s0, s1, y, g[2]); y = Math.max(y, g[3]); } piece(s0, s1, y, Y1); }
      if (S.skirt && e.L > 0.3) { let s = 0; const run = (a, c) => { if (c - a > 0.05) k.box(c - a, 0.095, 0.014, { x: e.u + e.du * (a + c) / 2 + e.nu * 0.007, y: Y0 + 0.0475, z: e.v + e.dv * (a + c) / 2 + e.nv * 0.007, ry: Math.atan2(e.nu, e.nv), color: S.skirt, mat: 'satin', r: 0 }); }; for (const g of e.gaps) if (g[2] < Y0 + 0.1) { run(s, g[0] - (g.d && g.d.kind !== 'open' ? 0.07 : 0)); s = g[1] + (g.d && g.d.kind !== 'open' ? 0.07 : 0); } run(s, e.L); }
    }
    // --- floor and ceiling, with the hole of the stairs
    const hole = (up) => { if (!st || (up ? lv + 1 >= levels.length || !st.run : lv === 0)) return null; const H = levels[up ? lv : lv - 1].h, f = Math.min(0.5, 0.4 / H), a = st.ax ? 1 : 0, L = [...st.lane], d = st.dir[a], q = st.run * f; if (d > 0) L[a] += q; else L[a + 2] -= q; return L; };
    const level = (y, S0, up, H) => { let L = [poly.map((p) => ({ ...p, t: 0 }))]; if (H) for (const [ax, i] of [[0, 0], [0, 2], [1, 1], [1, 3]]) { const N = []; for (const p of L) { const r = cut(p, ax, H[i], 0); if (r) N.push(...r[0], ...r[1]); else N.push(p); } L = N; } for (const p of L) { const q = bbox(p); if (H && inside(p, (H[0] + H[2]) / 2, (H[1] + H[3]) / 2) && q[0] > H[0] - 0.01 && q[2] < H[2] + 0.01) continue; flat(k, p, y, S0, up, ch); } };
    level(Y0, S.f, 1, hole(false)); level(Y1, S.c, -1, hole(true));
    // --- windows, doors
    const wallC = S.w[0] === 'tile' || S.w[0] === 'brick' ? 0xe6e3db : 0xeeebe3, frameC = look.frame ?? 0xf1f0ea; for (const e of W) for (const g of e.gaps) { if (g.o) outer(k, I, R, e, g, T, Y0, out, wallC, frameC, unit); else if (g.d) inner(k, I, R, e, g, Y0, out, S, live); }
    // --- furniture
    const G = { use: R.use, unit: R.unit, sells: R.sells, cls: plan.cls, poly, edges: W.map((e) => ({ u: e.u, v: e.v, du: e.du, dv: e.dv, L: e.L, nu: e.nu, nv: e.nv, t: e.t, gaps: e.gaps.map((g) => [g[0] - (g.o && !g[4] ? 0 : 0.08), g[1] + (g.o && !g[4] ? 0 : 0.08), g[2] - Y0, g[3] - Y0, g[4], g[5]]) })), doors: doorsIn.map((d) => (d.gate ? { ...d, w: d.w * 0.8 } : d)), a: area(R.P), h, lv, seed: b.seed * 7 + R.id * 131, keep: [], free: [] };
    if (st) { const [a0, b0, c0, d0] = st.lane; if (st.run) { G.keep.push([a0 - 0.05, b0 - 0.05, c0 + 0.05, d0 + 0.05]); const s = st.side, z = 0.78; for (const [p, q] of [[st.a, -1], [st.b, 1]]) { const m = [p[0] + st.dir[0] * q * 0.45, p[1] + st.dir[1] * q * 0.45]; G.keep.push([m[0] - 0.45, m[1] - 0.45, m[0] + 0.45, m[1] + 0.45]); G.free.push(m); } if (s[0] > 0) G.keep.push([c0, b0, c0 + z, d0]); else if (s[0] < 0) G.keep.push([a0 - z, b0, a0, d0]); else if (s[1] > 0) G.keep.push([a0, d0, c0, d0 + z]); else G.keep.push([a0, b0 - z, c0, b0]); } }
    const f = fit(G); for (const t of f.things) { const [n, u, y, v, yaw, o, w, d, hh, solid] = t; F[n](k, u, Y0 + y, v, yaw, o); if (solid) out.boxes.push([u, Y0 + hh / 2, v, yaw, w / 2 - 0.02, hh / 2, d / 2 - 0.02, n]); }
    if (st && st.run) stairs(k, I, st, lv, Y0, out, S, r0, levels, h);
    // --- light
    const lamps = f.lamps.map((l) => ({ u: l.u, v: l.v, y: Y0 + l.y, p: l.p, on: l.on })), dark = !wins.some((w) => w.A > 0.3); light(k, nM, nG, W, wins, lamps, { Y0, Y1, a: area(R.P), h, dark, on: lamps.some((l) => l.on) || dark });
    for (const l of lamps) out.lamps.push([l.u, l.y, l.v, l.p, l.on ? 1 : 0, R.id]); out.rooms.push({ id: R.id, use: R.use, h, y: Y0, poly: PP, anchors: f.anchors, day: k.dayMean, on: lamps.some((l) => l.on), a: area(R.P) });
  }
  walls(I, lv, which, unit, rooms, out, T, Y0, HH, top); const g = k.done(); out.main = g.main; out.glass = g.glass; out.tris = (g.main?.idx.length || 0) / 3 + (g.glass?.idx.length || 0) / 3; return out;
}
function flat(k, P, y, S, up, ch) { const f = []; const Q = P.map((p) => [p.u, p.v]); k._look({ mat: S[0], color: S[1] }); k.seed = S[2] & 255; const T = ear(Q), L = finer(Q, T, ch * 1.5); void f; const M = new Map(), id = (p) => { const q = Math.round(p[0] * 1e3) * 1e6 + Math.round(p[1] * 1e3); let i = M.get(q); if (i === undefined) M.set(q, i = k.vert(p[0], y, p[1], 0, up, 0, p[0], p[1])); return i; }; for (const [a, b, c] of L) { const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(cr) < 1e-7) continue; if (cr * up < 0) k.tri(id(a), id(b), id(c)); else k.tri(id(a), id(c), id(b)); } }
import { earcut } from '../../vendor/earcut.js';
const ear = (P) => { const f = []; for (const p of P) f.push(p[0], p[1]); return earcut(f); };

/** Bars of a window by its division: list of [x0, y0, x1, y1] as shares, upright or lying. */
function bars(o, w, h) { switch (o.pane) { case PANE.TWO: case PANE.CROSS: return o.pane === PANE.CROSS ? [[0.5, 0, 0.5, 1], [0, 0.68, 1, 0.68]] : [[0.5, 0, 0.5, 1]]; case PANE.TPOST: return [[0, 0.7, 1, 0.7], [0.5, 0, 0.5, 0.7]]; case PANE.SMALL: { const L = [], n = Math.max(2, Math.round(w / 0.42)), m = Math.max(2, Math.round(h / 0.45)); for (let i = 1; i < n; i++) L.push([i / n, 0, i / n, 1]); for (let i = 1; i < m; i++) L.push([0, i / m, 1, i / m]); return L; } case PANE.SIX: return [[0.5, 0, 0.5, 1], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 2 / 3]]; case PANE.THREE: return [[1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 2 / 3, 1]]; case PANE.SIDE: return [[0.72, 0, 0.72, 1]]; case PANE.SLIDE: return [[0.5, 0, 0.5, 1]]; case PANE.GRID: case PANE.STEEL: { const L = [], n = Math.max(1, Math.round(w / 0.8)), m = Math.max(1, Math.round(h / 0.9)); for (let i = 1; i < n; i++) L.push([i / n, 0, i / n, 1]); for (let i = 1; i < m; i++) L.push([0, i / m, 1, i / m]); return L; } case PANE.RIBBON: { const L = [], n = Math.max(1, Math.round(w / 1.2)); for (let i = 1; i < n; i++) L.push([i / n, 0, i / n, 1]); return L; } case PANE.ARCH: case PANE.ROUND: case PANE.POINTED: return [[0.5, 0, 0.5, 1], [0, 0.6, 1, 0.6]]; default: return w > 2.4 ? [[0.5, 0, 0.5, 1]] : []; } }
/** An opening in an outer wall: reveal, frame, panes, casing outside, door leaves. */
function outer(k, I, R, e, g, T, Y0, out, wallC, frameC, unit) {
  const { o, a0 } = g, plan = I.plan, look = plan.look, [s0, s1, y0, y1] = g, rec = Math.min(T * 0.6, Math.max(0.045, (o.k === 'shop' ? 10 : o.rec ?? look.rec ?? 5) / 100)), yaw = Math.atan2(e.nu, e.nv), at = (s, y, d) => [e.u + e.du * s + e.nu * (d - T), y, e.v + e.dv * s + e.nv * (d - T)]; // d: metres in from the outer face
  const shop = o.k === 'shop' || o.goods !== undefined && plan.kind === 'shop', FC = shop ? 0x2f3335 : o.k === 'door' && !o.glass ? frameC : frameC, box = (s, y, d, w, h, t, c, m = 'satin', r = 0.004) => { const p = at(s, y, d); k.box(w, h, t, { x: p[0], y: p[1], z: p[2], ry: yaw, color: c, mat: m, r }); };
  const day = k.day; const rev = (d0, d1, c, m = 'satin') => { const Q = (a, b, c2, d) => k.quad(a, b, c2, d, { mat: m, color: c, seed: 0 }); Q(at(s0, y0, d1), at(s0, y0, d0), at(s0, y1, d0), at(s0, y1, d1)); Q(at(s1, y0, d0), at(s1, y0, d1), at(s1, y1, d1), at(s1, y1, d0)); Q(at(s1, y1, d0), at(s1, y1, d1), at(s0, y1, d1), at(s0, y1, d0)); Q(at(s0, y0, d0), at(s0, y0, d1), at(s1, y0, d1), at(s1, y0, d0)); }; void day;
  rev(rec, T, g[4] ? 0x8a8780 : wallC); if (!g.own) return; const i0 = k.B.n; rev(-0.005, rec, o.k === 'gate' ? 0x6a6c6c : frameC);
  // boards around it outside, and a sill
  const cas = (shop || o.k === 'gate' ? 0 : o.cas ?? look.cas ?? 0) / 100, fs0 = o.s - o.w / 2 - a0, fs1 = o.s + o.w / 2 - a0, W = fs1 - fs0, H = o.h, yb = o.y, mid = (fs0 + fs1) / 2; if (cas) { const c = look.casCol !== undefined ? 0xe4dfd0 : frameC; for (const q of [fs0 - cas / 2, fs1 + cas / 2]) box(q, yb + H / 2 + (g[4] ? cas / 2 : 0), -0.014, cas, H + cas * (g[4] ? 1 : 2), 0.03, c); box(mid, yb + H + cas / 2 + 0.01, -0.02, W + cas * 2.3, cas + 0.02, 0.045, c); if (!g[4]) box(mid, yb - cas / 2, -0.014, W, cas, 0.03, c); } if (!g[4]) box(mid, yb - 0.012, -0.03, W + 0.06, 0.03, 0.11, cas ? frameC : 0xa9aaa6);
  // frame
  const f = 0.055, t = 0.07, dz = rec + 0.02; if (o.k !== 'gate') { for (const q of [fs0 + f / 2, fs1 - f / 2]) box(q, yb + H / 2, dz, f, H, t, FC); box(mid, yb + H - f / 2, dz, W - f * 2, f, t, FC); if (!g[4]) box(mid, yb + f / 2, dz, W - f * 2, f, t, FC); }
  const pane = (a, b, y, h, d) => { const mat = k.G; void mat; k.quad(at(b, y, d), at(a, y, d), at(a, y + h, d), at(b, y + h, d), { mat: 'glass', color: 0xffffff }); };
  if (g[4]) { // doors are moved by interiors.js
    box(mid, Y0 - 0.012, T / 2, W, 0.03, T + 0.06, o.k === 'gate' ? 0x77787a : 0x6f6a60, 'dull', 0); const wide = W > 1.34 && o.k !== 'gate', n = wide ? 2 : 1, lw = (W - (o.k === 'gate' ? 0 : f * 2)) / n, type = o.k === 'gate' ? (o.st >= 2 ? 'roller' : 'gate') : o.glass || o.k === 'balcony' ? 'glass' : 'front', d = I.doors.find((q) => q.o === o); const p = o.k === 'gate' ? at(mid, 0, 0.06) : null;
    out.leaves.push({ door: d ? d.id : -1, o: o.k, type, w: lw, h: H - (o.k === 'gate' ? 0 : f), y: o.k === 'balcony' ? yb : Math.max(yb, Y0 - 0.02), n, hinge: o.k === 'gate' ? [[p[0], p[2], 1]] : wide ? [[...xz(at(fs0 + f, 0, dz)), 1], [...xz(at(fs1 - f, 0, dz)), -1]] : [[...xz(at(o.s * 7 % 2 < 1 ? fs0 + f : fs1 - f, 0, dz)), o.s * 7 % 2 < 1 ? 1 : -1]], du: e.du, dv: e.dv, nu: e.nu, nv: e.nv, u: at(mid, 0, 0)[0], v: at(mid, 0, 0)[2], W, col: o.k === 'gate' ? look.door ?? 0xe4e3dd : type === 'glass' ? FC : look.door ?? 0x7a5233, unit: R.unit, room: R.id, lv: R.lv, T });
    if (o.k === 'balcony') out.bal.push([o.s, e.t]);
  } else {
    pane(fs0 + f, fs1 - f, yb + f, H - f * 2, dz); for (const [x0, h0, x1, h1] of bars(o, W, H)) { const a = fs0 + f + (W - f * 2) * x0, c = fs0 + f + (W - f * 2) * x1, y = yb + f + (H - f * 2) * h0, z = yb + f + (H - f * 2) * h1; if (x0 === x1) box(a, (y + z) / 2, dz, o.pane === PANE.SMALL ? 0.028 : 0.05, z - y, 0.05, FC, 'satin', 0.003); else box((a + c) / 2, y, dz, c - a, o.pane === PANE.SMALL ? 0.028 : 0.05, 0.05, FC, 'satin', 0.003); }
    if (!shop && y0 - Y0 > 0.45) { const p = at((s0 + s1) / 2, y0 - 0.012, T + 0.02); k.box(s1 - s0 + 0.1, 0.028, 0.2, { x: p[0], y: p[1], z: p[2], ry: yaw, color: 0xf0ede6, mat: 'satin', r: 0.006 }); }
  }
  g.dry = [i0, k.B.n];
}
const xz = (p) => [p[0], p[2]];
/** Doorway in an inner wall: this room's casing, and once the lining and the leaf. */
function inner(k, I, R, e, g, Y0, out, S, live) {
  const d = g.d, [s0, s1, , y1] = g, yaw = Math.atan2(e.nu, e.nv), box = (s, y, o, w, h, t, c, m = 'satin') => k.box(w, h, t, { x: e.u + e.du * s + e.nu * o, y, z: e.v + e.dv * s + e.nv * o, ry: yaw, color: c, mat: m, r: 0.003 }), C = S.skirt || 0xe6e4dd, m = (s0 + s1) / 2, H = y1 - Y0, w = 0.068; if (d.kind !== 'open') { for (const q of [s0 - w / 2 + 0.01, s1 + w / 2 - 0.01]) box(q, Y0 + H / 2 + w / 2 - 0.01, 0.008, w, H + w - 0.02, 0.018, C); box(m, y1 + w / 2 - 0.01, 0.008, s1 - s0 + w * 2 - 0.02, w, 0.02, C); }
  const A = I.rooms[d.a], B = I.rooms[d.b], own = live(A) && live(B) ? (A.core === R.core && B.core === R.core ? A : A.core ? A : B) : live(A) ? A : B; if (own !== R) return;
  const at = (s, y, o) => [e.u + e.du * s + e.nu * o, y, e.v + e.dv * s + e.nv * o], t = 0.1, LC = d.kind === 'open' ? S.w[1] : C, LM = d.kind === 'open' ? S.w[0] === 'tile' ? 'satin' : S.w[0] : 'satin'; const Q = (a, b, c, f) => k.quad(a, b, c, f, { mat: LM, color: LC, seed: 0 }); Q(at(s0, Y0, 0), at(s0, Y0, -t), at(s0, y1, -t), at(s0, y1, 0)); Q(at(s1, Y0, -t), at(s1, Y0, 0), at(s1, y1, 0), at(s1, y1, -t)); Q(at(s1, y1, -t), at(s1, y1, 0), at(s0, y1, 0), at(s0, y1, -t)); k.quad(at(s0, Y0, -t), at(s0, Y0, 0), at(s1, Y0, 0), at(s1, Y0, -t), { mat: d.kind === 'open' ? S.f[0] : 'wood', color: d.kind === 'open' ? S.f[1] : 0xa5835a, seed: d.kind === 'open' ? S.f[2] : 0 }); if (d.kind === 'open') return;
  const left = (d.id * 7 + 3) % 2, p = at(left ? s0 + 0.012 : s1 - 0.012, 0, -t / 2), home = I.kind === 'home' || R.flat !== undefined; out.leaves.push({ door: d.id, o: 'in', type: d.kind === 'glass' ? 'glass' : d.kind === 'flush' || !home ? 'flush' : 'panel', w: s1 - s0 - 0.024, h: H - 0.012, y: Y0 + 0.006, n: 1, hinge: [[p[0], p[2], left ? 1 : -1]], du: e.du, dv: e.dv, nu: e.nu, nv: e.nv, u: e.u + e.du * m - e.nu * t / 2, v: e.v + e.dv * m - e.nv * t / 2, W: s1 - s0, col: d.kind === 'entry' ? [0x7a5233, 0x54697a, 0x5f3f2b][(I.plan.b.seed + d.id) % 3] : d.kind === 'flush' ? [0xb58d5e, 0xe4e1d8, 0x8a969a][I.plan.b.seed % 3] : d.kind === 'glass' ? 0xe9e6de : 0xeeebe3, unit: R.unit, room: R.id, lv: R.lv, T: 0.1, locked: d.locked, entry: d.kind === 'entry' });
}
/** Stairs of one storey, their railing, and the guard of the hole. */
function stairs(k, I, st, lv, Y0, out, S, r, levels, h) {
  const top = levels.length - 1, w = st.w, A = st.a, D = st.dir, Sd = st.side, yaw = Math.atan2(D[0], D[1]), home = I.kind === 'home', at = (a, s) => [A[0] + D[0] * a + Sd[0] * s, A[1] + D[1] * a + Sd[1] * s]; // a: metres along the climb, s: metres to the open side
  const wood = home ? 0xb98d5c : 0x8f8d86, m = home ? 'wood' : 'marble', post = home ? 0xeeebe3 : 0x33363a, bx = (a, s, y, la, hh, ls, c, mt, r2 = 0.004, rx = 0) => { const p = at(a, s); k.box(ls, hh, la, { x: p[0], y, z: p[1], ry: yaw, rx, color: c, mat: mt, r: r2 }); };
  if (lv < top) {
    const H = levels[lv].h, n = Math.max(3, Math.round(H / 0.185)), R = H / n, G = st.run / n, ang = Math.atan2(H, st.run), len = Math.hypot(H, st.run); for (let i = 0; i < n; i++) { bx((i + 0.5) * G - 0.012, 0, Y0 + (i + 1) * R - 0.02, G + 0.03, 0.04, w, wood, m, 0.006); bx(i * G + 0.012, 0, Y0 + (i + 0.5) * R - 0.02, 0.02, R - 0.03, w, home ? 0xeeebe3 : wood, home ? 'satin' : m, 0); }
    for (const s of [w / 2 - 0.015, -w / 2 + 0.015]) bx(st.run / 2 - 0.02, s, Y0 + H / 2 - 0.05, len, 0.26, 0.035, home ? 0xeeebe3 : 0x9a968c, 'satin', 0, -ang); bx(st.run / 2 + 0.05, 0, Y0 + H / 2 - 0.26, len * 0.985, 0.03, w - 0.02, home ? 0xe9e6de : 0xdad7ce, 'plaster', 0, -ang);
    // closed below, so nobody walks under the steps
    const under = (s) => { const N = 6; for (let i = 0; i < N; i++) { const a0 = st.run * i / N, a1 = st.run * (i + 1) / N, y0 = Y0 + H * a0 / st.run - 0.12, y1 = Y0 + H * a1 / st.run - 0.12; const p = at(a0, s), q = at(a1, s); const L = [p[0], Y0, p[1]], M = [q[0], Y0, q[1]], U = [q[0], Math.max(Y0, y1), q[1]], V = [p[0], Math.max(Y0, y0), p[1]]; k.quad(L, M, U, V, { mat: S.w[0] === 'tile' ? 'satin' : S.w[0], color: S.w[1], seed: S.w[2] }); k.quad(M, L, V, U, {}); } }; under(w / 2 - 0.03); if (lv === 0) { const p = at(st.run - 0.02, -w / 2), q = at(st.run - 0.02, w / 2), t = Y0 + H - 0.3; k.quad([p[0], Y0, p[1]], [q[0], Y0, q[1]], [q[0], t, q[1]], [p[0], t, p[1]], { mat: 'plaster', color: S.w[1], seed: 1 }); k.quad([q[0], Y0, q[1]], [p[0], Y0, p[1]], [p[0], t, p[1]], [q[0], t, q[1]], {}); }
    // handrail with bars
    const s = w / 2 - 0.02, q = Math.max(6, Math.round(st.run / 0.13)); for (let i = 0; i <= q; i++) { const a = st.run * i / q, y = Y0 + H * a / st.run, main = i === 0 || i === q; bx(a, s, y + 0.47, main ? 0.07 : 0.022, main ? 1.04 : 0.86, main ? 0.07 : 0.022, main && home ? 0xb98d5c : post, main && home ? 'wood' : 'satin', main ? 0.008 : 0); } bx(st.run / 2, s, Y0 + H / 2 + 0.92, len, 0.05, 0.06, home ? 0xb98d5c : 0x5f3f2b, 'wood', 0.015, -ang);
    // colliders: the open side in steps, the end at the back
    const N = 6; for (let i = 0; i < N; i++) { const a0 = st.run * i / N, a1 = st.run * (i + 1) / N, y1 = Y0 + H * a1 / st.run + 0.85, p = at((a0 + a1) / 2, w / 2 + 0.06); out.boxes.push([p[0], (Y0 + y1) / 2, p[1], yaw, 0.015, (y1 - Y0) / 2, (a1 - a0) / 2, 'rail']); } if (lv === 0) { const p = at(st.run + 0.02, 0); out.boxes.push([p[0], Y0 + (H - 0.32) / 2, p[1], yaw, w / 2, (H - 0.32) / 2, 0.03, 'rail']); } // higher up this is where the flight below arrives
  }
  if (lv > 0) { // around the hole, where no stairs go on; also at its low end
    const f = Math.min(0.5, 0.4 / levels[lv - 1].h) * st.run, H = 0.95; if (lv === top) { const n = Math.round((st.run - f) / 0.12); for (let i = 0; i <= n; i++) bx(f + (st.run - f) * i / n, w / 2, Y0 + H / 2, 0.022, H, 0.022, post, 'satin', 0); bx((f + st.run) / 2, w / 2, Y0 + H, st.run - f + 0.06, 0.05, 0.06, home ? 0xb98d5c : 0x5f3f2b, 'wood', 0.015); const m2 = Math.round(w / 0.12); for (let i = 0; i <= m2; i++) bx(f, w / 2 - w * i / m2, Y0 + H / 2, 0.022, H, 0.022, post, 'satin', 0); bx(f, 0, Y0 + H, 0.06, 0.05, w, home ? 0xb98d5c : 0x5f3f2b, 'wood', 0.015); let p = at((f + st.run) / 2, w / 2 + 0.01); out.boxes.push([p[0], Y0 + H / 2, p[1], yaw, 0.03, H / 2, (st.run - f) / 2, 'rail']); p = at(f, 0); out.boxes.push([p[0], Y0 + H / 2, p[1], yaw, w / 2, H / 2, 0.03, 'rail']); }
    // edges of the floor in the hole
    const y0 = Y0 - SLAB, Q = (a, b) => k.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], Y0, b[1]], [a[0], Y0, a[1]], { mat: 'satin', color: 0xe6e3da, seed: 0 }), c = [at(f, -w / 2), at(st.run, -w / 2), at(st.run, w / 2), at(f, w / 2)]; for (let i = 0; i < 4; i++) { Q(c[i], c[(i + 1) % 4]); Q(c[(i + 1) % 4], c[i]); }
  }
}
/** Colliders of the walls around these rooms. The outer walls belong to the storey, see outerWalls. */
function walls(I, lv, which, unit, rooms, out, T, Y0, HH, top) {
  const cy = Y0 + HH / 2 - 0.05, hy = HH / 2 - 0.02; for (const R of rooms) for (const q of R.S) { const W = I.W[q.id]; let L = [[q.lo, q.hi]]; const ds = R.doors.filter((d) => d.wall === q.id && d.q > q.lo && d.q < q.hi); for (const d of ds) { const N = []; for (const [a, b] of L) { if (d.q - d.w / 2 > a) N.push([a, Math.min(b, d.q - d.w / 2)]); if (d.q + d.w / 2 < b) N.push([Math.max(a, d.q + d.w / 2), b]); if (d.q + d.w / 2 <= a || d.q - d.w / 2 >= b) { N.pop(); } } L = N; const hd = HH - d.h - 0.05; if (hd > 0.1) out.boxes.push([W.ax ? d.q : W.c, Y0 + d.h + hd / 2, W.ax ? W.c : d.q, W.ax ? 0 : PI / 2, d.w / 2, hd / 2, 0.05, 'wall']); }
      for (const [a, b] of L) if (b - a > 0.02) { const m = (a + b) / 2; out.boxes.push([W.ax ? m : W.c, cy, W.ax ? W.c : m, W.ax ? 0 : PI / 2, (b - a) / 2, hy, 0.05, 'wall']); } }
}
/** Outer walls of the whole house as boxes [u, y, v, yaw, hx, hy, hz, tag], with gaps at the doors of these units. */
export function outerWalls(I, T) { // the air over a door is free: the step outside may be higher than the floor
  const out = [], plan = I.plan, L = plan.levels, doors = I.doors.filter((d) => d.b < 0); for (let i = 0; i < I.C.E.length; i++) { const e = I.C.E[i], yaw = Math.atan2(-e.tv, e.tu), box = (a, b, y0, y1) => { if (b - a < 0.03 || y1 - y0 < 0.03) return; const m = (a + b) / 2, d = T / 2; out.push([e.u + e.tu * m - e.tv * d, (y0 + y1) / 2, e.v + e.tv * m + e.tu * d, yaw, (b - a) / 2, (y1 - y0) / 2, T / 2, 'wall']); };
    for (let lv = 0; lv < L.length; lv++) { const y0 = lv ? L[lv].y : -1.2, y1 = lv + 1 < L.length ? L[lv + 1].y : plan.wh; let at = 0; const D = e.e.opens.filter((o) => o.lv === lv && (o.k === 'balcony' ? I.bal?.includes(o) : (o.k === 'door' || o.k === 'gate') && doors.some((d) => d.o === o))).sort((a, b) => a.s - b.s); for (const o of D) { const a = o.s - o.w / 2, b = o.s + o.w / 2; box(at, a, y0, y1); if (lv === 0 && o.y > -1) box(a, b, y0, Math.min(o.y, L[0].y) - 0.25); box(a, b, o.y + o.h + 0.45, y1); at = Math.max(at, b); } box(at, e.L, y0, y1); }
  } return out;
}

/** Light in every corner of a room, from the windows and the lamps. */
function light(k, i0, g0, W, wins, lamps, { Y0, Y1, a, h, dark, on }) {
  const B = k.B, { pos, nor, lit, col } = B, A = wins.reduce((s, w) => s + w.A, 0), ratio = A / Math.max(6, a), base = dark ? 0.05 : 0.17 + 0.42 * Math.min(1, ratio / 0.2), P = lamps.reduce((s, l) => s + l.p, 0), amb = Math.min(0.5, 0.1 + 1.25 * P / Math.max(7, a)); let sum = 0; const N = B.n - i0, al = on ? 255 : 0;
  for (let i = i0; i < B.n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = nor[i * 4] / 127, ny = nor[i * 4 + 1] / 127, nz = nor[i * 4 + 2] / 127; let d = 0, l = 0, wall = 9, outd = false;
    for (const e of W) { const pu = x - e.u, pv = z - e.v, s = pu * e.du + pv * e.dv; if (s < -0.02 || s > e.L + 0.02) continue; const n = pu * e.nu + pv * e.nv; if (n < -0.09 && n > -0.45 && e.t >= 0) outd = true; const c = Math.abs(nx * e.nu + nz * e.nv); if (c < 0.5 && n > -0.05 && n < wall) wall = Math.max(0, n); } if (outd) { lit[i * 4] = lit[i * 4 + 1] = 0; continue; }
    for (const w of wins) { const dx = w.u - x, dy = w.y - y, dz = w.v - z, r2 = dx * dx + dy * dy + dz * dz + 0.12, r = Math.sqrt(r2), cw = Math.max(0, -(dx * w.nu + dz * w.nv) / r), cp = Math.max(0, (dx * nx + dy * ny + dz * nz) / r * 0.85 + 0.15); d += w.A * (cw * 0.9 + 0.1) * cp / (3.1416 * r2 + w.A * 0.9); }
    for (const q of lamps) { const dx = q.u - x, dy = q.y - y, dz = q.v - z, r2 = dx * dx + dy * dy + dz * dz + 0.35, r = Math.sqrt(r2), cp = Math.max(0, (dx * nx + dy * ny + dz * nz) / r * 0.8 + 0.2); l += q.p * cp / r2; }
    const cy = Math.min(1, (y - Y0) / 0.5), up = Math.abs(ny), ao = (0.72 + 0.28 * Math.min(1, wall / 0.45)) * (up < 0.5 ? 0.74 + 0.26 * cy : ny < -0.5 && y < Y1 - 0.1 ? 0.6 : 1) * (up < 0.5 ? 0.86 + 0.14 * Math.min(1, (Y1 - y) / 0.5) : 1), D = (base * (0.9 + 0.1 * ny * (ny > 0 ? 1 : 1.6)) + d * 2.3) * ao, Lp = (amb * (0.9 + 0.1 * ny) + l * 0.78) * ao; sum += D; lit[i * 4] = Math.max(1, Math.min(255, Math.sqrt(Math.min(1, D / LMAX)) * 255)); lit[i * 4 + 1] = Math.max(1, Math.min(255, Math.sqrt(Math.min(1, Lp / LMAX)) * 255)); lit[i * 4 + 2] = al;
  } void col; void g0; k.dayMean = N ? sum / N : 0;
}

/** Outside of the whole house with real holes. open(o, edge) -> true: draw nothing there. */
export function buildShell(plan, open) { const S = new Shell(6000); S.id = 65535; const set = new Set(); for (const e of plan.edges) for (const o of e.opens) if (open(o, e)) set.add(o); const P = { ...plan }; drawShell(S, P, 'all', (o) => set.has(o)); return S.done(); }

/** Door leaves in a unit frame: hinge at x = 0, 1 wide, 1 high, 0.04 thick, seen along z. Seed 0 takes the colour of the copy. */
export function leaf(type) {
  const k = new FKit(600), W = 0xffffff, bx = (x, y, w, h, t, c = W, m = 'satin', z = 0) => k.box(w, h, t, { x, y, z, color: c, mat: m, r: 0.003, seed: c === W ? 0 : 9 });
  if (type === 'glass') { for (const x of [0.05, 0.95]) bx(x, 0.5, 0.1, 1, 0.045); bx(0.5, 0.97, 0.8, 0.06, 0.045); bx(0.5, 0.05, 0.8, 0.1, 0.045); k.box(0.8, 0.84, 0.012, { x: 0.5, y: 0.52, z: 0, mat: 'glass', color: W, r: 0 }); }
  else if (type === 'panel' || type === 'front') { bx(0.5, 0.5, 1, 1, 0.03); for (const x of [0.07, 0.5, 0.93]) bx(x, 0.5, 0.14, 1, 0.044); for (const y of [0.05, 0.42, 0.955]) bx(0.5, y, 1, y < 0.1 ? 0.1 : 0.085, 0.043); }
  else if (type === 'gate' || type === 'roller') { const n = type === 'gate' ? 5 : 14; for (let i = 0; i < n; i++) bx(0, (i + 0.5) / n, 1, 1 / n - 0.004, 0.045); return k.done(); } else bx(0.5, 0.5, 1, 1, 0.04);
  for (const z of [1, -1]) { bx(0.93, 0.5, 0.045, 0.085, 0.012, 0xb9bcbe, 'metal', z * 0.027); bx(0.885, 0.512, 0.12, 0.012, 0.014, 0xb9bcbe, 'metal', z * 0.055); } return k.done();
}
