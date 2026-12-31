// Draws everybody: skinned bodies, clothes, heads, hair and the things they hold or wear, in two draws for the colour pass
// and one per shadow cascade. All geometry lives in one buffer, all poses, palettes and draw lists in one float texture.
// A person owns one row of that texture. See docs/CHARS.md for the slot interface.
import * as THREE from 'three';
import { patchMaterial } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { NB, BI, REST } from './skeleton.js';
import { BONES, P0, PAL, PX, MORPHS, ROW, MAT, SKIN_PARS, MORPH_PARS, SKIN, VARY, VERT_OUT, FRAG_PARS, FRAG_POLY, FRAG_COLOR, FRAG_PRINT, FRAG_NORMAL, FRAG_LIGHT, FRAG_ENV } from './people-shader.js';
import { dress } from './people-dress.js';
import { loadSummer, joinTable, joinMesh } from './people-summer.js';
import { unpackStrips } from './people-strips.js';
import { makeTiles, TILES } from './people-tiles.js';
import { ITEM_PARS } from './gear-shader.js';
import { POLY } from '../render/look.js';
import { GARMENT_DECALS } from './gear-shader.js';
import { SPECIAL, NORMAL_SPECIAL, CREASE, buildShapes, identity, lidRest, expression } from './people-face.js';

const TABLE_ROWS = 12, MAX_PEOPLE = 220, ITEM_ROWS = 20, ROWS = TABLE_ROWS + MAX_PEOPLE + ITEM_ROWS, ITEM_PX = 8;
const PASSES = 5;                                        // 0 solid, 1 cutout, 2..4 shadow cascades
const LOD_D = POLY ? { hero: [2.2, 9, 45, 500], npc: [0, 4, 24, 320] } : { hero: [16, 34, 85, 900], npc: [7, 26, 75, 650] };   // switch distances in metres at a 60 degree lens
const S2 = Math.SQRT1_2, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const tmpC = new THREE.Color();
const lin = (hex, out, o, w = 1) => { tmpC.set(hex ?? 0x808080); out[o] = tmpC.r; out[o + 1] = tmpC.g; out[o + 2] = tmpC.b; out[o + 3] = w; };

/** colours that are already measured values, not picked by eye */
const KEEP = new Set(['skin', 'lips', 'iris', 'dark', 'metal', 'hair', 'lens']);

class Slot {
  constructor(sys, look, tier) {
    this.sys = sys; this.tier = tier; this.world = new Float32Array(NB * 16); for (let i = 0; i < NB; i++) { const o = i * 16; this.world[o] = this.world[o + 5] = this.world[o + 10] = this.world[o + 15] = 1; this.world[o + 12] = REST[i][0]; this.world[o + 13] = REST[i][1]; this.world[o + 14] = REST[i][2]; }
    this.visible = true; this.dirty = true; this.x = this.y = this.z = 0; this.face = { blink: 0, mouth: 0, smile: 0, brow: 0, lookX: 0, lookY: 0, cold: 0 }; this.snow = 0; this.print = 0; this.items = [];
    this.row = -1; this.lod = -1; this.prev = -1; this.fade = 0; this.shown = false; this.pal = new Float32Array(20 * 4); this.scale = new Float32Array(BONES * 3).fill(1); this.morph = new Float32Array(MORPHS); this.parts = []; this.ox = this.oy = this.oz = 1e9; this.lastFace = -1; this.setLook(look);
  }
  setLook(look) { this.look = look; const d = dress(look, this.sys.meta); this.parts = d.parts; for (const k in PAL) { const o = PAL[k] * 4; lin(d.colors[k], this.pal, o); if (!KEEP.has(k)) for (let c = 0; c < 3; c++) this.pal[o + c] = this.pal[o + c] * 0.66 + 0.0012; else if (k === 'skin' || k === 'lips') for (let c = 0; c < 3; c++) this.pal[o + c] *= 0.78; } this.body = d.body; this.print = d.print; this.hat = d.hat; this.hatC = d.hatC; this.beard = d.beard; this.scale.set(d.scale); identity(look, this.morph); this.lid = lidRest(look); this.seed = ((look.face ?? 0) * 37.7) % 61; this.dirty = true; this.lastFace = -1; }
}

export class PeopleRenderer {
  constructor(renderer, scene) { this.renderer = renderer; this.scene = scene; this.slots = []; this.free = []; this.ready = false; this.stats = { people: 0, draws: 0, instances: 0, tris: 0, cpu: 0 }; this.gl = renderer.getContext(); this.lodBias = 1; }

