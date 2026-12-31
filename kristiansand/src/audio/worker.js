// Works out the recordings in the background, one after the other.
import { make } from './make.js';
onmessage = (e) => { const k = e.data; let q = null; try { q = make(k); } catch (err) { console.warn('sound', k, err); } if (!q) { postMessage({ k }); return; } const d = q.d.byteLength === q.d.buffer.byteLength ? q.d : q.d.slice(); postMessage({ k, d, sr: q.sr, g: q.g, loop: q.loop || null, marks: q.marks || null }, [d.buffer]); };
postMessage({ ready: true });
