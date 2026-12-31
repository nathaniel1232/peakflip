// The plan of Kristiansand katedralskole Gimle: every room, door, window and stair. Pure data, runs in node as well (no three here).
//
// School frame: u runs along the long wing towards the east north east, v towards the south south east, y = 0 is the floor of the 1st storey.
// The origin is the south east corner of the crossing. All numbers in metres. The outline is the one on the map (building 79896).
//   building 1 = the crossing of 2010, building 2 = the long wing, building 3 = the north wing. Room numbers: building, floor, running number.
export const ORG = [-1703.42, -2162.94], ROT = 0.3886352467070154, Y1 = 20.04, STOREY = 3.7, YB = -3.4, ROOF = 7.42, EDGE = 8.02;
const c0 = Math.cos(ROT), s0 = Math.sin(ROT);
export const toWorld = (u, v) => [ORG[0] + u * c0 + v * s0, ORG[1] - u * s0 + v * c0], toLocal = (x, z) => { const a = x - ORG[0], b = z - ORG[1]; return [a * c0 - b * s0, a * s0 + b * c0]; };
/** Floor height of a level: -1 basement, 0 = 1st floor, 1 = 2nd floor. */
export const floorY = (L) => (L < 0 ? YB : L * STOREY);
const W0 = -146.24, WX = -73.93, NV = -33.68, KV = -26.1, NU = -24.3, NN = -114.8, NX = -44.55, OUT = 0.35, IN = 0.1;
export const LINES = { W0, WX, NV, KV, NU, NN, NX };
export const OUTLINE = [[0, 0], [W0, 0], [W0, NV], [WX, NV], [WX, KV], [NU, KV], [NU, NN], [0, NN]];
export const inside = (u, v, g = 0) => (u > W0 - g && u < WX + g && v > NV - g && v < g) || (u >= WX - g && u < g && v > KV - g && v < g) || (u > NU - g && u < g && v > NN - g && v <= KV + g);
/** Zones for drawing: W long wing, N north wing, C crossing. */
export const zoneOf = (u, v) => (u < WX ? 'W' : v < NX ? 'N' : 'C');

export const rooms = [], cuts = [], doors = [], rails = [], stairs = [], byId = {};
/** Room between grid lines. Sides on the outline become outer walls, 0.35 m thick, the others share a wall of 0.2 m. */
function R(id, L, k, u0, v0, u1, v1, o = {}) {
  const m = (u, v) => !inside(u, v, 0), a = m(u0 - 0.2, (v0 + v1) / 2), b = m(u1 + 0.2, (v0 + v1) / 2), c = m((u0 + u1) / 2, v0 - 0.2), d = m((u0 + u1) / 2, v1 + 0.2), t = (q, s) => (o.thin?.includes(s) ? 0 : q ? OUT : IN);
  const r = { id, L, k, u0: u0 + t(a, 'w'), v0: v0 + t(c, 'n'), u1: u1 - t(b, 'e'), v1: v1 - t(d, 's'), out: { w: a, e: b, n: c, s: d }, h: 2.9, no: '', name: '', win: true, fl: 'lino', wall: 0xeeede8, zone: zoneOf((u0 + u1) / 2, (v0 + v1) / 2), ...o }; r.y = floorY(L) + (o.dy || 0); r.w = r.u1 - r.u0; r.d = r.v1 - r.v0; r.cu = (r.u0 + r.u1) / 2; r.cv = (r.v0 + r.v1) / 2; r.i = rooms.length; if (byId[id]) throw new Error('twice ' + id); rooms.push(r); byId[id] = r; return r;
}
/** Hole in a wall. ax 'u': the wall stands at u = p and runs along v from a to b; ax 'v' the other way round. y0, y1 above the 1st floor. */
function cut(ax, p, a, b, y0, y1, k, o = {}) { const q = { ax, p0: p - IN, p1: p + IN, a, b, y0, y1, k, ...o }; cuts.push(q); return q; }
/** Door in the middle c of a wall, w wide. room = the room behind it (its sign hangs there); hand = +1 or -1: side of the wall it swings to. */
function door(L, ax, p, c, room, o = {}) { const w = o.w || 0.98, y = floorY(L), side = o.side || 0, a = c - w / 2 - (side < 0 ? 0.55 : 0), b = c + w / 2 + (side > 0 ? 0.55 : 0), h = o.h || 2.12; cut(ax, p, a, b, y, y + h, 'door', { door: doors.length, L }); const d = { i: doors.length, L, ax, p, c, w, h, y, room, k: 'wood', side, hand: 1, ...o }; doors.push(d); return d; }
/** No wall at all between two rooms. */
const open = (L, ax, p, a, b, h = 2.6, o = {}) => cut(ax, p, a, b, floorY(L), floorY(L) + h, 'open', { L, ...o });
const glass = (L, ax, p, a, b, y0 = 0.1, h = 2.6, o = {}) => cut(ax, p, a, b, floorY(L) + y0, floorY(L) + h, 'glass', { L, ...o });
const rail = (L, a, b, o = {}) => rails.push({ L, y: floorY(L), a, b, h: 1.05, k: 'glass', ...o });

