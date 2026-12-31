// Where "indoors" is. Every interior (interiors.js for ordinary houses, heroes/*.js for the special ones) reports its rooms here.
// Decides which room the player is in, lights the nearest rooms, and answers G.rooms.at(o) for everybody else.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';

const M = new THREE.Matrix4(), S = new THREE.Matrix4();
/**
 * A room: { id, name, kind, x, y, z, rot, w, d, h, light, anchors, outline, house, public }
 * x, z: middle, y: floor, rot: rotation.y of the building, w along local x, d along local z, h to the ceiling (several storeys may be one room).
 * light: [r, g, b] ambient irradiance at noon, about 0.35 for a normal room, 0.9 for a glass hall. night: the same after dark with the lamps on.
 * anchors: places for people and things, see docs/SYSTEMS.md. outline: [[x, z], ...] in world metres when the room is not a box.
 */
export class Rooms {
  constructor() { this.list = []; this.byId = {}; this.current = null; this.room = null; this._t = 0; }
  add(r) { r.c = Math.cos(r.rot || 0); r.s = Math.sin(r.rot || 0); r.R = Math.hypot(r.w, r.d) / 2; r.anchors ||= {}; r.light ||= [0.34, 0.33, 0.31]; r.night ||= [0.3, 0.25, 0.18]; this.list.push(r); this.byId[r.id] = r; G.events.emit('room-open', r); return r; }
  remove(r) { const i = this.list.indexOf(r); if (i >= 0) this.list.splice(i, 1); if (this.byId[r.id] === r) delete this.byId[r.id]; G.events.emit('room-close', r); }
  /** Is a point (x, y, z) in room r? grow: metres of slack. */
  has(r, o, grow = 0) { const dx = o.x - r.x, dz = o.z - r.z; if (dx * dx + dz * dz > (r.R + grow) ** 2 || o.y < r.y - 0.5 || o.y > r.y + r.h) return false; const u = dx * r.c - dz * r.s, v = dx * r.s + dz * r.c; if (Math.abs(u) > r.w / 2 + grow || Math.abs(v) > r.d / 2 + grow) return false; if (r.outline && !grow) { let c = false; const P = r.outline; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > o.z) !== (b[1] > o.z) && o.x < (b[0] - a[0]) * (o.z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; } return true; }
  /** Room id for anything with x, y, z, or null outdoors. */
  at(o) { for (const r of this.list) if (this.has(r, o)) return r.id; return null; }
  get rooms() { return this.byId; }
  /** interiors.js sets this: closes the inside of a house whose tile goes away. */
  leave() {}
  update(dt) {
    const p = G.player; if (!p) return; const id = this.at(p); if (id !== this.current) { const was = this.current; this.current = id; this.room = id ? this.byId[id] : null; G.inside = id; G.audio?.inside?.(id ? this.room.kind : null); G.events.emit('room', { id, was, room: this.room }); }
    // the three rooms that matter most for the picture light up: the one the camera is in, then the nearest
    const c = G.camera.position, L = this._l || (this._l = []); L.length = 0; for (const r of this.list) { const d = this.has(r, c) ? -1 : Math.hypot(r.x - c.x, r.y + r.h / 2 - c.y, r.z - c.z) - r.R; if (d < 60) { r._d = d; L.push(r); } } L.sort((a, b) => a._d - b._d); const n = U.uNight.value;
    for (let i = 0; i < 3; i++) { const v = U.uIntCol.value[i], r = L[i]; if (!r) { v.w = 0; continue; } const day = 1 - n, sky = 0.25 + 0.75 * Math.min(1, Math.max(0, U.uSkyAmb.value.b / 0.6)); v.set(r.light[0] * day * sky + r.night[0] * n, r.light[1] * day * sky + r.night[1] * n, r.light[2] * day * sky + r.night[2] * n, 1); U.uIntMat.value[i].makeRotationY(-(r.rot || 0)).premultiply(S.makeScale(2 / (r.w + 0.1), 2 / (r.h + 0.1), 2 / (r.d + 0.1))).multiply(M.makeTranslation(-r.x, -r.y - r.h / 2, -r.z)); }
  }
}
