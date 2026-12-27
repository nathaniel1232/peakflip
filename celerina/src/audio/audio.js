// Everything that is heard: one-shot sounds and loops in space, voices, rooms, echo from the valley, the mix.
// Nothing is loaded: all recordings are worked out when the game starts (see sounds.js, loops.js, voice.js, instruments.js).
import { G } from '../core/G.js';
import { SOUNDS } from './sounds.js';
import { LOOPS, BUFFERS } from './loops.js';
import { Bank } from './bank.js';
import { Music } from './music.js';
import { Ambience } from './ambience.js';

const MAX = 40, SAME = 6, R1 = Math.random, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fin = (x, d = 0) => (Number.isFinite(x) ? x : d), ALIAS = { avalanche_crack: 'snow_crack', horn_far: 'horn' };
/** Rooms: [reverb seconds, how much, brightness in Hz]. */
const ROOMS = { bar: [0.55, 0.16, 3200], lobby: [1.9, 0.26, 4200], suite: [0.4, 0.1, 3000], hut: [0.42, 0.12, 3400], shop: [0.45, 0.11, 4200], garage: [1.25, 0.28, 3800], bank: [1.7, 0.26, 5000], service: [0.9, 0.24, 4000], office: [0.5, 0.13, 4000], safehouse: [0.34, 0.1, 2800], tunnel: [2.3, 0.4, 2600], hall: [2.1, 0.34, 3600] };
/** Voices of the people one knows: [body, speed]. */
const CAST = { Nonna: ['f3', 0.97], Reto: ['m2', 1], Mila: ['f1', 1], Leontine: ['f2', 1.03], Blaise: ['m1', 0.96], Bieri: ['m3', 0.95] };

/** A sound that goes on until it is stopped. */
class Loop {
  constructor(A, q, o) { this.A = A; this.q = q; this.o = { x: 0, y: 0, z: 0, vol: 1, rate: 1, p1: 0, p2: 0, ...o }; this.keys = q.layers.map((l) => 'l:' + l); this.out = q.layers.map(() => [0, 1]); this.n = null; this.still = 0; this.occT = R1() * 0.3; this.occ = 0; this.last = -1; this.dop = 1; this.pan = 0; }
  set(o) { Object.assign(this.o, o); }
  stop(fade = 0.15) { if (this.dead) return; this.dead = true; this.A.loops.delete(this); this._end(fade); }
  _begin() {
    const X = this.A.ctx, B = this.keys.map((k) => this.A.bank.get(k, 3)); if (B.some((b) => !b)) return false; const g = X.createGain(), f = X.createBiquadFilter(), p = X.createStereoPanner(); g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 9000; g.connect(f).connect(p).connect(this.A.bus.sfx); const lay = B.map((b) => { const s = X.createBufferSource(), e = X.createGain(); s.buffer = b; s.loop = true; e.gain.value = 0; s.connect(e).connect(g); s.start(X.currentTime, R1() * b.duration * 0.98); return { s, e, g: b.g }; }); let send = null; if (this.q.echo) { send = X.createGain(); send.gain.value = this.q.echo; p.connect(send).connect(this.A.valley); } this.n = { g, f, p, lay, send, top: Math.min(18000, ...B.map((b) => b.top)) }; this.fresh = true; return true;
  }
  _end(fade) { const n = this.n; if (!n) return; this.n = null; const t = this.A.ctx.currentTime; n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, Math.max(0.01, fade / 3)); let left = n.lay.length; for (const l of n.lay) { l.s.onended = () => { l.s.disconnect(); l.e.disconnect(); if (--left <= 0) { n.g.disconnect(); n.f.disconnect(); n.p.disconnect(); n.send?.disconnect(); } }; l.s.stop(t + fade + 0.05); } }
  update(dt) {
    const o = this.o, q = this.q, A = this.A, E = A.ear; let k = 1, pan = 0, cut = 18000, dop = 1; if (q.ref > 0) {
      const dx = o.x - E.x, dy = o.y - E.y, dz = o.z - E.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), far = q.far || q.ref * 40; k = d > far ? 0 : q.ref / (q.ref + Math.max(0, d - q.ref)) * (1 - sm(far * 0.6, far, d)); if (k > 0.002) { pan = d > 0.3 ? (dx * E.rx + dz * E.rz) / d * sat(d / 3) * 0.85 : 0; cut = 700 + 17000 * Math.exp(-d / 190); if (this.last >= 0 && dt > 0) { const v = (d - this.last) / dt; if (Math.abs(v) < 80) dop = 343 / (343 + v); } if ((this.occT -= dt) <= 0) { this.occT = 0.3; this.occ = A.muffled(o) ? 1 : 0; } if (this.occ) { k *= 0.42; cut = Math.min(cut, 620); } } this.last = d;
    } else if (A.closed && o.out !== false && (q === LOOPS.wind_loop || q === LOOPS.blizzard_loop || q === LOOPS.amb_mountain || q === LOOPS.amb_town)) { cut = 420; k = 0.55; }
    this.dop += (Math.min(1.16, Math.max(0.86, dop)) - this.dop) * Math.min(1, dt * 7); const lp = q.map(o, this.out), v = fin(o.vol) * k; if (v < 0.0025) { this.still += dt; if (this.n && this.still > 1.2) this._end(0.1); else if (this.n) this.n.g.gain.setTargetAtTime(0, A.ctx.currentTime, 0.05); return; } this.still = 0; if (!this.n && !this._begin()) return;
    const t = A.ctx.currentTime, n = this.n, fast = this.fresh ? 0.03 : 0.05; this.fresh = false; n.g.gain.setTargetAtTime(k, t, fast); n.f.frequency.setTargetAtTime(Math.max(120, Math.min(cut, lp || 18000, n.top)), t, 0.06); n.p.pan.setTargetAtTime(fin(pan), t, 0.05); const L = n.lay, slow = this.dop * A.slow; for (let i = 0; i < L.length; i++) { const l = L[i], w = this.out[i]; l.e.gain.setTargetAtTime(fin(w[0]) * l.g, t, 0.045); l.s.playbackRate.setTargetAtTime(Math.max(0.1, fin(w[1], 1) * slow), t, 0.045); }
  }
}

