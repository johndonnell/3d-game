/**
 * ColliderCache - World-space boxes of the level's solid BoxGeometry meshes,
 * computed once instead of on every collision query.
 *
 * Level geometry is static (lifts excluded: they are thin and only the player
 * rides them), so the boxes never need recomputing unless the level changes.
 */

import * as THREE from 'three';

interface CacheEntry {
  childCount: number;
  boxes: THREE.Box3[];
}

const cache = new WeakMap<THREE.Object3D, CacheEntry>();
const levelByScene = new WeakMap<THREE.Scene | THREE.Object3D, THREE.Object3D>();

/** Find the level group once per scene (getObjectByName walks the whole scene). */
export function findLevel(scene: THREE.Object3D): THREE.Object3D | null {
  const cached = levelByScene.get(scene);
  if (cached && cached.parent === scene) return cached;
  const level = scene.getObjectByName('level') ?? null;
  if (level) levelByScene.set(scene, level);
  return level;
}

export function getStaticBoxes(level: THREE.Object3D): THREE.Box3[] {
  const entry = cache.get(level);
  if (entry && entry.childCount === level.children.length) return entry.boxes;

  level.updateMatrixWorld(true);
  const boxes: THREE.Box3[] = [];
  for (const child of level.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    if (!(child.geometry instanceof THREE.BoxGeometry)) continue;
    if (child.userData.dynamic) continue;
    child.geometry.computeBoundingBox();
    boxes.push(child.geometry.boundingBox!.clone().applyMatrix4(child.matrixWorld));
  }
  cache.set(level, { childCount: level.children.length, boxes });
  return boxes;
}

const _ray = new THREE.Ray();
const _dir = new THREE.Vector3();
const _hit = new THREE.Vector3();

/**
 * First solid box hit by the segment from -> to (walls, cover, crates, steps,
 * floors of upper levels). Returns the hit point, or null when the path is clear.
 */
export function segmentHit(level: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null {
  _dir.subVectors(to, from);
  const len = _dir.length();
  if (len < 1e-6) return null;
  _dir.divideScalar(len);
  _ray.set(from, _dir);

  const minX = Math.min(from.x, to.x), maxX = Math.max(from.x, to.x);
  const minY = Math.min(from.y, to.y), maxY = Math.max(from.y, to.y);
  const minZ = Math.min(from.z, to.z), maxZ = Math.max(from.z, to.z);

  let best = Infinity;
  let bestPoint: THREE.Vector3 | null = null;
  for (const b of getStaticBoxes(level)) {
    // Cheap reject: box and segment bounds do not overlap
    if (b.max.x < minX || b.min.x > maxX || b.max.y < minY || b.min.y > maxY || b.max.z < minZ || b.min.z > maxZ) continue;
    const p = _ray.intersectBox(b, _hit);
    if (!p) continue;
    const d = p.distanceTo(from);
    if (d <= len && d < best) {
      best = d;
      bestPoint = p.clone();
    }
  }
  return bestPoint;
}

/** True when nothing solid lies between the two points. */
export function hasLineOfSight(level: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): boolean {
  return segmentHit(level, from, to) === null;
}

/** Point-in-expanded-box test against the cached boxes (same rule as before). */
export function isPointBlocked(level: THREE.Object3D, p: THREE.Vector3, radius: number): boolean {
  for (const b of getStaticBoxes(level)) {
    if (
      p.x > b.min.x - radius && p.x < b.max.x + radius &&
      p.y > b.min.y - radius && p.y < b.max.y + radius &&
      p.z > b.min.z - radius && p.z < b.max.z + radius
    ) {
      return true;
    }
  }
  return false;
}
