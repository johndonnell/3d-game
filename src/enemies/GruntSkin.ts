/**
 * GruntSkin - collapse a grunt's ~56 rigid part meshes into a few rigid-skinned meshes.
 *
 * Every part keeps moving with the same joint it was attached to (body, head,
 * mandibles, antennae, leg segments), but the GPU now draws the whole bug in
 * one call for the shell, one for the ink outline and one per glow strength,
 * instead of one call per part. Shadow passes shrink the same way.
 *
 * The animation code is untouched: it still rotates the same named Object3D
 * joints, which now act as skeleton bones.
 */

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OUTLINE_COLOR } from '../rendering/ToonStyle';

/** Parts that the rig animates directly; they become their own bone. */
const ANIMATED_PARTS = new Set(['mandibleLeft', 'mandibleRight', 'antennaLeft', 'antennaRight']);

type Bucket = 'solid' | 'glow' | 'glowDim';

interface Part {
  geometry: THREE.BufferGeometry;
  /** part space -> skinned-mesh (group) space at bind time */
  matrix: THREE.Matrix4;
  bone: number;
  color: THREE.Color;
  /** ink thickness in part space (same rule as ToonStyle's per-part hulls) */
  outline: number;
}

const solidMaterials = new Map<THREE.Texture | null, THREE.MeshStandardMaterial>();
let outlineMaterial: THREE.MeshBasicMaterial | null = null;

function getSolidMaterial(map: THREE.Texture | null): THREE.MeshStandardMaterial {
  let m = solidMaterials.get(map);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map, roughness: 0.7, metalness: 0.3 });
    m.name = 'rigidShell';
    solidMaterials.set(map, m);
  }
  return m;
}

/** One shared ink material for every grunt (hull push is baked into the geometry). */
export function getGruntOutlineMaterial(): THREE.MeshBasicMaterial {
  if (outlineMaterial) return outlineMaterial;
  const m = new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide });
  m.name = 'gruntOutline';
  outlineMaterial = m;
  return m;
}

function bucketOf(mat: THREE.MeshStandardMaterial): Bucket {
  if (mat.emissive.getHex() === 0 || mat.emissiveIntensity <= 0) return 'solid';
  return mat.emissiveIntensity >= 1 ? 'glow' : 'glowDim';
}

/** Bake parts into one indexed geometry with rigid skin weights. */
function buildGeometry(parts: Part[], forOutline: boolean, withColor: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], col: number[] = [];
  const si: number[] = [], sw: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();

  for (const part of parts) {
    let g = part.geometry;
    if (forOutline) {
      // Smooth-normal hull, same as ToonStyle: no cracks on hard edges
      const copy = g.clone();
      copy.deleteAttribute('normal');
      copy.deleteAttribute('uv');
      g = mergeVertices(copy, 1e-4);
      g.computeVertexNormals();
    }
    const P = g.getAttribute('position');
    const N = g.getAttribute('normal');
    const U = g.getAttribute('uv');
    nm.getNormalMatrix(part.matrix);
    const base = pos.length / 3;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      if (forOutline) {
        // Push out in part space first so thickness matches the old per-part hulls
        n.fromBufferAttribute(N, i).normalize();
        v.addScaledVector(n, part.outline);
      }
      v.applyMatrix4(part.matrix);
      pos.push(v.x, v.y, v.z);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      nrm.push(n.x, n.y, n.z);
      if (!forOutline) uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      if (withColor) col.push(part.color.r, part.color.g, part.color.b);
      si.push(part.bone, 0, 0, 0);
      sw.push(1, 0, 0, 0);
    }
    // Mirrored parts (negative scale) flip winding when baked; flip it back
    const flip = part.matrix.determinant() < 0;
    const I = g.getIndex();
    if (I) {
      for (let i = 0; i < I.count; i += 3) {
        const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2);
        if (flip) idx.push(base + a, base + c, base + b); else idx.push(base + a, base + b, base + c);
      }
    } else {
      for (let i = 0; i < P.count; i += 3) {
        if (flip) idx.push(base + i, base + i + 2, base + i + 1); else idx.push(base + i, base + i + 1, base + i + 2);
      }
    }
    if (forOutline) g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  if (!forOutline) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (withColor) out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  out.setIndex(idx);
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

function makeSkinned(geo: THREE.BufferGeometry, mat: THREE.Material, skeleton: THREE.Skeleton, name: string, bindMatrix: THREE.Matrix4): THREE.SkinnedMesh {
  const m = new THREE.SkinnedMesh(geo, mat);
  m.name = name;
  // Geometry is in group space; the bind matrix is the group's world matrix at bake time
  m.bind(skeleton, bindMatrix.clone());
  // Bind pose ~= every pose (rigid parts, small swings): pad the cull sphere once
  // instead of re-skinning every vertex on the CPU to recompute it.
  const bs = geo.boundingSphere!.clone();
  bs.radius *= 1.35;
  m.boundingSphere = bs;
  m.boundingBox = geo.boundingBox!.clone();
  return m;
}

