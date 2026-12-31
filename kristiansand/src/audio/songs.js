// All the music, written for this game. A song = tempo, tracks (T), parts (P) and a form (F).
//   T: name: [instrument, level dB, pan, reverb, { m: 'b' bass degrees | 'a' arpeggio | 'c' chords, o: octaves, duck, dly, min: level at which it joins, len }]
//   P: ch = one chord per bar (Am:2 = two beats). Drums and chords: x loud, o soft, - ghost, _ hold. Bass and arpeggio: numbers.
//   Melodies: note-length in sixteenths (2 when left out), r = rest. A bar line cycles through variants.
//   F: ['A', 'tracks that play' or '*', { tr: half tones up }]
// The pieces themselves are in songs-air.js, songs-land.js (radio) and songs-score.js (what the story wants to hear).
import { air } from './songs-air.js';
import { land } from './songs-land.js';
import { score } from './songs-score.js';

const S = {}, add = (id, name, by, o) => { S[id] = { id, name, by, beats: 4, sw: 0, ...o }; };
air(add); land(add); score((id, o) => add(id, id, 'score', { loop: true, ...o })); S.credits = { ...S.end, id: 'credits' };
/** Brings every piece to the same loudness (measured with a mix on paper), in dB. */
const EVEN = { bading: 3.4, 'is-i-magen': 4.7, 'siste-ferge': 4.8, 'ti-over-tre': 2.7, 'rett-vinkel': 1.7, gagata: 2.4, 'over-fjorden': 2.6, takelur: 4.5, 'uten-lys': 1.7, 'vals-snekke': 5.6, reinlender: 6.9, krabbe: 5.4, 'hytte-til': 7.4, bandtvang: 6.1, fradrag: 6.8, tension: 5.5, chase: 0.4, action: 1.9, heist: 6, sneak: 8, mission: 5.2, title: 6.4, end: 4.8, credits: 4.8 };
for (const k in S) S[k].vol = Math.pow(10, (EVEN[k] || 0) / 20);
export const SONGS = S;
/** The five stations and what they play, in order. */
export const RADIO = { skjaergard: ['bading', 'is-i-magen', 'siste-ferge'], kvadratur: ['ti-over-tre', 'rett-vinkel', 'gagata'], nattferga: ['over-fjorden', 'takelur', 'uten-lys'], sorlandet: ['vals-snekke', 'reinlender', 'krabbe'], kammer: ['hytte-til', 'bandtvang', 'fradrag'] };

