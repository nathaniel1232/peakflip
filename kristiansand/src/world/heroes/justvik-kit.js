// Tools shared by the places in Justvik: a frame for each place, one picture with all painted and written things, walls with real openings,
// nets and fences, ground that follows the terrain, doors and colliders.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { U, patchMaterial } from '../../render/globals.js';
import { limitShadow } from '../../render/shadows.js';
import { Kit, kitMat } from '../../core/kit.js';
import { Shell, SK } from '../shell.js';
import { WALL } from '../plan.js';
import { earcut } from '../../../vendor/earcut.js';
import { groundMesh } from '../groundmesh.js';
import { FKit } from '../interior-kit.js';
import { roomMesh } from '../interior-mat.js';
import { F as FURN, SIZE as FSIZE, SOFT } from '../furniture.js';
import { PACK, HALF, NP, TILE, NT, GC } from '../data.js';

/** Club green, white and the black of the shorts. The shade is a guess, the club only says green. */
export const GREEN = 0x0b7a3b, WHITE = 0xf3f3ee, BLACK = 0x16181a;

/** The pitch: half length, half width, half goal, height of the bar, depth of the net at the top and on the ground, radius of the posts. */
export const HL = 50.1, HW = 28.7, GW = 3.66, GH = 2.44, D0 = 0.85, D1 = 2.05, PR = 0.06;

