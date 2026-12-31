// The bands that play while the game runs: a deck plays one piece from its notes, a few beats ahead of what is heard.
// Three decks: the score (follows the story), the radio (cars, boats and headphones) and the room (bars, shops, the hotel).
import { G } from '../core/G.js';
import { SONGS, RADIO, compile } from './songs.js';
import { INST, sampleOf } from './instruments.js';
import { STATION, WORDS, NEWS } from './air.js';
import { CITY } from '../world/layout.js';

const AHEAD = 0.7, made = new Map(), sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), R1 = Math.random;
export const song = (id) => { let c = made.get(id); if (!c && SONGS[id]) made.set(id, c = compile(SONGS[id])); return c || null; };
/** The recording that serves a note. */
export const keyOf = (q, n) => `n:${q.inst}:${INST[q.inst].drum ? 60 : sampleOf(q.inst, n.m)}`;
const keysOf = (c) => c.keys || (c.keys = [...new Set(c.notes.map((n) => keyOf(c.tracks[n.k], n)))]);

/** Short tunes that say which station this is: [instrument, note, start and length in seconds, level]. */
const STING = {
  skjaergard: [['nylon', 62, 0, 0.2, 0.9], ['nylon', 69, 0.16, 0.2, 0.9], ['nylon', 74, 0.32, 0.2, 0.9], ['whistle', 81, 0.5, 0.3, 0.8], ['whistle', 86, 0.82, 0.9, 0.9], ['marimba', 74, 0.82, 0.3, 0.7], ['shaker', 60, 0.5, 0, 0.8], ['clap', 60, 0.82, 0, 0.6]],
  kvadratur: [['kick', 60, 0, 0, 1], ['kick', 60, 0.24, 0, 1], ['kick', 60, 0.48, 0, 1], ['kick', 60, 0.72, 0, 1], ['stab', 60, 0.72, 0.3, 1], ['stab', 63, 0.72, 0.3, 1], ['stab', 67, 0.72, 0.3, 1], ['stab', 70, 0.72, 0.3, 1], ['hatopen', 60, 0.36, 0, 0.7], ['hatopen', 60, 0.6, 0, 0.7]],
  nattferga: [['horn', 43, 0, 1.4, 1], ['icepad', 62, 0.2, 1.8, 1], ['icepad', 65, 0.2, 1.8, 1], ['icepad', 69, 0.2, 1.8, 1], ['bell', 81, 0.7, 1, 0.7], ['bell', 77, 1, 1, 0.6], ['bell', 74, 1.3, 1.4, 0.7]],
  sorlandet: [['accordion', 67, 0, 0.18, 0.8], ['accordion', 71, 0.2, 0.18, 0.8], ['accordion', 74, 0.4, 0.34, 0.9], ['accordion', 79, 0.78, 0.9, 1], ['accordion', 71, 0.78, 0.9, 0.7], ['upright', 43, 0, 0.3, 1], ['upright', 38, 0.4, 0.3, 1], ['upright', 43, 0.78, 0.6, 1]],
  kammer: [['pizz', 67, 0, 0.3, 1], ['pizz', 71, 0.18, 0.3, 1], ['pizz', 74, 0.36, 0.3, 1], ['violin', 79, 0.56, 1.3, 0.8], ['strings', 67, 0.56, 1.3, 0.7], ['strings', 71, 0.56, 1.3, 0.7]],
};

