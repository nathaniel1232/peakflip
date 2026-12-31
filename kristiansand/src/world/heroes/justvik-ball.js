// The football of Justvikbanen. Own physics: flight with drag and spin, bouncing and rolling on turf, posts, nets, walls, people and cars.
// Run into it to dribble, hold the attack key next to it and let go to shoot where the camera looks.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { limitShadow } from '../../render/shadows.js';
import { SURF } from '../heightfield.js';
import { HL, HW, GW, GH, D0, D1, PR } from './justvik-kit.js';

export const R = 0.11; const M = 0.43, DRAG = 0.0125, MAGNUS = 0.0062, GRAV = 9.81;
/** How ground takes a ball: bounce, rolling friction in m/s2. */
const FEEL = []; FEEL[SURF.TURF] = [0.6, 0.55]; FEEL[SURF.GRASS] = [0.42, 1.9]; FEEL[SURF.FOREST] = [0.3, 3.2]; FEEL[SURF.SAND] = [0.15, 6]; FEEL[SURF.GRAVEL] = [0.45, 1.5]; FEEL[SURF.WOOD] = [0.62, 0.35]; FEEL[SURF.WATER] = [0, 8]; const HARD = [0.7, 0.3];
let tex = null;
/** Twelve five-sided and twenty six-sided patches, worked out per pixel on an unrolled sphere. */
function skin() {
  if (tex) return tex; const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), im = c.createImageData(W, H), F = [], t = (1 + Math.sqrt(5)) / 2, V = []; for (const a of [-1, 1]) for (const b of [-t, t]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
  const nn = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); }; for (const v of V) F.push([...nn(v), 2.327, 1]); for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) { const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d(V[i], V[j]) < 2.1 && d(V[j], V[k]) < 2.1 && d(V[i], V[k]) < 2.1) F.push([...nn([0, 1, 2].map((q) => V[i][q] + V[j][q] + V[k][q])), 2.267, 0]); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const th = (y + 0.5) / H * Math.PI, ph = (x + 0.5) / W * 2 * Math.PI, dx = -Math.cos(ph) * Math.sin(th), dy = Math.cos(th), dz = Math.sin(ph) * Math.sin(th); let a = 1e9, b = 1e9, k = 0; for (const f of F) { const q = dx * f[0] + dy * f[1] + dz * f[2]; if (q <= 0) continue; const s = f[3] / q; if (s < a) { b = a; a = s; k = f[4]; } else if (s < b) b = s; } const e = Math.min(1, (b - a) / 0.045), g = (0.45 + 0.55 * e) * (0.97 + 0.03 * Math.sin(x * 1.7 + y * 2.3)), i = (y * W + x) * 4, col = k ? [16, 92, 48] : [240, 240, 234]; im.data[i] = col[0] * g; im.data[i + 1] = col[1] * g; im.data[i + 2] = col[2] * g; im.data[i + 3] = 255; }
  c.putImageData(im, 0, 0); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}
