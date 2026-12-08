/**
 * Instanced, pre-allocated draw batches. Each batch is ONE draw call and a fixed
 * capacity; callers `begin()`, `push()` per frame, then `end()`. Nothing is created
 * or disposed after construction.
 *   StreakBatch  camera-facing strips along a segment (tracers, beams, sparks, trails)
 *   BlobBatch    camera-facing atlas sprites (flashes, glows, smoke, fireballs, rings)
 *   DecalBatch   atlas quads laid on a surface (bullet holes, scorches)
 */
import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS } from './FxTextures';

const COMMON_FRAG_END = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const ATLAS_UV = /* glsl */ `
  const float COLS = ${ATLAS_COLS}.0;
  const float ROWS = ${ATLAS_ROWS}.0;
  vec2 atlasUv(vec2 uv, float cell) {
    float col = mod(cell, COLS);
    float row = floor(cell / COLS);
    return vec2((col + uv.x) / COLS, (ROWS - 1.0 - row + uv.y) / ROWS);
  }
`;

function put4(a: THREE.InstancedBufferAttribute, n: number, x: number, y: number, z: number, w: number): void {
  const arr = a.array as Float32Array;
  const o = n * 4;
  arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = w;
}

function put2(a: THREE.InstancedBufferAttribute, n: number, x: number, y: number): void {
  const arr = a.array as Float32Array;
  arr[n * 2] = x; arr[n * 2 + 1] = y;
}

abstract class Batch {
  readonly mesh: THREE.Mesh;
  protected readonly geometry = new THREE.InstancedBufferGeometry();
  protected readonly attrs: THREE.InstancedBufferAttribute[] = [];
  protected count = 0;

  constructor(readonly capacity: number, material: THREE.ShaderMaterial, itemSizes: number[], renderOrder: number) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    this.geometry.setAttribute('uv', quad.getAttribute('uv'));
    itemSizes.forEach((size, i) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(`i${i}`, a);
      this.attrs.push(a);
    });
    this.geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  get used(): number {
    return this.count;
  }

  begin(): void {
    this.count = 0;
  }

  end(): void {
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      if (this.count > 0) a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = this.count > 0;
    }
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
  }

  /**
   * Draw one zero-size instance so the GPU buffers and pipeline are set up
   * during loading, not on the first shot (which stalled ~50 ms per batch).
   * The next end() puts the batch back to normal.
   */
  prewarm(): void {
    for (const a of this.attrs) { a.clearUpdateRanges(); a.needsUpdate = true; }
    this.geometry.instanceCount = 1;
    this.mesh.visible = true;
  }
}

function baseMaterial(vertex: string, fragment: string, map: THREE.Texture, blending: THREE.Blending, extra: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uTime: { value: 0 }, ...extra },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------------

const STREAK_VERT = /* glsl */ `
  attribute vec4 i0; // start.xyz, half width
  attribute vec4 i1; // end.xyz, hot-core intensity
  attribute vec4 i2; // rgb, alpha
  attribute vec2 i3; // shimmer, seed
  varying vec2 vQ;   // (u along 0..1, v across -1..1)
  varying float vHead;
  varying vec4 vCol;
  varying vec2 vS;
  varying float vHot;
  void main() {
    vec3 s = i0.xyz;
    vec3 axis = i1.xyz - s;
    float L = max(length(axis), 1e-4);
    vec3 dir = axis / L;
    float w = i0.w;
    // u in [0,1] spans tail .. head plus a round cap of length w past the head
    vec3 p = s + dir * (uv.x * (L + w));
    vec3 toCam = cameraPosition - p;
    vec3 side = cross(dir, toCam);
    float sl = length(side);
    side = sl > 1e-5 ? side / sl : vec3(0.0, 1.0, 0.0);
    vec3 world = p + side * ((uv.y - 0.5) * 2.0 * w);
    vQ = vec2(uv.x, uv.y * 2.0 - 1.0);
    vHead = L / (L + w);
    vCol = i2;
    vS = i3;
    vHot = i1.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const STREAK_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vQ;
  varying float vHead;
  varying vec4 vCol;
  varying vec2 vS;
  varying float vHot;
  void main() {
    float a = vQ.x / vHead;
    float capDist = max(vQ.x - vHead, 0.0) / max(1.0 - vHead, 1e-3);
    float r = length(vec2(capDist, vQ.y));
    if (r > 1.0) discard;
    float tail = a < 1.0 ? pow(clamp(a, 0.0, 1.0), 1.4) : 1.0;
    float core = exp(-r * r * 16.0);
    float glow = exp(-r * r * 3.2);
    float shimmer = 1.0 + vS.x * (0.22 * sin(uTime * 70.0 + vS.y * 19.0 + a * 9.0) + 0.12 * sin(uTime * 131.0 + vS.y * 7.0 - a * 17.0));
    vec3 hotCol = mix(vec3(1.0), vCol.rgb, 0.2);
    vec3 col = (vCol.rgb * glow * 0.9 + hotCol * core * vHot) * shimmer;
    gl_FragColor = vec4(col * tail, vCol.a);
    ${COMMON_FRAG_END}
  }
`;

