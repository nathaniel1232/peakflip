// Key pose language and baker. A clip is a handful of key poses described by where things are (hips, chest, hands, feet);
// the rig solves every baked frame, so contacts stay put and the runtime only interpolates.
//
// Key fields (all optional, degrees and metres, "out" is away from the body on both sides):
//   b  [x, y, z]            hips offset, y 0 = standing           br [pitch, yaw, roll]   hips rotation (+ forward, left, left)
//   s  [pitch, yaw, roll]   spine relative to the hips            n  [pitch, yaw, roll]   head in body space (0,0,0 looks straight ahead)
//   l / r   [out, up, fwd]  wrist from the shoulder, chest space  lg / rg [x, y, z]       wrist in body space (x + = left)
//   lp / rp  elbow lift                                            ls / rs shoulder shrug
//   lo / ro [twist, flex, dev] relaxed hand; or lt / rt thumb direction with lk / rk knuckle direction in body space
//   lc / rc finger curl 0..1                                       fl / fr [out, lift, fwd, toe out, heel up]   kl / kr knee out
//   m [mouth, smile, brow, blink]   tl  0..1 body axis follows the slope (lying, kneeling)
//   e  how to move to the next key: 'in' accelerate, 'out' brake, 'io' both, 'lin', 'hold', default: smooth through all keys
import { NB } from './skeleton.js';
import { D, J, SGN, V, Pose, WQ, WP, FN, ANKLE, ANKLE_X, ANKLE_Z, HIP_Y, trunk, headLocal, jaw, arm, elbowPole, wrist, wristTo, fingers, footRoll, setFoot, roll, legs, rot, irot, qcmul, qeuler, qlerp } from './pose.js';

const T = []; const ch = (n) => { const o = T.length; for (let i = 0; i < n; i++) T.push(0); return o; };
const C = { b: ch(3), br: ch(3), s: ch(3), n: ch(3), m: ch(4), tl: ch(1), h: [ch(4), ch(4)], hg: [ch(3), ch(3)], gw: [ch(1), ch(1)], p: [ch(1), ch(1)], sh: [ch(1), ch(1)], o: [ch(3), ch(3)], t: [ch(3), ch(3)], k: [ch(3), ch(3)], tw: [ch(1), ch(1)], c: [ch(1), ch(1)], f: [ch(5), ch(5)], kn: [ch(1), ch(1)] };
const N = T.length;
export const STAND = { b: [0, -0.012, 0], br: [0, 0, 0], s: [2, 0, 0], n: [0, 0, 0], l: [0.075, -0.5, 0.045], r: [0.075, -0.5, 0.045], lp: 0, rp: 0, ls: 0, rs: 0, lo: [28, 8, 0], ro: [28, 8, 0], lc: 0.35, rc: 0.35, fl: [0.115, 0, 0.01, 8, 0], fr: [0.115, 0, -0.01, 8, 0], kl: 2, kr: 2, m: [0, 0, 0, 0], tl: 0 };

const EASE = { in: (u) => u * u * (0.35 + 0.65 * u), out: (u) => 1 - (1 - u) * (1 - u) * (1 - u * 0.35), io: (u) => u * u * (3 - 2 * u), lin: (u) => u, hold: () => 0, snap: (u) => (u < 1 ? u * u * u * u : 1), back: (u) => { const c = 1.5; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; } };