class Deck {
  constructor(M, name) { const c = M.ctx; this.M = M; this.name = name; this.out = c.createGain(); this.out.gain.value = 0; this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 15000; this.tone.Q.value = 0.4; this.pan = c.createStereoPanner(); this.out.connect(this.tone).connect(this.pan).connect(M.bus); this.live = null; this.vol = 0; this.old = []; this.vv = -1; this.ff = -1; this.pp = -9; }
  get on() { return !!this.live; }
  /** Position in beats, as heard right now. */
  get beat() { const s = this.live; if (!s) return undefined; const c = this.M.ctx; return Math.max(0, (c.currentTime - (c.outputLatency || c.baseLatency || 0.01) - s.t0) / s.spb); }
  get bpm() { return this.live?.c.bpm; }
  /** Starts a piece. from = beat, level = how much of the band joins in, gap = seconds until the first beat. */
  play(id, { from = 0, level = 1, gap = 0.12, fade = 0.02, cut = 0.5 } = {}) {
    const c = song(id); if (!c) return null; this.stop(cut); const M = this.M, X = M.ctx, t = X.currentTime + gap, spb = 60 / c.bpm, bus = X.createGain(); bus.gain.setValueAtTime(0.0001, X.currentTime); bus.gain.setTargetAtTime(c.vol, t - 0.01, Math.max(0.005, fade / 3)); bus.connect(this.out); const s = { id, c, t0: t - from * spb, spb, i: 0, bus, level, nodes: [bus], tr: [], src: new Set(), end: false };
    let dly = null; if (c.tracks.some((q) => q.dly)) { dly = X.createDelay(1.5); dly.delayTime.value = Math.min(1.4, spb * 0.75); const fb = X.createGain(), lp = X.createBiquadFilter(); fb.gain.value = 0.36; lp.type = 'lowpass'; lp.frequency.value = 2600; dly.connect(lp).connect(fb).connect(dly); lp.connect(bus); s.nodes.push(dly, fb, lp); } s.duck = c.tracks.map((q) => q.duck).filter(Boolean).length ? new Map() : null;
    for (const q of c.tracks) { const g = X.createGain(), p = X.createStereoPanner(), on = level >= (q.min || 0) - 0.001; g.gain.value = on ? q.g : 0; p.pan.value = q.pan; let head = g; if (q.duck) { let d = s.duck.get(q.duck); if (!d) { d = X.createGain(); d.connect(bus); s.duck.set(q.duck, d); s.nodes.push(d); } g.connect(p); p.connect(d); } else g.connect(p).connect(bus); if (q.rev && M.rev) { const e = X.createGain(); e.gain.value = q.rev * 0.55; p.connect(e); const o = this._send(); e.connect(o); s.nodes.push(e); } if (q.dly && dly) { const e = X.createGain(); e.gain.value = q.dly; p.connect(e).connect(dly); s.nodes.push(e); } s.nodes.push(g, p); s.tr.push({ in: head, g, on, to: on, q }); }
    while (s.i < c.notes.length && c.notes[s.i].t < from - 1e-6) s.i++; this.live = s; M.bank.want(keysOf(c), 1); return s;
  }
  /** The way into the shared hall: it follows the volume of the deck. */
  _send() { if (!this.send) { this.send = this.M.ctx.createGain(); this.send.gain.value = 0; this.send.connect(this.M.rev); } return this.send; }
  stop(sec = 0.6) { const s = this.live; if (!s) return; this.live = null; const X = this.M.ctx, t = X.currentTime; s.bus.gain.cancelScheduledValues(t); s.bus.gain.setTargetAtTime(0, t, Math.max(0.01, sec / 4)); s.gone = t + sec + 0.1; this.old.push(s); }
  /** Louder means more of the band, changed on the next bar line. */
  level(k) { const s = this.live; if (!s || Math.abs(k - s.level) < 0.001) return; s.level = k; const X = this.M.ctx, b = (X.currentTime - s.t0) / s.spb, t = Math.max(X.currentTime, s.t0 + Math.ceil(b / s.c.bar) * s.c.bar * s.spb); for (const q of s.tr) { const on = k >= (q.q.min || 0) - 0.001; if (on === q.to) continue; q.to = on; q.at = t; q.g.gain.setTargetAtTime(on ? q.q.g : 0, t, on ? 0.03 : 0.25); if (on) q.on = true; } }
  /** Volume 0..1, tone in Hz, pan. Called often, only passes changes on. */
  mix(vol, tone = 15000, pan = 0) { const t = this.M.ctx.currentTime; this.vol = vol; if (Math.abs(vol - this.vv) > 0.004 || (vol === 0 && this.vv !== 0)) { this.vv = vol; this.out.gain.setTargetAtTime(vol, t, 0.12); this.send?.gain.setTargetAtTime(vol * (tone < 3000 ? 0.1 : 1), t, 0.12); } if (Math.abs(tone - this.ff) > this.ff * 0.02) { this.ff = tone; this.tone.frequency.setTargetAtTime(tone, t, 0.12); } if (Math.abs(pan - this.pp) > 0.02) { this.pp = pan; this.pan.pan.setTargetAtTime(pan, t, 0.1); } }
  tick() {
    const M = this.M, X = M.ctx, now = X.currentTime; for (let i = this.old.length - 1; i >= 0; i--) { const s = this.old[i]; if (now < s.gone) continue; for (const n of s.src) { try { n.stop(); } catch { /* has ended */ } } for (const n of s.nodes) n.disconnect(); this.old.splice(i, 1); }
    const s = this.live; if (!s) return; const c = s.c, N = c.notes, silent = this.vol < 0.003 && this.vv < 0.003; for (let guard = 0; guard < 900; guard++) { if (s.i >= N.length) { const end = s.t0 + c.beats * s.spb; if (c.loop) { if (end > now + AHEAD) break; s.t0 = end; s.i = 0; continue; } if (now > end + 0.4) { this.live = null; s.gone = now + 3; this.old.push(s); this.onEnd?.(); } break; } const n = N[s.i], t = s.t0 + n.t * s.spb; if (t > now + AHEAD) break; s.i++; if (t < now - 0.05 || silent) continue; this._note(s, n, Math.max(t, now + 0.004)); }
  }
  _note(s, n, t) {
    const q = s.tr[n.k]; if (!q.to && t > (q.at || 0) + 0.9) return; const I = INST[q.q.inst]; if (s.duck && /^kick/.test(q.q.inst)) for (const [k, d] of s.duck) { d.gain.setValueAtTime(1 - k * 0.62 * n.v, t); d.gain.linearRampToValueAtTime(1, t + 0.24); }
    const src = this._src(q.q.inst, n.m, t, n.d * s.spb, n.v, q.in, I); if (src) { s.src.add(src); src.onended = () => { s.src.delete(src); src._g.disconnect(); src.disconnect(); }; }
  }
  _src(inst, m, t, len, vel, to, I = INST[inst]) {
    const X = this.M.ctx, base = I.drum ? 60 : sampleOf(inst, m), b = this.M.bank.get(`n:${inst}:${base}`, 1); if (!b) return null; const src = X.createBufferSource(), g = X.createGain(); src.buffer = b; src._g = g; if (!I.drum) src.playbackRate.value = Math.pow(2, (m - base) / 12); g.gain.setValueAtTime(vel * b.g, t); const rel = I.hold ? I.rel : I.cut || 0; if (b.loop) { src.loop = true; src.loopStart = b.loop[0]; src.loopEnd = b.loop[1]; } if (rel) { g.gain.setValueAtTime(vel * b.g, t + len); g.gain.setTargetAtTime(0, t + len, rel / 4); src.start(t); src.stop(t + len + rel * 1.6); } else src.start(t); src.connect(g).connect(to); return src;
  }
  /** Plays a few single notes on top, for the name of a station. */
  sting(id, gain = 0.8) { const L = STING[id]; if (!L) return 0; const t = this.M.ctx.currentTime + 0.05, g = this.M.ctx.createGain(); g.gain.value = gain; g.connect(this.out); let end = 0; for (const [inst, m, at, len, v] of L) { const src = this._src(inst, m, t + at, len, v * 0.8, g); if (src) src.onended = () => { src._g.disconnect(); src.disconnect(); }; end = Math.max(end, at + len); } setTimeout(() => g.disconnect(), (end + 4) * 1000); return end; }
}

