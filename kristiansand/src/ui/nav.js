// Finds a way through the real street network, or between the islands by boat. The red line on the maps and the next turn come from here.
import { G } from '../core/G.js';
import { route } from '../world/roads.js';
import { net, snap, boatWay } from './nav-net.js';
import { CITY } from '../world/layout.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
/** Where on the line somebody is: distance to it and the piece it is on. */
const seg = (l, x, z) => { let off = 1e9, at = 0; for (let i = 0; i < l.length - 1; i++) { const [ax, az] = l[i], ex = l[i + 1][0] - ax, ez = l[i + 1][1] - az, q = ex * ex + ez * ez || 1, k = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / q)), d = hyp(ax + ex * k - x, az + ez * k - z); if (d < off - 0.01) { off = d; at = i; } } return { off, at }; };
const total = (l, from = 0) => { let s = 0; for (let i = from + 1; i < l.length; i++) s += hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
/** Compass direction of an edge as you drive it, at its start or its end, measured over the first 14 metres. */
function head(e, dir, end) { const n = e.x.length, fwd = dir > 0, at = (i) => (fwd ? i : n - 1 - i); let a = end ? at(n - 1) : at(0), b = a, l = 0; for (let i = 1; i < n && l < 14; i++) { const c = end ? at(n - 1 - i) : at(i); l += hyp(e.x[c] - e.x[b], e.z[c] - e.z[b]); b = c; } return end ? Math.atan2(e.x[a] - e.x[b], e.z[a] - e.z[b]) : Math.atan2(e.x[b] - e.x[a], e.z[b] - e.z[a]); }
const LINK = (e) => !!(e.flag & 32), BIG = (e) => LINK(e) || /motorway|trunk/.test(e.cls), ahead = (E, i) => { for (let k = i; k < Math.min(E.length, i + 8); k++) if (E[k].e.name) return CITY.names[E[k].e.name]; return ''; };
const NTH = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
/** What to do at every junction of a route. rest = metres left to the goal at that point. */
function turnsOf(r) {
  const E = r.edges, T = []; let done = 0, exit = 0; const first = E.length > 1 ? null : r.len; if (first !== null) return T; const lens = E.map((q) => q.e.len); // the first and last piece are not driven whole: their real length follows from the rest
  const inner = lens.slice(1, -1).reduce((a, b) => a + b, 0), half = Math.max(0, r.len - inner); let l0 = Math.min(lens[0], half); done = l0;
  for (let i = 0; i < E.length - 1; i++) {
    const a = E[i], b = E[i + 1], node = a.dir > 0 ? a.e.b : a.e.a, all = net().nodes[node].e.filter((e) => e.car), rest = r.len - done; done += lens[i + 1]; const ra = net().round.has(a.e), rb = net().round.has(b.e);
    if (rb) { if (!ra) { exit = 0; T.push({ rest, icon: 'round', round: true, node }); } else if (all.some((e) => !net().round.has(e) && e !== a.e && (e.one >= 0 ? e.a === node : e.b === node || !e.one))) exit++; continue; }
    if (ra) { exit++; const t = T[T.length - 1]; if (t?.round) { t.to = CITY.names[b.e.name] || ''; t.text = `Roundabout, ${NTH[Math.min(6, exit)]} exit${t.to ? `, ${t.to}` : ''}`; } continue; }
    if (all.length < 3) continue; const ang = wrap(head(b.e, b.dir, false) - head(a.e, a.dir, true)), t = -ang, same = a.e.name && a.e.name === b.e.name, to = CITY.names[b.e.name] || '', k = Math.abs(t); // yaw grows to the left, so t > 0 is a right turn
    const la = LINK(a.e), lb = LINK(b.e), on = to || ahead(E, i + 1); if (lb && !la && k < 0.95) { T.push({ rest, icon: t > 0 ? 'bearright' : 'bearleft', to: on, text: `Take the exit${on ? `, ${on}` : ''}` }); continue; } if (BIG(a.e) && BIG(b.e) && k < 0.7) continue; // staying on the big road needs no words
    if (k < 0.5) { const o = all.length === 3 && all.find((e) => e !== a.e && e !== b.e), oa = o ? -wrap(head(o, o.a === node ? 1 : -1, false) - head(a.e, a.dir, true)) : 9; if (!o || same || LINK(o) || Math.abs(oa) > 0.6 || (o.one && (o.one > 0 ? o.a : o.b) !== node)) continue; T.push({ rest, icon: t > oa ? 'bearright' : 'bearleft', to, text: `Keep ${t > oa ? 'right' : 'left'}${to ? `, ${to}` : ''}` }); continue; }
    const side = t > 0 ? 'right' : 'left', prev = T[T.length - 1]; if (prev && !prev.round && prev.rest - rest < 28 && k < 0.95) { if (to) { prev.to = to; prev.text = prev.text.replace(/ into .*|$/, ` into ${to}`); } continue; } T.push(k > 2.7 ? { rest, icon: 'uturn', to, text: 'Turn round' } : { rest, icon: k < 0.95 ? 'bear' + side : side, to, text: `${k < 0.95 ? 'Bear' : 'Turn'} ${side}${to && !same ? ` into ${to}` : ''}` });
  }
  return T;
}
class Nav {
  constructor() { this.list = []; this.line = null; this.turns = []; this.next = null; this.t = 0; this.to = null; this.left = 0; this.how = 'foot'; this.direct = false; }
  want(m) { this.list = this.list.filter((q) => q !== m); this.list.push(m); this.t = 0; } drop(m) { this.list = this.list.filter((q) => q !== m); this.t = 0; }
  /** Missions come before a place the player picked. */
  get target() { const L = this.list; let own = null; for (let i = L.length - 1; i >= 0; i--) { const m = L[i]; if (m.hidden || (m.ref && (m.ref.removed || m.ref.gone))) continue; if (!m.way) return m; own ||= m; } return own; }
  /** { line: [[x, z], ...], turns, direct } from a to b for a person ('foot'), a 'car', a 'boat' or a 'heli'. A straight line when there is nothing better. */
  plan(ax, az, bx, bz, how) {
    const d = hyp(bx - ax, bz - az), straight = { line: [[ax, az], [bx, bz]], turns: [], direct: true }; if (d < 40 || how === 'heli') return straight; if (how === 'boat') { const l = boatWay(ax, az, bx, bz); return l ? { line: l, turns: [], direct: false } : straight; }
    const foot = how === 'foot', a = snap(ax, az, foot), b = snap(bx, bz, foot), r = a && b && route(a.x, a.z, b.x, b.z, { foot }); if (!r || !r.pts.length || (foot && r.len > d * 4 + 200)) return straight; const l = r.pts.map((p) => [p[0], p[2]]), off = hyp(bx - b.x, bz - b.z); l.unshift([ax, az]); l.push([bx, bz]); const turns = foot ? [] : turnsOf(r); for (const t of turns) t.rest += off; return { line: l, turns, direct: false };
  }
  way(ax, az, bx, bz, how) { return this.plan(ax, az, bx, bz, how).line; }
  /** Metres to drive, for taxis and the like. */
  len(ax, az, bx, bz) { return total(this.way(ax, az, bx, bz, 'car')); }
  update(raw, p) {
    this.t -= raw; if (this.t > 0) return; this.t = 0.25; const m = this.target; if (!m || !G.world) { this.line = this.to = this.next = null; this.left = 0; return; } const o = m.ref || m, moved = !this.to || hyp(this.to[0] - o.x, this.to[1] - o.z) > 25 || this.m !== m; this.m = m; const v = p.mode === 'ride' && p.vehicle, K = v?.K, how = v ? (K?.boat ? 'boat' : K?.air || /^heli/.test(v.kind) ? 'heli' : 'car') : p.mode === 'fly' ? 'heli' : 'foot'; let l = this.line, q = l ? seg(l, p.x, p.z) : null;
    if (moved || !q || q.off > (how === 'car' ? 45 : how === 'boat' ? 130 : 30) || how !== this.how) {
      if (!moved && l && how === this.how && this.wait > 0) this.wait--; else { this.wait = 5; this.how = how; const r = this.plan(p.x, p.z, o.x, o.z, how); l = this.line = r.line; this.turns = r.turns; this.direct = r.direct; this.to = [o.x, o.z]; }
    } else if (q.at > 0) l = this.line = l.slice(q.at);
    if (!l) return; l[0] = [p.x, p.z]; if (m.ref) l[l.length - 1] = [o.x, o.z]; this.left = total(l); while (this.turns.length && this.left < this.turns[0].rest + 4) this.turns.shift(); const t = this.turns[0]; this.next = t ? { icon: t.icon, dist: this.left - t.rest, text: t.text || 'Roundabout', to: t.to } : null;
  }
}
export const nav = new Nav();