// ---- frames -------------------------------------------------------------------------------------------------------------------------
/** A place with its own axes: local x and z on the ground, turned by rot like object.rotation.y. */
export class Frame {
  constructor(x, y, z, rot = 0) { this.x = x; this.y = y; this.z = z; this.rot = rot; this.c = Math.cos(rot); this.s = Math.sin(rot); }
  wx(u, v) { return this.x + u * this.c + v * this.s; } wz(u, v) { return this.z - u * this.s + v * this.c; }
  /** local -> [x, z] in the world */
  w(u, v) { return [this.wx(u, v), this.wz(u, v)]; }
  /** world -> [u, v] */
  l(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
  /** Spot for people: x, y, z, rot. yaw is local. */
  spot(u, v, yaw = 0, y = 0, o = {}) { return { x: this.wx(u, v), y: this.y + y, z: this.wz(u, v), rot: this.rot + yaw, ...o }; }
  group() { const g = new THREE.Group(); g.position.set(this.x, this.y, this.z); g.rotation.y = this.rot; return g; }
  /** Metres of the bare ground above this frame's zero. */
  g(u, v) { return G.world.baseAt(this.wx(u, v), this.wz(u, v)) - this.y; }
}
/** Everything solid of one place, put up and taken away together. Coordinates are local to the frame. */
export class Solids {
  constructor(f) { this.f = f; this.defs = []; this.live = []; this.on = false; }
  _add(d) { this.defs.push(d); if (this.on) this._make(d); return d; }
  /** Box: middle u, y (from the frame), v, half sizes, local yaw. */
  box(u, y, v, hx, hy, hz, ry = 0, o = {}) { return this._add({ k: 'box', u, y, v, hx, hy, hz, ry, o }); }
  /** Wall from a to b, y0..y1, half thickness t. */
  wall(ax, az, bx, bz, y0, y1, t = 0.1, o = {}) { const L = Math.hypot(bx - ax, bz - az); if (L < 0.03 || y1 - y0 < 0.02) return null; return this.box((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2, t, (y1 - y0) / 2, L / 2, Math.atan2(bx - ax, bz - az), o); }
  post(u, v, r, y0, y1, o = {}) { return this._add({ k: 'cyl', u, v, r, y0, y1, o }); }
  /** Level floor, a rectangle w (local x) by d (local z). */
  floor(u, v, w, d, y, surface, ry = 0, hole = null) { return this._add({ k: 'floor', u, v, w, d, y, surface, ry, hole }); }
  poly(pts, y, surface) { return this._add({ k: 'poly', pts, y, surface }); }
  /** Slope between two local points [u, y, v]. */
  ramp(a, b, w, surface, ext = 0) { return this._add({ k: 'ramp', a, b, w, surface, ext }); }
  /** Any walkable patch: height(u, v) -> metres above the frame or -Infinity, within u0..u1, v0..v1 */
  patch(u0, v0, u1, v1, surface, height) { return this._add({ k: 'patch', u0, v0, u1, v1, surface, height }); }
  _make(d) {
    const f = this.f, P = G.physics, W = G.world; let c = null, un;
    if (d.k === 'box') { c = P.addBox({ x: f.wx(d.u, d.v), y: f.y + d.y, z: f.wz(d.u, d.v), rot: f.rot + d.ry, hx: d.hx, hy: d.hy, hz: d.hz, tag: 'wall', ...d.o }); un = () => P.remove(c); }
    else if (d.k === 'cyl') { c = P.addCylinder({ x: f.wx(d.u, d.v), z: f.wz(d.u, d.v), y0: f.y + d.y0, y1: f.y + d.y1, r: d.r, ...d.o }); un = () => P.remove(c); }
    else if (d.k === 'floor') { const m = d.hole; c = W.addPlatform({ x: f.wx(d.u, d.v), z: f.wz(d.u, d.v), rot: f.rot + d.ry, w: d.w, d: d.d, y: f.y + d.y, surface: d.surface, hole: m }); un = () => W.removePatch(c); }
    else if (d.k === 'poly') { c = W.addFloor(d.pts.map((p) => f.w(p[0], p[1])), f.y + d.y, { surface: d.surface }); un = () => W.removePatch(c); }
    else if (d.k === 'ramp') { const p = (q) => [f.wx(q[0], q[2]), f.y + q[1], f.wz(q[0], q[2])]; c = W.addRamp({ a: p(d.a), b: p(d.b), w: d.w, surface: d.surface, ext: d.ext }); un = () => W.removePatch(c); }
    else { const C = [f.w(d.u0, d.v0), f.w(d.u1, d.v0), f.w(d.u1, d.v1), f.w(d.u0, d.v1)], X = C.map((q) => q[0]), Z = C.map((q) => q[1]); c = W.addPatch({ minX: Math.min(...X), maxX: Math.max(...X), minZ: Math.min(...Z), maxZ: Math.max(...Z), surface: d.surface, height: (x, z) => { const dx = x - f.x, dz = z - f.z, u = dx * f.c - dz * f.s, v = dx * f.s + dz * f.c; if (u < d.u0 || u > d.u1 || v < d.v0 || v > d.v1) return -Infinity; const h = d.height(u, v); return h === -Infinity ? h : f.y + h; } }); un = () => W.removePatch(c); }
    d.live = c; this.live.push([d, un]);
  }
  set(on) { if (on === this.on) return; this.on = on; if (on) for (const d of this.defs) this._make(d); else { for (const [d, un] of this.live) { un(); d.live = null; } this.live.length = 0; } }
  /** Takes one part away for good. */
  drop(d) { const i = this.defs.indexOf(d); if (i >= 0) this.defs.splice(i, 1); const k = this.live.findIndex((q) => q[0] === d); if (k >= 0) { this.live[k][1](); this.live.splice(k, 1); d.live = null; } }
}

// ---- the picture with everything painted or written ---------------------------------------------------------------------------------------
const SIZE = 2048;
/** One canvas for all signs, boards, paintings and posters of Justvik. put() once per picture, before the first card is made. */
class Art {
  constructor() { this.map = {}; this.y = 4; this.rows = []; this.queue = null; }
  start() { if (this.cv) return; this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = SIZE; const c = this.c = this.cv.getContext('2d'); c.fillStyle = '#8d8f8c'; c.fillRect(0, 0, SIZE, SIZE); const t = this.tex = new THREE.CanvasTexture(this.cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  /** Reserves w x h pixels and paints them: draw(c, w, h) with the corner at 0, 0. */
  put(id, w, h, draw) {
    if (this.map[id]) return this.map[id]; if (this.queue) { this.queue.push([id, w, h, draw]); return null; } this.start(); let r = this.rows.find((q) => q.h >= h && q.x + w + 4 <= SIZE); if (!r) { this.rows.push(r = { x: 4, y: this.y, h }); this.y += h + 6; if (this.y > SIZE) console.warn('justvik: the picture is full', id, w, h); }
    const c = this.c, x = r.x, y = r.y; c.save(); c.beginPath(); c.rect(x - 2, y - 2, w + 4, h + 4); c.clip(); c.translate(x, y); c.textBaseline = 'middle'; c.textAlign = 'center'; draw(c, w, h); c.restore(); r.x += w + 6; this.tex.needsUpdate = true;
    return this.map[id] = { u0: (x + 0.5) / SIZE, v0: 1 - (y + h - 0.5) / SIZE, u1: (x + w - 0.5) / SIZE, v1: 1 - (y + 0.5) / SIZE, a: w / h };
  }
  /** Collects what fn puts and packs it, tall pictures first. */
  batch(fn) { this.queue = []; fn(); const q = this.queue.sort((a, b) => b[2] - a[2]); this.queue = null; for (const a of q) this.put(...a); }
  get mat() { if (!this._m) { this.start(); this._m = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.62, side: THREE.DoubleSide }); this._m.name = 'jv-art'; } return this._m; }
}
export const ART = new Art();
export const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
/** Words that always fit: size in px, shrunk when wider than max. */
export function words(c, t, x, y, px, max = 1e9, col = null, weight = 700, align = 'center') { if (col) c.fillStyle = col; c.textAlign = align; c.font = `${weight} ${px}px ${FONT}`; const w = c.measureText(t).width; if (w > max) c.font = `${weight} ${Math.floor(px * max / w)}px ${FONT}`; c.fillText(t, x, y); }
/** Flat pieces with a picture from ART, all in one mesh. */
export class Cards {
  constructor() { this.p = []; this.n = []; this.t = []; }
  /** Four corners as seen from the front: left low, right low, right high, left high. */
  quad(id, a, b, c, d, r = null) { const q = ART.map[id]; if (!q) { console.warn('justvik: no picture', id); return this; } const [u0, v0, u1, v1] = r ? [q.u0 + (q.u1 - q.u0) * r[0], q.v0 + (q.v1 - q.v0) * r[1], q.u0 + (q.u1 - q.u0) * r[2], q.v0 + (q.v1 - q.v0) * r[3]] : [q.u0, q.v0, q.u1, q.v1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; for (const [k, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]]) { this.p.push(...k); this.n.push(nx, ny, nz); this.t.push(u, v); } return this; }
  /** Upright board: middle x, z, lower edge y, width, height, yaw it looks towards. */
  up(id, x, y, z, w, h, yaw = 0, tilt = 0) { const c = Math.cos(yaw) * w / 2, s = -Math.sin(yaw) * w / 2, dx = Math.sin(yaw) * tilt, dz = Math.cos(yaw) * tilt; return this.quad(id, [x - c, y, z - s], [x + c, y, z + s], [x + c - dx, y + h, z + s - dz], [x - c - dx, y + h, z - s - dz]); }
  /** Lying on something. */
  flat(id, x, y, z, w, d, yaw = 0) { const c = Math.cos(yaw), s = -Math.sin(yaw), P = (u, v) => [x + u * c - v * s, y, z + u * s + v * c]; return this.quad(id, P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)); }
  build(cascade = 1) { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); const m = new THREE.Mesh(g, ART.mat); m.receiveShadow = true; m.name = 'jv-art'; return limitShadow(m, cascade); }
}

