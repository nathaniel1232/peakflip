// Keeps the recordings. Whatever is asked for and not there yet is worked out in the background, the most urgent first.
const IN_FLIGHT = 3, NOTES = 34e6;

export class Bank {
  constructor(ctx) {
    this.ctx = ctx; this.got = new Map(); this.prio = new Map(); this.q = [[], [], [], []]; this.fly = 0; this.bytes = 0; this.noteBytes = 0; this.page = null; this.count = 0; this.born = performance.now();
    try { const w = this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const m = e.data; if (m.ready) { this.alive = true; this._feed(); return; } this.fly--; this._keep(m); this._feed(); }; w.onerror = () => this._alone(); this.t = setTimeout(() => { if (!this.alive) this._alone(); }, 6000); } catch { this._alone(); }
  }
  /** No worker here: the page does it itself, in small bites between frames. */
  async _alone() { if (this.page || this.alive) return; this.worker?.terminate(); this.worker = null; this.fly = 0; for (const [k, p] of this.prio) if (!this.got.has(k) && !this.q[p].includes(k)) this.q[p].push(k); this.page = (await import('./make.js')).make; }
  has(k) { return this.got.has(k); }
  /** The recording, or null while it is still being made. */
  get(k, prio = 2) { const b = this.got.get(k); if (b) { b.used = this.ctx.currentTime; return b.d ? b : null; } this.want([k], prio); return null; }
  want(keys, prio = 1) { for (const k of keys) { if (this.got.has(k)) continue; const p = this.prio.get(k); if (p !== undefined && p >= prio) continue; this.prio.set(k, prio); this.q[prio].push(k); } this._feed(); }
  _pull() { for (let p = 3; p >= 0; p--) { const L = this.q[p]; while (L.length) { const k = L.shift(); if (!this.got.has(k) && this.prio.get(k) === p) return k; } } return null; }
  _feed() { if (!this.alive) return; while (this.fly < IN_FLIGHT) { const k = this._pull(); if (!k) return; this.fly++; this.worker.postMessage(k); } }
  _keep(m) {
    if (!m.d) { this.got.set(m.k, {}); return; } const b = this.ctx.createBuffer(1, m.d.length, m.sr); b.copyToChannel(m.d, 0); b.g = m.g; b.loop = m.loop; b.marks = m.marks; b.top = m.sr * 0.45; b.d = true; /* above this only mirror images of low sounds are left */ b.used = this.ctx.currentTime; this.got.set(m.k, b); this.count++; const n = m.d.length * 4; this.bytes += n; if (m.k[0] === 'n') { this.noteBytes += n; if (this.noteBytes > NOTES) this._drop(); }
  }
  /** Notes of songs that have not been played for a while make room. */
  _drop() { const L = [...this.got].filter(([k, b]) => k[0] === 'n' && b.d && this.ctx.currentTime - b.used > 90).sort((a, b) => a[1].used - b[1].used); for (const [k, b] of L) { if (this.noteBytes < NOTES * 0.8) break; const n = b.length * 4; this.noteBytes -= n; this.bytes -= n; this.got.delete(k); this.prio.delete(k); } }
  /** Called every frame, does something only without a worker. */
  update() { if (!this.page) return; const t = performance.now(), max = performance.now() - this.born < 12000 ? 12 : 3; do { const k = this._pull(); if (!k) return; let q = null; try { q = this.page(k); } catch (e) { console.warn('sound', k, e); } this._keep({ k, ...(q || {}) }); } while (performance.now() - t < max); }
  get waiting() { return this.q.reduce((n, L) => n + L.length, 0) + this.fly; }
}