// ---- building 2: the long wing ------------------------------------------------------------------------------------------
const MU = Array.from({ length: 11 }, (_, k) => (k === 10 ? WX : W0 + 7.2 * k)), VA = -25.4, VB = -22.4, VC = -11.5, VD = -8.5; // lines of the modules; corridor north, core, corridor south
const cls = (n, L, k, row, o = {}) => { const s = row === 'S', r = R('kkg-' + n, L, 'class', MU[k], s ? VD : NV, MU[k + 1], s ? 0 : VA, { no: n, side: s ? 's' : 'n', ...o }); door(L, 'v', s ? VD : VA, MU[k] + 1.0 + (o.dx || 0), r.id, { side: 1, hand: s ? 1 : -1 }); return r; };
for (const L of [0, 1]) {
  const n0 = 2101 + L * 100;
  R('kkg-n2' + (L + 1), L, 'corridor', W0, VA, WX, VB, { h: 2.65, band: 'u', name: 'Corridor north' }); R('kkg-s2' + (L + 1), L, 'corridor', W0, VC, WX, VD, { h: 2.65, band: 'u', name: 'Corridor south' });
  for (let k = 0; k < 10; k++) cls(String(n0 + k), L, k, 'S');
  if (L) for (let k = 0; k < 10; k++) cls(String(n0 + 10 + k), L, k, 'N');
}
// science in the north row of the 1st floor: chemistry, preparation, physics, biology; then five classrooms
{ const lab = (n, name, a, b, sci, o = {}) => { const r = R('kkg-' + n, 0, 'lab', a, NV, b, VA, { no: n, name, sci, side: 'n', wall: 0xe9ebe8, ...o }); door(0, 'v', VA, a + 1.0, r.id, { side: 1, hand: -1 }); return r; };
  lab('2111', 'Kjemi', W0, W0 + 10.8, 'chem'); const p = R('kkg-2112', 0, 'prep', W0 + 10.8, NV, W0 + 14.4, VA, { no: '2112', name: 'Forberedelse', wall: 0xe9ebe8 }); door(0, 'v', VA, W0 + 12.6, p.id, { hand: -1 }); door(0, 'u', W0 + 10.8, -31.8, p.id, { hand: 1, plain: true }); door(0, 'u', W0 + 14.4, -31.8, p.id, { hand: -1, plain: true });
  lab('2113', 'Fysikk', W0 + 14.4, W0 + 25.2, 'phys'); lab('2114', 'Biologi', W0 + 25.2, W0 + 36, 'bio'); for (let k = 5; k < 10; k++) cls(String(2110 + k), 0, k, 'N'); }
