/**
 * StaticBatcher - Cut level draw calls by merging static meshes.
 *
 * Every static wall/floor/crate/step mesh is merged into one mesh per look
 * (same texture + colour). Texture repeat is baked into the UVs so meshes that
 * used different repeats can share one material. The original meshes stay in
 * the level as invisible colliders, so collision, wall-crawl surfaces and
 * raycasts work exactly as before.
 *
 * Ink outlines for the merged shapes are built the same way: one merged
 * inverted hull for the whole level instead of one per box.
 */

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OUTLINE_COLOR } from '../rendering/ToonStyle';

const OUTLINE_THICKNESS = 0.035;

function lookKey(mat: THREE.MeshStandardMaterial): string {
  const src = mat.map ? mat.map.source.uuid : 'none';
  return [src, mat.color.getHexString(), mat.emissive.getHexString(), mat.emissiveIntensity, mat.polygonOffset].join('|');
}

/** World-space, non-indexed copy with the material's texture repeat/offset baked into the UVs. */
function bakeGeometry(mesh: THREE.Mesh, mat: THREE.MeshStandardMaterial): THREE.BufferGeometry {
  const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()) as THREE.BufferGeometry;
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (uv && mat.map) {
    const { repeat, offset } = mat.map;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * repeat.x + offset.x, uv.getY(i) * repeat.y + offset.y);
    }
  }
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

/** Inverted-hull outline geometry in world space (smooth normals, pushed out). */
function outlineGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const src = mesh.geometry.clone();
  for (const name of Object.keys(src.attributes)) {
    if (name !== 'position') src.deleteAttribute(name);
  }
  const g = mergeVertices(src, 1e-4);
  g.computeVertexNormals();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + nrm.getX(i) * OUTLINE_THICKNESS / Math.max(1e-3, mesh.scale.x),
      pos.getY(i) + nrm.getY(i) * OUTLINE_THICKNESS / Math.max(1e-3, mesh.scale.y),
      pos.getZ(i) + nrm.getZ(i) * OUTLINE_THICKNESS / Math.max(1e-3, mesh.scale.z)
    );
  }
  const flat = g.toNonIndexed();
  flat.deleteAttribute('normal');
  flat.applyMatrix4(mesh.matrixWorld);
  return flat;
}

export function batchStaticLevel(level: THREE.Group): { merged: number; drawMeshes: number } {
  level.updateMatrixWorld(true);
  const groups = new Map<string, { material: THREE.MeshStandardMaterial; geos: THREE.BufferGeometry[] }>();
  const outlines: THREE.BufferGeometry[] = [];
  let merged = 0;

  for (const child of [...level.children]) {
    if (!(child instanceof THREE.Mesh)) continue;
    if (child.userData.dynamic) continue;
    const isBox = child.geometry instanceof THREE.BoxGeometry;
    const isPlane = child.geometry instanceof THREE.PlaneGeometry;
    if (!isBox && !isPlane) continue;
    const mat = child.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.transparent) continue;

    const key = lookKey(mat);
    let group = groups.get(key);
    if (!group) {
      const shared = mat.clone();
      if (shared.map) {
        shared.map = mat.map!.clone();
        shared.map.repeat.set(1, 1);
        shared.map.offset.set(0, 0);
        shared.map.needsUpdate = true;
      }
      group = { material: shared, geos: [] };
      groups.set(key, group);
    }
    group.geos.push(bakeGeometry(child, mat));
    if (isBox) outlines.push(outlineGeometry(child));

    // Keep as an invisible collider (physics, pathfinding and raycasts still use it)
    child.visible = false;
    child.castShadow = false;
    child.userData.noOutline = true;
    child.userData.batched = true;
    merged++;
  }

  let drawMeshes = 0;
  for (const [key, { material, geos }] of groups) {
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = `batched-${key.slice(0, 8)}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.noOutline = true;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => {}; // render-only: raycasts hit the invisible colliders instead
    level.add(mesh);
    drawMeshes++;
  }

  if (outlines.length) {
    const geo = mergeGeometries(outlines, false);
    outlines.forEach((g) => g.dispose());
    if (geo) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide }));
      mesh.name = 'batched-outlines';
      mesh.userData.isOutline = true;
      mesh.renderOrder = -1;
      mesh.matrixAutoUpdate = false;
      mesh.raycast = () => {};
      level.add(mesh);
      drawMeshes++;
    }
  }

  // Merged decoration is render-only too
  for (const child of level.children) {
    if (child instanceof THREE.Mesh && child.name.startsWith('decor-')) child.raycast = () => {};
  }

  // Nothing static in the level moves: stop recomputing its matrices every frame
  for (const child of level.children) {
    if (child.userData.dynamic) continue;
    child.updateMatrix();
    child.matrixAutoUpdate = false;
  }

  return { merged, drawMeshes };
}