/**
 * Replace the part meshes under `group` with skinned meshes. Must run before
 * the toon pass (it adds its own skinned outline instead of per-part hulls).
 */
export function skinGrunt(group: THREE.Group, texture: THREE.Texture | null): void {
  skinRigid(group, texture, ANIMATED_PARTS, 'grunt');
}

/**
 * Generic version for any rigid-part creature (lizard, naga, ...).
 * - Every Mesh under `group` is baked into one skinned mesh per look
 *   (solid / glow / dim glow) plus one skinned ink outline.
 * - A part follows its parent Object3D (the joint). A part whose name is in
 *   `animatedNames` gets its own joint with the same name, so animation code
 *   can keep rotating it by name.
 * - Solid parts keep their colour as vertex colour; all solid parts share one
 *   material, so use colour (not separate textures) to vary them.
 * - Resulting meshes are named `${prefix}Shell`, `${prefix}Outline`,
 *   `${prefix}Glow`, `${prefix}GlowDim`.
 */
export function skinRigid(group: THREE.Group, texture: THREE.Texture | null, animatedNames: ReadonlySet<string>, prefix: string): void {
  // Bake relative to the group, ignoring where it sits in the world
  const savedMatrix = group.matrix.clone();
  const savedAuto = group.matrixAutoUpdate;
  group.updateMatrix();
  group.updateMatrixWorld(true);
  const bindMatrix = group.matrixWorld.clone();
  const toGroup = bindMatrix.clone().invert();

  const meshes: THREE.Mesh[] = [];
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });

  const bones: THREE.Object3D[] = [];
  const boneIndex = new Map<THREE.Object3D, number>();
  const indexOf = (b: THREE.Object3D) => {
    let i = boneIndex.get(b);
    if (i === undefined) { i = bones.length; bones.push(b); boneIndex.set(b, i); }
    return i;
  };
  const buckets: Record<Bucket, Part[]> = { solid: [], glow: [], glowDim: [] };
  const glowMats: Partial<Record<Bucket, THREE.Material>> = {};

  for (const mesh of meshes) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    let bone: THREE.Object3D = mesh.parent!;
    if (animatedNames.has(mesh.name)) {
      // Keep a joint with the same name and transform for the animation code
      const joint = new THREE.Object3D();
      joint.name = mesh.name;
      joint.position.copy(mesh.position);
      joint.quaternion.copy(mesh.quaternion);
      joint.scale.copy(mesh.scale);
      mesh.parent!.add(joint);
      joint.updateMatrixWorld(true);
      bone = joint;
    }
    const partToGroup = new THREE.Matrix4().multiplyMatrices(toGroup, mesh.matrixWorld);
    mesh.geometry.computeBoundingSphere();
    const r = mesh.geometry.boundingSphere?.radius ?? 1;
    const bucket = bucketOf(mat);
    buckets[bucket].push({
      geometry: mesh.geometry,
      matrix: partToGroup,
      bone: indexOf(bone),
      color: mat.color.clone(),
      outline: Math.min(0.05, Math.max(0.003, r * 0.035)),
    });
    if (bucket !== 'solid') glowMats[bucket] = mat;
    mesh.removeFromParent();
  }

  const skeleton = new THREE.Skeleton(bones as THREE.Bone[]);

  const shell = makeSkinned(buildGeometry(buckets.solid, false, true), getSolidMaterial(texture), skeleton, `${prefix}Shell`, bindMatrix);
  group.add(shell);

  // Ink hull for the solid parts and the dim glow spots (as before)
  const inkParts = buckets.solid.concat(buckets.glowDim);
  const ink = makeSkinned(buildGeometry(inkParts, true, false), getGruntOutlineMaterial(), skeleton, `${prefix}Outline`, bindMatrix);
  ink.userData.isOutline = true;
  ink.castShadow = false;
  ink.receiveShadow = false;
  ink.renderOrder = -1;
  group.add(ink);

  for (const b of ['glow', 'glowDim'] as const) {
    if (!buckets[b].length) continue;
    const m = makeSkinned(buildGeometry(buckets[b], false, false), glowMats[b]!, skeleton, b === 'glow' ? `${prefix}Glow` : `${prefix}GlowDim`, bindMatrix);
    m.userData.noOutline = true;
    m.userData.noShadow = true; // tiny parts: no shadow draw
    group.add(m);
  }

  shell.userData.hasOutline = true;
  (group as any).skeleton = skeleton;

  group.matrix.copy(savedMatrix);
  group.matrixAutoUpdate = savedAuto;
  group.updateMatrixWorld(true);
}
