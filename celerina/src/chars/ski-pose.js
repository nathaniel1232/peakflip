// The ski stance. Works from the numbers SkiBody (or anybody else) writes into c.ski and builds the whole body in the
// frame of the slope: x left, y perpendicular to the skis, z along the skis. Legs, pelvis, trunk and arms are placed by balance:
// the centre of mass stays on the line that leans into the turn, the outside leg is long, the inside knee folds, the trunk stays
// more upright than the skis and faces down the hill. Boots are locked to the skis, poles are anchored in the snow when planted.
//
// c.ski: lean rad, + right; edge 0..1; slip rad (heading minus travel); compress (any constant offset is ignored, changes count);
// tuck brake plough skate charge wobble 0..1; skatePh cycles; air seconds; spin rad/s; flip rad, + forward; wflip rad/s;
// grab 0..1 or 'mute' 'safety' 'tail' 'japan' 'indy'; grabKind; landIn s; nx ny nz ground normal; pitch roll in the air; switch bool.
// Extra: style 0 beginner .. 1 racer, auto (lean from motion), autoPole.
import { G } from '../core/G.js';
import { D, J, SGN, V, WQ, WP, FN, trunkQ, limitLeg, qaxis, qmul, qlerp, rot, irot, arm, wristTo, grip, fingers } from './pose.js';
import { headBody } from './motion-bake.js';
import { clamp, sat, lerp, smooth, damp, wrapAngle, noise2, hash2 } from '../core/math.js';

const LEG = 0.8357, REACH = 0.826, STACK = 0.056, SOLE_Y = 0.085, SOLE_Z = 0.065, EDGE = 0.034, POLE = 1.2, TAIL = 0.8, TAU = Math.PI * 2;
const QA = new Float64Array(8), QB = new Float64Array(8), QH = new Float64Array(4), QC = new Float64Array(4), QM = new Float64Array(4), BQ = new Float64Array(4), GO = {};
/** o = roll left by r, then yaw left by y about the leaning axis, then pitch forward by p (all in the slope frame). */
function rollYawPitch(o, r, y, p) { qaxis(QA, 0, 0, 0, 1, -r); qaxis(QA, 4, 0, 1, 0, y); qmul(QB, 0, QA, 0, QA, 4); qaxis(QA, 0, 1, 0, 0, p); qmul(o, 0, QB, 0, QA, 0); }

let N_ = 0; const ch = () => N_++;
const I = { pitch: ch(), roll: ch(), lam: ch(), rate: ch(), lamT: ch(), lamH: ch(), psiH: ch(), psiC: ch(), th: ch(), d: ch(), zh: ch(), hy: ch(), hx: ch(), hz: ch(), nP: ch(), nY: ch(), nR: ch(), cp: ch(), air: ch(), grab: ch(), flipW: ch(), spinW: ch(), brake: ch(), plough: ch(), skate: ch(), tuck: ch(), slow: ch(), fall: ch(), sw: ch(), pen: ch(), wob: ch(), land: ch(), rest: ch() };
const HB = N_; N_ += 18; // hands: out, up, forward, pole direction x, y, z (body side: + is outwards), elbow pole x, y, z
const FB = N_; N_ += 12; // skis: x, z, lift, yaw, edge, pitch

// What update() hands to _arms() and _board(), and the smoothing of the channels: shared by all skiers, so that no frame creates objects.
const A = { rest: 0.5, LT: 0.5, YC: 0.5, TH: 0.5, tn: 0.5, k: 0.5, tuck: 0.5, aW: 0.5, sW: 0.5, fW: 0.5, gW: 0.5, gk: '', brk: 0.5, plg: 0.5, skt: 0.5, sk: null, wob: 0.5, sp: 0.5, rate: 0.5, style: 0.5, slow: 0.5, rho: 0.5, tr: 0.5, chg: 0.5, lam: 0.5, F: null, sw: 0.5, sl: 0.5, P: 0.5, grow: 0.5, d: 0.5, vl: 0.5, vf: 0.5, fall: 0.5, tilt: 0.5, slopeP: 0.5, li: 0.5, air: 0.5, flip: 0.5 };
let SV = null, SF = false, SD = 0; // channels, first frame, dt
function S_(i, x, r) { SV[i] = SF ? x : SV[i] + (x - SV[i]) * (1 - Math.exp(-r * SD)); return SV[i]; }

export class SkiPose {
  constructor(c) {
    this.v = new Float64Array(N_); this.first = true; this.rooted = true; this.rq = new Float64Array(8); this.rq[3] = 1; this.rx = this.ry = this.rz = 0; this.seed = c.seed; this.t = hash2(c.seed, 41) * 50; this.pYaw = c.yaw; this.yr = 0; this.lamWas = 0; this.airWas = 0; this.vyWas = 0; this.jumps = 0; this.lead = hash2(c.seed, 42) < 0.5 ? 1 : -1; this.sPh = 0; this.gt = 0; this.g = { nx: 0, ny: 1, nz: 0, surface: 1 };
    this.pl = [new Plant(), new Plant()]; this.pd = new Float64Array([0, -1, 0, 0, -1, 0]); this.tw = new Float64Array(10); this.lastPlant = -9; this.tgt = new Float64Array(12); this.board = new Float32Array(16); this.brakeSide = 1; this.F = [new Float64Array(16), new Float64Array(16)]; this.kn = [-1, -1]; this.sw = [-99, -99];
  }
  reset(c) { this.first = true; this.pYaw = c.yaw; for (const p of this.pl) p.on = false; }

  /** Trigger a pole plant by hand. side 0 left, 1 right. */
  plant(side, dur = 0.5) { const p = this.pl[side]; if (p.on) return; p.on = true; p.t = 0; p.dur = dur; p.hit = false; p.gone = false; }

