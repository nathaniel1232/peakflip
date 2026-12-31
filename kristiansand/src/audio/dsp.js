// Tools for making sound from nothing: noise, filters, resonating bodies, strings, envelopes. Plain arithmetic on Float32Arrays,
// so everything runs in a worker, on the page or in Node.
export const SR = 32000, PI = Math.PI, TAU = PI * 2;
export const buf = (sec, sr = SR) => new Float32Array(Math.max(1, Math.round(sec * sr)));
const cl = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Seeded random numbers 0..1 with the usual helpers. */
export function rnd(seed) { let a = (seed * 2654435761) >>> 0 || 1; const f = () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; for (let i = 0; i < 6; i++) f(); f.r = (lo, hi) => lo + (hi - lo) * f(); f.i = (n) => Math.floor(f() * n); f.p = (l) => l[Math.floor(f() * l.length)]; f.s = () => f() * 2 - 1; f.x = (lo, hi) => lo * Math.pow(hi / lo, f()); return f; }

// ---- sources --------------------------------------------------------------------------------------------------------------------------
export function white(d, r, a = 1) { for (let i = 0; i < d.length; i++) d[i] += (r() * 2 - 1) * a; return d; }
export function pink(d, r, a = 1) { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0; for (let i = 0; i < d.length; i++) { const w = r() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] += (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.5362) * 0.16 * a; } return d; }
export function brown(d, r, a = 1) { let y = 0; for (let i = 0; i < d.length; i++) { y = y * 0.997 + (r() * 2 - 1) * 0.06; d[i] += y * 2.2 * a; } return d; }
/** Noise of a given length, optionally filtered: nz(0.2, r, ['bp', 2000, 1], ['lp', 5000]). */
export function nz(sec, r, ...f) { const sr = typeof f[0] === 'number' ? f.shift() : SR, d = white(buf(sec, sr), r); for (const q of f) filt(d, q[0], q[1], q[2] ?? 0.7, sr, q[3]); return d; }

// ---- filters ----------------------------------------------------------------------------------------------------------------------------
function coef(t, f, q, sr, g, o) {
  const w = TAU * cl(f, 5, sr * 0.49) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q); let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (t === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (t === 'hp') { b1 = -(1 + c); b0 = b2 = (1 + c) / 2; } else if (t === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (t === 'no') { b0 = b2 = 1; b1 = a1; } else { const A = Math.pow(10, (g || 0) / 40); if (t === 'pk') { b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; } else { const k = 2 * Math.sqrt(A) * al, S = t === 'ls' ? 1 : -1; b0 = A * (A + 1 - S * (A - 1) * c + k); b1 = S * 2 * A * (A - 1 - S * (A + 1) * c); b2 = A * (A + 1 - S * (A - 1) * c - k); a0 = A + 1 + S * (A - 1) * c + k; a1 = -S * 2 * (A - 1 + S * (A + 1) * c); a2 = A + 1 + S * (A - 1) * c - k; } }
  o[0] = b0 / a0; o[1] = b1 / a0; o[2] = b2 / a0; o[3] = a1 / a0; o[4] = a2 / a0; return o;
}
const C = new Float64Array(5);
/** Second order filter in place. t: lp hp bp no pk ls hs. */
export function filt(d, t, f, q = 0.7, sr = SR, g = 0) { const [a, b, c, e, h] = coef(t, f, q, sr, g, C); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = a * x + b * x1 + c * x2 - e * y1 - h * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; } return d; }
/** The same with a frequency that moves: f(t in seconds). */
export function sweep(d, t, f, q = 0.7, sr = SR) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i += 32) { const [a, b, c, e, h] = coef(t, f(i / sr), typeof q === 'function' ? q(i / sr) : q, sr, 0, C); for (let j = i; j < i + 32 && j < d.length; j++) { const x = d[j], y = a * x + b * x1 + c * x2 - e * y1 - h * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[j] = y; } } return d; }
export function lp1(d, f, sr = SR) { const k = 1 - Math.exp(-TAU * f / sr); let y = 0; for (let i = 0; i < d.length; i++) d[i] = y += (d[i] - y) * k; return d; }
export function dc(d) { let x1 = 0, y = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; y = x - x1 + 0.995 * y; x1 = x; d[i] = y; } return d; }

