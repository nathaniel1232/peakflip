// The eight missions in their order. Each comes from its own file; one that is missing or broken leaves the others playable.
const FILES = ['./m01.js', './m02.js', './m03.js', './m04.js', './m05.js', './m06.js', './m07.js', './m08.js']; // whole names: tools/page.mjs looks for them
export const STORY = (await Promise.all(FILES.map(async (f) => { try { return (await import(f)).default || null; } catch (e) { console.warn('no mission', f, e.message); return null; } }))).filter((m) => m && m.id && m.stages);
