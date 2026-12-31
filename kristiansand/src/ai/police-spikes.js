// Spike strips on the road. They do not ask who drives over them.
import * as THREE from 'three';
import { G } from '../core/G.js';

let GEO = null, MAT = null;
function geo() { if (GEO) return GEO; const p = [], n = 26, w = 0.34, tri = (...q) => p.push(...q); for (let i = 0; i < n; i++) { const x = (i + 0.5) / n - 0.5, z = (i % 3 - 1) * 0.1, r = 0.016, h = 0.07; for (let k = 0; k < 3; k++) { const a = k * 2.094, b = a + 2.094; tri(x + Math.cos(a) * r / 2, 0.02, z + Math.sin(a) * r, x, h, z, x + Math.cos(b) * r / 2, 0.02, z + Math.sin(b) * r); } } const a = 0.5, b = w / 2, y = 0.022; tri(-a, y, -b, -a, y, b, a, y, -b, a, y, -b, -a, y, b, a, y, b); GEO = new THREE.BufferGeometry(); GEO.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); GEO.computeVertexNormals(); return GEO; }
/** A burst tyre: the car pulls to one side and will not go fast. Works with any vehicle; a repair makes it whole again. */
export function puncture(v) { if (v.flat || v.K.boat || v.K.air) return; v.flat = Math.random() < 0.5 ? -1 : 1; v.flatHp = v.hp; G.audio?.play('dryfire', { x: v.x, y: v.y, z: v.z, vol: 1, rate: 0.5 }); G.audio?.play('crash_small', { x: v.x, y: v.y, z: v.z, vol: 0.7, rate: 1.5 }); if (v.driver?.isPlayer) G.hud?.help?.('The tyres are flat. The car still rolls, but not fast', 4); G.events.emit('puncture', { vehicle: v }); }
export const spikes = {
  list: [], flats: new Set(),
  lay(x, y, z, yaw, w) { MAT ||= new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide }); const m = new THREE.Mesh(geo(), MAT), g = G.world.topAt(x, z, y + 0.6, 0.6); m.position.set(x, g + 0.015, z); m.rotation.y = yaw; m.scale.x = w; m.name = 'spikes'; m.frustumCulled = true; G.scene?.add(m); this.list.push({ x, y: g, z, s: Math.sin(yaw), c: Math.cos(yaw), w, m, t: G.time }); if (this.list.length > 4) this._off(0); },
  _off(i) { const q = this.list.splice(i, 1)[0]; if (q) G.scene?.remove(q.m); },
  update(p, level) {
    for (let i = this.list.length - 1; i >= 0; i--) { const q = this.list[i], d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 460 || (!level && d > 70) || G.time - q.t > 240) { this._off(i); continue; } if (d > 90) continue; for (const v of G.vehicles?.list || []) { if (v.flat || Math.hypot(v.x - q.x, v.z - q.z) > q.w / 2 + 6 || Math.abs(v.y - q.y) > 1.5 || Math.abs(v.speed) < 1) continue; for (const zz of v.K.axles || [0]) { const X = v.x + Math.sin(v.yaw) * zz - q.x, Z = v.z + Math.cos(v.yaw) * zz - q.z, al = X * q.s + Z * q.c, la = X * q.c - Z * q.s; if (Math.abs(la) < q.w / 2 + 0.6 && Math.abs(al) < 0.4 + Math.abs(v.speed) * 0.02) { puncture(v); this.flats.add(v); break; } } } }
    for (const v of this.flats) { if (v.removed || v.hp > (v.flatHp || 0) + 1) { v.flat = 0; this.flats.delete(v); continue; } if (Math.abs(v.speed) > 3) { v.slow = Math.min(v.slow || 99, 12); v.in.steer = Math.max(-1, Math.min(1, (v.in.steer || 0) + v.flat * 0.12 + Math.sin(G.time * 17) * 0.05)); } }
  },
  clear() { while (this.list.length) this._off(0); },
};
