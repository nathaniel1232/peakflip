// Builds the shapes of cars beside the main thread, so the loading screen keeps moving. In: name of a kind. Out: its four levels as plain arrays.
import { PLANS } from './plans.js';
import { CARS } from './car-kinds.js';
import { carModel } from './body.js';
import { tiny } from './tiny.js';

const pack = (s, give) => { const o = { p: new Float32Array(s.p), n: new Float32Array(s.n), s: new Float32Array(s.s), u: new Float32Array(s.u), c: new Uint8Array(s.c), m: new Uint8Array(s.m), t: new Uint32Array(s.t), count: s.s.length }; for (const k in o) if (o[k].buffer) give.push(o[k].buffer); return o; };
self.onmessage = (e) => {
  const k = e.data, K = CARS[k], give = []; try { const lods = [0, 1, 2, 3].map((l) => { const b = l > 2 ? tiny(PLANS[k], K) : carModel(PLANS[k], K, l); return { solid: pack(b.solid, give), clear: pack(b.clear, give), tris: b.tris }; }); self.postMessage({ k, lods }, give); } catch (x) { self.postMessage({ k, error: String(x.stack || x) }); }
};
self.postMessage({ ready: true });
