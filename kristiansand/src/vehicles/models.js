// Builds every vehicle at four levels of detail: 0 near, 1 across the street, 2 down the road, 3 far away. Cars come out of two or three workers.
import { KINDS } from './kinds.js';
import { PLANS } from './plans.js';
import { carModel } from './body.js';
import { tiny } from './tiny.js';

export const BUILD = {}; for (const k in PLANS) BUILD[k] = (lod) => (lod > 2 ? tiny(PLANS[k], KINDS[k]) : carModel(PLANS[k], KINDS[k], lod));
/** Vehicles that are not a car register themselves in BUILD (BUILD.kind = (lod, kind) => Build, see loader.js, heli.js) or bring K.model.
 *  They are asked for levels 0 to 2; the far level is the same as level 2 unless the entry says far: true. */

function here(k) { // one kind on this thread. Kinds without a model of their own borrow one (`like`), or the estate until theirs exists
  const K = KINDS[k], own = K.model && ((l, q) => K.model(l, q, K)), like = PLANS[k] ? k : K.like && PLANS[K.like] ? K.like : null; let make = own || BUILD[k] || BUILD[K.like] || BUILD.furka, b; try { b = [0, 1, 2].map((l) => make(l, k)); } catch (e) { console.warn('vehicle model', k, e); make = BUILD.furka; b = [0, 1, 2].map((l) => make(l, k)); } b.push(!own && like ? make(3, k) : K.far ? make(3, k) : b[2]); return b;
}
/** Hands names to the workers, gives each result to take(k, lods). Resolves with the names nobody could build. */
function workers(names, take) {
  if (typeof Worker === 'undefined' || names.length < 3) return Promise.resolve(names); const todo = [...names], open = new Set(names), n = Math.min(names.length, (navigator.hardwareConcurrency || 4) > 6 ? 3 : 2), W = []; return new Promise((done) => {
    let last = performance.now(); const end = () => { clearInterval(watch); for (const w of W) w.terminate(); done([...open]); }, watch = setInterval(() => { if (performance.now() - last > 30000) end(); }, 1000); let alive = n; for (let i = 0; i < n; i++) { let w; try { w = new Worker(new URL('./model-worker.js', import.meta.url), { type: 'module' }); } catch { end(); return; } W.push(w); w.onerror = () => { w.onerror = null; if (--alive <= 0) end(); }; w.onmessage = (e) => { const m = e.data; last = performance.now(); if (m.k) { if (m.error) console.warn('vehicle model', m.k, m.error); else { open.delete(m.k); take(m.k, m.lods); } } if (todo.length) w.postMessage(todo.shift()); else if (!open.size || --alive <= 0) end(); }; }
  });
}
/** Returns the table for Fleet.load. */
export async function buildModels(only = null, step = null) {
  const out = {}, names = Object.keys(KINDS).filter((k) => !only || only.includes(k)), cars = names.filter((k) => PLANS[k] && !KINDS[k].model), rest = names.filter((k) => !cars.includes(k)); let i = 0; const take = (k, b) => { let r = 0; const mid = KINDS[k].hgt * 0.5, s = b[0].solid; for (let q = 0; q < s.p.length; q += 3) r = Math.max(r, Math.hypot(s.p[q], s.p[q + 1] - mid, s.p[q + 2])); out[k] = { lods: b, radius: r + 0.05, mid }; step?.(++i / names.length); };
  const job = workers(cars, take); for (const k of rest) { take(k, here(k)); await new Promise((f) => setTimeout(f, 0)); } for (const k of await job) if (!out[k]) { take(k, here(k)); await new Promise((f) => setTimeout(f, 0)); }
  const sorted = {}; for (const k of names) sorted[k] = out[k]; return sorted;
}