// ---- shaping --------------------------------------------------------------------------------------------------------------------------------
/** Multiplies by an envelope through points [time, value], straight or curved (k > 0 bends towards a fast start). */
export function env(d, p, sr = SR, k = 0) { let j = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; while (j < p.length - 2 && t > p[j + 1][0]) j++; const a = p[j], b = p[j + 1]; let u = cl((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1); if (k) u = (1 - Math.exp(-k * u)) / (1 - Math.exp(-k)); d[i] *= a[1] + (b[1] - a[1]) * u; } return d; }
/** Quick attack, exponential decay (time to fall by 60 dB). */
export function ad(d, att, dec, sr = SR, at = 0) { const k = 6.9 / (dec * sr), n = Math.round(att * sr), s = Math.round(at * sr); for (let i = 0; i < d.length; i++) { const j = i - s; d[i] *= j < 0 ? 0 : j < n ? j / n : Math.exp(-(j - n) * k); } return d; }
export function gain(d, g) { for (let i = 0; i < d.length; i++) d[i] *= g; return d; }
export function drive(d, k) { const n = 1 / Math.tanh(k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) * n; return d; }
export function mix(a, b, g = 1, at = 0, sr = SR) { const s = Math.round(at * sr); for (let i = Math.max(0, -s); i < b.length && i + s < a.length; i++) a[i + s] += b[i] * g; return a; }
export function fade(d, a = 0.002, b = 0.02, sr = SR) { const n = Math.min(d.length, Math.round(a * sr)), m = Math.min(d.length, Math.round(b * sr)); for (let i = 0; i < n; i++) d[i] *= i / n; for (let i = 0; i < m; i++) d[d.length - 1 - i] *= i / m; return d; }
export function peak(d) { let p = 0; for (let i = 0; i < d.length; i++) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > p) p = a; } return p; }
export function norm(d, p = 0.95) { const k = peak(d); return k > 0 ? gain(d, p / k) : d; }
/** Makes a loop without a seam: the last x seconds are blended into the start. Returns a shorter array. */
export function seam(d, x, sr = SR) { const n = Math.round(x * sr), L = d.length - n, o = d.slice(0, L); for (let i = 0; i < n; i++) { const t = i / n; o[i] = d[i] * Math.sqrt(t) + d[L + i] * Math.sqrt(1 - t); } return o; }
/** Loudness close to what an ear hears: the loudest 60 ms after weighting, in dB. */
export function loud(d, sr = SR, win = 0.06) { const e = Float32Array.from(d); filt(e, 'hp', 60, 0.5, sr); filt(e, 'hs', 1600, 0.7, sr, 4); const n = Math.min(e.length, Math.round(win * sr)); let s = 0, m = 0; for (let i = 0; i < e.length; i++) { s += e[i] * e[i]; if (i >= n) s -= e[i - n] * e[i - n]; if (s > m) m = s; } return 10 * Math.log10(m / n + 1e-12); }

