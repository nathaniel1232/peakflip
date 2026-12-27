// Fooling about: emotes, falling over on purpose, picking people up, pranks that pay, and cheats that bend the world.
import { G } from '../core/G.js';
import { GRAV, damp } from '../core/math.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)], note = (t, tone = 'good', icon = 'flag') => G.hud?.note?.(t, { tone, icon });
const EMOTES = [['dance_a', 'Dance', 1], ['dance_b', 'Dance harder', 1], ['clap', 'Clap'], ['laugh', 'Laugh'], ['wave', 'Wave'], ['cheer', 'Cheer'], ['salute', 'Salute'], ['selfie', 'Selfie'], ['sleep_ground', 'Take a nap', 1]];

/** Small goals all over the valley. on = event, ok(event, state, player) answers true when it is done. */
export const PRANKS = [
  { id: 'cannon', name: 'Human cannonball', text: 'Fly 150 metres out of the cannon at the fair.', pay: 300, on: 'cannonland', ok: (e) => e.d >= 150 },
  { id: 'cannon2', name: 'Air mail', text: 'Fly 250 metres out of the cannon. Skis help.', pay: 800, on: 'cannonland', ok: (e) => e.d >= 250 },
  { id: 'cowthrow', name: 'Rodeo', text: 'Pull the lever on the merry-go-round and get thrown off a cow.', pay: 200, on: 'cowthrow' },
  { id: 'tramp', name: 'Sky high', text: 'Bounce as high as the trampoline goes.', pay: 150, on: 'trampoline' },
  { id: 'ding', name: 'Strong arm', text: 'Ring the bell on the high striker.', pay: 100, on: 'ding' },
  { id: 'ducks', name: 'Duck season', text: 'Shoot 60 ducks at the fair.', pay: 300, on: 'duck', n: 60 },
  { id: 'snow', name: 'Snowball fight', text: 'Hit 25 people with snowballs.', pay: 200, on: 'snowball', n: 25 },
  { id: 'heads', name: 'Hat trick', text: 'Hit 10 people in the head with snowballs.', pay: 250, on: 'snowball', n: 10, ok: (e) => e.head },
  { id: 'yodel', name: 'Local star', text: 'Knock over 5 people with one yodel.', pay: 300, on: 'yodel', ok: (e) => e.n >= 5 },
  { id: 'cheese', name: 'Rolling fondue', text: 'Knock over 3 people with one cheese.', pay: 350, on: 'cheesehit', ok: (e) => e.n >= 3 },
  { id: 'cows', name: 'Cow delivery', text: 'Hit 15 people with a cow.', pay: 400, on: 'cowhit', n: 15 },
  { id: 'fire', name: 'New Year early', text: 'Topple 4 people with one firework.', pay: 300, on: 'firework', ok: (e) => e.n >= 4 },
  { id: 'hook', name: 'Come here', text: 'Pull 10 people towards you with the rope gun.', pay: 250, on: 'hooked', n: 10 },
  { id: 'throw', name: 'Human snowball', text: 'Pick up a person and throw them 12 metres.', pay: 250, on: 'thrown', ok: (e) => e.d >= 12 },
  { id: 'bowl', name: 'Bowling', text: 'Throw a person into another person.', pay: 400, on: 'bowled' },
  { id: 'tumble', name: 'Rolling stone', text: 'Tumble 60 metres down a slope.', pay: 300, on: 'tumble', ok: (e) => e.d >= 60 },
  { id: 'tumble2', name: 'Avalanche of one', text: 'Tumble 200 metres down a slope.', pay: 900, on: 'tumble', ok: (e) => e.d >= 200 },
  { id: 'party', name: 'Flash mob', text: 'Get 5 people to dance with you.', pay: 300, on: 'party', ok: (e) => e.n >= 5 },
  { id: 'jet', name: 'Above the clouds', text: 'Fly 120 metres above the ground with the rocket pack.', pay: 300, on: 'jet', ok: (e) => e.h >= 120 },
  { id: 'tipsy', name: 'One more', text: 'Have 6 drinks.', pay: 100, on: 'drink', n: 6 },
  { id: 'cop', name: 'Borrowed blue', text: 'Drive a police car.', pay: 400, on: 'ride', ok: (e) => /police/.test(e.kind) },
  { id: 'groomer', name: 'Slow getaway', text: 'Take a snow groomer for a ride.', pay: 200, on: 'ride', ok: (e) => e.kind === 'groomer' },
  { id: 'speed', name: 'Radar love', text: 'Reach 150 km/h on skis.', pay: 500, on: 'speed', ok: (e) => e.v >= 150 },
  { id: 'ram', name: 'Not necessary', text: 'Win 3 rampages.', pay: 600, on: 'rampage', n: 3, ok: (e) => e.won },
  { id: 'five', name: 'Popular', text: 'Get five stars from the police.', pay: 500, on: 'wanted', ok: (e) => e.level >= 5 },
];
/** Silly modes. word = typed anywhere in the game. */
export const CHEATS = [
  { id: 'moon', name: 'Moon gravity', word: 'moon' }, { id: 'leap', name: 'Super jump', word: 'leap' }, { id: 'fast', name: 'Fast legs', word: 'zoom' }, { id: 'jet', name: 'Endless rocket pack', word: 'rocket' },
  { id: 'dance', name: 'Everybody dances', word: 'disco' }, { id: 'riot', name: 'Everybody fights', word: 'riot' }, { id: 'rain', name: 'It rains cows', word: 'cow' }, { id: 'giant', name: 'Giant you', word: 'giant', not: 'tiny' }, { id: 'tiny', name: 'Tiny you', word: 'tiny', not: 'giant' }, { id: 'small', name: 'Tiny everybody', word: 'gnome' },
  { id: 'boom', name: 'Exploding shots', word: 'boom' }, { id: 'nocops', name: 'No police', word: 'peace' }, { id: 'god', name: 'Cannot be hurt', word: 'stone' },
  { id: 'toys', name: 'All weapons', word: 'toys', once: true }, { id: 'cash', name: '5000 francs', word: 'cash', once: true }, { id: 'wanted', name: 'One more star', word: 'cops', once: true }, { id: 'clean', name: 'Lose the police', word: 'clean', once: true },
];
/** What the toy shop on the phone sells. */
export const WARES = [['cheese', 'Cheese cannon', 'Rolls downhill, takes people along', 350], ['cow', 'Cow launcher', 'The cow does not mind', 600], ['rocket', 'Firework launcher', 'Loud, colourful, harmless enough', 250], ['rope', 'Rope gun', 'Pulls you to walls, or people to you', 500], ['jet', 'Rocket pack', 'Jump, then hold jump again to fly', 1200]];

