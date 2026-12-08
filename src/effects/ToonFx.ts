/**
 * ToonFx - cel-shaded 3D effect batches for the big anime explosion and rocket smoke.
 *
 *   PuffBatch   lumpy, boiling spheres with hard heat bands (white-yellow core, orange,
 *               red, then toon-lit smoke), an ink silhouette and an inked eroding edge
 *               as they dissolve. Opaque + depth-writing, so overlapping billows sort
 *               themselves and the additive flash / sparks tuck in behind them.
 *   ChunkBatch  tumbling faceted debris rocks with an inverted-hull ink outline and a
 *               hot glow that cools.
 *   RingBatch   crisp two-tone shockwave rings, flat on a surface or facing the camera.
 *
 * Each batch is ONE instanced draw (two for chunks: body + hull) with a fixed
 * capacity, fed from fixed pools. Nothing is created or disposed after the
 * constructor, and every material exists from the start, so the first explosion
 * compiles nothing (GameEngine.prewarm draws each batch once at load).
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pool } from './Pool';

export const TOON_FX_LIMITS = {
  puffs: 160,
  trailPuffs: 256,
  chunks: 64,
  rings: 24,
} as const;

/** Sun direction used to light the puffs and chunks (matches the level's key light). */
const SUN = new THREE.Vector3(30, 50, 20).normalize();
const INK = new THREE.Color(0x140a24);

const NOISE = /* glsl */ `
  float fxHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float fxNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(fxHash(i), fxHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(fxHash(i + vec3(0.0, 1.0, 0.0)), fxHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(fxHash(i + vec3(0.0, 0.0, 1.0)), fxHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(fxHash(i + vec3(0.0, 1.0, 1.0)), fxHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z);
  }
`;

const FRAG_END = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// ---------------------------------------------------------------------------------
// Instanced batch base: one shared InstancedBufferGeometry, one or more meshes

class InstBatch {
  readonly meshes: THREE.Mesh[] = [];
  protected readonly geometry = new THREE.InstancedBufferGeometry();
  protected readonly attrs: THREE.InstancedBufferAttribute[] = [];
  protected count = 0;

  constructor(readonly capacity: number, base: THREE.BufferGeometry, itemSizes: number[], materials: THREE.Material[], renderOrder: number) {
    if (base.index) this.geometry.index = base.index;
    this.geometry.setAttribute('position', base.getAttribute('position'));
    if (base.getAttribute('normal')) this.geometry.setAttribute('normal', base.getAttribute('normal'));
    itemSizes.forEach((size, i) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(`i${i}`, a);
      this.attrs.push(a);
    });
    this.geometry.instanceCount = 0;
    for (const m of materials) {
      const mesh = new THREE.Mesh(this.geometry, m);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = renderOrder;
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.meshes.push(mesh);
    }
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
    for (const m of this.meshes) m.visible = this.count > 0;
  }

  /** Draw one (zero-size) instance so buffers and programs are ready before play. */
  prewarm(): void {
    for (const a of this.attrs) { a.clearUpdateRanges(); a.needsUpdate = true; }
    this.geometry.instanceCount = 1;
    for (const m of this.meshes) m.visible = true;
  }

  protected slot(): number {
    return this.count < this.capacity ? this.count++ : -1;
  }

  protected put(attr: number, n: number, x: number, y: number, z: number, w: number): void {
    const a = this.attrs[attr];
    const arr = a.array as Float32Array;
    const o = n * 4;
    arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = w;
  }
}

// ---------------------------------------------------------------------------------
// Puffs

