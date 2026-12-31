// Everything that runs along a line: fences, walls, hedges and rails from the map, power lines with their poles, and the wires between them.
import * as THREE from 'three';
import { LINES, PROPS, GC } from './data.js';
import { hash2 } from '../core/math.js';
import { G } from '../core/G.js';
import { acrossStreet } from './solid.js';

/** Puts 2 m panels of one kind along points [[x, z], ...]. h: height factor. face: +1 when the front looks to the right of the direction. ok(x, z): skip a panel. */
export function run(S, name, pts, { h = 1, p = 0, face = 1, ok = null, gap = 0, only = true, base = false, deep = 0, free = false } = {}) {
  let n = 0; for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.35) continue; const k = Math.max(1, Math.round(L / 2)), l = L / k, tx = (bx - ax) / L, tz = (bz - az) / L, yaw = face > 0 ? Math.atan2(-tz, tx) : Math.atan2(tz, -tx), dir = Math.cos(yaw) * tx - Math.sin(yaw) * tz; for (let q = 0; q < k; q++) { const m = (q + 0.5) * l, x = ax + tx * m, z = az + tz * m; if (only && !S.in(x, z) || ok && !ok(x, z, tx, tz)) continue; const ya = S.w.baseAt(x - tx * l / 2, z - tz * l / 2), yb = S.w.baseAt(x + tx * l / 2, z + tz * l / 2); if (free && acrossStreet(x - tx * l / 2, z - tz * l / 2, x + tx * l / 2, z + tz * l / 2, (ya + yb) / 2)) continue; S.bag.put(name, x, (ya + yb) / 2 + (base ? 0 : 0) - deep, z, yaw, { sx: l / 2 - gap, sy: h, sl: (yb - ya) / l * Math.sign(dir), p }); n++; }
  } return n;
}
/** Lines of the map in one tile. solid.js has the colliders for these, unless it says leavesLines: then they can be knocked over too. Generator. */
export function* mapLines(S) {
  const p = S.p, from = S.bag.items.length; for (let q = 0; q < p.lType.length; q++) {
    const ty = LINES[p.lType[q]]; if (ty === 'powerline' || ty === 'pierpoly' || ty === 'cliff' || ty === 'pier' || ty === 'quay') continue; const pts = []; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = p.lStart[q]; i < p.lStart[q + 1]; i++) { const x = p.lPts[i * 2] / 5 + p.X0, z = p.lPts[i * 2 + 1] / 5 + p.Z0; pts.push([x, z]); a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } if (c < S.x0 || a > S.x1 || d < S.z0 || b > S.z1) continue; const v = p.lVal[q] / 10, r = hash2(q, p.k, 3);
    if (ty === 'fence') { const tall = v > 1.6; run(S, tall ? 'chain' : S.style === 'centre' || S.style === 'pose' ? (r < 0.5 ? 'rail' : 'picket') : S.style === 'sea' || S.style === 'work' ? 'chain' : r < 0.4 ? 'chain' : r < 0.75 ? 'rail' : 'picket', pts, { h: tall ? Math.min(2.2, v / 1.55) : 1, free: true }); }
    else if (ty === 'wall') run(S, 'stonewall', pts, { h: Math.max(0.6, Math.min(2.6, (v || 1.1) / 0.98)), free: true }); else if (ty === 'retaining') run(S, 'retain', pts, { h: Math.max(0.5, Math.min(3.5, (v || 1.2) / 1.04)), free: true }); else if (ty === 'hedge') run(S, 'hedge', pts, { h: Math.max(0.8, Math.min(1.8, (v || 1.4) / 1.3)), p: 0x5d7d38, free: true }); else run(S, 'guard', pts, { free: true });
    if (q % 4 === 0) yield;
  } if (!G.solid?.leavesLines) for (let i = from; i < S.bag.items.length; i++) S.bag.items[i].nosolid = true;
}