/** What to try next, one at a time, while nothing else is going on. */
const TIPS = ['Press {grab} next to somebody to pick them up. {attack} throws them', 'Press {tumble} on a steep slope and see how far you roll', 'Press {emote} to dance. People may join in', 'The funfair in the village has a cannon. You are the ball', 'The toy shop on your phone sells a cow launcher', 'Open the map and choose Go there to travel for free', 'Hold {aim} with a gun and people put their hands up', 'Pranks on your phone pay money for nonsense', 'Rampages in the village: one weapon, one minute, no police', 'Type moon anywhere for moon gravity. More cheats are on your phone'];

export class Antics {
  constructor() {
    this.done = new Set(); this.count = {}; this.on = {}; this.emote = -1; this.t = 0; this.carry = null; this.tum = null; this.word = ''; this.wasV = null;
    for (const ev of new Set(PRANKS.map((q) => q.on))) G.events.on(ev, (e) => this._score(ev, e || {}));
    G.save?.part?.('antics', { get: () => ({ done: [...this.done], count: this.count, jet: !!G.player.jet }), set: (v) => { this.done = new Set(v.done || []); this.count = v.count || {}; G.player.jet = !!v.jet; } });
    G.events.on('respawn', () => this._drop());
  }
  _score(ev, e) {
    for (const q of PRANKS) { if (q.on !== ev || this.done.has(q.id) || (q.ok && !q.ok(e))) continue; if (q.n) { this.count[q.id] = (this.count[q.id] || 0) + 1; if (this.count[q.id] < q.n) continue; } this.done.add(q.id); G.economy?.add?.(q.pay, q.name); G.hud?.banner?.(q.name, `Prank ${this.done.size} of ${PRANKS.length}, ${q.pay} francs`, 'good'); G.audio?.play('register', { vol: 0.6 }); }
  }
  buy(id) { const w = WARES.find((q) => q[0] === id), p = G.player; if (id === 'jet' ? p.jet : false) return false; if (!G.economy.spend(w[3], w[1])) return false; if (id === 'jet') { p.jet = true; G.hud?.help?.('Press {jump}, then hold {jump} in the air to fly', 6); } else { p.give(id, 60); p.equip(id); } return true; }

