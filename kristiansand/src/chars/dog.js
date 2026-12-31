// A dog on a lead. It trots beside its owner, sniffs, sits down when they stand and wags its tail. Drawn with the owner's own items
// (parts dog_* of gear-summer.js), so it needs no renderer of its own. It is no physics actor: nothing can happen to it.
//   const d = new Dog(npc, { size, c1, c2 });  d.update(dt) every frame;  d.remove()
import { G } from '../core/G.js';
import { clamp, damp, dampAngle, wrapAngle, noise2, hash2 } from '../core/math.js';

const A = 0.138, B = 0.15, LEG = [[0.052, -0.035, 0.15, 1], [-0.052, -0.035, 0.15, 1], [0.05, -0.02, -0.165, -1], [-0.05, -0.02, -0.165, -1]], STAND = 0.262;
/** coat and chest of a few common mongrels; the third colour of the parts is fixed */
export const COATS = [[0x8a6a44, 0xc9b48e], [0x2a2623, 0x6d5136], [0xc8b48c, 0xe2d8c2], [0x5b4634, 0x8a735a], [0x8d8a84, 0xc9c6bd], [0x3a3532, 0xd8d3c6], [0x9a5a30, 0xe0d2b8]];
/** out = p * translate(x, y, z) * rotX(a) * rotY(b), scale stays with p */
function joint(out, p, x, y, z, a = 0, b = 0) {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), r00 = cb, r01 = 0, r02 = sb, r10 = sa * sb, r11 = ca, r12 = -sa * cb, r20 = -ca * sb, r21 = sa, r22 = ca * cb;
  for (let i = 0; i < 3; i++) { const u = p[i], v = p[4 + i], w = p[8 + i]; out[i] = u * r00 + v * r10 + w * r20; out[4 + i] = u * r01 + v * r11 + w * r21; out[8 + i] = u * r02 + v * r12 + w * r22; out[12 + i] = p[12 + i] + u * x + v * y + w * z; } out[3] = out[7] = out[11] = 0; out[15] = 1; return out;
}
const NAMES = ['dog_body', 'dog_neck', 'dog_head', 'dog_tail', 'dog_thigh', 'dog_shin', 'dog_thigh', 'dog_shin', 'dog_thigh', 'dog_shin', 'dog_thigh', 'dog_shin'], HAND = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };

