// Names on the shops, house numbers and street names. Everything written in a tile is painted into one picture, and all its boards, plates and posts are one mesh.
// Only near tiles have signs. They are made in small steps, so that no frame waits for them.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { patchMaterial } from '../render/globals.js';
import { limitShadow } from '../render/shadows.js';
import { TILE, HALF, HEROES, building } from './data.js';
import { planOf, builtAt, HOUSES_WITH_NAME } from './plan.js';
import { signY } from './shell.js';
import { CITY } from './layout.js';
import { NODES, nearestRoad } from './roads.js';

/** Distance to a tile at which its signs appear and go again, in metres. */
const NEAR = 95, FAR = 150, FONT = 'Arial, "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif', TOWN = new Set(['centre', 'pose', 'fort']);
/** What a small sign says when the name of the shop is too long for it. */
const WORD = { cafe: 'Kafé', restaurant: 'Restaurant', bar: 'Pub', fastfood: 'Gatekjøkken', clothes: 'Klær', sportshop: 'Sport', thrift: 'Bruktbutikk', books: 'Bøker', electronics: 'Elektro', pharmacy: 'Apotek', cosmetics: 'Parfymeri', hobby: 'Hobby', toys: 'Leker', optician: 'Optiker', gallery: 'Galleri', pets: 'Dyrebutikk', home: 'Interiør', grocery: 'Dagligvare', kiosk: 'Kiosk', flowers: 'Blomster', bank: 'Bank', clinic: 'Klinikk', gym: 'Trening', hotel: 'Hotell', museum: 'Museum' };
const css = (c) => '#' + (c & 0xffffff).toString(16).padStart(6, '0'), WHITE = 0xf1f0ea, INK = 0x22252a;

/** Picks up words and shapes of one tile, then paints and builds them. */
class Sheet {
  constructor(x, z) { this.x = x; this.z = z; this.words = new Map(); this.quads = []; }
  /** Room for a word on the picture. h: height of the plate in metres, w: its width or 0 for as wide as the word. Returns the entry { text, w, h, px, ... } */
  word(text, h, { w = 0, max = 9, ink = WHITE, back = INK, size = 0.62, weight = 600, edge = 0, res = 110 } = {}) {
    const key = [text, h, w, ink, back, weight].join('|'); let e = this.words.get(key); if (e) return e; const px = Math.round(h * res), f = px * size; Sheet.pen.font = `${weight} ${f}px ${FONT}`; const m = Sheet.pen.measureText(text).width, pad = px * 0.28; let W = w || (m + pad * 2) / res, k = 1; W = Math.min(W, max); if (m + pad > W * res) k = (W * res - pad) / m;
    this.words.set(key, e = { text, w: W, h, pw: Math.max(8, Math.round(W * res)), ph: Math.max(8, px), f: Math.min(f, f * Math.max(k, 0.55)), squeeze: k < 0.55 ? k / 0.55 : 1, ink, back, weight, edge, u: 0, v: 0 }); return e;
  }
  /** A flat rectangle: middle c, right vector r (unit, x z), half width, half height. e: a word, or a paint number for a plain one. glow: light after dark. */
  quad(cx, cy, cz, rx, rz, hw, hh, e, glow = 0) { this.quads.push([cx - rx * hw, cy - hh, cz - rz * hw, cx + rx * hw, cy - hh, cz + rz * hw, cx + rx * hw, cy + hh, cz + rz * hw, cx - rx * hw, cy + hh, cz - rz * hw, e, glow, -rz, 0, rx]); }
  /** Upright box without a bottom. r: unit vector along its width. */
  box(cx, y, cz, rx, rz, hw, h, hd, c) { const nx = -rz, nz = rx, m = y + h / 2; this.quad(cx + nx * hd, m, cz + nz * hd, rx, rz, hw, h / 2, c); this.quad(cx - nx * hd, m, cz - nz * hd, -rx, -rz, hw, h / 2, c); this.quad(cx + rx * hw, m, cz + rz * hw, -nx, -nz, hd, h / 2, c); this.quad(cx - rx * hw, m, cz - rz * hw, nx, nz, hd, h / 2, c); const t = y + h; this.quads.push([cx - rx * hw + nx * hd, t, cz - rz * hw + nz * hd, cx + rx * hw + nx * hd, t, cz + rz * hw + nz * hd, cx + rx * hw - nx * hd, t, cz + rz * hw - nz * hd, cx - rx * hw - nx * hd, t, cz - rz * hw - nz * hd, c, 0, 0, 1, 0]); }
}
Sheet.pen = null;

