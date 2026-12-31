// Everything that stands and is painted in the streets and on the plots: signs, lamps, signals, stops, fences, gardens, cafe tables, parking bays. G.street
//   street-models.js the things, street-store.js draws them, street-net.js the rules of the road, street-plots.js gardens and parking, street-light.js lamps at night
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { TILE } from './data.js';
import { Store, Bag } from './street-store.js';
import { Signals } from './street-net.js';
import { LampLight } from './street-light.js';
import { Words, paintPrints } from './street-print.js';
import { paintMaterial, wireMaterial, SU } from './street-mat.js';
import { Paint } from './street-marks.js';
import { fill } from './street-tile.js';
import { power } from './street-lines.js';
import { signalState } from './street-mat.js';

const SOLID = 140, SOFT = 210, LISTS = ['lamps', 'benches', 'seats', 'stops', 'parking', 'flags'];
export class Street {
  constructor(world, scene, stream) {
    this.world = world; this.scene = scene; this.stream = stream; this.tiles = new Map(); this.packs = new Map(); this.jobs = []; this.perf = { step: 0, worst: 0, up: 0, name: '' };
    /** For the game: places for cars, seats, lamps, bus stops of the tiles around the player. Rebuilt when a tile comes or goes, so do not keep the arrays. */
    this.parking = []; this.benches = []; this.seats = []; this.lamps = []; this.stops = []; this.flags = []; this.junctions = new Signals(); this.dirty = false;
    stream.on('tile', (t) => this._tile(t)); stream.on('drop', (t) => this._drop(t)); stream.on('pack', (p) => this._pack(p)); stream.on('dropPack', (p) => this._dropPack(p.k)); this.early = []; this.ok = false;
  }
  /** Traffic signals: [{ x, z, node, offset, approaches: [{ x, y, z, yaw, edge, dir, s, group, state }] }]. state: 'green' | 'amber' | 'red' | 'ready' */
  get signals() { return this.junctions.list; }
  /** Signal for a car on an edge going in direction dir (1 along it, -1 against it): { x, y, z, s, state } or null. */
  signalFor(edge, dir) { return this.junctions.at(edge, dir); }
  async build() {
    const R = G.renderer; this.atlas = paintPrints(); this.words = new Words(R); this.store = new Store(this.scene); let n = 0; for (const s of this.store.build()) { void s; if (++n % 12 === 0) await new Promise((r) => setTimeout(r, 0)); } this.paint = paintMaterial(); this.wire = wireMaterial(); this.light = new LampLight(this.scene); this.ok = true; for (const f of this.early) f(); this.early = null;
  }

  // ---- packs: things seen from far away ------------------------------------------------------------------------------------------------
  _pack(p) { if (!this.ok) { this.early.push(() => this._pack(p)); return; } if (this.packs.has(p.k)) return; const r = { bag: new Bag(p.X0, p.Z0, true), wires: null }; this.packs.set(p.k, r); this.junctions.addPack(p); r.wires = power(this.world, p, r.bag, this.wire); if (r.wires) this.scene.add(r.wires); this.light.addPack(this.world, p); for (const s of this.store.close(r.bag)) void s; for (const it of r.bag.solids) it.pack = true; }
  _dropPack(k) { if (!this.ok) return; const r = this.packs.get(k); if (!r) return; this.packs.delete(k); this.store.drop(r.bag); if (r.wires) { this.scene.remove(r.wires); r.wires.geometry.dispose(); } this.junctions.dropPack(k); this.light.dropPack(k); }