// the core between the corridors
for (const L of [-1, 0, 1]) {
  if (L >= 0) {
    R('kkg-stw' + L, L, 'stairs', W0, VB, MU[1], VC, { h: L ? 2.9 : 3.35, name: 'Stairs west', fl: 'stone' }); open(L, 'v', VB, W0 + 4.2, MU[1] - 0.45, 2.6); open(L, 'v', VC, W0 + 0.6, MU[1] - 0.45, 2.6);
    R('kkg-ste' + L, L, 'stairs', MU[8], VB, MU[9], VC, { h: L ? 2.9 : 3.35, name: 'Stairs east', fl: 'stone' }); open(L, 'v', VB, MU[8] + 4.2, MU[9] - 0.45, 2.6); open(L, 'v', VC, MU[8] + 0.45, MU[9] - 0.45, 2.6);
    const a = R('kkg-wcg2' + L, L, 'wc', MU[1], VB, MU[2], -17, { name: 'WC', fl: 'tile', wall: 0xf2f3f1, win: false }), b = R('kkg-wcb2' + L, L, 'wc', MU[1], -17, MU[2], VC, { name: 'WC', fl: 'tile', wall: 0xf2f3f1, win: false }); door(L, 'v', VB, MU[1] + 1.2, a.id, { hand: 1, wc: true }); door(L, 'v', VC, MU[1] + 1.2, b.id, { hand: -1, wc: true });
    const e = R('kkg-wcg3' + L, L, 'wc', MU[7], VB, MU[8], -17, { name: 'WC', fl: 'tile', wall: 0xf2f3f1, win: false }), f = R('kkg-cl2' + L, L, 'store', MU[7], -17, MU[8], VC, { name: 'Renhold', win: false }); door(L, 'v', VB, MU[7] + 1.2, e.id, { hand: 1, wc: true }); door(L, 'v', VC, MU[7] + 1.2, f.id, { hand: -1, plain: true });
    const t = R('kkg-torg' + L, L, 'lounge', MU[9], VB, WX, VC, { name: L ? 'Studietorg' : 'Elevtorg', band: 'v', h: 2.75, win: false }); open(L, 'v', VB, MU[9] + 0.5, WX - 0.5, 2.6); open(L, 'v', VC, MU[9] + 0.5, WX - 0.5, 2.6);
  }
}
{ const core = (n, L, k, a, b, name, o = {}) => { const r = R('kkg-' + n, L, k, a, VB, b, VC, { no: n, name, win: false, sky: L === 1, ...o }); door(L, 'v', VB, a + 1.2, r.id, { side: 1, hand: 1 }); door(L, 'v', VC, a + 1.2, r.id, { side: 1, hand: -1 }); glass(L, 'v', VC, a + 3, b - 1, 0.9, 2.3); glass(L, 'v', VB, a + 3, b - 1, 0.9, 2.3); return r; };
  core('2121', 0, 'project', MU[2], MU[4], 'Prosjektrom'); core('2122', 0, 'group', MU[4], MU[4] + 3.6, 'Grupperom'); core('2123', 0, 'group', MU[4] + 3.6, MU[5], 'Grupperom'); core('2124', 0, 'staff', MU[5], MU[7], 'Arbeidsrom realfag', { fl: 'carpet' });
  core('2221', 1, 'study', MU[2], MU[4], 'Lesesal', { fl: 'carpet' }); core('2222', 1, 'group', MU[4], MU[4] + 3.6, 'Grupperom'); core('2223', 1, 'group', MU[4] + 3.6, MU[5], 'Grupperom'); core('2229', 1, 'project', MU[5], MU[7], 'Innovasjon', { wall: 0xe8c65a, accent: true }); }
// basement of the long wing: rooms with a strip of windows to the south, where the ground is 2 m lower
R('kkg-b2', -1, 'corridor', W0, VC, WX, VD, { h: 2.75, name: 'Corridor basement', win: false, wall: 0xdcdbd5 });
for (const [n, k, a, b, name, o] of [['2001', 'shelter', 0, 1, 'Tilfluktsrom', { wall: 0xc9ccc6, fl: 'conc', heavy: true }], ['2002', 'vent', 1, 3, 'Ventilasjon', { fl: 'conc', wall: 0xcfd0cb }], ['2003', 'store', 3, 4, 'Lager', { fl: 'conc' }], ['2004', 'drama', 4, 6, 'Dramasal', { fl: 'black', wall: 0x2b2b2d }], ['2005', 'practice', 6, 6.5, 'Øverom 1', {}], ['2006', 'practice', 6.5, 7, 'Øverom 2', {}], ['2007', 'music', 7, 9, 'Musikkrom', { fl: 'wood' }], ['2008', 'cellar', 9, 10, 'Elevkjeller', { wall: 0x3f6f73, accent: true }]]) {
  const at = (q) => (q === 10 ? WX : W0 + 7.2 * q), r = R('kkg-' + n, -1, k, at(a), VD, at(b), 0, { no: n, name, side: 's', h: 2.85, ...o }); door(-1, 'v', VD, at(a) + 1.1, r.id, { hand: 1, heavy: !!o.heavy, w: o.heavy || k === 'vent' ? 1.2 : 0.98 }); }
R('kkg-stw-1', -1, 'stairs', W0, VB, MU[1], VC, { h: 3.05, name: 'Stairs west', fl: 'stone', wall: 0xdcdbd5, win: false }); open(-1, 'v', VC, W0 + 0.6, MU[1] - 0.45, 2.5); R('kkg-ste-1', -1, 'stairs', MU[8], VB, MU[9], VC, { h: 3.05, name: 'Stairs east', fl: 'stone', wall: 0xdcdbd5, win: false }); open(-1, 'v', VC, MU[8] + 0.45, MU[9] - 0.45, 2.5);