export class Dog {
  constructor(npc, o = {}) {
    const s = npc.id * 13.7, k = COATS[Math.floor(hash2(s, 3) * COATS.length) % COATS.length]; this.npc = npc; this.size = o.size || 0.85 + hash2(s, 1) * 0.6; this.c1 = o.c1 ?? k[0]; this.c2 = o.c2 ?? k[1]; this.seed = s; this.x = npc.x + Math.sin(npc.yaw + 0.8); this.z = npc.z + Math.cos(npc.yaw + 0.8); this.y = npc.y; this.yaw = npc.yaw; this.v = 0; this.ph = 0; this.sit = 0; this.sniff = 0; this.still = 0; this.t = hash2(s, 2) * 50; this.pitch = 0; this.m = NAMES.map(() => new Float32Array(16)); this.root = new Float32Array(16); this.lead = new Float32Array(16); this.look = 0;
    const c = npc.char; if (c) { c.attach = (q) => this.draw(q); if (!c.itemL) c.itemL = 'leash'; } npc.dog = this;
  }
  /** Where it wants to be: beside and a little ahead, further out when there is something to smell. */
  update(dt) {
    const n = this.npc; if (n.removed || dt <= 0) return; this.t += dt; const t = this.t, w = noise2(t * 0.13, 5, this.seed), a = n.yaw + 0.55 + w * 0.9, r = 0.95 + 0.35 * noise2(t * 0.1, 9, this.seed) + Math.min(0.5, n.speed * 0.2), tx = n.x + Math.sin(a) * r, tz = n.z + Math.cos(a) * r, dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d > 9) { this.x = tx; this.z = tz; this.yaw = n.yaw; } const go = n.speed > 0.25 || d > 0.75, want = go ? clamp(n.speed + (d - 0.25) * 2.2, 0, 5.5) : 0; this.v = damp(this.v, d < 0.16 ? Math.min(want, n.speed) : want, 7, dt); this.still = this.v < 0.12 ? this.still + dt : 0; if (this.v > 0.05) { this.yaw = dampAngle(this.yaw, d > 0.3 ? Math.atan2(dx, dz) : n.yaw, 6, dt); const st = Math.min(this.v * dt, d + 0.02 + n.speed * dt); this.x += Math.sin(this.yaw) * st; this.z += Math.cos(this.yaw) * st; }
    this.sit = damp(this.sit, this.still > 2.2 && noise2(t * 0.07, 2, this.seed) > -0.25 ? 1 : 0, 4, dt); const nose = this.still < 0.6 ? noise2(t * 0.22, 3, this.seed) > 0.32 : noise2(t * 0.16, 4, this.seed) > 0.25; this.sniff = damp(this.sniff, nose && this.sit < 0.3 && this.v < 1.9 ? 1 : 0, 3, dt); this.look = damp(this.look, clamp(wrapAngle(Math.atan2(n.x - this.x, n.z - this.z) - this.yaw), -1.1, 1.1) * (this.sit > 0.5 && noise2(t * 0.2, 8, this.seed) > 0 ? 1 : 0), 4, dt);
    this.ph = (this.ph + dt * (this.v < 0.1 ? 0 : 0.9 + this.v * 0.95 / Math.sqrt(this.size))) % 1; if (this.gt === undefined || (this.gt -= dt) < 0) { this.gt = n.far ? 0.5 : 0.1; const W = G.world, s = Math.sin(this.yaw) * 0.25, k = Math.cos(this.yaw) * 0.25, f = W.topAt(this.x + s, this.z + k, n.y, 0.5), b = W.topAt(this.x - s, this.z - k, n.y, 0.5); this.gy = (f + b) / 2; this.gp = Math.abs(f - b) < 0.4 ? Math.atan2(f - b, 0.5) : 0; }
    if (Math.abs(this.gy - this.y) > 1.5) this.y = this.gy; this.y = damp(this.y, this.gy, 14, dt); this.pitch = damp(this.pitch, this.gp, 8, dt);
  }
  draw(c) {
    const s = this.size * 1.12, sit = this.sit, M = this.m, R = this.root, t = this.t, run = clamp(this.v / 3, 0, 1), sw = clamp(this.v / 1.2, 0, 1), bob = Math.abs(Math.sin(this.ph * Math.PI * 2)) * 0.012 * sw, tilt = -this.pitch - sit * 0.62, y0 = this.y + (STAND + bob - sit * 0.045) * s, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    // z forward and up by the tilt, y up
    R[0] = cs * s; R[1] = 0; R[2] = -sn * s; R[3] = 0; R[4] = sn * st * s; R[5] = ct * s; R[6] = cs * st * s; R[7] = 0; R[8] = sn * ct * s; R[9] = -st * s; R[10] = cs * ct * s; R[11] = 0; R[12] = this.x; R[13] = y0; R[14] = this.z; R[15] = 1;
    const B0 = joint(M[0], R, 0, 0, 0, 0, 0), sf = this.sniff, na = 0.35 + sf * 1.25 - sit * 0.1 + run * 0.35 + 0.05 * Math.sin(t * 1.3), nk = joint(M[1], B0, 0, 0.035, 0.195, na, this.look * 0.5 + Math.sin(t * 0.7) * 0.12 * (1 - run)); joint(M[2], nk, 0, 0.165, 0.052, -na + 0.12 + sf * 0.75 + sit * 0.5 - tilt * 0 + 0.06 * Math.sin(t * 2.1), this.look * 0.6);
    joint(M[3], B0, 0, 0.045, -0.222, 0.35 - run * 0.5 - sit * 0.9, Math.sin(t * (9 + run * 4)) * (0.35 + 0.35 * sit) * (1 - sf * 0.6));
    for (let i = 0; i < 4; i++) {
      const L = LEG[i], p = (this.ph + (i === 0 || i === 3 ? 0 : 0.5)) % 1, amp = (0.055 + 0.075 * run) * sw, up = p < 0.45 ? Math.sin(p / 0.45 * Math.PI) * (0.035 + 0.03 * run) * sw : 0, z = p < 0.45 ? -amp + 2 * amp * (0.5 - 0.5 * Math.cos(p / 0.45 * Math.PI)) : amp - 2 * amp * (p - 0.45) / 0.55; let fy = -(STAND + bob) + up + 0.008, fz = z; const back = L[3] < 0;
      // foot in the frame of the ground, turned back into the frame of the tilted body
      const gx = L[2], gy = L[1]; let wy, wz; if (sit > 0.02 && back) { fz = fz * (1 - sit) + 0.1 * sit; } { const hy = gy * ct - gx * st, hz = gy * st + gx * ct; const Y = fy + sit * 0.045 - hy, Z = L[2] * (1 - sit * 0.12) + fz - hz; wy = Y * ct + Z * st; wz = -Y * st + Z * ct; }
      const d = clamp(Math.hypot(wy, wz), 0.05, A + B - 0.002), base = Math.atan2(-wz, -wy), k = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1)), kn = Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1)), dir = back ? -1 : 1, th = base + k * dir, sh = -(Math.PI - kn) * dir;
      const T = joint(M[4 + i * 2], B0, L[0], L[1], L[2], th, 0); joint(M[5 + i * 2], T, 0, -A, 0, sh, 0);
    }
    const far = c.lod > 2; for (let i = 0; i < 12; i++) { if (far && (i === 3 || i > 3 && i % 2)) continue; c.addFree(NAMES[i], M[i], this.c1, this.c2); }
    if (c.lod < 2) { c.bonePos('hand_l', HAND); const q = this.lead, nx = nk[12] + nk[4] * 0.08, ny = nk[13] + nk[5] * 0.08, nz = nk[14] + nk[6] * 0.08; let x = nx - HAND.x, y = ny - HAND.y + 0.06, z = nz - HAND.z; const l = Math.hypot(x, z) || 1; if (l < 3) { q[0] = z / l; q[1] = 0; q[2] = -x / l; q[4] = 0; q[5] = 1; q[6] = 0; q[8] = x; q[9] = y; q[10] = z; q[12] = HAND.x; q[13] = HAND.y - 0.06; q[14] = HAND.z; q[15] = 1; c.addFree('leash', q, 0x7a2a22, 0); } }
  }
  remove() { const c = this.npc.char; if (c) { c.attach = null; if (c.itemL === 'leash') c.itemL = null; } this.npc.dog = null; }
}
