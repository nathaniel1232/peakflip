// The place itself: the quiet of the mountain, the hum of the village, birds, bells, dogs, people on terraces, snow in the air.
import { G } from '../core/G.js';
import { landmark } from '../world/layout.js';

const R1 = Math.random, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, CITY = [1010, 640], SPA = [640, 1230];
/** How full a terrace is: people come at eleven, stay for the sun and leave when it goes. */
const full = (h) => sm(9.5, 11.5, h) * (1 - sm(15.8, 17.4, h));

export class Ambience {
  constructor(A) { this.A = A; this.hour = -1; this.bird = 4; this.dog = 25; this.boom = 40; this.t = 0; this.fresh = 0; }
  update(dt) {
    const A = this.A, p = G.player; if (!p) return; if (!this.hill) { this.hill = A.loop('amb_mountain', { vol: 0 }); this.city = A.loop('amb_town', { vol: 0 }); this.storm = A.loop('blizzard_loop', { vol: 0 }); this.crowd = A.loop('crowd_loop', { x: 0, y: 0, z: 0, vol: 0 }); this.room = null; } if ((this.t -= dt) > 0) return; const q = 0.2 - this.t; this.t = 0.2; const E = A.ear, h = G.tod, W = G.weather?.v || {}, day = sm(6.5, 8, h) * (1 - sm(17, 18.6, h)), out = G.inside ? 0 : 1, d1 = Math.hypot(E.x - CITY[0], E.z - CITY[1]), d2 = Math.hypot(E.x - SPA[0], E.z - SPA[1]), town = Math.max(1 - sm(160, 620, d1), 0.6 * (1 - sm(120, 480, d2))) * (1 - sm(40, 160, E.y - 60)), awake = 0.35 + 0.65 * sm(6, 8.5, h) * (1 - sm(22, 25, h));
    this.hill.set({ vol: (0.5 + 0.3 * sm(100, 600, E.y)) * (1 - 0.6 * town) }); this.city.set({ vol: town * awake * 0.9 }); this.storm.set({ vol: sat((W.snow || 0) * 0.62 + sat((W.wind || 0) - 9) * 0.05) * (out ? 1 : 0.35) });
    // terraces in the sun, and rooms full of people
    const T = G.town?.buildings?.terraces; let best = 75, at = null; if (out && T) for (const id in T) { const s = T[id].seats?.[0] || T[id].stand?.[0]; if (!s) continue; const d = Math.hypot(s.x - E.x, s.z - E.z); if (d < best) { best = d; at = s; } } const r = G.inside ? G.town?.rooms?.[G.inside] : null; if (r) { const n = G.ai?.crowd?.room?.(r.id)?.length ?? r.people?.length ?? 0, k = r.kind === 'bar' ? 0.75 : r.kind === 'hut' ? 0.6 : r.kind === 'lobby' ? 0.3 : 0; this.crowd.set({ x: r.x, y: r.y + 1.6, z: r.z, vol: k * sat(n / 7) }); } else if (at) this.crowd.set({ x: at.x, y: at.y + 1.2, z: at.z, vol: 0.55 * full(h) * (W.snow > 0.5 ? 0.15 : 1) }); else this.crowd.set({ vol: 0 });
    // the church strikes the hour
    const H = Math.floor(h); if (H !== this.hour) { const first = this.hour < 0; this.hour = H; const c = landmark.church, d = Math.hypot(c.x - E.x, c.z - E.z); if (!first && d < 1500 && !G.titled) { const n = Math.min(4, ((H + 11) % 12) + 1); for (let i = 0; i < n; i++) G.after(i * 2.1, () => A.play('church_bell', { x: c.x, y: (G.world?.heightAt(c.x, c.z) ?? 0) + 30, z: c.z, vol: 0.9 })); } }
    if (G.cam?.shot && !G.titled) return;
    if ((this.bird -= q) <= 0) { this.bird = 5 + R1() * 13; if (out && day > 0.5 && !(W.snow > 0.4) && (G.world?.forestAt?.(E.x, E.z) ?? 0) > 0.15) { const a = R1() * 6.283, d = 12 + R1() * 26; A.play('birds', { x: E.x + Math.sin(a) * d, y: E.y + 5 + R1() * 6, z: E.z + Math.cos(a) * d, vol: 0.8, rate: 0.9 + R1() * 0.25 }); } }
    if ((this.dog -= q) <= 0) { this.dog = 28 + R1() * 60; if (town > 0.4 && out) { const a = R1() * 6.283, d = 60 + R1() * 90, n = 1 + Math.floor(R1() * 3), k = 0.9 + R1() * 0.3; for (let i = 0; i < n; i++) G.after(i * (0.42 + R1() * 0.2), () => A.play('dog_bark', { x: E.x + Math.sin(a) * d, y: E.y, z: E.z + Math.cos(a) * d, vol: 1, rate: k })); } }
    // the morning after a snowfall the patrol blasts the slopes, far away
    if ((W.snow || 0) > 0.7) this.fresh = Math.min(1, this.fresh + q * 0.02); if ((this.boom -= q) <= 0) { this.boom = 16 + R1() * 30; if (this.fresh > 0.3 && h > 6.6 && h < 8.6 && !(W.snow > 0.5)) { const a = R1() * 6.283; A.play('explosion', { x: E.x + Math.sin(a) * 700, y: E.y + 120, z: E.z + Math.cos(a) * 700, vol: 1 }); } else if (h > 8.6) this.fresh = 0; }
  }
}