  update(c, p, dt, lod) {
    const S = c.ski, H = c.scale, v = this.v, first = this.first, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), vl = c.vel.x * cy - c.vel.z * sy, vf = c.vel.x * sy + c.vel.z * cy, sp = Math.hypot(vl, vf), snap = first ? 1e6 : 1; this.t += dt; const t = this.t;
    SV = v; SF = first; SD = dt; void snap;
    if (dt > 0) { this.yr += (wrapAngle(c.yaw - this.pYaw) / dt - this.yr) * (1 - Math.exp(-dt / 0.07)); this.pYaw = c.yaw; } if (first) this.yr = 0;
    const style = clamp(S.style ?? 0.8, 0, 1), air = S.air > 0 ? S.air : 0, inAir = air > 0.07;
    // ---- the snow under the skis
    let nx, ny, nz; if (S.ny !== undefined) { nx = S.nx; ny = S.ny; nz = S.nz; } else { this.gt -= dt; if (this.gt <= 0 && G.world) { this.gt = lod ? 0.2 : 0.03; G.world.groundAt(c.pos.x, c.pos.z, c.pos.y, 0.6, this.g); } nx = this.g.nx; ny = this.g.ny; nz = this.g.nz; }
    const nX = nx * cy - nz * sy, nZ = nx * sy + nz * cy; let P = -Math.atan2(nZ, ny), rho = Math.atan2(nX, Math.sqrt(ny * ny + nZ * nZ)); const slopeP = P, tilt = Math.hypot(nX, nZ), fall = tilt > 0.02 ? Math.atan2(nX, nZ) : 0;
    const li = S.landIn ?? (c.vel.y < -2 ? 0.35 : 1); if (inAir) { P = S.pitch ?? Math.atan2(c.vel.y, Math.max(2, sp)) * 0.75; rho *= 1 - smooth(0.05, 0.4, li); } // the skis tilt to meet the slope before they touch it
    P = S_(I.pitch, P, inAir ? 11 : 24); rho = S_(I.roll, rho, inAir ? 8 : 24);
    // ---- how much of everything
    const aW = S_(I.air, inAir ? 1 : 0, inAir ? 14 : 20), tuck = S_(I.tuck, sat(S.tuck || 0) * (1 - aW), 7), brk = S_(I.brake, sat(S.brake || 0) * (1 - aW), 12), plg = S_(I.plough, sat(S.plough || 0) * (1 - aW), 8), skt = S_(I.skate, sat(S.skate || 0) * (1 - aW) * (1 - plg), 7), wob = S_(I.wob, sat(S.wobble || 0), 10), chg = sat(S.charge || 0), sw = S_(I.sw, S.switch ? 1 : 0, 5), slow = S_(I.slow, 1 - smooth(1.2, 6, sp), 4), wild = 1 - style;
    // ---- lean: what the turn asks for, plus the push of skis that slide sideways
    let l0 = -(S.lean || 0); if (S.auto) l0 = Math.atan(clamp(this.yr * sp, -16, 16) / 9.81); const sl = sp > 0.6 ? vl / sp : 0, slW = Math.max(brk, smooth(0.25, 0.6, Math.abs(sl))) * (1 - aW) * (sw > 0.5 ? 0 : 1); l0 += -sl * 0.5 * smooth(0.8, 6, sp) * slW; const lam = S_(I.lam, clamp(l0, -1.16, 1.16) * (1 - aW), 26);
    if (dt > 0) S_(I.rate, (lam - this.lamWas) / dt, 16); if (first) v[I.rate] = 0; this.lamWas = lam; const rate = v[I.rate], sg = lam < 0 ? -1 : 1, tn = clamp(lam / 0.87, -1.25, 1.25), k = Math.min(1, Math.abs(tn)), grow = clamp(rate * sg / 2.6, -1, 1) * smooth(0.04, 0.3, Math.abs(lam)), trans = smooth(0.7, 3, Math.abs(rate)) * (1 - smooth(0.05, 0.5, Math.abs(lam)));
    // ---- leg length of the loaded leg, hip joint to ankle (the preload of a jump comes separately as charge)
    const rest = S_(I.rest, (1 - smooth(0.25, 1.5, sp)) * (1 - aW) * (1 - tuck) * (1 - chg) * (1 - skt), 3.2), cpr = clamp((S.compress || 0) - 0.42 * chg, -0.4, 1.2); v[I.cp] = first ? cpr : v[I.cp] + (cpr - v[I.cp]) * (1 - Math.exp(-dt / 0.8)); const dyn = clamp(cpr - v[I.cp], -0.3, 0.8) * (1 - aW);
    let d = lerp(lerp(0.742, 0.785, slow), 0.803, k) + 0.02 * wild; d += grow > 0 ? grow * 0.018 : grow * 0.06; d -= trans * lerp(-0.03, 0.055, smooth(0.4, 0.8, style)); d = lerp(d, 0.515, tuck); d = lerp(d, 0.818, rest); d -= brk * 0.085 + plg * 0.05 + chg * 0.21 * (1 - aW) + dyn * 0.5; d += (noise2(t * 7.3, 3, this.seed) * 0.012 + noise2(t * 17, 5, this.seed) * 0.006) * smooth(6, 24, sp) * (1 - aW);
    // landing without a leg spring from outside still bends the knees
    if (this.airWas > 0.15 && !inAir) v[I.land] = Math.max(v[I.land], clamp(-this.vyWas / 12, 0.1, 0.7) * (Math.abs(dyn) > 0.08 ? 0.3 : 1)); if (inAir) { this.vyWas = c.vel.y; if (this.airWas === 0) this.jumps++; } this.airWas = inAir ? air : 0; v[I.land] *= Math.exp(-dt * 5); d -= v[I.land] * 0.34;
    // ---- in the air
    const spin = S.spin || 0, flip = S.flip || 0, wf = S.wflip ?? 0, sW = S_(I.spinW, clamp(spin / 5, -1, 1) * aW, 8), fW = S_(I.flipW, (Math.abs(flip) > 0.25 || Math.abs(wf) > 1.5 ? 1 : 0) * aW, 7), gk = typeof S.grab === 'string' ? S.grab : S.grabKind || (c.mode === 'board' ? 'indy' : 'mute'), gW = S_(I.grab, (typeof S.grab === 'string' ? 1 : sat(S.grab || 0)) * aW * smooth(0.1, 0.3, li), 9);
    if (aW > 0.001) { let da = lerp(0.79, 0.64, smooth(0.08, 0.4, air)); da = lerp(da, 0.46, fW); da = lerp(da, 0.8, 1 - smooth(0.1, 0.38, li)); d = lerp(d, da, aW); }
    if (c.mode === 'board') { A.P = P; A.rho = rho; A.lam = lam; A.k = k; A.tn = tn; A.grow = grow; A.d = d; A.aW = aW; A.sW = sW; A.fW = fW; A.gW = gW; A.gk = gk; A.brk = brk; A.wob = wob; A.sp = sp; A.vl = vl; A.vf = vf; A.fall = fall; A.tilt = tilt; A.slopeP = slopeP; A.style = style; A.li = li; A.air = air; A.tuck = tuck; A.slow = slow; A.chg = chg; A.flip = flip; A.skt = skt; return this._board(c, p, dt, lod, A); }
    d = clamp(d, 0.3, 0.83); d = S_(I.d, d, 24);

