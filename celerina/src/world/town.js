// The village as one object: puts together buildings, streets and rooms, and answers "where am I".
import { G } from '../core/G.js';

const load = async (path, name) => { try { return (await import(path))[name]; } catch (e) { console.error(name, e); (G.failed ||= []).push(name.toLowerCase()); return null; } };
export class Town {
  constructor(world, scene) { this.world = world; this.scene = scene; this.doors = []; this.lamps = []; this.parking = []; this.benches = []; this.tables = []; this.racks = []; this.walk = { nodes: [] }; this.rooms = {}; this.parts = []; this._room = null; }
  async build(progress = () => {}) {
    const list = [['./streets.js', 'Streets'], ['./buildings.js', 'Buildings'], ['./inside.js', 'Inside'], ['./fair.js', 'Fair']]; let i = 0; for (const [path, name] of list) { const C = await load(path, name); if (C) { try { const c = new C(this.world, this.scene, this); await c.build?.((k) => progress((i + k) / 4)); this.parts.push(c); if (name === 'Inside') this._rooms(c); else this[name.toLowerCase()] = c; } catch (e) { console.error(name, e); (G.failed ||= []).push(name.toLowerCase()); } } progress(++i / 4); }
    for (const p of this.parts) { try { await p.finish?.(); } catch (e) { console.error('town', e); } }
    this._list = Object.values(this.rooms).map((r) => ({ r, c: Math.cos(r.rot || 0), s: Math.sin(r.rot || 0), R: Math.hypot(r.w, r.d) / 2 }));
  }
  /** Room id for anything with x, y, z, or null outside. Rooms are boxes: w along the front, d deep, rot like the building. */
  inside(o) { const L = this._list; if (!L) return null; for (const q of L) { const r = q.r, dx = o.x - r.x, dz = o.z - r.z; if (dx > q.R || dx < -q.R || dz > q.R || dz < -q.R) continue; const u = dx * q.c - dz * q.s, v = dx * q.s + dz * q.c; if (Math.abs(u) < r.w / 2 && Math.abs(v) < r.d / 2 && o.y > r.y - 0.6 && o.y < r.y + r.h) return r.id; } return null; }
  /** town.inside(o) answers where somebody is; the same name carries what missions need: door, vault, smash, lamp, setPiece. */
  _rooms(c) { const f = (o) => Town.prototype.inside.call(this, o); f.door = (id) => c.door(id); f.smash = (id) => c.smash(id); f.lamp = (id, k) => c.lamp(id, k); f.setPiece = (...a) => c.setPiece(...a); Object.defineProperty(f, 'vault', { get: () => c.vault }); this.inside = f; this.indoors = c; }
  update(dt) { const id = G.player ? this.inside(G.player) : null; if (id !== this._room) { const was = this._room; this._room = id; G.inside = id; G.audio?.inside?.(id ? this.rooms[id].kind : null); G.events.emit('room', { id, was, room: id ? this.rooms[id] : null }); } for (const p of this.parts) p.update?.(dt); }
}
