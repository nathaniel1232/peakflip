// Kristiansand katedralskole Gimle (KKG), Jegersbergveien 1, with its grounds and Gimlehallen. G.kkg.
//   G.kkg.has(x, z)   true on the school grounds: a safe zone, weapons are put away there
//   G.kkg.spots       { main, south, north, canteen, tribune, library, service, aud, class, hall, bikes, flag } as { x, y, z, rot }
//   G.kkg.toWorld(u, v), toLocal(x, z), room(id), roomAt(x, y, z)     the plan is in kkg-plan.js
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { Hero, free } from './hero.js';
import { limitShadow } from '../../render/shadows.js';
import * as P from './kkg-plan.js';
import { materials, lightNow, solidMesh } from './kkg-mat.js';
import { shells, buildRoom, buildCut, buildStair, buildTribune, buildRails } from './kkg-build.js';
import { buildOutside } from './kkg-out.js';
import { addSolids, dropSolids } from './kkg-solid.js';
import { shapePack, fitTile } from './kkg-ground.js';
import { art, finishArt, lightMap, slicer } from './kkg-share.js';
import { Furniture } from './kkg-fit.js';
import { Yard } from './kkg-yard.js';
import { SportsHall } from './kkg-hall.js';
import { Doors } from './kkg-doors.js';
import { Life } from './kkg-life.js';

const { toLocal, toWorld, Y1, ROT, ORG } = P;
/** Distance from a point of the school frame to the house, 0 inside. */
const rectD = (u, v, a, b, c, d) => Math.hypot(Math.max(a - u, 0, u - c), Math.max(b - v, 0, v - d)), houseD = (u, v) => Math.min(rectD(u, v, P.LINES.W0, P.LINES.NV, P.LINES.WX, 0), rectD(u, v, P.LINES.WX, P.LINES.KV, 0, 0), rectD(u, v, P.LINES.NU, P.LINES.NN, 0, 0));
const ZONES = { C: [P.LINES.WX, P.LINES.KV, 0, 0, -0.5, 7.5], 'W-1': [P.LINES.W0, -22.4, P.LINES.WX, 0, -3.4, -0.4], W0: [P.LINES.W0, P.LINES.NV, P.LINES.WX, 0, 0, 3.5], W1: [P.LINES.W0, P.LINES.NV, P.LINES.WX, 0, 3.6, 7], 'N-1': [P.LINES.NU, P.LINES.NN, 0, P.LINES.NX, -3.4, -0.4], N0: [P.LINES.NU, P.LINES.NN, 0, P.LINES.NX, 0, 3.5], N1: [P.LINES.NU, P.LINES.NN, 0, P.LINES.NX, 3.6, 7] };