const PUFF_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec4 i0; // centre.xyz, radius
  attribute vec4 i1; // heat, dissolve, seed, vertical squash
  attribute vec4 i2; // smoke tint rgb, ink amount
  varying vec3 vN;
  varying vec3 vP;
  varying vec3 vView;
  varying vec4 vI1;
  varying vec4 vI2;
  ${NOISE}
  float lump(vec3 d, float s) {
    return fxNoise(d * 1.6 + vec3(s * 7.3, s * 3.1 + uTime * 0.45, s * 5.7)) * 0.65
         + fxNoise(d * 3.9 + vec3(s * 2.3, -uTime * 0.6, s * 1.9)) * 0.35;
  }
  vec3 shape(vec3 d, float s) { return d * (1.0 + (lump(d, s) - 0.5) * 0.55); }
  void main() {
    vec3 d = normalize(position);
    float s = i1.z;
    vec3 p = shape(d, s);
    vec3 t1 = normalize(cross(d, abs(d.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(d, t1);
    vec3 pa = shape(normalize(d + t1 * 0.09), s);
    vec3 pb = shape(normalize(d + t2 * 0.09), s);
    vec3 n = normalize(cross(pa - p, pb - p));
    if (dot(n, d) < 0.0) n = -n;
    vec3 sq = vec3(1.0, i1.w, 1.0);
    vec3 world = i0.xyz + p * sq * i0.w;
    vN = normalize(n / sq);
    vP = p;
    vI1 = i1;
    vI2 = i2;
    vView = cameraPosition - world;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const PUFF_FRAG = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uInk;
  varying vec3 vN;
  varying vec3 vP;
  varying vec3 vView;
  varying vec4 vI1;
  varying vec4 vI2;
  ${NOISE}
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vView);
    bool front = gl_FrontFacing;
    if (!front) n = -n;
    float facing = dot(n, v);
    float heat = vI1.x;
    float dis = vI1.y;
    float seed = vI1.z;
    // Erosion noise (fixed to the puff, so holes grow instead of crawling)
    float dn = fxNoise(vP * 2.4 + seed * 11.0) * 0.62 + fxNoise(vP * 5.8 - seed * 5.0) * 0.38;
    float th = dis * 1.08 - 0.03;
    if (dn < th) discard;
    float lit = dot(n, uSun) * 0.5 + 0.5;
    // Heat bands are concentric: hottest where the billow faces the viewer, cooling to
    // the rim (the classic hand-drawn fireball), nudged by the sun so tops glow brighter
    float val = heat + (facing - 0.55) * 0.6 + (lit - 0.5) * 0.28 + (dn - 0.5) * 0.06 - (front ? 0.0 : 0.3);
    vec3 col;
    bool fire = val > 0.43;
    // Only the core is HDR (it blooms); the other bands stay near 1 so tone mapping
    // keeps them saturated instead of washing them pink
    if (val > 0.98) col = vec3(3.4, 3.0, 1.9);        // white-yellow core
    else if (val > 0.78) col = vec3(1.55, 1.05, 0.16); // yellow
    else if (val > 0.56) col = vec3(1.25, 0.36, 0.04); // orange
    else if (fire) col = vec3(0.5, 0.055, 0.035);     // deep red
    else {
      // Smoke: three hard toon tones of the tint, cool purple in the shadow
      float l = lit + (facing - 0.5) * 0.25 + (dn - 0.5) * 0.08 - (front ? 0.0 : 0.35);
      vec3 tint = vI2.rgb;
      col = l > 0.66 ? tint : l > 0.42 ? tint * 0.62 : tint * vec3(0.34, 0.3, 0.46);
    }
    // Ink: silhouette band (dark red on fire, ink on smoke); smoke also inks its eroding edge
    vec3 ink = fire ? vec3(0.32, 0.03, 0.02) : uInk;
    float inkAmt = vI2.w;
    if (front && inkAmt > 0.0 && (facing < 0.36 * inkAmt || (!fire && inkAmt > 0.95 && dis > 0.001 && dn < th + 0.025))) col = ink;
    gl_FragColor = vec4(col, 1.0);
    ${FRAG_END}
  }
`;

function sphereGeometry(detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return mergeVertices(g, 1e-4);
}

export class PuffBatch extends InstBatch {
  readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, detail: number) {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSun: { value: SUN.clone() }, uInk: { value: new THREE.Vector3(INK.r, INK.g, INK.b) } },
      vertexShader: PUFF_VERT,
      fragmentShader: PUFF_FRAG,
      side: THREE.DoubleSide,
    });
    super(capacity, sphereGeometry(detail), [4, 4, 4], [material], 2);
    this.material = material;
  }

  push(x: number, y: number, z: number, radius: number, heat: number, dissolve: number, seed: number, squash: number, tr: number, tg: number, tb: number, ink: number): void {
    const n = this.slot();
    if (n < 0) return;
    this.put(0, n, x, y, z, radius);
    this.put(1, n, heat, dissolve, seed, squash);
    this.put(2, n, tr, tg, tb, ink);
  }
}

// ---------------------------------------------------------------------------------
// Debris chunks

const CHUNK_COMMON = /* glsl */ `
  attribute vec4 i0; // pos.xyz, scale
  attribute vec4 i1; // rotation axis.xyz, angle
  attribute vec4 i2; // rgb, heat
  vec3 rotAxis(vec3 v, vec3 k, float a) {
    float c = cos(a), s = sin(a);
    return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
  }
  const vec3 STRETCH = vec3(1.0, 0.62, 0.82);
`;

const CHUNK_VERT = /* glsl */ `
  ${CHUNK_COMMON}
  varying vec3 vN;
  varying vec4 vC;
  void main() {
    vec3 k = normalize(i1.xyz + vec3(1e-4));
    vec3 p = rotAxis(position * STRETCH, k, i1.w);
    vN = rotAxis(normalize(normal / STRETCH), k, i1.w);
    vC = i2;
    gl_Position = projectionMatrix * viewMatrix * vec4(i0.xyz + p * i0.w, 1.0);
  }
`;

const CHUNK_FRAG = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vN;
  varying vec4 vC;
  void main() {
    float l = dot(normalize(vN), uSun) * 0.5 + 0.5;
    vec3 col = l > 0.66 ? vC.rgb : l > 0.42 ? vC.rgb * 0.62 : vC.rgb * vec3(0.34, 0.31, 0.44);
    col += vec3(3.4, 1.2, 0.25) * vC.a;
    gl_FragColor = vec4(col, 1.0);
    ${FRAG_END}
  }
`;

const CHUNK_HULL_VERT = /* glsl */ `
  ${CHUNK_COMMON}
  void main() {
    vec3 k = normalize(i1.xyz + vec3(1e-4));
    // Radial push (the rock is convex around its centre): no cracks at the facets
    vec3 dir = normalize(position);
    vec3 p = rotAxis(position * STRETCH + dir * 0.16, k, i1.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(i0.xyz + p * i0.w, 1.0);
  }
`;

const CHUNK_HULL_FRAG = /* glsl */ `
  uniform vec3 uInk;
  void main() {
    gl_FragColor = vec4(uInk, 1.0);
    ${FRAG_END}
  }
`;

export class ChunkBatch extends InstBatch {
  constructor(capacity: number) {
    const base = new THREE.IcosahedronGeometry(1, 0); // non-indexed: flat facets
    base.computeVertexNormals();
    const body = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN.clone() } },
      vertexShader: CHUNK_VERT,
      fragmentShader: CHUNK_FRAG,
    });
    const hull = new THREE.ShaderMaterial({
      uniforms: { uInk: { value: new THREE.Vector3(INK.r, INK.g, INK.b) } },
      vertexShader: CHUNK_HULL_VERT,
      fragmentShader: CHUNK_HULL_FRAG,
      side: THREE.BackSide,
    });
    super(capacity, base, [4, 4, 4], [body, hull], 2);
  }

  push(x: number, y: number, z: number, scale: number, ax: number, ay: number, az: number, angle: number, r: number, g: number, b: number, heat: number): void {
    const n = this.slot();
    if (n < 0) return;
    this.put(0, n, x, y, z, scale);
    this.put(1, n, ax, ay, az, angle);
    this.put(2, n, r, g, b, heat);
  }
}

