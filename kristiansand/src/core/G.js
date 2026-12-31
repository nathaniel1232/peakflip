// Shared game context. Every system reads from and registers itself on G.
// Keep this file free of imports so nothing can form an import cycle through it.

export class Events {
  constructor() { this.map = new Map(); }
  on(type, fn) { let s = this.map.get(type); if (!s) this.map.set(type, s = new Set()); s.add(fn); return () => s.delete(fn); }
  once(type, fn) { const off = this.on(type, (e) => { off(); fn(e); }); return off; }
  emit(type, data) { const s = this.map.get(type); if (s) for (const fn of [...s]) { try { fn(data); } catch (err) { console.error(`event ${type}`, err); } } }
}

export const G = {
  // set once per frame by the main loop
  dt: 1 / 60,        // scaled frame time in seconds (0 when paused)
  rawDt: 1 / 60,     // real frame time
  time: 0,           // scaled game time in seconds
  realTime: 0,
  frame: 0,
  timeScale: 1,
  paused: false,

  events: new Events(),
  systems: [],       // {name, update(dt), lateUpdate(dt)} in update order

  // filled in by their modules during boot
  renderer: null, scene: null, camera: null, pipeline: null,
  tod: 10.5,         // time of day in hours, 0..24
  day: 1,
  weather: null, sky: null, world: null, physics: null, input: null, audio: null, fx: null,
  chars: null, player: null, vehicles: null, ai: null, police: null, wanted: null,
  hud: null, phone: null, missions: null, economy: null, save: null, lights: null, cam: null,
  settings: null, debug: {},
};

if (typeof window !== 'undefined') window.G = G;
