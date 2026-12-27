// On the frozen lake: the Ice Derby with track, stand, arch and tents, the ice rink, ski tracks, fishermen, warnings, parked ice boats. And the heliport.
import { G } from '../core/G.js';
import { OVAL, landmark, LAKE, polyDist } from './layout.js';
import * as M from './streets-models.js';
import * as N from './streets-models2.js';
import { TY } from './streets-mat.js';
import { smooth, noise2, lerp, rng, TAU, hash2 } from '../core/math.js';

const PI = Math.PI, yaw = (x, z) => Math.atan2(x, z), P = OVAL.path, LEN = P.length;
/** Free for landing and for missions: nothing solid in these circles */
export const KEEP = [[1240, 860, 27], [1290, 965, 6], [1400, 805, 5]];
const front = (id, d, s = 0) => { const l = landmark[id], y = l.rot, q = l.d / 2 + d; return [l.x + Math.sin(y) * q + Math.cos(y) * s, l.z + Math.cos(y) * q - Math.sin(y) * s]; };

export class Lake {
  constructor(S) { Object.assign(this, { S, W: S.world, g: S.ground, pl: S.place, light: S.light, T: S.town }); this.paths = []; }
  /** Point beside the race track. off: metres from the middle, + = outside (left of the driving direction) */
  at(s, off = 0, o = {}) { P.at(((s % LEN) + LEN) % LEN, o); const x = o.x + o.tz * off, z = o.z - o.tx * off; o.x = x; o.z = z; o.ox = o.tz; o.oz = -o.tx; return o; }
  onIce(x, z, m = 0) { return this.W.onLake(x, z) && polyDist(LAKE, x, z) > m; }
  build() {
    for (const [x, z, r] of KEEP) this.pl.take(x, z, r); for (const [d, s, r] of [[13, 3, 4], [11, -14, 3.5], [11, 16, 3.5], [20, 14, 4], [7, 0, 4], [18, 0, 5]]) { const [x, z] = front('whiteturf', d, s); this.pl.take(x, z, r); }
    this._track(); this._village(); this._rink(); this._trails(); this._ice(); this._heliport();
  }
  _track() {
    const { g, pl, light } = this, n = Math.round(LEN / 4), o1 = {}, W = OVAL.w + 1; g.sheet(TY.TRACK, n + 1, 11, (r, c, o) => { const s = r / n * LEN, u = (c / 10 * 2 - 1) * W, p = this.at(s, -u, o1); o.x = p.x; o.z = p.z; o.abs = true; o.y = Math.abs(u) > W - 0.1 ? -0.01 : 0.022; o.lat = u; o.al = s; o.hw = W; o.j = 0; o.ex = 0; o.cv = 0; });
    // chequered line and starting grid
    const line = (s, w, name) => { const p = this.at(s, 0), m = M.floorPrint(name, 17, w); pl.solids.put(m, p.x, 0.03, p.z, { ry: yaw(p.tx, p.tz), hit: false }); }; line(0, 1.0, 'chequer'); for (let k = 0; k < 6; k++) { const a = this.at(LEN - 46 - Math.floor(k / 2) * 17 + 2.6, k % 2 ? -3.4 : 3.4); g.paint(a.x, a.z, yaw(-a.tz, a.tx), 3, 0.16, 0.6, 0.03); }
    { const p = this.at(0, 0); pl.solids.put(N.finishArch(20.4, 5.6), p.x, 0, p.z, { ry: yaw(-p.tx, -p.tz), set: 'big', seed: 0.1 }); for (const e of [-9, 9]) { this.T.lamps.push({ x: p.x + p.ox * e, y: 6.4, z: p.z + p.oz * e, color: 0xfff0dc, power: 2.6, r: 16 }); light.glow(p.x + p.ox * e, 6.3, p.z + p.oz * e, 1.2, 0xfff0dc, 0.9, 0.1); } for (const e of [-11.4, 11.4]) pl.take(p.x + p.ox * e, p.z + p.oz * e, 1.4); }
    // sponsor boards in the straights, straw bales in the bends, running rail at the infield
    const ADS = ['derby', 'ticker', 'bank', 'yeti', 'vento', 'schnee'], bend = (s) => { const a = this.at(s - 6, 0), b = this.at(s + 6, 0); return Math.abs(a.tx * b.tz - a.tz * b.tx) > 0.05; }; let k = 0; for (let s = 6; s < LEN - 3; s += 4.6) { const b = bend(s), gate = this.gate(s, 3.2); if (gate) continue; const p = this.at(s, W + 0.75); if (!b) { if (Math.floor(s / 23) % 3 < 2) pl.solids.put(M.advert(ADS[k++ % 6]), p.x, 0, p.z, { ry: yaw(-p.ox, -p.oz), hit: false }); } }
    for (let s = 4; s < LEN; s += 2.3) { if (!bend(s) || this.gate(s, 3)) continue; const p = this.at(s, W + 0.65 + 0.25 * noise2(s, 1)); pl.solids.put(M.bale(), p.x, 0, p.z, { ry: yaw(-p.ox, -p.oz) + 0.2 * noise2(s * 3.1, 5), loose: { mass: 22, speed: 3, need: 24, burst: 'snowpuff', sound: 'thud' } }); if (hash2(s | 0, 3, 9) < 0.35) pl.solids.put(M.bale(), p.x, 0.48, p.z, { ry: yaw(-p.ox, -p.oz) + 0.3 * noise2(s * 1.7, 9), loose: { mass: 22, speed: 3, need: 24, burst: 'snowpuff', sound: 'thud' } }); }
    let run = []; const end = () => { if (run.length > 1) pl.run(run, (q) => N.raceRail(q), { take: 0.2, loose: { mass: 14, speed: 3.5, need: 22, sound: 'crash_wood' } }); run = []; }; for (let s = 14; s < LEN - 12; s += 3) { if (this.gate(s, 3)) { end(); continue; } const p = this.at(s, -W - 0.5); run.push({ x: p.x, z: p.z, y: 0, nx: p.ox, nz: p.oz, h: 0 }); if (run.length === 5) { const q = run[4]; end(); run.push(q); } } end();
    // stand for the public opposite of the arch, barriers, flags
    for (let i = 0; i < 9; i++) { const p = this.at(16 + i * 6.05, W + 6.2); pl.solids.put(M.stand(6), p.x, 0, p.z, { ry: yaw(-p.ox, -p.oz), set: 'big' }); pl.take(p.x + p.ox * 2.5, p.z + p.oz * 2.5, 4); for (let j = 0; j < 3; j++) { const q = this.at(16 + i * 6.05 - 2 + j * 2, W + 6.2 + (j + 1) * 1.6); this.T.benches.push({ x: q.x, y: 0.92 + (j + 1) * 0.42 - 0.42, z: q.z, rot: yaw(-p.ox, -p.oz), kind: 'stool' }); } }
    const fence = (s0, s1, off) => { const q = []; for (let s = s0; s <= s1 + 0.1; s += (s1 - s0) / Math.round((s1 - s0) / 2.4)) { const p = this.at(s, off); q.push({ x: p.x, z: p.z, y: 0, nx: -p.ox, nz: -p.oz, h: 0 }); } for (let a = 0; a < q.length - 1; a += 8) pl.run(q.slice(a, a + 9), (r) => N.crowdRail(r), { take: 0.2 }); }; fence(12, 70, W + 3.4); fence(84, 124, W + 3.2);
    for (let i = 0; i < 9; i++) { const p = this.at(12 + i * 7.4, W + 12.4); if (pl.claim(p.x, p.z, 0.5)) pl.solids.put(M.flagPole(['ban_derby', 'swiss', 'graub'][i % 3], 7), p.x, 0, p.z, { ry: yaw(p.tx, p.tz) }); } { const p = this.at(0, -W - 5.5); pl.solids.put(N.raceTower(), p.x, 0, p.z, { ry: yaw(p.ox, p.oz), set: 'big' }); pl.take(p.x, p.z, 3); this.T.lamps.push({ x: p.x, y: 4.4, z: p.z, color: 0xffdcae, power: 1.2, r: 9 }); }
    for (let s = 130; s < LEN - 90; s += 88) { const p = this.at(s, W + 2.6); if (!this.gate(s, 6) && pl.free(p.x, p.z, 0.8)) pl.lamp('mast', p.x, p.z, yaw(-p.ox, -p.oz)); }
  }
  /** Places where people walk over the track: marked, without rail or boards. */
  gate(s, m = 0) { for (const g of this.gates || (this.gates = [246, 640])) if (Math.abs(s - g) < 2.6 + m) return g; return 0; }

