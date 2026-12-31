// The summer wardrobe: a second set of baked parts (data/summer.*, made by bake/summer.mjs) that is joined to people.json at load.
// Winter clothes nobody wears here lose their pictures, so the graphics card keeps them no more than it must.
const DROP = new Set(['puffer', 'race', 'coat', 'coatw', 'fur', 'fur_pile', 'police', 'dress', 'skipants', 'racepants', 'furhat', 'furhat_pile', 'gog', 'goggles', 'gogglesH', 'gogglesUp', 'gogLens', 'gogLensUp', 'skiboots']);
const HERE = new URL('./data/', import.meta.url).href;

export async function loadSummer() {
  try {
    const r = await fetch(HERE + 'summer.json'); if (!r.ok) return null; const meta = await r.json(); let buf = await (await fetch(HERE + 'summer.bin')).arrayBuffer();
    if (meta.deflate) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); return { meta, buf };
  } catch (e) { console.info('summer clothes not available', e.message); return null; }
}
/** drops unused parts and their layers, then appends the new parts to the table. Call before the pictures are fetched. */
export function joinTable(meta, S) {
  if (!S) return; for (const k of DROP) delete meta.parts[k]; const used = new Set(Object.values(meta.parts).map((p) => p.layer)), map = new Map(), L = []; meta.layers.forEach((l, i) => { if (used.has(i)) { map.set(i, L.length); L.push(l); } }); for (const k in meta.parts) { const p = meta.parts[k]; if (p.layer !== undefined && p.layer >= 0) p.layer = map.get(p.layer); }
  const base = L.length; for (const l of S.meta.layers) L.push({ ...l, url: HERE + l.file }); meta.layers = L; S.base = base; if (meta.parts.shirt) meta.parts.shirt.extra = 31; if (meta.parts.knit) meta.parts.knit.extra = 30;
}
/** appends the vertices. geo = { n, pos, uv, nt, bw, mi, idx } as made by people.js */
export function joinMesh(geo, meta, S) {
  if (!S) return; const n = S.meta.verts, un = (T, k, s, out, at, delta) => { const src = new T(S.buf, S.meta.sections[k][0], S.meta.sections[k][1]); for (let c = 0; c < s; c++) { let p = 0; for (let i = 0, a = c * n; i < n; i++, a++) { p = delta ? p + src[a] : src[a]; out[at + i * s + c] = p; } } }, grow = (T, a, m) => { const b = new T(m); b.set(a); return b; }, v0 = geo.n, i0 = geo.idx.length;
  geo.pos = grow(Int16Array, geo.pos, (v0 + n) * 3); un(Int16Array, 'pos', 3, geo.pos, v0 * 3, true); geo.uv = grow(Uint16Array, geo.uv, (v0 + n) * 2); un(Uint16Array, 'uv', 2, geo.uv, v0 * 2, true); geo.nt = grow(Int8Array, geo.nt, (v0 + n) * 6); un(Int8Array, 'nt', 6, geo.nt, v0 * 6, true); geo.bw = grow(Uint8Array, geo.bw, (v0 + n) * 8); un(Uint8Array, 'bw', 8, geo.bw, v0 * 8, false); geo.mi = grow(Uint8Array, geo.mi, (v0 + n) * 4); un(Uint8Array, 'mi', 4, geo.mi, v0 * 4, false);
  const d = new Int32Array(S.buf, S.meta.sections.idx[0], S.meta.sections.idx[1]); geo.idx = grow(Uint32Array, geo.idx, i0 + d.length); let p = 0; for (let i = 0; i < d.length; i++) geo.idx[i0 + i] = (p += d[i]) + v0; geo.n = v0 + n;
  for (const k in S.meta.parts) { const q = S.meta.parts[k]; meta.parts[k] = { ...q, layer: q.layer + S.base, lods: q.lods.map(([a, c]) => [a + i0, c]) }; } tidy(geo, meta.parts); meta.ids = null;
}
/** Skin that would come through the clothes: the top of the thighs inside shorts is left out, the chest under a tank or a swimsuit goes in by 3 mm. */
function tidy(geo, P) {
  const U = 2.048 / 32767, y = (i) => geo.pos[i * 3 + 1] * U, I = geo.idx, seen = new Set();
  for (const k of ['legM', 'legF']) if (P[k]) for (const l of P[k].lods) { let o = l[0]; const end = l[0] + l[1]; for (let i = l[0]; i < end; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (y(a) > 0.735 && y(b) > 0.735 && y(c) > 0.735) continue; I[o++] = a; I[o++] = b; I[o++] = c; } l[1] = o - l[0]; }
  // the bib trousers sit outside the jersey, the forearm meets the wrist of the hand
  const push = (k, f) => { if (!P[k]) return; for (const [a, c] of P[k].lods) for (let i = a; i < a + c; i++) { const v = I[i]; if (seen.has(v)) continue; seen.add(v); const d = f(Math.abs(geo.pos[v * 3]) * U, y(v)) / U / 127; if (d) for (let q = 0; q < 3; q++) geo.pos[v * 3 + q] += geo.nt[v * 6 + q] * d; } }, st = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  push('oilskin', (x, h) => 0.016 * st(0.74, 0.84, h) * st(1.2, 1.1, h)); for (const k of ['armM', 'armF']) push(k, (x) => -0.008 * st(0.45, 0.53, x));
  if (P.torsoM) for (const l of P.torsoM.lods.slice(0, 2)) flank(geo, l);
  if (P.torsoF) for (const [a, c] of P.torsoF.lods) for (let i = a; i < a + c; i++) { const v = I[i]; if (seen.has(v)) continue; seen.add(v); const k = 0.003 * Math.min(1, Math.max(0, (1.5 - y(v)) / 0.04)) * Math.min(1, Math.max(0, (0.165 - Math.abs(geo.pos[v * 3]) * U) / 0.02)) / U / 127; if (k > 0) for (let q = 0; q < 3; q++) geo.pos[v * 3 + q] -= geo.nt[v * 6 + q] * k; }
}
/** The baked bare chest has a hole in its left side. The right side is turned over and put there. */
function flank(geo, l) {
  const U = 2.048 / 32767, P = geo.pos, I = geo.idx, all = (i, f) => f(I[i]) && f(I[i + 1]) && f(I[i + 2]), X = (v) => P[v * 3] * U, Y = (v) => P[v * 3 + 1] * U, T = [], map = new Map(), src = [], n0 = geo.n;
  const copy = (v) => { let k = map.get(v); if (k === undefined) { k = n0 + src.length; map.set(v, k); src.push(v); } return k; };
  for (let i = l[0]; i < l[0] + l[1]; i += 3) { if (!all(i, (v) => X(v) > 0.075 && Y(v) < 1.245)) T.push(I[i], I[i + 1], I[i + 2]); if (all(i, (v) => X(v) < -0.06 && Y(v) < 1.345)) T.push(copy(I[i]), copy(I[i + 2]), copy(I[i + 1])); }
  const m = src.length, row = (k, s) => { const a = geo[k], b = new a.constructor((n0 + m) * s); b.set(a.subarray(0, n0 * s)); src.forEach((v, i) => { for (let c = 0; c < s; c++) b[(n0 + i) * s + c] = a[v * s + c]; }); geo[k] = b; }; row('pos', 3); row('uv', 2); row('nt', 6); row('bw', 8); row('mi', 4);
  const other = (b) => (b >= 26 && b <= 35 && b & 1 ? b - 1 : b >= 14 && b <= 23 ? b - 10 : b); for (let v = n0; v < n0 + m; v++) { geo.pos[v * 3] *= -1; geo.nt[v * 6] *= -1; geo.nt[v * 6 + 3] *= -1; for (let c = 0; c < 4; c++) geo.bw[v * 8 + c] = other(geo.bw[v * 8 + c]); }
  const J = new Uint32Array(I.length + T.length); J.set(I); J.set(T, I.length); l[0] = I.length; l[1] = T.length; geo.idx = J; geo.n = n0 + m;
}