class School extends Hero {
  constructor(kkg) { super('kkg', ORG[0], ORG[1], { see: 1700, touch: 230, enter: 85 }); this.kkg = kkg; this.group.position.set(ORG[0], Y1, ORG[1]); this.group.rotation.y = ROT; this.group.updateMatrixWorld(true); this.zones = {}; this.panes = {}; this.cam = { u: 0, v: 0, y: 0, in: false, zone: null, L: 0, room: null }; this.t = 0; }
  update(dt, x, z) { const [u, v] = toLocal(x, z), d = houseD(u, v); this.x = x + d; this.z = z; super.update(dt, x, z); } // the distance to the walls counts, not the one to a middle
  outside() {
    const { S, trim, panes } = buildOutside(), g = new THREE.Group(), w = G.houses.mesh(S.done(), 3); w.name = 'kkg walls'; const t = G.houses.mesh(trim.done(), 1); t.name = 'kkg trim'; this.trim = t; g.add(w, t);
    this.panes = {}; for (const [k, s] of panes) { const m = G.houses.mesh(s.done(), 1); m.castShadow = false; m.name = 'kkg panes ' + k; m.userData.k = k; this.panes[k] = m; g.add(m); } return g;
  }
  solid(on) { if (on) this.sol = addSolids(); else { dropSolids(this.sol); this.sol = null; } }
  async inside() {
    const pause = slicer(4), M = materials(), A = await art(pause); await pause(); const G1 = shells(), S1 = shells(), t0 = performance.now(), t = this.kkg.times; 
    for (const r of P.rooms) { buildRoom(S1.of(r), r, A); await pause(); } for (const c of P.cuts) { if (c.k === 'void') continue; const o = this._owner(c); buildCut(S1.of(o), G1.of(o), c, A); await pause(); }
    P.stairs.forEach((s) => { const L = s.levels; for (let i = 0; i < L.length - 1; i++) buildStair(S1.of(P.roomAt(s.u, s.v, P.floorY(L[i]) + 1)), s, i); }); buildTribune(S1.of(P.byId.kkg)); buildRails(S1.of(P.byId.kkg), G1.of(P.byId.kkg)); await pause();
    this.fit = new Furniture(M, A); await this.fit.plan(S1, G1, pause); this.doors = new Doors(M); await pause(); finishArt(A); await pause(); await lightMap(this.kkg.hall.lightBoxes(), pause); await pause();
    const g = new THREE.Group(); this.zones = {}; for (const [k, s] of S1.m) { const z = this.zones[k] = new THREE.Group(), m = solidMesh(s.done()); m.name = 'kkg ' + k; limitShadow(m, 1); z.add(m); const gl = G1.m.get(k); if (gl?.n) { const q = solidMesh(gl.done(), M.glass); q.castShadow = false; q.renderOrder = 3; q.name = 'kkg glass ' + k; z.add(q); } z.visible = false; g.add(z); await pause(); }
    g.add(this.fit.group, this.doors.group); this.life = new Life(this); this.kkg.rooms(true); t.inside = performance.now() - t0; return g;
  }
  /** The room that draws what lies in a hole of a wall: the one on the inner side, or the one the door leads to. */
  _owner(c) { if (c.room) return P.byId[c.room]; const m = (c.a + c.b) / 2, y = Math.max(c.y0, -3.3) + 1, q = (p) => (c.ax === 'u' ? P.roomAt(p, m, y) : P.roomAt(m, p, y)); return q(c.p0 - 0.25) || q(c.p1 + 0.25) || P.byId.kkg; }
  closed() { this.kkg.rooms(false); this.life?.free(); this.fit?.free(); this.doors?.free(); this.fit = this.doors = this.life = null; this.zones = {}; for (const k in this.panes) this.panes[k].visible = true; }
  /** Which parts can be seen from where the camera stands. */
  look(dt) {
    const c = G.camera.position, k = this.cam, [u, v] = toLocal(c.x, c.z), y = c.y - Y1; k.u = u; k.v = v; k.y = y; k.in = P.inside(u, v, 0.02) && y > -3.4 && y < P.ROOF; const r = k.in ? P.roomAt(u, v, y) : null; k.room = r || (k.in ? k.room : null); k.L = k.room?.L ?? 0; k.zone = k.room ? k.room.zone : null; const st = k.room?.k === 'stairs' || (k.room && !k.room.no && P.stairs.some((s) => s.levels.includes(k.L) && Math.hypot(s.u - u, s.v - v) < 9));
    for (const id in ZONES) { const z = this.zones[id], q = ZONES[id]; if (!z) continue; let on; const d = rectD(u, v, q[0], q[1], q[2], q[3]), dy = Math.max(q[4] - y, 0, y - q[5]); if (k.in) { const same = id === k.zone + k.L || (id === 'C' && k.zone === 'C'); on = same || (id === 'C' ? (d < 72 && k.L >= 0 && (k.zone === 'W' ? !k.room?.no || d < 9 : !k.room?.no || d < 9)) : k.zone === id[0] ? st && dy < 3 : k.zone === 'C' && +id.slice(1) === k.L && k.L >= 0 && d < 46 || (k.zone === 'C' && k.room?.k === 'hall' && d < 30 && +id.slice(1) >= 0)); if (!on && k.room?.win && k.room?.out && d < 34 && k.L >= 0 && +id.slice(1) >= 0 && id !== 'C' && k.zone !== id[0] && k.zone !== 'C') on = true; } else on = d < 42 && (id.slice(1) !== '-1' || (id === 'W-1' && v > -2)); z.visible = on; if (this.panes[id]) this.panes[id].visible = !on; } if (this.trim) this.trim.visible = houseD(u, v) < 160;
  }
  tick(dt) { this.look(dt); this.fit.update(dt, this.cam); this.doors.update(dt, this.cam); this.life.update(dt, this.cam); }
}