// ---- small solids: sharp and cheap versions of the kit --------------------------------------------------------------------------------------
/** Box with flat sides, 12 triangles: middle x, z, lower edge y. */
export const bx = (k, w, h, d, x, y, z, color, mat = 'matte', ry = 0, o = {}) => k.box(w, h, d, { x, y: y + h / 2, z, ry, color, mat, r: 0, ...o });
/** Round bar from a to b. */
export function bar(k, a, b, r, color, mat = 'dull', n = 6) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-3, q = Math.hypot(dx, dz), g = new THREE.CylinderGeometry(r, r, L, n, 1, n < 6); g.rotateX(Math.atan2(q, dy)); g.rotateY(Math.atan2(dx, dz)); return k.geo(g, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, color, mat }); }
/** Kit -> group with shadows only in the near maps. */
const NEXT = { metal: 'dull', gloss: 'satin', cloth: 'matte', wood: 'satin', matte: 'satin', dull: 'satin' };
export function kitGroup(k, cascade = 1) {
  for (const m of ['metal', 'gloss', 'cloth', 'wood', 'matte', 'dull']) { const l = k.parts.get(m), t = k.parts.get(NEXT[m]); if (l && t && l.reduce((a, q) => a + q.attributes.position.count, 0) < 1500) { t.push(...l); k.parts.delete(m); } } // a few triangles are not worth a draw call
  const g = k.build(); g.traverse((m) => { if (m.isMesh) { if (cascade < 3) limitShadow(m, cascade); if (m.material === kitMat('glow')) { m.castShadow = false; } } }); return g; }
export { Kit, kitMat, Shell, SK, WALL, FKit, FURN };

