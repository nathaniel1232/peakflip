// What the school and Gimlehallen use together: the painted pictures, the light map, and work in small slices.
import { KU, materials } from './kkg-mat.js';
import { drawArt } from './kkg-art.js';
import { bakeLight } from './kkg-light.js';

/** Hands the time back to the game after a few milliseconds of work. */
export function slicer(ms = 4) { let t = performance.now(); return async () => { if (performance.now() - t > ms) { await new Promise((r) => setTimeout(r, 0)); t = performance.now(); } }; }
let ART = null, lit = null;
/** Pictures are painted once and stay. What is added later (door signs) goes up with the next finishArt. */
export async function art(pause) { if (!ART) { materials(); ART = drawArt(pause); } return ART; }
export function finishArt(A) { if (!A.dirty) return; A.dirty = false; if (A.tex) { A.tex.needsUpdate = true; return; } A.tex = A.texture(); KU.tP.value.dispose(); KU.tP.value = A.tex; }
/** The light of all storeys and of the sports hall, worked out once. */
export function lightMap(halls, pause) { return lit || (lit = bakeLight(KU.tL.value.image.data, halls, pause).then(() => { KU.tL.value.needsUpdate = true; })); }
