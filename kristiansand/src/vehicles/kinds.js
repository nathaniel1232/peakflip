// Every kind of vehicle: who makes it, how big it is, where people sit, how it drives.
// Units: metres, kilograms, seconds. Left = +x, front = +z, y = 0 is the ground. The driver sits on the left.
//   axles: z of front and rear axle   track: x of the wheel centres   R: tyre radius   seats: [x, floor, z, seat height, yaw]
//   doors: [seat, side (1 left, -1 right), z of the handle, hinge z]   drive: 'front' | 'rear' | 'all'
//   grip: multiplies the surface table   power: kW   top: m/s   brake: g on dry road   nerve: how easily the tail comes round
//
// THE HOOK FOR BOATS, TWO WHEELS AND AIR (files of the boats builder)
//   boat-kinds.js exports BOATS, bike-kinds.js exports BIKES, either of them may export AIR (else the table below is used). Plain tables like this one.
//   They and what they import must not import kinds.js, models.js, vehicles.js or vehicle.js (a circle); everything they need comes in as an argument.
//   An entry needs: type 'boat' | 'two' | 'heli', name, maker, size (camera distance, 1 = car), len, wid, hgt, mass, seats, power, top, color, colors, price,
//   enter 'mount' (hop on) | 'climb' (step in, no doors) | 'car' (through a door), com (height of the centre of mass), axles, track, R (only used to stand it on the ground).
//   Functions of an entry, all optional:
//     drive(v, dt, world, fine)  moves it instead of the four wheels of drive.js. Reads only v.in (and v.driver, v.engineOn, v.dead). It starts from and writes the body:
//        v.px py pz (centre of mass), v.vx vy vz, v.wx wy wz, v.q; finish with rotOf(v.q, v.R); publish(v) or with orient(v, yaw, pitch, roll); setAt(v, x, y, z); publish(v)
//        (all from drive.js), and set v.contacts (0 = in the air), v.rpm 0..1.1, v.go -1..1, v.brk, v.steerA. Walls, other vehicles and people are handled afterwards by crash.js.
//        Set v.wet = true while it floats: then no ground is looked for by anybody else.
//     stand(v, world, x, z, yaw, y)  puts it down when it is spawned or moved by hand (a boat: on the water). Default: on its wheels.
//     model(lod, kind, K) -> Build   lod 0 near, 1 middle, 2 far (under 700 triangles). Parts 1 to 19 may move.
//     pose(v, lod, R)   places parts 1 to 19 with part() hinge() still() gone() of pose.js, part 0 is the body. Default: nothing moves.
//     effects(v, dt, sp, near)   once per frame while awake and within 160 m: wake, spray, dust. Default for cars: tyre smoke, dust and marks.
//     sound(v, on)      its own loops with v._loop(key, name, want, vol, rate). Default: K.sound with v.rpm and v.go.
//     idle(v, dt)       for one that sleeps within 160 m of the camera (a moored boat that bobs): move v.y, v.R and return true when it changed.
//     sleeps(v) / wakes(v)   it falls asleep or wakes: put down or take away a deck to stand on. solid: false = no box as an obstacle while it sleeps.
//     spot(v, seat, side, out)   where a person stands before getting in: writes out.x out.y out.z out.yaw out.side. Default: beside the seat.
//     land(v, person, out)       where a person gets off (a jetty, the shore, the water). Default: spot().
//     lifts: Space and Ctrl move something (the bucket) instead of the hand brake, heavy: walks through fences and small trees. sit, sitBack: seat pose of chars (default 'snowmobile' for mount, else 'car').
//     off: the middle of its box lies this far in front of the origin (camper: behind).
//     tough: how much damage a blow does (1 = car), firez: z of the engine for smoke and fire.
//   kinds.js adds the flags K.boat, K.two, K.air, K.big and K.id. Register nothing anywhere else.
import * as boats from './boat-kinds.js';
import * as bikes from './bike-kinds.js';
import { CARS, BUS_SEATS, FIRMS } from './car-kinds.js';

export { BUS_SEATS, FIRMS };
export const KINDS = { ...CARS };
for (const T of [boats.BOATS, bikes.BIKES, boats.AIR || bikes.AIR]) if (T) for (const k in T) KINDS[k] = T[k];
for (const k in KINDS) { const K = KINDS[k]; K.id = k; if (K.type === 'boat') K.boat = true; if (K.type === 'two') K.two = true; if (K.type === 'heli') K.air = true; K.big ??= K.size > 1.5 && !K.air && !K.boat; }

/** Old names and near misses. */
export const ALIAS = { corsa: 'vento', sport: 'vento', klotz: 'adler', suv: 'adler', estate: 'furka', hatch: 'kombi', car: 'lyn', electric: 'lyn', talbus: 'bus', lorry: 'truck', groomer: 'loader', digger: 'loader', motorhome: 'camper', ambulanse: 'ambulance', police_bus: 'police_van', bicycle: 'bike', scooter: 'moped', cycle: 'motorbike', snowmobile: 'motorbike', snowmobile_cargo: 'pickup', snowmobile_police: 'police', sleigh: 'kombi', boat: 'dinghy', rowboat: 'dinghy', yacht: 'daycruiser', helicopter: 'heli' };
const LAST = { bike: 'lyn', moped: 'kombi', escooter: 'lyn', motorbike: 'vento', police_boat: 'speedboat', snekke: 'dinghy', jetski: 'dinghy' };
/** The nearest kind that exists for any name. Never null. */
export function kindOf(k) { for (let i = 0; i < 4 && k; i++) { if (KINDS[k]) return k; k = ALIAS[k] || LAST[k]; } return null; }
export const nearestKind = (k) => kindOf(k) || (/boat|ship|sail|dinghy|snekke|jet/.test(k) && Object.keys(KINDS).find((q) => KINDS[q].boat)) || (/polic|polit/.test(k) ? 'police' : /heli|air|plane/.test(k) ? 'heli' : /bus/.test(k) ? 'bus' : /truck|lorry/.test(k) ? 'truck' : /van/.test(k) ? 'van' : /bike|cycle|moped/.test(k) ? kindOf('motorbike') : 'furka');
