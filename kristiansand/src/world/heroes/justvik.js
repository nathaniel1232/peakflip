// Justvikbanen and the middle of Justvik: the pitch of Just IL, ball cage, skate park, playground, church, shop, school and harbour. G.justvik.
//   G.justvik.penalties(player, { shots }) -> Promise { goals, shots, saved, missed }     G.justvik.ball: the football, G.justvik.score: { home, away }
//   G.justvik.spots: { pitch, kiosk, penalty, cage, skate, playground, church, shop, school, harbour } as { x, y, z, rot }
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Frame } from './justvik-kit.js';
import { paintAll } from './justvik-art.js';
import { Pitch } from './justvik-pitch.js';
import { Park } from './justvik-park.js';
import { Church } from './justvik-church.js';
import { Shop } from './justvik-shop.js';
import { School } from './justvik-school.js';
import { Harbour } from './justvik-harbour.js';

const PACK3 = 3, MX = -455, MZ = -6745;
export class Justvik {
  constructor(world, scene, stream) {
    G.justvik = this; this.world = world; this.stream = stream; this.heroes = []; this.spots = {}; this.painted = false;
    /** Axes of the pitch: x along it to the north east, z to the south east, 0 = the turf. */
    this.F = new Frame(-476.5, 10.6, -6786.98, 0.6495); const add = (h) => { this.heroes.push(h); return h; };
    this.pitch = add(new Pitch(this)); this.park = add(new Park(this)); this.church = add(new Church(this)); this.shop = add(new Shop(this)); this.school = add(new School(this)); this.harbour = add(new Harbour(this));
    // no trees on paths, in the cage or at the kiosk: the cover map says forest there, 4 m squares are too coarse for this place
    stream.on('pack', (p) => { if (p.k === PACK3) for (const h of this.heroes) h.clear?.(p); }); stream.on('tile', (t) => { for (const h of this.heroes) h.tile?.(t); }); stream.on('drop', (t) => { for (const h of this.heroes) h.tile?.(t); });
  }
  /** Takes the trees off the cover map around a point. */
  bare(p, x, z, r) { for (let j = Math.floor((z - r - p.Z0) / 4); j <= (z + r - p.Z0) / 4; j++) for (let i = Math.floor((x - r - p.X0) / 4); i <= (x + r - p.X0) / 4; i++) if (i >= 0 && j >= 0 && i < 512 && j < 512 && Math.hypot(i * 4 + 2 + p.X0 - x, j * 4 + 2 + p.Z0 - z) < r + 2) { const c = p.cover[j * 512 + i]; p.cover[j * 512 + i] = c & 15; } }
  _paint(x, z) { if (!this.painted && Math.hypot(x - MX, z - MZ) < 2600) { this.painted = true; paintAll(); } }
  update(dt, x, z) { this._paint(x, z); if (!this.painted) return; for (const h of this.heroes) if (!h.broken) try { h.update(dt, x, z); if (h.d < 500) h.live?.(dt); } catch (e) { this._broken(h, e); } }
  /** One part that fails must not take the others with it. */
  _broken(h, e) { h.broken = true; console.error('justvik: ' + h.name, e); }
  async ready(x, z) { this._paint(x, z); if (!this.painted) return; for (const h of this.heroes) if (!h.broken) try { await h.ready(x, z); } catch (e) { this._broken(h, e); } }
  get ball() { return this.pitch.ball; } get score() { return this.pitch.score; }
  /** Penalty contest against the keeper. Promise with { goals, shots, saved, missed }. */
  penalties(player = G.player, o = {}) { return this.pitch.penalties(player, o); }
}
