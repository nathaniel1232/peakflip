// People and boats: decks to walk on that move with the boat, getting aboard from a jetty or out of the water, getting off.
import { G } from '../core/G.js';
import { clamp } from '../core/math.js';
import { SURF } from '../world/heightfield.js';

const hyp = Math.hypot, abs = Math.abs, all = new Set(); let off = false, swept = 0;
/** true: decks vanish for a moment, so that a hull does not stand on itself or on its neighbour. */
export const quiet = (on) => { off = on; };

/** Makes a function deck(x, z) -> height in the frame of the boat from a hull and a few zones. well: [from z, to z, width of the side deck, floor], roofs: [[from z, to z, half width, height]], crown of the decks. */
export function deckOf(H, o) {
  const N = 48, a = H.sheer[0][2] - (o.back || 0), b = H.sheer[H.sheer.length - 1][2], X = new Float32Array(N + 1), Y = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const z = a + (b - a) * i / N, p = H.on('sheer', z); X[i] = z < H.sheer[0][2] ? o.backW || 1 : p[0]; Y[i] = p[1]; }
  const [w0, w1, w, F] = o.well || [1, 0, 0, 0]; const f = (x, z) => { const t = (z - a) / (b - a) * N; if (t < 0 || t >= N) return -Infinity; const i = t | 0, u = t - i, half = X[i] + (X[i + 1] - X[i]) * u, top = Y[i] + (Y[i + 1] - Y[i]) * u, ax = abs(x), d = half - ax; if (d < -0.02) return -Infinity; if (z < H.sheer[0][2]) return o.backY; for (const r of o.roofs || []) if (z > r[0] && z < r[1] && ax < r[2]) return r[3]; if (z > w0 && z < w1) return d < w ? top : d < w + 0.3 ? Math.min(top, F + 0.4) : F; return top + (o.crown || 0); }; // a step at the side, so that one can climb out
  f.half = (z) => { const t = clamp((z - a) / (b - a) * N, 0, N - 0.001), i = t | 0; return X[i] + (X[i + 1] - X[i]) * (t - i); }; f.a = a; f.b = b; f.floor = F; return f;
}
const local = (v, x, z, o) => { const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw); o[0] = dx * c - dz * s; o[1] = dx * s + dz * c; return o; }, L = [0, 0], L2 = [0, 0];
const worldY = (v, x, h, z) => v.y + v.R[3] * x + v.R[4] * h + v.R[5] * z;
/** Keeps the deck where the boat is. */
export function decks(v, world) {
  if (!v.K.deck || !world?.addPatch) return; if (G.time > swept) { swept = G.time + 2; for (const b of all) if (b.removed || b.camD > 220) { world.removePatch(b.deck); b.deck = null; all.delete(b); } } if (v.camD > 170) return; const d = v.deck; if (d && hyp(d.cx - v.x, d.cz - v.z) < 2.4) return; if (d) world.removePatch(d); const r = v.K.len * 0.55 + 3, K = v.K;
  v.deck = world.addPatch({ minX: v.x - r, maxX: v.x + r, minZ: v.z - r, maxZ: v.z + r, cx: v.x, cz: v.z, surface: SURF.WOOD, data: { vehicle: v, boat: true }, height: (x, z) => { if (off || v.removed) return -Infinity; local(v, x, z, L); const h = K.deck(L[0], L[1]); return h === -Infinity ? h : worldY(v, L[0], h, L[1]); } }); all.add(v);
}
const aboard = (v, p) => p && !p.removed && p.mode === 'foot' && !p.vehicle && v.deck && p.foot && (p.foot.patch === v.deck || p.foot.patch?.data?.vehicle === v);
/** Takes everybody who stands on the deck along. x0 y0 z0 yaw0: where the boat was a moment ago. */
export function carry(v, x0, y0, z0, yaw0, dt) {
  const me = G.player, L0 = v.onb ||= []; L0.length = 0; if (me) one(v, me, x0, z0, yaw0); if (v.awake && v.camD < 90) G.physics?.actorsNear?.(v.x, v.z, v.reach, (a) => { if (a.type === 'char' && a.ref && a.ref !== me) one(v, a.ref, x0, z0, yaw0); }); if (me && me.mode === 'foot' && !me.vehicle && me.foot?.swim) nudge(v, me, dt); void y0;
}
function one(v, p, x0, z0, yaw0) {
  if (!aboard(v, p) || hyp(p.x - x0, p.z - z0) > v.reach + 1) return; const f = p.foot, dx = f.x - x0, dz = f.z - z0, a = v.yaw - yaw0, c = Math.cos(a), s = Math.sin(a), nx = v.x + dx * c + dz * s, nz = v.z - dx * s + dz * c, h0 = f.y; f.x = nx; f.z = nz; p.x = nx; p.z = nz; const y = v.deck.height(nx, nz); if (y > -1e6 && abs(y - h0) < 0.6 && !(f.vy > 0.5)) { f.y = y; p.y = y; } if (a && f.yaw !== undefined) { f.yaw += a; p.yaw = f.yaw; } p._run = G.time + 0.4; v.onb.push(p, f.x, f.z, f.vx, f.vz);
}
/** crash.js pushes people away from a vehicle that moves. Those who stand on it go back to their place. */
export function settle(v) { const a = v.onb; if (!a) return; for (let i = 0; i < a.length; i += 5) { const p = a[i], f = p.foot; if (p.mode !== 'foot') continue; f.x = p.x = a[i + 1]; f.z = p.z = a[i + 2]; f.vx = a[i + 3]; f.vz = a[i + 4]; } a.length = 0; }
/** A swimmer cannot swim through the hull. */
function nudge(v, p, dt) { const f = p.foot, [x, z] = local(v, f.x, f.z, L2), D = v.K.deck; if (!D || z < D.a - 0.2 || z > D.b + 0.1) return; const d = D.half(z) * 0.92 + 0.22 - abs(x); if (d <= 0) return; const s = (x < 0 ? -1 : 1) * Math.min(d, Math.max(0.02, dt * 3)), c = Math.cos(v.yaw), q = Math.sin(v.yaw); f.x += c * s; f.z -= q * s; p.x = f.x; p.z = f.z; }