// ---------------------------------------------------------------------------------
// Shockwave rings

const RING_VERT = /* glsl */ `
  attribute vec4 i0; // centre.xyz, radius
  attribute vec4 i1; // normal.xyz, band thickness (fraction of radius)
  attribute vec4 i2; // rgb, alpha
  attribute vec4 i3; // billboard (0/1), white-core fraction, unused, unused
  varying vec2 vQ;
  varying vec4 vC;
  varying vec2 vB;
  void main() {
    vec3 t, b, n;
    if (i3.x > 0.5) {
      t = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      b = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      n = vec3(0.0);
    } else {
      n = normalize(i1.xyz);
      vec3 ref = abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      t = normalize(cross(ref, n));
      b = cross(n, t);
    }
    vec3 world = i0.xyz + n * 0.03 + (t * position.x + b * position.y) * 2.0 * i0.w;
    vQ = position.xy * 2.0;
    vC = i2;
    vB = vec2(i1.w, i3.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const RING_FRAG = /* glsl */ `
  varying vec2 vQ;
  varying vec4 vC;
  varying vec2 vB;
  void main() {
    float d = length(vQ);
    float th = max(vB.x, 0.005);
    float inner = 1.0 - th;
    float aa = fwidth(d) * 1.5;
    float band = smoothstep(inner - aa, inner, d) * (1.0 - smoothstep(1.0 - aa, 1.0, d));
    if (band < 0.01) discard;
    float x = (d - inner) / th; // 0 inner edge .. 1 outer edge
    vec3 col = x < vB.y ? vec3(2.6, 2.4, 1.9) : vC.rgb;
    gl_FragColor = vec4(col, band * vC.a);
    ${FRAG_END}
  }