export class Signs {
  constructor(world, scene, stream) {
    this.world = world; this.stream = stream; this.tiles = new Map(); this.job = null; this._t = 0; this.most = 0; Sheet.pen = document.createElement('canvas').getContext('2d'); this.group = new THREE.Group(); this.group.name = 'signs'; this.group.matrixAutoUpdate = false; scene.add(this.group); this.corners = null;
    stream.on('drop', (t) => this._drop(t)); stream.on('dropPack', (p) => { for (const r of [...this.tiles.values()]) if (r.t.k === p.k) this._drop(r.t); });
  }
  /** Crossings with at least two named streets, sorted by tile. */
  _corners() { const m = this.corners = new Map(); for (const n of NODES) { const S = new Set(); for (const e of n.e) if (e.name && e.car) S.add(e.name); if (S.size < 2) continue; const k = Math.floor((n.z + HALF) / TILE) * 64 + Math.floor((n.x + HALF) / TILE); let l = m.get(k); if (!l) m.set(k, l = []); l.push(n); } return m; }
  _drop(t) { if (this.job && this.job.t === t) this.job = null; const r = this.tiles.get(t.id); if (!r) return; this.tiles.delete(t.id); if (r.mesh) { this.group.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.map.dispose(); r.mesh.material.dispose(); } }
  update(dt) {
    if ((this._t -= G.rawDt || dt) <= 0) { this._t = 0.3; for (const r of [...this.tiles.values()]) if (r.t.gone || r.t.d > FAR) this._drop(r.t); if (!this.job) { let b = null; for (const t of this.stream.tiles.values()) if (t.d < NEAR && t.step === 4 && !this.tiles.has(t.id) && this.world.packs[t.k] && (!b || t.d < b.d)) b = t; if (b) this.job = { t: b, run: this._make(b) }; } }
    if (this.job) { const t0 = performance.now(); let q; do q = this.job.run.next(); while (!q.done && performance.now() - t0 < 1); if (q.done) this.job = null; this.most = Math.max(this.most, performance.now() - t0); }
  }
  async ready() { this.job = null; for (const t of [...this.stream.tiles.values()]) if (t.d < NEAR && t.step === 4 && !this.tiles.has(t.id) && this.world.packs[t.k]) { for (const _ of this._make(t)); await null; } }
  stats() { let tri = 0, tex = 0, n = 0; for (const r of this.tiles.values()) if (r.mesh) { n++; tri += r.mesh.geometry.index.count / 3; const c = r.mesh.material.map.image; tex += c.width * c.height * 5.33; } return { tiles: n, tris: tri, texMB: +(tex / 1e6).toFixed(1), slowest: +this.most.toFixed(1) }; }