// ---- from paper to notes -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m7b5: [0, 3, 6, 10], dim: [0, 3, 6], sus4: [0, 5, 7], 6: [0, 4, 7, 9] };
const pcOf = (t) => (PC[t[0].toLowerCase()] + (t[1] === '#' ? 1 : t[1] === 'b' ? 11 : 0)) % 12;
export const midi = (t) => { const m = /^([a-g])([#b]?)(\d)$/.exec(t); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
export function chords(s, beats) { let t = 0; return s.split(/\s+/).map((w) => { const [c, l] = w.split(':'), m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(c), root = pcOf(m[1]), n = l ? +l : beats, o = { t, n, root, bass: m[3] ? pcOf(m[3]) : root, iv: Q[m[2]] || Q[''] }; t += n; return o; }); }
/** All notes of a song in the order they sound: { beats, notes: [{ t, d, m, v, k }], tracks: [...], bars }. Time and length in beats. */
export function compile(song) {
  const names = Object.keys(song.T), tracks = names.map((k) => { const [inst, g = 0, pan = 0, rev = 0, o = {}] = song.T[k]; return { k, inst, g: Math.pow(10, g / 20), pan, rev, ...o }; }), N = [], st = 0.25, bar = song.beats, steps = bar * 4, F = []; let T = 0, seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, sw = (s) => (s % 2 ? song.sw * st : 0);
  for (const [part, on, x = {}] of song.F) { const P = song.P[part], C = chords(P.ch, bar), L = C[C.length - 1].t + C[C.length - 1].n, tr = x.tr || 0, use = on === '*' ? null : on.split(' '), at = (b) => { for (let i = C.length - 1; i >= 0; i--) if (b >= C[i].t - 1e-6) return C[i]; return C[0]; }; F.push([T, part, L]);
    tracks.forEach((q, k) => { const p = P[q.k]; if (!p || (use && !use.includes(q.k))) return; const O = (q.o || 0) * 12 + tr;
      if (!q.m && /[a-g][#b]?\d|r-?\d*/.test(p) && !/^[xo\-._|\s]+$/.test(p)) { let t = 0; for (const w of p.split(/[\s|]+/)) { if (!w) continue; const m = /^(r|[a-g][#b]?\d)(?:-(\d+))?$/.exec(w); if (!m) throw new Error(song.id + ' ' + q.k + ' ' + w); const n = m[2] ? +m[2] : 2; if (m[1] !== 'r') N.push({ t: T + t * st + sw(t), d: n * st * (n > 2 ? 0.94 : 0.86), m: midi(m[1]) + O, v: 0.88 + 0.12 * (t % 4 === 0 ? 1 : 0) - 0.06 * rnd(), k }); t += n; } if (Math.abs(t * st - L) > 0.01) throw new Error(`${song.id} ${part} ${q.k}: ${t / steps} bars instead of ${L / bar}`); return; }
      const V = p.split('|').map((s) => s.trim()); let prev = null; for (let b = 0; b < L / bar; b++) { const s = V[b % V.length]; if (s.length !== steps) throw new Error(`${song.id} ${part} ${q.k}: ${s.length} steps instead of ${steps}`); for (let i = 0; i < steps; i++) { const c = s[i]; if (c === '.' || c === '_') continue; let n = 1; while (i + n < steps && s[i + n] === '_') n++; const t = b * bar + i * st, ch = at(t), v = (c === 'o' ? 0.62 : c === '-' ? 0.36 : 1) * (1 - 0.1 * rnd()) * (i % 4 ? 0.9 : 1), time = T + t + sw(i);
          if (q.m === 'b') { const iv = { 1: 0, 3: ch.iv[1], 5: ch.iv[2], 7: ch.iv[3] ?? (ch.iv[1] === 3 ? 10 : 9), 8: 12 }[c] ?? 0, r = 36 + ((ch.bass + 8) % 12) - 8 + 12 * (((ch.bass + 8) % 12) - 8 < -8 ? 1 : 0); let m = (c === '1' ? r : r - ch.bass + ch.root + iv); if (c === '5' && m > 45) m -= 12; N.push({ t: time, d: 0.24 * (q.long || 2), m: m + O, v, k }); }
          else if (q.m === 'a') { const j = +c - 1, l = ch.iv.length; let r = 60 + ((ch.root + 5) % 12) - 5; if (r > 64) r -= 12; N.push({ t: time, d: 0.24, m: r + ch.iv[j % l] + 12 * Math.floor(j / l) + O, v: v * (j === 0 ? 1 : 0.86), k }); }
          else if (q.m === 'c') { const l = ch.iv.length; let best = null, bc = 1e9; for (let inv = 0; inv < l; inv++) for (let oc = 3; oc <= 5; oc++) { const n = ch.iv.map((x2, j) => ch.root + x2 + 12 * (oc + 1) + (j < inv ? 12 : 0)).sort((a, z) => a - z), av = n.reduce((a, z) => a + z, 0) / l; let cost = Math.abs(av - 62) * 0.5; if (prev) for (let j = 0; j < l; j++) cost += Math.abs(n[j] - (prev[j] ?? prev[prev.length - 1])); if (cost < bc) { bc = cost; best = n; } } prev = best; const d = q.len ? st * q.len * 1.6 : n > 1 ? n * st * 0.99 : st * 0.9; for (const m of best) N.push({ t: time, d, m: m + O, v: v * 0.85, k }); }
          else N.push({ t: time, d: st, m: 60, v, k }); } } }); T += L; }
  N.sort((a, b) => a.t - b.t); return { id: song.id, name: song.name, beats: T, notes: N, tracks, bpm: song.bpm, bar, form: F, loop: !!song.loop, vol: song.vol };
}
