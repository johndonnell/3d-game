/**
 * ViewModelMaterials - cel-shaded materials and ink outlines for the first-person weapon.
 *
 * The viewmodel lives in its own scene whose camera sits at the origin looking
 * down -Z, so view space == model space and a fixed key-light direction can be
 * baked into the shader. On top of the stepped MeshToonMaterial ramp we add:
 *  - a hard specular band (anime metal glint along bevels)
 *  - a fresnel rim band (light edge just inside the ink line)
 */

import * as THREE from 'three';
import { getToonGradient, OUTLINE_COLOR } from '../../rendering/ToonStyle';

/** Key light direction in camera space (upper-left, slightly toward the viewer). */
export const KEY_DIR = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

export interface VMMaterialOptions {
  color: number;
  map?: THREE.Texture | null;
  emissive?: number;
  emissiveIntensity?: number;
  emissiveMap?: THREE.Texture | null;
  spec?: number;      // strength of the hard specular band (0 = matte)
  shine?: number;     // tightness of the band
  rim?: number;       // strength of the fresnel rim band
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

const keyDirUniform = { value: KEY_DIR };

export function createVMMaterial(o: VMMaterialOptions): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color: o.color,
    map: o.map ?? null,
    emissive: o.emissive ?? 0x000000,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    emissiveMap: o.emissiveMap ?? null,
    gradientMap: getToonGradient(),
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
  // Already toon: ToonStyle.applyToonStyle must leave it alone
  m.userData.toon = true;
  const spec = { value: new THREE.Color(1, 1, 1).multiplyScalar(o.spec ?? 0) };
  const shine = { value: o.shine ?? 60 };
  const rim = { value: new THREE.Color(0.75, 0.85, 1).multiplyScalar(o.rim ?? 0.18) };
  m.userData.vmUniforms = { spec, shine, rim };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uVmKey = keyDirUniform;
    shader.uniforms.uVmSpec = spec;
    shader.uniforms.uVmShine = shine;
    shader.uniforms.uVmRim = rim;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform vec3 uVmKey;\nuniform vec3 uVmSpec;\nuniform float uVmShine;\nuniform vec3 uVmRim;\nvoid main() {'
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 vmV = normalize( vViewPosition );
          float vmNdV = clamp( dot( normal, vmV ), 0.0, 1.0 );
          float vmRim = smoothstep( 0.58, 0.64, 1.0 - vmNdV ) * step( 0.0, dot( normal, uVmKey ) + 0.35 );
          vec3 vmH = normalize( uVmKey + vmV );
          float vmS = pow( clamp( dot( normal, vmH ), 0.0, 1.0 ), uVmShine );
          outgoingLight += uVmSpec * smoothstep( 0.45, 0.5, vmS );
          outgoingLight += uVmRim * vmRim;
        }
        #include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => 'vm-toon';
  return m;
}

// ---- Ink outline (inverted hull) ----

let outlineMaterial: THREE.MeshBasicMaterial | null = null;
let skinnedOutlineMaterial: THREE.MeshBasicMaterial | null = null;
const OUTLINE_WIDTH = 0.0011; // metres in camera space: ~2px at arm's length

/**
 * Ink hull material. Skinned meshes (hands) get their own copy: one material
 * shared by skinned and rigid meshes makes three.js re-pick the shader on every
 * switch between them, twice a frame.
 */
export function getOutlineMaterial(skinned = false): THREE.MeshBasicMaterial {
  if (skinned) {
    if (!skinnedOutlineMaterial) {
      skinnedOutlineMaterial = getOutlineMaterial().clone();
      skinnedOutlineMaterial.onBeforeCompile = getOutlineMaterial().onBeforeCompile;
      skinnedOutlineMaterial.customProgramCacheKey = getOutlineMaterial().customProgramCacheKey;
    }
    return skinnedOutlineMaterial;
  }
  if (outlineMaterial) return outlineMaterial;
  const m = new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n transformed += normalize( normal ) * ${OUTLINE_WIDTH.toFixed(5)};`
    );
  };
  m.customProgramCacheKey = () => 'vm-outline';
  outlineMaterial = m;
  return m;
}

const outlineGeoCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

function smoothNormalsCopy(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = outlineGeoCache.get(src);
  if (hit) return hit;
  // Weld by position only so hard edges get averaged normals and the hull has no cracks
  const pos = src.getAttribute('position');
  const index = src.getIndex();
  const map = new Map<string, number>();
  const verts: number[] = [];
  const remap: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let id = map.get(k);
    if (id === undefined) {
      id = verts.length / 3;
      map.set(k, id);
      verts.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    remap.push(id);
  }
  const idx: number[] = [];
  if (index) for (let i = 0; i < index.count; i++) idx.push(remap[index.getX(i)]);
  else for (let i = 0; i < pos.count; i++) idx.push(remap[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  outlineGeoCache.set(src, g);
  return g;
}

/** Add an ink outline child to a mesh. */
export function addOutline(mesh: THREE.Mesh): void {
  const o = new THREE.Mesh(smoothNormalsCopy(mesh.geometry), getOutlineMaterial());
  o.userData.isOutline = true;
  o.renderOrder = -1;
  mesh.add(o);
  mesh.userData.hasOutline = true;
}