class Track { // sparse keys of one group of channels
  constructor() { this.t = []; this.v = []; this.e = []; }
  add(t, v, e) { const n = this.t.length; if (n && Math.abs(this.t[n - 1] - t) < 1e-6) { this.v[n - 1] = v; this.e[n - 1] = e; return; } this.t.push(t); this.v.push(v); this.e.push(e); }
  at(t, out, o, dur, loop) {
    const T = this.t, V = this.v, n = T.length, d = V[0].length; if (n === 1 || t <= T[0]) { for (let i = 0; i < d; i++) out[o + i] = V[0][i]; if (n === 1 || !loop) return; }
    if (t >= T[n - 1]) { for (let i = 0; i < d; i++) out[o + i] = V[n - 1][i]; return; }
    let a = 0; while (a < n - 2 && T[a + 1] <= t) a++; const b = a + 1, h = T[b] - T[a], u = (t - T[a]) / h, ez = this.e[a] && EASE[this.e[a]];
    for (let i = 0; i < d; i++) {
      const p = V[a][i], q = V[b][i]; if (ez) { out[o + i] = p + (q - p) * ez(u); continue; }
      // Hermite with limited tangents: smooth through the keys, never past them
      const s = (q - p) / h, prev = a > 0 ? (p - V[a - 1][i]) / (T[a] - T[a - 1]) : loop ? (V[n - 1][i] - V[n - 2][i]) / (T[n - 1] - T[n - 2]) : 0, next = b < n - 1 ? (V[b + 1][i] - q) / (T[b + 1] - T[b]) : loop ? (V[1][i] - V[0][i]) / (T[1] - T[0]) : 0;
      const tan = (x, y) => (x * y <= 0 ? 0 : Math.sign(x) * Math.min(Math.abs(x + y) / 2, 3 * Math.min(Math.abs(x), Math.abs(y)))), m0 = this.e[a - 1] && EASE[this.e[a - 1]] && a > 0 ? 0 : tan(prev, s), m1 = this.e[b] && EASE[this.e[b]] && b < n - 1 ? 0 : tan(s, next), u2 = u * u, u3 = u2 * u;
      out[o + i] = (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * q + (u3 - u2) * h * m1;
    }
  }
}

const arr = (v) => (Array.isArray(v) ? v : [v]);
/** Writes one key object into channel tracks. */
function put(tr, t, k, e) {
  const add = (o, v) => (tr[o] || (tr[o] = new Track())).add(t, arr(v).slice(), e);
  for (const n of ['b', 'br', 's', 'n', 'tl']) if (k[n] !== undefined) add(C[n], k[n]); if (k.m) add(C.m, [k.m[0] || 0, k.m[1] || 0, k.m[2] || 0, k.m[3] || 0]);
  ['l', 'r'].forEach((p, s) => {
    if (k[p]) { const v = k[p]; add(C.h[s], [...v, Math.hypot(...v)]); add(C.gw[s], 0); } if (k[p + 'g']) { add(C.hg[s], k[p + 'g']); add(C.gw[s], 1); }
    if (k[p + 'p'] !== undefined) add(C.p[s], k[p + 'p']); if (k[p + 's'] !== undefined) add(C.sh[s], k[p + 's']); if (k[p + 'c'] !== undefined) add(C.c[s], k[p + 'c']);
    if (k[p + 'o']) { add(C.o[s], k[p + 'o']); add(C.tw[s], 0); } if (k[p + 't']) { add(C.t[s], k[p + 't']); add(C.k[s], k[p + 'k'] || [0, 0, 0]); add(C.tw[s], 1); }
    const f = k['f' + p]; if (f) add(C.f[s], [f[0], f[1], f[2], f[3] || 0, f[4] || 0]); if (k['k' + p] !== undefined) add(C.kn[s], k['k' + p]);
  });
}

const v = new Float64Array(N), CHQ = J.chest * 4, CHP = J.chest * 3, tmp = new Float64Array(8);
const OFFS = [0, 1].map((s) => [0.175 * SGN[s], 1.445 - 1.26, 0]);
function solveTrunk(p) { trunk(p, v[C.b], HIP_Y + v[C.b + 1], v[C.b + 2], v[C.br] * D, v[C.br + 1] * D, v[C.br + 2] * D, v[C.s] * D, v[C.s + 1] * D, v[C.s + 2] * D); }
const lim = (x, a, b) => (x < a ? a : x > b ? b : x);
/** Turn the head to a body space rotation, within what a neck can do. */
export function headBody(p, pitch, yaw, roll_) {
  qeuler(tmp, 0, pitch, yaw, roll_); qcmul(tmp, 4, WQ, CHQ, tmp, 0); const x = tmp[4], y = tmp[5], z = tmp[6], w = tmp[7]; // back to angles relative to the chest
  const sx = lim(2 * (w * x - y * z), -1, 1), P = Math.asin(sx), Y = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), R = -Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)); headLocal(p, lim(P, -0.95, 0.95), lim(Y, -1.35, 1.35), lim(R, -0.6, 0.6));
}
/** Channel vector v -> pose. */
const side = new Float64Array(8);
function solve(p) {
  solveTrunk(p); headBody(p, v[C.n] * D, v[C.n + 1] * D, v[C.n + 2] * D); jaw(p, v[C.m]);
  for (let s = 0; s < 2; s++) {
    const g = SGN[s], h = C.h[s], hg = C.hg[s], gw = v[C.gw[s]], shrug = v[C.sh[s]] * D, k = v[h + 3] / (Math.hypot(v[h], v[h + 1], v[h + 2]) || 1); // keeping the arm length makes hands travel in arcs
    rot(WQ, CHQ, v[h] * k * g + OFFS[s][0], v[h + 1] * k + OFFS[s][1], v[h + 2] * k + OFFS[s][2]); let tx = V[0] + WP[CHP], ty = V[1] + WP[CHP + 1], tz = V[2] + WP[CHP + 2]; if (gw > 0) { tx += (v[hg] - tx) * gw; ty += (v[hg + 1] - ty) * gw; tz += (v[hg + 2] - tz) * gw; }
    irot(WQ, CHQ, tx - WP[CHP], ty - WP[CHP + 1], tz - WP[CHP + 2]); const a = V[0] - OFFS[s][0], b = V[1] - OFFS[s][1], c = V[2] - OFFS[s][2], l = Math.hypot(a, b, c) || 1; elbowPole(s, a / l, b / l, c / l, v[C.p[s]] * D); rot(WQ, CHQ, V[0], V[1], V[2]); const px = V[0], py = V[1], pz = V[2];
    const o = C.o[s], w = v[C.tw[s]], hq = J.hand[s] * 4, fq = J.fore[s] * 4; arm(p, s, tx, ty, tz, px, py, pz, shrug); if (w < 1) wrist(p, s, v[o] * D, v[o + 1] * D, v[o + 2] * D);
    if (w > 0) { if (w < 1) { for (let i = 0; i < 4; i++) { side[i] = p.q[hq + i]; side[4 + i] = p.q[fq + i]; } arm(p, s, tx, ty, tz, px, py, pz, shrug); } const t = C.t[s], q = C.k[s]; wristTo(p, s, v[t], v[t + 1], v[t + 2], v[q], v[q + 1], v[q + 2]); if (w < 1) { qlerp(p.q, hq, side, 0, p.q, hq, w); qlerp(p.q, fq, side, 4, p.q, fq, w); } }
    fingers(p, s, v[C.c[s]]);
    const f = C.f[s], pitch = v[f + 4] * D, yaw = g * v[f + 3] * D; footRoll(g * v[f], v[f + 1], v[f + 2] + ANKLE_Z, pitch, yaw); setFoot(p, s, V[0], V[1], V[2], pitch, yaw, 0, v[C.kn[s]] * D, roll.toe);
  }
  legs(p);
}