export class StreakBatch extends Batch {
  constructor(capacity: number, map: THREE.Texture) {
    super(capacity, baseMaterial(STREAK_VERT, STREAK_FRAG, map, THREE.AdditiveBlending), [4, 4, 4, 2], 6);
  }

  get material(): THREE.ShaderMaterial {
    return this.mesh.material as THREE.ShaderMaterial;
  }

  push(
    sx: number, sy: number, sz: number, ex: number, ey: number, ez: number,
    width: number, hot: number, r: number, g: number, b: number, alpha: number,
    shimmer = 0, seed = 0
  ): void {
    if (this.count >= this.capacity) return;
    const n = this.count++;
    const [a0, a1, a2, a3] = this.attrs;
    put4(a0, n, sx, sy, sz, width);
    put4(a1, n, ex, ey, ez, hot);
    put4(a2, n, r, g, b, alpha);
    put2(a3, n, shimmer, seed);
  }
}

// ---------------------------------------------------------------------------------

const BLOB_VERT = /* glsl */ `
  ${ATLAS_UV}
  attribute vec4 i0; // pos.xyz, size
  attribute vec4 i1; // rgb, alpha
  attribute vec2 i2; // rotation, cell
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    vec4 mv = viewMatrix * vec4(i0.xyz, 1.0);
    float c = cos(i2.x), s = sin(i2.x);
    vec2 o = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * i0.w;
    mv.xy += o;
    vUv = atlasUv(uv, i2.y);
    vCol = i1;
    gl_Position = projectionMatrix * mv;
  }
`;

const BLOB_FRAG = /* glsl */ `
  uniform sampler2D map;
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    vec4 t = texture2D(map, vUv);
    gl_FragColor = vec4(t.rgb * vCol.rgb, t.a * vCol.a);
    ${COMMON_FRAG_END}
  }
`;

export class BlobBatch extends Batch {
  constructor(capacity: number, map: THREE.Texture, additive: boolean, renderOrder: number) {
    super(capacity, baseMaterial(BLOB_VERT, BLOB_FRAG, map, additive ? THREE.AdditiveBlending : THREE.NormalBlending), [4, 4, 2], renderOrder);
  }

  push(x: number, y: number, z: number, size: number, r: number, g: number, b: number, alpha: number, rot: number, cell: number): void {
    if (this.count >= this.capacity) return;
    const n = this.count++;
    const [a0, a1, a2] = this.attrs;
    put4(a0, n, x, y, z, size);
    put4(a1, n, r, g, b, alpha);
    put2(a2, n, rot, cell);
  }
}

// ---------------------------------------------------------------------------------

const DECAL_VERT = /* glsl */ `
  ${ATLAS_UV}
  attribute vec4 i0; // pos.xyz, size
  attribute vec4 i1; // normal.xyz, rotation
  attribute vec4 i2; // tint.rgb, heat
  attribute vec2 i3; // alpha, cell
  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec4 vTint;
  varying float vAlpha;
  void main() {
    vec3 n = normalize(i1.xyz);
    vec3 ref = abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 t = normalize(cross(ref, n));
    vec3 b = cross(n, t);
    float c = cos(i1.w), s = sin(i1.w);
    vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * i0.w;
    vec3 world = i0.xyz + n * 0.012 + t * q.x + b * q.y;
    vUv = atlasUv(uv, i3.y);
    vLocal = position.xy * 2.0;
    vTint = i2;
    vAlpha = i3.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const DECAL_FRAG = /* glsl */ `
  uniform sampler2D map;
  varying vec2 vUv;
  varying vec2 vLocal;
  varying vec4 vTint;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(map, vUv);
    float d = length(vLocal);
    float ring = exp(-pow((d - 0.3) / 0.22, 2.0));
    vec3 col = vec3(0.012, 0.01, 0.01) + vTint.rgb * vTint.a * ring * t.a;
    gl_FragColor = vec4(col, t.a * vAlpha);
    ${COMMON_FRAG_END}
  }
`;

export class DecalBatch extends Batch {
  constructor(capacity: number, map: THREE.Texture) {
    super(capacity, baseMaterial(DECAL_VERT, DECAL_FRAG, map, THREE.NormalBlending), [4, 4, 4, 2], 1);
    const m = this.mesh.material as THREE.ShaderMaterial;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
  }

  push(
    x: number, y: number, z: number, size: number, nx: number, ny: number, nz: number, rot: number,
    tr: number, tg: number, tb: number, heat: number, alpha: number, cell: number
  ): void {
    if (this.count >= this.capacity) return;
    const n = this.count++;
    const [a0, a1, a2, a3] = this.attrs;
    put4(a0, n, x, y, z, size);
    put4(a1, n, nx, ny, nz, rot);
    put4(a2, n, tr, tg, tb, heat);
    put2(a3, n, alpha, cell);
  }
}