  // ---- cheats ----------------------------------------------------------------------------------------------------------------------------
  cheat(id, want = !this.on[id]) {
    const c = CHEATS.find((q) => q.id === id), p = G.player; if (!c) return; if (c.once) { if (id === 'toys') { for (const k in G.weaponsTable) p.give(k, 90); p.jet = true; } else if (id === 'cash') G.economy?.add?.(5000, 'Under the mattress'); else if (id === 'wanted') G.police?.set(Math.min(5, (G.police.level || 0) + 1)); else G.police?.clear?.(); note(c.name, 'good', 'star'); return; }
    this.on[id] = want; if (want && c.not) this.on[c.not] = false; GRAV.k = this.on.moon ? 0.22 : 1; GRAV.j = this.on.leap ? 2.6 : 1; p.foot.boost = this.on.fast ? 2.4 : 1; p.freeJet = !!this.on.jet; if (this.on.jet) p.jet = true; if (G.police && id === 'nocops') { if (want) G.police.clear?.(); G.police.off = want; } if (id === 'god') p.god = want; if (id === 'small' && !want) this._sizes(1); note(`${c.name} ${want ? 'on' : 'off'}`, 'good', 'star'); G.audio?.play('ui_select', { vol: 0.5 }); this._size(p);
  }
  _size(p) { const c = p.char, base = p.look?.height || 1, k = this.on.giant ? 2.4 : this.on.tiny ? 0.4 : 1; p.size = k; if (c && Math.abs(c.scale - base * k) > 0.01) c.scale = base * k; }
  _sizes(k) { for (const n of G.ai?.people || []) if (n.char) n.char.scale = (n.look?.height || 1) * k; }
  _typed() { const L = G.input.typed; if (!L.length || G.input.ui) return; for (const c of L) { this.word = (this.word + c).slice(-8); for (const q of CHEATS) if (this.word.endsWith(q.word)) { this.word = ''; this.cheat(q.id); break; } } }
  _chaos(dt, p) {
    const O = this.on; this.t -= dt; if (O.rain && (this.cow = (this.cow || 0) - dt) <= 0) { this.cow = 0.45; const a = R() * 6.28, r = 4 + R() * 22, T = G.combat.toys, y = p.y + 34, q = T.add('cow', p, p.x + p.vx * 1.6 + Math.cos(a) * r, y, p.z + p.vz * 1.6 + Math.sin(a) * r, (R() - 0.5) * 4, -4, (R() - 0.5) * 4); q.t = 3; if (R() < 0.8) q.hit.add(p); if (R() < 0.4) G.audio?.play('moo', { x: q.x, y: p.y + 8, z: q.z, rate: 0.8 + R() * 0.6 }); }
    if (O.giant && p.mode === 'foot' && p.speed > 3 && p.foot.grounded) { this.step = (this.step || 0) - dt; if (this.step <= 0) { this.step = 0.42; G.combat.toys.blast(p.x, p.y + 0.5, p.z, 3.2, 7, p); G.cam?.addShake(0.12); G.fx?.burst('snowpuff', p.x, p.y + 0.1, p.z, { size: 1, n: 6 }); G.audio?.play('thud', { x: p.x, y: p.y, z: p.z, rate: 0.6 }); } }
    if (this.t > 0) return; this.t = 0.7; this._size(p); if (O.small) this._sizes(0.45); if (!O.dance && !O.riot) return; const near = (G.ai?.people || []).filter((n) => n.able && n.mode === 'foot' && n.distTo(p) < 45 && !n.team && !n.loyal); if (O.dance) for (const n of near) if (!/dance/.test(n.char?.clip || '')) this._groove(n, 5); if (O.riot) for (const n of near) if (n.act?.k !== 'attack' && R() < 0.5) { const o = pick(near); if (o !== n && n.distTo(o) < 25) n.attack(o); }
  }
  _groove(n, T = 8) { n.act = { k: 'gawk', t: 0, T, at: G.player }; n.char?.play(pick(['dance_a', 'dance_b']), { loop: true, fade: 0.3, speed: 0.92 + R() * 0.16 }); n._groove = G.time + T; }

