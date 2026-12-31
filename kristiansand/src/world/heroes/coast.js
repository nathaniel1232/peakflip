// Everything built by hand at the water and outside the centre: G.coast.
//   berths  free places for boats, see coast-harbour.js        places  the landmarks        door(place, id)  a door of a landmark that is near
import { G } from '../../core/G.js';
import { Harbour } from './coast-harbour.js';

/** [file, class] of every landmark. One that fails to load is left out, the others stand. */
const PLACES = [['./coast-fish.js', 'default'], ['./coast-kilden.js', 'default'], ['./coast-silo.js', 'default'], ['./coast-fort.js', 'default'], ['./coast-arena.js', 'default'], ['./coast-ferry.js', 'default']];
export class Coast {
  constructor(world, scene, stream) { G.coast = this; this.harbour = new Harbour(world, scene, stream); this.berths = this.harbour.berths; this.places = []; this.byName = {}; this.faults = []; }
  async build() { this.harbour.build(); const mods = await Promise.allSettled(PLACES.map(([f]) => import(f))); PLACES.forEach(([f, cls], i) => { try { if (mods[i].status === 'rejected') throw mods[i].reason; const p = new mods[i].value[cls](); this.places.push(p); this.byName[p.name] = p; } catch (e) { this.faults.push(f); console.error('coast', f, e); } }); }
  _try(p, f) { try { return f(); } catch (e) { if (!p.bad) { console.error('coast', p.name, e); this.faults.push(p.name); } p.bad = true; } }
  update(dt, x, z) { this.harbour.update(dt, x, z); for (const p of this.places) if (!p.bad) this._try(p, () => p.update(dt, x, z)); }
  async ready(x, z) { await this.harbour.ready(x, z); for (const p of this.places) if (!p.bad) try { await p.ready(x, z); } catch (e) { p.bad = true; this.faults.push(p.name); console.error('coast', p.name, e); } }
  door(place, id) { return this.byName[place]?.doorById?.[id] || null; }
}