const Q = new THREE.Quaternion(), AX = new THREE.Vector3();
export class Ball {
  constructor(pitch) {
    this.p = pitch; const f = this.f = pitch.F; const g = new THREE.SphereGeometry(R, 28, 20); g.userData.shared = true; this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: skin(), roughness: 0.45 })); this.mesh.castShadow = this.mesh.receiveShadow = true; limitShadow(this.mesh, 1); this.mesh.name = 'jv-ball';
    this.x = this.y = this.z = this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; this.u = this.v = 0; this.asleep = true; this.in = 0; this.lost = 0; this.charge = -1; this.seen = 0; this.block = false; this.last = null; this.hits = 0; this.speed = 0; this.cool = 0;
    this._static = (c) => this._box(c); this._act = (a) => this._actor(a); this._wake = (a) => { if (a.vx || a.vz) this.near = true; }; this.place(6, 0); this._on();
  }
  _on() { if (this.it) return; const b = this; this.it = G.interact.add({ ref: this, r: 2.1, h: 1.6, key: 'use', label: 'Kick, or hold the attack key to shoot', prio: -1, when: (p) => b._offer(p), act: (p) => b.shoot(p, 0.28) }); }
  sleep() { if (this.it) { G.interact.remove(this.it); this.it = null; } this._cancel(); }
  /** Puts the ball down at a spot of the pitch, at rest. */
  place(u, v, y = 0) { this.x = this.f.wx(u, v); this.z = this.f.wz(u, v); this.y = this.f.y + 0.03 + R + y; this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; this.asleep = y === 0; this.in = 0; this.lost = 0; this._local(); this._show(); }
  _local() { const dx = this.x - this.f.x, dz = this.z - this.f.z, f = this.f; this.u = dx * f.c - dz * f.s; this.v = dx * f.s + dz * f.c; }
  _show() { this.mesh.position.set(this.u, this.y - this.f.y, this.v); }
  /** Impulse as a new speed: world direction, spin in rad/s round the upright axis. */
  kick(vx, vy, vz, spin = 0, back = 0) { this.vx = vx; this.vy = vy; this.vz = vz; const l = Math.hypot(vx, vz) || 1; this.wx = vz / l * -back + 0; this.wz = vx / l * back; this.wy = spin; this.asleep = false; this.cool = 0.25; this.by = G.time; }

  // ---- the player ------------------------------------------------------------------------------------------------------------------------
  /** Runs every frame while the player is close, before he acts himself: takes the attack key away so he does not throw a punch at the ball. */
  _offer(p) {
    const I = G.input; if (p !== G.player || p.mode !== 'foot' || !p.able || p.W?.gun || p.W?.thrown || p.lock) return false; this.seen = 2; if (I.blocked.has('attack') && !this.block) return true; if (I.hit.attack && I.enabled) this.charge = 0; if (this.charge >= 0) { if (I.held.attack) this.charge += G.dt; if (I.rel.attack || !I.held.attack) { const k = Math.min(1, Math.max(0, this.charge - 0.08) / 0.85); this.charge = -1; this.shoot(p, k); } }
    I.rel.attack = false; if (!this.block) { this.block = true; I.blocked.add('attack'); } return true;
  }
  _cancel() { if (this.block) { G.input.blocked.delete('attack'); this.block = false; } if (this.charge >= 0 || this.meter) { this.charge = -1; } if (this.meter) { this.meter = false; G.hud?.meter?.('jv-kick', null); } }
  /** The player shoots: k 0..1 = power. Aim comes from the camera. */
  shoot(p, k) {
    const yaw = G.cam?.viewYaw ?? p.yaw, up = -(G.cam?.viewPitch ?? 0); p.char?.play?.('kick', { fade: 0.06, speed: 1.35 }); if (p.foot) p.yaw = yaw; const go = () => { const d = Math.hypot(this.x - p.x, this.z - p.z); if (d > 2.4 || Math.abs(this.y - p.y) > 2) return; const s = 7.5 + 20 * k, el = Math.min(0.95, Math.max(0.03, 0.05 + 0.16 * k + (up > 0 ? up * 0.9 : up * 0.25))), cur = -(G.input.moveX || 0) * k * 34; const h = Math.cos(el) * s; this.kick(Math.sin(yaw) * h, Math.sin(el) * s, Math.cos(yaw) * h, cur, 14 * k); this.last = p; G.audio?.play?.('kick', { x: this.x, y: this.y, z: this.z, vol: 0.35 + 0.5 * k, rate: 0.9 + 0.2 * Math.random() }); this.onKick?.(p, k); }; if (G.after) G.after(0.1, go); else go();
  }

  // ---- every frame -----------------------------------------------------------------------------------------------------------------------------
  update(dt) {
    this._on(); if (this.seen > 0) this.seen--; if (this.seen === 0) this._cancel(); else if (this.block) { G.input.blocked.delete('attack'); this.block = false; } if (this.charge > 0.08) { this.meter = true; G.hud?.meter?.('jv-kick', { label: 'Power', value: Math.min(1, (this.charge - 0.08) / 0.85) }); } else if (this.meter) { this.meter = false; G.hud?.meter?.('jv-kick', null); }
    if (dt <= 0) return; if (this.cool > 0) this.cool -= dt; if (this.asleep) { this.near = false; G.physics.actorsNear(this.x, this.z, 0.6, this._wake); if (!this.near) return this._back(dt); this.asleep = false; }
    dt = Math.min(dt, 0.06); const sp = Math.hypot(this.vx, this.vy, this.vz), n = Math.min(16, Math.max(1, Math.ceil(dt * Math.max(130, sp * 14)))), h = dt / n; for (let i = 0; i < n; i++) this._step(h); G.physics.actorsNear(this.x, this.z, 0.5, this._act); this._local();
    const w = Math.hypot(this.wx, this.wy, this.wz); if (w > 0.01) { // the mesh lives in the frame of the pitch, so the axis is turned into it
      const f = this.f; AX.set((this.wx * f.c - this.wz * f.s) / w, this.wy / w, (this.wx * f.s + this.wz * f.c) / w); this.mesh.quaternion.premultiply(Q.setFromAxisAngle(AX, w * dt)); } this.speed = Math.hypot(this.vx, this.vy, this.vz); if (!(Math.abs(this.x) < 1e5)) this.place(0, 0); this._show(); this._back(dt);
  }
  /** A ball that has left comes back: thrown in by whoever stands there. */
  _back(dt) { if (this.p.contest?.on) return; const au = Math.abs(this.u), av = Math.abs(this.v), out = this.in ? this.speed < 1 : au > HL + 1.1 || av > HW + 3.2 || this.y < this.f.y - 0.6; if (!out) { this.lost = 0; return; } this.lost += dt; if (this.lost > (this.in ? 5 : au > 90 || av > 70 ? 3 : 9)) { if (this.in) this.place(this.in * (HL - 16.5), 0, 0.5); else this.place(Math.max(-HL + 3, Math.min(HL - 3, this.u)), Math.max(-HW + 3, Math.min(HW - 3, this.v)), 1.2); this.asleep = false; } }

  _step(h) {
    const sp = Math.hypot(this.vx, this.vy, this.vz), d = DRAG * sp * h; this.vy -= GRAV * h; const mx = (this.wy * this.vz - this.wz * this.vy) * MAGNUS * h, my = (this.wz * this.vx - this.wx * this.vz) * MAGNUS * h, mz = (this.wx * this.vy - this.wy * this.vx) * MAGNUS * h; this.vx += mx - this.vx * d; this.vy += my - this.vy * d; this.vz += mz - this.vz * d; const wd = 1 - 0.35 * h; this.wx *= wd; this.wy *= wd; this.wz *= wd;
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h; const g = this._g || (this._g = {}); G.world.groundAt(this.x, this.z, this.y - R, 0.25, g); const pen = (g.y - (this.y - R)) * g.ny;
    if (pen > 0) { const f = FEEL[g.surface] || HARD; this.y += pen; this._solve(g.nx, g.ny, g.nz, f[0], 0.5, 0.35); const v = Math.hypot(this.vx, this.vy, this.vz); if (v > 1e-4) { const k = Math.max(0, 1 - (f[1] + 0.035 * v) * h / v); this.vx *= k; this.vz *= k; if (Math.abs(this.vy) < 0.4) this.vy *= k; } this.wy *= 1 - 1.6 * h; if (v < 0.07 && g.ny > 0.995) { this.asleep = true; this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; } }
    G.physics.near(this.x, this.z, 0.4, this._static); this._goals();
  }
  /** Bounce and spin on a surface with normal n. */
  _solve(nx, ny, nz, e, mu, min = 0.5) {
    const vn = this.vx * nx + this.vy * ny + this.vz * nz; if (vn >= 0) return 0; const j = -(1 + (vn < -min ? e : 0)) * vn; this.vx += nx * j; this.vy += ny * j; this.vz += nz * j;
    const rx = -nx * R, ry = -ny * R, rz = -nz * R; let sx = this.vx + this.wy * rz - this.wz * ry, sy = this.vy + this.wz * rx - this.wx * rz, sz = this.vz + this.wx * ry - this.wy * rx; const sn = sx * nx + sy * ny + sz * nz; sx -= sn * nx; sy -= sn * ny; sz -= sn * nz; const s = Math.hypot(sx, sy, sz); if (s > 1e-5) { const t = Math.min(mu * j, s * 0.4) / s, ix = -sx * t, iy = -sy * t, iz = -sz * t, k = 1.5 / (R * R); this.vx += ix; this.vy += iy; this.vz += iz; this.wx += (ry * iz - rz * iy) * k; this.wy += (rz * ix - rx * iz) * k; this.wz += (rx * iy - ry * ix) * k; } return -vn;
  }
  _sound(v, name = 'thud') { if (v > 1.5 && !(this.quiet > G.time)) { this.quiet = G.time + 0.08; G.audio?.play?.(name, { x: this.x, y: this.y, z: this.z, vol: Math.min(0.9, v * 0.045), rate: name === 'thud' ? 1.5 : 1 }); } }
  _box(c) {
    if (c.data === 'big') return; const dy = this.y - c.y; if (Math.abs(dy) > c.hy + R) return; const dx = this.x - c.x, dz = this.z - c.z; let nx, ny, nz, d; if (c.type === 'cyl') { const l = Math.hypot(dx, dz) || 1e-4; if (l > c.r + R) return; if (Math.abs(dy) <= c.hy) { d = c.r + R - l; nx = dx / l; ny = 0; nz = dz / l; } else { const q = Math.max(0, l - c.r), ey = Math.abs(dy) - c.hy, m = Math.hypot(q, ey); if (m >= R) return; d = R - m; ny = ey / (m || 1) * Math.sign(dy); nx = dx / l * q / (m || 1); nz = dz / l * q / (m || 1); } }
    else { const a = dx * c.c - dz * c.s, b = dx * c.s + dz * c.c, qa = Math.max(-c.hx, Math.min(c.hx, a)), qy = Math.max(-c.hy, Math.min(c.hy, dy)), qb = Math.max(-c.hz, Math.min(c.hz, b)); let ea = a - qa, ey = dy - qy, eb = b - qb; const m = Math.hypot(ea, ey, eb); if (m >= R) return; if (m > 1e-5) { ea /= m; ey /= m; eb /= m; d = R - m; } else { const pa = c.hx - Math.abs(a), py = c.hy - Math.abs(dy), pb = c.hz - Math.abs(b); ea = ey = eb = 0; if (pa <= py && pa <= pb) { ea = -Math.sign(this.vx * c.c - this.vz * c.s) || 1; if (pa > 0.2) ea = Math.sign(a) || 1; d = (ea === Math.sign(a) ? pa : 2 * c.hx - pa) + R; } else if (pb <= py) { eb = -Math.sign(this.vx * c.s + this.vz * c.c) || 1; if (pb > 0.2) eb = Math.sign(b) || 1; d = (eb === Math.sign(b) ? pb : 2 * c.hz - pb) + R; } else { ey = Math.sign(dy) || 1; d = py + R; } } nx = ea * c.c + eb * c.s; ny = ey; nz = -ea * c.s + eb * c.c; }
    this.x += nx * d; this.y += ny * d; this.z += nz * d; const net = c.tag === 'net', v = this._solve(nx, ny, nz, net ? 0.12 : c.tag === 'goalpost' ? 0.62 : c.tag === 'rail' ? 0.45 : c.tag === 'tree' ? 0.4 : 0.66, 0.35); if (net && v > 0.3) { this.vx *= 0.7; this.vy *= 0.75; this.vz *= 0.7; } this._sound(v, c.tag === 'goalpost' ? 'thud' : 'thud'); if (v > 2) this.onHit?.(c, v);
  }
  _goals() { // posts, bar and the net of the big goals, in the frame of the pitch
    const f = this.f, dx = this.x - f.x, dz = this.z - f.z; let u = dx * f.c - dz * f.s, v = dx * f.s + dz * f.c; const s = Math.sign(u), U = Math.abs(u) - HL, y = this.y - f.y; if (U < -0.5 || U > D1 + 0.8 || Math.abs(v) > GW + 0.8 || y > GH + 0.6) { if (this.in && U < -0.5) this.in = 0; return; }
    // work with x' = out of the pitch, z' = along the goal line
    let vu = (this.vx * f.c - this.vz * f.s) * s, vv = this.vx * f.s + this.vz * f.c, X = U, Y = y, Z = v, ch = false; const hit = (nx, ny, nz, d, e, damp) => { X += nx * d; Y += ny * d; Z += nz * d; const vn = vu * nx + this.vy * ny + vv * nz; if (vn < 0) { const j = -(1 + e) * vn; vu += nx * j; this.vy += ny * j; vv += nz * j; if (damp && vn < -0.5) { vu *= damp; this.vy *= damp; vv *= damp; } } ch = true; return -vn; };
    const post = (ax, ay, az) => { const l = Math.hypot(ax, ay, az), d = PR + R - l; if (d <= 0 || l < 1e-5) return; const w = hit(ax / l, ay / l, az / l, d, 0.62, 0); if (w > 0) { this._sound(w * 1.6); if (w > 1.5) this.post = G.time; } }; if (Y < GH + PR) for (const q of [-1, 1]) post(X - PR, 0, Z - q * (GW + PR)); if (Math.abs(Z) < GW + PR) post(X - PR, Y - GH - PR, 0);
    const back = (yy) => D1 + (D0 - D1) * Math.min(1, Math.max(0, yy / GH)), k = 1 / Math.hypot(1, (D1 - D0) / GH), lim = GW + PR;
    if (!this.in && X > R && X < back(Y) && Math.abs(Z) < GW && Y < GH && this.U < R + 0.02) { this.in = s; this.p.goal(s); }
    if (this.in) { // the net holds it from inside: soft, and it gives way
      const e = (X - back(Y)) * k + R; if (e > 0) { const n = this.p.nets?.find((q) => q.side === s); if (vu > 0.5) n?.push(Z, Y, Math.min(0.55, 0.06 + vu * 0.028), vu); const w = hit(-k, -(D1 - D0) / GH * k, 0, e, 0.08, 0.55); this._sound(w * 0.5); } if (Math.abs(Z) > lim - R && X > 0.1) hit(0, 0, -Math.sign(Z), Math.abs(Z) - lim + R, 0.1, 0.6); if (Y > GH - R && X > 0.1 && X < D0 + 0.2) hit(0, -1, 0, Y - GH + R, 0.1, 0.6); if (X < -R) this.in = 0;
    } else if (X > 0.12 && Math.abs(Z) < lim + R && Y < GH + R) { // from behind or from the side it cannot get in
      const a = back(Y) - X, inside = a * k > -R; if (inside) { const pb = a * k + R, ps = lim + R - Math.abs(Z), pt = X < D0 ? GH + R - Y : 9; if (pb < ps && pb < pt) hit(k, (D1 - D0) / GH * k, 0, pb, 0.12, 0.6); else if (ps < pt) hit(0, 0, Math.sign(Z) || 1, ps, 0.12, 0.6); else hit(0, 1, 0, pt, 0.12, 0.6); } }
    this.U = X; if (!ch) return; u = (X + HL) * s; v = Z; this.x = f.x + u * f.c + v * f.s; this.z = f.z - u * f.s + v * f.c; this.y = f.y + Y; const wu = vu * s; this.vx = wu * f.c + vv * f.s; this.vz = -wu * f.s + vv * f.c;
  }
  _actor(a) {
    if (this.cool > 0 && a.ref === this.last) return; const lo = this.y - R; if (lo > a.y + a.h || this.y + R < a.y) return; let nx = this.x - a.x, nz = this.z - a.z, d; const avx = a.vx || 0, avz = a.vz || 0;
    if (a.box) { const c = Math.cos(a.rot), s = Math.sin(a.rot), p = nx * c - nz * s, q = nx * s + nz * c, qp = Math.max(-a.hx, Math.min(a.hx, p)), qq = Math.max(-a.hz, Math.min(a.hz, q)); let ep = p - qp, eq = q - qq; const m = Math.hypot(ep, eq); if (m >= R) return; if (m > 1e-4) { ep /= m; eq /= m; d = R - m; } else { ep = Math.abs(p) / a.hx > Math.abs(q) / a.hz ? Math.sign(p) : 0; eq = ep ? 0 : Math.sign(q) || 1; d = R + (ep ? a.hx - Math.abs(p) : a.hz - Math.abs(q)); } nx = ep * c + eq * s; nz = -ep * s + eq * c; }
    else { const m = Math.hypot(nx, nz) || 1e-4, r = Math.min(a.r, 0.3) + R; if (m >= r) return; nx /= m; nz /= m; d = r - m; }
    this.x += nx * d; this.z += nz * d; const rx = this.vx - avx, rz = this.vz - avz, vn = rx * nx + rz * nz; if (vn >= 0 && !(avx || avz)) return; const foot = !a.box && this.y < a.y + 0.75, sp = Math.hypot(avx, avz);
    if (foot && sp > 0.8 && vn < 0.5) { // dribbling: the foot sends it a little ahead, mostly where the runner is going
      const k = Math.min(1.35, 1.12 + 0.04 * sp) * sp + 0.35, ux = avx / sp * 0.8 + nx * 0.2, uz = avz / sp * 0.8 + nz * 0.2, l = Math.hypot(ux, uz) || 1; this.vx = ux / l * k; this.vz = uz / l * k; this.vy = Math.max(this.vy, 0.1 + sp * 0.06); this.wx = this.vz / R; this.wz = -this.vx / R; this.last = a.ref; this.asleep = false; this._sound(1.6 + sp * 0.4, 'kick'); return; }
    if (vn < 0) { const e = a.box ? 0.5 : foot ? 0.25 : 0.35, j = -(1 + e) * vn; this.vx += nx * j; this.vz += nz * j; if (a.box) this.vy += Math.min(4, -vn * 0.25); this.asleep = false; this._sound(-vn); if (a.ref) this.last = a.ref; if (-vn > 9 && !a.box && a.ref?.role && a.ref !== G.player) a.ref.say?.(Math.random() < 0.5 ? 'Oi! Ball!' : 'Nice pass.', 1.6); }
  }
}
void M;
