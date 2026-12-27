// What can be changed, where it is kept, and the list that shows it (title screen, pause menu and phone use the same one).
import { G } from '../core/G.js';
import { el } from './dom.js';
import { icon } from './icons.js';

const KEY = 'ski-outlaw-settings', mem = {};
const DEF = { quality: 'auto', fov: 0, shake: 1, sens: 1, invertY: false, master: 0.8, music: 0.7, voices: 0.9, subs: 1, hud: 'full', streaks: false };
export const S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { Object.assign(S, mem); }
const Q = { auto: { min: 0.67, max: 1, dyn: true, px: 2.4e6, ao: true }, low: { scale: 0.58, dyn: false, px: 1.6e6, ao: false }, medium: { scale: 0.77, dyn: false, px: 2.2e6, ao: true }, high: { scale: 0.88, dyn: false, px: 3e6, ao: true }, best: { scale: 1, dyn: false, px: 4.2e6, ao: true } };
/** Puts the settings into the running game. */
export function apply() {
  const P = G.pipeline, I = G.input, q = Q[S.quality] || Q.auto; if (P) { P.dynamic = q.dyn; P.minScale = q.min ?? 0.5; P.maxScale = q.max ?? 1; P.maxPixels = q.px; P.aoOn = q.ao; if (q.scale) P.scale = q.scale; if (P._css) P.resize(...P._css); P.blurOn = S.streaks; } if (I) { I.sens = S.sens; I.invertY = S.invertY; } if (G.cam) { G.cam.userFov = S.fov; G.cam.userShake = S.shake; } const A = G.audio; if (A?.volume) { A.volume('master', S.master); A.volume('music', S.music); A.volume('voice', S.voices); } document.getElementById('ui')?.style.setProperty('--subs', S.subs); if (G.hud) G.hud.mode = S.hud;
}
export function change(k, v) { S[k] = v; mem[k] = v; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* only for this visit */ } apply(); }
export const reset = () => { Object.assign(S, DEF); try { localStorage.removeItem(KEY); } catch { /* fine */ } apply(); };

const pc = (v) => `${Math.round(v * 100)} %`, range = (a, b, step) => { const L = []; for (let v = a; v <= b + 1e-6; v += step) L.push(Math.round(v * 1000) / 1000); return L; };
/** One row each: key, name, choices, how a choice reads, and a note where the name is not enough. */
export const ROWS = [
  { k: 'quality', name: 'Picture', list: ['auto', 'low', 'medium', 'high', 'best'], say: (v) => ({ auto: 'Automatic', low: 'Fast', medium: 'Medium', high: 'High', best: 'Best' }[v]), note: 'Automatic keeps the game smooth on your computer' },
  { k: 'fov', name: 'Field of view', list: range(-8, 16, 4), say: (v) => (v > 0 ? `${v}° wider` : v < 0 ? `${-v}° narrower` : 'Normal') }, { k: 'shake', name: 'Camera shake', list: [0, 0.5, 1], say: (v) => ({ 0: 'Off', 0.5: 'Half', 1: 'Full' }[v]) }, { k: 'streaks', name: 'Motion blur', list: [false, true], say: (v) => (v ? 'On' : 'Off') },
  { k: 'sens', name: 'Mouse speed', list: range(0.4, 2.4, 0.2), say: pc }, { k: 'invertY', name: 'Mouse up looks', list: [false, true], say: (v) => (v ? 'Down' : 'Up') },
  { k: 'master', name: 'Volume', list: range(0, 1, 0.1), say: pc }, { k: 'music', name: 'Music', list: range(0, 1, 0.1), say: pc }, { k: 'voices', name: 'Voices', list: range(0, 1, 0.1), say: pc },
  { k: 'subs', name: 'Subtitle size', list: [1, 1.25, 1.5], say: (v) => ({ 1: 'Normal', 1.25: 'Large', 1.5: 'Very large' }[v]) }, { k: 'hud', name: 'On screen', list: ['full', 'min', 'off'], say: (v) => ({ full: 'Everything', min: 'Without map', off: 'Almost nothing' }[v]) },
];
/** The list as elements. Every row understands step(-1 | 1). */
export function rows() { return ROWS.map((r) => { const v = el('b'), step = (d) => { const i = r.list.findIndex((q) => q === S[r.k] || (typeof q === 'number' && Math.abs(q - S[r.k]) < 1e-3)), n = r.list.length === 2 ? (i + 1) % 2 : Math.max(0, Math.min(r.list.length - 1, (i < 0 ? 0 : i) + d)); if (n !== i) { change(r.k, r.list[n]); G.audio?.play?.('ui_move', { vol: 0.4 }); } paint(); }, less = el('button', 'arrow', icon('back')), more = el('button', 'arrow more', icon('back')), paint = () => { const i = r.list.findIndex((q) => q === S[r.k] || (typeof q === 'number' && Math.abs(q - S[r.k]) < 1e-3)); v.textContent = r.say(S[r.k]); less.classList.toggle('end', r.list.length > 2 && i <= 0); more.classList.toggle('end', r.list.length > 2 && i >= r.list.length - 1); }; less.onclick = () => step(-1); more.onclick = () => step(1); less.setAttribute('aria-label', `${r.name}: less`); more.setAttribute('aria-label', `${r.name}: more`); paint(); const e = el('div', 'set', el('span', '', r.name, ...(r.note ? [el('small', '', r.note)] : [])), el('span', 'val', less, v, more)); e.step = step; e.paint = paint; return e; }); }