export const FACE = 4;
export class Clip {
  constructor(name, dur, o) { Object.assign(this, { name, dur, loop: false, upper: false, hold: false, ev: [], beat: 0, face: false, fade: 0.15, busy: 0 }, o); this.n = 0; }
  /** Sample into a pose. Returns the slope weight. */
  sample(t, p, face = null) {
    if (!this.n) bake(this); const n = this.n, x = Math.max(0, Math.min(1, t / this.dur)) * (n - 1); let i = Math.floor(x); if (i > n - 2) i = n - 2; const u = x - i, w = 1 - u, q = this.q, a = i * NB * 4, b = a + NB * 4, o = p.q;
    for (let k = 0; k < NB * 4; k += 4) { const x0 = q[a + k] * w + q[b + k] * u, y0 = q[a + k + 1] * w + q[b + k + 1] * u, z0 = q[a + k + 2] * w + q[b + k + 2] * u, w0 = q[a + k + 3] * w + q[b + k + 3] * u, l = 1 / Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0); o[k] = x0 * l; o[k + 1] = y0 * l; o[k + 2] = z0 * l; o[k + 3] = w0 * l; }
    const h = this.h, f = this.f; for (let k = 0; k < 3; k++) p.h[k] = h[i * 3 + k] * w + h[i * 3 + 3 + k] * u; const c = i * FN * 2, d = c + FN * 2; for (let k = 0; k < FN * 2; k++) p.f[k] = f[c + k] * w + f[d + k] * u; for (let s = 0; s < 2; s++) { const m = s * FN + 3, l = 1 / Math.hypot(p.f[m], p.f[m + 1], p.f[m + 2], p.f[m + 3]); p.f[m] *= l; p.f[m + 1] *= l; p.f[m + 2] *= l; p.f[m + 3] *= l; }
    const g = this.fc, j = i * FACE; if (face) for (let k = 0; k < FACE; k++) face[k] = g[j + k] * w + g[j + FACE + k] * u; return this.tl[i] * w + this.tl[i + 1] * u;
  }
}
export const CLIPS = {};
/** clip(name, seconds, options, [t, key, key...], ...). Later key objects in one entry override earlier ones. */
export function clip(name, dur, o, ...keys) { const c = new Clip(name, dur, o); c.keys = keys; CLIPS[name] = c; return c; }

