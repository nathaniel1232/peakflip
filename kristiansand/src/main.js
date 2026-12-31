// Boot and main loop. Loads the world, creates every system in order and runs them once per frame.
import * as THREE from 'three';
import { G } from './core/G.js';
import { Input } from './core/input.js';
import { Interactions } from './core/interact.js';
import { clamp, damp, lerp } from './core/math.js';
import { U } from './render/globals.js';
import { Pipeline } from './render/pipeline.js';
import { PolyPipeline } from './render/pipeline-poly.js';
import { POLY } from './render/look.js';
import { fsPass } from './render/fsq.js';
import { Kit } from './core/kit.js';
import { Sky } from './render/sky.js';
import { PolySky } from './render/sky-poly.js';
import { Weather } from './render/weather.js';
import { FX } from './render/fx.js';
import { Lights } from './render/lights.js';
import { World } from './world/heightfield.js';
import { Physics } from './world/physics.js';
import { CameraRig } from './player/camera.js';
import { Combat, WEAPONS } from './player/combat.js';
import { Player } from './player/player.js';
import { Fate } from './player/fate.js';
import { City } from './world/city.js';
import { landmark, geo } from './world/layout.js';
import { nearestRoad } from './world/roads.js';

const q = new URLSearchParams(location.search), DEV = q.has('dev');
/** Seconds of real time for one hour in the game. A day takes 48 minutes. */
export const HOUR = 120;

// ---- small time helpers every system can use ---------------------------------------------------------------------------
const timers = []; let hitStop = 0, slowT = 0, slowK = 1;
/** Run fn after t game seconds. Returns a handle for G.cancel. */
G.after = (t, fn) => { const h = { t, fn }; timers.push(h); return h; };
G.cancel = (h) => { const i = timers.indexOf(h); if (i >= 0) timers.splice(i, 1); };
G.pisteNear = () => null;
/** Freeze for a moment when a blow lands. */
G.stop = (s) => { hitStop = Math.max(hitStop, s); };
/** Slow motion: k = speed, s = real seconds. */
G.slow = (k, s) => { slowK = k; slowT = s; };
G.wait = (t) => new Promise((r) => G.after(t, r));
/** Fade the picture: 1 = black. Runs on real time, also while paused. */
let fadeJob = null; G.fade = (to, sec = 0.6) => new Promise((r) => { fadeJob?.r(); fadeJob = { from: G.pipeline.fx.fade, to, sec, t: 0, r }; });

/** Things that hang on people and must move after they have been posed. */
G.late = new Set();

const failed = []; G.failed = failed;
/** A system that cannot start must not take the game down with it. */
const LITE = q.has('lite') ? new Set(['people', 'vehicles', 'audio', 'leads', 'economy', 'ai', 'police', 'save', 'activities', 'hud', 'phone', 'missions', 'map', 'menu']) : new Set((q.get('skip') || '').split(','));
async function part(name, path, make) { if (LITE.has(name)) return null; try { const m = await import(path); const v = await make(m); return v; } catch (e) { failed.push(name); console.error(`${name} did not start`, e); return null; } }

/** Hands the shaders made so far to the graphics driver, which works on them while the next part of the world is being built. */
function early() { if (DEV) return; try { G.renderer.compile(G.scene, G.camera); } catch (e) { console.warn('early shaders', e); } }