/** Music of a kind of room: [station, level, tone in Hz], then by what a shop sells, then single places. */
const ROOM = { bar: ['skjaergard', 0.55, 15000], lobby: ['kammer', 0.2, 9000], garage: ['sorlandet', 0.2, 3600], bank: ['kammer', 0.08, 5000], depot: ['kvadratur', 0.14, 3200], safehouse: ['sorlandet', 0.07, 2600] }, SELLS = { clothes: ['kvadratur', 0.18, 8000], cafe: ['skjaergard', 0.16, 6500], jewels: ['kammer', 0.14, 8000], bakery: ['sorlandet', 0.1, 4200], kiosk: ['skjaergard', 0.12, 4200], gear: ['sorlandet', 0.1, 4200], cosmetics: ['skjaergard', 0.12, 6500], sportshop: ['kvadratur', 0.14, 6500], grocery: ['skjaergard', 0.08, 4000], restaurant: ['kammer', 0.13, 7000], fastfood: ['skjaergard', 0.15, 6000], gym: ['kvadratur', 0.35, 11000], bar: ['skjaergard', 0.5, 15000] }, OWN = { brottsjo: ['kvadratur', 0.66, 15000] };
/** What was on when somebody last sat in it. */
const TASTE = { taxi: 'sorlandet', pickup: 'sorlandet', truck: 'sorlandet', van: 'sorlandet', camper: 'sorlandet', loader: 'sorlandet', snekke: 'sorlandet', adler: 'kammer', yacht: 'kammer', vento: 'nattferga', kombi: 'skjaergard', speedboat: 'kvadratur' }, MUTE = new Set(['bus', 'police', 'police_van', 'ambulance', 'heli']);
const TITLES = Object.fromEntries(Object.values(SONGS).map((s) => [s.id, s.name])), OPENAIR = new Set(['bar']);