  async load(base = 'assets/') {
    const get = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error('missing ' + f); return r; }, more = loadSummer();
    const meta = this.meta = await (await get('people.json')).json(); let buf = await (await get('people.bin')).arrayBuffer();
    if (meta.deflate) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    const cut = (T, k) => new T(buf, meta.sections[k][0], meta.sections[k][1]);
    const geo = this._geometry(meta, cut), summer = await more; joinTable(meta, summer); const maps = this._maps(base, meta); joinMesh(geo, meta, summer); this.items = {}; try { const g = await import('./gear.js'); this.gear = g; if (g.buildGear) g.buildGear(geo, this.items); } catch (e) { console.info('gear.js not available', e.message); }
    this._finish(geo, meta); await maps; this.ready = true; return this;
  }
  /** unpacks the byte planes into growable vertex arrays */
  _geometry(meta, cut) {
    const n = meta.verts, un = (T, k, s, out, delta) => { const src = cut(T, k); for (let c = 0; c < s; c++) { let p = 0; for (let i = 0, a = c * n; i < n; i++, a++) { p = delta ? p + src[a] : src[a]; out[i * s + c] = p; } } return out; };
    const g = { n, pos: un(Int16Array, 'pos', 3, new Int16Array(n * 3), true), uv: un(Uint16Array, 'uv', 2, new Uint16Array(n * 2), true), nt: un(Int8Array, 'nt', 6, new Int8Array(n * 6), true), bw: un(Uint8Array, 'bw', 8, new Uint8Array(n * 8)), mi: un(Uint8Array, 'mi', 4, new Uint8Array(n * 4)) }; const d = cut(Int32Array, 'idx'), idx = new Uint32Array(d.length); let p = 0; for (let i = 0; i < d.length; i++) idx[i] = p += d[i]; g.idx = idx; g.extra = []; if (meta.sections.st) { const T = { st: Int32Array, sm: Uint8Array, sw: Uint8Array, rc: Int16Array, rs: Int8Array, rn: Int8Array, ra: Uint8Array }, D = {}; for (const k in T) D[k] = cut(T[k], k); unpackStrips(g, D); } return g;
  }
  async _maps(base, meta) {
    const L = meta.layers.length || 1, W = 1024, H = 512, A = new Uint8Array(POLY ? 4 : W * H * 4 * L), B = new Uint8Array(W * H * L); A.fill(128); const cv = document.createElement('canvas'); cv.width = W; cv.height = H * 4; const cx = cv.getContext('2d', { willReadFrequently: true });
    const imgs = await Promise.all(meta.layers.map((l) => fetch(l.url ?? base + l.file).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))));
    imgs.forEach((im, li) => {
      cx.drawImage(im, 0, 0); im.close?.(); const d = cx.getImageData(0, 0, W, H * 4).data, o = li * W * H * 4, m = li * W * H, w2 = W / 2, h2 = H / 2; if (!POLY) for (let i = 0; i < W * H; i++) { A[o + i * 4] = d[i * 4]; A[o + i * 4 + 1] = d[(i + W * H) * 4]; A[o + i * 4 + 2] = d[(i + 2 * W * H) * 4]; }
      const at = (qx, qy, x, y) => d[((H * 3 + qy * h2 + y) * W + qx * w2 + x) * 4]; for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const j = m + (y * w2 + x) * 4; B[j] = at(0, 0, x, y); B[j + 1] = at(1, 0, x, y); B[j + 2] = at(0, 1, x, y); const t = at(1, 1, x, y); B[j + 3] = t; if (POLY) continue; const k = o + (y * 2 * W + x * 2) * 4; A[k + 3] = A[k + 7] = A[k + W * 4 + 3] = A[k + W * 4 + 7] = t; }
    });
    const mk = (data, w, h, l) => { const t = new THREE.DataArrayTexture(data, w, h, l); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
    this.uniforms.tGar.value = POLY ? mk(A, 1, 1, 1) : mk(A, W, H, L); this.uniforms.tMask.value = mk(B, W / 2, H / 2, L); const tl = makeTiles(), t = mk(tl.data, tl.size, tl.size, TILES); t.wrapS = t.wrapT = THREE.RepeatWrapping; this.uniforms.tTile.value = t;
  }
  uniforms = { tPeople: { value: null }, tMorph: { value: null }, tGar: { value: null }, tMask: { value: null }, tTile: { value: null }, uBase: { value: 0 }, uDrawId: { value: 0 }, uHeads: { value: new THREE.Vector4(0, 0, 0, 0) }, uMatA: { value: MAT.map((m) => new THREE.Vector4(m[1], m[2], m[3], m[4])) }, uMatB: { value: MAT.map((m) => new THREE.Vector4(m[5], m[6], m[7], m[8])) } };

  _finish(g, meta) {
    const geo = this.geometry = new THREE.InstancedBufferGeometry(), at = (name, arr, size, norm) => { const b = new THREE.BufferAttribute(arr, size, norm); geo.setAttribute(name, b); return b; }, n = g.n;
    // four byte aligned vertex streams
    const pos = new Int16Array(n * 4), nr = new Int8Array(n * 4), tn = new Int8Array(n * 4), bo = new Uint8Array(n * 4), we = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { if (c < 3) { pos[i * 4 + c] = g.pos[i * 3 + c]; nr[i * 4 + c] = g.nt[i * 6 + c]; tn[i * 4 + c] = g.nt[i * 6 + 3 + c]; } bo[i * 4 + c] = g.bw[i * 8 + c]; we[i * 4 + c] = g.bw[i * 8 + 4 + c]; }
    at('position', pos, 4, true); at('normal', nr, 4, true); at('aTan', tn, 4, true); at('uv', g.uv, 2, true); at('aBone', bo, 4, false); at('aWgt', we, 4, true); at('aMisc', g.mi, 4, false); geo.setIndex(new THREE.BufferAttribute(g.idx, 1)); geo.instanceCount = 1; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.data = new Float32Array(ROW * ROWS * 4); const t = this.tex = new THREE.DataTexture(this.data, ROW, ROWS, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; const u = this.uniforms; u.tPeople.value = t;
    // parts by index: levels [first index, count], and what they are painted with
    this.parts = []; this.partId = {}; for (const k in meta.parts) this._part(k, meta.parts[k], meta.layers[meta.parts[k].layer]); for (const k in this.items) this._part('item:' + k, this.items[k], null);
    if (meta.heads) { this._morphs(g, meta); }
    if (!u.tMorph.value) { const m = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); m.needsUpdate = true; u.tMorph.value = m; }
    const nb = this.nb = this.parts.length * 4; this.count = new Int32Array(nb * PASSES); this.start = new Int32Array(nb * PASSES); this.draws = Array.from({ length: PASSES }, () => ({ n: 0, base: 0, counts: new Int32Array(nb), offs: new Int32Array(nb), inst: new Int32Array(nb) }));
    this.queue = Array.from({ length: PASSES }, () => ({ n: 0, part: new Int32Array(4096), row: new Int32Array(4096), fade: new Float32Array(4096), seed: new Float32Array(4096), item: new Uint8Array(4096) }));
    this.md = this.gl.getExtension('WEBGL_multi_draw');
    const mat = (cut) => { const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }); m.name = cut ? 'people-cut' : 'people'; m.extensions = { multiDraw: true }; return patchMaterial(m, { key: 'people11' + (cut ? 'c' : 's'), defines: { PE_MORPH: 1, SL_SKYVIS: 'peAO', SL_VIS: 'peVis( slN )', ...(cut ? { PE_CUT: 1 } : {}) }, uniforms: u, vertexPars: SKIN_PARS + MORPH_PARS + VARY('out'), fragmentPars: FRAG_PARS + CREASE + ITEM_PARS,
      replaceVertex: { beginnormal_vertex: SKIN + VERT_OUT + '\n\tvec3 objectNormal = peN;', begin_vertex: 'vec3 transformed = peP;' }, replaceFragment: { map_fragment: FRAG_COLOR.replace('PE_PRINT', () => FRAG_PRINT.replace('PE_P0', P0)).replace('PE_SPECIAL', () => SPECIAL) }, fragment: { roughnessmap_fragment: 'roughnessFactor = clamp( peRough, 0.04, 1. );', metalnessmap_fragment: 'metalnessFactor = peMetal;', normal_fragment_begin: FRAG_NORMAL.replace('PE_NORMAL', () => NORMAL_SPECIAL), lights_physical_pars_fragment: FRAG_LIGHT, lights_physical_fragment: 'material.specularColor *= peSpec; material.specularColorBlended *= mix( peSpec, 1., metalnessFactor );', lights_fragment_maps: FRAG_ENV }, poly: { defines: { PE_MORPH: 1, ...(cut ? { PE_CUT: 1 } : {}) }, fragmentPars: FRAG_PARS + ' float peSss = 0., peSpec = 0., peAO = 1.; ' + ITEM_PARS, fragment: {}, replaceFragment: { map_fragment: FRAG_POLY.replace('PE_PRINT', () => FRAG_PRINT.replace('PE_P0', P0)).replace('PE_DECAL', () => GARMENT_DECALS.replaceAll('PE_BODY', PX.body)).replaceAll('PE_BEARD', PX.beard).replaceAll('PE_BODY', PX.body) } } }); };
    const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dm.extensions = { multiDraw: true }; patchMaterial(dm, { key: 'people6d', defines: { PE_MORPH: 0 }, uniforms: { tPeople: u.tPeople, uBase: { value: 0 }, uDrawId: u.uDrawId, uMatA: u.uMatA, uMatB: u.uMatB, uHeads: u.uHeads }, vertexPars: SKIN_PARS, replaceVertex: { begin_vertex: SKIN.replace('#ifdef PE_MORPH', '#if 0') + '\n\tvec3 transformed = peP;' } }); this.depthMat = dm;
    this.meshes = [0, 1].map((i) => { const m = new THREE.Mesh(geo, mat(i === 1)); m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = i ? 'people cutout' : 'people'; m.castShadow = i === 0; m.receiveShadow = false; if (!i) m.customDepthMaterial = dm; m.onBeforeRender = () => this._arm(i, m.material); m.onAfterRender = () => this._disarm(); this.scene.add(m); return m; });
    const m = this.meshes[0]; m.onBeforeShadow = () => { const c = Shadows.cascade; this._arm(c < 0 || c > 2 ? -1 : 2 + c, dm); }; m.onAfterShadow = () => this._disarm();
  }
  _part(name, p, layer) { const id = this.parts.length; this.partId[name] = id; const L = p.lods; this.parts.push({ name, lods: [0, 1, 2, 3].map((i) => L[Math.min(i, L.length - 1)]), cut: !!p.cut, layer: p.layer ?? -1, mpt: layer ? layer.mpt : 0.001, a: PAL[p.pal?.[0]] ?? 0, b: PAL[p.pal?.[1]] ?? 1, t: PAL[p.pal?.[2]] ?? 2, extra: p.extra ?? 0, flatFrom: p.flatFrom ?? 9, noShadow: !!p.noShadow, minLod: p.minLod ?? 3, shadowLod: p.shadowLod ?? 1, colors: p.colors }); return id; }

  /** For one draw call the instanced draw entry point runs the prepared list. Restored right after. */
  _arm(pass, mat) {
    const gl = this.gl, d = pass < 0 ? null : this.draws[pass], u = mat.userData.uniforms; if (d) { u.uBase.value = d.base; mat.uniformsNeedUpdate = true; } const md = this.md, self = this;
    gl.drawElementsInstanced = function (mode, count, type) { if (!d || !d.n) return; if (md) { md.multiDrawElementsInstancedWEBGL(mode, d.counts, 0, type, d.offs, 0, d.inst, 0, d.n); return; } const pr = gl.getParameter(gl.CURRENT_PROGRAM), loc = (self.locs ||= new Map()).get(pr) ?? gl.getUniformLocation(pr, 'uDrawId'); self.locs.set(pr, loc); for (let i = 0; i < d.n; i++) { gl.uniform1i(loc, i); WebGL2RenderingContext.prototype.drawElementsInstanced.call(gl, mode, d.counts[i], type, d.offs[i], d.inst[i]); } };
  }
  _disarm() { delete this.gl.drawElementsInstanced; }

  add(look, tier = 'npc') { const s = new Slot(this, look, tier); this.slots.push(s); return s; }
  remove(slot) { const i = this.slots.indexOf(slot); if (i >= 0) this.slots.splice(i, 1); if (slot.row >= 0) { this.free.push(slot.row); slot.row = -1; } }

  update(camera, dt) {
    if (!this.ready) return; const t0 = performance.now(), D = this.data, cam = camera.position, ox = Math.round(cam.x / 16) * 16, oy = Math.round(cam.y / 16) * 16, oz = Math.round(cam.z / 16) * 16; _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv, camera.coordinateSystem, camera.reversedDepth);
    const zoom = Math.tan((camera.fov || 60) * Math.PI / 360) / Math.tan(Math.PI / 6) / this.lodBias, Q = this.queue; for (const q of Q) q.n = 0; let itemTexel = (TABLE_ROWS + MAX_PEOPLE) * ROW, shown = 0, dirtyRows = 0; this.tex.clearUpdateRanges();
    if (!this.taken) { this.taken = 0; }
    for (let si = 0; si < this.slots.length; si++) {
      const s = this.slots[si]; if (!s.visible) { s.lod = -1; continue; } const dx = s.x - cam.x, dy = s.y + 0.9 - cam.y, dz = s.z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), ld = LOD_D[s.tier] || LOD_D.npc, e = d * zoom; if (e > ld[3]) { s.lod = -1; continue; }
      _sp.center.set(s.x, s.y + 0.9, s.z); _sp.radius = 1.9; const seen = _fr.intersectsSphere(_sp), near = d < 60; if (!seen && !near) { s.lod = -1; continue; }
      let lod = s.lod; const want = s.forceLod >= 0 ? s.forceLod : e < ld[0] ? 0 : e < ld[1] ? 1 : e < ld[2] ? 2 : 3; if (lod < 0 || !s.shown) { lod = want; s.prev = -1; } else if (want !== lod && s.prev < 0) { const edge = ld[Math.min(want, lod)]; if (Math.abs(e - edge) > edge * 0.04) { s.prev = lod; s.fade = 0; lod = want; } } s.lod = lod; s.shown = seen; if (s.prev >= 0) { s.fade += dt / 0.28; if (s.fade >= 1) s.prev = -1; }
      if (s.row < 0) { s.row = this.free.length ? this.free.pop() : this.taken < MAX_PEOPLE ? this.taken++ : -1; if (s.row < 0) continue; s.dirty = true; s.ox = 1e9; }
      const row = (TABLE_ROWS + s.row) * ROW, f = s.face, fk = f.blink * 7.3 + f.mouth * 13.1 + f.smile * 3.7 + f.brow * 5.9 + f.lookX * 11.3 + f.lookY * 17.9 + f.cold * 23.7 + (f.pucker || 0) * 29.3; if (s.dirty || s.ox !== ox || s.oy !== oy || s.oz !== oz || s.lastFace !== fk) { this._pose(s, row * 4, ox, oy, oz); s.ox = ox; s.oy = oy; s.oz = oz; s.dirty = false; s.lastFace = fk; dirtyRows++; if (dirtyRows <= 24) this.tex.addUpdateRange(row * 4, (PX.morph + MORPHS / 4) * 4); }
      shown++; const P = s.parts, sd = s.seed; for (let i = 0; i < P.length; i++) { const p = P[i], pt = this.parts[p]; if (!pt || lod > pt.minLod) continue; if (seen) { if (s.prev >= 0) { this._put(1, p * 4 + s.prev, row, -Math.max(s.fade, 0.004), sd, 0); this._put(1, p * 4 + lod, row, Math.max(s.fade, 0.004), sd, 0); } else this._put(pt.cut ? 1 : 0, p * 4 + lod, row, 0, sd, 0); }
        if (near && !pt.noShadow) { if (d < 24) this._put(2, p * 4 + Math.max(pt.shadowLod, Math.min(3, lod + 1)), row, 0, sd, 0); this._put(3, p * 4 + Math.max(2, lod), row, 0, sd, 0); } if (!pt.noShadow && d < 200) this._put(4, p * 4 + 3, row, 0, sd, 0); }
      const its = s.items; if (its.length && lod < 3) for (let i = 0; i < its.length; i++) { const it = its[i], p = this.partId['item:' + it.name]; if (p === undefined) continue; if (itemTexel + ITEM_PX > ROWS * ROW) break; const o = itemTexel * 4, m = it.m; D[o] = m[0]; D[o + 1] = m[4]; D[o + 2] = m[8]; D[o + 3] = m[12] - ox; D[o + 4] = m[1]; D[o + 5] = m[5]; D[o + 6] = m[9]; D[o + 7] = m[13] - oy; D[o + 8] = m[2]; D[o + 9] = m[6]; D[o + 10] = m[10]; D[o + 11] = m[14] - oz; const pt = this.parts[p], df = pt.colors || DEF; lin(it.c1 ?? df[0], D, o + 12); lin(it.c2 ?? df[1], D, o + 16); lin(df[2], D, o + 20); if (seen) this._put(pt.cut ? 1 : 0, p * 4 + lod, itemTexel, 0, 0, 1); if (near && !pt.noShadow) { if (d < 24) this._put(2, p * 4 + Math.max(1, lod), itemTexel, 0, 0, 1); this._put(3, p * 4 + 2, itemTexel, 0, 0, 1); } itemTexel += ITEM_PX; }
    }
    this._lists(); const st = this.stats; st.people = shown;
    if (dirtyRows > 24) { this.tex.clearUpdateRanges(); } else { for (let r = 0; r * ROW < this.used; r++) this.tex.addUpdateRange(r * ROW * 4, Math.min(ROW, this.used - r * ROW) * 4); const b = (TABLE_ROWS + MAX_PEOPLE) * ROW; for (let r = b; r < itemTexel; r += ROW) this.tex.addUpdateRange(r * 4, Math.min(ROW, itemTexel - r) * 4); } this.tex.needsUpdate = true;
    for (const m of this.meshes) { m.matrix.makeTranslation(ox, oy, oz); m.matrixWorld.copy(m.matrix); m.visible = this.draws[0].n + this.draws[1].n > 0; } this.stats.cpu = performance.now() - t0;
  }
  _put(pass, bucket, row, fade, seed, item) { const q = this.queue[pass], i = q.n; if (i >= 4096) return; q.part[i] = bucket; q.row[i] = row; q.fade[i] = fade; q.seed[i] = seed; q.item[i] = item; q.n++; this.count[pass * this.nb + bucket]++; }
  /** counting sort of the queues into draws plus instance records */
  _lists() {
    const D = this.data, C = this.count, nb = this.nb; let at = 0, draws = 0, insts = 0, tris = 0;
    for (let p = 0; p < PASSES; p++) {
      const d = this.draws[p], q = this.queue[p], co = p * nb; d.n = 0; d.base = at; for (let b = 0; b < nb; b++) if (C[co + b]) d.n++; let inst = at + d.n * 2, k = 0; if (inst + q.n > TABLE_ROWS * ROW) { d.n = 0; C.fill(0, co, co + nb); continue; }
      for (let b = 0; b < nb; b++) { const c = C[co + b]; if (!c) continue; const pt = this.parts[b >> 2], l = pt.lods[b & 3], o = (at + k * 2) * 4; d.counts[k] = l[1]; d.offs[k] = l[0] * 4; d.inst[k] = c; D[o] = inst; D[o + 1] = (b & 3) >= pt.flatFrom ? -1 : pt.layer; D[o + 2] = pt.mpt; D[o + 3] = pt.extra; D[o + 4] = b & 3; D[o + 5] = pt.a; D[o + 6] = pt.b; D[o + 7] = pt.t; this.start[co + b] = inst; inst += c; C[co + b] = 0; k++; if (p < 2) tris += l[1] / 3 * c; }
      for (let i = 0; i < q.n; i++) { const o = this.start[co + q.part[i]]++ * 4; D[o] = q.row[i]; D[o + 1] = q.fade[i]; D[o + 2] = q.seed[i]; D[o + 3] = q.item[i]; } at = inst; draws += d.n; insts += q.n;
    } this.used = at; const st = this.stats; st.draws = draws; st.instances = insts; st.tris = tris;
  }
  /** skin matrices, helper joints, palette and face values of one person */
  _pose(s, o, ox, oy, oz) {
    const D = this.data, w = s.world; for (let b = 0; b < NB; b++) { const i = b * 16, r = REST[b]; put(D, o + b * 12, w[i], w[i + 1], w[i + 2], w[i + 4], w[i + 5], w[i + 6], w[i + 8], w[i + 9], w[i + 10], w[i + 12] - ox, w[i + 13] - oy, w[i + 14] - oz, r, s.scale, b); }
    helpers(D, o, w, s.scale, ox, oy, oz);
    D.set(s.pal, o + P0 * 4); let k = o + PX.body * 4; const f = s.face; D[k] = s.print; D[k + 1] = s.body[0]; D[k + 2] = s.body[1]; D[k + 3] = s.seed; k = o + PX.face * 4; D[k] = f.blink; D[k + 1] = f.mouth; D[k + 2] = f.smile; D[k + 3] = f.brow; k = o + PX.look * 4; D[k] = f.lookX; D[k + 1] = f.lookY; D[k + 2] = f.cold; D[k + 3] = s.body[2]; k = o + PX.beard * 4; for (let i = 0; i < 4; i++) D[k + i] = s.beard[i]; k = o + PX.morph * 4; D.set(s.morph, k); expression(f, s.lid, D, k);
  }
  _morphs(g, meta) { const m = buildShapes(g, meta), t = new THREE.DataTexture(m.data, m.width, m.height, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.uniforms.tMorph.value = t; this.uniforms.uHeads.value.set(m.base, m.count, 0, 0); }
  dispose() { for (const m of this.meshes || []) { this.scene.remove(m); m.material.dispose(); } this.geometry?.dispose(); for (const k of ['tPeople', 'tMorph', 'tGar', 'tMask', 'tTile']) this.uniforms[k].value?.dispose(); }
}
const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), DEF = [0x2a2c30, 0x8a8d92, 0x17181a];

