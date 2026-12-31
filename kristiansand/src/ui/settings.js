// What can be changed, where it is kept, and the list that shows it (title screen, pause menu and phone use the same one).
import { G } from '../core/G.js';
import { RANGE } from '../world/stream.js';
import { POLY } from '../render/look.js';
import { el } from './dom.js';
import { icon } from './icons.js';

const KEY = 'sorland-outlaw-settings', mem = {};
const DEF = { quality: 'auto', look: 'poly', fov: 0, shake: 1, sens: 1, invertY: false, master: 0.8, music: 0.7, voices: 0.9, subs: 1, hud: 'full', streaks: false, tips: true };
export const S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { Object.assign(S, mem); }
/** scale: size the scene is drawn at. px: most pixels of the finished picture. far, near: how far houses and fine ground reach, as a part of the full distance. shade: shadows are drawn every n-th frame. */
const Q = POLY ? {
  auto: { min: 0.5, max: 1, dyn: true, px: 1.6e6, aa: 2, far: 0.75, near: 0.9, shade: 1, step: 1 }, low: { scale: 0.6, px: 1.1e6, aa: 0, far: 0.6, near: 0.75, shade: 2 }, medium: { scale: 0.8, px: 1.6e6, aa: 2, far: 0.8, near: 1, shade: 1 }, high: { scale: 1, px: 2.1e6, aa: 4, far: 1.2, near: 1.1, shade: 1 }, best: { scale: 1, px: 4.2e6, aa: 4, far: 2, near: 1.6, shade: 1 },
} : {
  auto: { min: 0.58, max: 1, dyn: true, px: 2.4e6, ao: true, far: 1, near: 1, shade: 1 }, low: { scale: 0.58, px: 1.3e6, ao: false, far: 0.5, near: 0.7, shade: 2 }, medium: { scale: 0.67, px: 1.9e6, ao: true, far: 0.75, near: 0.9, shade: 1 },
  high: { scale: 0.77, px: 2.6e6, ao: true, far: 1, near: 1, shade: 1 }, best: { scale: 1, px: 4.2e6, ao: true, far: 1.45, near: 1.35, shade: 1 },
};
const FULL = { ...RANGE }; let step = 0, slow = 0, fast = 0;
/** How far the city is built, 1 = the full distance. Parts with their own distances (trees, lamps, people) read G.reach. */
function reach(far, near) { G.reach = far; RANGE.far = Math.round(FULL.far * far); RANGE.ground = Math.round(FULL.ground * near); RANGE.near = Math.round(FULL.near * Math.min(1.2, near)); G.stream?.plan?.(G.stream.x, G.stream.z); }
/** Shadows are drawn from the outside in; on weak machines only every second picture. The maps keep their place meanwhile, so nothing swims. */
function shade(n) { const H = G.pipeline?.shadows; if (!H || H._each === n) return; H._each = n; if (n < 2) { delete H.arm; return; } const arm = Object.getPrototypeOf(H).arm; let i = 0; H.arm = function (f) { arm.call(this, f); if (!this.force && i++ % n) this._armed = false; }; }
/** Puts the settings into the running game. */
export function apply() {
  const P = G.pipeline, I = G.input, q = G.soft && S.quality === 'auto' && POLY ? { scale: 0.5, px: 7e5, aa: 0, far: 0.5, near: 0.7, shade: 3 } : Q[S.quality] || Q.auto; step = q.step || 0; slow = fast = 0; G.quality = S.quality === 'auto' ? 'high' : S.quality;
  if (P) { P.dynamic = !!q.dyn; P.minScale = q.min ?? 0.5; P.maxScale = q.max ?? 1; P.maxPixels = q.px; P.aoOn = !!q.ao; if (POLY) { P.samples = q.aa; P.maxCanvas = q.px * 1.4; } if (q.scale) P.scale = q.scale; if (P._css) P.resize(...P._css); P.blurOn = S.streaks; shade(q.shade); } reach(q.far, q.near);
  if (I) { I.sens = S.sens; I.invertY = S.invertY; } if (G.cam) { G.cam.userFov = S.fov; G.cam.userShake = S.shake; } const A = G.audio; if (A?.volume) { A.volume('master', S.master); A.volume('music', S.music); A.volume('voice', S.voices); } document.getElementById('ui')?.style.setProperty('--subs', S.subs); if (G.hud) G.hud.mode = S.hud;
}
/** Automatic: when a smaller picture was not enough, less of the distance is built, and comes back when there is room for it. Called once per frame. */
export function watch(raw) {
  if (S.quality !== 'auto' || G.paused || G.titled || !G.perf || !(G.pipeline?.dynamic)) return; const ms = G.perf.frame, P = G.pipeline; if (ms > 25 && P.scale <= P.minScale + 0.02) { slow += ms > 45 ? raw * 3 : raw; fast = 0; } else if (ms < (POLY ? 17.5 : 14.5)) { fast += raw; slow = 0; } else slow = Math.max(0, slow - raw); const to = slow > 7 ? Math.min(3, step + 1) : fast > (POLY ? 25 : 45) ? Math.max(0, step - 1) : step; if (to === step) return;
  step = to; slow = fast = 0; reach([1, 0.75, 0.55, 0.4][step], [1, 0.9, 0.75, 0.65][step]); shade(step > 1 ? 2 : 1); if (POLY) { P.samples = [4, 2, 0, 0][step]; if (P._css) P.resize(...P._css); } else P.aoOn = step < 3;
}
export function change(k, v) { S[k] = v; mem[k] = v; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* only for this visit */ } apply(); }
export const reset = () => { Object.assign(S, DEF); try { localStorage.removeItem(KEY); } catch { /* fine */ } apply(); };

