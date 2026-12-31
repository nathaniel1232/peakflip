// Builds the street things of one map tile step by step: a list of generators that run a few milliseconds per frame.
import { HN, PROPS } from './data.js';
import { Paint, WHITE, YELLOW, OLD } from './street-marks.js';
import { roads, stripes, Site, verge } from './street-net.js';
import { mapLines } from './street-lines.js';
import { mapThings, plots, squares, parks, parking } from './street-plots.js';
import { nearestRoad } from './roads.js';

/** Paint that the map knows: centre lines, edges, crossings. Adds the signs at crossings. Generator. */
export function* mapMarks(S, paint, data) {
  const p = S.p, t = S.t.n, W = S.w; data.zebras = []; let n = 0; for (let q = p.mTile[t]; q < p.mTile[t + 1]; q++) {
    const k = p.mType[q], P = []; for (let i = p.mStart[q]; i < p.mStart[q + 1]; i++) P.push([p.mPts[i * 2] / 100 + S.x0, p.mPts[i * 2 + 1] / 100 + S.z0]); if (P.length < 2) continue; if (++n % 14 === 0) yield;
    if (k === 0) paint.line(P, 0.1, YELLOW + (S.style === 'farm' ? OLD : 0), { dash: 3, gap: 9 }); else if (k === 1) paint.line(P, 0.12, YELLOW, { dash: 9, gap: 3 }); else if (k === 2) paint.line(P, 0.15, WHITE); else if (k === 3) paint.line(P, 0.1, WHITE, { dash: 3, gap: 9 }); else if (k === 4) paint.line(P, 0.1, WHITE + OLD, { dash: 1, gap: 2 });
    else if (k === 5) { const a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[0] - a[0]) / L, nz = (b[1] - a[1]) / L, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; stripes(paint, x, z, nx, nz, L); data.zebras.push([x, z]); const r = nearestRoad(x, z, 12); for (const sd of [1, -1]) { const v = r ? verge(S, r.edge, r.s + sd * 1.9 * -1, sd, { from: 0.45, to: 4, r: 0.25 }) : null; if (v && S.in(v.x, v.z)) S.sign(v.x, v.z, Math.atan2(-v.tx * sd, -v.tz * sd), [['square', 'crossing', 0.66]], { both: true }); } }
  } void HN; void W;
}
/** Paint at bus stops and where a bus lane or a parking bay carries a word. */
function* words(S, paint, out) { for (const s of out.stops) { if (!s.edge || s.edge.w < 5.4) continue; const e = s.edge, r = nearestRoad(s.x, s.z, 25); if (!r) continue; const k = s.side, o = e.w / 2 - 1.3, x = r.x - r.tz * k * o, z = r.z + r.tx * k * o; if (S.in(x, z) && S.style !== 'farm') paint.word('BUSS', x + r.tx * k * -4, z + r.tz * k * -4, r.tx * k, r.tz * k, 1.7, 0.5); } yield; }

/** All steps for a tile. out: { lamps, benches, seats, stops, parking, flags }. */
export function* fill(world, t, bag, paint, sig, wordsAtlas, out) {
  const S = new Site(world, t, bag), data = { zebras: [], zebra: (x, z) => data.zebras.some((q) => Math.hypot(q[0] - x, q[1] - z) < 9) }; S.words = wordsAtlas; yield* mapThings(S, out); yield; yield* mapMarks(S, paint, data); yield; yield* roads(S, paint, sig, data); yield; yield* words(S, paint, out); yield* mapLines(S); yield; yield* parking(S, paint, out); yield; yield* plots(S, out); yield; yield* squares(S, out); yield* parks(S, out); void PROPS;
}