  // ---- emotes, tumbling, carrying ---------------------------------------------------------------------------------------------------------
  _emote(p) { this.emote = (this.emote + 1) % EMOTES.length; const e = EMOTES[this.emote]; this.em = { t: 0, clip: e[0], dance: /dance/.test(e[0]), loop: !!e[2] }; p.char?.play(e[0], { loop: !!e[2], fade: 0.2 }); G.hud?.help?.(`${e[1]}. {emote} for the next one`, 3); if (e[0] === 'laugh' || e[0] === 'cheer') G.audio?.say?.(p, 'happy', 1.2); }
  _emoting(p, dt) {
    const e = this.em; if (!e) return; e.t += dt; const I = G.input; if (p.mode !== 'foot' || I.moveX || I.moveY || I.pressed('attack') || I.pressed('jump') || p.aiming || (!e.loop && e.t > 4)) { if (e.loop) p.char?.stop?.(0.2); this.em = null; this.emote = e.loop || e.t > 4 ? this.emote : this.emote; return; } if (!e.dance || (e.n = (e.n || 0) - dt) > 0) return; e.n = 1.1; let k = 0; for (const n of G.ai?.people || []) { if (!n.able || n.mode !== 'foot' || n.distTo(p) > 13) continue; if (n._groove > G.time) { k++; continue; } if (!n.act && !n.hostileTo && n.role !== 'police' && R() < 0.4) { this._groove(n, 14); if (R() < 0.4) n.bark?.('laugh'); k++; } } if (k) G.events.emit('party', { n: k });
  }
  _tumble(p) { const f = p.mode === 'foot', s = Math.sin(p.yaw), c = Math.cos(p.yaw), v = p.speed; p.knockdown(s * (1.5 + v * 0.25), f && !p.foot.grounded ? 0.5 : 2.6, c * (1.5 + v * 0.25)); }
  _falling(p) { if (p.mode === 'down') { if (!this.tum) this.tum = { x: p.x, z: p.z, y: p.y }; this.tum.d = Math.hypot(p.x - this.tum.x, p.z - this.tum.z); return; } const q = this.tum; if (!q) return; this.tum = null; if (q.d < 15 || G.fate?.busy) return; const best = !(this.count.best >= q.d); if (best) this.count.best = q.d; note(`Tumbled ${Math.round(q.d)} metres${best ? ', a new record' : ''}`, best ? 'good' : 'info'); G.economy?.add?.(Math.round(q.d * 0.6), 'Style points'); G.events.emit('tumble', { d: q.d }); }
  _grab(p) {
    let b = null, d = 2.3; for (const n of G.ai?.people || []) { if (n.removed || n.mode === 'ride' || n.mode === 'lift' || n.mode === 'scene' || n.team || n.loyal || n === G.leads?.partner) continue; const e = n.distTo(p); if (e < d) { d = e; b = n; } } if (!b) { G.hud?.help?.('Stand next to somebody to pick them up', 2.5, 'grabnone'); return; }
    const o = b; this.carry = { o, t: 0, keep: o.persist }; o.persist = true; o._drop?.(); o.act = null; o.char?.reset?.(); if (o.dead || o.ko) { this.carry.limp = true; } o.hold('scene', 'foot'); o.char?.play('sleep_ground', { loop: true, fade: 0.05 }); p.char?.play('hands_up', { loop: true, upper: true, fade: 0.15 }); G.audio?.say?.(o, 'scared', 1.2); G.audio?.play('cloth', { x: p.x, y: p.y + 1, z: p.z }); G.hud?.help?.('{attack} throws, {grab} puts down', 4, 'carry'); o.bark?.(pick(['shock', 'hit', 'scared'])); if (!o.dead && !o.ko) G.ai?.crime?.({ kind: 'reckless', x: p.x, z: p.z, by: p, victim: o, heat: 0.15 });
  }
  _drop(throwIt = false) {
    const c = this.carry, p = G.player; if (!c) return; this.carry = null; const o = c.o; p.char?.stop?.(0.15); if (o.removed) return; const yaw = throwIt ? G.cam.viewYaw : p.yaw, s = Math.sin(yaw), k = Math.cos(yaw); o.mode = 'foot'; o.persist = c.keep; o.place(p.x + s * 0.7, p.y + (throwIt ? 1.6 : 0.3), p.z + k * 0.7, yaw); o.char?.reset?.(); if (!throwIt) { o.foot.reset(o.x, o.z, o.yaw); if (!c.limp) o.flee?.(p, 6); else o.knockdown(0, 0.4, 0); return; }
    const v = 13.5 + p.speed * 0.6, up = 5 + Math.max(0, -G.cam.viewPitch * 0 + G.cam.dir.y) * 9; p.char?.play('throw', { upper: true, fade: 0.05 }); G.audio?.play('whoosh', { x: p.x, y: p.y + 1.5, z: p.z, vol: 0.8, rate: 0.7 }); o.vx = o.vy = o.vz = 0; o.knockdown(s * v, up, k * v); this.toss = { o, x: p.x, z: p.z, t: 0, hit: false }; G.events.emit('hit', { target: o, by: p, amount: 3, type: 'prank', x: o.x, y: o.y, z: o.z, dx: s, dz: k }); p.busy = 0.35;
  }
  /** Whoever is thrown takes everybody along who stands in the way. */
  _tossed(dt) {
    const q = this.toss; if (!q) return; q.t += dt; const o = q.o, d = Math.hypot(o.x - q.x, o.z - q.z), H = q.hits ||= [], was = H.length;
    if (was < 9 && o.speed > 3) G.physics.actorsNear(o.x, o.z, 1, (a) => { const n = a.ref; if (n === o || n === G.player || a.type !== 'char' || n.mode === 'down' || H.includes(n) || Math.abs(a.y - o.y) > 1.6) return; H.push(n); });
    for (let i = was; i < H.length; i++) { const k = 0.7 - Math.min(i, 5) * 0.06, r = (Math.random() - 0.5) * 3; G.combat.toys._topple(H[i], o.vx * k + r, 3, o.vz * k - r, G.player); G.audio?.play('bodyfall', { x: H[i].x, y: H[i].y + 0.8, z: H[i].z }); } if (!was && H.length) G.events.emit('bowled', {});
    if (q.t > 1 && (o.speed < 1 || q.t > 5)) { this.toss = null; if (H.length > 2) note(`Strike! ${H.length} people went down`); else if (d > 5) note(`Threw somebody ${Math.round(d)} metres`); if (d > 5) G.events.emit('thrown', { d }); }
  }