const FPS = 30, pose = new Pose();
export function bake(c) {
  const n = c.n = Math.max(2, Math.ceil(c.dur * FPS) + 1); c.q = new Float32Array(n * NB * 4); c.h = new Float32Array(n * 3); c.f = new Float32Array(n * FN * 2); c.fc = new Float32Array(n * FACE); c.tl = new Float32Array(n);
  let tr = {}; const base = { ...STAND, ...(c.base || {}) };
  const build = (list) => { tr = {}; list.forEach(([t, ...ks], i) => { const k = Object.assign({}, ...ks); put(tr, t, i ? k : { ...base, ...hide(base, k), ...k }, k.e); }); // both hand spaces need a value at every hand key
    const ts = [...new Set(list.map((k) => k[0]))]; const evalAt = (t) => { for (const o in tr) tr[o].at(t, v, +o, c.dur, false); };
    for (let s = 0; s < 2; s++) { const L = tr[C.h[s]], Gt = tr[C.hg[s]]; if (!Gt) continue; const nl = L ? L.t.slice() : [], ng = Gt.t.slice(); const nL = new Track(), nG = new Track(); for (const t of ts) { const hl = nl.indexOf(t), hg = ng.indexOf(t); if (hl < 0 && hg < 0) continue; evalAt(t); solveTrunk(pose); if (hg >= 0) { const g = Gt.v[hg]; irot(WQ, CHQ, g[0] - WP[CHP], g[1] - WP[CHP + 1], g[2] - WP[CHP + 2]); const a = [(V[0] - OFFS[s][0]) * SGN[s], V[1] - OFFS[s][1], V[2] - OFFS[s][2]]; nL.add(t, [...a, Math.hypot(...a)], Gt.e[hg]); nG.add(t, g, Gt.e[hg]); } else { const a = L.v[hl]; rot(WQ, CHQ, a[0] * SGN[s] + OFFS[s][0], a[1] + OFFS[s][1], a[2] + OFFS[s][2]); nL.add(t, a, L.e[hl]); nG.add(t, [V[0] + WP[CHP], V[1] + WP[CHP + 1], V[2] + WP[CHP + 2]], L.e[hl]); } } tr[C.h[s]] = nL; tr[C.hg[s]] = nG; } };
  if (!c.fn) build(c.keys);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * c.dur; v.fill(0); if (c.fn) build([[0, c.fn(c.loop && i === n - 1 ? 0 : t, c.loop && i === n - 1 ? 0 : t / c.dur)]]); for (const o in tr) tr[o].at(c.fn ? 0 : t, v, +o, c.dur, c.loop); solve(pose);
    const a = i * NB * 4; c.q.set(pose.q, a); if (i) for (let k = 0; k < NB * 4; k += 4) if (c.q[a + k] * c.q[a - NB * 4 + k] + c.q[a + k + 1] * c.q[a - NB * 4 + k + 1] + c.q[a + k + 2] * c.q[a - NB * 4 + k + 2] + c.q[a + k + 3] * c.q[a - NB * 4 + k + 3] < 0) for (let m = 0; m < 4; m++) c.q[a + k + m] *= -1;
    c.h.set(pose.h, i * 3); const fo = i * FN * 2; c.f.set(pose.f, fo); if (i) for (let s = 0; s < 2; s++) { const m = fo + s * FN + 3, w = m - FN * 2; if (c.f[m] * c.f[w] + c.f[m + 1] * c.f[w + 1] + c.f[m + 2] * c.f[w + 2] + c.f[m + 3] * c.f[w + 3] < 0) for (let k = 0; k < 4; k++) c.f[m + k] *= -1; }
    if (c.travel) { const z = c.travel * EASE.io(t / c.dur); c.h[i * 3 + 2] -= z; c.f[fo + 2] -= z; c.f[fo + FN + 2] -= z; } // the owner moves the root instead
    for (let k = 0; k < FACE; k++) c.fc[i * FACE + k] = v[C.m + k]; c.tl[i] = v[C.tl];
  }
  calm(c); return c;
}
/** Where the short way round changes sides, a wrist or the head would flip in one frame: spread such a turn over its neighbours. Degrees per baked frame. */
const CALM = [...J.hand.map((j) => [j, 52]), ...J.fore.map((j) => [j, 85]), ...J.arm.map((j) => [j, 78]), [J.head, 42], [J.neck, 40], ...J.foot.map((j) => [j, 80])];
function calm(c) {
  const q = c.q, n = c.n, loop = c.loop, m = loop ? n - 1 : n, W = NB * 4, near = new Uint8Array(n), t = new Float64Array(n * 4); if (m < 5) return;
  for (const [j, deg] of CALM) for (let pass = 0; pass < 60; pass++) {
    const lim = Math.cos(deg * D / 2), at = (i) => (loop ? (i + m) % m : Math.max(0, Math.min(m - 1, i))) * W + j * 4; let hit = false; near.fill(0);
    for (let i = loop ? 0 : 1; i < m; i++) { const a = at(i - 1), b = at(i), d = Math.abs(q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3]); if (d < lim) { hit = true; for (let k = -3; k <= 2; k++) { const e = i + k; if (loop) near[(e + m) % m] = 1; else if (e > 0 && e < m - 1) near[e] = 1; } } }
    if (!hit) break; for (let i = 0; i < m; i++) if (near[i]) { qlerp(t, i * 4, q, at(i - 1), q, at(i + 1), 0.5); qlerp(t, i * 4, q, at(i), t, i * 4, 0.5); } for (let i = 0; i < m; i++) if (near[i]) for (let k = 0; k < 4; k++) q[at(i) + k] = t[i * 4 + k];
  }
  if (loop) q.copyWithin((n - 1) * W, 0, W); for (let i = 1; i < n; i++) for (const [j] of CALM) { const b = i * W + j * 4, a = b - W; if (q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3] < 0) for (let k = 0; k < 4; k++) q[b + k] *= -1; }
}
/** A key may switch the hand space or hand style of the base pose: drop the base's competing fields. */
function hide(base, k) { const o = {}; for (const p of ['l', 'r']) { if (k[p + 'g']) o[p] = undefined; if (k[p]) o[p + 'g'] = undefined; if (k[p + 't']) o[p + 'o'] = undefined; if (k[p + 'o']) { o[p + 't'] = undefined; o[p + 'k'] = undefined; } } return o; }
/** One-off solve of a key object, for seats and other static poses. */
export function solveKey(p, key) { const c = new Clip('_', 1, { base: key }); c.keys = [[0, {}]]; bake(c); c.sample(0, p); return p; }
export { ANKLE, ANKLE_X };