  // ---- tiles ---------------------------------------------------------------------------------------------------------------------------------
  _tile(t) { if (!this.ok) { this.early.push(() => this._tile(t)); return; } if (this.tiles.has(t.id) || t.gone || !this.world.packs[t.k]) return; const r = { t, bag: new Bag(t.x, t.z), mesh: null, out: Object.fromEntries(LISTS.map((k) => [k, []])), ready: false, arm: null }; this.tiles.set(t.id, r); r.job = this._fill(r); this.jobs.push(r); }
  *_fill(r) {
    const t = r.t, p = this.world.packs[t.k], paint = new Paint(t.x, t.z, p); yield* fill(this.world, t, r.bag, paint, this.junctions, this.words, r.out); yield; if (r.dead) return;
    const g = paint.build(); if (g) { yield; const m = r.mesh = new THREE.Mesh(g, this.paint); m.position.set(t.x, 0, t.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.receiveShadow = true; m.name = 'street paint'; m.renderOrder = 1; this.scene.add(m); } yield; yield* this.store.close(r.bag); if (r.dead) { this.store.drop(r.bag); return; } this.words.flush(); yield* this.light.addTile(t, r.out.lamps, this.world); if (r.dead) { this.light.dropTile(t); return; } r.ready = true; this.dirty = true;
  }
  _drop(t) {
    const r = this.tiles.get(t.id); if (!r) return; this.tiles.delete(t.id); r.dead = true; const i = this.jobs.indexOf(r); if (i >= 0) this.jobs.splice(i, 1); this.store.drop(r.bag); this.light.dropTile(t); for (const w of r.bag.words) this.words.drop(w); r.bag.words.length = 0; if (r.mesh) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); } this.dirty = true;
  }
  _lists() { this.dirty = false; for (const k of LISTS) { const a = this[k] = []; for (const r of this.tiles.values()) if (r.ready) for (const o of r.out[k]) a.push(o); } G.events.emit('street:lists', this); }

  update(dt, x, z) {
    if (!this.ok) return; const t0 = performance.now(); SU.uWind.value.set(Math.min(1.4, G.weather?.wind ?? 0.5), G.weather?.windDir ?? 0.8); this.junctions.update(G.time); this.store.update(G.camera); this.light.update(this.world, dt, x, z); const t1 = performance.now(); this.perf.up = this.perf.up * 0.95 + (t1 - t0) * 0.05;
    if ((this._t = (this._t || 0) - G.rawDt) <= 0) { this._t = 0.4; this._near(x, z); this.store.tidy(x, z); const h = G.tod; this.store.hide('flag', h < 8 || h > 21 || h > 15 && U.uNight.value > 0.12); if (this.dirty) this._lists(); }
    if (this.jobs.length) this._work(1.6, x, z);
  }
  /** Works on the nearest tile for ms milliseconds. */
  _work(ms, x, z) {
    const t0 = performance.now(); let t = t0; while (this.jobs.length && t - t0 < ms) { let b = this.jobs[0], d = 1e9; if (this.jobs.length > 1) for (const r of this.jobs) { const e = Math.hypot(r.t.x + TILE / 2 - x, r.t.z + TILE / 2 - z); if (e < d) { d = e; b = r; } } let done = false; do { try { done = b.job.next().done; } catch (e) { console.error('street tile', b.t.id, e); done = true; b.ready = true; } const n = performance.now(), k = n - t; if (k > this.perf.worst) this.perf.worst = k; this.perf.step = this.perf.step * 0.98 + k * 0.02; if (k > 4) this.perf.slow = (this.perf.slow || 0) + 1; this.perf.steps = (this.perf.steps || 0) + 1; t = n; } while (!done && t - t0 < ms); if (done) { const i = this.jobs.indexOf(b); if (i >= 0) this.jobs.splice(i, 1); } }
  }
  /** Colliders for what is close. */
  _near(x, z) { for (const r of [...this.tiles.values(), ...this.packs.values()]) { const b = r.bag; if (r.t) { if (!r.ready) continue; const d = Math.hypot(Math.max(r.t.x - x, 0, x - r.t.x - TILE), Math.max(r.t.z - z, 0, z - r.t.z - TILE)); if (d < SOLID && !b.on) { const g = this.store.arm(b); this.jobs.push({ t: r.t, job: g, arm: true, bag: b }); b.on = true; } else if (d > SOFT && b.on) this.store.disarm(b); } else if (!b.on && b.solids.length) for (const s of this.store.arm(b)) void s; } }
  /** Finishes everything around a point: for the start and after travelling. */
  async ready(x, z) {
    if (!this.ok) return; let n = 0; while (this.jobs.length) { this._work(24, x, z); if (++n > 2000) break; await new Promise((r) => setTimeout(r, 0)); } this._near(x, z); while (this.jobs.length) this._work(50, x, z); this.light.finish(this.world, x, z); if (this.dirty) this._lists(); this.store.seen = -1;
  }
  /** State of a signal group at any time, for planning ahead. */
  stateAt(group, offset, time) { return signalState(group, offset, time); }
}
