// Base of the places that are built by hand (KKG, Justvikbanen, the cathedral, Kilden, ...). Give it a middle and fill in the steps you need.
//   outside()  -> Object3D: everything seen from far away, stays within `see` metres. May be async.
//   solid(on)  -> colliders and floors to stand on (G.physics.addBox, G.world.addFloor / addRamp / addPatch), within `touch` metres; on = false takes them away again
//   inside()   -> Object3D: rooms, furniture, details, within `enter` metres. Also adds its rooms with G.rooms.add. May be async.
//   closed()   -> called after the inside was taken away: remove rooms, interactions, lights, people
//   tick(dt, near) -> every frame while the inside stands
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { limitShadow } from '../../render/shadows.js';

export class Hero {
  constructor(name, x, z, o = {}) { this.name = name; this.x = x; this.z = z; this.see = 1700; this.touch = 230; this.enter = 90; this.r = 0; Object.assign(this, o); this.group = new THREE.Group(); this.group.name = name; this.out = null; this.in = null; this.on = false; this.busy = null; G.scene.add(this.group); }
  outside() { return null; } solid() {} inside() { return null; } closed() {} tick() {}
  /** Small things: not in the far shadow maps. cascade 0..3 = 13, 42, 150, 520 m. */
  small(mesh, cascade = 1) { mesh.traverse?.((m) => { if (m.isMesh) { limitShadow(m, cascade); m.receiveShadow = true; } }); return mesh; }
  async _make(k, f) { const m = await f.call(this); this.busy = null; if (!this['want' + k]) { m && free(m); return; } if (m) { this[k] = m; this.group.add(m); m.updateMatrixWorld(true); } else this[k] = true; }
  update(dt, x, z) {
    const d = Math.hypot(this.x - x, this.z - z) - this.r; this.d = d; if (d < this.see) { this.wantout = true; if (!this.out && !this.busy) this.busy = this._make('out', this.outside); } else if (this.out && d > this.see + 200) { this.wantout = false; if (this.out !== true) { this.group.remove(this.out); free(this.out); } this.out = null; }
    if (d < this.touch && !this.on) { this.on = true; this.solid(true); } else if (this.on && d > this.touch + 80) { this.on = false; this.solid(false); }
    if (d < this.enter && this.out) { this.wantin = true; if (!this.in && !this.busy) this.busy = this._make('in', this.inside); } else if (this.in && d > this.enter + 40) { this.wantin = false; if (this.in !== true) { this.group.remove(this.in); free(this.in); } this.in = null; this.closed(); } if (this.in) this.tick(dt, d);
  }
  /** For the start of the game and after travelling: everything that belongs here is there at once. */
  async ready(x, z) { for (let i = 0; i < 3; i++) { this.update(0, x, z); await this.busy; } }
}
/** Frees geometry. Materials and textures are shared and stay. */
export function free(o) { o.traverse?.((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); }); }