    // ---- skis: place, direction and edge of both
    const T = this.tgt, hw = 0.128 + 0.05 * k + 0.05 * tuck + 0.02 * aW * (1 - gW) + 0.05 * brk, lead = 0.062 * tn, lamS = lam * 1.07; for (let s = 0; s < 2; s++) { const o = s * 6, g = SGN[s]; T[o] = g * hw; T[o + 1] = g * lead; T[o + 2] = 0; T[o + 3] = -g * wild * 0.09 * (1 - k); T[o + 4] = lamS - rho; T[o + 5] = 0; }
    if (brk > 0.01) { const up = sl > 0 ? -1 : 1; for (let s = 0; s < 2; s++) T[s * 6 + 1] += SGN[s] * up * 0.07 * brk; }
    if (plg > 0.01) { const w = lerp(0.3, 0.47, smooth(0.5, 5, sp)) , ed = 0.33; for (let s = 0; s < 2; s++) { const o = s * 6, g = SGN[s], out = Math.max(0, -g * tn); T[o] = lerp(T[o], g * (0.075 + 0.93 * Math.sin(w)), plg); T[o + 1] = lerp(T[o + 1], 0, plg); T[o + 3] = lerp(T[o + 3], -g * w, plg); T[o + 4] = lerp(T[o + 4], -g * (ed + out * 0.15) + lam * 0.35, plg); } }
    let hipX = rest * 0.03 * Math.sin(t * 0.37 + this.seed), loadL = 0.5 - 0.33 * clamp(tn, -1, 1), sk = null; if (skt > 0.01) { sk = this._skate(c, T, skt, sp, dt, slopeP); loadL = lerp(loadL, sk.load, skt); }
    if (aW > 0.01) for (let s = 0; s < 2; s++) { const o = s * 6, g = SGN[s]; T[o + 4] = lerp(T[o + 4], sW * 0.06, aW); T[o + 1] += g * 0.05 * aW * this.lead; T[o + 5] += aW * (0.05 - 0.09 * smooth(0.1, 0.4, li)); if (gW > 0.01) GRAB_SKI[gk]?.(T, o, g, gW); }
    if (wob > 0.02) { const s = noise2(t * 1.3, 7, this.seed) > 0 ? 0 : 1, a = Math.max(0, Math.sin(t * 7.5 + this.seed)) * wob; T[s * 6 + 2] += a * 0.13; T[s * 6 + 5] -= a * 0.14; T[s * 6] += SGN[s] * a * 0.08; T[s * 6 + 3] += SGN[s] * a * 0.12; }
    const surf = this._surface(c, lod, dt), pen = S_(I.pen, sink(surf, k, sp) * (1 - aW), 10), tr = Math.tan(rho), nrX = Math.sin(rho), nrY = Math.cos(rho);
    let cx = 0, cyy = 0, zA = 0; const F = this.F; for (let s = 0; s < 2; s++) {
      const o = s * 6, f = F[s], x = S_(FB + o, T[o], 22), z = S_(FB + o + 1, T[o + 1], 16), lift = S_(FB + o + 2, T[o + 2], 30), yw = S_(FB + o + 3, T[o + 3], 18), e = S_(FB + o + 4, T[o + 4], 40), pt = S_(FB + o + 5, T[o + 5], 16);
      qaxis(QA, 0, 0, 0, 1, -rho); qaxis(QA, 4, 0, 1, 0, yw); qmul(QB, 0, QA, 0, QA, 4); qaxis(QA, 0, 0, 0, 1, -e); qmul(QB, 4, QB, 0, QA, 0); qaxis(QA, 0, 1, 0, 0, pt); qmul(f, 3, QB, 4, QA, 0); // ski rotation
      const h = EDGE * Math.abs(Math.sin(e)) - pen + lift, bx = x + nrX * h, by = -x * tr + nrY * h; rot(f, 3, 0, STACK + SOLE_Y, -SOLE_Z); f[0] = bx + V[0]; f[1] = by + V[1]; f[2] = z + V[2]; f[7] = bx; f[8] = by; f[9] = z; f[10] = lift; const w = s ? 1 - loadL : loadL; cx += bx * w; cyy += by * w; zA += f[2] * w;
    }
    if (sk) { hipX = lerp(hipX, sk.px - cx, skt); zA = lerp(zA, sk.z - SOLE_Z, skt); }
    // ---- balance: hips behind the feet as far as boots allow, trunk forward as far as balance asks
    const a0 = Math.acos(Math.min(1, d / LEG)), shin = lerp(lerp(12, 22, style), 31, smooth(0.74, 0.55, d)) * D, back = Math.max(0.1 + wild * 0.08, a0 - shin); let zh = -d * Math.sin(back), th = Math.asin(clamp((0.05 - 0.84 * zh) / 0.215, 0.36, 0.985)); th += (style - 0.8) * 0.3 - slow * 0.1 * (1 - tuck) * (1 - skt); th = lerp(th, 1.36, tuck); th = lerp(th, 0.19 + 0.02 * Math.sin(t * 1.5), rest); zh = lerp(zh, -0.005, rest); th += chg * 0.12 + (grow < 0 ? -grow * 0.06 : 0);
    const upr = clamp(slopeP, -0.35, 0.5) * slow * 0.7 * (1 - aW); zh += d * Math.sin(upr); th += upr; if (aW > 0.001) { let ta = lerp(0.5, 0.78, smooth(0.1, 0.4, air)); ta = lerp(ta, wf < -1 || flip < -0.3 ? 0.75 : 1.25, fW); ta = lerp(ta, 0.52, (1 - smooth(0.1, 0.4, li)) * (1 - fW)); th = lerp(th, ta, aW); zh = lerp(zh, -0.06 - 0.12 * smooth(0.75, 0.45, d), aW); }
    let lamT = lam * lerp(0.92, 0.575, smooth(0.15, 0.8, style)) , psiC = -tn * 19 * D * (1 + chg * 0.6), psiH = -tn * 8 * D; const facing = Math.abs(fall) < 1.9 ? clamp(fall, -1.15, 1.15) : clamp(fall, -1.15, 1.15) * Math.max(0, 1 - (Math.abs(fall) - 1.9) * 2), share = lerp(0.52, 0.2, smooth(7, 17, sp)) * smooth(0.07, 0.24, tilt) * (1 - tuck) * (1 - aW) * (1 - skt) * style * smooth(0.5, 2.5, sp); psiC += facing * share * 0.8; psiH += facing * share * 0.3; psiC = clamp(psiC, -0.82, 0.82);
    const phiV = sp > 0.7 ? Math.atan2(vl, vf) : 0, look = sw > 0.5 ? 0 : clamp(phiV, -1.6, 1.6); if (brk > 0.01) { psiC = lerp(psiC, clamp(look * 0.74, -1.1, 1.1), brk); psiH = lerp(psiH, look * 0.32, brk); lamT = lerp(lamT, lam * 0.35, brk); th += brk * 0.1; }
    if (sw > 0.01) { const sd = this.lead; psiC = lerp(psiC, sd * 0.62, sw); psiH = lerp(psiH, sd * 0.22, sw); }
    if (aW > 0.001) { psiC = lerp(psiC, sW * 0.55, aW); psiH = lerp(psiH, sW * 0.16, aW); lamT = lerp(lamT, sW * 0.12, aW); }
    if (sk) { th = lerp(th, sk.th, skt); lamT = lerp(lamT, sk.lt, skt); psiC = lerp(psiC, sk.yc, skt); psiH = lerp(psiH, sk.yh, skt); zh += sk.dz * skt; } if (gW > 0.01) { const b = GRAB_BODY[gk]; if (b) { th = lerp(th, b[0], gW); lamT = lerp(lamT, b[1], gW); psiC = lerp(psiC, b[2], gW); d = lerp(d, b[3], gW); zh = lerp(zh, b[4], gW); } }
    if (wob > 0.01) { lamT += wob * (0.26 * Math.sin(t * 13.4 + this.seed) + 0.12 * noise2(t * 3, 1, this.seed)); th += wob * 0.2 * Math.sin(t * 10.2 + 1); zh += wob * 0.05 * Math.sin(t * 10.2); }
    if (plg > 0.01) { th -= plg * 0.1; lamT = lerp(lamT, lam * 0.5, plg); }
    const LT = S_(I.lamT, lamT, 15), LH = S_(I.lamH, lamT + (lam - lamT) * 0.32, 20), YH = S_(I.psiH, psiH, 11), YC = S_(I.psiC, psiC, 9), TH = S_(I.th, th, 13), lamP = lam + 0.24 * (lam - LT); rollYawPitch(QH, LH, YH, TH * 0.42); rollYawPitch(QC, LT, YC, TH);
    // pelvis: as far out along the lean as the longer leg allows
    const ux = Math.sin(lamP), uy = Math.cos(lamP); S_(I.zh, zh, 18); const Z = zA + v[I.zh]; let r = 9; for (let s = 0; s < 2; s++) { const f = F[s], ds = sk ? Math.min(0.99, d + skt * (Math.max(0, 0.832 - d) * sk.ext[s] + f[10] * 4)) : f[10] > 0 && !inAir ? d + f[10] * 3 : d; rot(QH, 0, SGN[s] * 0.095, -0.04, 0); const qx = cx + hipX + V[0] - f[0], qy = cyy + V[1] - f[1], qz = Z + V[2] - f[2], b = ux * qx + uy * qy, q = b * b - qx * qx - qy * qy - qz * qz + ds * ds; r = Math.min(r, -b + Math.sqrt(Math.max(0, q))); }
    if (r > 8) r = 0.9; const hx = S_(I.hx, cx + hipX + ux * r, 38), hz = S_(I.hz, Z, 30); let hy = S_(I.hy, cyy + uy * r, 34), low = 0; if (!inAir) for (let s = 0; s < 2; s++) { const f = F[s], free = sk ? skt * (1 - (s ? 1 - loadL : loadL)) : 0; if (f[10] > 0.002 || free > 0.6) continue; rot(QH, 0, SGN[s] * 0.095, -0.04, 0); const x = hx + V[0] - f[0], z = hz + V[2] - f[2], y = hy + V[1] - f[1], ok = Math.sqrt(Math.max(0.04, REACH * REACH - x * x - z * z)); low = Math.max(low, (y - ok) * (1 - free)); }
    if (low > 0) { hy -= low; v[I.hy] = hy; } trunkQ(p, hx, hy, hz, QH, 0, QC, 0);
    for (let s = 0; s < 2; s++) { const f = F[s], o = s * FN, q = p.f; for (let i = 0; i < 7; i++) q[o + i] = f[i]; q[o + 7] = 0.05; q[o + 8] = 0; q[o + 9] = 1 - 0.8 * skt; if (first) { this.kn[s] = -1; this.sw[s] = -99; } limitLeg(p, s, this.kn, dt * 17); } p.sw = this.sw; p.swm = dt * 9;

