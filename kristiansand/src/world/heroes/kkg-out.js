// The outside of the school: concrete bands and ribbon windows of the two blocks from the 1970s, and the crossing of 2010 with its woven white and grey bands.
// Written with the house material. The windows are real holes. While the rooms behind them are not there, a painted room closes each of them (one mesh per wing and storey).
import { Shell, SK } from '../shell.js';
import { WALL, ROOF as RF, PANE, FRAME, FACE } from '../plan.js';
import * as P from './kkg-plan.js';
import { slab, skyOf, COL } from './kkg-build.js';

const { W0, WX, NV, KV, NU, NN, NX } = P.LINES, DEEP = 0.17, SU = -57.9, EU = -15, CONC = 0xb7b3a9, CONC2 = 0xa8a49a, DARK = 0x2b3238;
/** Every side of the outline: axis, place, direction out, from, to, C = part of the crossing. */
export const EDGES = [['v', 0, 1, W0, WX], ['v', 0, 1, WX, 0, 1], ['u', 0, 1, NN, NX], ['u', 0, 1, NX, 0, 1], ['v', NN, -1, NU, 0], ['u', NU, -1, NN, NX], ['u', NU, -1, NX, KV, 1], ['v', KV, -1, WX, NU, 1], ['u', WX, 1, NV, KV], ['v', NV, -1, W0, WX], ['u', W0, -1, NV, 0]].map(([ax, p, dir, a, b, c]) => ({ ax, p, dir, a, b, C: !!c }));
/** Point on an edge: s along, y, o metres out. */
const at = (e, s, y, o = 0) => (e.ax === 'v' ? [s, y, e.p + e.dir * o] : [e.p + e.dir * o, y, s]);
const wallQ = (S, e, s0, s1, y0, y1, o = 0, uv = true) => { const l = (e.ax === 'v') === (e.dir > 0), a = l ? s0 : s1, b = l ? s1 : s0; S.quad(at(e, a, y0, o), at(e, b, y0, o), at(e, b, y1, o), at(e, a, y1, o), uv ? (l ? s0 : -s1) : 0, uv ? y0 : 0); };
/** Box on a wall, o0 to o1 metres out of it. */
export const boxOn = (S, e, s0, s1, y0, y1, o0, o1, skip = '') => { const p = e.p + e.dir * o0, q = e.p + e.dir * o1; if (e.ax === 'v') slab(S, s0, y0, p, s1, y1, q, skip); else slab(S, p, y0, s0, q, y1, s1, skip); };
const isHole = (e, c) => c.ax === e.ax && (c.k === 'win' || c.k === 'gate') && c.p0 < e.p + 0.005 && c.p1 > e.p - 0.005 && c.b > e.a && c.a < e.b;