// ---- power lines, for a whole pack because they are seen from far away -------------------------------------------------------------------
/** Towers, poles and wires of a pack. bag: far bag. -> mesh of the wires or null */
export function power(w, p, bag, mat) {
  const seg = [], at = [], X = (i) => p.pPos[i * 2] / 20 + p.X0, Z = (i) => p.pPos[i * 2 + 1] / 20 + p.Z0; for (let i = 0; i < p.pType.length; i++) { const t = PROPS[p.pType[i]]; if (t === 'tower' || t === 'pole') at.push({ x: X(i), z: Z(i), t, tx: 0, tz: 0 }); else if (t === 'mast') bag.put('mast', X(i), w.baseAt(X(i), Z(i)) - 0.3, Z(i), hash2(i, 1) * 6, { sy: 0.8 + hash2(i, 2) * 0.5 }); }
  const near = (x, z) => { let b = null, d = 16; for (const q of at) { const e = Math.abs(q.x - x) + Math.abs(q.z - z); if (e < d) { d = e; b = q; } } return b; };
  for (let q = 0; q < p.lType.length; q++) { if (LINES[p.lType[q]] !== 'powerline') continue; let was = null, px = 0, pz = 0; for (let i = p.lStart[q]; i < p.lStart[q + 1]; i++) { const x = p.lPts[i * 2] / 5 + p.X0, z = p.lPts[i * 2 + 1] / 5 + p.Z0; let n = near(x, z); if (was || i > p.lStart[q]) { const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1; if (l > 12) { const a = was || { x: px, z: pz, t: n?.t || 'pole', v: 1 }, b = n || { x, z, t: a.t, v: 1 }; for (const o of [a, b]) { const s = Math.sign(o.tx * dx + o.tz * dz) || 1; o.tx = (o.tx || 0) + dx / l * s; o.tz = (o.tz || 0) + dz / l * s; } if (l < 700) seg.push([a, b]); } } was = n; px = x; pz = z; } }
  for (const q of at) { const l = Math.hypot(q.tx, q.tz); q.yaw = l > 0.01 ? Math.atan2(q.tx, q.tz) : hash2(q.x | 0, q.z | 0) * 3; q.y = w.baseAt(q.x, q.z); q.big = q.t === 'tower'; q.h = q.big ? 1 : 0.85 + hash2(q.x | 0, 5) * 0.2; bag.put(q.big ? 'tower' : 'pole', q.x, q.y - 0.2, q.z, q.yaw, { sy: q.big ? 1.1 : q.h }); }
  if (!seg.length) return null; const A = [], B = [], K = []; for (const [a, b] of seg) for (const o of a.big || b.big ? [-4.3, 0, 4.3] : [-0.75, 0, 0.75]) { const e = (q) => { const yaw = q.yaw ?? Math.atan2(b.x - a.x, b.z - a.z), c = Math.cos(yaw), s = Math.sin(yaw), h = q.big || (q.v && (a.big || b.big)) ? 17.7 : 8.85 * (q.h || 0.95); return [q.x + c * o - p.X0, (q.y ?? w.baseAt(q.x, q.z)) - 0.2 + h, q.z - s * o - p.Z0]; }, u = e(a), v = e(b), sg = Math.sign((a.yaw === undefined || b.yaw === undefined) ? 1 : Math.cos(a.yaw - b.yaw)); if (sg < 0) { const yaw = b.yaw + Math.PI, c = Math.cos(yaw), s = Math.sin(yaw); v[0] = b.x + c * o - p.X0; v[2] = b.z - s * o - p.Z0; } A.push(...u); B.push(...v); const L = Math.hypot(u[0] - v[0], u[2] - v[2]); K.push(a.big || b.big ? 0.016 : 0.008, L * L / 6500 + 0.15, 0.09, 0); }
  const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let i = 0; i <= 10; i++) { P.push(-1, i / 10, 0, 1, i / 10, 0); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3)); g.setAttribute('aW', new THREE.InstancedBufferAttribute(new Float32Array(K), 4)); g.instanceCount = A.length / 3; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1024, 60, 1024), 1500);
  const m = new THREE.Mesh(g, mat); m.position.set(p.X0, 0, p.Z0); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = false; m.name = 'street wires'; return m;
}
void GC;