/** writes R * S * T(-rest) + t as three rows */
function put(D, o, ax, ay, az, bx, by, bz, cx, cy, cz, tx, ty, tz, r, S, b) {
  let x = S[b * 3], y = S[b * 3 + 1], z = S[b * 3 + 2]; const sg = SLANT[b]; if (sg) { const h = (x - 1) * 0.5, X = ax, Y = ay, Z = az; ax = X * (1 + h) + bx * h * sg; ay = Y * (1 + h) + by * h * sg; az = Z * (1 + h) + bz * h * sg; bx = bx * (1 + h) + X * h * sg; by = by * (1 + h) + Y * h * sg; bz = bz * (1 + h) + Z * h * sg; z = x; x = y = 1; } ax *= x; ay *= x; az *= x; bx *= y; by *= y; bz *= y; cx *= z; cy *= z; cz *= z; D[o] = ax; D[o + 1] = bx; D[o + 2] = cx; D[o + 3] = tx - ax * r[0] - bx * r[1] - cx * r[2]; D[o + 4] = ay; D[o + 5] = by; D[o + 6] = cy; D[o + 7] = ty - ay * r[0] - by * r[1] - cy * r[2]; D[o + 8] = az; D[o + 9] = bz; D[o + 10] = cz; D[o + 11] = tz - az * r[0] - bz * r[1] - cz * r[2]; }
