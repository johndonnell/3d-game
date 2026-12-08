/**
 * CoverTactics - cover points and cover choice for the gun-toting enemies
 * (lizard gunman, naga gunner).
 *
 * Cover points are built once per level from the static collider boxes:
 * - Low cover (crates, barriers ~0.8-1.7 m tall): crouch behind any face,
 *   peek by standing up.
 * - Tall cover (walls, pillars, stacks): stand near a corner, peek by
 *   stepping out past the corner.
 * Choosing a point is two line-of-sight tests: the player must NOT see the
 * hide spot, and MUST be visible from the peek spot.
 */

import * as THREE from 'three';
import { getStaticBoxes, hasLineOfSight, isPointBlocked } from '../levels/ColliderCache';

export interface CoverPoint {
  /** where to hide (ground position, y = entity height) */
  hide: THREE.Vector3;
  /** where to shoot from */
  peek: THREE.Vector3;
  /** outward face normal (points away from the box) */
  normal: THREE.Vector3;
  low: boolean;
  /** -1 / +1: which side the peek is, seen from the hider facing the box; 0 = stand up */
  peekSide: number;
  /** AI currently using it (only one at a time) */
  owner: unknown;
}

/** Entity centre height used by the level (enemies stand at y = 1). */
export const ENTITY_Y = 1;
/** Eye / gun heights relative to the floor */
export const CROUCH_CHEST = 0.75;
export const STAND_CHEST = 1.35;

const LOW_MIN = 0.8;
const LOW_MAX = 1.7;
const STANDOFF = 0.85; // gap between hider centre and the box face
const SPACING = 1.6;

const cache = new WeakMap<THREE.Object3D, { count: number; points: CoverPoint[] }>();

/** Build (once) and return all cover points of a level. */
export function getCoverPoints(level: THREE.Object3D): CoverPoint[] {
  const boxes = getStaticBoxes(level);
  const hit = cache.get(level);
  if (hit && hit.count === boxes.length) return hit.points;
  const points = buildCoverPoints(boxes, (p) => isPointBlocked(level, p, 0.45));
  cache.set(level, { count: boxes.length, points });
  return points;
}