// ---- walls with openings ---------------------------------------------------------------------------------------------------------------
/** Clear glass, one material for all of Justvik. */
export const GLASS = new THREE.MeshPhysicalMaterial({ color: 0xbfd0cf, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }); GLASS.name = 'jv-glass';
/** Coloured church glass: glows with the light behind it. */
export const STAINED = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.86, depthWrite: false }), { key: 'jv-stained', fragment: { emissivemap_fragment: 'totalEmissiveRadiance += vColor.rgb * ( uSkyAmb * .55 + uSunCol * .10 * slCloudSun( vSLWorld ) + uNight * vec3( .35, .27, .16 ) );' } });
export class Panes { constructor() { this.p = []; this.n = []; this.c = []; }
  quad(a, b, c, d, col = null) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; const q = col ? new THREE.Color(col) : null; for (const k of [a, b, c, a, c, d]) { this.p.push(...k); this.n.push(nx / l, ny / l, nz / l); if (q) this.c.push(q.r, q.g, q.b); } }
  tri(a, b, c, col) { const q = new THREE.Color(col); let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); const l = Math.hypot(nx, ny, nz) || 1; for (const k of [a, b, c]) { this.p.push(...k); this.n.push(nx / l, ny / l, nz / l); this.c.push(q.r, q.g, q.b); } }
  build(mat = GLASS) { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); const m = new THREE.Mesh(g, mat); m.renderOrder = 2; m.name = 'jv-panes'; return m; } }
/**
 * Draws the walls of a building you can walk into, from the same material as all other houses. Outline points turn from x towards z, outside is on the
 * side of (tz, -tx) of an edge, exactly like plan.js.
 *   const h = new Walls(S, K, panes, solids); h.outline(points, 0, 4, { 3: [{ s, w, y, h, k: 'door' }] }, { t: .3, out: [skin, colour], in: [skin, colour] })
 * Openings: s = middle along the edge, w, h, y = lower edge. k: 'window' | 'glass' (frame and clear pane) | 'door' (frame, no leaf) | 'fake' (flat window with a painted room) | 'hole'.
 * o.tex: [distance of the joints in 5 cm, FACE style, storey height, height of the first floor] for walls of panels.
 */