// ---- building 1: the crossing -------------------------------------------------------------------------------------------
const SU = -57.9, SE = -41.9, BV = -19, EU = -15, TOP = 6.62; // the seating stair from SU to SE, the edge of the balcony, the west side of the eastern part, ceiling of the hall
const CX = { crossing: true };
R('kkg-streetw', 0, 'street', WX, KV, SU, VB, { h: 2.85, band: 'u', name: 'Krysset', ...CX }); R('kkg-street', 0, 'street', SU, KV, 0, BV, { h: 2.85, band: 'u', name: 'Krysset', ...CX }); open(0, 'u', SU, KV + OUT, VB - IN, 2.85); open(0, 'u', WX, VA + IN, VB - IN, 2.65);
R('kkg', 0, 'hall', SU, BV, EU, 0, { h: TOP, band: 'x', name: 'Kantine og sittetrapp', ...CX }); open(0, 'v', BV, SE + 0.1, EU, 2.85); cut('v', BV, SU + IN, EU, STOREY, TOP, 'void');
R('kkg-lounge', 0, 'lounge', WX, VC, SU, 0, { h: 2.85, band: 'u', name: 'Elevtorg', ...CX }); open(0, 'u', WX, VC + IN, VD - IN, 2.65); open(0, 'u', SU, VC + IN, -OUT, 2.85); cut('u', SU, BV, -OUT, STOREY, TOP, 'void');
R('kkg-aud', 0, 'aud', WX, VB, SU, VC, { no: '1115', name: 'Auditorium', win: false, h: 3.3, fl: 'carpet', wall: 0x3b3f45, pit: true }); door(0, 'u', SU, -20.6, 'kkg-aud', { w: 1.6, two: true, hand: -1, glass: false }); door(0, 'v', VC, -59.4, 'kkg-aud', { w: 1.6, two: true, hand: -1, glass: false });
R('kkg-foyer', 0, 'foyer', EU, BV, 0, -14.1, { h: 2.85, band: 'u', name: 'Foajé', ...CX }); open(0, 'v', BV, EU, -OUT, 2.85); open(0, 'u', EU, BV, -14.1 - IN, 2.85); R('kkg-alkw', 0, 'foyer', EU, -14.1, -11.9, VC, { h: 2.85, name: 'Foajé', ...CX }); open(0, 'v', -14.1, EU, -11.9 - IN, 2.85); open(0, 'u', EU, -14.1 + IN, VC - IN, 2.85); R('kkg-alke', 0, 'foyer', -3.8, -14.1, 0, VC, { h: 2.85, name: 'Foajé', ...CX }); open(0, 'v', -14.1, -3.8 + IN, -OUT, 2.85);
R('kkg-shaft', 0, 'shaft', -11.9, -14.1, -3.8, VC, { h: ROOF, name: 'Atrium', win: false, fl: 'gravel', ...CX }); for (const L of [0, 1]) { glass(L, 'v', -14.1, -11.7, -4, 0.05, 2.8); glass(L, 'u', -11.9, -13.9, VC - 0.2, 0.05, 2.8); glass(L, 'u', -3.8, -13.9, VC - 0.2, 0.05, 2.8); } glass(0, 'v', VC, -11.2, -4.5, 1.0, 2.4);
R('kkg-kitchen', 0, 'kitchen', EU, VC, 0, 0, { no: '1110', name: 'Kjøkken', fl: 'tile', wall: 0xf0f1ee, h: 2.85 }); cut('u', EU, -9.6, -3.4, 0, 2.3, 'counter', { L: 0 }); door(0, 'u', EU, -10.7, 'kkg-kitchen', { hand: 1, plain: true });
R('kkg-torg', 0, 'torg', EU, NX, -9, KV, { h: 2.85, band: 'v', name: 'Servicetorg', thin: 's', ...CX }); cut('v', KV + 0.175, EU, -9, 0, 2.85, 'open', { L: 0, p0: KV - 0.01, p1: KV + OUT + 0.01 });
R('kkg-service', 0, 'service', -9, -37, 0, KV, { no: '1101', name: 'Servicetorg', h: 2.85, fl: 'carpet' }); cut('u', -9, -35.8, -28.2, 0, 2.5, 'counter', { L: 0 }); door(0, 'u', -9, -27.1, 'kkg-service', { hand: 1, glass: true }); const o1 = R('kkg-1102', 0, 'office', -9, NX, 0, -37, { no: '1102', name: 'Elevtjeneste', fl: 'carpet', h: 2.85 }); door(0, 'u', -9, -38.2, o1.id, { side: -1, hand: 1 });
for (const L of [0, 1]) {
  R('kkg-stc' + L, L, 'stairs', NU, -36, -17.3, KV, { h: L ? 2.9 : 3.35, name: 'Main stairs', fl: 'stone', thin: 's' }); cut('v', KV + 0.175, NU + 0.4, -17.5, floorY(L), floorY(L) + 2.75, 'open', { L, p0: KV - 0.01, p1: KV + OUT + 0.01 }); const lift = R('kkg-lift' + L, L, 'lift', -17.3, -28.5, EU, KV, { win: false, h: 2.4, name: 'Lift', fl: 'stone', thin: 's' }); cut('v', KV + 0.175, -16.7, -15.6, floorY(L), floorY(L) + 2.1, 'lift', { L, p0: KV - 0.01, p1: KV + OUT + 0.01 });
  const c = R('kkg-cl1' + L, L, 'store', -17.3, -36, EU, -28.5, { win: false, name: 'Renhold' }); door(L, 'u', EU, -32, c.id, { hand: -1, plain: true }); const a = R('kkg-wcg1' + L, L, 'wc', NU, -40.3, EU, -36, { name: 'WC', fl: 'tile', wall: 0xf2f3f1, high: true }), b = R('kkg-wcb1' + L, L, 'wc', NU, NX, EU, -40.3, { name: 'WC', fl: 'tile', wall: 0xf2f3f1, high: true }); door(L, 'u', EU, -37.2, a.id, { hand: -1, wc: true }); door(L, 'u', EU, -41.5, b.id, { hand: -1, wc: true });
}
// 2nd floor of the crossing: library, balcony, study places, group rooms
R('kkg-lib', 1, 'library', WX, KV, SU, 0, { name: 'Bibliotek', fl: 'carpet', band: 'x', ...CX }); open(1, 'u', WX, VA + IN, VB - IN, 2.65); open(1, 'u', WX, VC + IN, VD - IN, 2.65); R('kkg-lib2', 1, 'libbal', SU, KV, SE, BV, { name: 'Bibliotek', band: 'u', ...CX }); open(1, 'u', SU, KV + OUT, BV - IN, 2.9);
R('kkg-balcony', 1, 'street', SE, KV, 0, BV, { name: 'Galleri', h: 2.9, band: 'u', ...CX }); open(1, 'u', SE, KV + OUT, BV - IN, 2.9);
rail(1, [SU, 0 - OUT], [SU, BV]); rail(1, [SE, BV], [EU, BV]);
R('kkg-foyer2', 1, 'studyopen', EU, BV, 0, -14.1, { h: 2.9, band: 'u', name: 'Studieplasser', ...CX }); open(1, 'v', BV, EU, -OUT, 2.9); R('kkg-alkw2', 1, 'studyopen', EU, -14.1, -11.9, VC, { h: 2.9, name: 'Studieplasser', ...CX }); open(1, 'v', -14.1, EU, -11.9 - IN, 2.9); R('kkg-alke2', 1, 'studyopen', -3.8, -14.1, 0, VC, { h: 2.9, name: 'Studieplasser', ...CX }); open(1, 'v', -14.1, -3.8 + IN, -OUT, 2.9); glass(1, 'u', EU, BV + 0.3, VC - 0.3, 0.9, 2.8); glass(1, 'u', EU, VC + 0.3, -0.6, 0.9, 2.8);
{ const a = R('kkg-1201', 1, 'class', EU, VC, -7.5, 0, { no: '1201', side: 's' }), b = R('kkg-1202', 1, 'class', -7.5, VC, 0, 0, { no: '1202', side: 's', flip: true }); door(1, 'v', VC, -13.9, a.id, { hand: 1 }); door(1, 'v', VC, -1.6, b.id, { hand: 1 }); }
R('kkg-gang12', 1, 'corridor', EU, NX, -9, KV, { h: 2.75, band: 'v', name: 'Galleri', thin: 's', ...CX }); cut('v', KV + 0.175, EU, -9, STOREY, STOREY + 2.75, 'open', { L: 1, p0: KV - 0.01, p1: KV + OUT + 0.01 });
for (let i = 0; i < 4; i++) { const v0 = NX + i * 4.6125, r = R('kkg-' + (1206 - i), 1, 'group', -9, v0, 0, v0 + 4.6125, { no: String(1206 - i), name: 'Grupperom', fl: 'carpet' }); door(1, 'u', -9, v0 + 1.1, r.id, { side: 1, hand: 1 }); }