export class Music {
  constructor(audio, bus, rev) {
    this.A = audio; this.ctx = audio.ctx; this.bank = audio.bank; this.bus = bus; this.rev = rev; this.todo = Object.keys(SONGS); this.score = new Deck(this, 'score'); this.air = new Deck(this, 'radio'); this.room = new Deck(this, 'room'); this.cue = 'none'; this.lvl = 1; this.boost = 0; this.air.onEnd = () => this._nextPiece(this.radio, this.air); this.room.onEnd = () => this._nextPiece(this.hall, this.room); this.hall = { station: null, at: {} }; this.told = {}; this.news = []; G.events.on('wanted', (e) => { const n = e?.stars ?? e?.level ?? e?.n ?? e?.to ?? 0; if (n >= 2 && !this.news.includes('chase')) this.news.push('chase'); });
    const M = this; this.radio = { station: 'off', phones: false, at: {}, set(id) { const p = G.player, v = p?.mode === 'ride' ? p.vehicle : null; if (v) v.station = id; M._tune(this, M.air, id, true); }, next() { const L = ['off', ...Object.keys(RADIO)], i = L.indexOf(this.station); this.set(L[(i + 1) % L.length]); if (this.station === 'off') G.hud?.note?.({ text: 'Radio off', icon: 'radio' }); }, names: Object.fromEntries(Object.keys(RADIO).map((k) => [k, STATION[k].name])) };
    // every station has been on the air since before the game began
    for (const R of [this.radio, this.hall]) for (const k in RADIO) { const L = RADIO[k]; R.at[k] = { i: Math.floor(R1() * L.length), beat: -1 }; }
  }
  /** What the story wants to hear: none tension chase bar mission action heist sneak end credits title. */
  set(name = 'none', level = 1) {
    if (!name) name = 'none'; if (name === 'bar') { this.boost = level; this.hallGo(true); name = 'none'; } else if (name !== 'none') this.boost = 0; if (name !== 'none' && !SONGS[name]) name = 'mission'; this.lvl = level; if (this.ctx.state !== 'running') { this.pending = [name, level]; return; } if (name === this.cue) { this.score.level(level); return; } const was = this.cue; this.cue = name; if (name === 'none') { this.score.stop(was === 'credits' || was === 'title' ? 4 : 2.4); return; } const hot = name === 'chase' || name === 'action'; if (this.ready(name)) this.score.play(name, { level, gap: hot ? 0.06 : 0.3, fade: hot ? 0.01 : 1.4, cut: hot ? 0.35 : 1.5 }); else { this.bank.want(keysOf(song(name)), 3); this.score.stop(1); this.late = name; }
  }
  ready(id) { const c = song(id); if (!c) return false; const K = keysOf(c); let n = 0; for (const k of K) if (this.bank.has(k)) n++; return n >= K.length * 0.92; }
  next() { const h = this.hall; if (h.station) { this.room.stop(0.3); if (h.at[h.station]) h.at[h.station].wait = null; this._nextPiece(h, this.room); } }
  hallGo() { /* the room follows in update() */ }
  get playing() { return this.score.on ? this.cue : null; }