const pc = (v) => `${Math.round(v * 100)} %`, range = (a, b, step) => { const L = []; for (let v = a; v <= b + 1e-6; v += step) L.push(Math.round(v * 1000) / 1000); return L; };
/** One row each: key, name, choices, how a choice reads, and a note where the name is not enough. */
export const ROWS = [
  { k: 'look', name: 'Look', list: ['poly', 'full'], say: (v) => ({ poly: 'Low poly', full: 'Detailed' }[v]), note: 'Low poly is much lighter for the computer. Detailed needs a strong graphics card. Reload the page after you change it' },
  { k: 'quality', name: 'Picture', list: ['auto', 'low', 'medium', 'high', 'best'], say: (v) => ({ auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High', best: 'Highest' }[v]), note: 'Sharpness, shadows and how far you see. Automatic keeps it smooth' },
  { k: 'fov', name: 'Field of view', list: range(-8, 16, 4), say: (v) => (v > 0 ? `${v}° wider` : v < 0 ? `${-v}° narrower` : 'Normal') }, { k: 'shake', name: 'Camera shake', list: [0, 0.5, 1], say: (v) => ({ 0: 'Off', 0.5: 'Half', 1: 'Full' }[v]) }, { k: 'streaks', name: 'Motion blur', list: [false, true], say: (v) => (v ? 'On' : 'Off') },
  { k: 'sens', name: 'Mouse speed', list: range(0.4, 2.4, 0.2), say: pc }, { k: 'invertY', name: 'Mouse up looks', list: [false, true], say: (v) => (v ? 'Down' : 'Up') },
  { k: 'master', name: 'Volume', list: range(0, 1, 0.1), say: pc }, { k: 'music', name: 'Music', list: range(0, 1, 0.1), say: pc }, { k: 'voices', name: 'Voices', list: range(0, 1, 0.1), say: pc },
  { k: 'subs', name: 'Subtitle size', list: [1, 1.25, 1.5], say: (v) => ({ 1: 'Normal', 1.25: 'Large', 1.5: 'Very large' }[v]) }, { k: 'hud', name: 'On screen', list: ['full', 'min', 'off'], say: (v) => ({ full: 'Everything', min: 'Without map', off: 'Almost nothing' }[v]) }, { k: 'tips', name: 'Tips', list: [false, true], say: (v) => (v ? 'On' : 'Off') },
];
/** The list as elements. Every row understands step(-1 | 1). */
export function rows() { return ROWS.map((r) => { const v = el('b'), step = (d) => { const i = r.list.findIndex((q) => q === S[r.k] || (typeof q === 'number' && Math.abs(q - S[r.k]) < 1e-3)), n = r.list.length === 2 ? (i + 1) % 2 : Math.max(0, Math.min(r.list.length - 1, (i < 0 ? 0 : i) + d)); if (n !== i) { change(r.k, r.list[n]); G.audio?.play?.('ui_move', { vol: 0.4 }); } paint(); }, less = el('button', 'arrow', icon('back')), more = el('button', 'arrow more', icon('back')), paint = () => { const i = r.list.findIndex((q) => q === S[r.k] || (typeof q === 'number' && Math.abs(q - S[r.k]) < 1e-3)); v.textContent = r.say(S[r.k]); less.classList.toggle('end', r.list.length > 2 && i <= 0); more.classList.toggle('end', r.list.length > 2 && i >= r.list.length - 1); }; less.onclick = () => step(-1); more.onclick = () => step(1); less.setAttribute('aria-label', `${r.name}: less`); more.setAttribute('aria-label', `${r.name}: more`); paint(); const e = el('div', 'set', el('span', '', r.name, ...(r.note ? [el('small', '', r.note)] : [])), el('span', 'val', less, v, more)); e.step = step; e.paint = paint; return e; }); }