export class Audio {
  constructor() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) throw new Error('no sound in this browser'); const X = this.ctx = new C({ latencyHint: 'interactive' }); this.loops = new Set(); this.live = []; this.ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }; this.slow = 1; this.closed = null; this.vol = { master: 0.8, music: 0.7, voice: 0.9 }; this.when = {}; this.lastVar = {}; this.speech = new Map(); this.talking = 0; this.shock = 0; this.ms = 0;
    // ---- the desk
    const g = (v = 1) => { const n = X.createGain(); n.gain.value = v; return n; }, out = this.out = g(0.8), glue = X.createDynamicsCompressor(), lim = X.createDynamicsCompressor(); glue.threshold.value = -15; glue.knee.value = 12; glue.ratio.value = 3; glue.attack.value = 0.006; glue.release.value = 0.2; lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09; out.connect(glue).connect(lim).connect(X.destination); this.final = lim;
    const world = g(1), wlp = this.wlp = X.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 19000; wlp.Q.value = 0.3; this.world = world; world.connect(wlp).connect(out); const mlp = this.mlp = X.createBiquadFilter(); mlp.type = 'lowpass'; mlp.frequency.value = 19000; mlp.Q.value = 0.3; this.mus = g(1); this.mus.connect(mlp).connect(out);
    this.bus = { sfx: g(1), voice: g(0.9), ui: g(0.9), phone: g(0.9) }; this.bus.sfx.connect(world); this.bus.voice.connect(world); this.bus.ui.connect(out); this.bus.phone.connect(out);
    // ---- rooms, two so that one can fade into the other
    this.rooms = [0, 1].map(() => { const i = g(0), c = X.createConvolver(), o = g(1); this.bus.sfx.connect(i); this.bus.voice.connect(i); i.connect(c).connect(o).connect(world); return { i, c, kind: null }; }); this.rr = 0;
    // ---- the valley throws loud sounds back
    const v = this.valley = g(1); for (const [t, a, f, p] of [[0.47, 0.5, 1300, -0.6], [0.83, 0.36, 950, 0.55], [1.31, 0.22, 700, -0.2]]) { const d = X.createDelay(2), l = X.createBiquadFilter(), h = g(a), s = X.createStereoPanner(); d.delayTime.value = t; l.type = 'lowpass'; l.frequency.value = f; s.pan.value = p; v.connect(d).connect(l).connect(h).connect(s).connect(world); }
    // ---- telephone
    const ph = this.phone = g(1), hp = X.createBiquadFilter(), lp = X.createBiquadFilter(), sh = X.createWaveShaper(); hp.type = 'highpass'; hp.frequency.value = 480; hp.Q.value = 0.9; lp.type = 'lowpass'; lp.frequency.value = 2900; lp.Q.value = 0.9; const cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6) / Math.tanh(2.6); } sh.curve = cv; ph.connect(hp).connect(sh).connect(lp).connect(this.bus.phone);
    this.bank = new Bank(X); const hall = X.createConvolver(); hall.buffer = this._impulse(2.3, 5200, 5); const hg = g(0.9); hall.connect(hg).connect(this.mus); this.music = new Music(this, this.mus, hall); this.radio = this.music.radio; this.amb = new Ambience(this);
    this._first(); const wake = () => this.resume(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { capture: true, passive: true }); this._wake = () => { for (const e of ['pointerdown', 'keydown', 'touchend']) removeEventListener(e, wake, { capture: true }); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (X.state === 'running') { this.slept = true; X.suspend().catch(() => {}); } } else if (this.slept) { this.slept = false; X.resume().catch(() => {}); } }); G.events.on('hit', (e) => { if (e.target === G.player && e.amount > 11) this.shock = Math.max(this.shock, Math.min(0.7, 0.1 + e.amount * 0.012)); });
  }
  /** What is needed first is made first. */
  _first() {
    const v = (names, p) => { const L = []; for (const n of names) for (let i = 0; i < (SOUNDS[n]?.n || 0); i++) L.push(`s:${n}:${i}`); this.bank.want(L, p); }; v('ui_move ui_select ui_back ui_open ui_close ui_note ui_error step_snow ski_pole ski_land ski_clack whoosh punch grunt_m grunt_f thud bodyfall cash_in phone_ring phone_buzz mission_start beep'.split(' '), 3); this.bank.want(['wind_loop', 'ski_glide', 'ski_carve', 'ski_skid', 'amb_mountain', 'amb_town', 'lift_loop'].flatMap((n) => LOOPS[n].layers.map((l) => 'l:' + l)), 3); this.bank.want(['m2', 'f3', 'f1', 'm1', 'f2', 'm3'].map((b) => `v:${b}:calm`), 2); v(Object.keys(SOUNDS), 1); this.bank.want(Object.keys(BUFFERS).map((l) => 'l:' + l), 1); this.bank.want(['m1', 'm2', 'm3', 'f1', 'f2', 'f3'].flatMap((b) => ['happy', 'angry', 'scared', 'drunk'].map((m) => `v:${b}:${m}`)), 0);
  }
  _impulse(sec, damp, seed) { const X = this.ctx, sr = X.sampleRate, n = Math.round(sec * sr), b = X.createBuffer(2, n, sr); let a = (seed * 2654435761) >>> 0; const r = () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 2147483648 - 1; }; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 1 - Math.exp(-6.283 * damp * (1 - 0.7 * t) / sr); y += (r() - y) * k; d[i] = y * Math.exp(-6.9 * t) * Math.min(1, i / (0.004 * sr)); } for (let j = 0; j < 7; j++) { const at = Math.round((0.006 + sec * 0.045 * (j + 0.5 + r() * 0.4)) * sr); if (at < n) d[at] += (j % 2 ? -0.7 : 0.8) * (1 - j / 9); } } return b; }

  // ---- called by the game -----------------------------------------------------------------------------------------------------------------
  /** A browser only allows sound after a click. */
  resume() { const X = this.ctx; if (X.state === 'running') { this._wake?.(); this._wake = null; return; } try { X.resume().then(() => { this._wake?.(); this._wake = null; }).catch(() => {}); } catch { /* it will be asked again */ } }
  unlock() { this.resume(); }
  volume(k, v) { this.vol[k] = v; const t = this.ctx.currentTime, w = Math.pow(sat(v), 1.7); if (k === 'master') this.out.gain.setTargetAtTime(w * 1.25, t, 0.05); else if (k === 'music') this.mus.gain.setTargetAtTime(w * 1.95, t, 0.05); else if (k === 'voice') { this.bus.voice.gain.setTargetAtTime(w * 1.1, t, 0.05); this.bus.phone.gain.setTargetAtTime(w * 1.1, t, 0.05); } }
  pause(on) { this.paused = on; const t = this.ctx.currentTime; this.world.gain.setTargetAtTime(on ? 0 : 1, t, on ? 0.05 : 0.12); this.bus.phone.gain.setTargetAtTime(on ? 0 : Math.pow(this.vol.voice, 1.7) * 1.1, t, 0.05); this.mlp.frequency.setTargetAtTime(on ? 520 : 19000, t, 0.12); }
  /** The player has walked into a room of this kind, or out (null). */
  inside(kind) { this.closed = kind; const q = ROOMS[kind], t = this.ctx.currentTime, a = this.rooms[this.rr]; if (a.kind === (kind || null)) return; a.i.gain.setTargetAtTime(0, t, 0.12); this.rr ^= 1; const b = this.rooms[this.rr]; b.kind = kind || null; if (q) { b.c.buffer = this._impulse(q[0], q[2], 11 + kind.length); b.i.gain.setTargetAtTime(q[1] * 1.6, t, 0.12); } else b.i.gain.setTargetAtTime(0, t, 0.05); }
  /** Is something in another room, or outside while the listener is inside? */
  muffled(o) { const T = G.town; if (!T?.inside || o.y === undefined) return false; return (T.inside(o) || null) !== (G.inside || null); }

  /** One sound. With a position it comes from there. */
  play(name, o = {}) {
    const X = this.ctx; if (X.state !== 'running') return null; name = ALIAS[name] || name; const q = SOUNDS[name]; if (!q) { const l = LOOPS[name]; if (l) { const h = this.loop(name, o); setTimeout(() => h.stop(0.9), 2300 / (o.rate || 1)); return h; } return null; }
    const t = X.currentTime, E = this.ear; let vol = fin(o.vol, 1), pan = 0, cut = 0, wait = fin(o.delay), d = 0; const pos = o.x !== undefined && !q.ui; if (pos) { const dx = o.x - E.x, dy = (o.y ?? E.y) - E.y, dz = o.z - E.z, ref = q.ref || 4, far = ref * (q.echo ? 60 : 32); d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > far) return null; vol *= ref / (ref + Math.max(0, d - ref)) * (1 - sm(far * 0.6, far, d)); if (d > 0.3) pan = (dx * E.rx + dz * E.rz) / d * sat(d / 3) * 0.85; if (d > 28) cut = 600 + 16000 * Math.exp(-d / 170); if (d > 60 && q.echo) wait += d / 340; if (this.muffled({ x: o.x, y: o.y ?? E.y, z: o.z })) { vol *= 0.4; cut = Math.min(cut || 9e9, 560); } } if (vol < 0.006) return null;
    const last = this.when[name] || 0; if (t + wait - last < 0.028 && t + wait >= last) return null; let same = 0, low = null; for (const v of this.live) { if (v.name === name) same++; if (!low || v.vol < low.vol) low = v; } if (same >= SAME) return null; if (this.live.length >= MAX) { if (low.vol > vol) return null; this._drop(low); }
    let i = q.n > 1 ? Math.floor(R1() * q.n) : 0; if (q.n > 1 && i === this.lastVar[name]) i = (i + 1) % q.n; let b = this.bank.get(`s:${name}:${i}`, 3); for (let k = 0; !b && k < q.n; k++) if (this.bank.has(`s:${name}:${k}`)) b = this.bank.get(`s:${name}:${k}`); if (!b) return null; this.lastVar[name] = i; this.when[name] = t + wait; if (b.top < 12000) cut = Math.min(cut || 9e9, b.top);
    const s = X.createBufferSource(), g = X.createGain(); s.buffer = b; s.playbackRate.value = Math.max(0.1, fin(o.rate, 1) * (q.ui ? 1 : (0.96 + R1() * 0.08) * this.slow)); g.gain.value = vol * b.g; s.connect(g); let end = g; const N = [g]; if (cut) { const f = X.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.4; g.connect(f); end = f; N.push(f); } if (pos) { const p = X.createStereoPanner(); p.pan.value = fin(pan); end.connect(p); end = p; N.push(p); } end.connect(q.ui ? this.bus.ui : this.bus.sfx); if (q.echo && !this.closed && pos) { const e = X.createGain(); e.gain.value = q.echo * (0.5 + 0.5 * sat(d / 60)); end.connect(e).connect(this.valley); N.push(e); }
    const v = { s, g, name, vol, N }; s.onended = () => this._gone(v); s.start(t + wait); this.live.push(v); if ((name === 'explosion' || name === 'crash_big') && d < 16 && pos) this.shock = Math.max(this.shock, name === 'explosion' ? 1.6 - d * 0.06 : 0.2); return v;
  }
  _gone(v) { const i = this.live.indexOf(v); if (i >= 0) this.live.splice(i, 1); v.s.disconnect(); for (const n of v.N) n.disconnect(); }
  _drop(v) { v.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01); v.s.stop(this.ctx.currentTime + 0.05); }
  /** A sound that goes on. Returns { set({ x, y, z, vol, rate, p1 }), stop(fade) }. */
  loop(name, o = {}) { const q = LOOPS[name]; if (!q) return { set() {}, stop() {} }; const l = new Loop(this, q, o); this.loops.add(l); this.bank.want(l.keys, 3); return l; }

  /** Somebody speaks: made-up syllables with the melody of the mood. who = person, or { name, phone, sex, id }. */
  say(who, mood = 'calm', sec = 0) {
    const X = this.ctx; if (X.state !== 'running' || !who) return null; const key = who.phone ? 'phone' : who, was = this.speech.get(key); if (was) this._hush(was); const sex = who.sex || who.char?.look?.sex || who.look?.sex || 'm', id = fin(typeof who.id === 'number' ? who.id : String(who.id || who.name || '').length * 7), C = CAST[who.name] || CAST[String(who.name || '').split(' ')[0]], body = C ? C[0] : sex === 'f' ? ['f1', 'f2'][id % 2] : ['m1', 'm2', 'm3'][id % 3], rate = (C ? C[1] : 0.94 + ((id * 37) % 100) / 100 * 0.13) * this.slow; if ((who.drunk || 0) > 0.45 && mood !== 'scared') mood = 'drunk'; if (!['calm', 'happy', 'angry', 'scared', 'drunk'].includes(mood)) mood = 'calm';
    let b = this.bank.get(`v:${body}:${mood}`, 3); if (!b) b = this.bank.get(`v:${body}:calm`, 3); if (!b) return null; let len = sec || (who.talkUntil > G.time ? who.talkUntil - G.time : 1.7); len = Math.min(len * 0.92, 5.6); const pos = !who.phone && who.x !== undefined, E = this.ear, d = pos ? Math.hypot(who.x - E.x, (who.y + 1.6) - E.y, who.z - E.z) : 0; if (d > 60 || (pos && d > 26 && this.live.length > MAX * 0.7)) return null;
    // start with a phrase, end with one
    const M = b.marks || [[0, 6]], max = b.duration, S = M.filter((m) => m[0] + len * rate < max), a = S.length ? S[Math.floor(R1() * S.length)] : M[0]; let stop = a[0] + len * rate; for (const m of M) if (m[1] > stop - 0.75 && m[1] < stop + 0.12) stop = m[1]; const t = X.currentTime + 0.03, dur = Math.max(0.25, (Math.min(stop, max) - a[0]) / rate), s = X.createBufferSource(), g = X.createGain(), f = X.createBiquadFilter(), p = X.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = b.top; f.Q.value = 0.4; s.buffer = b; s.playbackRate.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(b.g, t + 0.02); g.gain.setValueAtTime(b.g, t + dur - 0.05); g.gain.linearRampToValueAtTime(0, t + dur); const lv = X.createGain(); lv.gain.value = pos ? this._near(d) : who.phone ? 0.85 : 0.9; s.connect(g).connect(lv).connect(f).connect(p).connect(who.phone ? this.phone : this.bus.voice);
    const v = { s, g, lv, f, p, who, key, pos, end: t + dur, main: !pos || who.isPlayer || d < 9 }; s.onended = () => { if (this.speech.get(key) === v) this.speech.delete(key); for (const n of [s, g, lv, f, p]) n.disconnect(); }; s.start(t, a[0]); s.stop(t + dur + 0.02); this.speech.set(key, v); if (pos) this._place(v, 0); return v;
  }
  _near(d) { return 2.4 / (2.4 + Math.max(0, d - 2.4)) * (1 - sm(30, 60, d)); }
  _place(v, tc = 0.05) { const w = v.who, E = this.ear, dx = w.x - E.x, dy = (w.y + 1.6) - E.y, dz = w.z - E.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), t = this.ctx.currentTime; let k = this._near(d), cut = 900 + 9700 * Math.exp(-d / 40); if (d > 3 && this.muffled(w)) { k *= 0.35; cut = 520; } v.lv.gain.setTargetAtTime(fin(k), t, tc || 0.001); v.f.frequency.setTargetAtTime(cut, t, tc || 0.001); v.p.pan.setTargetAtTime(d > 0.4 ? fin((dx * E.rx + dz * E.rz) / d * sat(d / 3) * 0.8) : 0, t, tc || 0.001); }
  _hush(v) { const t = this.ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.02); try { v.s.stop(t + 0.1); } catch { /* has ended */ } }
  /** The host of a radio station talks into the music. */
  host(body, mood, rate, to, at, sec) { const X = this.ctx, b = this.bank.get(`v:${body}:${mood}`, 3); if (!b) return; const s = X.createBufferSource(), g = X.createGain(); s.buffer = b; s.playbackRate.value = rate; const t = Math.max(at, X.currentTime + 0.02), a = b.marks?.[Math.floor(R1() * Math.min(2, b.marks.length))]?.[0] || 0; g.gain.setValueAtTime(b.g * 0.85, t); g.gain.setTargetAtTime(0, t + sec, 0.05); s.connect(g).connect(to); s.start(t, a); s.stop(t + sec + 0.4); s.onended = () => { s.disconnect(); g.disconnect(); }; }

  get bpm() { return this.music.bpm; }
  get beat() { return this.music.beat; }
  get listener() { return this.ear; }

  /** Once per frame with real seconds. */
  update(raw) {
    this.bank.update(); const X = this.ctx; if (X.state !== 'running') return; const t0 = performance.now(), cam = G.camera, p = G.player, E = this.ear; if (cam) { const e = cam.matrixWorld.elements, q = cam.position; E.rx = e[0]; E.rz = e[2]; const l = Math.hypot(E.rx, E.rz) || 1; E.rx /= l; E.rz /= l; const film = !p || G.cam?.shot, k = film ? 0 : 0.45; E.x = q.x + ((p?.x ?? q.x) - q.x) * k; E.y = q.y + ((p ? p.y + 1.5 : q.y) - q.y) * k; E.z = q.z + ((p?.z ?? q.z) - q.z) * k; }
    this.slow += ((G.paused ? 1 : 0.5 + 0.5 * Math.min(1, G.timeScale ?? 1)) - this.slow) * Math.min(1, raw * 8); this.odd = !this.odd; this.acc = (this.acc || 0) + raw; if (this.odd) { for (const l of this.loops) l.update(this.acc); for (const v of this.speech.values()) if (v.pos && !v.who.removed) this._place(v); this.acc = 0; }
    let talk = 0; for (const v of this.speech.values()) if (v.main) talk = 1; this.talking += (talk - this.talking) * Math.min(1, raw * (talk ? 7 : 1.6)); this.music.update(raw); if (!G.paused) this.amb.update(raw);
    // a blow to the head and too much Glühwein both take the treble away
    this.shock = Math.max(0, this.shock - raw * 0.6); const fx = G.pipeline?.fx, dr = p?.drunk || 0, ko = p && (p.ko || p.mode === 'down') ? 0.8 : 0, s = Math.max(sat(this.shock * 1.4), ko, sat((fx?.hurt || 0) - 0.55) * 0.9), f = 19000 * Math.pow(0.028, s) * (1 - 0.62 * sat(dr - 0.35) * (0.8 + 0.2 * Math.sin(G.time * 0.9))); if (Math.abs(f - (this.wf || 0)) > 60) { this.wf = f; this.wlp.frequency.setTargetAtTime(Math.max(260, f), X.currentTime, 0.09); }
    this.ms = this.ms * 0.95 + (performance.now() - t0) * 0.05;
  }
}
