// Which step sound belongs to a place: by surface, by water, and by the kind of room.
import { G } from '../core/G.js';
import { SURF } from '../world/heightfield.js';

const NAME = { [SURF.GRASS]: 'step_grass', [SURF.GRAVEL]: 'step_gravel', [SURF.SAND]: 'step_sand', [SURF.ROAD]: 'step_asphalt', [SURF.ROCK]: 'step_rock', [SURF.WOOD]: 'step_wood', [SURF.FLOOR]: 'step_floor', [SURF.METAL]: 'step_metal', [SURF.PAVE]: 'step_pave', [SURF.WATER]: 'step_water', [SURF.TURF]: 'step_turf', [SURF.FOREST]: 'step_forest', [SURF.TRACK]: 'step_turf' };
const ROOM = { shop: 'step_tiles', bank: 'step_tiles', garage: 'step_concrete', depot: 'step_concrete', hall: 'step_tiles', hospital: 'step_tiles', station: 'step_tiles', lobby: 'step_carpet', hotel: 'step_carpet', office: 'step_carpet', theatre: 'step_carpet', gym: 'step_floor', school: 'step_floor', church: 'step_tiles' }, g = {};
export function stepName(x, y, z) {
  const W = G.world; if (!W) return 'step_pave'; const w = W.waterAt?.(x, z) ?? -Infinity, q = W.groundAt(x, z, y + 0.2, 0.35, g); if (w > -Infinity && !(q.patch && q.y > w) && w > q.y + 0.04) return 'step_water'; const r = q.patch && G.rooms?.room; if (q.surface === SURF.FLOOR && r) return ROOM[r.kind] || 'step_floor'; return NAME[q.surface] || 'step_pave';
}