  *_make(t) {
    const p = this.world.packs[t.k], S = new Sheet(t.x, t.z); let n = 0;
    for (let i = p.bTile[t.n]; i < p.bTile[t.n + 1]; i++) { const id = t.k * 4096 + i; if (HEROES.has(id)) continue; const h = G.solid?.house(id), b = h ? h.b : building(p, i); if (!b.no && !b.places.length && !b.street) continue; const plan = h ? h.plan : planOf(b, p, CITY.plan); this._house(S, plan, p); if (++n % 3 === 0) yield; }
    this._streets(S, t, p); yield; if (!S.quads.length) { this.tiles.set(t.id, { t, mesh: null }); return; }
    // room for the words: rows, highest first
    const L = [...S.words.values()].sort((a, b) => b.ph - a.ph || b.pw - a.pw), fit = (W, H, k) => { let x = 8, y = 2, row = 0; for (const e of L) { const w = Math.ceil(e.pw * k) + 4, h = Math.ceil(e.ph * k) + 4; if (w > W) return false; if (x + w > W) { x = 2; y += row; row = 0; } if (y + h > H) return false; e.u = x; e.v = y; x += w; row = Math.max(row, h); } return true; };
    let W = 512, H = 256, k = 1; for (const [w, h, q] of [[512, 256, 1], [512, 512, 1], [1024, 512, 1], [1024, 1024, 1], [1024, 1024, 0.8], [2048, 1024, 1], [2048, 1024, 0.75], [2048, 1024, 0.55], [2048, 2048, 0.55]]) { W = w; H = h; k = q; if (fit(w, h, q)) break; }
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; n = 0;
    for (const e of L) { const w = e.pw * k, h = e.ph * k; g.fillStyle = css(e.back); g.fillRect(e.u - 2, e.v - 2, w + 4, h + 4); if (e.edge) { g.strokeStyle = css(e.ink); g.lineWidth = Math.max(1, h * 0.05); g.strokeRect(e.u + h * 0.07, e.v + h * 0.07, w - h * 0.14, h - h * 0.14); } g.fillStyle = css(e.ink); g.font = `${e.weight} ${e.f * k}px ${FONT}`; g.save(); g.translate(e.u + w / 2, e.v + h / 2 + e.f * k * 0.355); if (e.squeeze < 1) g.scale(e.squeeze, 1); g.fillText(e.text, 0, 0); g.restore(); if (++n % 8 === 0) yield; }
    yield; const Q = S.quads, N = Q.length, pos = new Float32Array(N * 12), nor = new Int8Array(N * 16), uv = new Float32Array(N * 8), col = new Uint8Array(N * 16), idx = N * 4 < 65536 ? new Uint16Array(N * 6) : new Uint32Array(N * 6), K = new THREE.Color();
    for (let i = 0; i < N; i++) { const q = Q[i], e = q[12]; for (let j = 0; j < 4; j++) { const a = i * 4 + j; pos[a * 3] = q[j * 3] - S.x; pos[a * 3 + 1] = q[j * 3 + 1]; pos[a * 3 + 2] = q[j * 3 + 2] - S.z; nor[a * 4] = q[14] * 127; nor[a * 4 + 1] = q[15] * 127; nor[a * 4 + 2] = q[16] * 127; if (typeof e === 'number') { K.setHex(e); uv[a * 2] = 2 / W; uv[a * 2 + 1] = 1 - 2 / H; } else { K.setRGB(1, 1, 1); const x = e.u + (j === 1 || j === 2 ? e.pw * k : 0), y = e.v + (j < 2 ? e.ph * k : 0); uv[a * 2] = x / W; uv[a * 2 + 1] = 1 - y / H; } col[a * 4] = Math.round(K.r * 255); col[a * 4 + 1] = Math.round(K.g * 255); col[a * 4 + 2] = Math.round(K.b * 255); col[a * 4 + 3] = q[13] * 255; } const o = i * 4; idx.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6); }
    const B = new THREE.BufferGeometry(); B.setAttribute('position', new THREE.BufferAttribute(pos, 3)); B.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); B.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); B.setAttribute('aC', new THREE.BufferAttribute(col, 4, true)); B.setIndex(new THREE.BufferAttribute(idx, 1)); B.computeBoundingSphere();
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.55, metalness: 0 }), { key: 'city-sign', vertexPars: 'attribute vec4 aC; varying vec4 vC;', vertex: { begin_vertex: 'vC = aC;' }, fragmentPars: 'varying vec4 vC;', fragment: { map_fragment: 'diffuseColor.rgb *= vC.rgb;', emissivemap_fragment: 'totalEmissiveRadiance += diffuseColor.rgb * vC.a * uNight * 1.3;' } });
    const m = new THREE.Mesh(B, mat); m.position.set(S.x, 0, S.z); m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); m.castShadow = m.receiveShadow = true; m.name = 'signs'; limitShadow(m, 0); if (t.gone) { B.dispose(); tx.dispose(); mat.dispose(); return; } this.group.add(m); this.tiles.set(t.id, { t, mesh: m });
  }

  /** Everything written on one building. */
  _house(S, plan, p) {
    const { b, edges, y0 } = plan, F = edges[plan.front], town = TOWN.has(plan.st); if (!F) return; const at = (e, s, o) => [b.x + e.ax + e.tx * s + e.nx * o, b.z + e.az + e.tz * s + e.nz * o];
    // boards over the shops. Seen from outside the right hand side is -tx
    if (plan.kind === 'shop') for (const u of plan.shops) {
      const e = edges[u.e]; if (!e || !u.n || plan.cls === 'canopy') continue; const big = plan.type === 'box', y = b.y + signY(plan), a = u.s0 + 0.35, z = u.s1 - 0.35, m = (a + z) / 2, name = /^kristiansand$/i.test(u.n.trim()) && WORD[u.kind] || short(u.n, 34); if (z - a < 1.2) continue;
      if (big) { const w = S.word(name, 1.15, { max: 6.6, ink: u.ink, back: u.paint, res: 70 }), [x, q] = at(e, m, 2.09); S.quad(x, y, q, -e.tx, -e.tz, w.w / 2, w.h / 2, w, 1); continue; }
      const H = 0.52, W = Math.min(z - a, 9), w = S.word(name, H - 0.06, { max: W - 0.2, ink: u.ink, back: u.paint, size: 0.6, weight: b.seed % 3 ? 600 : 400 }), [x, q] = at(e, m, 0.05); S.box(x, y - H / 2, q, -e.tx, -e.tz, W / 2, H, 0.06, u.paint); const [x2, q2] = at(e, m, 0.114); S.quad(x2, y, q2, -e.tx, -e.tz, w.w / 2, w.h / 2, w, 1);
      if (town && e.L > 3 && (b.seed + u.place) % 3 !== 0) this._hanging(S, at, e, u.s0 + 0.17, y, u.n.length <= 13 && name === u.n ? name : WORD[u.kind] || short(u.n, 13), u.paint, u.ink); // a small one across the pavement
    }
    else if (b.places.length) { const q = CITY.plan.places[b.places[0]], kd = q && CITY.plan.kinds[q[1]], d = plan.doors[0]; if (q && d && q[0].length < 44 && (HOUSES_WITH_NAME.has(kd) || plan.kind === 'home')) { const e = edges[d.e], home = plan.kind === 'home', paint = home ? WHITE : [0x2b3f57, 0x34383b, WHITE][b.seed % 3], w = S.word(short(q[0], 34), home ? 0.24 : 0.5, { max: Math.min(7, e.L - 0.3), ink: paint === WHITE ? INK : WHITE, back: paint, edge: home ? 1 : 0, res: home ? 220 : 130 }), s = home ? Math.max(w.w / 2 + 0.15, Math.min(e.L - w.w / 2 - 0.15, d.o.s + d.o.w / 2 + 0.75 + w.w / 2)) : Math.max(w.w / 2 + 0.1, Math.min(e.L - w.w / 2 - 0.1, d.o.s)), y = b.y + (home ? d.o.y + 1.35 : Math.min(d.o.y + d.o.h + 0.85, plan.wh - 0.4)), [x, z] = at(e, s, 0.075); S.box(x, y - w.h / 2, z, -e.tx, -e.tz, w.w / 2, w.h, 0.02, paint); const [x2, z2] = at(e, s, 0.099); S.quad(x2, y, z2, -e.tx, -e.tz, w.w / 2, w.h / 2, w, home ? 0 : 0.6); } }
    // the number beside each front door, on enamel
    if (b.no && plan.cls !== 'garage' && plan.cls !== 'shed') { let k = 0; const list = plan.doors.filter((d) => d.o.k === 'door' && (d.e === plan.front || d.o.main) && (d.o.main || d.o.unit > 0)), many = list.length > 1 && plan.kind !== 'shop'; for (const d of list) { if (plan.kind === 'shop' && k) break; const e = edges[d.e], blue = b.seed % 5 < 2, w = S.word(String(b.no) + (many ? ' ' + 'ABCDEFGHIJKL'[k] : ''), 0.17, { ink: blue ? WHITE : INK, back: blue ? 0x24385c : WHITE, edge: 1, size: 0.72, weight: 700, res: 230 }); k++; let s = d.o.s + d.o.w / 2 + 0.16 + w.w / 2, y = d.o.y + 1.52; if (s + w.w / 2 > e.L - 0.15 || e.opens.some((o) => o !== d.o && o.lv === 0 && Math.abs(o.s - s) < (o.w + w.w) / 2 + 0.12)) { s = d.o.s - d.o.w / 2 - 0.16 - w.w / 2; if (s - w.w / 2 < 0.15 || e.opens.some((o) => o !== d.o && o.lv === 0 && Math.abs(o.s - s) < (o.w + w.w) / 2 + 0.12)) { s = d.o.s; y = d.o.y + d.o.h + 0.24; } } const [x, z] = at(e, s, 0.05); S.quad(x, b.y + y, z, -e.tx, -e.tz, w.w / 2, w.h / 2, w, 0); } }
    // street names on the corners of the old town
    if (town && plan.cls !== 'garage' && plan.cls !== 'shed' && b.street) { const n = edges.length; for (let i = 0; i < n; i++) { const a = edges[i], e = edges[(i + 1) % n]; if (a.party || e.party || a.L < 3 || e.L < 3 || a.tx * e.tz - a.tz * e.tx < 0.7) continue; if (a !== F && e !== F) continue; const named = [a, e].map((w, j) => { const [x, z] = at(w, j ? 1 : w.L - 1, 0), r = nearestRoad(x + w.nx * 5, z + w.nz * 5, 13, (q) => q.name > 0 && q.car); return r && Math.abs(r.tx * w.tx + r.tz * w.tz) > 0.8 ? CITY.names[r.edge.name] : null; }); if (!named[0] || !named[1] || named[0] === named[1]) continue; [a, e].forEach((w, j) => { const q = S.word(named[j], 0.24, { ink: INK, back: WHITE, edge: 1, size: 0.56, res: 200 }), s = j ? q.w / 2 + 0.3 : w.L - q.w / 2 - 0.3, y = b.y + y0 + 2.62; if (w.opens.some((o) => o.lv === 0 && Math.abs(o.s - s) < (o.w + q.w) / 2 && o.y + o.h > y0 + 2.5)) return; const [x, z] = at(w, s, 0.06); S.quad(x, y, z, -w.tx, -w.tz, q.w / 2, q.h / 2, q); }); break; } }
  }
  /** A plate across the pavement on an iron arm. */
  _hanging(S, at, e, s, y, text, paint, ink) { const w = S.word(text, 0.42, { w: 0.86, max: 0.86, ink, back: paint, size: 0.42, edge: 1, res: 170 }), [x, z] = at(e, s, 0.62), nx = e.nx, nz = e.nz; S.box(x, y - 0.24, z, nx, nz, 0.45, 0.48, 0.018, paint); S.quad(x - nz * 0.021, y, z + nx * 0.021, nx, nz, w.w / 2, w.h / 2, w, 0.5); S.quad(x + nz * 0.021, y, z - nx * 0.021, -nx, -nz, w.w / 2, w.h / 2, w, 0.5); const [a, c] = at(e, s, 0.55); S.box(a, y + 0.29, c, nx, nz, 0.55, 0.028, 0.014, 0x232527); }
  /** Posts with the names of both streets where two streets meet, outside the old town. */
  _streets(S, t, p) {
    const list = (this.corners || this._corners()).get(t.id); if (!list) return; for (const n of list) {
      const E = n.e.filter((e) => e.name && e.car), names = [...new Set(E.map((e) => e.name))].slice(0, 2), D = E.map((e) => { const f = e.a === n.i, m = e.x.length, i = f ? 0 : m - 1, j = f ? Math.min(m - 1, 2) : Math.max(0, m - 3), l = Math.hypot(e.x[j] - e.x[i], e.z[j] - e.z[i]) || 1; return { e, a: Math.atan2(e.z[j] - e.z[i], e.x[j] - e.x[i]), x: (e.x[j] - e.x[i]) / l, z: (e.z[j] - e.z[i]) / l, h: e.w / 2 + (e.walk ? e.walkW : 0) }; }).sort((a, b) => a.a - b.a); if (D.length < 2) continue;
      let best = null; for (let i = 0; i < D.length; i++) { const a = D[i], b = D[(i + 1) % D.length]; let g = b.a - a.a; if (g <= 0) g += Math.PI * 2; if (g > 0.6 && g < 2.6 && (!best || Math.abs(g - 1.57) < Math.abs(best.g - 1.57))) best = { a, b, g }; } if (!best) continue; const m = best.a.a + best.g / 2, r = (Math.max(best.a.h, best.b.h) + 0.55) / Math.sin(best.g / 2), x = n.x + Math.cos(m) * r, z = n.z + Math.sin(m) * r; if (builtAt(p, x, z) >= 0 || r > 14) continue; const near = nearestRoad(x, z, 6); if (near && near.d < near.edge.w / 2 + 0.2) continue;
      const w0 = this.world, y = w0.topAt(x, z, w0.baseAt(x, z) + 1); if (!(y > -5)) continue; S.box(x, y - 0.3, z, 1, 0, 0.032, 2.95, 0.032, 0x8f9497); names.forEach((q, i) => { const d = D.find((o) => o.e.name === q), w = S.word(CITY.names[q], 0.2, { ink: INK, back: WHITE, edge: 1, size: 0.6, res: 200 }), cx = x + d.x * (w.w / 2 + 0.03), cz = z + d.z * (w.w / 2 + 0.03), Y = y + 2.5 - i * 0.24; for (const s of [1, -1]) S.quad(cx - d.z * 0.012 * s, Y, cz + d.x * 0.012 * s, d.x * s, d.z * s, w.w / 2, w.h / 2, w); }); }
  }
}
/** A name that fits on a board: without what follows a dash or a comma, cut between words. */
function short(n, max) { n = n.replace(/\s+/g, ' ').trim(); if (n.length > max) n = n.split(/ [-–|] |, | \(/)[0]; if (n.length <= max) return n; let q = ''; for (const w of n.split(' ')) { if ((q + ' ' + w).trim().length > max) break; q = (q + ' ' + w).trim(); } return q || n.slice(0, max); }
