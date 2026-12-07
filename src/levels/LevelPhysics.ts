/**
 * LevelPhysics - Multi-floor player collision for a level.
 *
 * - Every BoxGeometry mesh that is a direct child of the level group is solid.
 * - Box tops are walkable: the player stands on the highest top under them
 *   that is not more than STEP_HEIGHT above their feet (stairs work this way).
 * - Ladders are volumes; inside one, the player climbs instead of falling.
 * - Lifts are boxes that move up and down on a timer.
 */

import * as THREE from 'three';
import type { Level, LiftData } from './Level';

export const STEP_HEIGHT = 0.55;

interface Collider {
  mesh: THREE.Mesh;
  box: THREE.Box3;
  dynamic: boolean;
}

interface LiftState {
  data: LiftData;
  t: number; // 0 = bottom, 1 = top
  dir: 1 | -1;
  wait: number;
  lastY: number;
}

export class LevelPhysics {
  private colliders: Collider[] = [];
  private lifts: LiftState[] = [];
  private ladders: THREE.Box3[] = [];

  constructor(level: Level) {
    const dynamicMeshes = new Set(level.lifts.map((l) => l.mesh));
    level.geometry.updateMatrixWorld(true);
    for (const child of level.geometry.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      if (!(child.geometry instanceof THREE.BoxGeometry)) continue;
      const dynamic = dynamicMeshes.has(child);
      this.colliders.push({ mesh: child, box: new THREE.Box3().setFromObject(child), dynamic });
    }
    this.ladders = level.ladders.map((b) => b.clone());
    this.lifts = level.lifts.map((data) => ({
      data,
      t: 0,
      dir: 1,
      wait: data.pause,
      lastY: data.mesh.position.y,
    }));
    for (const lift of this.lifts) this.placeLift(lift);
  }

  private placeLift(lift: LiftState): void {
    const { data } = lift;
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * lift.t);
    // mesh.position.y is the slab centre; bottomTop/topTop are the walkable top heights
    const top = data.bottomTop + (data.topTop - data.bottomTop) * eased;
    data.mesh.position.y = top - data.thickness / 2;
    data.mesh.updateMatrixWorld();
  }

  /** Advance lifts. Returns nothing; colliders are refreshed in place. */
  update(dt: number, playerPos: THREE.Vector3 | null, playerFeet: number, playerHead: number): void {
    for (const lift of this.lifts) {
      if (lift.wait > 0) {
        lift.wait -= dt;
        continue;
      }
      const travel = Math.abs(lift.data.topTop - lift.data.bottomTop);
      const step = (lift.data.speed / travel) * dt;
      const nextT = THREE.MathUtils.clamp(lift.t + step * lift.dir, 0, 1);

      // Never crush the player: stop just above the head of anyone underneath
      if (lift.dir === -1 && playerPos) {
        const col = this.colliders.find((c) => c.mesh === lift.data.mesh);
        if (col) {
          const fp = col.box;
          const inside =
            playerPos.x > fp.min.x - 0.4 && playerPos.x < fp.max.x + 0.4 &&
            playerPos.z > fp.min.z - 0.4 && playerPos.z < fp.max.z + 0.4;
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * nextT);
          const nextBottom = lift.data.bottomTop + (lift.data.topTop - lift.data.bottomTop) * eased - lift.data.thickness;
          if (inside && playerFeet < fp.min.y && nextBottom < playerHead + 0.1) {
            continue;
          }
        }
      }

      lift.t = nextT;
      if (lift.t === 0 || lift.t === 1) {
        lift.dir = lift.t === 1 ? -1 : 1;
        lift.wait = lift.data.pause;
      }
      this.placeLift(lift);
    }
    for (const c of this.colliders) {
      if (c.dynamic) c.box.setFromObject(c.mesh);
    }
  }

  /** Highest walkable surface under (x, z) that the feet can reach. */
  getGroundHeight(x: number, z: number, feetY: number, footRadius: number = 0.3): number {
    let ground = 0;
    for (const { box } of this.colliders) {
      if (x < box.min.x - footRadius || x > box.max.x + footRadius) continue;
      if (z < box.min.z - footRadius || z > box.max.z + footRadius) continue;
      const top = box.max.y;
      if (top <= feetY + STEP_HEIGHT && top > ground) ground = top;
    }
    return ground;
  }

  /** True if a body (cylinder approximated as a box) at pos overlaps a solid box. */
  isBlocked(x: number, z: number, feetY: number, headY: number, radius: number): boolean {
    for (const { box } of this.colliders) {
      if (box.max.y <= feetY + STEP_HEIGHT) continue; // low enough to step onto
      if (box.min.y >= headY) continue; // overhead (mezzanine, lintel)
      if (x > box.min.x - radius && x < box.max.x + radius && z > box.min.z - radius && z < box.max.z + radius) {
        return true;
      }
    }
    return false;
  }

  /** Ladder volume the player is touching, if any. */
  getLadder(x: number, z: number, feetY: number): THREE.Box3 | null {
    for (const b of this.ladders) {
      if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && feetY >= b.min.y - 0.1 && feetY <= b.max.y) {
        return b;
      }
    }
    return null;
  }
}