`;

export class RingBatch extends InstBatch {
  constructor(capacity: number) {
    const material = new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    super(capacity, new THREE.PlaneGeometry(1, 1), [4, 4, 4, 4], [material], 5);
  }

  push(x: number, y: number, z: number, radius: number, nx: number, ny: number, nz: number, thickness: number, r: number, g: number, b: number, alpha: number, billboard: boolean, core: number): void {
    const n = this.slot();
    if (n < 0) return;
    this.put(0, n, x, y, z, radius);
    this.put(1, n, nx, ny, nz, thickness);
    this.put(2, n, r, g, b, alpha);
    this.put(3, n, billboard ? 1 : 0, core, 0, 0);
  }
}

// ---------------------------------------------------------------------------------
// Simulation

interface Puff {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; delay: number; life: number;
  r0: number; r1: number; grow: number; shrink: number;
  heat0: number; coolPow: number;
  disStart: number;
  squash: number; seed: number;
  drag: number; rise: number; floorY: number;
  tr: number; tg: number; tb: number; ink: number;
}

interface Chunk {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  ax: number; ay: number; az: number; angle: number; spin: number;
  age: number; life: number; scale: number;
  heat: number; floorY: number; smokeAcc: number; smoky: boolean;
}

interface Ring {
  x: number; y: number; z: number;
  nx: number; ny: number; nz: number;
  age: number; delay: number; life: number;
  r0: number; r1: number; th0: number; th1: number;
  r: number; g: number; b: number; a0: number;
  billboard: boolean; core: number;
}

const rand = Math.random;
const rr = (a: number, b: number): number => a + (b - a) * rand();
const NO_FLOOR = -1e9;

export interface PuffOptions {
  delay: number; life: number;
  r0: number; r1: number; grow: number; shrink: number;
  heat: number; coolPow: number; disStart: number;
  squash: number; drag: number; rise: number; floorY: number;
  tint: readonly [number, number, number]; ink: number;
}

const SMOKE_DARK = [0.27, 0.23, 0.29] as const;
const SMOKE_DUST = [0.6, 0.5, 0.43] as const;
const SMOKE_TRAIL = [0.9, 0.88, 0.86] as const;

/** One reusable options record, so spawning allocates nothing. */
const PO: PuffOptions = {
  delay: 0, life: 1, r0: 0, r1: 1, grow: 0.25, shrink: 0.75, heat: 0, coolPow: 1.4, disStart: 0.5,
  squash: 1, drag: 2, rise: 0, floorY: -1e9, tint: SMOKE_DARK, ink: 1,
};

/** Fill the shared options record; extra fields (delay, floorY, tint, ...) can be set on the result. */
export function puffOpts(life: number, r0: number, r1: number, grow: number, shrink: number, heat: number, coolPow: number, disStart: number, drag: number, rise: number): PuffOptions {
  PO.delay = 0; PO.life = life; PO.r0 = r0; PO.r1 = r1; PO.grow = grow; PO.shrink = shrink;
  PO.heat = heat; PO.coolPow = coolPow; PO.disStart = disStart; PO.drag = drag; PO.rise = rise;
  PO.squash = 1; PO.floorY = -1e9; PO.tint = SMOKE_DARK; PO.ink = 1;
  return PO;
}

export class ToonFx {
  readonly puffBatch = new PuffBatch(TOON_FX_LIMITS.puffs, 3);
  readonly trailBatch = new PuffBatch(TOON_FX_LIMITS.trailPuffs, 1);
  readonly chunkBatch = new ChunkBatch(TOON_FX_LIMITS.chunks);
  readonly ringBatch = new RingBatch(TOON_FX_LIMITS.rings);
  private readonly puffs: Pool<Puff>;
  private readonly trail: Pool<Puff>;
  private readonly chunks: Pool<Chunk>;
  private readonly rings: Pool<Ring>;

  constructor(group: THREE.Object3D) {
    const puff = (): Puff => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, delay: 0, life: 1, r0: 0, r1: 1, grow: 0.2, shrink: 0.8,
      heat0: 0, coolPow: 1, disStart: 0.5, squash: 1, seed: 0, drag: 0, rise: 0, floorY: NO_FLOOR, tr: 1, tg: 1, tb: 1, ink: 1,
    });
    this.puffs = new Pool(TOON_FX_LIMITS.puffs, puff);
    this.trail = new Pool(TOON_FX_LIMITS.trailPuffs, puff);
    this.chunks = new Pool(TOON_FX_LIMITS.chunks, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 1, az: 0, angle: 0, spin: 0, age: 0, life: 1, scale: 0.1, heat: 0, floorY: NO_FLOOR, smokeAcc: 0, smoky: false,
    }));
    this.rings = new Pool(TOON_FX_LIMITS.rings, () => ({
      x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, age: 0, delay: 0, life: 1, r0: 0, r1: 1, th0: 0.3, th1: 0.05, r: 1, g: 1, b: 1, a0: 1, billboard: false, core: 0.4,
    }));
    for (const b of this.batches) for (const m of b.meshes) group.add(m);
  }

  get batches(): InstBatch[] {
    return [this.puffBatch, this.trailBatch, this.chunkBatch, this.ringBatch];
  }

  // ------------------------------------------------------------------ spawning

  /** A cel-shaded puff. `small` puffs go to the cheap low-poly batch (trails, debris smoke). */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: PuffOptions, small = false): boolean {
    const p = (small ? this.trail : this.puffs).acquire();
    if (!p) return false;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0; p.delay = o.delay; p.life = o.life;
    p.r0 = o.r0; p.r1 = o.r1; p.grow = o.grow; p.shrink = o.shrink;
    p.heat0 = o.heat; p.coolPow = o.coolPow; p.disStart = o.disStart;
    p.squash = o.squash; p.seed = rand() * 10; p.drag = o.drag; p.rise = o.rise;
    p.floorY = o.floorY;
    const t = o.tint;
    p.tr = t[0]; p.tg = t[1]; p.tb = t[2]; p.ink = o.ink;
    return true;
  }

  /** Rocket exhaust smoke: starts orange-hot, cools to pale toon smoke and erodes away. */
  trailPuff(x: number, y: number, z: number, scale = 1): void {
    const o = puffOpts(rr(0.75, 1.05), 0.1 * scale, rr(0.3, 0.42) * scale, 0.3, 0.7, 0.62, 7, 0.3, 2.5, 0.6);
    o.tint = SMOKE_TRAIL; o.ink = 0.8;
    this.puff(x + rr(-0.04, 0.04), y + rr(-0.04, 0.04), z + rr(-0.04, 0.04), rr(-0.35, 0.35), rr(0.1, 0.6), rr(-0.35, 0.35), o, true);
  }

  private ring(x: number, y: number, z: number, nx: number, ny: number, nz: number, delay: number, life: number, r0: number, r1: number, th0: number, th1: number, col: readonly [number, number, number], a0: number, billboard: boolean, core: number): void {
    const g = this.rings.acquire();
    if (!g) return;
    g.x = x; g.y = y; g.z = z; g.nx = nx; g.ny = ny; g.nz = nz;
    g.age = 0; g.delay = delay; g.life = life; g.r0 = r0; g.r1 = r1; g.th0 = th0; g.th1 = th1;
    g.r = col[0]; g.g = col[1]; g.b = col[2]; g.a0 = a0; g.billboard = billboard; g.core = core;
  }

  /**
   * The 3D part of a big explosion at (x, y, z) on a surface with normal n.
   * size 1 = rocket blast (fireball ~4 m across, smoke column ~6 m).
   */
  explosion(x: number, y: number, z: number, nx: number, ny: number, nz: number, onSurface: boolean, size = 1): void {
    const s = size;
    // Fireball centre sits off the surface so the billows are not buried in it
    const cx = x + nx * 0.8 * s, cy = y + ny * 0.8 * s, cz = z + nz * 0.8 * s;
    const floor = onSurface && ny > 0.7 ? y : NO_FLOOR;

    // Hot core: one big bright puff that pops and fades first
    const core = puffOpts(0.34, 0.6 * s, 1.8 * s, 0.25, 0.3, 1.35, 1.6, 0.8, 2, 0);
    core.squash = 0.92;
    this.puff(cx, cy, cz, 0, 1.2, 0, core);

    // Fireball billows: burst out over the surface hemisphere, slow, rise, cool, erode
    for (let i = 0; i < 10; i++) {
      const [dx, dy, dz] = hemi(nx, ny, nz, -0.15);
      const sp = rr(5, 9.5) * s;
      const o = puffOpts(rr(0.8, 1.1), 0.35 * s, rr(1.05, 1.6) * s, 0.17, 0.72, rr(1.12, 1.25), 1.9, 0.58, 5.5, 2.4);
      o.delay = rr(0, 0.035); o.floorY = floor;
      this.puff(cx + dx * 0.3 * s, cy + dy * 0.3 * s, cz + dz * 0.3 * s, dx * sp, dy * sp + 1.5, dz * sp, o);
    }

    // Dark smoke billows that roll up through the fire and hang a moment
    for (let i = 0; i < 9; i++) {
      const [dx, dy, dz] = hemi(nx, ny, nz, 0.1);
      const d = rr(0.4, 1.4) * s;
      const sp = rr(1.4, 3.2) * s;
      const o = puffOpts(rr(1.7, 2.5), 0.55 * s, rr(1.4, 2.2) * s, 0.33, 0.7, rr(0.62, 0.72), 4.5, 0.4, 1.9, 1.1);
      o.delay = rr(0.08, 0.24); o.floorY = floor;
      this.puff(cx + dx * d, cy + dy * d + 0.3 * s, cz + dz * d, dx * sp, dy * sp + 1.6, dz * sp, o);
    }

    // Ground: dust rolls outward in a ring, plus the flat shockwave decal
    if (floor > NO_FLOOR) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + rr(-0.2, 0.2);
        const c = Math.cos(a), sn = Math.sin(a);
        const sp = rr(7, 10.5) * s;
        const o = puffOpts(rr(0.95, 1.35), 0.25 * s, rr(0.65, 1.05) * s, 0.3, 0.6, 0, 1, 0.3, 3.2, 0.4);
        o.delay = rr(0.02, 0.07); o.floorY = floor; o.tint = SMOKE_DUST; o.squash = 0.8; o.ink = 0.85;
        this.puff(x + c * 0.8 * s, y + 0.25 * s, z + sn * 0.8 * s, c * sp, rr(0.3, 1.2), sn * sp, o);
      }
    }
    if (onSurface) {
      this.ring(x, y, z, nx, ny, nz, 0.0, 0.4, 0.5 * s, 6.8 * s, 0.22, 0.035, [1.7, 0.62, 0.12], 0.85, false, 0.22);
    }
    // Air shockwaves: a fast white one and a slower orange echo
    this.ring(cx, cy, cz, 0, 0, 0, 0.0, 0.18, 0.9 * s, 7.5 * s, 0.12, 0.03, [2.2, 1.8, 1.1], 0.6, true, 0.45);
    this.ring(cx, cy, cz, 0, 0, 0, 0.05, 0.28, 0.8 * s, 5.5 * s, 0.2, 0.04, [3.6, 1.2, 0.25], 0.55, true, 0.25);

    // Debris chunks: glowing hot, tumble out, fall, bounce, cool; half trail smoke
    for (let i = 0; i < 14; i++) {
      const c = this.chunks.acquire();
      if (!c) break;
      const [dx, dy, dz] = hemi(nx, ny, nz, 0.15);
      const sp = rr(7, 17) * s;
      c.x = x + nx * 0.3; c.y = y + ny * 0.3; c.z = z + nz * 0.3;
      c.vx = dx * sp; c.vy = dy * sp + rr(3, 7); c.vz = dz * sp;
      const ax = rr(-1, 1), ay = rr(-1, 1), az = rr(-1, 1);
      const al = Math.hypot(ax, ay, az) || 1;
      c.ax = ax / al; c.ay = ay / al; c.az = az / al; c.angle = rand() * 6.28; c.spin = rr(6, 16);
      c.age = 0; c.life = rr(1.3, 2.2); c.scale = rr(0.07, 0.2) * s; c.heat = rr(0.5, 1);
      c.floorY = onSurface && ny > 0.7 ? y : 0; c.smokeAcc = 0; c.smoky = i % 2 === 0;
    }
  }

  // ------------------------------------------------------------------ frame

  begin(time: number): void {
    this.puffBatch.material.uniforms.uTime.value = time;
    this.trailBatch.material.uniforms.uTime.value = time;
    for (const b of this.batches) b.begin();
  }

  update(dt: number): void {
    this.stepPuffs(this.puffs, this.puffBatch, dt);
    this.stepPuffs(this.trail, this.trailBatch, dt);

    const C = this.chunks;
    for (let i = C.activeCount - 1; i >= 0; i--) {
      const c = C.items[i];
      c.age += dt;
      if (c.age >= c.life) { C.releaseAt(i); continue; }
      const k = Math.exp(-0.6 * dt);
      c.vx *= k; c.vz *= k; c.vy = c.vy * k - 22 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < c.floorY + c.scale * 0.6) {
        c.y = c.floorY + c.scale * 0.6;
        if (c.vy < 0) c.vy = -c.vy * 0.32;
        c.vx *= 0.6; c.vz *= 0.6; c.spin *= 0.6;
      }
      c.angle += c.spin * dt;
      c.heat = Math.max(0, c.heat - dt * 1.6);
      if (c.smoky && c.age < 0.7) {
        c.smokeAcc += dt;
        if (c.smokeAcc > 0.06) {
          c.smokeAcc = 0;
          const o = puffOpts(rr(0.45, 0.65), 0.08, rr(0.2, 0.3), 0.25, 0.75, 0.75, 7, 0.25, 2, 0.5);
          o.ink = 0.8;
          this.puff(c.x, c.y, c.z, 0, 0.4, 0, o, true);
        }
      }
      const t = c.age / c.life;
      const sc = c.scale * (t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1);
      this.chunkBatch.push(c.x, c.y, c.z, sc, c.ax, c.ay, c.az, c.angle, 0.17, 0.15, 0.18, c.heat);
    }

    const R = this.rings;
    for (let i = R.activeCount - 1; i >= 0; i--) {
      const g = R.items[i];
      g.age += dt;
      const a = g.age - g.delay;
      if (a < 0) continue;
      if (a >= g.life) { R.releaseAt(i); continue; }
      const t = a / g.life;
      const e = 1 - Math.pow(1 - t, 3);
      const radius = g.r0 + (g.r1 - g.r0) * e;
      const th = g.th0 + (g.th1 - g.th0) * t;
      const alpha = g.a0 * (1 - t * t);
      this.ringBatch.push(g.x, g.y, g.z, radius, g.nx, g.ny, g.nz, th, g.r, g.g, g.b, alpha, g.billboard, g.core);
    }
  }

  private stepPuffs(P: Pool<Puff>, batch: PuffBatch, dt: number): void {
    for (let i = P.activeCount - 1; i >= 0; i--) {
      const p = P.items[i];
      p.age += dt;
      const a = p.age - p.delay;
      if (a < 0) continue;
      if (a >= p.life) { P.releaseAt(i); continue; }
      const t = a / p.life;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.rise * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const g = Math.min(1, t / p.grow);
      let r = p.r0 + (p.r1 - p.r0) * (1 - (1 - g) * (1 - g) * (1 - g));
      if (t > p.shrink) r *= 1 - 0.55 * ((t - p.shrink) / (1 - p.shrink));
      if (p.y < p.floorY + r * 0.45) { p.y = p.floorY + r * 0.45; if (p.vy < 0) p.vy = 0; }
      const heat = p.heat0 * Math.pow(1 - t, p.coolPow);
      const dis = t < p.disStart ? 0 : Math.pow((t - p.disStart) / (1 - p.disStart), 1.15);
      batch.push(p.x, p.y, p.z, r, heat, dis, p.seed, p.squash, p.tr, p.tg, p.tb, p.ink);
    }
  }

  end(): void {
    for (const b of this.batches) b.end();
  }

  prewarm(): void {
    for (const b of this.batches) b.prewarm();
  }

  reset(): void {
    this.puffs.clear();
    this.trail.clear();
    this.chunks.clear();
    this.rings.clear();
  }

  get stats(): { puffs: number; trailPuffs: number; chunks: number; rings: number } {
    return { puffs: this.puffs.activeCount, trailPuffs: this.trail.activeCount, chunks: this.chunks.activeCount, rings: this.rings.activeCount };
  }
}

const H: [number, number, number] = [0, 0, 0];
/** Random unit direction in the hemisphere around n (minDot < 0 lets some skim the surface). */
function hemi(nx: number, ny: number, nz: number, minDot: number): [number, number, number] {
  for (let tries = 0; tries < 12; tries++) {
    const x = rr(-1, 1), y = rr(-1, 1), z = rr(-1, 1);
    const l = Math.hypot(x, y, z);
    if (l < 0.05 || l > 1) continue;
    const ux = x / l, uy = y / l, uz = z / l;
    if (ux * nx + uy * ny + uz * nz >= minDot) { H[0] = ux; H[1] = uy; H[2] = uz; return H; }
  }
  H[0] = nx; H[1] = ny; H[2] = nz;
  return H;
}