  _tips(dt, p) { if (G.missions?.active || G.activities?.active || G.police?.level || G.phone?.isOpen || G.shopping || !p.able) { this.tipT = Math.min(this.tipT ?? 40, 40); this.tipT = Math.max(this.tipT, 20); return; } this.tipT = (this.tipT ?? 40) - dt; if (this.tipT > 0) return; this.tipT = 75; const i = this.count.tip || 0; if (i >= TIPS.length) { this.tipT = 1e9; return; } this.count.tip = i + 1; G.hud?.help?.(TIPS[i], 7); }
  /** Before the player moves. */
  before(dt, p) {
    const I = G.input; if (I.typed.length) this._typed(); this._chaos(dt, p); this._tips(dt, p); this._falling(p); this._emoting(p, dt); this._tossed(dt); if (p.mode === 'ski' && p.speed * 3.6 > (this.vmax || 100)) { this.vmax = p.speed * 3.6; G.events.emit('speed', { v: this.vmax }); } if (p.vehicle !== this.wasV) { this.wasV = p.vehicle; if (p.vehicle?.driver === p) G.events.emit('ride', { kind: p.vehicle.kind || '' }); }
    const c = this.carry; if (c) { c.t += dt; const o = c.o; if (o.removed || p.mode !== 'foot' || !p.able) { this._drop(); return; } if (c.t > 0.3 && (I.pressed('attack') || I.pressed('grab'))) { const t = I.pressed('attack'); I.eat('attack'); I.eat('grab'); this._drop(t); return; } const s = Math.sin(p.yaw), k = Math.cos(p.yaw), y = p.y + 1.78 * (p.char?.scale || 1) + Math.sin(G.time * 9) * 0.02; o.x = p.x - k * 0.1; o.z = p.z + s * 0.1; o.y = y; o.yaw = p.yaw - Math.PI / 2; o._sync?.(dt); p.aiming = false; return; }
    if (G.scene2d || G.shopping || G.phone?.isOpen || !p.able) return; if (I.pressed('tumble') && (p.mode === 'foot' || p.mode === 'ski')) this._tumble(p); else if (p.mode === 'foot' && p.busy <= 0) { if (I.pressed('emote')) this._emote(p); else if (I.pressed('grab') && p.foot.grounded) this._grab(p); }
  }
}
void damp;