    // ---- head: level eyes, looking where the skis will go next
    let nY = sp > 1 ? clamp(look, -1.35, 1.35) * (1 - aW) + tn * 13 * D : facing * 0.4, nP = clamp(P, -0.7, 0.5) * 0.4 + 0.07 - tuck * 0.02, nR = LT * 0.3 + rate * 0.02; if (sw > 0.01) nY = lerp(nY, this.lead * 1.55, sw); if (aW > 0) { nY = lerp(nY, sW * 1.05, aW); nP = lerp(nP, fW > 0.4 ? (wf < 0 ? -0.75 : 0.7) : 0.32, aW); } if (sk) nY *= 1 - 0.7 * skt; headBody(p, S_(I.nP, nP, 9), S_(I.nY, nY, 10), S_(I.nR, nR, 9));
    A.rest = rest; A.LT = LT; A.YC = YC; A.TH = TH; A.tn = tn; A.k = k; A.tuck = tuck; A.aW = aW; A.sW = sW; A.fW = fW; A.gW = gW; A.gk = gk; A.brk = brk; A.plg = plg; A.skt = skt; A.sk = sk; A.wob = wob; A.sp = sp; A.rate = rate; A.style = style; A.slow = slow; A.rho = rho; A.tr = tr; A.chg = chg; A.lam = lam; A.F = F; A.sw = sw; A.sl = sl; this._arms(c, p, dt, lod, A);
    // ---- root: slope pitch, flips about the centre of mass
    this._root(c, P, flip * (aW > 0.02 || Math.abs(flip) > 0.01 ? 1 : 0), 0.86 * hy + 0.08); this.first = false;
  }

  _surface(c, lod, dt) { this.gt2 = (this.gt2 || 0) - dt; if (this.gt2 <= 0 && G.world) { this.gt2 = 0.15 + lod * 0.2; this.surf = c.ski.surface ?? G.world.groundAt(c.pos.x, c.pos.z, c.pos.y, 0.6, GO).surface; if (GO.patch && c.ski.surface === undefined) this.surf = GO.surface; } return this.surf ?? 1; }
  _root(c, P, flip, com) { const q = this.rq, H = c.scale, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw); qaxis(QA, 0, 0, 1, 0, c.yaw); qaxis(QA, 4, 1, 0, 0, -P); qmul(QB, 0, QA, 0, QA, 4); this.rx = c.pos.x; this.ry = c.pos.y; this.rz = c.pos.z; if (Math.abs(flip) > 1e-3) { rot(QB, 0, 0, com * H, 0); const ax = V[0], ay = V[1], az = V[2]; qaxis(QA, 0, 1, 0, 0, flip); qmul(QB, 4, QB, 0, QA, 0); rot(QB, 4, 0, com * H, 0); this.rx += ax - V[0]; this.ry += ay - V[1]; this.rz += az - V[2]; for (let i = 0; i < 4; i++) QB[i] = QB[4 + i]; } for (let i = 0; i < 4; i++) q[i] = QB[i]; void sy; void cy; }

  /** Phase of the pushes, one per unit: in step with the ski body, but it never runs backwards. */
  _phase(S, w, sp, dt) { const step = dt * (1.35 + sp * 0.05); if (S.skatePh === undefined) this.sPh += step; else { const e = S.skatePh - this.sPh; this.sPh = this.first || w < 0.02 ? S.skatePh : this.sPh + Math.max(0, step + (e - Math.round(e)) * (1 - Math.exp(-dt * 5))); } }

  /** Skating: long glides on one ski, push from the inside edge of the other, double pole push every second step. up > 0.1 rad and slow: a herringbone, skis in a wide V, poles in turn.
   *  Per leg q runs 0..0.55 push, 0.55..1.4 through the air, 1.4..2 glide, so both skis are on the snow for a short moment only. They land far enough apart that the tails never cross. */
  _skate(c, T, w, sp, dt, up) {
    this._phase(c.ski, w, sp, dt);
    let ph = this.sPh * 0.5; ph -= Math.floor(ph); ph *= 2; const R = this.skR || (this.skR = { px: 0, z: 0, th: 0, lt: 0, yc: 0, yh: 0, dz: 0, load: 0.5, pole: 0, climb: 0, ext: [0, 0] });
    const cl = R.climb = smooth(0.1, 0.27, up) * (1 - smooth(1.8, 3.2, sp)), al = lerp(lerp(0.46, 0.17, sat(sp / 7.5)), 0.55, cl), yP = al * 1.08, yL = al * 0.84, zr = lerp(0.34, clamp(sp * 0.84, 0.3, 0.58), cl), zL = zr * 0.46, z0 = zr * 0.08, z1 = zL - zr, x0 = 0.15 + 0.05 * cl, x1 = x0 + lerp(0.3, 0.2, cl), xA = lerp(x0, x1, 0.8), zA = lerp(z0, z1, 0.8);
    const xL = Math.max(0.035, TAIL * Math.sin(yL) + (zA - zL + TAIL * Math.cos(yL)) * Math.tan(yP) + 0.05 - xA); // the tail lands beside the other ski
    for (let s = 0; s < 2; s++) {
      const o = s * 6, g = SGN[s]; let q = ph + (s ? 1 : 0); if (q >= 2) q -= 2; let x, z, lift = 0, yw, e, pt = 0;
      if (q < 0.55) { const u = smooth(0, 1, q / 0.55); x = lerp(x0, x1, u); z = lerp(z0, z1, u); yw = yP; e = lerp(lerp(0.05, 0.34, cl), 0.48, u); R.ext[s] = u; }
      else if (q < 1.4) { const u = (q - 0.55) / 0.85, m = smooth(0, 1, u); x = lerp(x1, xL, m); z = lerp(z1, zL, m); yw = lerp(yP, yL, m); e = lerp(0.48, 0.3 * cl, smooth(0, 0.6, u)); lift = 0.115 * Math.min(1, 1.75 * Math.sin(Math.PI * u)); pt = lerp(0.13, -0.09, u) * Math.sin(Math.PI * u) * (1 - 0.6 * cl); R.ext[s] = 1; }
      else { const u = (q - 1.4) / 0.6; x = lerp(xL, x0, u); z = lerp(zL, z0, u); yw = lerp(yL, yP, u); e = lerp(-0.04 + 0.1 * u, 0.34, cl); R.ext[s] = 0.6 * (1 - smooth(0, 0.5, u)); }
      T[o] = lerp(T[o], g * x, w); T[o + 1] = lerp(T[o + 1], z, w); T[o + 2] = lerp(T[o + 2], lift, w); T[o + 3] = lerp(T[o + 3], g * yw, w); T[o + 4] = lerp(T[o + 4], -g * e, w); T[o + 5] = lerp(T[o + 5], pt, w);
    }
    const on = Math.cos((ph - 1.85) * Math.PI), u = ph % 1; // + body over the left ski
    R.px = on * (0.5 * (xL + x0) - 0.01); R.z = (zL + z1) * 0.5 + 0.03; R.load = 0.5 + 0.5 * clamp(Math.cos((ph - 1.98) * Math.PI) * 4, -1, 1); R.lt = on * lerp(0.1, 0.13, cl); R.yc = on * 0.1; R.yh = on * lerp(0.17, 0.1, cl); R.th = lerp(0.64 + 0.27 * Math.sin(ph * Math.PI - 0.35), 0.56, cl); R.dz = lerp(0.05, 0.02, cl) * Math.cos(u * TAU); R.pole = ph; return R;
  }

  _arms(c, p, dt, lod, o) {
    const { rest, LT, YC, tn, k, tuck, aW, sW, fW, gW, gk, brk, plg, skt, sk, wob, sp, rate, style, slow, tr, chg, F, sw, sl } = o, v = this.v, H = c.scale, t = this.t, held = c.gear.poles !== false; rollYawPitch(QM, LT * 0.85, YC * 0.88, 0); this._autoPlant(c, o, dt);
    for (let s = 0; s < 2; s++) {
      const g = SGN[s], i = HB + s * 9, ins = g * tn, lag = -rate * g * 0.012; // ins > 0: this is the inside arm
      let x = 0.17 + 0.035 * k + (1 - style) * 0.07 - lag, y = -0.205 + 0.025 * ins - 0.04 * slow, z = 0.348 + 0.045 * ins - 0.03 * slow, dx = 0.2, dy = -0.6 - 0.06 * slow, dz = -0.77, ex = 0.62, ey = -0.55, ez = -0.55; x += noise2(t * 1.1, s * 7 + 1, this.seed) * 0.02; y += noise2(t * 1.4, s * 7 + 2, this.seed) * 0.022 + noise2(t * 6, s, this.seed) * 0.006 * smooth(8, 25, sp); z += noise2(t * 0.9, s * 7 + 3, this.seed) * 0.02;
      if (rest > 0.01) { x = lerp(x, 0.19, rest); y = lerp(y, -0.34, rest); z = lerp(z, 0.265, rest); dx = lerp(dx, 0.07, rest); dy = lerp(dy, -1, rest); dz = lerp(dz, -0.2, rest); }
      if (chg > 0) { z = lerp(z, 0.12, chg * (1 - aW)); y = lerp(y, -0.36, chg * (1 - aW)); x += 0.05 * chg; dz = lerp(dz, -0.95, chg); }
      if (tuck > 0.01) { x = lerp(x, -0.105, tuck); y = lerp(y, 0.0, tuck); z = lerp(z, 0.36, tuck); dx = lerp(dx, 0.27, tuck); dy = lerp(dy, -0.2, tuck); dz = lerp(dz, -1, tuck); ex = lerp(ex, 0.3, tuck); ey = lerp(ey, -1, tuck); ez = lerp(ez, 0, tuck); }
      if (brk > 0.01) { const dn = g * sl > 0 ? 1 : 0; x = lerp(x, dn ? 0.3 : 0.27, brk); y = lerp(y, dn ? -0.24 : -0.13, brk); z = lerp(z, dn ? 0.36 : 0.27, brk); }
      if (plg > 0.01) { x = lerp(x, 0.23, plg); y = lerp(y, -0.29, plg); z = lerp(z, 0.36, plg); }
      if (aW > 0.001) { const lf = noise2(t * 1.7, s + 20, this.seed) * 0.06; let ax = 0.36, ay = -0.12 + lf, az = 0.26, bx = 0.35, by = -0.35, bz = -0.85; ax = lerp(ax, 0.1, Math.abs(sW)); ay = lerp(ay, -0.24, Math.abs(sW)); az = lerp(az, 0.27, Math.abs(sW)); ax = lerp(ax, 0.08, fW); ay = lerp(ay, -0.36, fW); az = lerp(az, 0.2, fW); x = lerp(x, ax, aW); y = lerp(y, ay, aW); z = lerp(z, az, aW); dx = lerp(dx, bx, aW); dy = lerp(dy, by, aW); dz = lerp(dz, bz, aW); }
      if (sw > 0.01) { x = lerp(x, 0.3, sw); y = lerp(y, -0.22, sw); z = lerp(z, 0.24, sw); }
      if (wob > 0.02) { const a = t * 11.5 + s * 2.6; x += wob * (0.16 + 0.08 * Math.sin(a)); y += wob * (0.2 + 0.24 * Math.sin(a + 1.2)); z += wob * 0.24 * Math.cos(a); dz *= 1 - wob * 0.6; dx += wob * 0.4; }
      if (sk) { // both arms reach forward, push past the hips, swing through
        const cl = sk.climb, q = (sk.pole + 0.12 + (cl > 0.5 && !s ? 1 : 0)) % 2, u = q < 0.62 ? smooth(0, 1, q / 0.62) : 1 - smooth(0, 1, (q - 0.62) / 1.38), push = q < 0.62; x = lerp(x, lerp(lerp(0.09, 0.14, u), 0.17, cl), skt); y = lerp(y, lerp(lerp(-0.06, -0.5, u), lerp(-0.2, -0.4, u), cl) + (push ? 0 : 0.05 * Math.sin(u * Math.PI)), skt); z = lerp(z, lerp(lerp(0.44, -0.24, u), lerp(0.36, 0.02, u), cl), skt); dx = lerp(dx, lerp(0.1, 0.22, cl), skt); dy = lerp(dy, push ? lerp(-0.95, -0.42, u) : lerp(-0.95, -0.35, u), skt); dz = lerp(dz, lerp(push ? lerp(-0.3, -0.92, u) : lerp(-0.2, -0.95, u), -0.75, cl), skt); ex = lerp(ex, 0.5, skt); ez = lerp(ez, -0.9, skt); }
      const X = S_(i, x, 15), Y = S_(i + 1, y, 13), Z = S_(i + 2, z, 14); let px = S_(i + 3, dx, 14), py = S_(i + 4, dy, 14), pz = S_(i + 5, dz, 14); const E0 = S_(i + 6, ex, 10), E1 = S_(i + 7, ey, 10), E2 = S_(i + 8, ez, 10);
      // hand in the frame of the chest without its forward pitch
      const m = J.chest * 4, n = J.chest * 3; rot(WQ, m, g * 0.175, 0.185, 0); const sx = WP[n] + V[0], syy = WP[n + 1] + V[1], sz = WP[n + 2] + V[2]; rot(QM, 0, g * X, Y, Z); let hx = sx + V[0], hy = syy + V[1], hz = sz + V[2]; rot(QM, 0, g * px, py, pz); let l = Math.hypot(V[0], V[1], V[2]) || 1; px = V[0] / l; py = V[1] / l; pz = V[2] / l;
      const pl = this.pl[s]; if (pl.on && held) { this._plant(c, pl, s, hx, hy, hz, px, py, pz, dt, sp, tr); hx = PO.x; hy = PO.y; hz = PO.z; px = PO.dx; py = PO.dy; pz = PO.dz; }
      let grab = 0; if (gW > 0.01) { const gr = GRAB_HAND[gk]; if (gr && gr[0] === s) { const f = F[gr[1]]; rot(f, 3, gr[2] * SGN[gr[1]], gr[3], gr[4]); const a = gW, tx = f[0] + V[0], ty = f[1] + V[1], tz = f[2] + V[2]; hx = lerp(hx, tx, a); hy = lerp(hy, ty, a); hz = lerp(hz, tz, a); grab = a; } else if (gr) { rot(QM, 0, g * 0.34, 0.2, -0.1); hx = lerp(hx, sx + V[0], gW * 0.8); hy = lerp(hy, syy + V[1], gW * 0.8); hz = lerp(hz, sz + V[2], gW * 0.8); } }
      // the tip never goes through the snow
      if (aW < 0.5 && held && !pl.on) { PO.dx = px; PO.dy = py; PO.dz = pz; clear(hx, hy, tr, 0.05); px = PO.dx; py = PO.dy; pz = PO.dz; }
      rot(QM, 0, g * E0, E1, E2); arm(p, s, hx, hy, hz, V[0], V[1], V[2], tuck * 0.12 + wob * 0.1);
      this.pd[s * 3] = px; this.pd[s * 3 + 1] = py; this.pd[s * 3 + 2] = pz; if (held && grab < 0.5) { grip(p, s, -px, -py, -pz, 0.75, 0.3, this.tw, s * 5, this.first ? 1 : dt); fingers(p, s, 0.95, 0.8); } else { this.tw[s * 5 + 1] = 0; rot(QM, 0, -g * 0.55, 0.75, 0.2); const a = V[0], b = V[1], e = V[2]; rot(QM, 0, 0, -0.9, 0.5); wristTo(p, s, a, b, e, V[0], V[1], V[2], 1.0); fingers(p, s, grab > 0.5 ? 0.75 : 0.4); }
      void H;
    }
  }

  /** The new inside pole touches the snow as the skis change edges. */
  _autoPlant(c, o, dt) {
    const S = c.ski; for (let s = 0; s < 2; s++) { const key = s ? 'poleR' : 'poleL'; if (S[key] > 0) { if (S[key] === 1 && !this.pl[s].on) this.plant(s, 0.5); S[key] = Math.max(0, S[key] - dt / 0.45); } }
    if (S.autoPole === false || !c.gear.poles || o.aW > 0.1 || o.tuck > 0.3 || o.brk > 0.2 || o.plg > 0.3 || o.skt > 0.2 || o.sp < 3 || o.style < 0.35) return; const r = o.rate, l = o.lam, cross = Math.abs(r) > 0.45 ? -l / r : 9; if (cross > 0 && cross < 0.2 && this.t - this.lastPlant > 0.55) { this.lastPlant = this.t; this.plant(r > 0 ? 0 : 1, clamp(0.62 - o.sp * 0.012, 0.36, 0.6)); }
  }
  /** Pole plant: the wrist swings the tip forward so that it meets the snow, it stays there while the body passes, then lets go. Result in PO. */
  _plant(c, q, s, hx, hy, hz, dx, dy, dz, dt, sp, tr) {
    const g = SGN[s], H = c.scale, a = q.dur * 0.42, Q = this.rq; q.t += dt; let X, Y, Z, x, y, z, l, low;
    if (q.t < a) {
      const u = smooth(0, 1, q.t / a); X = hx + g * 0.02 * u; Z = hz + 0.09 * u; x = dx + (g * 0.1 - dx) * u; y = dy + (-0.95 - dy) * u; z = dz + (0.3 - dz) * u; l = 1 / Math.sqrt(x * x + y * y + z * z); x *= l; y *= l; z *= l;
      low = -(X + x * POLE) * tr + 0.03 - 0.05 * u; q.up = clamp(clamp(hy - low, 1, 1.17) + low - hy, -0.1, 0.22); Y = hy + q.up * u; // a low hand comes up, or the tip would land far ahead
      y = lerp(y, clamp((low - Y) / POLE, -1, 0), smooth(0.35, 1, u)); l = Math.sqrt(Math.max(0, 1 - y * y)) / (Math.sqrt(x * x + z * z) || 1); PO.dx = x * l; PO.dy = y; PO.dz = z * l; clear(X, Y, tr, 0.03 - 0.05 * u); x = PO.dx; y = PO.dy; z = PO.dz; q.lx = X + x * POLE; q.ly = Y + y * POLE; q.lz = Z + z * POLE; q.miss = q.ly > low + 0.06;
    } else {
      if (!q.hit) { q.hit = true; q.cor = 0; q.rel = q.miss ? 1e-4 : 0; rot(Q, 0, q.lx * H, q.ly * H, q.lz * H); q.ax = c.pos.x + V[0]; q.ay = c.pos.y + V[1]; q.az = c.pos.z + V[2]; if (!q.miss) c.onEvent?.('pole', s, c); if (c.lod < 1 && !q.miss) { G.audio?.play('ski_pole', { x: q.ax, y: q.ay, z: q.az, vol: 0.35, rate: 0.95 + hash2(this.t * 9, s) * 0.1 }); G.fx?.burst('snowpuff', q.ax, q.ay, q.az, { size: 0.12, n: 3 }); } }
      irot(Q, 0, q.ax - c.pos.x, q.ay - c.pos.y, q.az - c.pos.z); const ax = V[0] / H, ay = V[1] / H, az = V[2] / H; // the anchor seen from the body
      if (q.rel === 0 && (hz - az > 0.62 || q.t > a + 0.28)) q.rel = 1e-4; if (q.rel > 0) q.rel += dt / 0.24; const w = 1 - smooth(0, 1, q.rel);
      X = hx + g * 0.02 * w; Y = hy + q.up * w; Z = hz + 0.09 * w * (1 - sat((hz - az) * 1.2)); x = ax - X; z = az - Z; { const e = clamp(ay + Math.sqrt(Math.max(0.05, POLE * POLE - x * x - z * z)) - Y, -0.09, 0.09), m = 1.1 * dt; q.cor += clamp(e - q.cor, -m, m); } Y += q.cor * w; y = ay - Y;
      l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); x = dx + (x * l - dx) * w; y = dy + (y * l - dy) * w; z = dz + (z * l - dz) * w; l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); PO.dx = x * l; PO.dy = y * l; PO.dz = z * l; clear(X, Y, tr, 0.03 - 0.06 * w); x = PO.dx; y = PO.dy; z = PO.dz; if (q.rel >= 1) q.on = false;
    }
    PO.x = X; PO.y = Y; PO.z = Z; PO.dx = x; PO.dy = y; PO.dz = z; void sp;
  }

  _board(c, p, dt, lod, q) {
    const { P, rho, lam, k, grow, aW, sW, fW, gW, gk, brk, wob, sp, vl, vf, fall, tilt, slopeP, style, li, tuck, slow, chg, flip, skt } = q, v = this.v, t = this.t, F = this.F, toe = clamp(-lam / 0.87, -1, 1), heel = -toe; let d = clamp(q.d - 0.045 - 0.03 * k + (gW > 0 ? 0 : 0), 0.3, 0.8); if (gW > 0.01) d = lerp(d, 0.36, gW); d = S_(I.d, d, 24);
    // body turned sideways; 0 would face the nose of the board
    const surf = this._surface(c, lod, dt), pen = S_(I.pen, sink(surf, k, sp) * (1 - aW), 10), e = S_(FB + 4, lam * 1.05 - rho * (1 - aW) + (aW > 0 ? sW * 0.08 : 0) + gW * 0.2, 36), yb = S_(FB + 3, 0, 18), pt = S_(FB + 5, aW * (0.04 - 0.08 * smooth(0.1, 0.4, li)) + wob * 0.08 * Math.sin(t * 8), 16), nrX = Math.sin(rho), nrY = Math.cos(rho);
    qaxis(QA, 0, 0, 0, 1, -rho); qaxis(QA, 4, 0, 1, 0, yb); qmul(QB, 0, QA, 0, QA, 4); qaxis(QA, 0, 0, 0, 1, -e); qmul(QB, 4, QB, 0, QA, 0); qaxis(QA, 0, 1, 0, 0, pt); qmul(BQ, 0, QB, 4, QA, 0); const h = 0.125 * Math.abs(Math.sin(e)) - pen, bx = nrX * h, by = nrY * h; let cx = 0, cyy = 0, cz = 0;
    for (let s = 0; s < 2; s++) { const f = F[s], g = SGN[s], ang = (-90 + (s ? -8 : 17)) * D; rot(BQ, 0, 0, STACK, g * 0.265); const sx = bx + V[0], sy = by + V[1], sz = V[2]; qaxis(QA, 0, 0, 1, 0, ang); qmul(f, 3, BQ, 0, QA, 0); rot(f, 3, 0, SOLE_Y, -SOLE_Z); f[0] = sx + V[0]; f[1] = sy + V[1]; f[2] = sz + V[2]; f[10] = 0; cx += f[0] / 2; cyy += (by) / 2; cz += f[2] / 2; }
    let pushZ = 0; if (skt > 0.01) { // on the flat the back foot leaves the board, steps down in front of the toe edge and pushes
      this._phase(c.ski, skt, sp, dt); const u = (this.sPh - Math.floor(this.sPh)) * 2, on = u < 1, m = smooth(0, 1, on ? u : u - 1), f = F[1], lift = on ? 0 : 0.14 * Math.sin(Math.PI * (u - 1)) ** 2, z = on ? lerp(0.2, -0.5, m) : lerp(-0.5, 0.2, m), w = skt, hl = on ? 0.6 * smooth(0.55, 1, u) : 0.6 * (1 - smooth(0, 0.7, u - 1)); pushZ = z;
      f[0] = lerp(f[0], -0.23, w); f[1] = lerp(f[1], 0.23 * Math.tan(rho) + SOLE_Y + lift + 0.1 * Math.sin(hl), w); f[2] = lerp(f[2], z, w); qaxis(QA, 0, 0, 1, 0, -0.45); qaxis(QA, 4, 1, 0, 0, hl); qmul(QB, 4, QA, 0, QA, 4); qlerp(f, 3, f, 3, QB, 4, w); f[10] = lift * w; cx = lerp(cx, F[0][0] * 0.8 - 0.05, w * 0.85); cz = lerp(cz, F[0][2] - 0.1, w * 0.85); }
    // hips over the working edge: toe side pushes knees and hips over the toes, heel side sits back
    const facing = (-68 + 14 * heel - 10 * brk) * D, look = clamp(Math.abs(fall) < 2 ? fall : 0, -1, 1) * 0.15; let yC = facing + (18 + 10 * style) * D + look + brk * clamp(vl > 0 ? 0.5 : -0.35, -0.5, 0.5), th = lerp(0.34, 0.2, Math.max(0, toe)) + 0.3 * Math.max(0, heel) + tuck * 0.35 + chg * 0.25 + smooth(0.72, 0.5, d) * 0.4, yH = facing, lt = lam * lerp(0.8, 0.52, style);
    if (aW > 0.001) { yC = lerp(yC, facing + 0.25 + sW * 0.7, aW); yH = lerp(yH, facing + sW * 0.12, aW); th = lerp(th, 0.42 + fW * 0.6 + gW * 0.75, aW); lt = lerp(lt, sW * 0.1, aW); } if (gW > 0.01) { yC = lerp(yC, facing + 0.1, gW); lt = lerp(lt, 0.12, gW); } if (wob > 0.01) { lt += wob * 0.3 * Math.sin(t * 11 + this.seed); th += wob * 0.2 * Math.sin(t * 8.3); }
    if (skt > 0.01) { yC = lerp(yC, -0.5 - pushZ * 0.3, skt); yH = lerp(yH, -0.62 + pushZ * 0.25, skt); th = lerp(th, 0.5 - pushZ * 0.12, skt); }
    const LT = S_(I.lamT, lt, 14), YH = S_(I.psiH, yH, 11), YC = S_(I.psiC, yC, 8), TH = S_(I.th, th, 12), lamP = lam + 0.2 * (lam - LT); rollYawPitch(QH, lam * 0.6 + LT * 0.4, YH, TH * 0.5); rollYawPitch(QC, LT, YC, TH);
    const ux = Math.sin(lamP), uy = Math.cos(lamP), back = S_(I.zh, 0.055 - 0.05 * toe + 0.24 * TH * 0.5 + (0.76 - d) * 0.18, 14) , fore = clamp(slopeP, -0.4, 0.4) * slow * 0.3 + 0.02; let r = 9; const X0 = cx + back * 1, Z0 = cz + fore; for (let s = 0; s < 2; s++) { const f = F[s], dl = s ? lerp(d, 0.825, skt) : d; rot(QH, 0, SGN[s] * 0.095, -0.04, 0); const qx = X0 + V[0] - f[0], qy = cyy + V[1] - f[1], qz = Z0 + V[2] - f[2], b = ux * qx + uy * qy, z = b * b - qx * qx - qy * qy - qz * qz + dl * dl; r = Math.min(r, -b + Math.sqrt(Math.max(0, z))); }
    const hx = S_(I.hx, X0 + ux * r, 36), hy = S_(I.hy, cyy + uy * r, 32), hz = S_(I.hz, Z0, 30); trunkQ(p, hx, hy, hz, QH, 0, QC, 0); for (let s = 0; s < 2; s++) { const f = F[s], o = s * FN; for (let i = 0; i < 7; i++) p.f[o + i] = f[i]; p.f[o + 7] = 0.12; p.f[o + 8] = 0; p.f[o + 9] = s ? 0.75 * (1 - skt) : 0.75; }
    headBody(p, S_(I.nP, lerp(clamp(P, -0.7, 0.5) * 0.35 + 0.06, 0.3 + (fW > 0.4 ? -0.6 * Math.sign(flip || 1) : 0), aW), 9), S_(I.nY, clamp(lam * 0.2 - 0.12 + sW * 0.8, -1.2, 1.2), 9), S_(I.nR, LT * 0.35, 8));
    // arms: front hand over the nose, back hand over the tail, both busy with balance
    rollYawPitch(QM, LT * 0.8, YC * 0.92, 0); for (let s = 0; s < 2; s++) {
      const g = SGN[s], i = HB + s * 9, front = s === 0; let x = front ? 0.27 : 0.25, y = front ? -0.17 : -0.2, z = front ? 0.2 : 0.14; x += noise2(t * 1.1, s * 7 + 1, this.seed) * 0.05; y += noise2(t * 1.3, s * 7 + 2, this.seed) * 0.05 + 0.09 * k * (front ? heel : toe) + (grow > 0 ? 0 : -0.04 * grow); z += 0.1 * Math.max(0, heel); y = lerp(y, -0.36, slow * 0.8); x = lerp(x, 0.14, slow * 0.8);
      if (aW > 0) { x = lerp(x, 0.36 - 0.2 * Math.abs(sW), aW); y = lerp(y, 0.02 - 0.16 * Math.abs(sW), aW); z = lerp(z, 0.12, aW); } if (wob > 0.02) { const a = t * 11 + s * 2.4; x += wob * 0.12; y += wob * (0.2 + 0.25 * Math.sin(a)); z += wob * 0.22 * Math.cos(a); } if (tuck > 0.01) { x = lerp(x, 0.1, tuck); y = lerp(y, -0.3, tuck); z = lerp(z, 0.2, tuck); } if (skt > 0.01) { x = lerp(x, 0.2, skt); y = lerp(y, -0.36, skt); z = lerp(z, 0.12 + (s ? -1 : 1) * pushZ * 0.5, skt); }
      const X = S_(i, x, 12), Y = S_(i + 1, y, 11), Z = S_(i + 2, z, 12), m = J.chest * 4, n = J.chest * 3; rot(WQ, m, g * 0.175, 0.185, 0); const sx = WP[n] + V[0], sy = WP[n + 1] + V[1], sz = WP[n + 2] + V[2]; rot(QM, 0, g * X, Y, Z); let ax = sx + V[0], ay = sy + V[1], az = sz + V[2], grab = 0;
      if (gW > 0.01) { const gs = gk === 'indy' || gk === 'tail' ? 1 : 0; if (s === gs) { const zz = gk === 'tail' ? -0.72 : gk === 'mute' ? 0.05 : gk === 'melon' || gk === 'safety' ? 0.02 : -0.02, xx = gk === 'melon' || gk === 'safety' ? 0.13 : gk === 'tail' ? 0 : -0.13; rot(BQ, 0, xx, 0.02, zz); ax = lerp(ax, bx + V[0], gW); ay = lerp(ay, by + V[1], gW); az = lerp(az, V[2], gW); grab = gW; } else { rot(QM, 0, g * 0.34, 0.24, -0.06); ax = lerp(ax, sx + V[0], gW * 0.8); ay = lerp(ay, sy + V[1], gW * 0.8); az = lerp(az, sz + V[2], gW * 0.8); } }
      rot(QM, 0, g * 0.5, -0.7, -0.5); arm(p, s, ax, ay, az, V[0], V[1], V[2], wob * 0.1); rot(QM, 0, -g * 0.3, 0.5, 0.8); const a = V[0], b = V[1], w = V[2]; rot(QM, 0, g * 0.5, -0.45, 0.6); wristTo(p, s, a, b, w, V[0], V[1], V[2], 0.7); fingers(p, s, grab > 0.5 ? 0.7 : 0.28); }
    this._root(c, P, flip * (aW > 0.02 || Math.abs(flip) > 0.01 ? 1 : 0), 0.86 * hy + 0.08); this.first = false; void vf; void tilt; void sp;
  }
}
class Plant { constructor() { this.on = false; this.t = 0; this.dur = 0.5; this.hit = this.miss = false; this.rel = this.cor = 0; this.up = 0; this.ax = this.ay = this.az = 0; this.lx = this.ly = this.lz = 0; } }
/** How deep skis lie in the snow. The drawn snow does not give way, so soft snow only takes them a little, and more when they stand still. */
const sink = (surf, k, sp) => 0.006 + 0.014 * k + (surf === 0 ? 0.004 + 0.004 * (1 - smooth(1, 9, sp)) : 0);
const PO = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
/** Tilts the pole direction in PO up until its tip is m above the snow. X, Y: the hand. tr: cross slope, so the snow height changes as the pole swings out. */
function clear(X, Y, tr, m) { for (let n = 0; n < 3; n++) { const low = m - (X + PO.dx * POLE) * tr; if (Y + PO.dy * POLE >= low - 1e-3) return; const y = clamp((low - Y) / POLE, -1, 1), l = Math.sqrt(Math.max(0, 1 - y * y)) / (Math.sqrt(PO.dx * PO.dx + PO.dz * PO.dz) || 1); PO.dx *= l; PO.dz *= l; PO.dy = y; } }
// grabs: skis (T offsets), body [pitch, tilt, chest yaw, leg length, hips back], hand [hand, ski, x outwards, y, z] in ankle space of that ski
const GRAB_SKI = { mute: (T, o, g, w) => { T[o] += (g * 0.09 - T[o]) * w; T[o + 3] += -g * 0.2 * w; T[o + 4] += 0.15 * w; }, safety: (T, o, g, w) => { T[o] += (g * 0.13 + 0.12 - T[o]) * w; T[o + 4] += 0.35 * w; T[o + 3] += 0.18 * w; }, tail: (T, o, g, w) => { T[o + 1] += -0.27 * w; T[o + 5] += 0.85 * w; T[o] += -0.05 * w; }, japan: (T, o, g, w) => { T[o] += (g * 0.1 - 0.16 - T[o]) * w; T[o + 1] += -0.16 * w; T[o + 4] += -0.4 * w; T[o + 3] += -0.25 * w; } };
const GRAB_BODY = { mute: [1.5, 0.18, 0.5, 0.36, -0.12], safety: [1.42, -0.28, -0.15, 0.38, -0.12], tail: [0.02, -0.34, -0.95, 0.43, -0.07], japan: [1.2, -0.25, 0.1, 0.36, -0.05] };
const GRAB_HAND = { mute: [1, 0, 0.06, -0.12, 0.34], safety: [1, 1, 0.07, -0.12, 0.06], tail: [1, 1, 0.03, -0.1, -0.62], japan: [1, 0, -0.04, -0.12, 0.04] };