// ---- building 3: the north wing -----------------------------------------------------------------------------------------
const MV = Array.from({ length: 11 }, (_, k) => (k === 10 ? NN : NX - 7.2 * k)), UA = -14.2, UB = -10.3; // k grows towards the north
for (const L of [-1, 0, 1]) { R('kkg-c3' + (L + 1), L, 'corridor', UA, NN, UB, NX, { h: L < 0 ? 2.75 : 2.65, band: 'v', name: L < 0 ? 'Boksamlingen' : 'Corridor', wall: L < 0 ? 0xe4e0d6 : 0xeeede8 }); if (L >= 0) open(L, 'v', NX, UA + 0.2, UB - 0.2, 2.65); }
const side3 = (n, L, k, a, b, E, o = {}) => { const r = R('kkg-' + n, L, k, E ? UB : NU, MV[b], E ? 0 : UA, MV[a], { no: n, side: E ? 'e' : 'w', ...o }); door(L, 'u', E ? UB : UA, MV[b] + 1.0 + (o.dv || 0), r.id, { side: k === 'class' || k === 'staff' || k === 'office' ? 1 : 0, hand: E ? 1 : -1 }); return r; };
for (const L of [-1, 0, 1]) for (const [k, id] of [[0, 'sts'], [3, 'stn']]) { const h = L < 0 ? 3.05 : L ? 2.9 : 3.35, r = R('kkg-' + id + L, L, 'stairs', NU, MV[k + 1], UA, MV[k], { h, name: 'Stairs', fl: 'stone', win: L >= 0, wall: L < 0 ? 0xdcdbd5 : 0xeeede8 }); open(L, 'u', UA, MV[k + 1] + 0.4, MV[k] - 0.4, L < 0 ? 2.5 : 2.6); }
// 1st floor
{ const it = side3('3101', 0, 'it', 0, 1, true, { name: 'IT-hjelp', fl: 'carpet' }); cut('u', UB, MV[1] + 2.6, MV[0] - 1.2, 1.05, 2.3, 'counter', { L: 0 }); side3('3102', 0, 'office', 1, 2, true, { name: 'Resepsjon og administrasjon', fl: 'carpet' });
  R('kkg-rad', 0, 'advice', UB, MV[5], -5.2, MV[2], { name: 'Rådgivertorget', h: 2.65, win: false, wall: 0xdfe4df }); open(0, 'u', UB, MV[5] + 0.5, MV[2] - 0.5, 2.65); for (let i = 0; i < 6; i++) { const v1 = MV[2] - i * 3.6, r = R('kkg-' + (3115 + i), 0, 'office', -5.2, v1 - 3.6, 0, v1, { no: String(3115 + i), name: 'Rådgiver', fl: 'carpet', small: true }); door(0, 'u', -5.2, v1 - 2.6, r.id, { side: 1, hand: 1 }); }
  side3('3103', 0, 'class', 5, 6, true); side3('3104', 0, 'class', 6, 7, true); side3('3105', 0, 'class', 7, 8, true); side3('3106', 0, 'class', 8, 9, true); side3('3121', 0, 'staff', 1, 3, false, { name: 'Personalrom', fl: 'carpet', lunch: true }); side3('3122', 0, 'staff', 4, 6, false, { name: 'Lærerarbeidsrom', fl: 'carpet' }); side3('3123', 0, 'class', 6, 7, false); side3('3124', 0, 'class', 7, 8, false); side3('3125', 0, 'class', 8, 9, false); }
