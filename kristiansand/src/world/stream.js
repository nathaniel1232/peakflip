// Keeps the city around the player loaded: packs of 2 km with their data, tiles of 256 m with their meshes, near and far detail.
// Workers do the heavy work, the page only uploads finished arrays, a few per frame.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { HALF, PACK, TILE, NP, NT, HEROES } from './data.js';
import { CITY } from './layout.js';
import { POLY } from '../render/look.js';

/** Distances in metres from the player to the nearest edge of a tile. */
export const RANGE = POLY ? { near: 45, solid: 200, ground: 200, far: 640, pack: 700 } : { near: 110, solid: 200, ground: 360, far: 1280, pack: 700 };
const q = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
if (q.has('view')) { const k = +q.get('view'); RANGE.ground *= k; RANGE.far *= k; }

export class Stream {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.tiles = new Map(); this.workers = []; this.busy = []; this.packState = new Array(64).fill(0); this.inbox = []; this.flying = new Map(); this.x = this.z = 0; this.listeners = { pack: [], tile: [], drop: [], dropPack: [] };
    this.mask = new THREE.DataTexture(new Uint8Array(NT * NT), NT, NT, THREE.RedFormat); this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter; this.mask.needsUpdate = true; // 255 where a tile hides the far view
    const n = Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) >> 1)); for (let i = 0; i < n; i++) { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => this.inbox.push([i, e.data]); w.onerror = (e) => console.error('map worker', e.message, e.filename, e.lineno); w.postMessage({ t: 'init', base: new URL('assets/map/', document.baseURI).href, city: CITY.plan, heroes: [...HEROES] }); this.workers.push(w); this.busy.push(0); }
    this.group = new THREE.Group(); this.group.name = 'city tiles'; scene.add(this.group); this.group.matrixAutoUpdate = false;
  }
  /** on('pack', p) pack data has arrived; on('tile', t) its near ground is there; on('drop', t), on('dropPack', p) */
  on(ev, f) { this.listeners[ev].push(f); } _emit(ev, v) { for (const f of this.listeners[ev]) try { f(v); } catch (e) { console.error('stream ' + ev, e); } }
  _post(k, m) { const i = (((k % NP) * 3 + ((k / NP) | 0)) % this.workers.length); this.busy[i]++; this.workers[i].postMessage(m); }
  tileAt(x, z) { return this.tiles.get(Math.floor((z + HALF) / TILE) * NT + Math.floor((x + HALF) / TILE)) || null; }

  /** Works out what is wanted around x, z and sends the most urgent requests. */
  plan(x, z) {
    this.x = x; this.z = z; const want = []; for (let k = 0; k < 64; k++) { const ax = (k % NP) * PACK - HALF, az = ((k / NP) | 0) * PACK - HALF, d = Math.hypot(Math.max(ax - x, 0, x - ax - PACK), Math.max(az - z, 0, z - az - PACK)); if (d < RANGE.pack && !this.packState[k]) { this.packState[k] = 1; this._post(k, { t: 'pack', k }); } else if (d > RANGE.pack + 900 && this.packState[k] === 2) { this.packState[k] = 0; const p = this.world.packs[k]; this.world.dropPack(k); if (p) this._emit('dropPack', p); } }
    const R = RANGE.far, i0 = Math.max(0, Math.floor((x - R + HALF) / TILE)), i1 = Math.min(NT - 1, Math.floor((x + R + HALF) / TILE)), j0 = Math.max(0, Math.floor((z - R + HALF) / TILE)), j1 = Math.min(NT - 1, Math.floor((z + R + HALF) / TILE));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = i * TILE - HALF, az = j * TILE - HALF, d = Math.hypot(Math.max(ax - x, 0, x - ax - TILE), Math.max(az - z, 0, z - az - TILE)); if (d > R) continue; const id = j * NT + i; let t = this.tiles.get(id); if (!t) this.tiles.set(id, t = { id, i, j, x: ax, z: az, k: (j >> 3) * NP + (i >> 3), n: (j & 7) * 8 + (i & 7), step: 0, ground: null, shell: null, trim: null, hasShell: false, hasTrim: false, askG: 0, askS: false, askT: false }); t.d = d;
      const step = d < RANGE.ground || (t.step === 4 && d < RANGE.ground + 60) ? 4 : 16; if (t.step !== step && t.askG !== step) want.push([d * (step === 4 ? 1 : 1.2), t, 'ground', step]); if (!t.hasShell && !t.askS) want.push([d * 1.1 + 5, t, 'shell', 'base']); if (!t.hasTrim && !t.askT && d < RANGE.near) want.push([d + 60, t, 'shell', 'trim']); else if (t.hasTrim && d > RANGE.near + 60) { this._swap(t, 'trim', null); t.hasTrim = false; }
    }
    for (const t of this.tiles.values()) { const d = Math.hypot(Math.max(t.x - x, 0, x - t.x - TILE), Math.max(t.z - z, 0, z - t.z - TILE)); if (d > RANGE.far + 150) this._drop(t); }
    want.sort((a, b) => a[0] - b[0]); for (const [, t, what, v] of want) { if (Math.min(...this.busy) > 2) break; const i = (((t.k % NP) * 3 + ((t.k / NP) | 0)) % this.workers.length); if (this.busy[i] > 3) continue; if (what === 'ground') { t.askG = v; this._post(t.k, { t: 'ground', k: t.k, i: t.n, id: t.id, step: v }); } else { if (v === 'base') t.askS = true; else t.askT = true; this._post(t.k, { t: 'shell', k: t.k, i: t.n, id: t.id, part: v }); } }
    this.waiting = want.length;
  }
  _drop(t) { this.tiles.delete(t.id); for (const m of [t.ground, t.shell, t.trim]) if (m) { this.group.remove(m); m.geometry.dispose(); } if (t.step === 4) { this.world.maps[t.id] = null; this._emit('drop', t); } this.mask.image.data[t.id] = 0; this.mask.needsUpdate = true; t.gone = true; }
  _take(i, m) {
    this.busy[i]--; if (m.error) { console.error('map worker', m.t, m.id ?? m.k, m.error); return; }
    if (m.t === 'pack') { this.packState[m.k] = 2; this.world.setPack(m); this._emit('pack', m); return; }
    const t = this.tiles.get(m.id); if (!t) return; if (m.t === 'ground') { t.askG = 0; const mesh = G.ground.mesh(m.g); mesh.castShadow = false; /* shade.js throws the shadow of the land */ this._swap(t, 'ground', mesh); const was = t.step; t.step = m.step; if (m.step === 4) { this.world.maps[t.id] = m.g.map; if (was !== 4) this._emit('tile', t); } else if (was === 4) { this.world.maps[t.id] = null; this._emit('drop', t); } if (!this.mask.image.data[t.id]) { this.mask.image.data[t.id] = 255; this.mask.needsUpdate = true; } }
    else if (m.part === 'base') { t.askS = false; t.hasShell = true; this._swap(t, 'shell', m.g ? G.houses.mesh(m.g) : null); } else { t.askT = false; t.hasTrim = true; this._swap(t, 'trim', m.g ? G.houses.mesh(m.g, 1) : null); }
  }
  _swap(t, k, mesh) { const old = t[k]; if (old) { this.group.remove(old); old.geometry.dispose(); } t[k] = mesh; if (mesh) { mesh.position.set(t.x, 0, t.z); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.updateMatrixWorld(true); this.group.add(mesh); } }
  /** Takes finished work, at most ms milliseconds of it. */
  update(ms = 4) { const t0 = performance.now(); while (this.inbox.length && performance.now() - t0 < ms) { const [i, m] = this.inbox.shift(); this._take(i, m); } }
  /** Loads until everything within r metres stands as finely as it ever will: fine ground reaches no further than RANGE.ground. */
  async ready(x, z, r = 200, progress = () => {}) {
    r = Math.min(r, RANGE.ground); /* further out nothing ever gets full detail */ const t0 = performance.now(); let most = 0; for (;;) { this.update(1e4); this.plan(x, z); let need = 0, have = 0; for (const t of this.tiles.values()) if (t.d < r) { if (t.d < RANGE.ground) { need++; if (t.step === 4) have++; } need++; if (t.hasShell) have++; } const p = this.world.packAt(x, z); if (need && have === need && p) break; most = Math.max(most, have / (need || 1)); progress(most); if (performance.now() - t0 > 60000) { console.warn('the city is slow to load'); break; } await new Promise((s) => setTimeout(s, 8)); } }
}
