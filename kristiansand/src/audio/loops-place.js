// Sound that belongs to places: sea, harbour, rain, trees, birds in the morning, town, rooms, water along a hull, tyres on the road.
import { PI, TAU, buf, nz, white, pink, brown, filt, sweep, env, mix, norm, ring, tone, grains, seam, drive } from './dsp.js';

export function place({ raw, loop, plain, wander, S, sat, sm }) {
  const L = 16000; // most of it is dull anyway: half the memory
  /** One wave on the shore: swells, breaks, runs back. */
  const wave = (r, len, hiss) => { const d = nz(len, r, L, ['lp', 900, 0.5]), h = nz(len, r, L, ['bp', hiss, 0.4]), b = 0.32 + r() * 0.1; env(d, [[0, 0], [len * b, 1], [len * (b + 0.12), 0.7], [len, 0]], L); env(h, [[0, 0], [len * b * 0.8, 0.12], [len * (b + 0.05), 1], [len * (b + 0.3), 0.4], [len, 0]], L); return mix(d, h, 0.8, 0, L); };
  raw('surf', -20, L, (r) => { const d = buf(19, L); for (let t = 0; t < 14.5; t += r.r(2.3, 3.6)) mix(d, wave(r, r.r(3.8, 5.2), r.r(1900, 3100)), r.r(0.5, 1), t, L); mix(d, filt(brown(buf(19, L), r), 'lp', 260, 0.6, L), 0.22, 0, L); return seam(d, 3, L); });
  raw('swell', -26, L, (r) => { const d = filt(brown(buf(13, L), r, 1.3), 'bp', 170, 0.4, L); wander(d, r, L, 0.35, 0.25); const h = nz(13, r, L, ['bp', 620, 0.4]); wander(h, r, L, 0.5, 0.1); mix(d, h, 0.5, 0, L); return seam(d, 1.6, L); });
  raw('lapping', -28, L, (r) => { const d = buf(11, L); for (let t = 0; t < 9.8; t += r.r(0.35, 1.1)) { const f = r.r(260, 560), l = r.r(0.3, 0.8), w = nz(l, r, L, ['bp', f, 0.9]); mix(d, env(w, [[0, 0], [l * 0.3, 1], [l, 0]], L), r.r(0.3, 1), t, L); for (let j = 0; j < 3; j++) { const q = r.r(320, 900); tone(d, (x) => q * (1 + 5 * x), (x) => 0.12 * Math.exp(-x * 55), 'sin', t + r() * l, 0.07, L); } } return seam(d, 1.2, L); });
  loop('sea_shore', ['surf', 'swell'], 9, (o, out) => { out[0][0] = o.vol * (o.p1 ?? 1); out[0][1] = o.rate; out[1][0] = o.vol * 0.9; out[1][1] = 1; return 0; }, { far: 330 }); // p1: 1 beach, 0 calm fjord
  loop('sea_quay', ['lapping', 'swell'], 5, (o, out) => { out[0][0] = o.vol; out[0][1] = o.rate; out[1][0] = o.vol * 0.55; out[1][1] = 1; return 0; }, { far: 160 });
  raw('under', -26, L, (r) => { const d = filt(brown(buf(8, L), r, 1.4), 'lp', 210, 0.7, L); wander(d, r, L, 0.6, 0.4); for (let i = 0; i < 26; i++) { const f = r.x(160, 480), t = r() * 7.2; tone(d, (x) => f * (1 + 4 * x), (x) => 0.1 * Math.exp(-x * 34), 'sin', t, 0.1, L); } return seam(d, 0.8, L); });
  loop('underwater', ['under'], 0, plain);

  // ---- water along a hull, a jet, a paddle wheel of spray ----
  raw('rush', -18, S, (r) => { const d = nz(4.4, r, S, ['bp', 950, 0.35], ['hs', 3800, 0.7, -4]); wander(d, r, S, 11, 0.55); const s = nz(4.4, r, S, ['hp', 2800]); wander(s, r, S, 16, 0.2); mix(d, s, 0.35, 0, S); mix(d, filt(brown(buf(4.4, S), r), 'bp', 210, 0.6, S), 0.9, 0, S); return seam(d, 0.4, S); });
  loop('water_rush', ['rush'], 5, (o, out) => { out[0][0] = o.vol; out[0][1] = o.rate; return 900 + 8000 * sat(o.vol * 1.4); }, { far: 240 });

  // ---- weather ----
  raw('rain_far', -24, L, (r) => { const d = nz(7, r, L, ['bp', 2600, 0.35]); wander(d, r, L, 1.4, 0.7); return seam(d, 0.8, L); });
  raw('rain_near', -23, S, (r) => { const d = nz(5.3, r, S, ['hp', 2600], ['lp', 9000]); for (let i = 0; i < d.length; i++) d[i] *= 0.2; grains(d, r, { t0: 0, t1: 5.27, n: 1700, f0: 1700, f1: 7600, len: [0.0007, 0.0026], a: 0.4, sr: S }); for (let i = 0; i < 150; i++) { const f = r.x(500, 1700); tone(d, (x) => f * (1 + 6 * x), (x) => 0.1 * Math.exp(-x * 90), 'sin', r() * 5.2, 0.04, S); } return seam(d, 0.4, S); });
  raw('rain_roof', -25, L, (r) => { const d = nz(6, r, L, ['bp', 700, 0.4]); for (let i = 0; i < d.length; i++) d[i] *= 0.35; grains(d, r, { t0: 0, t1: 5.95, n: 900, f0: 260, f1: 1500, len: [0.0015, 0.006], a: 0.4, sr: L }); return seam(d, 0.6, L); });
  loop('rain_loop', ['rain_far', 'rain_near', 'rain_roof'], 0, (o, out) => { const v = o.vol, in_ = o.p1 || 0; out[0][0] = v * (1 - 0.7 * in_); out[1][0] = v * sm(0.15, 0.8, v) * (1 - in_); out[2][0] = v * in_ * 1.3; for (const q of out) q[1] = 1; return 0; });

  // ---- wind in leaves, needles, wires ----
  raw('leaves', -25, S, (r) => { const d = nz(9.5, r, S, ['bp', 3100, 0.35]); wander(d, r, S, 0.45, 0.12); wander(d, r, S, 7, 0.7); const l = nz(9.5, r, S, ['bp', 900, 0.4]); wander(l, r, S, 0.45, 0.1); return seam(mix(d, l, 0.5, 0, S), 1.2, S); });
  raw('needles', -27, L, (r) => { const d = nz(10, r, L, ['bp', 720, 0.5]); wander(d, r, L, 0.32, 0.1); const h = nz(10, r, L, ['bp', 1800, 0.6]); wander(h, r, L, 0.4, 0.05); return seam(mix(d, h, 0.6, 0, L), 1.2, L); });
  loop('trees_loop', ['leaves', 'needles'], 0, (o, out) => { const pine = o.p1 ?? 0.5; out[0][0] = o.vol * (1 - 0.7 * pine); out[1][0] = o.vol * (0.4 + 0.6 * pine); out[0][1] = o.rate; out[1][1] = o.rate; return 1400 + 9000 * sat(o.vol * 1.5); });

  // ---- birds in the early morning: blackbird, tits, wood pigeon, all far away ----
  raw('chorus', -29, 24000, (r) => {
    const sr = 24000, N = 16, d = buf(N, sr), sing = (at, f0, n, g) => { let t = at; for (let i = 0; i < n; i++) { const f = f0 * r.r(0.75, 1.35), l = r.r(0.09, 0.26), sl = r.r(-0.5, 0.6), wob = r() < 0.3 ? r.r(18, 40) : 0; tone(d, (x) => f * (1 + sl * x / l * 0.35) * (1 + (wob ? 0.05 * Math.sin(x * wob * TAU) : 0)), (x) => g * Math.sin(Math.min(1, x / l) * PI), 'sin', t, l, sr); t += l * r.r(0.9, 1.4); } };
    for (let t = 0.2; t < N - 2.6; t += r.r(2, 3.4)) sing(t, 2100, 6 + Math.floor(r() * 5), r.r(0.1, 0.2)); for (let t = 0.7; t < N - 1.5; t += r.r(1.3, 2.7)) { const f = r.r(4300, 5400), g = r.r(0.03, 0.09); for (let k = 0; k < 4; k++) { tone(d, f, (x) => g * Math.sin(Math.min(1, x / 0.08) * PI), 'sin', t + k * 0.27, 0.08, sr); tone(d, f * 0.77, (x) => g * Math.sin(Math.min(1, x / 0.1) * PI), 'sin', t + k * 0.27 + 0.11, 0.1, sr); } }
    for (let t = 1.5; t < N - 3; t += r.r(5, 7)) [[0, 0.24], [0.36, 0.42], [0.86, 0.3], [1.3, 0.2], [1.58, 0.2]].forEach(([a, l]) => tone(d, (x) => 465 - 30 * x, (x) => 0.12 * Math.sin(Math.min(1, x / l) * PI), 'tri', t + a, l, sr)); return seam(d, 1.4, sr);
  });
  loop('birds_loop', ['chorus'], 0, plain);
  raw('crickets', -34, 24000, (r) => { const sr = 24000, d = buf(8, sr); for (let v = 0; v < 6; v++) { const f = r.r(4300, 5600), g = r.r(0.05, 0.16); for (let t = r() * 0.6; t < 7.8; t += r.r(0.5, 0.72)) for (let k = 0; k < 4; k++) tone(d, f, (x) => g * Math.sin(Math.min(1, x / 0.022) * PI), 'sin', t + k * 0.034, 0.022, sr); } return seam(d, 0.6, sr); });
  loop('night_loop', ['crickets', 'needles'], 0, (o, out) => { out[0][0] = o.vol; out[0][1] = 1; out[1][0] = o.vol * 0.5; out[1][1] = 0.9; return 0; });

  // ---- town ----
  raw('town', -30, L, (r) => { const d = filt(brown(buf(14, L), r), 'bp', 170, 0.4, L); wander(d, r, L, 0.35, 0.35); for (let i = 0; i < 7; i++) { const l = r.r(2.4, 4), m = nz(l, r, L, ['bp', r.r(320, 800), 0.5]); mix(d, env(m, [[0, 0], [l / 2, 1], [l, 0]], L), 0.3, r() * 9.5, L); } return seam(d, 1.6, L); }); // cars two streets away
  loop('amb_town', ['town'], 0, plain);
  raw('harbour', -28, L, (r) => { const N = 13, d = filt(brown(buf(N, L), r), 'bp', 120, 0.5, L); for (const [f, a] of [[49, 0.12], [98.3, 0.09], [147, 0.04], [294, 0.015]]) tone(d, f, (t) => a * (0.8 + 0.2 * Math.sin(t * 0.9)), 'sin', 0, 0, L); for (let i = 0; i < 6; i++) ring(d, [[r.r(420, 700), 0.1, 0.4], [r.r(900, 1600), 0.05, 0.25]], r() * 11, 0.4, L); for (let t = 1; t < N - 2; t += r.r(3, 5)) { const f = r.r(1700, 2300); ring(d, [[f, 0.07, 0.25], [f * 1.63, 0.04, 0.18]], t, 1, L); } return seam(d, 1.5, L); });
  loop('amb_harbour', ['harbour'], 30, plain, { far: 700 });
  raw('roomtone', -40, L, (r) => { const d = filt(pink(buf(6, L), r), 'lp', 500, 0.6, L); tone(d, 100, 0.01, 'sin', 0, 0, L); return seam(d, 0.8, L); }); loop('amb_room', ['roomtone'], 0, plain);
  raw('fridge', -34, L, (r) => { const N = L * 4, d = new Float32Array(N); for (const [f, a] of [[50, 0.3], [100, 0.5], [150, 0.12], [200, 0.2], [300, 0.07], [500, 0.03]]) for (let i = 0; i < N; i++) d[i] += a * Math.sin(TAU * f * i / L); const n = seam(nz(4.4, r, L, ['bp', 480, 0.6]), 0.4, L); for (let i = 0; i < N; i++) d[i] += (n[i] || 0) * 0.5; return d; }); loop('fridge_loop', ['fridge'], 2.2, plain, { far: 18 });
  raw('fountain', -24, S, (r) => { const d = nz(5.3, r, S, ['bp', 2100, 0.35]); for (let i = 0; i < d.length; i++) d[i] *= 0.5; for (let i = 0; i < 420; i++) { const f = r.x(480, 2300); tone(d, (x) => f * (1 + 5 * x), (x) => 0.15 * Math.exp(-x * 80), 'sin', r() * 5.2, 0.045, S); } return seam(d, 0.4, S); }); loop('fountain_loop', ['fountain'], 5, plain, { far: 90 });
  raw('ferry', -17, L, (r) => { const N = L * 4, d = new Float32Array(N); for (const [f, a] of [[23.25, 0.5], [46.5, 0.8], [69.75, 0.5], [93, 0.4], [139.5, 0.2], [186, 0.12]]) for (let i = 0; i < N; i++) d[i] += a * Math.sin(TAU * f * i / L + Math.sin(TAU * 0.5 * i / L)); const n = seam(filt(brown(buf(4.5, L), r), 'lp', 260, 0.6, L), 0.5, L); for (let i = 0; i < N; i++) d[i] += (n[i] || 0) * 0.9 * (0.75 + 0.25 * Math.sin(TAU * 1.5 * i / L)); return drive(norm(d), 1.5); }); loop('ferry_loop', ['ferry'], 40, plain, { far: 900 });

  // ---- tyres and chains ----
  raw('roll', -21, S, (r) => { const d = nz(3.4, r, S, ['bp', 780, 0.45]); wander(d, r, S, 24, 0.75); const h = nz(3.4, r, S, ['bp', 2300, 0.5]); wander(h, r, S, 18, 0.6); mix(d, h, 0.35, 0, S); mix(d, filt(brown(buf(3.4, S), r), 'bp', 130, 0.7, S), 0.8, 0, S); return seam(d, 0.35, S); });
  raw('roll_gravel', -18, S, (r) => { const d = nz(3.4, r, S, ['bp', 1700, 0.4]); for (let i = 0; i < d.length; i++) d[i] *= 0.4; wander(d, r, S, 30, 0.4); grains(d, r, { t0: 0, t1: 3.37, n: 950, f0: 700, f1: 5200, len: [0.0008, 0.0035], a: 0.45, sr: S }); for (let i = 0; i < 26; i++) ring(d, [[r.x(300, 900), 0.4, 0.03]], r() * 3.3, 1, S); return seam(d, 0.35, S); });
  loop('tyre_roll', ['roll'], 4.5, (o, out) => { out[0][0] = o.vol; out[0][1] = 0.55 + o.rate * 0.5; return 500 + 5200 * sat(o.vol * 1.2); }, { far: 200 }); loop('tyre_gravel', ['roll_gravel'], 4.5, (o, out) => { out[0][0] = o.vol; out[0][1] = 0.6 + o.rate * 0.4; return 1200 + 7500 * sat(o.vol * 1.4); }, { far: 200 });
  raw('chain', -30, S, (r) => { const N = Math.round(S * 1.2), d = new Float32Array(N), n = 26; for (let i = 0; i < n; i++) { const e = buf(0.03, S); ring(e, [[r.r(2700, 3300), 0.5, 0.012], [r.r(4800, 5600), 0.3, 0.008], [1200, 0.2, 0.01]], 0.0005, i % 13 === 0 ? 1 : r.r(0.35, 0.6), S); const s = Math.round((i / n + r.s() * 0.002) * N); for (let j = 0; j < e.length; j++) d[(s + j + N) % N] += e[j]; } const w = seam(nz(1.5, r, S, ['bp', 1500, 0.4]), 0.3, S); for (let i = 0; i < N; i++) d[i] += (w[i] || 0) * 0.05; return d; }); loop('bike_chain', ['chain'], 1.8, plain, { far: 30 });
  void white; void sweep;
}
