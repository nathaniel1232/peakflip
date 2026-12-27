// Building meshes from simple shapes: every part gets its own colour, parts of one material end up in a single draw call.
//   const k = new Kit(); k.box(1, .2, .5, { y: .1, color: 0x884422, r: .02 }); k.cyl(.1, .1, 1, { x: .4, mat: 'metal' }); const group = k.build();
import * as THREE from 'three';

const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), N = new THREE.Vector3(), V = new THREE.Vector3();
/** Box with rounded edges. seg 0 = sharp. */
export function roundBox(w, h, d, r = 0.02, seg = 1) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4); if (r <= 0.0005 || seg < 1) return new THREE.BoxGeometry(w, h, d); const s = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, s, s, s).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, half = 0.5 / s, bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r;
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const sx = Math.sign(V.x), sy = Math.sign(V.y), sz = Math.sign(V.z); N.set(V.x - sx * (0.5 - half), V.y - sy * (0.5 - half), V.z - sz * (0.5 - half)); if (Math.abs(V.x) < 0.5 - half) N.x = 0; if (Math.abs(V.y) < 0.5 - half) N.y = 0; if (Math.abs(V.z) < 0.5 - half) N.z = 0; N.normalize(); p.setXYZ(i, bx * sx * (Math.abs(V.x) < 0.5 - half ? Math.abs(V.x) / (0.5 - half) : 1) + N.x * r, by * sy * (Math.abs(V.y) < 0.5 - half ? Math.abs(V.y) / (0.5 - half) : 1) + N.y * r, bz * sz * (Math.abs(V.z) < 0.5 - half ? Math.abs(V.z) / (0.5 - half) : 1) + N.z * r); n.setXYZ(i, N.x, N.y, N.z); } return g;
}
/** Shared materials with vertex colours. */
const MATS = {}; const DEF = { matte: { roughness: 0.82 }, satin: { roughness: 0.5 }, gloss: { roughness: 0.22 }, metal: { roughness: 0.34, metalness: 1 }, dull: { roughness: 0.62, metalness: 0.85 }, wood: { roughness: 0.74 }, cloth: { roughness: 0.95, side: THREE.DoubleSide }, glow: { roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 1 } };
export function kitMat(name) { if (!MATS[name]) { const d = DEF[name] || DEF.matte; MATS[name] = new THREE.MeshStandardMaterial({ vertexColors: true, ...d }); MATS[name].name = 'kit-' + name; } return MATS[name]; }
export function mergeGeos(list) { // non-indexed merge of position, normal, uv, color
  let n = 0; const L = list.map((g) => (g.index ? g.toNonIndexed() : g)); for (const g of L) n += g.attributes.position.count; const p = new Float32Array(n * 3), q = new Float32Array(n * 3), u = new Float32Array(n * 2), c = new Float32Array(n * 3); let o = 0; for (const g of L) { const a = g.attributes, k = a.position.count; p.set(a.position.array, o * 3); if (a.normal) q.set(a.normal.array, o * 3); if (a.uv) u.set(a.uv.array.subarray(0, k * 2), o * 2); if (a.color) c.set(a.color.array, o * 3); else c.fill(1, o * 3, (o + k) * 3); o += k; } const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(p, 3)); r.setAttribute('normal', new THREE.BufferAttribute(q, 3)); r.setAttribute('uv', new THREE.BufferAttribute(u, 2)); r.setAttribute('color', new THREE.BufferAttribute(c, 3)); return r;
}
export class Kit {
  constructor() { this.parts = new Map(); }
  /** Any geometry. o: x y z rx ry rz sx sy sz s color mat (name or material) */
  geo(g, o = {}) { g = g.index ? g.toNonIndexed() : g; M.compose(P.set(o.x || 0, o.y || 0, o.z || 0), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')), S.set((o.sx ?? 1) * (o.s ?? 1), (o.sy ?? 1) * (o.s ?? 1), (o.sz ?? 1) * (o.s ?? 1))); g.applyMatrix4(M); if (M.determinant() < 0) flip(g); const k = g.attributes.position.count, c = new Float32Array(k * 3); C.set(o.color ?? 0xffffff); for (let i = 0; i < k; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; } if (!(o.keepColor && g.attributes.color)) g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = o.mat || 'matte'; let l = this.parts.get(m); if (!l) this.parts.set(m, l = []); l.push(g); return this; }
  box(w, h, d, o = {}) { return this.geo(roundBox(w, h, d, o.r ?? Math.min(0.02, Math.min(w, h, d) * 0.2), o.seg ?? 1), o); }
  cyl(r0, r1, h, o = {}) { return this.geo(new THREE.CylinderGeometry(r0, r1, h, o.n ?? 16, 1, !!o.open), o); }
  ball(r, o = {}) { return this.geo(new THREE.SphereGeometry(r, o.n ?? 16, Math.ceil((o.n ?? 16) * 0.7)), o); }
  ring(r, t, o = {}) { return this.geo(new THREE.TorusGeometry(r, t, o.m ?? 8, o.n ?? 24, o.arc ?? Math.PI * 2), o); }
  /** Turned shape from [[radius, y], ...]. */
  turn(pts, o = {}) { return this.geo(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), o.n ?? 24), o); }
  /** Pipe through points. */
  pipe(pts, r, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.5); return this.geo(new THREE.TubeGeometry(c, o.seg ?? pts.length * 6, r, o.n ?? 8, !!o.closed), o); }
  /** Flat outline [[x, y], ...] pushed out by depth, with a small bevel. */
  slab(pts, depth, o = {}) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), b = o.bevel ?? 0.01; return this.geo(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 12 }), o); }
  /** Merged geometries by material name, for instancing. */
  geos() { const r = {}; for (const [m, l] of this.parts) r[typeof m === 'string' ? m : m.name] = mergeGeos(l); return r; }
  build({ cast = true, receive = true } = {}) { const g = new THREE.Group(); for (const [m, l] of this.parts) { const mesh = new THREE.Mesh(mergeGeos(l), typeof m === 'string' ? kitMat(m) : m); mesh.castShadow = cast; mesh.receiveShadow = receive; g.add(mesh); } return g; }
}
function flip(g) { const a = g.attributes; for (const k in a) { const t = a[k], n = t.itemSize, r = t.array; for (let i = 0; i < t.count; i += 3) for (let j = 0; j < n; j++) { const x = r[(i + 1) * n + j]; r[(i + 1) * n + j] = r[(i + 2) * n + j]; r[(i + 2) * n + j] = x; } } }
