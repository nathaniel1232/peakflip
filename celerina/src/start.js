// Page entry: title screen first, then the game.
import { G } from './core/G.js';
import { boot, run } from './main.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view'), ui = document.getElementById('ui');
let title = null; if (!q.has('dev')) { try { const m = await import('./ui/title.js'); title = new m.Title(ui); } catch (e) { console.error('title', e); } }
try {
  await boot(canvas, (k, text) => title?.progress?.(k, text)); run(); window.__ready = true; const how = title ? await title.ready() : null; G.input.wantLock = true; if (how === 'creative' || q.has('creative')) await (await import('./game/creative.js')).start(); else if (!q.has('dev') || q.has('begin')) G.missions?.begin?.();
} catch (e) { console.error(e); if (title?.fail) title.fail(e); else ui.textContent = 'The game could not start: ' + e.message; }