/** Bands of the crossing: from, to, colour, how far out, how far they run on over the old walls. */
const BANDS = [[2.86, 3.28, COL.white, 0.34, 5.4], [3.28, 3.72, COL.dusty, 0.1, 0], [6.62, 6.98, COL.grey, 0.2, 2.6], [6.98, 7.56, COL.white, 0.4, 7.4], [7.56, 8.06, COL.dusty, 0.26, 4.2]];
export function buildOutside() {
  const S = new Shell(40000), panes = new Map(), trim = new Shell(30000), pane = (k) => { let s = panes.get(k); if (!s) panes.set(k, s = new Shell(2000)); return s; };
  const conc = (col = CONC, y1 = 0.9) => S.set(WALL.CONCRETE, SK.WALL, col, 72, FACE.PANELS, 0).size(0.001, 3.7, 7, Math.round(y1 * 20)), panel = (T, col) => T.set(WALL.PANEL, SK.WALL, col, 0, 0, 0).size(0.001, 3.7, 3, 0), flat = (T, col) => T.set(0, SK.TRIM, col, 0, 0).size(0, 0);
  for (const e of EDGES) {
    const H = P.cuts.filter((c) => isHole(e, c)).map((c) => ({ a: Math.max(e.a, c.a), b: Math.min(e.b, c.b), y0: c.y0, y1: c.y1, cut: c })), inC = e.C;
    P.solidParts(e.a, e.b, -2.6, P.EDGE, H, (a, b, y0, y1) => {
      if (b - a < 0.8 && y1 - y0 < 2.2 && y0 > 0.5 && b - a > 0.02 && a > e.a + 0.02 && b < e.b - 0.02) { flat(S, DARK); wallQ(S, e, a, b, y0, y1, -0.1); return; } // between two windows of a ribbon: dark, set back
      if (inC && y0 < 6.6) { panel(S, y0 < 0.2 && y1 > 2.5 ? 0xd9d9d5 : COL.grey); wallQ(S, e, a, b, y0, y1); } else { conc(CONC); wallQ(S, e, a, b, y0, y1); }
    });
    for (const h of H) { // the reveal, the sill, and the pane that stands in for the room
      const { a, b, y0, y1, cut: c } = h, T = S; flat(T, inC ? 0xd4d4cf : 0x8f8b82); const P4 = (s0, o0, yA, s1, o1, yB, s2, o2, yC, s3, o3, yD) => T.quad(at(e, s0, yA, o0), at(e, s1, yB, o1), at(e, s2, yC, o2), at(e, s3, yD, o3)), f = (e.ax === 'v') === (e.dir > 0), [l, r] = f ? [a, b] : [b, a], D = -DEEP;
      P4(l, 0, y0, l, D, y0, l, D, y1, l, 0, y1); P4(r, D, y0, r, 0, y0, r, 0, y1, r, D, y1); P4(l, D, y1, r, D, y1, r, 0, y1, l, 0, y1); P4(l, 0, y0, r, 0, y0, r, D, y0, l, D, y0); if (c.k === 'gate') continue;
      if (!inC) { flat(trim, 0x6e7274); boxOn(trim, e, a, b, y0 - 0.03, y0 + 0.012, -DEEP, 0.045); }
      const room = P.byId[c.room], Z = pane(room ? (room.zone === 'C' ? 'C' : room.zone + room.L) : 'C'), n = Math.max(1, Math.ceil((b - a) / 7.3)), tall = y1 - y0 > 3 ? [[y0, 3.0], [3.0, y1]] : [[y0, y1]]; for (let i = 0; i < n; i++) for (const [q0, q1] of tall) { const s0 = a + (b - a) * i / n, s1 = a + (b - a) * (i + 1) / n; Z.set(inC ? PANE.GRID : PANE.RIBBON, SK.WINDOW, CONC, Math.abs(Math.round(s0 * 7 + y0 * 13)) & 255, FRAME.ANTHRACITE << 2, 0).size(s1 - s0, q1 - q0, Math.abs(Math.round(s0 * 7 + y0 * 13)) & 255, room?.L > 0 ? 1 : 0); wallQ(Z, e, s0, s1, q0, q1, -DEEP, false); }
    }
    // parapet: inner side and cap
    const m = 0.3; flat(S, inC ? 0xdcdcd8 : 0x5b6064); boxOn(S, e, e.a, e.b, P.EDGE, P.EDGE + 0.05, -m, 0.05); conc(CONC2, 0); const f2 = { ...e, dir: -e.dir, p: e.p - e.dir * m }; wallQ(S, f2, e.a, e.b, P.ROOF, P.EDGE);
    if (inC) { // the bands: they run past the corner of the crossing and lie over the old walls
      for (const [y0, y1, col, o, run] of BANDS) { const end = (s) => (EDGES.some((q) => q !== e && !q.C && q.ax === e.ax && q.p === e.p && (Math.abs(q.b - s) < 0.01 || Math.abs(q.a - s) < 0.01)) ? run : 0), corner = (s) => (s === 0 ? o : 0), a = e.a - end(e.a) - 0, b = e.b + end(e.b) + corner(e.b); panel(S, col); let seg = [[a, b]]; if (y0 === 3.28 && e.ax === 'v' && e.p === 0) seg = [[a, SU], [EU, b]]; for (const [p, q] of seg) boxOn(S, e, p, q, y0, y1, 0, o); }
      // upright bands: under one, over the next, like cloth
      const ups = e.ax === 'v' && e.p === 0 ? [[-72.6, 1.0, 0], [SU, 1.5, 1], [EU, 1.2, 0], [-6.2, 0.6, 1]] : e.ax === 'u' && e.p === 0 ? [[-40.6, 1.3, 1], [-27.4, 0.9, 0], [-13.2, 0.6, 1]] : e.ax === 'v' ? [[-66, 1.1, 0], [-45, 0.7, 1], [-29.5, 1.0, 0]] : [];
      for (const [s, w, k] of ups) { const col = k ? COL.white : COL.grey, free = !H.some((h) => h.cut.k === 'gate' && s - w / 2 < h.b + 0.1 && s + w / 2 > h.a - 0.1); panel(S, col); boxOn(S, e, s - w / 2, s + w / 2, free ? -0.6 : 2.6, k ? 6.98 : 2.86, 0, 0.22); boxOn(S, e, s - w / 2, s + w / 2, k ? 7.56 : 2.86, k ? 8.1 : 6.98, 0, k ? 0.46 : 0.44); }
    }
  }
  // roofs
  S.set(RF.FELT, SK.ROOF, 0x4a4c4d, 0, 0).size(0, 0, 11, 0); const y = P.ROOF + 0.1, sh = [-11.9, -14.1, -3.8, -11.5], roof = (a, b, c, d) => S.quad([a, y, d], [c, y, d], [c, y, b], [a, y, b], a, -d); roof(W0 + 0.3, NV + 0.3, WX, -0.3); roof(NU + 0.3, NN + 0.3, -0.3, KV + 0.3); roof(WX - 0.3, KV + 0.3, sh[0], -0.3); roof(sh[2], KV + 0.3, -0.3, -0.3); roof(sh[0], KV + 0.3, sh[2], sh[1]); roof(sh[0], sh[3], sh[2], -0.3);
  flat(S, 0x8d9294); for (const [a, b, c, d] of [[sh[0] - 0.2, sh[1] - 0.2, sh[2] + 0.2, sh[1]], [sh[0] - 0.2, sh[3], sh[2] + 0.2, sh[3] + 0.2], [sh[0] - 0.2, sh[1], sh[0], sh[3]], [sh[2], sh[1], sh[2] + 0.2, sh[3]]]) slab(S, a, P.ROOF, b, c, y + 0.35, d, 'y-');
  for (const r of P.rooms) for (const [a, b, c, d] of skyOf(r)) { flat(S, 0x9a9fa1); for (const [p, q, s, t] of [[a - 0.12, b - 0.12, c + 0.12, b], [a - 0.12, d, c + 0.12, d + 0.12], [a - 0.12, b, a, d], [c, b, c + 0.12, d]]) slab(S, p, y - 0.05, q, s, y + 0.32, t, 'y-'); trim.set(PANE.GRID, SK.GLASS, 0x9fb4b8, 0, 0).size(c - a, d - b, 5, 0); trim.quad([a, y + 0.3, d], [c, y + 0.3, d], [c, y + 0.3, b], [a, y + 0.3, b], 0, 0); }
  // plant on the roofs: ventilation, pipes, the head of the lift
  const plant = (u, v, w, d, h, col = 0x9fa3a3) => { S.set(WALL.SHEET, SK.WALL, col, 0, 0, 0).size(0.001, 3, 5, 0); slab(S, u - w / 2, y, v - d / 2, u + w / 2, y + h, v + d / 2, 'y-y+'); flat(S, 0x7c8182); slab(S, u - w / 2 - 0.05, y + h, v - d / 2 - 0.05, u + w / 2 + 0.05, y + h + 0.06, v + d / 2 + 0.05); }; plant(-124, -17, 9, 4.4, 2.2); plant(-101, -17.4, 5, 3.4, 1.7); plant(-12.2, -82, 4.6, 9, 2.1); plant(-12.4, -101, 3.4, 5, 1.6); plant(-16.2, -27.6, 2.6, 2.8, 1.2, 0xb9bbba); flat(S, 0xa9adad); S.beam([-119.4, y + 0.5, -17], [-103.6, y + 0.5, -17.3], 0.7, 0.7); S.beam([-12.2, y + 0.5, -86.6], [-12.4, y + 0.5, -98.4], 0.7, 0.6); for (let i = 0; i < 9; i++) { const u = W0 + 9 + i * 7.2; S.box(u, y, -6.5 - (i % 2) * 20, 0.16, 0.6, 0.16); S.box(NU + 6 + (i % 3) * 5, y, NN + 6 + i * 7, 0.16, 0.55, 0.16); }
  // roofs over the doors
  const E0 = EDGES[3], S0 = EDGES[1], N0 = EDGES[7], porch = (e, s, w, out, post) => { panel(S, COL.white); boxOn(S, e, s - w / 2, s + w / 2, 2.86, 3.28, 0.34, out); panel(S, COL.dusty); boxOn(S, e, s - w / 2 + 0.08, s + w / 2 - 0.08, 2.78, 2.86, 0.02, out - 0.08); flat(S, 0x55595b); for (const q of post) { const [u, , v] = at(e, q, 0, out - 0.45); S.box(u, -0.3, v, 0.07, 3.1, 0.07); } trim.set(0, SK.LAMP, 0xfff2dc, 0, 0).size(0.4, 0.4); }; porch(E0, -23.0, 7.4, 3.3, [-26.2, -19.8]); porch(S0, -35, 5.2, 2.2, []); porch(N0, -35, 5.2, 2.2, []);
  for (const [v0, v1, o] of [[-48.24, -44.55, 1.38], [-72.17, -68.36, 1.26]]) { const e = EDGES[5]; conc(CONC, 0); boxOn(S, e, v0, v0 + 0.2, -0.4, 2.7, 0, o); boxOn(S, e, v1 - 0.2, v1, -0.4, 2.7, 0, o); boxOn(S, e, v0 - 0.1, v1 + 0.1, 2.7, 2.98, 0, o + 0.15); }
  // downpipes on the old blocks
  flat(trim, 0x7a7e80); for (const [e, L] of [[EDGES[0], [-139.04, -110.24, -88.64]], [EDGES[9], [-131.84, -103.04, -81.44]], [EDGES[2], [-58.95, -80.55, -102.15]], [EDGES[5], [-66.0, -95]]]) for (const s of L) boxOn(trim, e, s - 0.05, s + 0.05, -2.1, 7.3, 0.03, 0.13);
  return { S, trim, panes };
}
export { at as onEdge };