export class Walls {
  constructor(S, K, panes, solids) { this.S = S; this.K = K; this.P = panes; this.X = solids; this.frame = 0x3b3f42; this.doors = []; }
  outline(v, y0, y1, opens = {}, o = {}) {
    const n = v.length, t = o.t ?? 0.3, E = []; for (let i = 0; i < n; i++) { const a = v[i], b = v[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; E.push({ a, b, L, tx, tz, nx: tz, nz: -tx }); }
    const I = v.map((p, i) => { const e = E[(i + n - 1) % n], f = E[i], d = e.nx * f.nx + e.nz * f.nz, k = t / Math.max(0.2, 1 + d); return [p[0] - (e.nx + f.nx) * k, p[1] - (e.nz + f.nz) * k]; });
    for (let i = 0; i < n; i++) if (!o.skip?.includes(i)) this.edge(E[i], I[i], I[(i + 1) % n], y0, y1, opens[i] || [], { t, ...o }); return I;
  }
  /** A free wall from a to b with both faces, for partitions. */
  part(a, b, y0, y1, opens = [], o = {}) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, t = o.t ?? 0.12, e = { a, b, L, tx, tz, nx: tz, nz: -tx }; this.edge(e, [a[0] - e.nx * t, a[1] - e.nz * t], [b[0] - e.nx * t, b[1] - e.nz * t], y0, y1, opens, { t, ...o }); }
  edge(e, ia, ib, y0, y1, opens, o) {
    const { S, K } = this, t = o.t, [os, oc] = o.out, [is, ic] = o.in || o.out, O = [...opens].sort((p, q) => p.s - q.s); if (e.L < 0.02) return;
    const on = (s, y, d = 0) => [e.a[0] + e.tx * s + e.nx * d, y, e.a[1] + e.tz * s + e.nz * d], s0i = (ia[0] - e.a[0]) * e.tx + (ia[1] - e.a[1]) * e.tz, s1i = (ib[0] - e.a[0]) * e.tx + (ib[1] - e.a[1]) * e.tz;
    const out = (a, b, p, q) => { if (b - a > 1e-3 && q - p > 1e-3) { const x = o.tex; if (x) S.set(os, SK.WALL, oc, x[0], x[1]).size(0, x[2], o.seed || 0, x[3]); else S.set(os, SK.WALL, oc, o.seed || 0); S.quad(on(b, p), on(a, p), on(a, q), on(b, q), e.L - b, p - y0 + (o.v0 || 0)); if (x) S.size(); } }, inn = (a, b, p, q) => { a = a <= 1e-6 ? s0i : a; b = b >= e.L - 1e-6 ? s1i : b; if (b - a > 1e-3 && q - p > 1e-3 && !o.noIn) { S.set(is, SK.WALL, ic, o.seed || 0); S.quad(on(a, p, -t), on(b, p, -t), on(b, q, -t), on(a, q, -t), a, p - y0 + 1); } };
    const both = (a, b, p, q) => { out(a, b, p, q); inn(a, b, p, q); }, hit = (a, b, p, q, thin) => { if (!o.soft && b - a > 0.05 && q - p > 0.05) this.X?.wall(...at2(on((a), 0, -t / 2)), ...at2(on(b, 0, -t / 2)), p, q, t / 2, thin ? { thin: true } : {}); };
    let s = 0; for (const h of O) {
      if (h.k === 'fake') continue; const a = h.s - h.w / 2, b = h.s + h.w / 2, y = h.y || y0, T = Math.min(y1, y + h.h); both(s, a, y0, y1); hit(s, a, y0 - 0.6, y1); both(a, b, y0, y); both(a, b, T, y1); hit(a, b, y0 - 0.6, y); hit(a, b, T, y1); s = b;
      S.set(o.rev?.[0] ?? is, SK.WALL, o.rev?.[1] ?? ic); S.quad(on(a, y, 0), on(a, y, -t), on(a, T, -t), on(a, T, 0), 0, 1); S.quad(on(b, y, -t), on(b, y, 0), on(b, T, 0), on(b, T, -t), 0, 1); S.quad(on(a, T, 0), on(a, T, -t), on(b, T, -t), on(b, T, 0), 0, 1); if (y > y0 + 0.01) S.quad(on(a, y, -t), on(a, y, 0), on(b, y, 0), on(b, y, -t), 0, 1);
      if (h.k === 'hole') continue; const fr = h.frame ?? o.frame ?? this.frame, d = -t * 0.45, f = h.fw ?? 0.06, ry = Math.atan2(-e.tz, e.tx), B = (p, q, w, hh, dd = 0.07) => { const m = on(p, 0, d); bx(K, w, hh, dd, m[0], q, m[2], fr, 'satin', ry); };
      B(a + f / 2, y, f, T - y); B(b - f / 2, y, f, T - y); B(h.s, T - f, h.w, f); if (h.k !== 'door') B(h.s, y, h.w, f); const nx = h.nx || 1, ny = h.ny || 1; for (let i = 1; i < nx; i++) B(a + h.w * i / nx, y, f * 0.8, T - y); if (h.k !== 'door') for (let i = 1; i < ny; i++) B(h.s, y + (T - y) * i / ny - f * 0.4, h.w, f * 0.8);
      if (h.k === 'door') { if (h.top) { B(h.s, y + h.top, h.w, f); this.P?.quad(on(b, y + h.top, d), on(a, y + h.top, d), on(a, T, d), on(b, T, d)); } const g = on(h.s, 0, 0); this.doors.push({ u: g[0], v: g[2], yaw: Math.atan2(e.nx, e.nz), w: h.w - f * 2, h: (h.top || T - y) - f, y, d: t, id: h.id, o: h }); }
      else { if (h.pane) h.pane(this, on, a + f, b - f, y + f, T - f, d); else this.P?.quad(on(b, y, d), on(a, y, d), on(a, T, d), on(b, T, d)); hit(a, b, y, T, true); }
    }
    both(s, e.L, y0, y1); hit(s, e.L, y0 - 0.6, y1);
    for (const h of O) if (h.k === 'fake') { const a = h.s - h.w / 2, b = h.s + h.w / 2, y = h.y || y0; if (h.rec) S.set(h.pane ?? 1, SK.WINDOW, oc, (h.s * 13) & 255, (h.fr ?? 2) << 2, h.rec << 4); else S.set(h.pane ?? 1, h.shop ? SK.SHOP : SK.WINDOW, h.frame ?? o.frame ?? 0x44484b, o.seed || 0, 0); S.size(h.w, h.h, h.s * 13 + (o.seed || 0), h.lv || 0); S.quad(on(b, y, 0.03), on(a, y, 0.03), on(a, y + h.h, 0.03), on(b, y + h.h, 0.03), 0, 0); S.size(); }
  }
}
const at2 = (p) => [p[0], p[2]];
/** Level face from an outline, up = true seen from above. */
export function slab(S, v, y, up = true, u0 = 0) { const f = []; for (const p of v) f.push(p[0], p[1]); const T = earcut(f), i0 = S.n; for (const p of v) S.v(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0] + u0, p[1] + 50); for (let i = 0; i < T.length; i += 3) { const a = v[T[i]], b = v[T[i + 1]], c = v[T[i + 2]], ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; if (ccw === up) S.tri(i0 + T[i], i0 + T[i + 2], i0 + T[i + 1]); else S.tri(i0 + T[i], i0 + T[i + 1], i0 + T[i + 2]); } }
/** Shell geometry in a frame's group. The tile meshes sit on a corner of their pack, so the number given here must not be hidden by anybody. */
export function shellGroup(S, id = 0, cascade = 3) { const g = S.done(); g.bid.fill(id & 4095); return G.houses.mesh(g, cascade); }

