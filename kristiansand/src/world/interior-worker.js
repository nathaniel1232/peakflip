// Builds the insides of houses away from the picture. Messages: { t: 'open', id, plan } once per house, then { t: 'part', id, lv, which, unit, key }, { t: 'shell', id, n, holes: [[edge, opening]] }, { t: 'drop', id }.
import { answer } from './interior-job.js';
self.onmessage = (e) => { try { const r = answer(e.data); if (r) self.postMessage(r.m, r.move); } catch (err) { self.postMessage({ t: 'fault', id: e.data.id, key: e.data.key, of: e.data.t, text: String(err?.stack || err) }); } };