/** Pure builder (exported for tests). `blocked` says if a hider would overlap geometry. */
export function buildCoverPoints(boxes: readonly THREE.Box3[], blocked: (p: THREE.Vector3) => boolean): CoverPoint[] {
  const out: CoverPoint[] = [];
  for (const b of boxes) {
    // Only things standing on the ground floor
    if (b.min.y > 0.3 || b.max.y < LOW_MIN) continue;
    const h = b.max.y - Math.max(0, b.min.y);
    const low = h <= LOW_MAX;
    const sx = b.max.x - b.min.x;
    const sz = b.max.z - b.min.z;
    if (sx > 60 && sz > 60) continue; // floor-sized slabs
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;

    // Four faces: normal, face centre, tangent, half length
    const faces = [
      { nx: 1, nz: 0, fx: b.max.x, fz: cz, tx: 0, tz: 1, half: sz / 2 },
      { nx: -1, nz: 0, fx: b.min.x, fz: cz, tx: 0, tz: -1, half: sz / 2 },
      { nx: 0, nz: 1, fx: cx, fz: b.max.z, tx: -1, tz: 0, half: sx / 2 },
      { nx: 0, nz: -1, fx: cx, fz: b.min.z, tx: 1, tz: 0, half: sx / 2 },
    ];
    for (const f of faces) {
      if (f.half < 0.4) continue;
      const offsets: number[] = [];
      if (low) {
        const n = Math.max(1, Math.floor((f.half * 2) / SPACING));
        for (let i = 0; i < n; i++) offsets.push(-f.half + (f.half * 2) * (i + 0.5) / n);
      } else {
        // tall cover: only near the two corners, peek out past the edge
        const inset = Math.min(0.6, f.half * 0.5);
        offsets.push(-f.half + inset, f.half - inset);
      }
      for (const o of offsets) {
        const hide = new THREE.Vector3(f.fx + f.nx * STANDOFF + f.tx * o, ENTITY_Y, f.fz + f.nz * STANDOFF + f.tz * o);
        if (blocked(hide)) continue;
        let peek = hide.clone();
        let peekSide = 0;
        if (!low) {
          // step past the nearer edge
          const s = o >= 0 ? 1 : -1;
          const step = f.half - Math.abs(o) + 0.75;
          peek = hide.clone().add(new THREE.Vector3(f.tx * s * step, 0, f.tz * s * step));
          if (blocked(peek)) continue;
          // Seen from the hider facing the box (looking along -normal), is the tangent its left or right?
          // facing = -n; right = facing x up = (-n) x (0,1,0) = (nz, 0, -nx)
          const rx = f.nz, rz = -f.nx;
          peekSide = (f.tx * s * rx + f.tz * s * rz) > 0 ? 1 : -1;
        }
        out.push({ hide, peek, normal: new THREE.Vector3(f.nx, 0, f.nz), low, peekSide, owner: null });
      }
    }
  }
  return out;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export interface CoverQuery {
  self: THREE.Vector3;
  /** player eye position */
  playerEye: THREE.Vector3;
  /** player chest (aim) position */
  playerChest: THREE.Vector3;
  preferredRange: number;
  /** don't pick cover farther than this from self */
  maxTravel: number;
  owner: unknown;
  /** skip this point (the one we are leaving) */
  exclude?: CoverPoint | null;
}

/** Is the hide spot hidden from the player? */
export function isHidden(level: THREE.Object3D, c: CoverPoint, playerEye: THREE.Vector3): boolean {
  _a.set(c.hide.x, c.low ? CROUCH_CHEST + 0.15 : STAND_CHEST, c.hide.z);
  return !hasLineOfSight(level, playerEye, _a);
}

/** Can the player be shot from the peek spot? */
export function canShootFrom(level: THREE.Object3D, c: CoverPoint, playerChest: THREE.Vector3): boolean {
  _b.set(c.peek.x, STAND_CHEST + 0.1, c.peek.z);
  return hasLineOfSight(level, _b, playerChest);
}

/**
 * Best cover point for this enemy, or null. Cheap filters first (distance,
 * box between point and player), then at most `maxChecks` LOS pairs.
 */
export function chooseCover(level: THREE.Object3D, points: readonly CoverPoint[], q: CoverQuery, maxChecks = 10): CoverPoint | null {
  const cands: { c: CoverPoint; score: number }[] = [];
  for (const c of points) {
    if (c === q.exclude) continue;
    if (c.owner && c.owner !== q.owner) continue;
    const dx = c.hide.x - q.self.x, dz = c.hide.z - q.self.z;
    const travel = Math.sqrt(dx * dx + dz * dz);
    if (travel > q.maxTravel) continue;
    const px = q.playerChest.x - c.hide.x, pz = q.playerChest.z - c.hide.z;
    const dist = Math.sqrt(px * px + pz * pz);
    if (dist < 5 || dist > q.preferredRange * 1.8) continue;
    // the box must be between the point and the player
    if ((c.normal.x * px + c.normal.z * pz) / dist > -0.35) continue;
    const score = Math.abs(dist - q.preferredRange) + travel * 0.6;
    cands.push({ c, score });
  }
  cands.sort((a, b) => a.score - b.score);
  let checks = 0;
  for (const { c } of cands) {
    if (checks++ >= maxChecks) break;
    if (isHidden(level, c, q.playerEye) && canShootFrom(level, c, q.playerChest)) return c;
  }
  return null;
}

export function claim(c: CoverPoint | null, owner: unknown): void {
  if (c) c.owner = owner;
}

export function release(c: CoverPoint | null, owner: unknown): void {
  if (c && c.owner === owner) c.owner = null;
}