/** Furniture drawn with an FKit: gives the group of meshes, and a collider for everything that stands on the floor. */
export function furnish(k, X = null, cascade = 0) { if (X) for (const t of k.things) { if (SOFT.has(t.n) || t.o?.soft) continue; const z = FSIZE[t.n]; if (!z) continue; const w = t.o?.w ?? z[0], d = t.o?.d ?? z[1], h = t.o?.h ?? z[2]; X.box(t.x, t.y + h / 2, t.z, w / 2, h / 2, d / 2, t.yaw, { thin: h < 1.3 }); } return roomMesh(k.done(), cascade); }

// ---- doors ------------------------------------------------------------------------------------------------------------------------------
/** Door leaves that open for whoever comes near. d: entry of Walls.doors. kind: 'swing' one or two leaves, 'slide' glass doors that glide apart. */
export class Doors {
  constructor(f, group) { this.f = f; this.group = group; this.list = []; }
  add(d, { kind = 'swing', color = 0x7a5a3a, glass = false, both = d.w > 1.35, locked = false, name = '' } = {}) {
    const f = this.f, D = { d, kind, k: 0, want: 0, leaves: [], col: null, locked, x: f.wx(d.u - Math.sin(d.yaw) * d.d / 2, d.v - Math.cos(d.yaw) * d.d / 2), z: f.wz(d.u - Math.sin(d.yaw) * d.d / 2, d.v - Math.cos(d.yaw) * d.d / 2), y: f.y + d.y, name }, w = both ? d.w / 2 : d.w;
    for (const s of both ? [-1, 1] : [1]) { const k = new Kit(), g0 = new THREE.Group(), H = d.h - 0.03; if (glass) { for (const q of [0.035, w - 0.035]) bx(k, 0.07, H, 0.045, -s * q, 0.015, 0, color, 'satin'); bx(k, w - 0.1, 0.1, 0.045, -s * w / 2, 0.015, 0, color, 'satin'); bx(k, w - 0.1, 0.08, 0.045, -s * w / 2, H - 0.065, 0, color, 'satin'); bx(k, w - 0.1, 0.05, 0.045, -s * w / 2, 1.0, 0, color, 'satin'); const P = new Panes(); P.quad([-s * 0.05, 0.1, 0], [-s * (w - 0.05), 0.1, 0], [-s * (w - 0.05), H - 0.06, 0], [-s * 0.05, H - 0.06, 0]); g0.add(P.build()); } else { bx(k, w - 0.01, H, 0.05, -s * w / 2, 0.015, 0, color, 'wood'); for (const y of [0.25, 1.15]) bx(k, w - 0.3, 0.75, 0.062, -s * w / 2, y, 0, color, 'satin'); } if (kind === 'swing') for (const z of [-0.055, 0.055]) { bx(k, 0.13, 0.022, 0.022, -s * (w - 0.13), 1.02, z, 0xb9bcbd, 'metal'); }
      g0.add(kitGroup(k, 0)); g0.position.set(d.u - Math.sin(d.yaw) * d.d * 0.45 + Math.cos(d.yaw) * s * d.w / 2, d.y, d.v - Math.cos(d.yaw) * d.d * 0.45 - Math.sin(d.yaw) * s * d.w / 2); g0.rotation.y = d.yaw; g0.userData.s = s; g0.userData.home = g0.position.clone(); this.group.add(g0); D.leaves.push(g0); }
    this.list.push(D); this._wall(D, true); return D;
  }
  _wall(D, on) { const d = D.d, f = this.f; if (on && !D.col) D.col = G.physics.addBox({ x: D.x, z: D.z, y: D.y + d.h / 2, rot: f.rot + d.yaw, hx: d.w / 2, hy: d.h / 2, hz: 0.05, tag: 'door', thin: true }); else if (!on && D.col) { G.physics.remove(D.col); D.col = null; } }
  update(dt) {
    const p = G.player; for (const D of this.list) {
      let want = 0; if (!D.locked) { if (p && Math.abs(p.y - D.y) < 2 && Math.hypot(p.x - D.x, p.z - D.z) < 2.1) want = 1; else if ((D.t = (D.t || 0) - dt) <= 0) { D.t = 0.3; D.ai = 0; G.physics.actorsNear(D.x, D.z, 1.4, (a) => { if (a.type === 'char') D.ai = 1; }); want = D.ai; } else want = D.ai || 0; }
      if (want && !D.want) { G.audio?.play?.('door_open', { x: D.x, y: D.y + 1, z: D.z, vol: 0.4 }); if (p) { const f = this.f, nx = f.c * Math.sin(D.d.yaw) + f.s * Math.cos(D.d.yaw), nz = -f.s * Math.sin(D.d.yaw) + f.c * Math.cos(D.d.yaw); D.side = (p.x - D.x) * nx + (p.z - D.z) * nz > 0 ? -1 : 1; } } D.want = want; if (D.k === want) continue; D.k += Math.sign(want - D.k) * Math.min(Math.abs(want - D.k), dt * (D.kind === 'slide' ? 1.9 : 2.4)); this._wall(D, D.k < 0.35); const e = D.k * D.k * (3 - 2 * D.k);
      for (const g of D.leaves) { const s = g.userData.s, h = g.userData.home; if (D.kind === 'slide') g.position.set(h.x + Math.cos(D.d.yaw) * s * e * D.d.w * 0.46, h.y, h.z - Math.sin(D.d.yaw) * s * e * D.d.w * 0.46); else g.rotation.y = D.d.yaw + s * (D.side || 1) * e * 1.65; }
    }
  }
  free() { for (const D of this.list) { this._wall(D, false); } this.list.length = 0; }
}