export async function boot(canvas, progress = () => {}) {
  const t0 = performance.now(), pipe = G.pipeline = new (POLY ? PolyPipeline : Pipeline)(canvas, { dynamic: !q.has('fixed') }), scene = G.scene = new THREE.Scene(), cam = G.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.15, 60000), ui = document.getElementById('ui') || document.body; G.renderer = pipe.renderer; { const gl = pipe.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); G.soft = !q.has('dev') && /swiftshader|llvmpipe|softpipe|basic render/i.test(n); } /* drawn by the processor, without a graphics card */ pipe.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2)); G.tod = +(q.get('tod') || 10.5); G.input = new Input(canvas); G.interact = new Interactions();
  progress(0.02, 'Reading the map'); G.sky = new (POLY ? PolySky : Sky)(pipe.renderer, scene); const world = G.world = await new World().load('assets/map/', (d) => progress(0.02 + d * 0.1)); G.physics = new Physics(world); G.lights = new Lights(scene); G.fx = new FX(pipe, scene); G.cam = new CameraRig(cam); G.weather = new Weather(); G.combat = new Combat(scene); G.weaponsTable = WEAPONS;
  progress(0.13, 'Laying the streets'); G.city = G.town = new City(pipe.renderer, world, scene, G.physics); const at = start(); cam.position.set(at.x, 40, at.z); G.cam.yaw = G.cam.viewYaw = at.yaw; G.sky.refresh(cam);
  for (const [name, path, cls, key] of PARTS) { G[key] = await part(name, path, async (m) => { const v = new m[cls](world, scene, G.stream); await v.build?.(); G.city.add(v); return v; }); }
  const near = G.city.ready(at.x, at.z, 260, (k) => progress(0.16 + k * 0.4, 'Building the houses')); early();
  G.chars = await part('people', './chars/chars.js', async (m) => { const c = new m.Chars(pipe.renderer, scene); await c.load?.('assets/'); return c; }); await near; at.y = G.world.topAt(at.x, at.z, G.world.baseAt(at.x, at.z) + 1); early();
  progress(0.6, 'Parking the cars'); G.vehicles = await part('vehicles', './vehicles/vehicles.js', async (m) => { const f = new m.Vehicles(scene); await f.build?.(); return f; });
  early(); progress(0.74, 'Tuning the radio'); G.audio = await part('audio', './audio/audio.js', async (m) => new m.Audio());
  progress(0.78, 'Waking everybody up'); G.leads = await part('leads', './player/leads.js', async (m) => new m.Leads()); G.player = new Player({ ...at, look: G.leads?.look?.() || null, name: G.leads?.name?.() || 'Player' }); G.economy = await part('economy', './game/economy.js', async (m) => new m.Economy()); G.ai = await part('ai', './ai/ai.js', async (m) => new m.AI()); G.wanted = G.police = await part('police', './ai/police.js', async (m) => new m.Police()); await G.leads?.ready; G.fate = new Fate(); G.save = await part('save', './game/save.js', async (m) => new m.Save()); G.activities = await part('activities', './game/activities.js', async (m) => new m.Activities());
  G.hud = await part('hud', './ui/hud.js', async (m) => new m.HUD(ui)); G.phone = await part('phone', './ui/phone.js', async (m) => new m.Phone(ui)); G.missions = await part('missions', './game/missions.js', async (m) => new m.Missions()); G.bigmap = await part('map', './ui/bigmap.js', async (m) => new m.BigMap(ui)); G.menu = await part('menu', './ui/menu.js', async (m) => new m.Menu(ui));
  G.weather.snap(); G.cam.cut(); progress(0.94, 'Polishing the windows'); if (!DEV) await warm(progress); progress(1); console.info(`booted in ${((performance.now() - t0) / 1000).toFixed(1)} s${failed.length ? ', without: ' + failed.join(', ') : ''}`); return G;
}
/** Parts of the city that load by themselves: [name, file, class, name on G]. Each gets (world, scene, stream), may have build(), update(dt, x, z), ready(x, z). */
const PARTS = [
  ['rooms', './world/rooms.js', 'Rooms', 'rooms'], ['street', './world/street.js', 'Street', 'street'], ['nature', './world/nature.js', 'Nature', 'nature'], ['signs', './world/signs.js', 'Signs', 'signs'], ['interiors', './world/interiors.js', 'Interiors', 'interiors'],
  ['kkg', './world/heroes/kkg.js', 'KKG', 'kkg'], ['justvik', './world/heroes/justvik.js', 'Justvik', 'justvik'], ['centre', './world/heroes/centre.js', 'Centre', 'centre'], ['coast', './world/heroes/coast.js', 'Coast', 'coast'],
];
/** Where the game begins: ?at=x,z,yaw or ?ll=lat,lon or ?spot=name, else outside the station. */
function start() { if (q.has('at')) { const [x, z, yaw] = q.get('at').split(',').map(Number); return { x, z, yaw: yaw || 0 }; } if (q.has('ll')) { const [la, lo, yaw] = q.get('ll').split(',').map(Number), [x, z] = geo(la, lo); return { x, z, yaw: yaw || 0 }; } const l = landmark[q.get('spot')] || landmark.torvet, r = nearestRoad(l.x, l.z, 200, () => true); return r ? { x: r.x, y: r.y, z: r.z, yaw: Math.atan2(l.x - r.x, l.z - r.z) } : { x: l.x, z: l.z, yaw: 0 }; }
/** Places drawn once behind the loading screen: [x, z, metres above ground, look direction, hour]. */
const LOOKS = [[0, 0, 5, 1.5, 0], [0, 0, 5, 4.4, 21.5], [8, 4, 7, 2.6, 0]];
/**
 * Compile every shader and draw with each of them once, all behind the loading screen. The graphics driver finishes a shader only when something is
 * really drawn with it. In Firefox that stops the picture for up to a second, so it must not happen at the first shot, the first hole or the first patrol car.
 */