  _village() {
    const { pl, light, T, g } = this, l = landmark.whiteturf, s = Math.sin(l.rot), c = Math.cos(l.rot), at = (u, v) => [l.x + u * c + v * s, l.z - u * s + v * c], put = (m, u, v, ry = 0, o = {}) => { const [x, z] = at(u, v); return pl.solids.put(m, x, 0, z, { ry: l.rot + ry, ...o }); }, lampAt = (u, y, v, p, r, col = 0xffc98a) => { const [x, z] = at(u, v); T.lamps.push({ x, y, z, color: col, power: p, r }); light.glow(x, y, z, 0.7, col, 0.5, 0.15); };
    // floor of the village: trodden snow
    g.sheet(TY.TRODDEN, 20, 24, (r, q, o) => { const u = -(q / 23 - 0.5) * 78, v = lerp(-9, 32, r / 19), [x, z] = at(u, v), e = Math.min((1 - Math.abs(u) / 39) * 39, v + 9, 32 - v); o.x = x; o.z = z; o.y = 0.02; o.lat = Math.max(0, e); o.hw = 25; o.al = r; o.cv = 0; o.j = 0; o.ex = 1; });
    const row = [[-26, 5, 5, { flag: 0xb3161f }], [-19.6, 5, 5, {}], [-10.6, 11, 6, { ridge: 1 }], [0.2, 6, 6, { open: 1, flag: 0xb3161f }], [11, 12, 6, { ridge: 1 }], [20.6, 5, 5, {}], [27, 5, 5, { flag: 0x23384f }]]; for (const [u, w, d, o] of row) { put(M.pavilion(w, d, o), u, 0, 0, { set: 'big' }); const [x, z] = at(u, 0); pl.take(x, z, w / 2); lampAt(u, 2.6, 0.5, 1.1, 9, 0xffd9a6); }
    // guests who matter: a terrace at the south end with fence, seats, fire
    for (let i = 0; i < 4; i++) { put(N.lounge(i), -33 - (i % 2) * 3.4, 5 + Math.floor(i / 2) * 4.2, i < 2 ? 0 : PI); const [x, z] = at(-33 - (i % 2) * 3.4, 5 + Math.floor(i / 2) * 4.2), r = l.rot + (i < 2 ? 0 : PI); for (const e of [-0.4, 0.4]) T.benches.push({ x: x + Math.cos(r) * e, y: 0, z: z - Math.sin(r) * e, rot: r, kind: 'chair' }); pl.take(x, z, 1); } put(M.pavilion(6, 6, { open: 1, bare: 1, flag: 0xb98d3e }), -34.5, 7, 0, { set: 'big' }); { const q = []; for (const [u, v] of [[-30, 13], [-34.5, 13], [-39, 13], [-39, 8], [-39, 3]]) { const [x, z] = at(u, v), e = u > -38.9 ? [0, 1] : [-1, 0]; q.push({ x, z, y: 0, nx: e[0] * c + e[1] * s, nz: -e[0] * s + e[1] * c, h: 0 }); } pl.run(q, (k) => N.raceRail(k)); }
    for (const [u, v] of [[-34.6, 9.2], [23.6, 12.5], [-22.6, 13.5]]) { const [x, z] = at(u, v); put(N.fireBasket(), u, v); this.S.fires.push({ x, y: 0.72, z }); T.lamps.push({ x, y: 1.1, z, color: 0xff8a34, power: 1.6, r: 8 }); light.glow(x, 0.85, z, 0.9, 0xff8a30, 0.8, 0.05); pl.take(x, z, 0.8); }
    for (const [u, v] of [[-27, 9], [27, 9.5], [31, 13], [24.8, 18]]) { put(M.barrel(), u, v); const [x, z] = at(u, v); T.tables.push({ x, y: 0, z }); pl.take(x, z, 0.6); } for (const [u, k] of [[-31, 'ban_derby'], [-15.6, 'swiss'], [-5, 'ban_derby'], [5.6, 'graub'], [17, 'ban_derby'], [31, 'ban_derby']]) put(M.flagPole(k, 7), u, 4.6);
    // lights from pole to pole over the square
    const poles = [[-29, 26], [-14, 30], [6, 30], [30, 27], [30, 5], [-29, 5]]; for (const [u, v] of poles) { const [x, z] = at(u, v); put(M.lightPole(), u, v); pl.take(x, z, 0.4); } const tip = (i) => { const [x, z] = at(...poles[i]); return [x, 5.4, z]; }; for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [5, 0], [5, 1], [4, 2]]) light.strand(tip(a), tip(b), { sag: 1.0, step: 0.7, r: 0.17, seed: 0.2, k: 0.85 }); for (const [u, v] of [[-12, 17], [9, 17], [22, 19]]) { const [x, z] = at(u, v); T.lamps.push({ x, y: 4.2, z, color: 0xffba6e, power: 0.8, r: 14 }); }
    put(M.sign([['rect', 'way_centre_l', 1.2, 0.2]]), 19, 27, PI); put(M.column(['derby', 'ticker', 'vollgas', 'schnee']), -21, 9.5, 0.3); { const [x, z] = at(-21, 9.5); pl.take(x, z, 0.9); } put(M.logs(), 14.8, -4.2, 0); this.village = { at };
    pl.snowman(...at(33.5, 20), l.rot + 0.4, 10);
  }

  _rink() { // rounded rectangle near the west shore
    const { pl, g, T } = this, cx = 1040, cz = 992, a = yaw(120, -110) - PI / 2, L = 26, B = 13, rc = 7, s = Math.sin(a), c = Math.cos(a), at = (u, v) => [cx + u * c + v * s, cz - u * s + v * c]; this.rink = { x: cx, z: cz, rot: a, L, B, at }; pl.take(cx, cz, 30); const loop = []; for (const [sx, sz, a0] of [[1, 1, 0], [1, -1, PI / 2], [-1, -1, PI], [-1, 1, 1.5 * PI]]) for (let i = 0; i <= 6; i++) { const q = a0 + i / 6 * PI / 2, u = sx * (L - rc) + Math.sin(q) * rc, v = sz * (B - rc) + Math.cos(q) * rc; loop.push([u, v, Math.sin(q), Math.cos(q)]); } loop.push(loop[0]);
    const R = loop.length; g.sheet(TY.RINK, R, 6, (r, k, o) => { const q = loop[R - 1 - r], t = 1 - k / 5, [x, z] = at(q[0] * t, q[1] * t); o.x = x; o.z = z; o.abs = true; o.y = 0.018; o.lat = (1 - t) * 13; o.hw = 40; o.al = r; o.cv = o.j = o.ex = 0; });
    const wall = (list) => pl.run(list.map((q) => { const [x, z] = at(q[0], q[1]); return { x, z, y: 0, nx: -(q[2] * c + q[3] * s), nz: -(-q[2] * s + q[3] * c), h: 0 }; }), (k) => N.boardRun(k), { take: 0.4 }); const pts = []; for (let i = 0; i < R - 1; i++) { const p = loop[i], q = loop[i + 1], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(d / 3)); for (let k = 0; k < n; k++) pts.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n), lerp(p[2], q[2], k / n), lerp(p[3], q[3], k / n)]); } let run = []; for (const p of [...pts, pts[0]]) { const gate = p[1] < -B + 0.5 && Math.abs(p[0]) < 2; if (gate) { if (run.length > 1) wall(run); run = []; continue; } run.push(p); if (run.length === 9) { wall(run); run = [p]; } } if (run.length > 1) wall(run);
    for (const [u, v] of [[-L - 1.6, 0], [L + 1.6, 0], [-12, B + 1.6], [12, B + 1.6], [-12, -B - 1.6], [12, -B - 1.6]]) { const [x, z] = at(u, v), d = Math.hypot(u, v); pl.lamp('mast', x, z, a + Math.atan2(-u / d, -v / d)); } for (const u of [-9, -5.5, 5.5, 9]) { const [x, z] = at(u, -B - 1.5); pl.bench(x, z, a, 0); } { const [x, z] = at(16.5, -B - 4.5); pl.solids.put(N.heliHut2(), x, 0, z, { ry: a, set: 'big' }); T.lamps.push({ x, y: 2.4, z, color: 0xffc98a, power: 1.2, r: 8 }); } { const [x, z] = at(-3, -B - 1.8); pl.put(M.sign([['rect', 'ice', 0.6]]), x, z, a + PI); }
    for (let i = 0; i < 4; i++) { const p = at([-L - 1, L + 1, -20, 20][i], [6, -6, B + 1, B + 1][i]); if (i < 2) pl.solids.put(M.shovel(), p[0], 0, p[1], { ry: a + i, rx: -0.12, hit: false }); }
  }

  _trails() {
    const { g, pl } = this, curve = (pts, step = 3) => { const out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)], n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } out.push(pts[pts.length - 1]); return out; };
    // groomed ski track along the south shore, from the outlet to Bad
    const O = (u, v) => OVAL.at(u, v); const loipe = curve([[1800, 640], [1792, 700], [1700, 806], [1570, 898], [1450, 978], O(215, 92), O(110, 98), O(0, 97), O(-120, 97), O(-215, 92), [980, 1165], [905, 1190]], 5); this.loipe = loipe; g.way(loipe, 5.2, { type: TY.TRACK, y: 0.014, C: 9 });
    for (let i = 8; i < loipe.length; i += 34) { const p = loipe[i], q = loipe[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = p[0] - (q[1] - p[1]) / l * 3.2, z = p[1] + (q[0] - p[0]) / l * 3.2; if (pl.claim(x, z, 0.4)) pl.put(M.stake(), x, z, 0, { hit: false }); }
    // footpaths over the ice
    const gate = (s) => [this.at(s, 11), this.at(s, 0), this.at(s, -11)].map((p) => [p.x, p.z]), G0 = gate(246), G1 = gate(640), V = (u, v) => this.village.at(u, v), end = this.S.rail.walkOut?.at(-1) || [1420, 716]; const P1 = curve([end, [1400, 762], [1370, 806], ...G0, [1306, 912], V(24, 24), V(10, 24)], 2.5), P2 = curve([[858, 1160], [900, 1100], [955, 1050], [1000, 1012], [1016, 1000]], 2.5), P3 = curve([[1062, 962], [1092, 930], [1128, 905], [1176, 868], [1212, 838]], 2.5), P4 = curve([V(-14, -10), V(-20, -26), ...G1.slice().reverse(), [1300, 1090]], 2.5);
    for (const [p, w, b] of [[P1, 2.4, 0.16], [P2, 1.7, 0.14], [P3, 1.5, 0], [P4, 1.3, 0]]) g.way(p, w, { type: TY.PATH, banks: b, y: 0.028 }); this.paths = [P1, P2, P3, P4];
    for (let i = 10; i < P1.length - 4; i += 9) { const p = P1[i], q = P1[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = p[0] - (q[1] - p[1]) / l * 1.9, z = p[1] + (q[0] - p[0]) / l * 1.9, n = P.near(x, z, 14, -1, {}); if (n || !pl.free(x, z, 0.4)) continue; pl.lamp('low', x, z, 0); }
    for (const [s, f] of [[246, 1], [246, -1], [640, 1], [640, -1]]) { const p = this.at(s + 3.4, f * 10.8); pl.put(M.sign([['rect', 'cross', 0.5]]), p.x, p.z, yaw(p.ox * f, p.oz * f)); }
    // single tracks of people who knew better
    const r = rng(21); for (const [a, b] of [[[1440, 742], [1500, 860]], [[1120, 900], [1020, 960]], [[1560, 700], [1480, 900]], [[940, 1120], [1100, 1210]]]) { const q = []; for (let i = 0; i <= 26; i++) { const t = i / 26; q.push([lerp(a[0], b[0], t) + 9 * noise2(t * 3 + a[0], 1), lerp(a[1], b[1], t) + 9 * noise2(t * 3, a[1])]); } g.way(q, 0.7, { type: TY.PATH, y: 0.02, C: 3 }); } void r;
  }

  _ice() {
    const { pl, S } = this; for (const [x, z, a, k] of [[1478, 866, 0.5, 0], [1494, 852, 2.4, 1], [1466, 846, -1.0, 2], [1600, 742, 1.8, 1], [952, 1168, 2.2, 0]]) { if (!pl.claim(x, z, 1.6)) continue; pl.put(M.iceHut(k), x, z, a); const hx = x + Math.sin(a) * 3.1, hz = z + Math.cos(a) * 3.1; pl.solids.put(N.fishHole(), hx, 0, hz, { ry: a + PI, hit: false }); pl.take(hx, hz, 1); this.T.benches.push({ x: hx + Math.sin(a) * -0.85 + Math.cos(a) * 0.2, y: 0, z: hz + Math.cos(a) * -0.85 - Math.sin(a) * 0.2, rot: a, kind: 'stool' }); this.T.lamps.push({ x: hx, y: 1.5, z: hz, color: 0xffb060, power: 0.6, r: 5 }); }
    for (const [x, z] of [[1486, 874], [1470, 878], [1504, 862]]) pl.solids.put(N.fishHole(), x, 0, z, { ry: x, hit: false });
    // thin ice at the mouths of the river
    const warn = (list, inx, inz) => { const q = list.map(([x, z]) => ({ x, z, y: Math.max(0, this.W.heightAt(x, z)), nx: inx, nz: inz, h: 0 })); pl.run(q, (k) => N.flagLine(k)); for (const i of [0, Math.floor(q.length / 2), q.length - 1]) { const p = q[i]; pl.put(M.sign([['rect', 'ice', 0.72]]), p.x + inx * 0.8, p.z + inz * 0.8, yaw(inx, inz)); } }; warn([[1778, 640], [1792, 630], [1806, 624], [1820, 624], [1834, 632]], -0.35, 0.94); warn([[882, 1222], [890, 1236], [902, 1246], [916, 1252]], 0.8, -0.6);
    // boats and kites waiting for wind
    [[1548, 792, 0.9, 0], [1562, 782, 1.1, 1], [1575, 771, 0.8, 2]].forEach(([x, z, a, k]) => { pl.put(M.iceBoat(k), x, z, a); pl.take(x, z, 2.6); }); [[1530, 822, 0.4, 0], [1545, 830, 0.9, 1], [1512, 832, 0.1, 2]].forEach(([x, z, a, k]) => { pl.solids.put(N.kite(k), x, 0, z, { ry: a, hit: false }); pl.take(x, z, 3.4); }); void S;
  }

  // ---- heliport ----------------------------------------------------------------------------------------------------------------------------------
  _heliport() {
    const { g, pl, light, T, W } = this, l = landmark.heliport, cx = l.x, cz = l.z, y = W.heightAt(cx, cz) + 0.03; this.pad = { x: cx, y, z: cz, r: 13 }; pl.take(cx, cz, 14.5);
    g.sheet(TY.ASPHALT, 41, 7, (r, c, o) => { const a = r / 40 * TAU, d = 14.4 * c / 6; o.x = cx + Math.sin(a) * d; o.z = cz + Math.cos(a) * d; o.y = 0.02; o.lat = o.al = 0; o.j = 1; o.hw = 3.5; o.ex = 0; o.cv = -0.24 + 0.55 * smooth(12.4, 14.4, d); });
    const ring = (r0, r1, k) => g.sheet(TY.PAINT, 49, 2, (r, c, o) => { const a = r / 48 * TAU, d = c ? r1 : r0; o.x = cx + Math.sin(a) * d; o.z = cz + Math.cos(a) * d; o.y = 0.028; o.lat = c * 0.1; o.al = a * d; o.hw = 0.2; o.j = 0; o.ex = k; o.cv = 0; }); ring(11.6, 12.1, 1); ring(6.3, 6.8, 0); for (const u of [-1.6, 1.6]) g.paint(cx + u, cz, 0, 6, 0.75, 1, 0.03); g.paint(cx, cz, PI / 2, 2.5, 0.75, 1, 0.03);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = cx + Math.sin(a) * 13.3, z = cz + Math.cos(a) * 13.3; pl.solids.put(M.spotlight(0x40ff70), x, W.heightAt(x, z) + 0.02, z, { hit: false, seed: 0.05 }); light.glow(x, W.heightAt(x, z) + 0.2, z, 0.5, 0x40ff70, 0.8, 0.05); } for (const a of [0.8, 2.36, 3.9, 5.5]) { const x = cx + Math.sin(a) * 15.8, z = cz + Math.cos(a) * 15.8; T.lamps.push({ x, y: y + 1, z, color: 0xe8f0ff, power: 1.1, r: 11 }); }
    const put = (m, x, z, ry, o) => { pl.take(x, z, 1.2); return pl.put(m, x, z, ry, o); }; put(M.windsock(), cx - 20.5, cz - 20.5, 0.5); light.glow(cx - 20.5, y + 6.1, cz - 20.5, 0.6, 0xff2a14, 0.8, 0.02); put(N.heliHut(), cx + 18.6, cz - 16.4, -PI / 2 - 0.0); light.glow(cx + 18.6 + 0.9, y + 6.25, cz - 16.4 + 2.7, 0.6, 0xff2a14, 0.8, 0.02); T.lamps.push({ x: cx + 16.6, y: y + 2.6, z: cz - 16.4, color: 0xffd8a8, power: 1.6, r: 10 }); put(N.fuelTank(), cx + 19.4, cz - 6, -PI / 2); put(N.extinguisher(), cx + 16.8, cz - 11.4, -PI / 2); put(M.sign([['rect', 'way_heli_l', 1.3, 0.2], ['disc', 'noentry', 0.55]]), cx - 17.2, cz - 14, 0.4);
    for (const [sx, sz] of [[-1, 1], [1, 1]]) { const x = cx + sx * 16.8, z = cz + sz * 19; if (W.heightAt(x, z) < y + 3) put(M.stake(), x, z, 0, { hit: false }); }
  }
  /** Snow walls round the track: on the outside high enough to stop a snowmobile, inside only a low lip. */
  banks() {
    const n = Math.round(LEN / 1.6), B = (dir, off, h0, h1, wd) => { const L = { n: n + 1, x: new Float32Array(n + 1), z: new Float32Array(n + 1), nx: new Float32Array(n + 1), nz: new Float32Array(n + 1), c: new Float32Array(n + 1), lim: new Float32Array(n + 1).fill(20) }, H = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { const s = dir > 0 ? i / n * LEN : LEN - i / n * LEN, p = this.at(s, dir > 0 ? -off : off); L.x[i] = p.x; L.z[i] = p.z; L.nx[i] = dir > 0 ? -p.ox : p.ox; L.nz[i] = dir > 0 ? -p.oz : p.oz; L.c[i] = i / n * LEN; let h = h0 + h1 * noise2(p.x / 5, p.z / 5) + 0.05 * noise2(p.x / 1.7, p.z / 1.7); for (const g of this.gates) h *= smooth(2, 4, Math.abs(s - g)); h *= smooth(1.2, 2.6, Math.min(s, LEN - s)); H[i] = h; } this.g.bank(L, H, () => 0, wd, 0.25); };
    B(-1, OVAL.w + 1.1, 0.36, 0.14, (h) => 0.7 + h * 1.6); B(1, OVAL.w + 1.1, 0.13, 0.07, (h) => 0.5 + h * 1.6);
  }
}
void G;