/** bones along the slanted arms: +1 left, -1 right; their thickness factor acts across that axis */
const SLANT = new Int8Array(BONES); for (const [n, s] of [['L', 1], ['R', -1]]) { for (const b of ['arm', 'fore']) SLANT[BI[b + n]] = s; } for (let i = 26; i < 34; i++) SLANT[i] = i & 1 ? -1 : 1;
const R9 = new Float64Array(9), Q9 = new Float64Array(9);
/** rotation halfway between two world matrices (normalised sum of the axes), times the uniform scale */
function halfway(w, a, b, out) { let x0 = w[a] + w[b], x1 = w[a + 1] + w[b + 1], x2 = w[a + 2] + w[b + 2], y0 = w[a + 4] + w[b + 4], y1 = w[a + 5] + w[b + 5], y2 = w[a + 6] + w[b + 6]; const s = Math.hypot(w[a], w[a + 1], w[a + 2]) || 1; let l = 1 / (Math.hypot(x0, x1, x2) || 1); x0 *= l; x1 *= l; x2 *= l; const d = x0 * y0 + x1 * y1 + x2 * y2; y0 -= x0 * d; y1 -= x1 * d; y2 -= x2 * d; l = 1 / (Math.hypot(y0, y1, y2) || 1); y0 *= l; y1 *= l; y2 *= l; out[0] = x0 * s; out[1] = x1 * s; out[2] = x2 * s; out[3] = y0 * s; out[4] = y1 * s; out[5] = y2 * s; out[6] = (x1 * y2 - x2 * y1) * s; out[7] = (x2 * y0 - x0 * y2) * s; out[8] = (x0 * y1 - x1 * y0) * s; }
const H = { shoulder: 26, armTw: 28, elbow: 30, foreTw: 32, hip: 34, knee: 36, skirtF: 38, skirtB: 40, neckHalf: 42, hood: 43, fing2: 44 };
const JL = ['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'fingers'].map((n) => [BI[n + 'L'] * 16, BI[n + 'R'] * 16]), RL = (n) => [REST[BI[n + 'L']], REST[BI[n + 'R']]], RA = RL('arm'), RF = RL('fore'), RH = RL('hand'), RT = RL('thigh'), RS = RL('shin'), RG = RL('fingers'), S2F = 0.041, PIP = RG.map((r, k) => [r[0] + (k ? -1 : 1) * (S2F - 0.006) * S2, r[1] - (S2F + 0.006) * S2, r[2]]);
const HB = BI.hips * 16, CB = BI.chest * 16, NBn = BI.neck * 16, HD = BI.head * 16, W16 = new Float64Array(16);
function helpers(D, o, w, S, ox, oy, oz) {
  const put9 = (b, m, tx, ty, tz, r) => put(D, o + b * 12, m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], tx - ox, ty - oy, tz - oz, r, S, b), sc = Math.hypot(w[HB], w[HB + 1], w[HB + 2]) || 1;
  for (let k = 0; k < 2; k++) {
    const sg = k ? -1 : 1, cl = JL[0][k], ar = JL[1][k], fo = JL[2][k], ha = JL[3][k], th = JL[4][k], sh = JL[5][k];
    // upper arm without its own twist: chest orientation swung onto the arm direction
    swing(w, cl, ar, sg * S2, -S2, 0, R9); put9(H.armTw + k, R9, w[ar + 12], w[ar + 13], w[ar + 14], RA[k]); for (let i = 0; i < 9; i++) W16[i < 3 ? i : i < 6 ? i + 1 : i + 2] = R9[i]; half2(w, cl, W16, Q9, sc); put9(H.shoulder + k, Q9, w[ar + 12], w[ar + 13], w[ar + 14], RA[k]);
    halfway(w, ar, fo, R9); put9(H.elbow + k, R9, w[fo + 12], w[fo + 13], w[fo + 14], RF[k]);
    // forearm twist: the hand's turn about the forearm, halved
    twistHalf(w, fo, ha, sg * S2, -S2, 0, R9, sc); put9(H.foreTw + k, R9, w[fo + 12], w[fo + 13], w[fo + 14], RF[k]);
    halfway(w, HB, th, R9); put9(H.hip + k, R9, w[th + 12], w[th + 13], w[th + 14], RT[k]); halfway(w, th, sh, R9); put9(H.knee + k, R9, w[sh + 12], w[sh + 13], w[sh + 14], RS[k]);
    { const h = ha, g = JL[6][k], i = 1 / (sc * sc), p = PIP[k], r = RG[k], q0 = p[0] - r[0], q1 = p[1] - r[1], q2 = p[2] - r[2]; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 3; j++) { const rel = (w[h] * 0 + w[h + j * 4] * w[g + a * 4] + w[h + j * 4 + 1] * w[g + a * 4 + 1] + w[h + j * 4 + 2] * w[g + a * 4 + 2]) * i; v += w[g + j * 4 + c] * rel; } R9[a * 3 + c] = v; } put9(H.fing2 + k, R9, w[g + 12] + w[g] * q0 + w[g + 4] * q1 + w[g + 8] * q2, w[g + 13] + w[g + 1] * q0 + w[g + 5] * q1 + w[g + 9] * q2, w[g + 14] + w[g + 2] * q0 + w[g + 6] * q1 + w[g + 10] * q2, p); }
    // hanging panels: the front follows a thigh that swings forward, the back one that swings back; both lean with the pelvis only a little
    const ux = -w[th + 4], uy = -w[th + 5], uz = -w[th + 6], hy = -(w[HB + 4] * ux + w[HB + 5] * uy + w[HB + 6] * uz) / (sc * sc), hz = (w[HB + 8] * ux + w[HB + 9] * uy + w[HB + 10] * uz) / (sc * sc), hx = (w[HB] * ux + w[HB + 1] * uy + w[HB + 2] * uz) / (sc * sc), flex = Math.atan2(hz, hy), ab = Math.asin(Math.max(-1, Math.min(1, hx))); panel(w, Math.max(flex, -0.06) * 0.98, ab, R9); put9(H.skirtF + k, R9, w[th + 12], w[th + 13], w[th + 14], RT[k]); panel(w, Math.min(flex * (flex < 0 ? 1 : 0.12), 0.35), ab, R9); put9(H.skirtB + k, R9, w[th + 12], w[th + 13], w[th + 14], RT[k]);
  }
  halfway(w, CB, HD, R9); put9(H.neckHalf, R9, w[NBn + 12], w[NBn + 13], w[NBn + 14], REST[BI.neck]); D.copyWithin(o + H.hood * 12, o + BI.chest * 12, o + BI.chest * 12 + 12);
}
/** rotates the pelvis frame by flexion f (forward) and side swing a */
function panel(w, f, a, out) { const c = Math.cos(f), s = Math.sin(f), ca = Math.cos(a), sa = Math.sin(a), X = HB, Y = HB + 4, Z = HB + 8; for (let i = 0; i < 3; i++) { const x = w[X + i], y = w[Y + i], z = w[Z + i], y1 = y * c - z * s, z1 = y * s + z * c; out[i] = x * ca + y1 * sa; out[3 + i] = y1 * ca - x * sa; out[6 + i] = z1; } }
/** parent orientation turned the short way so that the rest axis a points where the child's does */
function swing(w, p, c, ax, ay, az, out) {
  const s = Math.hypot(w[p], w[p + 1], w[p + 2]) || 1, i = 1 / s, px = (w[p] * ax + w[p + 4] * ay + w[p + 8] * az) * i, py = (w[p + 1] * ax + w[p + 5] * ay + w[p + 9] * az) * i, pz = (w[p + 2] * ax + w[p + 6] * ay + w[p + 10] * az) * i, qx = (w[c] * ax + w[c + 4] * ay + w[c + 8] * az) * i, qy = (w[c + 1] * ax + w[c + 5] * ay + w[c + 9] * az) * i, qz = (w[c + 2] * ax + w[c + 6] * ay + w[c + 10] * az) * i;
  const vx = py * qz - pz * qy, vy = pz * qx - px * qz, vz = px * qy - py * qx, d = px * qx + py * qy + pz * qz, k = 1 / (1 + Math.max(d, -0.985)); for (let j = 0; j < 3; j++) { const x = w[p + j * 4], y = w[p + j * 4 + 1], z = w[p + j * 4 + 2], e = (vx * x + vy * y + vz * z) * k; out[j * 3] = x * d + (vy * z - vz * y) + vx * e; out[j * 3 + 1] = y * d + (vz * x - vx * z) + vy * e; out[j * 3 + 2] = z * d + (vx * y - vy * x) + vz * e; }
}
function half2(w, a, B, out, s) { let x0 = w[a] + B[0], x1 = w[a + 1] + B[1], x2 = w[a + 2] + B[2], y0 = w[a + 4] + B[4], y1 = w[a + 5] + B[5], y2 = w[a + 6] + B[6], l = 1 / (Math.hypot(x0, x1, x2) || 1); x0 *= l; x1 *= l; x2 *= l; const d = x0 * y0 + x1 * y1 + x2 * y2; y0 -= x0 * d; y1 -= x1 * d; y2 -= x2 * d; l = 1 / (Math.hypot(y0, y1, y2) || 1); y0 *= l; y1 *= l; y2 *= l; out[0] = x0 * s; out[1] = x1 * s; out[2] = x2 * s; out[3] = y0 * s; out[4] = y1 * s; out[5] = y2 * s; out[6] = (x1 * y2 - x2 * y1) * s; out[7] = (x2 * y0 - x0 * y2) * s; out[8] = (x0 * y1 - x1 * y0) * s; }
/** forearm frame turned half as far about its axis as the hand is */
function twistHalf(w, f, h, ax, ay, az, out, s) {
  const i = 1 / s, Ax = (w[f] * ax + w[f + 4] * ay + w[f + 8] * az) * i, Ay = (w[f + 1] * ax + w[f + 5] * ay + w[f + 9] * az) * i, Az = (w[f + 2] * ax + w[f + 6] * ay + w[f + 10] * az) * i, zx = w[f + 8] * i, zy = w[f + 9] * i, zz = w[f + 10] * i; let hx = w[h + 8] * i, hy = w[h + 9] * i, hz = w[h + 10] * i; const d = hx * Ax + hy * Ay + hz * Az; hx -= Ax * d; hy -= Ay * d; hz -= Az * d; let l = Math.hypot(hx, hy, hz); if (l < 0.05) { for (let j = 0; j < 9; j++) out[j] = w[f + (j < 3 ? j : j < 6 ? j + 1 : j + 2)]; return; } l = 1 / l; hx = hx * l + zx; hy = hy * l + zy; hz = hz * l + zz; l = Math.hypot(hx, hy, hz); if (l < 0.15) { hx = zx; hy = zy; hz = zz; l = 1; } hx /= l; hy /= l; hz /= l;
  const c = zx * hx + zy * hy + zz * hz, sn = (zy * hz - zz * hy) * Ax + (zz * hx - zx * hz) * Ay + (zx * hy - zy * hx) * Az; for (let j = 0; j < 3; j++) { const q = f + j * 4, x = w[q], y = w[q + 1], z = w[q + 2], e = (Ax * x + Ay * y + Az * z) * (1 - c); out[j * 3] = x * c + (Ay * z - Az * y) * sn + Ax * e; out[j * 3 + 1] = y * c + (Az * x - Ax * z) * sn + Ay * e; out[j * 3 + 2] = z * c + (Ax * y - Ay * x) * sn + Az * e; }
}
export { sat, H as HELPERS };
