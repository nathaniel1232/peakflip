// Hair and fur strips are stored as one centre point and one side vector per row; the vertices are made again at load.
// Shared by tools/bake-people.mjs (packStrips) and people.js (unpackStrips). 1 position unit = 2.048 m / 32767.
const UNIT = 2.048 / 32767, SIDE = 0.00016, HEAD = 4, NECK = 42, CHEST = 2, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, i8 = (v) => Math.max(-127, Math.min(127, Math.round(v)));
export const STRIP_SECTIONS = ['st', 'sm', 'sw', 'rc', 'rs', 'rn', 'ra'];

/** parts: [{ base, strips: [{ base, m, ac, v0, rnd, mat, kind, w }], rows: { C, S, N, A } }] -> typed arrays */
export function packStrips(parts) {
  let ns = 0, nr = 0, nw = 0; for (const p of parts) for (const s of p.strips) { ns++; nr += s.m; if (s.kind === 2) nw++; } const st = new Int32Array(ns), sm = new Uint8Array(ns * 6), sw = new Uint8Array(nw * 8), rc = new Int16Array(nr * 3), rs = new Int8Array(nr * 3), rn = new Int8Array(nr * 3), ra = new Uint8Array(nr); let a = 0, r = 0, w = 0, last = 0;
  for (const p of parts) { let q = 0; for (const s of p.strips) { const abs = p.base + s.base; st[a] = abs - last; last = abs; [s.m, s.ac, s.v0 * 255, s.rnd * 255, s.mat, s.kind].forEach((v, i) => { sm[ns * i + a] = Math.round(v); }); if (s.kind === 2) { sw.set(s.w, w * 8); w++; } a++; const pr = [0, 0, 0]; for (let i = 0; i < s.m; i++, r++, q++) { for (let c = 0; c < 3; c++) { const v = Math.round(p.rows.C[q * 3 + c] / UNIT); rc[c * nr + r] = v - pr[c]; pr[c] = v; rs[c * nr + r] = i8(p.rows.S[q * 3 + c] / SIDE); rn[c * nr + r] = i8(p.rows.N[q * 3 + c] * 127); } ra[r] = Math.round(p.rows.A[q] * 255); } } }
  return { st, sm, sw, rc, rs, rn, ra };
}
/** g: the unpacked, interleaved vertex arrays { pos, uv, nt, bw, mi } */
export function unpackStrips(g, D) {
  const { st, sm, sw, rc, rs, rn, ra } = D, ns = st.length, nr = ra.length, C = new Float32Array(33 * 3), I = [0, 0, 0, 0], B = [0, 0, 0, 0]; let r = 0, w = 0, at = 0;
  for (let s = 0; s < ns; s++) {
    at += st[s]; const m = sm[s], ac = sm[ns + s], v0 = sm[ns * 2 + s] / 255, rnd = sm[ns * 3 + s], mat = sm[ns * 4 + s], kind = sm[ns * 5 + s]; for (let c = 0; c < 3; c++) { let p = 0; for (let i = 0; i < m; i++) { p += rc[c * nr + r + i]; C[i * 3 + c] = p; } }
    for (let i = 0; i < m; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(m - 1, i + 1) * 3; let tx = C[b] - C[a], ty = C[b + 1] - C[a + 1], tz = C[b + 2] - C[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx = i8(tx / l * 127); ty = i8(ty / l * 127); tz = i8(tz / l * 127); const q = r + i, sx = rs[q] * SIDE, sy = rs[nr + q] * SIDE, sz = rs[2 * nr + q] * SIDE, sl = Math.hypot(sx, sy, sz) || 1e-6, nx = rn[q] / 127, ny = rn[nr + q] / 127, nz = rn[2 * nr + q] / 127, t = i / (m - 1), v = Math.round((v0 + (1 - v0) * t) * 65535);
      for (let k = 0; k < ac; k++) {
        const u = k / (ac - 1), e = u * 2 - 1, up = (1 - e * e) * sl * 0.22, o = at + i * ac + k, o3 = o * 3, px = C[i * 3] + (sx * e + nx * up) / UNIT, py = C[i * 3 + 1] + (sy * e + ny * up) / UNIT, pz = C[i * 3 + 2] + (sz * e + nz * up) / UNIT; g.pos[o3] = px; g.pos[o3 + 1] = py; g.pos[o3 + 2] = pz; const f = e * 0.45 / sl, ax = nx + sx * f, ay = ny + sy * f, az = nz + sz * f, n = 127 / (Math.hypot(ax, ay, az) || 1), o6 = o * 6;
        g.nt[o6] = ax * n; g.nt[o6 + 1] = ay * n; g.nt[o6 + 2] = az * n; g.nt[o6 + 3] = tx; g.nt[o6 + 4] = ty; g.nt[o6 + 5] = tz; g.uv[o * 2] = Math.round(u * 65535); g.uv[o * 2 + 1] = v; g.mi[o * 4] = mat; g.mi[o * 4 + 1] = ra[q]; g.mi[o * 4 + 2] = 64; g.mi[o * 4 + 3] = rnd; const o8 = o * 8;
        if (kind === 2) { for (let c = 0; c < 8; c++) g.bw[o8 + c] = sw[w * 8 + c]; continue; }
        // long hair rests on the shoulders: head -> neck -> chest
        const y = (py * UNIT - 1.664) * 1000, h = kind === 1 ? 1 : ss(-95, -45, y), ch = ss(-120, -175, y); I[0] = HEAD; I[1] = NECK; I[2] = CHEST; B[1] = Math.round((1 - h) * (1 - ch) * 255); B[2] = Math.round((1 - h) * ch * 255); B[0] = 255 - B[1] - B[2]; for (let c = 0; c < 4; c++) { g.bw[o8 + c] = I[c]; g.bw[o8 + 4 + c] = B[c]; }
      }
    } r += m; if (kind === 2) w++;
  }
}