export class KKG {
  constructor(world, scene, stream) {
    G.kkg = this; this.world = world; this.stream = stream; this.safe = true; this.times = {}; this.extra = new Map(); this.spots = {}; this.hall = new SportsHall(this); this.yard = new Yard(this); this.school = new School(this); this.list = [];
    stream.on('pack', (p) => shapePack(p)); stream.on('tile', (t) => { const m = fitTile(t, this.hall.holes()); if (m) { this.extra.set(t.id, m); G.scene.add(m); m.updateMatrixWorld(true); } }); const drop = (id) => { const m = this.extra.get(id); if (m) { G.scene.remove(m); free(m); this.extra.delete(id); } }; stream.on('drop', (t) => drop(t.id));
    const S = (id, u, v, y, rot) => { const [x, z] = toWorld(u, v); this.spots[id] = { x, z, y: Y1 + y, rot: rot + ROT }; }, H = Math.PI / 2; S('main', 3.5, -23.9, -0.15, -H); S('south', -35, 3.2, -0.1, Math.PI); S('north', -35, -28.5, -0.15, 0); S('canteen', -28, -9, 0, H); S('tribune', -50, -10, 0, Math.PI); S('library', -64, -12, 3.7, 0); S('service', -11, -32, 0, H); S('aud', -59.4, -17, 0, -H); S('class', -120, -4, 3.7, -H); S('bikes', 14, -14, -0.15, -H); S('flag', 12, 6, -0.15, 0); Object.assign(this.spots, this.hall.spots || {});
  }
  toWorld(u, v) { return toWorld(u, v); } toLocal(x, z) { return toLocal(x, z); } room(id) { return P.byId[id]; } roomAt(x, y, z) { const [u, v] = toLocal(x, z); return P.inside(u, v) ? P.roomAt(u, v, y - Y1 + 0.5) : null; }
  /** The grounds: the school with forecourt, bicycle and car park, lawn, the sand courts, and Gimlehallen. */
  has(x, z) { const [u, v] = toLocal(x, z); return (u > -156 && u < 30 && v > -122 && v < 26) || (u > -90 && u < 38 && v > -262 && v <= -122); }
  rooms(on) { for (const r of this.list) G.rooms.remove(r); this.list.length = 0; if (on) this.fit_rooms(); }
  fit_rooms() {
    for (const r of P.rooms) { if (['shaft', 'lift', 'vent', 'power'].includes(r.k)) continue; const [x, z] = toWorld(r.cu, r.cv), d = r.day ?? 0.2, l = (r.lamp ?? 0.6) * 0.42, f = this.school.fit; const lo = r.pit ? 1.65 : 0; this.list.push(G.rooms.add({ id: r.id, name: r.no ? `${r.name || 'Klasserom'} ${r.no}` : r.name, kind: 'school', x, z, y: Y1 + r.y - lo, rot: ROT, w: r.w + 0.2, d: r.d + 0.2, h: r.h + lo, light: [d * 0.62 + l * 0.9, d * 0.62 + l * 0.86, d * 0.6 + l * 0.74], night: [l, l * 0.92, l * 0.78], anchors: f.anchors(r), safe: true, public: !['staff', 'store', 'kitchen'].includes(r.k), plan: r })); }
  }
  /** Keeps wild trees off the walls, the terrace and the paved places. */
  _clear() { if (this.cleared || !G.nature?.clear) return; this.cleared = true; const Q = (a, b, c, d) => G.nature.clear([[a, b], [a, d], [c, d], [c, b]].map(([u, v]) => toWorld(u, v))); Q(P.LINES.W0 - 3, P.LINES.NV - 3.5, P.LINES.WX + 3, 5); Q(P.LINES.WX, P.LINES.KV - 4, 4, 9); Q(P.LINES.NU - 4, P.LINES.NN - 4, 4, P.LINES.KV); this.yard.clear?.(Q); this.hall.clear?.(Q); }
  update(dt, x, z) { const t = performance.now(); this._clear(); this.school.update(dt, x, z); this.hall.update(dt, x, z); this.yard.update(dt, x, z); if (this.school.in || this.hall.in) lightNow((this.school.in && this.school.cam.in) || this.hall.camIn); this.ms = (this.ms || 0) * 0.95 + (performance.now() - t) * 0.05; }
  async ready(x, z) { this._clear(); await this.school.ready(x, z); await this.hall.ready(x, z); await this.yard.ready(x, z); }
}
