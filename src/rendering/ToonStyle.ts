/**
 * ToonStyle - Anime / cel-shaded look.
 *
 * - Converts MeshStandardMaterial to MeshToonMaterial with a stepped light ramp.
 * - Adds an inverted-hull ink outline to solid meshes.
 */

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const OUTLINE_COLOR = 0x140a24;

let gradientMap: THREE.DataTexture | null = null;

/** Hard-stepped light ramp: shadow, mid, lit, highlight. */
export function getToonGradient(): THREE.DataTexture {
  if (gradientMap) return gradientMap;
  const steps = new Uint8Array([125, 175, 225, 255]);
  gradientMap = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

const outlineGeometryCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Smooth-normal copy so the hull has no cracks on hard edges (boxes). */
function getOutlineGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = outlineGeometryCache.get(source);
  if (geo) return geo;
  const copy = source.clone();
  copy.deleteAttribute('normal');
  copy.deleteAttribute('uv');
  geo = mergeVertices(copy, 1e-4);
  geo.computeVertexNormals();
  outlineGeometryCache.set(source, geo);
  return geo;
}

// One toon material per source material, so meshes that shared a material still
// share one after conversion (fewer GPU state changes and uniform uploads)
const toonBySource = new WeakMap<THREE.Material, THREE.Material>();

function toToonMaterial(src: THREE.Material): THREE.Material {
  if (!(src instanceof THREE.MeshStandardMaterial) || src.userData.toon) return src;
  const cached = toonBySource.get(src);
  if (cached) return cached;
  const toon = new THREE.MeshToonMaterial({
    color: src.color,
    map: src.map,
    emissive: src.emissive,
    emissiveIntensity: src.emissiveIntensity,
    transparent: src.transparent,
    opacity: src.opacity,
    side: src.side,
    depthTest: src.depthTest,
    depthWrite: src.depthWrite,
    alphaTest: src.alphaTest,
    polygonOffset: src.polygonOffset,
    polygonOffsetFactor: src.polygonOffsetFactor,
    polygonOffsetUnits: src.polygonOffsetUnits,
    visible: src.visible,
    vertexColors: src.vertexColors,
    gradientMap: getToonGradient(),
  });
  toon.name = src.name;
  toonBySource.set(src, toon);
  toon.userData.toon = true;
  src.dispose();
  return toon;
}

function createOutlineMesh(mesh: THREE.Mesh, thickness: number): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide });
  // Thickness is a uniform, so every outline shares ONE shader program. (Baking the
  // number into the source made a new program per size, and each new size seen
  // mid-game, e.g. a pickup dropping, stalled a frame while it compiled.)
  const uThickness = { value: thickness };
  material.userData.outlineThickness = uThickness;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineThickness = uThickness;
    shader.vertexShader = 'uniform float uOutlineThickness;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n transformed += normalize(normal) * uOutlineThickness;'
    );
  };
  material.customProgramCacheKey = () => 'toon-outline';
  const outline = new THREE.Mesh(getOutlineGeometry(mesh.geometry), material);
  outline.userData.isOutline = true;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.renderOrder = -1;
  return outline;
}

function wantsOutline(mesh: THREE.Mesh, material: THREE.Material): boolean {
  if (mesh.userData.noOutline || mesh.userData.isOutline) return false;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return false;
  if (!(material instanceof THREE.MeshToonMaterial)) return false;
  if (material.transparent) return false;
  if (!material.depthTest) return false; // overlay meshes (first-person weapon) cannot use a depth hull
  if (material.emissiveIntensity >= 1 && material.emissive.getHex() !== 0) return false; // glowing parts
  mesh.geometry.computeBoundingSphere();
  const r = mesh.geometry.boundingSphere?.radius ?? 0;
  if (r > 100) return false; // huge deformed meshes (soldier body) do not suit a static hull
  return true;
}

/** Convert a whole object tree to the toon look. Safe to call twice. */
export function applyToonStyle(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.isOutline) meshes.push(o as THREE.Mesh);
  });

  for (const mesh of meshes) {
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(toToonMaterial);
    } else {
      mesh.material = toToonMaterial(mesh.material);
    }
    // Small parts (legs, eyes, antennae) add many shadow draw calls for little visual gain
    mesh.geometry.computeBoundingSphere();
    mesh.castShadow = !mesh.userData.noShadow && (mesh.geometry.boundingSphere?.radius ?? 1) > 0.35;
    mesh.receiveShadow = true;

    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (mesh.userData.hasOutline || !wantsOutline(mesh, mat)) continue;

    const r = mesh.geometry.boundingSphere?.radius ?? 1;
    const thickness = Math.min(0.05, Math.max(0.003, r * 0.035));
    mesh.add(createOutlineMesh(mesh, thickness));
    mesh.userData.hasOutline = true;
  }
}