// 2nd floor: 3201 to 3221, the health service at the north end looks towards Gimlehallen
{ let n = 3201; for (let k = 0; k < 9; k++) { side3(String(n++), 1, 'class', k, k + 1, true, n === 3210 ? { name: 'Salg, service og reiseliv' } : {}); } for (const k of [1, 2, 4, 5, 6, 7, 8]) side3(String(n++), 1, 'class', k, k + 1, false); }
for (const [L, a, b, k, na, nb] of [[0, '3126', '3127', 'store', 'Kopirom', 'Lager'], [1, '3222', '3223', 'health', 'Helsesykepleier', 'Helsesykepleier']]) { const e = R('kkg-' + a, L, k, UB, NN, 0, MV[9], { no: a, name: na }), w = R('kkg-' + b, L, k, NU, NN, UA, MV[9], { no: b, name: nb }); door(L, 'u', UB, MV[9] - 1.2, e.id, { hand: 1 }); door(L, 'u', UA, MV[9] - 1.2, w.id, { hand: -1 }); }
// basement: the old books behind glass along the corridor, the room with the paintings, ventilation, stores
{ const b = (n, k, a, z, E, name, o = {}) => side3(n, -1, k, a, z, E, { name, win: false, h: 2.75, fl: 'conc', ...o }); b('3001', 'meeting', 1, 3, true, 'Håsås-rommet', { fl: 'wood', wall: 0xe7e3d8 }); b('3002', 'store', 0, 1, true, 'Lager'); b('3003', 'wardrobe', 3, 5, true, 'Garderobe', { fl: 'tile' }); b('3004', 'vent', 5, 7, true, 'Ventilasjon', { wall: 0xcfd0cb }); b('3005', 'power', 7, 8, true, 'Tavlerom'); b('3006', 'store', 8, 9, true, 'Lager'); b('3007', 'archive', 1, 3, false, 'Arkiv'); b('3008', 'store', 4, 6, false, 'Lager kantine'); b('3009', 'store', 6, 9, false, 'Møbellager'); }

