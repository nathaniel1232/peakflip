// All doors of the school: leaves that swing open for whoever comes near, sliding glass doors at the three big entrances. Two instanced meshes and their glass.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { limitShadow } from '../../render/shadows.js';
import * as P from './kkg-plan.js';
import { KS } from './kkg-mat.js';
import { Proto } from './kkg-proto.js';

const { toLocal, Y1 } = P, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
/** Leaf 1 m wide and high from the hinge along +x, both sides alike. Scaled to size, so the furniture on it sits at the usual heights for 2.07 m. */
function leaf() { const p = new Proto(); p.set(KS.WOOD, 0xffffff, 0.45, 1).box(0.5, 0, 0, 1, 1, 0.042, 0.004); for (const s of [1, -1]) p.set(KS.METAL, 0xb9bdbf, 0.3).box(0.5, 0.0, 0.0225 * s, 0.94, 0.1, 0.002, 0).box(0.93, 0.44, 0.024 * s, 0.045, 0.11, 0.006, 0).box(0.87, 0.5, 0.06 * s, 0.13, 0.0105, 0.018, 0).box(0.93, 0.5, 0.042 * s, 0.018, 0.0105, 0.04, 0); return p.build(); }
/** Frame of a glass door leaf, middle at x = 0, 1 x 1 m. */
function frame() { const p = new Proto(); p.set(KS.PLAIN, 0x3b4043, 0.4); p.box(0, 0, 0, 1, 0.05, 0.05, 0).box(0, 0.965, 0, 1, 0.035, 0.05, 0).box(-0.48, 0, 0, 0.04, 1, 0.05, 0).box(0.48, 0, 0, 0.04, 1, 0.05, 0); p.set(KS.PLAIN, 0xf2f2ef, 0.5).box(0, 0.62, 0.0, 0.9, 0.02, 0.012, 0); return p.build(); }