// ---- bodies that ring ------------------------------------------------------------------------------------------------------------------------
/** Adds decaying partials [Hz, level, seconds to -60 dB, phase]. */
export function ring(d, list, at = 0, g = 1, sr = SR) { const s = Math.round(at * sr); for (const [f, a, t, ph = 0] of list) { if (f > sr * 0.47) continue; const w = TAU * f / sr, r = Math.exp(-6.9 / (t * sr)), k = 2 * r * Math.cos(w), r2 = r * r, n = Math.min(d.length, s + Math.ceil(t * sr * 1.1)); let y1 = Math.sin(ph) * a * g, y2 = Math.sin(ph - w) * a * g / r; for (let i = s; i < n; i++) { if (i >= 0) d[i] += y1; const y = k * y1 - r2 * y2; y2 = y1; y1 = y; } } return d; }
/** A tone whose pitch and level move: f(t), a(t); shape sin saw sqr tri. */
export function tone(d, f, a, shape = 'sin', at = 0, sec = 0, sr = SR) { const s = Math.round(at * sr), n = Math.min(d.length, sec ? s + Math.round(sec * sr) : d.length); let p = 0; for (let i = s; i < n; i++) { const t = (i - s) / sr, w = (typeof f === 'function' ? f(t) : f) / sr, g = typeof a === 'function' ? a(t) : a; p += w; if (p >= 1) p -= 1; let y; if (shape === 'sin') y = Math.sin(TAU * p); else if (shape === 'tri') y = 1 - 4 * Math.abs(p - 0.5); else { y = shape === 'saw' ? 2 * p - 1 - blep(p, w) : (p < 0.5 ? 1 : -1) + blep(p, w) - blep((p + 0.5) % 1, w); } d[i] += y * g; } return d; }
export function blep(p, w) { if (p < w) { const t = p / w; return t + t - t * t - 1; } if (p > 1 - w) { const t = (p - 1) / w; return t * t + t + t + 1; } return 0; }
/** Many tiny cracks: snow, gravel, ice, glass dust. len = decay in seconds of one crack. */
export function grains(d, r, { t0 = 0, t1, n, f0, f1, len = [0.001, 0.003], a = 1, shape = null, sr = SR }) { for (let i = 0; i < n; i++) { const u = r(), t = t0 + (t1 - t0) * u, g = a * (0.25 + 0.75 * r() * r()) * (shape ? shape(u) : 1); ring(d, [[r.x(f0, f1), g, r.r(len[0], len[1]) * 6.9, r() * TAU]], t, 1, sr); } return d; }
/** Plucked or struck string. bright 0..1, sec = ring time. */
export function string(f, sec, r, { bright = 0.5, pick = 0.18, damp = 0.5, sr = SR, len = sec, stiff = 0 } = {}) {
  const N = sr / f, n = Math.floor(N - 0.5), fr = N - 0.5 - n, L = new Float32Array(n + 2), d = buf(len, sr); const ex = new Float32Array(n + 2); let y = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; y += (w - y) * (0.12 + 0.88 * bright); ex[i] = y; } const pk = Math.max(1, Math.round(n * pick)); for (let i = 0; i < n; i++) L[i] = ex[i] - ex[(i + pk) % n] * 0.9; const g = Math.pow(0.001, 1 / (f * sec)), b = 0.5 + 0.5 * damp; let i0 = 0, last = 0, ap = 0, apx = 0; const c = (1 - fr) / (1 + fr); void stiff;
  for (let i = 0; i < d.length; i++) { const x = L[i0]; d[i] = x; const lpv = g * (b * x + (1 - b) * last); last = x; const o = c * lpv + apx - c * ap; apx = lpv; ap = o; L[i0] = o; if (++i0 >= n) i0 = 0; } return dc(d);
}
/** Small room or wide valley printed into the sound: four combs and two all-passes. */
export function verb(d, sec, tail, wet = 0.3, dampf = 4000, sr = SR) { const o = new Float32Array(d.length + Math.round(tail * sr)); o.set(d); const w = new Float32Array(o.length), k = sr / 32000; for (const T of [1187, 1423, 1657, 1867]) { const n = Math.round(T * k), B = new Float32Array(n), g = Math.pow(0.001, n / sr / sec), a = 1 - Math.exp(-TAU * dampf / sr); let y = 0, j = 0; for (let i = 0; i < o.length; i++) { const x = B[j]; y += (x - y) * a; B[j] = o[i] + y * g; w[i] += x * 0.25; if (++j >= n) j = 0; } } for (const T of [241, 83]) { const n = Math.round(T * k), B = new Float32Array(n); let j = 0; for (let i = 0; i < w.length; i++) { const x = w[i], b = B[j], y = b - 0.6 * x; B[j] = x + b * 0.6; w[i] = y; if (++j >= n) j = 0; } } for (let i = 0; i < o.length; i++) o[i] += w[i] * wet; return o; }

/** 16 bit WAV file, for checking by eye and by numbers. */
export function wav(d, sr = SR, ch = 1) { const n = d.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }; s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2 * ch, true); v.setUint16(32, 2 * ch, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, cl(d[i], -1, 1) * 32767, true); return new Uint8Array(b); }