// ---- outer doors: out = way out, sill = height of the ground there is worked out later --------------------------------------------
export const gates = [];
function gate(id, L, ax, p, c, dir, o = {}) { const w = o.w || 1.8, y = floorY(L), h = o.h || 2.3, lo = Math.min(p, p - dir * OUT) - 0.01, hi = Math.max(p, p - dir * OUT) + 0.01, a = c - w / 2, b = c + w / 2; for (const q of cuts) if (q.k === 'win' && q.ax === ax && q.p0 < p && q.p1 > p) q.near = 1; cuts.push({ ax, p0: lo, p1: hi, a, b, y0: y, y1: y + h, k: 'gate', L, gate: gates.length }); const g = { i: gates.length, id, L, ax, p, c, w, h, y, dir, k: 'slide', ...o }; gates.push(g); return g; }
gate('main', 0, 'u', 0, -23.9, 1, { w: 2.6, h: 2.5, name: 'Hovedinngang' }); gate('south', 0, 'v', 0, -35, 1, { w: 2.6, h: 2.5, name: 'Inngang sør' }); gate('north', 0, 'v', KV, -35, -1, { w: 2.6, h: 2.5, name: 'Inngang nord' });
gate('west1', 0, 'u', W0, -10, -1, { k: 'swing', w: 1.1, h: 2.15 }); gate('west2', 0, 'u', W0, -23.9, -1, { k: 'swing', w: 1.1, h: 2.15 }); gate('north3', 0, 'v', NN, -12.25, -1, { k: 'swing', w: 1.1, h: 2.15 }); gate('yard1', 0, 'u', NU, -46.4, -1, { k: 'swing', w: 1.6, h: 2.15, two: true }); gate('yard2', 0, 'u', NU, -70.25, -1, { k: 'swing', w: 1.6, h: 2.15, two: true });

// ---- windows: every outer side of a room gets its ribbon or its glass wall ------------------------------------------------------
export const facadeWin = { old: [[0.9, 2.75], [4.6, 6.45]], sunk: [-1.55, -0.62] };
for (const r of rooms) for (const [s, ax, p, dir, a, b] of [['w', 'u', r.u0 - OUT, -1, r.v0, r.v1], ['e', 'u', r.u1 + OUT, 1, r.v0, r.v1], ['n', 'v', r.v0 - OUT, -1, r.u0, r.u1], ['s', 'v', r.v1 + OUT, 1, r.u0, r.u1]]) {
  if (!r.out[s] || !r.win || r.k === 'aud' || r.k === 'shaft') continue; const fy = floorY(r.L), W = (a0, b0, y0, y1, k = 'win') => { const lo = Math.min(p, p - dir * OUT) - 0.01, hi = Math.max(p, p - dir * OUT) + 0.01; for (const g of gates) if (g.ax === ax && Math.abs(g.p - p) < 0.05 && g.y < y1 && g.y + g.h > y0) { const g0 = g.c - g.w / 2 - 0.12, g1 = g.c + g.w / 2 + 0.12; if (g0 < b0 && g1 > a0) { if (g0 - a0 > 0.5) W(a0, g0, y0, y1, k); if (b0 - g1 > 0.5) W(g1, b0, y0, y1, k); if (y1 - g.y - g.h > 0.25) W(g0, g1, Math.max(y0, g.y + g.h + 0.12), y1, 'winhigh'); return; } } cuts.push({ ax, p0: lo, p1: hi, a: a0, b: b0, y0, y1, k: 'win', L: r.L, dir, room: r.id, hall: r.k === 'hall' }); };
  if (r.zone !== 'C') { if (r.L < 0) W(a + 0.4, b - 0.4, -1.55, -0.62); else W(a, b, fy + 0.9, fy + (r.h < 2.7 ? r.h - 0.02 : 2.75)); }
  else if (r.k === 'hall') W(a, b, 0.12, TOP - 0.08); else if (r.high) W(a, b, fy + 1.7, fy + 2.75); else W(a, b, fy + (r.k === 'service' || r.k === 'office' || r.k === 'kitchen' || r.k === 'class' || r.k === 'group' ? 0.9 : 0.12), fy + Math.min(2.8, r.h - 0.05));
}