export class Doors {
  constructor(mats) {
    this.group = new THREE.Group(); this.group.name = 'kkg doors'; this.list = []; this.gates = []; this.t = 0; this.who = []; this.pool = Array.from({ length: 24 }, () => ({ u: 0, v: 0, y: 0 }));
    const add = (d, hinge, dir, w) => { const pal = [0xd2b184, 0xc9cbc8, 0xd2b184, 0x5d7f8a][(d.L + 1 + (P.byId[d.room].zone === 'N' ? 1 : 0)) % 4]; this.list.push({ d, hinge, dir, w, k: 0, want: 0, i: this.list.length, col: d.heavy ? 0x7f8a90 : d.wc || d.plain ? 0xdedfdb : pal, rest: !d.wc && !d.plain && !d.heavy && P.byId[d.room].k === 'class' && (d.i * 7) % 10 < 3 ? 0.9 : 0 }); };
    for (const d of P.doors) { const w = d.w - 0.1; if (d.two) { add(d, d.c - w / 2, 1, w / 2); add(d, d.c + w / 2, -1, w / 2); } else if (d.side) add(d, d.c - d.side * w / 2, d.side, w); else add(d, d.c + w / 2, -1, w); }
    const g = leaf(), n = this.list.length; const K = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true); g.setAttribute('iK', K); this.mesh = new THREE.InstancedMesh(g, mats.inst, n); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.name = 'kkg door leaves'; limitShadow(this.mesh, 0); this.list.forEach((q, i) => { C.setHex(q.col); K.array.set([q.col >> 16 & 255, q.col >> 8 & 255, q.col & 255, 255], i * 4); q.k = q.rest; this._set(q); });
    for (const q of P.gates) { const two = q.k === 'slide' ? 4 : q.two ? 2 : 1; for (let i = 0; i < two; i++) this.gates.push({ g: q, i, n: two, k: 0 }); }
    const f = frame(), m = this.gates.length; f.setAttribute('iK', new THREE.InstancedBufferAttribute(new Uint8Array(m * 4).fill(255), 4, true)); this.fr = new THREE.InstancedMesh(f, mats.inst, m); this.fr.frustumCulled = false; this.fr.name = 'kkg gates'; limitShadow(this.fr, 1); this.gl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mats.glass, m); this.gl.frustumCulled = false; this.gl.renderOrder = 3; this.gl.name = 'kkg gate glass'; this.gates.forEach((q, i) => this._gate(q, i)); this.group.add(this.mesh, this.fr, this.gl);
  }
  _set(q) { const d = q.d, a = q.k * 1.62 * d.hand * q.dir, u = d.ax === 'u'; // closed the leaf lies in the wall; it swings to the side "hand"
    const yaw = (u ? -Math.PI / 2 : 0) + (q.dir < 0 ? Math.PI : 0) + (u ? a : -a); Q.setFromAxisAngle(UP, yaw); M.compose(u ? A.set(d.p, d.y + 0.008, q.hinge) : A.set(q.hinge, d.y + 0.008, d.p), Q, S.set(q.w, d.h - 0.058, 1)); this.mesh.setMatrixAt(q.i, M); }
  _gate(q, i) { const g = q.g, u = g.ax === 'u', pl = g.p - g.dir * 0.17, w = g.w / q.n; let c, off = 0, yaw = u ? Math.PI / 2 : 0; if (g.k === 'slide') { c = g.c - g.w / 2 + (q.i + 0.5) * w; if (q.i === 1) c -= q.k * w * 0.94; if (q.i === 2) c += q.k * w * 0.94; if (q.i === 1 || q.i === 2) off = 0.06; } else { const s = q.i ? -1 : 1, h = g.c - s * g.w / 2, a = q.k * 1.5; c = h + s * Math.cos(a) * w / 2; off = -Math.sin(a) * w / 2 * -1; yaw += (u ? 1 : -1) * s * a * g.dir * (u ? 1 : 1); } const p = pl + g.dir * off; Q.setFromAxisAngle(UP, yaw); M.compose(u ? A.set(p, g.y + 0.01, c) : A.set(c, g.y + 0.01, p), Q, S.set(w, g.h - 0.02, 1)); this.fr.setMatrixAt(i, M); this.gl.setMatrixAt(i, M); }
  update(dt, cam) {
    if ((this.t -= dt) <= 0) { this.t = 0.15; const W = this.who; W.length = 0; const add = (o) => { if (W.length >= this.pool.length) return; const p = this.pool[W.length], [u, v] = toLocal(o.x, o.z); p.u = u; p.v = v; p.y = o.y - Y1; W.push(p); }; this._add = add; if (G.player) add(G.player); const c = G.camera.position; G.physics.actorsNear(c.x, c.z, 28, (a) => { if (a.type === 'char' && a.ref !== G.player) add(a); });
      for (const q of this.list) { const d = q.d; q.want = q.rest; if (Math.abs((d.ax === 'u' ? d.p : d.c) - cam.u) > 34 || Math.abs((d.ax === 'u' ? d.c : d.p) - cam.v) > 34) continue; for (const p of W) if (Math.abs(p.y - d.y) < 1.6 && Math.abs((d.ax === 'u' ? p.u : p.v) - d.p) < 1.5 && Math.abs((d.ax === 'u' ? p.v : p.u) - d.c) < 1.0) { q.want = 1; break; } } for (const q of this.gates) { const g = q.g; q.want = 0; for (const p of W) if (Math.abs(p.y - g.y) < 1.6 && Math.abs((g.ax === 'u' ? p.u : p.v) - g.p) < 2.6 && Math.abs((g.ax === 'u' ? p.v : p.u) - g.c) < g.w / 2 + 0.8) { q.want = 1; break; } } }
    let a = false, b = false; for (const q of this.list) if (q.k !== q.want) { if (q.want > q.k && q.k === q.rest && q.dir > 0) this._sound(q.d.ax === 'u' ? q.d.p : q.d.c, q.d.ax === 'u' ? q.d.c : q.d.p, q.d.y); const s = dt * 2.6; q.k = q.k < q.want ? Math.min(q.want, q.k + s) : Math.max(q.want, q.k - s * 0.6); this._set(q); a = true; } if (a) this.mesh.instanceMatrix.needsUpdate = true;
    this.gates.forEach((q, i) => { if (q.k === (q.want || 0)) return; const s = dt * 1.5; q.k = q.k < q.want ? Math.min(q.want, q.k + s) : Math.max(q.want, q.k - s); this._gate(q, i); b = true; }); if (b) { this.fr.instanceMatrix.needsUpdate = true; this.gl.instanceMatrix.needsUpdate = true; }
  }
  _sound(u, v, y) { const [x, z] = P.toWorld(u, v); G.audio?.play?.('door_open', { x, y: Y1 + y + 1, z, vol: 0.35 }); }
  free() { for (const m of [this.mesh, this.fr, this.gl]) { m.geometry.dispose(); m.dispose(); } }
}