  _tune(R, D, id, told = false) {
    if (R.station === id && D.on) return; const X = this.ctx; if (R.station && R.at[R.station] && D.live) { R.at[R.station].i = Math.max(0, RADIO[R.station].indexOf(D.live.id)); R.at[R.station].beat = D.beat || 0; R.at[R.station].when = X.currentTime; } R.station = id; D.stop(0.25); if (!RADIO[id]) return; const q = R.at[id], L = RADIO[id], c = song(L[q.i % L.length]); let b = q.beat < 0 ? Math.floor(R1() * 0.7 * c.beats / c.bar) * c.bar : q.beat + (X.currentTime - (q.when || 0)) * c.bpm / 60; if (b > c.beats - 8) { q.i = (q.i + 1) % L.length; b = 0; } q.wait = { id: L[q.i % L.length], from: b, told, t: X.currentTime }; this.bank.want(keysOf(song(q.wait.id)), 2); if (told) this._name(id, q.wait.id);
  }
  _name(station, piece) { if (G.titled) return; G.hud?.note?.({ text: `${STATION[station].name}: ${TITLES[piece]}`, icon: 'radio' }); }
  _nextPiece(R, D) { const id = R.station; if (!RADIO[id]) return; const q = R.at[id], L = RADIO[id]; q.i = (q.i + 1) % L.length; q.beat = 0; q.wait = { id: L[q.i], from: 0, talk: R === this.radio, t: this.ctx.currentTime }; this.bank.want(keysOf(song(L[q.i])), 2); }
  /** Starts what has been waiting for its recordings. With a host: the tune of the station, a few words, then the music. */
  _start(R, D) {
    const q = R.at[R.station], w = q?.wait; if (!w) return; const X = this.ctx; if (!this.ready(w.id)) { if (w.told && D.vol > 0.1 && !w.hiss) { w.hiss = true; } return; } if (w.talk && !w.said) { w.said = X.currentTime; const st = STATION[R.station], s = D.sting(R.station, 0.75); w.go = X.currentTime + s + 0.2; if (R1() > st.talk && !this.news.length) return; const text = this._words(R.station), h = st.host; w.sec = Math.min(5.8, 1.6 + text.length * 0.042); this.A.host?.(h[0], h[1], h[2], D.out, X.currentTime + s * 0.75, w.sec); if (D.vol > 0.05) G.after?.(s * 0.75, () => this._say(R, text, w.sec)); w.go += w.sec * 0.8; return; } if (w.go && X.currentTime < w.go) return; q.wait = null; D.play(w.id, { from: w.from, gap: w.from ? 0.08 : 0.1, fade: w.from ? 0.6 : 0.02 }); if (w.talk && R === this.radio) this._name(R.station, w.id);
  }

  /** The next thing to say: news first, then something not said lately. */
  _words(id) { const k = this.news.shift() || (G.weather?.kind === 'storm' ? 'storm' : null), pool = k && this.told[k] !== G.day ? NEWS[k] : null; if (pool) { this.told[k] = G.day; return pool[Math.floor(R1() * pool.length)]; } const L = WORDS[id], i = this.told[id] = this.told[id] === undefined ? Math.floor(R1() * L.length) : (this.told[id] + 1) % L.length; return L[i]; }
  /** As a line below the picture, unless somebody is talking there. */
  _say(R, text, sec) { if (this.air.vol < 0.05 || G.cam?.shot || G.paused || !RADIO[R.station]) return; const H = G.hud, name = STATION[R.station].name; if (H?.subtitle && !(H.subT > 0) && !(this.A.talking > 0.3)) H.subtitle(name, text, sec + 1.4); else H?.note?.({ text: `${name}: ${text}`, icon: 'radio', sec: sec + 2 }); }