/** Nearest point of the outline to a place, `out` metres outside. Writes o.x o.z o.side o.d (distance, negative inside). */
function rim(v, x, z, out, o) {
  const D = v.K.deck, [lx, lz] = local(v, x, z, L2); let best = 1e9, bx = 0, bz = 0, side = lx < 0 ? -1 : 1; for (let i = 0; i <= 16; i++) { const t = D.a + (D.b - D.a) * i / 16, h = D.half(t) * side, d = hyp(h - lx, t - lz); if (d < best) { best = d; bx = h; bz = t; } } if (lz < D.a) { const w = clamp(lx, -D.half(D.a + 0.05), D.half(D.a + 0.05)), d = hyp(w - lx, D.a - lz); if (d < best) { best = d; bx = w; bz = D.a - out; } } const inside = lz > D.a && lz < D.b && abs(lx) < D.half(lz); bx += side * out; const c = Math.cos(v.yaw), s = Math.sin(v.yaw); o.x = v.x + bx * c + bz * s; o.z = v.z - bx * s + bz * c; o.side = side; o.d = inside ? -best : best; return o;
}
const Q = {};
const facing = (v, seat, x, z) => { const s = v.K.seats[seat] || v.K.seats[0], w = v.world ? v.world(s[0], s[1], s[2]) : v; return Math.atan2(w.x - x, w.z - z); };
/** Where somebody stands (or swims) before getting in: right where the player is when that is at the boat, else at the best side of it. */
export function spot(v, seat, side, out = {}) {
  const p = G.player, w = G.world; if (p && !p.vehicle && p.mode === 'foot' && hyp(p.x - v.x, p.z - v.z) < v.reach + 5 && abs(p.y - v.y) < 3) { const r = rim(v, p.x, p.z, 0.3, Q); out.side = r.side; if (aboard(v, p) || (r.d < 1.5 && p.y < v.y + 2.3)) { out.x = p.x; out.y = p.y; out.z = p.z; } else { out.x = r.x; out.z = r.z; const wy = level(r.x, r.z); quiet(true); const g = w?.topAt ? w.topAt(r.x, r.z, v.y + 2.2, 0) : v.y; quiet(false); out.y = Math.max(g, wy > -1e6 ? wy - 1.32 : g); } out.yaw = facing(v, seat, out.x, out.z); return out; }
  return land(v, null, out, seat, side);
}
const level = (x, z) => (G.water?.heightAt ? G.water.heightAt(x, z) : G.world?.waterAt(x, z) ?? -Infinity);
/** Where somebody gets off: a jetty or the shore when there is one beside the boat, else the deck, and from a small boat the water. */
export function land(v, person, out = {}, seat = 0, side = 0) {
  const K = v.K, D = K.deck, w = G.world, c = Math.cos(v.yaw), s = Math.sin(v.yaw), me = v.seats.indexOf(person), S = K.seats[me >= 0 ? me : seat] || K.seats[0]; let best = 1e9; out.yaw = v.yaw; out.side = side || (S[0] < 0 ? -1 : 1); if (!w) return out; const deckY = v.y + (D ? D.floor : 0.3);
  if (D) for (let i = 0; i < 26; i++) { const t = i / 12, sd = i < 13 ? 1 : -1, z = i < 24 ? D.a + 0.15 + (D.b - D.a - 0.5) * ((i % 13) / 12) : D.a, h = D.half(z); for (const q of [0.35, 0.75, 1.25]) { const x = i < 24 ? sd * (h + q) : 0, zz = i < 24 ? z : D.a - q, X = v.x + x * c + zz * s, Z = v.z - x * s + zz * c; quiet(true); const y = w.topAt(X, Z, v.y + 2.1, 0); quiet(false); const wy = level(X, Z), under = wy > -1e6 ? wy - y : -9; if (under > 0.75 || y > deckY + 1.75 || y < deckY - 1.7) continue; const e = 0.3; quiet(true); const y2 = w.topAt(X + (x > 0 ? c : -c) * e, Z - (x > 0 ? s : -s) * e, v.y + 2.1, 0); quiet(false); if (abs(y2 - y) > 0.6) continue; const score = hyp(x - S[0], zz - S[2]) + Math.max(0, under) * 3 + q * 0.8 + abs(y - deckY) * 0.4 + (side && sd !== side ? 0.8 : 0); if (score < best) { best = score; out.x = X; out.z = Z; out.y = y; out.side = sd; } } void t; }
  if (person) v.adrift = !(best < 1e8); if (best < 1e8) { const ax = c * out.side * 0.4, az = -s * out.side * 0.4; quiet(true); const y = w.topAt(out.x + ax, out.z + az, v.y + 2.1, 0); quiet(false); if (abs(y - out.y) < 0.3) { out.x += ax; out.z += az; out.y = y; } out.yaw = person ? Math.atan2(out.x - v.x, out.z - v.z) : facing(v, seat, out.x, out.z); out.ashore = true; return out; } out.ashore = false;
  if (person && K.stay && v.wetness > 0) { const z = K.stay[1], x = K.stay[0], X = v.x + x * c + z * s, Z = v.z - x * s + z * c; decks(v, w); out.x = X; out.z = Z; out.y = v.deck ? v.deck.height(X, Z) : deckY; if (!(out.y > -1e6)) out.y = deckY; return out; }
  const h = D ? D.half(S[2]) : K.wid / 2, sd = side || (S[0] < 0 ? -1 : 1), x = sd * (h + 0.55), X = v.x + x * c + S[2] * s, Z = v.z - x * s + S[2] * c, wy = level(X, Z); quiet(true); const y = w.topAt(X, Z, v.y + 1.5, 0); quiet(false); out.x = X; out.z = Z; out.side = sd; out.y = wy > -1e6 ? Math.max(y, wy - 1.32) : y; if (!person) out.yaw = facing(v, seat, X, Z); return out;
}
/** True when a boat lies at a jetty or on the shore. */
export const atJetty = (v) => !!land(v, null, {}, 0, 0).ashore;
