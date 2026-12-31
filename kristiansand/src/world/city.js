// The city: owns streaming, ground, houses, water, bridges and everything that stands on them. G.city, also reachable as G.town for older code.
import { G } from '../core/G.js';
import { Stream } from './stream.js';
import { Ground } from './ground.js';
import { Houses } from './citymat.js';
import { Far } from './far.js';
import { Water } from './water.js';
import { Decks } from './decks.js';
import { Solid } from './solid.js';
import { Shade } from './shade.js';
import { HEROES } from './data.js';

export class City {
  constructor(renderer, world, scene, physics) {
    G.city = G.town = this; this.world = world; this.scene = scene; G.ground = new Ground(renderer); G.houses = new Houses(renderer); G.stream = this.stream = new Stream(scene, world); this.far = new Far(scene, world, this.stream); G.water = this.water = new Water(scene, world, this.stream); this.decks = new Decks(scene, world, physics); G.solid = this.solid = new Solid(this.stream, world, physics); this.shade = new Shade(scene, world); this.parts = []; this._t = 0; this._lx = this._lz = 1e9;
  }
  /** Extra parts register here: { name, update?(dt, x, z), ready?(x, z) }. */
  add(p) { this.parts.push(p); return p; }
  /** Loads the surroundings of a point completely, for the start and after travelling. */
  async ready(x, z, r = 200, progress) {
    G.hurry = (G.hurry || 0) + 1; // behind a black picture loading comes first: hardly anything is drawn and the slices of work are longer
    try { await this.stream.ready(x, z, r, progress); this.solid.addAll(); for (const p of this.parts) await p.ready?.(x, z); this.shade.update(x, z, true); this._lx = x; this._lz = z; } finally { G.hurry--; }
  }
  update(dt) {
    const c = G.camera.position, p = G.player, x = p ? (p.x + (p.vehicle?.vx ?? p.vx ?? 0) * 2.5) : c.x, z = p ? (p.z + (p.vehicle?.vz ?? p.vz ?? 0) * 2.5) : c.z, far = p && Math.hypot(c.x - p.x, c.z - p.z) > 300; const fx = far ? c.x : x, fz = far ? c.z : z; this.stream.update(G.stream.inbox.length > 30 ? 9 : 4); if ((this._t -= G.rawDt) <= 0) { this._t = 0.12; this.stream.plan(fx, fz); this.solid.update(p ? p.x : c.x, p ? p.z : c.z); }
    this.shade.update(c.x, c.z); this.water.update(dt, G.camera); for (const q of this.parts) q.update?.(dt, fx, fz);
  }
  // for code that came from the ski game
  inside(o) { return G.rooms?.at?.(o) || null; } get rooms() { return G.rooms?.byId; } get parking() { return G.street?.parking || []; } get lamps() { return G.street?.lamps || []; } get benches() { return G.street?.benches || []; } get dress() { return null; }
}
export { HEROES };