  /** Every frame: who is heard and how loud. */
  update(dt) {
    const p = G.player, X = this.ctx; if (X.state !== 'running') return; if (this.pending) { const q = this.pending; this.pending = null; this.set(...q); } if (this.late && this.ready(this.late)) { const n = this.late; this.late = null; if (n === this.cue) this.score.play(n, { level: this.lvl, gap: 0.05, fade: 0.05 }); }
    this.t = (this.t || 0) - dt; if (this.t <= 0) { this.t = 0.12; if (this.todo.length) song(this.todo.pop()); /* read the sheet music early, one piece at a time */ this.score.tick(); this.air.tick(); this.room.tick(); this._start(this.radio, this.air); this._start(this.hall, this.room); }
    this.k = (this.k || 0) - dt; if (this.k > 0) return; this.k = 0.1; if (!p) return; const R = this.radio, v = p.mode === 'ride' ? p.vehicle : null, cue = this.score.on ? 1 : 0, talk = this.A.talking || 0, film = G.cam?.shot && !G.titled ? 1 : 0;
    // the car keeps the station it was left on
    if (v !== this.car) { this.car = v; if (v && v.radio !== false) { if (!v.station) { const L = Object.keys(RADIO); v.station = R.phones ? R.station : MUTE.has(v.kind) || v.type === 'bike' || v.type === 'heli' || v.type === 'sled' ? 'off' : TASTE[v.kind] && R1() < 0.7 ? TASTE[v.kind] : L[Math.floor(R1() * L.length)]; } this._tune(R, this.air, v.station, v.station !== 'off'); } else if (!R.phones && R.station !== 'off') this._tune(R, this.air, 'off'); }
    const hear = R.station !== 'off' && ((v && v.radio !== false && v.engineOn !== false) || R.phones); this.air.mix(hear ? (v ? 0.62 : 0.5) * (cue ? 0.16 : 1) * (1 - 0.55 * talk) * (film ? 0.25 : 1) : 0, v ? 15000 : 11000); this.score.mix((this.cue === 'title' || this.cue === 'credits' ? 0.85 : 0.6) * (1 - 0.45 * talk));
    // music that belongs to a place, or leaks out of its door in the evening
    const r = G.inside ? G.rooms?.byId?.[G.inside] : null, H = G.tod, late = H > 18 || H < 2.5; let st = null, vol = 0, tone = 15000, pan = 0; if (r) { const q = OWN[r.id] || (r.kind === 'shop' && SELLS[r.sells]) || ROOM[r.kind]; if (q && !(H > 2.5 && H < 7)) { st = q[0]; tone = q[2]; vol = q[1] * (r.kind === 'bar' ? (late ? 1 : 0.4) * (this.boost ? 0.8 + 0.5 * this.boost : 1) : 1); } }
    else if (late && !v) { if ((this.seek = (this.seek || 0) - 1) <= 0) { this.seek = 8; this.bars ||= CITY.places.length ? CITY.places.filter((q) => OPENAIR.has(CITY.kinds[q[1]])) : null; this.door = null; let b = 60; for (const q of this.bars || []) { const d = Math.hypot(q[2] - p.x, q[3] - p.z); if (d < b) { b = d; this.door = q; } } } const q = this.door; if (q) { const d = Math.max(0, Math.hypot(q[2] - p.x, q[3] - p.z) - 7), u = 1 - sat(d / 50); st = q[0] === 'Bar Brottsjø' ? 'kvadratur' : ['skjaergard', 'kvadratur', 'sorlandet'][q[0].length % 3]; vol = u * u * 0.3; tone = 190 + 420 * u * u; const a = Math.atan2(q[2] - p.x, q[3] - p.z) - (G.cam?.viewYaw ?? 0); pan = -Math.sin(a) * sat(d / 8) * 0.7; } }
    if (R.phones && R.station !== 'off') vol *= 0.3; if (st !== this.hall.station) this._tune(this.hall, this.room, st); this.room.mix(vol * (cue ? 0.35 : 1) * (1 - 0.35 * talk) * (film ? 0.6 : 1), tone, pan);
  }
  get bpm() { return this.room.on && this.room.vol > 0.05 ? this.room.bpm : this.air.on && this.air.vol > 0.05 ? this.air.bpm : undefined; }
  get beat() { return this.room.on && this.room.vol > 0.05 ? this.room.beat : this.air.on && this.air.vol > 0.05 ? this.air.beat : undefined; }
}