async function warm(progress = () => {}) {
  const R = G.renderer, P = G.pipeline, scene = G.scene, cam = G.camera, C = G.combat, F = G.fx, fleet = G.vehicles?.fleet, gl = R.getContext(), t0 = performance.now(), undo = [], px = new Uint8Array(4);
  const set = (o, k, v) => { if (!o) return; const was = o[k]; undo.push(() => { o[k] = was; }); o[k] = v; }, breathe = () => new Promise((r) => setTimeout(r, 0)), done = () => { R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const melt = () => { let n = 0; for (const s of G.chars?.people?.slots || []) if (s.shown && s.lod >= 0 && s.prev < 0 && n++ < 3) { s.prev = s.lod === 3 ? 2 : s.lod + 1; s.fade = 0.2; } }; // people change their detail level by dissolving, with the second of their two shaders
  const bit = new Kit().box(0.01, 0.01, 0.01).box(0.01, 0.01, 0.01, { mat: 'cloth' }).build(); bit.position.copy(cam.position); bit.traverse((o) => { o.frustumCulled = false; o.castShadow = true; }); scene.add(bit); // props are built during play, their two shaders belong here
  try { await R.compileAsync(scene, cam); progress(0.97); await breathe(); if (!POLY) await R.compileAsync(P.fxScene, cam); } catch (e) { console.warn('warm up', e); }
  const hook = G.camHook, tod = G.tod, rate = G.todRate; G.todRate = 0;
  try {
    for (let i = -1; i < LOOKS.length; i++) {
      const l0 = LOOKS[i], L = l0 && [l0[0] + G.player.x, l0[1] + G.player.z, l0[2], l0[3], l0[4]]; if (L) { const y = G.world.topAt(L[0], L[1], 1e4) + L[2]; G.camHook = (c) => { c.position.set(L[0], y, L[1]); c.rotation.set(-0.12, L[3] + Math.PI, 0, 'YXZ'); c.updateMatrixWorld(); }; G.tod = L[4] || 11; G.cam.cut(); }
      frame(1 / 60); melt(); frame(1 / 60, false);
      for (const m of [C.balls, C.flares, C.packs, F.dec]) if (m) set(m, 'count', Math.max(1, m.count)); set(F.mesh, 'visible', true); set(F.flakes, 'visible', true); set(F.flakes.geometry, 'instanceCount', 1);
      if (fleet) { const M = fleet.models, at = (k) => ({ model: M[k], lod: 1, camD: 5, row: 0, x: cam.position.x, y: cam.position.y, z: cam.position.z }); set(fleet, 'list', [...fleet.list, ...Object.keys(M).slice(0, 2).map(at)]); }
      P.shadows.force = true; P.render(scene, cam, 1 / 60); if (POLY) done(); else { const spare = P.post[0].clone(); for (const m of [P.mDof, P.mRayMask, P.mRay, P.mMB]) fsPass(R, m, spare); /* not post[0]: some of them read it */ done(); spare.dispose(); } while (undo.length) undo.pop()(); progress(0.975 + (i + 2) * 0.004); await breathe();
    }
  } catch (e) { console.warn('warm up draw', e); }
  while (undo.length) undo.pop()(); G.camHook = hook; G.tod = tod; G.todRate = rate; scene.remove(bit); G.cam.cut(); G.sky.refresh?.(cam); frame(1 / 60, false); G.pipeline.shadows.force = true; console.info(`warm up ${((performance.now() - t0) / 1000).toFixed(1)} s, ${R.info.programs.length} shaders`);
}

// ---- one frame -----------------------------------------------------------------------------------------------------------
let running = false, last = 0, acc = 0; const FP = new THREE.Vector3(); G.perf = { cpu: 0, frame: 16.7, sys: {} };
const lap = (name, t) => { const n = performance.now(); if (DEV) { const s = G.perf.sys; s[name] = (s[name] || 0) * 0.95 + (n - t) * 0.05; } return n; };
/** A fault in one part must never stop the picture or the controls: it is reported once, that part sits out this frame, the rest runs on. */
const faults = G.faults = new Map();
const safe = (name, f) => { try { f(); } catch (e) { G._err = (G._err || 0) + 1; const k = `${name}: ${e?.message || e}`, n = (faults.get(k) || 0) + 1; faults.set(k, n); if (n === 1) console.error('frame', name, e); } };
export function frame(raw, draw = true) {
  const p = G.player, I = G.input, t0 = performance.now(); let t = t0; G.rawDt = raw; G.realTime += raw; G.frame++; if (hitStop > 0) hitStop -= raw; if (slowT > 0) { slowT -= raw; if (slowT <= 0) slowK = 1; } const want = Math.min(slowK, p.slowmo, G.creative?.slow ?? 1) * (hitStop > 0 ? 0.04 : 1); G.timeScale = hitStop > 0 || G.timeScale < want ? (hitStop > 0 ? want : damp(G.timeScale, want, 14, raw)) : damp(G.timeScale, want, 20, raw); const dt = G.dt = G.paused ? 0 : raw * G.timeScale; G.time += dt; U.uTime.value += dt;
  if (fadeJob) { const f = fadeJob; f.t += raw; const k = Math.min(1, f.t / Math.max(0.01, f.sec)); G.pipeline.fx.fade = lerp(f.from, f.to, k * k * (3 - 2 * k)); if (k >= 1) { fadeJob = null; f.r(); } }
  safe('hook', () => G.frameHook?.(raw)); safe('input', () => I.begin(raw)); safe('menu', () => G.menu?.update?.(raw)); safe('map', () => G.bigmap?.update?.(raw)); safe('phone', () => G.phone?.update?.(raw)); safe('hud', () => G.hud?.update?.(raw)); if (G.creative) safe('creative', () => G.creative.update(raw)); t = lap('ui', t);
  if (!G.paused) {
    G.tod += dt / HOUR * (G.todRate ?? 1); if (G.tod >= 24) { G.tod -= 24; G.day++; G.events.emit('day', { day: G.day }); } for (let i = timers.length - 1; i >= 0; i--) { const h = timers[i]; if (h && (h.t -= dt) <= 0) { timers.splice(i, 1); safe('timer', h.fn); } }
    safe('interact', () => G.interact.update(dt, p)); safe('player', () => p.update(dt)); t = lap('player', t); safe('leads', () => G.leads?.update?.(dt)); safe('ai', () => G.ai?.update(dt)); t = lap('ai', t); safe('police', () => G.police?.update?.(dt)); t = lap('police', t); safe('vehicles', () => G.vehicles?.update(dt)); t = lap('vehicles', t); safe('combat', () => G.combat.update(dt)); safe('physics', () => G.physics.step(dt)); t = lap('physics', t);
    safe('activities', () => G.activities?.update?.(dt)); safe('missions', () => G.missions?.update?.(dt)); safe('economy', () => G.economy?.update?.(dt)); safe('weather', () => G.weather.update(dt)); t = lap('game', t); safe('save', () => G.save?.update?.(dt));
  }
  safe('chars', () => G.chars?.update?.(dt, G.camera)); for (const f of G.late) safe('late', () => f(dt)); t = lap('chars', t); safe('camera', () => { if (!G.paused || !G.cam.shot) p.camera(G.paused ? 0 : lerp(dt, raw, 0.5)); G.camHook?.(G.camera, raw); }); G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); safe('hud late', () => G.hud?.late?.(raw));
  FP.set(p.x, p.y + 0.9, p.z); G.pipeline.focusPos.copy(G.cam.shot ? G.cam.shot.focus || G.camera.position : FP); safe('sky', () => G.sky.update(dt, G.camera)); safe('city', () => G.city.update(dt)); t = lap('city', t); safe('lights', () => G.lights.update(dt, G.camera)); safe('fx', () => G.fx.update(dt, G.camera)); safe('audio', () => G.audio?.update?.(raw)); t = lap('sky', t);
  if (draw && !(G.hurry && G.pipeline.fx.fade >= 1 && G.frame % 15)) safe('render', () => { G.pipeline.render(G.scene, G.camera, dt); if (G.snap) { const f = G.snap; G.snap = null; f(G.renderer.domElement); } }); lap('render', t); I.end(); G.perf.cpu = G.perf.cpu * 0.95 + (performance.now() - t0) * 0.05;
}
export function run() {
  if (running) return; running = true; last = performance.now(); const loop = (now) => { requestAnimationFrame(loop); const ms = now - last; last = now; if (G.halt) { last = now; return; } const css = [innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2)]; if (acc++ % 20 === 0) G.pipeline.resize(...css); G.perf.frame = G.perf.frame * 0.95 + ms * 0.05; if (ms < 1000 && !window.__soft && !G.hurry) G.pipeline.adapt(ms); /* a second and more: the tab was in the background */ safe('frame', () => frame(clamp(ms / 1000, 0.001, 0.05))); }; requestAnimationFrame(loop);
}
/** For tests: exact steps without the clock. */
G.stepFrames = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); };
/** Run the game for some seconds as fast as it goes, drawing only the last moments. */
G.sim = (sec, tail = 14) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) frame(1 / 60, i >= n - tail); };
