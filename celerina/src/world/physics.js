// Static collision world, loose rigid props, actor lookup and ray casts. No engine, tuned for one mountain.
import { WORLD } from './layout.js';
import { clamp } from '../core/math.js';

const CELL = 12, GN = Math.ceil(WORLD.size / CELL), H = WORLD.half, key = (i, j) => j * GN + i;
let ids = 1;

export class Physics {
  constructor(world) { this.world = world; this.grid = new Map(); this.big = []; this.bodies = []; this.actors = new Map(); this.actorGrid = new Map(); this._stamp = 0; this.trees = null; }

  // ---- statics ---------------------------------------------------------------------------------------------------
  _put(c, x0, z0, x1, z1) { c.id = ids++; c._s = 0; const cells = c._cells = []; for (let j = Math.floor((z0 + H) / CELL); j <= Math.floor((z1 + H) / CELL); j++) for (let i = Math.floor((x0 + H) / CELL); i <= Math.floor((x1 + H) / CELL); i++) { const k = key(i, j); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c); cells.push(k); } return c; }
  /**
   * Oriented box. x, y, z = centre, hx hy hz = half sizes, rot = yaw as in layout.js.
   * opts: tag ('wall','roof','prop','car',...), data, thin (ignored by the camera), oneWay, breakable
   */
  addBox({ x, y, z, rot = 0, hx, hy, hz, tag = 'wall', data = null, thin = false }) { const c = Math.cos(rot), s = Math.sin(rot), ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c); return this._put({ type: 'box', x, y, z, c, s, rot, hx, hy, hz, tag, data, thin }, x - ex, z - ez, x + ex, z + ez); }
  /** Upright cylinder: lamp posts, pylons, trunks. */
  addCylinder({ x, z, y0, y1, r, tag = 'pole', data = null, thin = false }) { return this._put({ type: 'cyl', x, z, y: (y0 + y1) / 2, hy: (y1 - y0) / 2, r, tag, data, thin }, x - r, z - r, x + r, z + r); }
  remove(c) { for (const k of c._cells) { const a = this.grid.get(k); if (a) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } } c._cells.length = 0; }
  /** Calls cb(collider) once for every static collider near a point. Includes trees when a forest is registered. */
  near(x, z, r, cb) {
    const st = ++this._stamp; for (let j = Math.floor((z - r + H) / CELL); j <= Math.floor((z + r + H) / CELL); j++) for (let i = Math.floor((x - r + H) / CELL); i <= Math.floor((x + r + H) / CELL); i++) { const a = this.grid.get(key(i, j)); if (a) for (const c of a) if (c._s !== st) { c._s = st; cb(c); } }
    if (this.trees) this.trees.near(x, z, r, cb); // forest supplies {type:'cyl', x, z, y, hy, r, tag:'tree'}
  }

  /**
   * Push a vertical capsule out of the statics. p = {x,y,z} feet, changed in place. step: obstacles lower than this are ignored.
   * Returns the deepest contact { nx, nz, depth, c } (shared object) or null.
   */
  capsule(p, r, h, step = 0.35) {
    let best = null; const o = this._cc || (this._cc = { nx: 0, nz: 0, depth: 0, c: null });
    for (let it = 0; it < 3; it++) { let moved = false; this.near(p.x, p.z, r + 0.5, (c) => {
      const lo = c.y - c.hy, hi = c.y + c.hy; if (p.y + h < lo || p.y + step > hi) return; let nx, nz, d;
      if (c.type === 'cyl') { const dx = p.x - c.x, dz = p.z - c.z, l = Math.sqrt(dx * dx + dz * dz); d = r + c.r - l; if (d <= 0) return; nx = l > 1e-5 ? dx / l : 1; nz = l > 1e-5 ? dz / l : 0; }
      else { const dx = p.x - c.x, dz = p.z - c.z, u = dx * c.c - dz * c.s, v = dx * c.s + dz * c.c, qu = clamp(u, -c.hx, c.hx), qv = clamp(v, -c.hz, c.hz); let a = u - qu, b = v - qv, l = Math.sqrt(a * a + b * b); if (l > 1e-6) { d = r - l; if (d <= 0) return; a /= l; b /= l; } else { const pu = c.hx - Math.abs(u), pv = c.hz - Math.abs(v); if (pu < pv) { a = Math.sign(u) || 1; b = 0; d = pu + r; } else { a = 0; b = Math.sign(v) || 1; d = pv + r; } } nx = a * c.c + b * c.s; nz = -a * c.s + b * c.c; }
      p.x += nx * d; p.z += nz * d; moved = true; if (!best || d > o.depth) { best = o; o.nx = nx; o.nz = nz; o.depth = d; o.c = c; }
    }); if (!moved) break; } return best;
  }

  /**
   * Ray against statics, terrain, actors and loose bodies. Direction must be normalised.
   * opts: { max, terrain=true, actors=false, bodies=false, camera=false (skips thin things), ignore: actor|collider|Set }
   * Returns { t, x, y, z, nx, ny, nz, kind: 'terrain'|'static'|'actor'|'body', ref } or null.
   */
  raycast(ox, oy, oz, dx, dy, dz, { max = 200, terrain = true, actors = false, bodies = false, camera = false, ignore = null } = {}) {
    let best = max, kind = null, ref = null, nx = 0, ny = 1, nz = 0; const skip = (o) => ignore && (ignore === o || (ignore.has && ignore.has(o)));
    const box = (c, x, y, z, co, si, hx, hy, hz) => { const px = ox - x, py = oy - y, pz = oz - z, u = px * co - pz * si, w = px * si + pz * co, du = dx * co - dz * si, dw = dx * si + dz * co; let t0 = 0, t1 = best, ax = -1, sg = 0; for (const [p, d, h, a] of [[u, du, hx, 0], [py, dy, hy, 1], [w, dw, hz, 2]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return; continue; } let a0 = (-h - p) / d, a1 = (h - p) / d, s = -1; if (a0 > a1) { const q = a0; a0 = a1; a1 = q; s = 1; } if (a0 > t0) { t0 = a0; ax = a; sg = s; } if (a1 < t1) t1 = a1; if (t0 > t1) return; } if (ax < 0 || t0 >= best) return; best = t0; ref = c; const a = ax === 0 ? sg : 0, b = ax === 2 ? sg : 0; nx = a * co + b * si; ny = ax === 1 ? sg : 0; nz = -a * si + b * co; return true; };
    const cyl = (c, x, z, y0, y1, r) => { const px = ox - x, pz = oz - z, a = dx * dx + dz * dz, b = px * dx + pz * dz, q = px * px + pz * pz - r * r; if (a < 1e-9) return; const D = b * b - a * q; if (D < 0) return; const t = (-b - Math.sqrt(D)) / a; if (t < 0 || t >= best) return; const y = oy + dy * t; if (y < y0 || y > y1) return; best = t; ref = c; nx = (px + dx * t) / r; ny = 0; nz = (pz + dz * t) / r; return true; };
    // walk the grid in cell sized steps
    const st = ++this._stamp, hl = Math.hypot(dx, dz), steps = Math.ceil(max * hl / (CELL * 0.5)) + 1, seen = new Set(); for (let i = 0; i <= steps; i++) { const t = hl > 1e-6 ? i * CELL * 0.5 / hl : 0; if (t > best + CELL / Math.max(hl, 1e-3)) break; const ci = Math.floor((ox + dx * t + H) / CELL), cj = Math.floor((oz + dz * t + H) / CELL); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = key(ci + a, cj + b); if (seen.has(k)) continue; seen.add(k); const L = this.grid.get(k); if (L) for (const c of L) { if (c._s === st) continue; c._s = st; if ((camera && c.thin) || skip(c)) continue; if (c.type === 'box' ? box(c, c.x, c.y, c.z, c.c, c.s, c.hx, c.hy, c.hz) : cyl(c, c.x, c.z, c.y - c.hy, c.y + c.hy, c.r)) kind = 'static'; } if (this.trees && !camera) this.trees.near(ci * CELL - H + CELL / 2 + a * CELL, cj * CELL - H + CELL / 2 + b * CELL, CELL * 0.75, (c) => { if (cyl(c, c.x, c.z, c.y - c.hy, c.y + c.hy, c.r)) kind = 'static'; }); } if (hl < 1e-6) break; }
    if (actors) for (const a of this.actors.values()) { if (skip(a) || skip(a.ref)) continue; if (Math.abs(a.x - ox) > best + a.r || Math.abs(a.z - oz) > best + a.r) continue; if (a.box ? box(a, a.x, a.y + a.h / 2, a.z, Math.cos(a.rot), Math.sin(a.rot), a.hx, a.h / 2, a.hz) : cyl(a, a.x, a.z, a.y, a.y + a.h, a.r)) kind = 'actor'; }
    if (bodies) for (const b of this.bodies) { if (skip(b)) continue; const px = b.x - ox, py = b.y - oy, pz = b.z - oz, m = px * dx + py * dy + pz * dz; if (m < 0 || m > best) continue; const d2 = px * px + py * py + pz * pz - m * m, r = b.radius; if (d2 > r * r) continue; best = Math.max(0, m - Math.sqrt(r * r - d2)); kind = 'body'; ref = b; nx = -dx; ny = -dy; nz = -dz; }
    if (terrain) { const t = this.world.rayTerrain(ox, oy, oz, dx, dy, dz, best); if (t >= 0 && t < best) { best = t; kind = 'terrain'; ref = null; const n = this.world.normalAt(ox + dx * t, oz + dz * t, {}); nx = n.nx; ny = n.ny; nz = n.nz; } }
    return kind ? { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, nx, ny, nz, kind, ref } : null;
  }
  /** True when nothing solid is between two points. */
  clearLine(ax, ay, az, bx, by, bz, ignore = null) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); return l < 0.05 || !this.raycast(ax, ay, az, dx / l, dy / l, dz / l, { max: l - 0.05, ignore }); }

  // ---- actors: characters and vehicles report where they are ---------------------------------------------------------
  /** a = { id, ref, type: 'char'|'vehicle', x, y, z, r, h, vx, vz } and for vehicles box:true, rot, hx, hz. Call every frame it moves. */
  setActor(a) { this.actors.set(a.id, a); const k = key(Math.floor((a.x + H) / CELL), Math.floor((a.z + H) / CELL)); if (a._k === k) return; if (a._k !== undefined) this.actorGrid.get(a._k)?.delete(a); let s = this.actorGrid.get(k); if (!s) this.actorGrid.set(k, s = new Set()); s.add(a); a._k = k; }
  dropActor(a) { this.actors.delete(a.id); if (a._k !== undefined) this.actorGrid.get(a._k)?.delete(a); a._k = undefined; }
  actorsNear(x, z, r, cb) { const R = r + 6; for (let j = Math.floor((z - R + H) / CELL); j <= Math.floor((z + R + H) / CELL); j++) for (let i = Math.floor((x - R + H) / CELL); i <= Math.floor((x + R + H) / CELL); i++) { const s = this.actorGrid.get(key(i, j)); if (s) for (const a of s) { const d = Math.hypot(a.x - x, a.z - z) - a.r; if (d <= r) cb(a, d); } } }

  // ---- loose props -------------------------------------------------------------------------------------------------
  /**
   * Small dynamic box: signs, chairs, bottles, crates, lost skis. mesh gets position and quaternion every step.
   * opts: { mesh, x, y, z, hx, hy, hz, mass, vx, vy, vz, wx, wy, wz, bounce=.25, friction=.55, life=Infinity, onHit(speed), quat }
   */
  addBody(o) { const b = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, hx: 0.2, hy: 0.2, hz: 0.2, mass: 5, bounce: 0.25, friction: 0.55, life: Infinity, asleep: false, still: 0, ...o }; b.q = o.quat ? [...o.quat] : [0, 0, 0, 1]; b.radius = Math.hypot(b.hx, b.hy, b.hz); const m = b.mass / 3; b.ix = 1 / (m * (b.hy ** 2 + b.hz ** 2)); b.iy = 1 / (m * (b.hx ** 2 + b.hz ** 2)); b.iz = 1 / (m * (b.hx ** 2 + b.hy ** 2)); this.bodies.push(b); return b; }
  removeBody(b) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
  wake(x, z, r, fx = 0, fy = 0, fz = 0) { for (const b of this.bodies) if (Math.hypot(b.x - x, b.z - z) < r + b.radius) { b.asleep = false; b.still = 0; b.vx += fx; b.vy += fy; b.vz += fz; } }

  step(dt) {
    if (dt <= 0) return; const n = clamp(Math.ceil(dt / 0.0085), 1, 4), h = dt / n; for (let i = this.bodies.length - 1; i >= 0; i--) { const b = this.bodies[i]; b.life -= dt; if (b.life <= 0 || b.y < -120) { this.bodies.splice(i, 1); b.onEnd?.(b); continue; } if (b.asleep) continue; for (let k = 0; k < n; k++) this._body(b, h); this._stuck(b, dt); if (b.mesh) { b.mesh.position.set(b.x, b.y, b.z); b.mesh.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]); } }
  }
  /** Something that trembles on one spot, squeezed between a wall and the ground, comes to rest. */
  _stuck(b, dt) { b.wait = (b.wait || 0) + dt; if (b.wait < 0.8) return; b.wait = 0; const d = b.ax === undefined ? 1 : Math.hypot(b.x - b.ax, b.y - b.ay, b.z - b.az); b.ax = b.x; b.ay = b.y; b.az = b.z; if (d < 0.06 && b.touch) { b.asleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } }
  _body(b, h) {
    b.vy -= 9.81 * h; const dr = 1 - 0.12 * h; b.vx *= dr; b.vz *= dr; b.wx *= 1 - 0.5 * h; b.wy *= 1 - 0.5 * h; b.wz *= 1 - 0.5 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    { const q = b.q, wx = b.wx * h * 0.5, wy = b.wy * h * 0.5, wz = b.wz * h * 0.5, [x, y, z, w] = q; q[0] = x + wx * w + wy * z - wz * y; q[1] = y + wy * w + wz * x - wx * z; q[2] = z + wz * w + wx * y - wy * x; q[3] = w - wx * x - wy * y - wz * z; const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; }
    const [x, y, z, w] = b.q, m = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
    let touch = 0, hit = 0; const g = this._g || (this._g = {}); this.world.groundAt(b.x, b.z, b.y, 0.3, g); const gy = g.y, gx = g.nx, gn = g.ny, gz = g.nz;
    const solve = (rx, ry, rz, nx, ny, nz, depth) => { // impulse at offset r along normal n
      const vx = b.vx + b.wy * rz - b.wz * ry, vy = b.vy + b.wz * rx - b.wx * rz, vz = b.vz + b.wx * ry - b.wy * rx, vn = vx * nx + vy * ny + vz * nz; b.x += nx * depth * 0.35; b.y += ny * depth * 0.35; b.z += nz * depth * 0.35; touch++; if (vn >= 0) return; hit = Math.max(hit, -vn);
      const ax = ry * nz - rz * ny, ay = rz * nx - rx * nz, az = rx * ny - ry * nx, K = 1 / b.mass + ax * ax * b.ix + ay * ay * b.iy + az * az * b.iz, j = -(1 + (vn < -1 ? b.bounce : 0)) * vn / K; let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const tl = Math.hypot(tx, ty, tz); let jt = 0; if (tl > 1e-4) { tx /= tl; ty /= tl; tz /= tl; const bx = ry * tz - rz * ty, by = rz * tx - rx * tz, bz = rx * ty - ry * tx, Kt = 1 / b.mass + bx * bx * b.ix + by * by * b.iy + bz * bz * b.iz; jt = -Math.min(tl / Kt, b.friction * j); }
      const px = nx * j + tx * jt, py = ny * j + ty * jt, pz = nz * j + tz * jt; b.vx += px / b.mass; b.vy += py / b.mass; b.vz += pz / b.mass; b.wx += (ry * pz - rz * py) * b.ix; b.wy += (rz * px - rx * pz) * b.iy; b.wz += (rx * py - ry * px) * b.iz; };
    for (let c = 0; c < 8; c++) { const lx = c & 1 ? b.hx : -b.hx, ly = c & 2 ? b.hy : -b.hy, lz = c & 4 ? b.hz : -b.hz, rx = m[0] * lx + m[1] * ly + m[2] * lz, ry = m[3] * lx + m[4] * ly + m[5] * lz, rz = m[6] * lx + m[7] * ly + m[8] * lz, d = (gy - (b.y + ry)) * gn - (rx * gx + rz * gz); if (d > 0) solve(rx, ry, rz, gx, gn, gz, d); }
    this.near(b.x, b.z, b.radius, (c) => { if (b.y - b.radius > c.y + c.hy || b.y + b.radius < c.y - c.hy) return; const dx = b.x - c.x, dz = b.z - c.z, R = Math.min(b.hx, b.hz, b.hy) + b.radius * 0.25; if (c.type === 'cyl') { const l = Math.hypot(dx, dz) || 1, d = c.r + R - l; if (d > 0) solve(-dx / l * R, 0, -dz / l * R, dx / l, 0, dz / l, d); return; } const u = dx * c.c - dz * c.s, v = dx * c.s + dz * c.c, ex = c.hx + R - Math.abs(u), ey = c.hy + R - Math.abs(b.y - c.y), ez = c.hz + R - Math.abs(v); if (ex <= 0 || ey <= 0 || ez <= 0) return; if (ey < ex && ey < ez) { const s = Math.sign(b.y - c.y); solve(0, -s * R, 0, 0, s, 0, ey); } else if (ex < ez) { const s = Math.sign(u); solve(-s * c.c * R, 0, s * c.s * R, s * c.c, 0, -s * c.s, ex); } else { const s = Math.sign(v); solve(-s * c.s * R, 0, -s * c.c * R, s * c.s, 0, s * c.c, ez); } });
    b.quiet = Math.max(0, (b.quiet || 0) - h); b.touch = touch; if (hit > 1.2 && !b.quiet) { b.quiet = 0.08; b.onHit?.(hit, b); } if (touch && b.vx * b.vx + b.vy * b.vy + b.vz * b.vz < 0.05 && b.wx * b.wx + b.wy * b.wy + b.wz * b.wz < 0.2) { b.still += h; if (b.still > 0.7) { b.asleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } } else b.still = 0;
  }
}
