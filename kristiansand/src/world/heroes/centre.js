// The landmarks of the city centre: G.centre. One hero per place, so only what is near stands in full.
import { G } from '../../core/G.js';

/** [file, class] of every place. A place that fails to load is left out, the others stand. */
const PLACES = [['./centre-church.js', 'Cathedral'], ['./centre-police.js', 'Police'], ['./centre-police.js', 'Quadrum'], ['./centre-police.js', 'Ebygget'], ['./centre-hospital.js', 'Hospital'], ['./centre-station.js', 'Station'], ['./centre-station.js', 'BusStation']];
export class Centre {
  constructor() { this.places = []; this.byName = {}; this.faults = []; this._n = 0; }
  async build() {
    const mods = await Promise.allSettled(PLACES.map(([f]) => import(f))); PLACES.forEach(([f, cls], i) => { try { if (mods[i].status === 'rejected') throw mods[i].reason; const p = new mods[i].value[cls](); this.places.push(p); this.byName[p.name] = p; } catch (e) { this.faults.push(f); console.error('centre', f, e); } });
  }
  update(dt, x, z) { for (const p of this.places) try { p.update(dt, x, z); } catch (e) { if (!p.bad) console.error('centre', p.name, e); p.bad = true; } }
  async ready(x, z) { await Promise.all(this.places.map((p) => p.ready(x, z).catch((e) => console.error('centre', p.name, e)))); }
  /** A door by place and name: { open(on), lock(on), isOpen } or null while the place is far away. */
  door(place, id) { return this.byName[place]?.doorById[id] || null; }
}
void G;