// ---- nets and fences ----------------------------------------------------------------------------------------------------------------------
/** Everything made of string or wire. Attribute aN: size of a mesh, thickness, turned 45 degrees. uv in metres. Far away the threads melt into a dither. */
export const NET = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), { key: 'jv-net', vertexPars: 'attribute vec3 aN; varying vec3 vNt; varying vec2 vNu;', vertex: { begin_vertex: 'vNt = aN; vNu = uv;' }, fragmentPars: 'varying vec3 vNt; varying vec2 vNu;', fragment: { map_fragment: `{ vec2 p = vNu / vNt.x; if ( vNt.z > .5 ) p = vec2( p.x + p.y, p.x - p.y ) * .7071; vec2 w = max( fwidth( p ), vec2( 1e-4 ) ), d = .5 - abs( fract( p ) - .5 ); float t = vNt.y / vNt.x * .5; vec2 c = clamp( ( vec2( t ) + w * .5 - d ) / w, 0., 1. ) * min( vec2( 1. ), vec2( t * 2. ) / w + .35 ); c = mix( c, vec2( t * 2. ), smoothstep( .35, .9, w ) ); float a = 1. - ( 1. - c.x ) * ( 1. - c.y ); if ( a < slIGN( gl_FragCoord.xy ) ) discard; }` } });
export class Nets {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.a = []; }
  /** a b c d as in Cards.quad. cell: metres between threads, wire: thickness. */
  quad(a, b, c, d, { cell = 0.12, wire = 0.004, turn = 0, color = 0xe8e8e2 } = {}) { const L = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), w = L(a, b), h = L(a, d), w2 = L(d, c), q = new THREE.Color(color), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; for (const [k, u, v] of [[a, 0, 0], [b, w, 0], [c, w2, h], [a, 0, 0], [c, w2, h], [d, 0, h]]) { this.p.push(...k); this.n.push(nx / l, ny / l, nz / l); this.t.push(u, v); this.c.push(q.r, q.g, q.b); this.a.push(cell, wire, turn); } return this; }
  build() { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3], ['aN', this.a, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); const m = new THREE.Mesh(g, NET); m.receiveShadow = true; m.name = 'jv-net'; return m; }
}

// ---- ground ------------------------------------------------------------------------------------------------------------------------------------
const NONE = new Uint32Array(65), cross = (p, i, j) => p[i][0] * p[j][1] - p[j][0] * p[i][1];
/**
 * Extra ground on top of the tiles, with the same material and the same heights. layers: [{ up: metres above the ground, min: never lower than this height, polys: [{ c: GC class, v: [[x, z], ...] }] }]
 * Gives meshes per tile, the class map of the tiles is corrected too so feet, wheels and trees know about it.
 */
