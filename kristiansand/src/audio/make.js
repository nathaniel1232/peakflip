// Turns the name of a recording into the recording. Used by the worker, or by the page when a worker is not allowed.
//   s:<sound>:<variant>   l:<layer of a loop>   n:<instrument>:<midi note>   v:<body>:<mood>
import { render } from './sounds.js';
import { renderLoop } from './loops.js';
import { renderNote } from './instruments.js';
import { talk } from './voice.js';
import { loud } from './dsp.js';

const SEED = { calm: 3, happy: 19, angry: 41, scared: 67, drunk: 88 };
export function make(key) {
  const p = key.split(':'); if (p[0] === 's') return render(p[1], +p[2], loud); if (p[0] === 'l') return renderLoop(p[1]); if (p[0] === 'n') return renderNote(p[1], +p[2]);
  const q = talk(p[1], p[2], 6.5, SEED[p[2]] + p[1].charCodeAt(1) * 7 + p[1].charCodeAt(0)); return { d: q.d, sr: q.sr, g: Math.pow(10, (-17 - loud(q.d, q.sr, 0.25)) / 20), marks: q.marks };
}
