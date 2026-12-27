// Everything between the houses: streets, squares, furniture, signs, snow banks, the railway, the frozen lake, heliport and ski jump.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';
import { OVAL } from './layout.js';
import { buildNet } from './streets-net.js';
import { dress, dressDoors } from './streets-dress.js';
import { Ground, COVER } from './streets-ground.js';
import { bakeStreetTextures } from './streets-tex.js';
import { paintPrints, RECT } from './streets-print.js';
import { SU } from './streets-mat.js';
import { Solids } from './streets-solid.js';
import { StreetLight, bakeLampMap, G_H } from './streets-light.js';
import { Place } from './streets-place.js';
import { Rail, STOPS } from './streets-rail.js';
import { Lake } from './streets-lake.js';
import { Jump } from './streets-jump.js';
import { Ways } from './streets-ways.js';
import { buildWalk } from './streets-walk.js';
import { buildRooms } from './rooms.js';
import { damp, smooth, clamp } from '../core/math.js';

const pause = () => new Promise((r) => setTimeout(r));
export class Streets {
  constructor(world, scene, town) {
    this.world = world; this.scene = scene; this.town = town; this.group = new THREE.Group(); this.group.name = 'streets'; this.group.matrixWorldAutoUpdate = false; scene.add(this.group); this.times = {};
    this.stops = []; this.gates = []; this.stalls = []; this.fires = []; this.oval = OVAL.path; this.rail = null; this.jump = null; this.fresh = 0;
  }
  /** What lies on the ground and does not depend on the houses: roads, pavements, the square, railway, paths, lake, ski jump. */
  async build(progress = () => {}) {
    let t = performance.now(); const lap = async (name, k) => { const n = performance.now(); this.times[name] = +(n - t).toFixed(1); progress(k); await pause(); t = performance.now(); }, world = this.world;
    if (G.renderer) { const t = SU.tS.value = bakeStreetTextures(G.renderer); SU.tN.value = t.userData.noise; } await lap('textures', 0.08); if (G.renderer) paintPrints(); await lap('prints', 0.2);
    const net = this.net = dress(buildNet()); await lap('net', 0.32);
    const ground = this.ground = new Ground(world, net); this.solids = new Solids(world, this.group); this.light = new StreetLight(world, this.group); const P = this.place = new Place(this); this.rail = new Rail(this); this.lake = new Lake(this); this.jump = new Jump(this); this.ways = new Ways(this);
    for (const q of net.roads) ground.road(q); for (const id in net.nodes) ground.junction(net.nodes[id]); await lap('roads', 0.46);
    for (const L of net.lines) { if (L.walk) { ground.kerb(L); ground.pavement(L); ground.bay(L); } } for (const c of net.crossings) this._zebra(c); await lap('pavements', 0.58);
    P.square(); await lap('square', 0.64); this.rail.build(); await lap('rail', 0.7); this.ways.build(); await lap('ways', 0.84); this.lake.build(); await lap('lake', 0.92); this.jump.build(); await lap('jump', 1);
  }
  _zebra(c) { const q = this.net.byRoad[c.road.id], s = c.s, j = 1 - Math.min(smooth(0, 9, s - q.s0), smooth(0, 9, q.s1 - s)); this.ground.zebra(c.road, s, c.w, COVER[c.road.id] || 0, j); }
  /** Snow the plough left at the road, and the edge the shovels left behind the pavement. */
  _banks(L) {
    const g = this.ground, open = !L.walk; g.bank(L, L.bankH, (r) => (open ? -0.4 : L.inset[r] - 0.08), (h) => (open ? 1.5 + h * 2.6 : 0.5 + h * 1.35), 1); if (!L.walk) return;
    const room = (r) => L.free[r] - L.pw[r] - L.inset[r]; g.bank(L, L.outerH, (r) => L.inset[r] + L.pw[r] - (room(r) > 0.45 ? 0.08 : 0.4), (h, r) => (room(r) > 0.45 ? Math.min(1 + h * 4, room(r) + 0.05) : 0.48), 0.15);
  }
  /** When all houses stand: everything that has to keep clear of doors, steps and terraces, then the snow, the walk graph and the light on the ground. */
  async finish() {
    let t = performance.now(); const lap = async (name) => { const n = performance.now(); this.times[name] = +(n - t).toFixed(1); await pause(); t = performance.now(); }, P = this.place, g = this.ground, net = this.net, doors = this._doors();
    dressDoors(net, doors); P.late(doors); P.bays(); P.lamps(); P.festoons(); P.fronts(); await lap('lamps'); P.parking(); this.ways.yards(); P.signs(); await lap('signs'); P.walls(); P.gardens(); await lap('walls'); P.kerbside(); P.snowmenAll(); await lap('things');
    g.flush(this.group); await lap('ground'); for (const L of net.lines) this._banks(L); this.rail.banks(); this.lake.banks(); this.ways.doors(doors); g.flush(this.group, true); this.jump.flush(this.group, g.mat); await lap('banks'); this.solids.flush(); await lap('solids'); this.light.flush(); this.rail.finish(this.group); this.rail.stops = this.rail.stopList = STOPS; this.rail.platformY = STOPS[0].y; await lap('wires');
    // people can walk where a ray at hip height meets nothing; steps and terraces count as ground
    const W = this.world, ph = G.physics, Y = (x, z) => W.groundAt(x, z, W.heightAt(x, z) + 1.4, 0.55).y + 0.8, hit = ph?.raycast ? (ax, az, bx, bz) => { const ya = Y(ax, az), dy = Y(bx, bz) - ya, l = Math.hypot(bx - ax, dy, bz - az); return !!ph.raycast(ax, ya, az, (bx - ax) / l, dy / l, (bz - az) / l, { max: l, terrain: false }); } : null;
    try { this.walk = buildWalk(this, doors, hit); this.town.walk.nodes = this.walk.out; } catch (e) { console.error('walk graph', e); } await lap('walk'); G_H.tex = G.terrain?.tH || null; if (G_H.tex) this.lampMap = bakeLampMap(G.renderer, this.world, this.town.lamps, net); await lap('lampmap');
  }
  /** Front doors of houses and rooms: { id, x, y, z, rot, w, kind } */
  _doors() { const out = [], seen = new Set(), rooms = Object.keys(this.town.rooms || {}).length ? this.town.rooms : buildRooms(); const add = (d) => { if (seen.has(d.id) || d.closed || d.to || d.kind === 'lift' || d.kind === 'stairs') return; seen.add(d.id); out.push(d); }; for (const r of Object.values(rooms)) for (const d of r.doorList || []) add(d); for (const d of this.town.doors) add(d); if (!this.town.doors.length) for (const d of this.net.doors) if (!d.room) add({ id: d.host + '-home', x: d.x + Math.sin(d.rot) * 1.3, z: d.z + Math.cos(d.rot) * 1.3, rot: d.rot, kind: 'home', landmark: d.host }); return out; }
  rect(name) { return RECT[name]; }
  update(dt = 0.016) {
    const cam = G.camera, c = cam?.position; if (!c) return; this.ground.update(c, 540); this.solids.update(c, dt); if (G.player) this.solids.ram(G.player); this.light.update(cam, G.pipeline?.h || 720); this.rail.update(c); this.jump.update(c);
    const w = G.weather?.v, wind = w?.wind ?? 2; SU.uWind.value.x = damp(SU.uWind.value.x, 0.25 + Math.min(1.4, wind * 0.09), 0.6, dt);
    // the midday sun melts, the night freezes, new snow covers the streets until the ploughs have been around
    SU.uWet.value = 0.28 + 0.4 * smooth(0.12, 0.45, U.uSunDir.value.y) * (1 - 0.45 * (w?.over ?? 0)); this.fresh = clamp(this.fresh + dt * ((w?.snow ?? 0) * 0.0055 - 0.0011), 0, 0.62); SU.uFresh.value = this.fresh;
  }
}
