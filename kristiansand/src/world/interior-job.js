// What interior-worker.js does with a message. Also called directly by tests in Node and where workers are not allowed.
import { layout } from './interior-plan.js';
import { buildPart, buildShell, outerWalls, thick } from './interior-build.js';
import { siteOf } from './sites.js';

const open = new Map();
const buffers = (l) => { const s = new Set(); for (const g of l) if (g) for (const k in g) if (g[k]?.buffer) s.add(g[k].buffer); return [...s]; };
/** Gives every room its trade: shops sell things, the story decides for its own places. */
export function trades(I) { const p = I.plan, s = siteOf.get(p.b.id); for (const R of I.rooms) { if (R.shop !== undefined) R.sells = s?.sells || s?.trade || p.shops[R.shop]?.kind || 'shop'; else if (s && (R.use === 'store' || R.use === 'work')) R.sells = s.sells || s.trade; } if (s?.kind === 'bar') for (const R of I.rooms) if (R.shop !== undefined) R.sells = 'bar'; if (s?.kind === 'bank') for (const R of I.rooms) if (R.shop !== undefined) R.sells = 'bank'; return I; }
export function make(plan) { const I = trades(layout(plan)); I.bal = plan.balconies.map((c) => plan.edges[c.e].opens.find((o) => o.k === 'balcony' && o.lv === c.lv && o.s > c.s0 && o.s < c.s1)).filter(Boolean); return I; }
export function answer(m) {
  if (m.t === 'open') {
    const plan = m.plan, I = make(plan); open.set(m.id, I); const at = (o) => { for (let e = 0; e < plan.edges.length; e++) { const i = plan.edges[e].opens.indexOf(o); if (i >= 0) return [e, i]; } return null; };
    const rooms = I.rooms.map((R) => { const T = thick(plan), holes = []; if (!R.shut) R.P.forEach((a, i) => { if (a.t < 0) return; const b = R.P[(i + 1) % R.P.length], E = I.C.E[a.t], s0 = (a.u - E.u) * E.tu + (a.v - E.v) * E.tv, s1 = s0 + Math.hypot(b.u - a.u, b.v - a.v); void T; E.e.opens.forEach((o, k) => { if (o.lv === R.lv && o.s >= s0 && o.s < s1) holes.push(a.t * 256 + k); }); }); return { id: R.id, lv: R.lv, use: R.use, unit: R.unit, core: R.core, shut: R.shut, shop: R.shop, sells: R.sells, stair: R.stair, flat: R.flat, P: R.P.map((p) => [p.u, p.v]), holes }; });
    const doors = I.doors.map((d) => ({ id: d.id, lv: d.lv, a: d.a, b: d.b, u: d.u, v: d.v, w: d.w, h: d.h, kind: d.kind, locked: d.locked, main: !!d.main, unit: d.unit, iu: d.iu, iv: d.iv, o: d.o ? at(d.o) : null, y: d.y }));
    const units = I.units.map((U) => ({ i: U.i, door: U.door ? { u: U.door.u, v: U.door.v, iu: U.door.iu, iv: U.door.iv } : null, root: U.root ? U.root.id : -1, shop: U.shop, P: U.P.map((p) => [p.u, p.v]) }));
    return { m: { t: 'open', id: m.id, th: I.th, o: I.out(0, 0), kind: I.kind, rooms, doors, units, stairs: I.stairs.map((s) => ({ a: s.a, b: s.b, w: s.w, lane: s.lane, dir: s.dir, side: s.side, run: s.run, ax: s.ax, unit: s.unit })), out: I.C.E.map((e) => [e.u, e.v]), walls: outerWalls(I, thick(plan)), T: thick(plan) }, move: [] };
  }
  const I = open.get(m.id); if (m.t === 'drop') { open.delete(m.id); return null; } if (!I) return null;
  if (m.t === 'part') { const p = buildPart(I, m.lv, m.which, m.unit); return { m: { t: 'part', id: m.id, key: m.key, lv: m.lv, which: m.which, unit: m.unit, ...p }, move: buffers([p.main, p.glass]) }; }
  if (m.t === 'shell') { const H = new Set(m.holes), E = I.plan.edges, g = buildShell(I.plan, (o, e) => H.has(E.indexOf(e) * 256 + e.opens.indexOf(o))); return { m: { t: 'shell', id: m.id, n: m.n, g }, move: buffers([g]) }; }
  return null;
}