// ---- stairs: two flights with a landing, x along the flight. From the front (level L) up on the left, landing at the back, back on the right ------
/** room: ids per level; along = direction from the front to the back; width of a flight w, start = distance of the first riser from the front wall. */
function flight(id, levels, u, v, dir, o = {}) { const s = { id, levels, u, v, dir, w: 1.6, eye: 0.16, run: 3.3, land: 1.65, n: 22, ...o }; stairs.push(s); return s; }
// u, v: middle of the front edge of the flights; dir: 'n' runs towards -v and so on. turn: +1 = up on the left hand seen from the front
flight('w', [-1, 0, 1], -144.25, -13.7, 'n', { w: 1.55 }); flight('e', [-1, 0, 1], MU[8] + 2, -13.7, 'n', { w: 1.55 }); flight('c', [0, 1], -20.9, -27.6, 'n', { w: 2.2, run: 3.9, land: 2.2 }); flight('s3', [-1, 0, 1], UA - 1.9, NX - 4.9, 'w', { w: 1.55 }); flight('n3', [-1, 0, 1], UA - 1.9, MV[3] - 5.2, 'w', { w: 1.55 });
/** The seating stair: nine steps to sit on, two lanes to walk. */
export const TRIB = { u0: SU + 0.05, u1: SE, v0: BV, v1: -11.35, n: 9, lanes: [[SU + 0.05, SU + 1.95], [-46.9, -45]] };
/** Raked floor of the auditorium: the back aisle at the east end is level with the 1st floor, the front is 1.65 m lower. */
export const PIT = { back: -60.6, front: -70.2, n: 11, drop: 1.65, r: byId['kkg-aud'] };

/** Pieces of a wall that stay after the holes are taken out: calls cb(a0, a1, y0, y1). H: holes [{ a, b, y0, y1 }]. */
export function solidParts(a, b, y0, y1, H, cb) {
  const X = [a, b]; for (const h of H) { if (h.a > a && h.a < b) X.push(h.a); if (h.b > a && h.b < b) X.push(h.b); } X.sort((p, q) => p - q); let run = null; const out = [];
  for (let i = 0; i < X.length - 1; i++) { const p = X[i], q = X[i + 1]; if (q - p < 1e-4) continue; const m = (p + q) / 2, Y = [[y0, y1]]; for (const h of H) { if (h.a > m || h.b < m) continue; for (let j = Y.length - 1; j >= 0; j--) { const [c, d] = Y[j]; if (h.y1 <= c || h.y0 >= d) continue; Y.splice(j, 1); if (h.y1 < d - 1e-4) Y.splice(j, 0, [h.y1, d]); if (h.y0 > c + 1e-4) Y.splice(j, 0, [c, h.y0]); } } const key = Y.map((k) => k.map((n) => n.toFixed(3)).join()).join('|'); if (run && run.key === key && Math.abs(run.b - p) < 1e-4) run.b = q; else out.push(run = { a: p, b: q, key, Y }); }
  for (const r of out) for (const [c, d] of r.Y) cb(r.a, r.b, c, d);
}
/** Holes in one side of a room: [{ a, b, y0, y1, cut }]. */
export function holesOf(r, s) { const ax = s === 'w' || s === 'e' ? 'u' : 'v', p = { w: r.u0, e: r.u1, n: r.v0, s: r.v1 }[s], lo = ax === 'u' ? r.v0 : r.u0, hi = ax === 'u' ? r.v1 : r.u1, y = r.y, t = r.y + r.h, out = []; for (const c of cuts) if (c.ax === ax && p >= c.p0 - 0.03 && p <= c.p1 + 0.03 && c.b > lo + 1e-3 && c.a < hi - 1e-3 && c.y1 > y && c.y0 < t) out.push({ a: Math.max(lo, c.a), b: Math.min(hi, c.b), y0: c.y0, y1: c.y1, cut: c }); return out; }
export const roomAt = (u, v, y) => { let b = null; for (const r of rooms) if (u > r.u0 - 0.12 && u < r.u1 + 0.12 && v > r.v0 - 0.12 && v < r.v1 + 0.12 && y > r.y - (r.pit ? 2 : 0.6) && y < r.y + r.h && (!b || r.h < b.h)) b = r; return b; };