export class Overlay {
  constructor(layers, mat = null) { this.layers = layers; this.mat = mat; this.maps = new Map(); this.meshes = []; this.tiles = new Set(); for (const l of layers) for (const q of l.polys) for (const [x, z] of q.v) this.tiles.add(Math.floor((z + HALF) / TILE) * NT + Math.floor((x + HALF) / TILE)); }
  /** Needs the pack of the place to be loaded. */
  async build() {
    const g = new THREE.Group(); let first = true; for (const id of this.tiles) { if (!first) await new Promise((r) => setTimeout(r)); first = false; // one tile per frame, no hitch
      const ti = id % NT, tj = (id / NT) | 0, k = (tj >> 3) * NP + (ti >> 3), p = G.world.packs[k]; if (!p) continue; const n = (tj & 7) * 8 + (ti & 7), X = ti * TILE - HALF, Z = tj * TILE - HALF; let map = this.maps.get(id); const fresh = !map; if (fresh) this.maps.set(id, map = new Uint8Array(512 * 512)); const parts = [];
      for (const l of this.layers) { const T = new Uint32Array(65), cls = [], ring = [0], start = [0], pts = []; for (const q of l.polys) { let a = 0; for (let i = 0; i < q.v.length; i++) a += cross(q.v, i, (i + 1) % q.v.length); if (!q.v.some(([x, z]) => x > X - 60 && x < X + TILE + 60 && z > Z - 60 && z < Z + TILE + 60)) continue; const v = a > 0 ? q.v : [...q.v].reverse(); for (const [x, z] of v) pts.push((x - X) * 100, (z - Z) * 100); start.push(pts.length / 2); cls.push(q.c); ring.push(start.length - 1); } if (!cls.length) continue; for (let i = n + 1; i < 65; i++) T[i] = cls.length;
        const m = groundMesh({ k, H: p.H, cover: p.cover, gTile: T, gCls: cls, gRing: ring, gStart: start, gPts: pts, bTile: NONE }, n, 4); m.idx = m.idx.subarray(0, m.idx.length - 4 * 64 * 6); if (!m.idx.length) continue; // the last triangles are the curtain round the tile
        for (let i = 0; i < m.pos.length / 3; i++) { const y = m.pos[i * 3 + 1]; if (l.min !== undefined && y < l.min) { m.pos[i * 3 + 1] = l.min; m.nor[i * 4] = m.nor[i * 4 + 2] = 0; m.nor[i * 4 + 1] = 32767; } m.pos[i * 3 + 1] += l.up; } if (fresh) for (let i = 0; i < map.length; i++) if (m.map[i]) map[i] = m.map[i]; parts.push(m); }
      if (!parts.length) continue; const m = G.ground.mesh(join(parts)); if (this.mat) m.material = this.mat; m.position.set(X, 0, Z); m.castShadow = false; m.name = 'jv-ground'; g.add(m); this.apply(id);
    } return g;
  }
  /** Class map of the tile, and no grass blades where there is none any more. */
  apply(id) {
    const m = this.maps.get(id), w = G.world.maps[id]; if (!m || !w) return; for (let i = 0; i < m.length; i++) if (m[i]) w[i] = m[i];
    const g = G.stream.tiles.get(id)?.ground?.geometry.userData.grow; if (g) for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const a = (j * 2) * 512 + i * 2; let c = 0; for (const q of [a, a + 1, a + 512, a + 513]) c = m[q] === GC.GRASS ? c || 7 : m[q] || c; if (c) g[j * TILE + i] = c === GC.GRASS ? 32 + 24 : 0; }
  }
}
function join(P) { if (P.length === 1) { const { pos, nor, mat, cov, idx } = P[0]; return { pos, nor, mat, cov, idx }; } const o = {}; for (const [k, C] of [['pos', Float32Array], ['nor', Int16Array], ['mat', Uint8Array], ['cov', Uint8Array]]) { let n = 0; for (const p of P) n += p[k].length; const a = o[k] = new C(n); n = 0; for (const p of P) { a.set(p[k], n); n += p[k].length; } } let n = 0, v = 0; for (const p of P) n += p.idx.length; o.idx = new Uint32Array(n); n = 0; for (const p of P) { for (let i = 0; i < p.idx.length; i++) o.idx[n + i] = p.idx[i] + v; n += p.idx.length; v += p.pos.length / 3; } return o; }
/** Outline of a band along a line, w metres wide, for paths. */
export function band(pts, w) { const L = [], R = []; for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; L.push([pts[i][0] - dz / l * w / 2, pts[i][1] + dx / l * w / 2]); R.push([pts[i][0] + dz / l * w / 2, pts[i][1] - dx / l * w / 2]); } return [...L, ...R.reverse()]; }

// ---- lamps that go on at dusk ----------------------------------------------------------------------------------------------------------------------
/** Lamp glass: dark by day, bright after dusk. */
export const LAMP = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), { key: 'jv-lamp', fragment: { emissivemap_fragment: 'totalEmissiveRadiance += vColor.rgb * smoothstep( .25, .6, uNight ) * 7.;' } }); LAMP.name = 'jv-lamp';
export const night = () => U.uNight.value;
/** Real lights, only while they are needed. */
export class LightSet { constructor(defs) { this.defs = defs; this.on = null; } set(on) { if (on === !!this.on) return; if (on) this.on = this.defs.map((d) => G.lights?.request(d)); else { for (const l of this.on) l?.free(); this.on = null; } } }
export { GC, THREE, G, U, patchMaterial, limitShadow, PACK };
