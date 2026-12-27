// Builds every vehicle at three levels of detail.
import { KINDS } from './kinds.js';
import { PLANS } from './plans.js';
import { carModel } from './body.js';

export const BUILD = {}; for (const k in PLANS) BUILD[k] = (lod) => carModel(PLANS[k], KINDS[k], lod);
/** Vehicles that are not a car register themselves in BUILD: BUILD.kind = (lod, kind) => Build. See sled.js, groomer.js, heli.js, sleigh.js. */

/** Returns the table for Fleet.load. Kinds without a model of their own borrow one (`like`), or the estate until theirs exists. */
export async function buildModels(only = null, step = null) {
  const out = {}, names = Object.keys(KINDS).filter((k) => !only || only.includes(k)); let i = 0; for (const k of names) { const K = KINDS[k], make = BUILD[k] || BUILD[K.like] || BUILD.furka, b = [0, 1, 2].map((l) => make(l, k)); let r = 0; const mid = K.hgt * 0.5; { const s = b[0].solid; for (let q = 0; q < s.p.length; q += 3) r = Math.max(r, Math.hypot(s.p[q], s.p[q + 1] - mid, s.p[q + 2])); } out[k] = { lods: b, radius: r + 0.05, mid }; step?.(++i / names.length); await new Promise((f) => setTimeout(f, 0)); }
  return out;
}
