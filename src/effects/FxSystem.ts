/**
 * FxSystem - pooled shot / impact / explosion effects for the toon + bloom look.
 *
 * Everything is allocated once in the constructor: three instanced batches (streaks,
 * additive blobs, smoke blobs) plus a decal batch, a fixed particle pool, a decal ring
 * buffer, one PointLight and a handful of glossy acid-drop meshes. Per shot nothing is
 * created and nothing is disposed.
 *
 * Colours are HDR (components > 1) on purpose: the scene renders into a float target and
 * UnrealBloomPass picks the bright cores up.
 */
import * as THREE from 'three';
import { Pool, RingBuffer } from './Pool';
import { Cell, createFxAtlas } from './FxTextures';
import { BlobBatch, DecalBatch, StreakBatch } from './FxBatches';
import { ToonFx } from './ToonFx';
import { applyToonStyle } from '../rendering/ToonStyle';

export const FX_LIMITS = {
  particles: 512,
  decals: 64,
  streaks: 256,
  blobs: 512,
  smoke: 96,
  acidDrops: 24,
  rockets: 8,
} as const;

/** Range of the shared FX point light for muzzle flashes / small blasts and for rocket blasts. */
const LIGHT_RANGE = 12;
const BLAST_LIGHT_RANGE = 26;

const enum Kind {
  Spark = 0, // stretched streak along its velocity
  Glow = 1, // additive billboard
  Smoke = 2, // alpha-blended billboard
}

interface Particle {
  kind: Kind;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number;
  size0: number; size1: number;
  r0: number; g0: number; b0: number;
  r1: number; g1: number; b1: number;
  alpha: number;
  cell: number;
  rot: number; rotV: number;
  drag: number; grav: number;
  stretch: number; // sparks: streak length = speed * stretch
  rise: number; // smoke: extra upward acceleration
}

interface Decal {
  live: boolean;
  x: number; y: number; z: number;
  nx: number; ny: number; nz: number;
  rot: number; size: number;
  age: number; hold: number; fade: number;
  cell: number;
  tr: number; tg: number; tb: number;
  heat: number; heatDecay: number;
  alpha: number;
}

/** What an impact looks like. Colours are HDR linear RGB. */
export interface ImpactStyle {
  spark: [number, number, number];
  flash: [number, number, number];
  sparks: number;
  speed: number;
  gravity: number;
  drops: boolean; // splat droplets instead of streak sparks (acid)
  smoke: number; // 0..1 dust alpha
  ring: boolean;
  scale: number;
  decalCell: number;
  decalSize: number;
  heat: [number, number, number] | null;
  decalHold: number;
}

export const IMPACT = {
  bullet: { spark: [3.2, 1.7, 0.5], flash: [3, 2.2, 1.1], sparks: 9, speed: 9, gravity: 16, drops: false, smoke: 0.22, ring: false, scale: 1, decalCell: Cell.Hole, decalSize: 0.26, heat: null, decalHold: 14 },
  bulletMg: { spark: [3.2, 1.5, 0.4], flash: [3, 2, 0.9], sparks: 6, speed: 8, gravity: 16, drops: false, smoke: 0.18, ring: false, scale: 0.8, decalCell: Cell.Hole, decalSize: 0.2, heat: null, decalHold: 12 },
  laser: { spark: [3, 0.25, 0.2], flash: [3.2, 0.5, 0.4], sparks: 10, speed: 7, gravity: 2, drops: false, smoke: 0, ring: true, scale: 1, decalCell: Cell.Scorch, decalSize: 0.5, heat: [3, 0.35, 0.15], decalHold: 12 },
  plasma: { spark: [0.5, 2.6, 3.2], flash: [1, 3.2, 3.6], sparks: 22, speed: 11, gravity: 0, drops: false, smoke: 0, ring: true, scale: 1.5, decalCell: Cell.Scorch, decalSize: 1.1, heat: [0.4, 2.2, 3], decalHold: 14 },
  flesh: { spark: [3, 2, 0.8], flash: [3, 2.4, 1.4], sparks: 5, speed: 6, gravity: 10, drops: false, smoke: 0, ring: false, scale: 0.8, decalCell: -1, decalSize: 0, heat: null, decalHold: 0 },
} satisfies Record<string, ImpactStyle>;

const TMP_COLOR = new THREE.Color();
const rand = Math.random;
const rr = (a: number, b: number): number => a + (b - a) * rand();

export class FxSystem {
  readonly group = new THREE.Group();
  private readonly atlas = createFxAtlas();
  readonly streaks: StreakBatch;
  readonly blobs: BlobBatch;
  readonly smoke: BlobBatch;
  readonly decalBatch: DecalBatch;
  private readonly particles: Pool<Particle>;
  private readonly decals: RingBuffer<Decal>;
  private readonly light: THREE.PointLight;
  private lightPeak = 0;
  private lightLife = 0;
  private lightAge = 0;
  time = 0;

  // Camera basis for screen-stable highlights
  readonly camRight = new THREE.Vector3(1, 0, 0);
  readonly camUp = new THREE.Vector3(0, 1, 0);
  readonly camFwd = new THREE.Vector3(0, 0, -1);

  // Glossy acid drops (shared geometry/material, fixed pool)
  private readonly drops: Pool<AcidDrop>;
  private readonly dropGeometry = makeDropGeometry();
  private readonly dropMaterial = new THREE.MeshStandardMaterial({
    color: 0x3dff2a,
    emissive: 0x16c010,
    emissiveIntensity: 1.1,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.96,
  });
  private readonly highlightGeometry = new THREE.SphereGeometry(0.035, 8, 6);
  private readonly highlightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  /** Cel-shaded 3D puffs, debris and shock rings (rocket smoke and blasts). */
  readonly toon: ToonFx;
  /** Pooled rocket meshes (toon materials + ink hulls, built once). */
  private readonly rockets: Pool<THREE.Object3D>;

  constructor(scene: THREE.Object3D, private readonly camera: THREE.PerspectiveCamera) {
    this.streaks = new StreakBatch(FX_LIMITS.streaks, this.atlas);
    this.blobs = new BlobBatch(FX_LIMITS.blobs, this.atlas, true, 5);
    this.smoke = new BlobBatch(FX_LIMITS.smoke, this.atlas, false, 3);
    this.decalBatch = new DecalBatch(FX_LIMITS.decals, this.atlas);
    this.group.name = 'fx';
    this.group.add(this.decalBatch.mesh, this.smoke.mesh, this.blobs.mesh, this.streaks.mesh);

    this.particles = new Pool(FX_LIMITS.particles, () => ({
      kind: Kind.Glow, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size0: 1, size1: 1,
      r0: 1, g0: 1, b0: 1, r1: 1, g1: 1, b1: 1, alpha: 1, cell: 0, rot: 0, rotV: 0, drag: 0, grav: 0, stretch: 0.03, rise: 0,
    }));
    this.decals = new RingBuffer(FX_LIMITS.decals, () => ({
      live: false, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, rot: 0, size: 1, age: 0, hold: 10, fade: 4, cell: 0,
      tr: 0, tg: 0, tb: 0, heat: 0, heatDecay: 2, alpha: 1,
    }));

    // One light for muzzle flashes and explosions. It exists from the start so no
    // material has to recompile the first time somebody fires.
    this.light = new THREE.PointLight(0xffaa55, 0, LIGHT_RANGE, 2);
    this.group.add(this.light);

    this.toon = new ToonFx(this.group);
    const rocketParts = makeRocketParts();
    this.rockets = new Pool(FX_LIMITS.rockets, () => {
      const root = new THREE.Group();
      for (const [geo, mat] of rocketParts) {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = false;
        m.userData.noShadow = true;
        root.add(m);
      }
      applyToonStyle(root);
      root.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
      root.visible = false;
      root.name = 'rocket';
      this.group.add(root);
      return root;
    });

    this.drops = new Pool(FX_LIMITS.acidDrops, () => {
      const body = new THREE.Mesh(this.dropGeometry, this.dropMaterial);
      const hl = new THREE.Mesh(this.highlightGeometry, this.highlightMaterial);
      hl.scale.set(1.5, 1, 1);
      const root = new THREE.Group();
      root.add(body, hl);
      root.visible = false;
      root.renderOrder = 4;
      this.group.add(root);
      return { root, body, hl };
    });

    scene.add(this.group);
  }

  // ------------------------------------------------------------------ frame loop

  /** Start of a frame: reset batches and read the camera basis. */
  begin(dt: number): void {
    this.time += dt;
    (this.streaks.material.uniforms.uTime as THREE.IUniform).value = this.time;
    this.camera.updateMatrixWorld();
    this.camRight.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    this.camUp.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    this.camFwd.setFromMatrixColumn(this.camera.matrixWorld, 2).negate().normalize();
    this.streaks.begin();
    this.blobs.begin();
    this.smoke.begin();
    this.toon.begin(this.time);
  }

  /** End of a frame: advance particles/decals/light, then upload the batches. */
  finish(dt: number): void {
    const P = this.particles;
    for (let i = P.activeCount - 1; i >= 0; i--) {
      const p = P.items[i];
      p.age += dt;
      if (p.age >= p.life) {
        P.releaseAt(i);
        continue;
      }
      const t = p.age / p.life;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.grav * dt + p.rise * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.rotV * dt;
      const ease = 1 - (1 - t) * (1 - t);
      const size = p.size0 + (p.size1 - p.size0) * ease;
      const r = p.r0 + (p.r1 - p.r0) * t, g = p.g0 + (p.g1 - p.g0) * t, b = p.b0 + (p.b1 - p.b0) * t;
      if (p.kind === Kind.Spark) {
        const a = p.alpha * (1 - t);
        this.streaks.push(p.x, p.y, p.z, p.x - p.vx * p.stretch, p.y - p.vy * p.stretch, p.z - p.vz * p.stretch, size, 1.4, r, g, b, a);
      } else if (p.kind === Kind.Glow) {
        this.blobs.push(p.x, p.y, p.z, size, r, g, b, p.alpha * (1 - t) * Math.sqrt(1 - t), p.rot, p.cell);
      } else {
        // Smoke: quick fade-in, long fade-out
        const a = p.alpha * Math.min(1, t * 8) * (1 - t);
        this.smoke.push(p.x, p.y, p.z, size, r, g, b, a, p.rot, p.cell);
      }
    }

    // Decals
    const db = this.decalBatch;
    db.begin();
    for (const d of this.decals.items) {
      if (!d.live) continue;
      d.age += dt;
      if (d.age >= d.hold + d.fade) {
        d.live = false;
        continue;
      }
      const a = d.alpha * (d.age < d.hold ? 1 : 1 - (d.age - d.hold) / d.fade);
      db.push(d.x, d.y, d.z, d.size, d.nx, d.ny, d.nz, d.rot, d.tr, d.tg, d.tb, d.heat * Math.exp(-d.age * d.heatDecay), a, d.cell);
    }
    db.end();

    // Light
    if (this.lightLife > 0) {
      this.lightAge += dt;
      const t = this.lightAge / this.lightLife;
      this.light.intensity = t >= 1 ? 0 : this.lightPeak * (1 - t) * (1 - t);
      if (t >= 1) this.lightLife = 0;
    }

    this.toon.update(dt);
    this.toon.end();
    this.streaks.end();
    this.blobs.end();
    this.smoke.end();
  }

  // ------------------------------------------------------------------ primitives

  private emit(
    kind: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number,
    c0: [number, number, number], c1: [number, number, number], alpha: number,
    cell: number, drag = 0, grav = 0, stretch = 0.03
  ): Particle | null {
    const p = this.particles.acquire();
    if (!p) return null;
    p.kind = kind; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0; p.life = life; p.size0 = size0; p.size1 = size1;
    p.r0 = c0[0]; p.g0 = c0[1]; p.b0 = c0[2]; p.r1 = c1[0]; p.g1 = c1[1]; p.b1 = c1[2];
    p.alpha = alpha; p.cell = cell; p.rot = rand() * Math.PI * 2; p.rotV = 0;
    p.drag = drag; p.grav = grav; p.stretch = stretch; p.rise = 0;
    return p;
  }

  private addDecal(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number, cell: number, hold: number, heat: [number, number, number] | null): void {
    const d = this.decals.next();
    d.live = true; d.x = x; d.y = y; d.z = z; d.nx = nx; d.ny = ny; d.nz = nz;
    d.rot = rand() * Math.PI * 2; d.size = size * rr(0.85, 1.15); d.age = 0; d.hold = hold; d.fade = 4;
    d.cell = cell; d.alpha = 0.92;
    d.tr = heat ? heat[0] : 0; d.tg = heat ? heat[1] : 0; d.tb = heat ? heat[2] : 0;
    d.heat = heat ? 1 : 0; d.heatDecay = 1.6;
  }

  flashLight(x: number, y: number, z: number, color: number, peak: number, life: number, range = LIGHT_RANGE): void {
    // A bigger flash already running wins over a muzzle flash
    if (this.lightLife > 0 && this.light.intensity > peak * 1.5) return;
    this.light.distance = range; // a uniform: changing it compiles nothing
    this.light.position.set(x, y, z);
    this.light.color.setHex(color);
    this.lightPeak = peak;
    this.lightLife = life;
    this.lightAge = 0;
    this.light.intensity = peak;
  }

  /** Linear RGB of an sRGB hex colour, scaled (HDR). */
  rgb(hex: number, scale = 1, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
    TMP_COLOR.setHex(hex);
    out[0] = TMP_COLOR.r * scale; out[1] = TMP_COLOR.g * scale; out[2] = TMP_COLOR.b * scale;
    return out;
  }

  // ------------------------------------------------------------------ recipes

  /** Muzzle flash: textured additive star + core, forward sparks, smoke, light. */
  muzzleFlash(x: number, y: number, z: number, style: 'bullet' | 'machinegun' | 'laser' | 'laserCharged' | 'launcher'): void {
    const f = this.camFwd;
    const warm: [number, number, number] = style === 'launcher' ? [3.4, 1.5, 0.45] : [3.2, 2.1, 0.9];
    const laser = style === 'laser' || style === 'laserCharged';
    const col: [number, number, number] = style === 'laser' ? [3.2, 0.35, 0.25] : style === 'laserCharged' ? [0.6, 2.6, 3.4] : warm;
    const s = style === 'laserCharged' ? 0.5 : style === 'launcher' ? 0.46 : style === 'machinegun' ? 0.3 : 0.38;
    // Push the flash slightly ahead of the barrel so the gun does not cover its back half
    const ox = x + f.x * 0.06, oy = y + f.y * 0.06, oz = z + f.z * 0.06;
    const rot = rand() * Math.PI * 2;
    const life = 0.055;

    const star = this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, life, s * 1.15, s * 0.9, col, col, 1, Cell.Star, 0, 0);
    if (star) star.rot = rot;
    const q = this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, life * 0.8, s * 0.7, s * 0.55, [3.5, 3.2, 2.8], col, 0.9, Cell.Star);
    if (q) q.rot = rot + Math.PI / 4 + rr(-0.2, 0.2);
    this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, life * 1.3, s * 1.1, s * 1.5, col, col, 0.7, Cell.Glow);
    this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, life * 0.7, s * 0.45, s * 0.3, [4, 4, 4], col, 1, Cell.Disc);
    if (laser) {
      this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, 0.1, s * 0.3, s * 0.95, col, col, 0.55, Cell.Ring);
    } else {
      // Forward-flung sparks
      for (let i = 0; i < (style === 'machinegun' ? 2 : 4); i++) {
        const sp = rr(14, 32);
        this.emit(Kind.Spark, ox, oy, oz, f.x * sp + rr(-4, 4), f.y * sp + rr(-4, 4), f.z * sp + rr(-4, 4), rr(0.06, 0.13), 0.012, 0.01, [3, 1.8, 0.6], [2, 0.6, 0.1], 1, 0, 2, 6, 0.025);
      }
      // Smoke wisp that drifts up and slightly forward
      const sm = this.emit(Kind.Smoke, ox + f.x * 0.1, oy + f.y * 0.1, oz + f.z * 0.1, f.x * 0.8 + rr(-0.15, 0.15), 0.35 + rand() * 0.25, f.z * 0.8 + rr(-0.15, 0.15), rr(0.5, 0.8), 0.07, 0.3, [0.55, 0.55, 0.58], [0.4, 0.4, 0.43], style === 'machinegun' ? 0.14 : 0.22, Cell.Smoke, 1.5, 0);
      if (sm) sm.rotV = rr(-1, 1);
    }

    const lc = laser ? (style === 'laser' ? 0xff3322 : 0x33ccff) : 0xffa040;
    this.flashLight(ox, oy, oz, lc, style === 'laserCharged' ? 12 : style === 'machinegun' ? 6 : 9, 0.07);
  }

  /** Spark burst + flash + (optional) hole/scorch decal on a surface. */
  impact(x: number, y: number, z: number, nx: number, ny: number, nz: number, style: ImpactStyle, decal = true): void {
    const sc = style.scale;
    const fx = x + nx * 0.03, fy = y + ny * 0.03, fz = z + nz * 0.03;
    // Hot flash
    this.emit(Kind.Glow, fx, fy, fz, 0, 0, 0, 0.09, 0.5 * sc, 0.9 * sc, style.flash, style.flash, 1, Cell.Glow);
    const star = this.emit(Kind.Glow, fx, fy, fz, 0, 0, 0, 0.07, 0.45 * sc, 0.25 * sc, [4, 4, 4], style.flash, 0.9, Cell.Star);
    if (star) star.rotV = rr(-6, 6);
    if (style.ring) this.emit(Kind.Glow, fx, fy, fz, 0, 0, 0, 0.22, 0.12 * sc, 0.9 * sc, style.spark, style.spark, 0.9, Cell.Ring);

    // Sparks: cone around the surface normal plus a random scatter
    for (let i = 0; i < style.sparks; i++) {
      const sp = style.speed * rr(0.4, 1.3);
      const rx = rr(-1, 1), ry = rr(-1, 1), rz = rr(-1, 1);
      const vx = nx * sp * 0.8 + rx * sp * 0.7, vy = ny * sp * 0.8 + ry * sp * 0.7, vz = nz * sp * 0.8 + rz * sp * 0.7;
      if (style.drops) {
        this.emit(Kind.Glow, fx, fy, fz, vx * 0.6, vy * 0.6 + 1.5, vz * 0.6, rr(0.3, 0.6), 0.14 * sc, 0.04, style.spark, style.spark, 0.95, Cell.Disc, 0.6, 9);
      } else {
        this.emit(Kind.Spark, fx, fy, fz, vx, vy, vz, rr(0.2, 0.5), rr(0.02, 0.035) * Math.sqrt(sc), 0.01, style.spark, [style.spark[0] * 0.5, style.spark[1] * 0.25, style.spark[2] * 0.25], 1, 0, 1.2, style.gravity, 0.05);
      }
    }
    if (style.smoke > 0) {
      const sm = this.emit(Kind.Smoke, fx, fy, fz, nx * 0.7, ny * 0.7 + 0.4, nz * 0.7, rr(0.5, 0.9), 0.12 * sc, 0.55 * sc, [0.6, 0.58, 0.55], [0.45, 0.45, 0.47], style.smoke, Cell.Smoke, 1.6, 0);
      if (sm) sm.rotV = rr(-1, 1);
    }
    if (decal && style.decalCell >= 0) {
      this.addDecal(x, y, z, nx, ny, nz, style.decalSize, style.decalCell, style.decalHold, style.heat);
    }
    if (style.ring && sc >= 1) this.flashLight(fx, fy, fz, style.flash[0] > style.flash[2] ? 0xff4433 : 0x33ccff, 6 * sc, 0.1);
  }

  /** Fireball, smoke column, shockwave, embers, scorch. `radius` is the damage radius. */
  explosion(x: number, y: number, z: number, radius: number, nx = 0, ny = 1, nz = 0, onSurface = false): void {
    const k = radius * 0.4;
    const hot: [number, number, number] = [3.4, 2.4, 1.1];
    const mid: [number, number, number] = [2.2, 0.55, 0.08];
    const cool: [number, number, number] = [0.5, 0.08, 0.02];
    // Blast flash (short, so it reads as a pop rather than a wash)
    this.emit(Kind.Glow, x, y, z, 0, 0, 0, 0.12, 1.1 * k, 2.4 * k, [3.4, 2.4, 1.2], hot, 1, Cell.Glow);
    const star = this.emit(Kind.Glow, x, y, z, 0, 0, 0, 0.1, 1.7 * k, 0.9 * k, [4, 3.4, 2.4], hot, 0.8, Cell.Star);
    if (star) star.rotV = rr(-3, 3);
    // Fireball body: alpha-blended lobes keep a saturated orange silhouette instead of washing to white
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2, e = rr(-0.3, 1);
      const dx = Math.cos(a) * Math.sqrt(1 - e * e), dz = Math.sin(a) * Math.sqrt(1 - e * e);
      const sp = rr(1.5, 4) * k;
      const lobe = this.emit(Kind.Smoke, x + dx * 0.2 * k, y + e * 0.2 * k, z + dz * 0.2 * k, dx * sp, e * sp + 1, dz * sp, rr(0.45, 0.8), 0.7 * k, rr(1.5, 2.1) * k, [1.9, 1.15, 0.4], [0.7, 0.12, 0.03], 0.95, Cell.Fire, 2.4, 0);
      if (lobe) lobe.rotV = rr(-2, 2);
    }
    // Hot additive core inside it
    for (let i = 0; i < 3; i++) {
      const c = this.emit(Kind.Glow, x + rr(-0.2, 0.2) * k, y + rr(-0.1, 0.2) * k, z + rr(-0.2, 0.2) * k, 0, 1, 0, rr(0.2, 0.35), 0.5 * k, 1.2 * k, [2.8, 1.7, 0.6], [1.4, 0.4, 0.08], 0.7, Cell.Fire, 1.5, 0);
      if (c) c.rotV = rr(-3, 3);
    }
    // Shockwave ring
    this.emit(Kind.Glow, x, y, z, 0, 0, 0, 0.34, 0.5 * k, 3.2 * k, [2.6, 1.6, 0.7], [1, 0.3, 0.1], 0.6, Cell.Ring);
    // Smoke
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2, sp = rr(0.5, 2.2) * k;
      const sm = this.emit(Kind.Smoke, x, y + 0.3 * k, z, Math.cos(a) * sp, rr(0.8, 2.2) * k, Math.sin(a) * sp, rr(1.1, 1.9), 0.9 * k, rr(2, 3) * k, [0.34, 0.32, 0.32], [0.2, 0.2, 0.22], 0.75, Cell.Smoke, 1.4, 0);
      if (sm) { sm.rotV = rr(-0.6, 0.6); sm.rise = 0.7; }
    }
    // Embers
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, e = rr(-0.2, 1), sp = rr(6, 20);
      const c = Math.sqrt(1 - e * e);
      this.emit(Kind.Spark, x, y, z, Math.cos(a) * c * sp, e * sp + 3, Math.sin(a) * c * sp, rr(0.45, 1), rr(0.02, 0.04), 0.01, [3.4, 1.6, 0.4], [1.2, 0.2, 0.05], 1, 0, 0.6, 14, 0.045);
    }
    if (onSurface) this.addDecal(x - nx * 0.3, y - ny * 0.3, z - nz * 0.3, nx, ny, nz, 1.4 * k + 0.8, Cell.Scorch, 20, [3, 0.7, 0.15]);
    this.flashLight(x, y + 0.5, z, 0xff8a30, 40, 0.35);
  }

  /**
   * Rocket blast, anime style: white flash + star, stepped-tone toon fireball and
   * billowing smoke (ToonFx), crisp shockwave rings, radial speed-line sparks, embers,
   * flying debris, a long-lived scorch and a big short light. Everything is pooled.
   */
  rocketExplosion(x: number, y: number, z: number, nx: number, ny: number, nz: number, onSurface: boolean): void {
    const cx = x + nx * 0.8, cy = y + ny * 0.8, cz = z + nz * 0.8;
    // Flash: a big hot pop for one or two frames, then a lingering warm halo for the bloom
    this.emit(Kind.Glow, cx, cy, cz, 0, 0, 0, 0.07, 4, 7, [3.6, 3.2, 2.4], [3, 1.4, 0.4], 0.85, Cell.Glow);
    const star = this.emit(Kind.Glow, cx, cy, cz, 0, 0, 0, 0.08, 7.5, 4, [4, 3.8, 3.2], [3.6, 2, 0.6], 0.85, Cell.Star);
    if (star) star.rotV = rr(-2, 2);
    this.emit(Kind.Glow, cx, cy, cz, 0, 0, 0, 0.05, 2.4, 3, [5, 5, 5], [4, 3.4, 2], 1, Cell.Disc);
    this.emit(Kind.Glow, cx, cy, cz, 0, 1, 0, 0.4, 4.5, 6, [2, 0.7, 0.15], [0.6, 0.1, 0.02], 0.3, Cell.Glow);

    this.toon.explosion(x, y, z, nx, ny, nz, onSurface, 1);

    // Speed lines: long thin white-hot streaks flung out radially (biased off the surface)
    for (let i = 0; i < 26; i++) {
      let dx = rr(-1, 1), dy = rr(-1, 1), dz = rr(-1, 1);
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      const d = dx * nx + dy * ny + dz * nz;
      if (d < 0) { dx -= 1.6 * d * nx; dy -= 1.6 * d * ny; dz -= 1.6 * d * nz; }
      const sp = rr(38, 62);
      this.emit(Kind.Spark, cx, cy, cz, dx * sp, dy * sp, dz * sp, rr(0.13, 0.24), rr(0.035, 0.06), 0.015, [4, 3.6, 2.4], [3.4, 1.2, 0.25], 1, 0, 4.5, 0, 0.055);
    }
    // Embers: slower, gravity, arcing out and cooling
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2, e = rr(-0.1, 1), sp = rr(5, 16);
      const c = Math.sqrt(1 - e * e);
      this.emit(Kind.Spark, cx, cy, cz, Math.cos(a) * c * sp + nx * 4, e * sp + 3 + ny * 2, Math.sin(a) * c * sp + nz * 4, rr(0.6, 1.3), rr(0.025, 0.045), 0.01, [3.6, 1.8, 0.45], [1.3, 0.25, 0.05], 1, 0, 0.7, 12, 0.04);
    }
    if (onSurface) this.addDecal(x - nx * 0.25, y - ny * 0.25, z - nz * 0.25, nx, ny, nz, 4.4, Cell.Scorch, 26, [3.2, 0.9, 0.2]);
    this.flashLight(cx, cy + 0.4, cz, 0xff9a40, 45, 0.5, BLAST_LIGHT_RANGE);
  }

  /** Rocket launch: big star flash, bright core and a puff of toon smoke at the tube. */
  rocketLaunch(x: number, y: number, z: number): void {
    const f = this.camFwd;
    const ox = x + f.x * 0.1, oy = y + f.y * 0.1, oz = z + f.z * 0.1;
    const rot = rand() * Math.PI * 2;
    const col: [number, number, number] = [3.6, 1.8, 0.5];
    const star = this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, 0.08, 1.2, 0.9, col, col, 1, Cell.Star);
    if (star) star.rot = rot;
    this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, 0.12, 1.3, 2, [3, 1.5, 0.4], [1.5, 0.4, 0.1], 0.8, Cell.Glow);
    this.emit(Kind.Glow, ox, oy, oz, 0, 0, 0, 0.06, 0.55, 0.4, [5, 5, 4.5], col, 1, Cell.Disc);
    for (let i = 0; i < 6; i++) {
      const sp = rr(14, 30);
      this.emit(Kind.Spark, ox, oy, oz, f.x * sp + rr(-5, 5), f.y * sp + rr(-5, 5), f.z * sp + rr(-5, 5), rr(0.08, 0.16), 0.016, 0.01, [3.4, 2, 0.7], [2, 0.6, 0.1], 1, 0, 2, 6, 0.03);
    }
    this.flashLight(ox, oy, oz, 0xffa040, 14, 0.12);
  }

  // ------------------------------------------------------------------ rocket meshes

  acquireRocket(): THREE.Object3D | null {
    const r = this.rockets.acquire();
    if (r) r.visible = true;
    return r;
  }

  releaseRocket(r: THREE.Object3D): void {
    if (this.rockets.release(r)) r.visible = false;
  }

  /** Nose along (dx, dy, dz); `spin` rolls the rocket about its axis. */
  placeRocket(r: THREE.Object3D, x: number, y: number, z: number, dx: number, dy: number, dz: number, spin: number): void {
    r.position.set(x, y, z);
    _dir.set(dx, dy, dz).normalize();
    r.quaternion.setFromUnitVectors(_up, _dir);
    _q.setFromAxisAngle(_up, spin);
    r.quaternion.multiply(_q);
  }

  /** Soft glowing puff for orb trails (laser orb, rockets, enemy shots). */
  trailGlow(x: number, y: number, z: number, size: number, color: [number, number, number], life: number, alpha: number, jitter = 0.4): void {
    this.emit(Kind.Glow, x + rr(-0.05, 0.05), y + rr(-0.05, 0.05), z + rr(-0.05, 0.05), rr(-jitter, jitter), rr(-jitter, jitter), rr(-jitter, jitter), life, size, size * 0.15, color, color, alpha, Cell.Glow, 2.5, 0);
  }

  trailSpark(x: number, y: number, z: number, color: [number, number, number], speed = 2.5, grav = 0): void {
    this.emit(Kind.Spark, x, y, z, rr(-speed, speed), rr(-speed, speed), rr(-speed, speed), rr(0.2, 0.45), 0.014, 0.006, color, color, 0.9, 0, 1.5, grav, 0.05);
  }

  trailSmoke(x: number, y: number, z: number, size: number, alpha: number): void {
    const sm = this.emit(Kind.Smoke, x, y, z, rr(-0.3, 0.3), rr(0.1, 0.5), rr(-0.3, 0.3), rr(0.5, 0.9), size, size * 2.4, [0.45, 0.42, 0.4], [0.3, 0.3, 0.32], alpha, Cell.Smoke, 1.5, 0);
    if (sm) sm.rotV = rr(-1, 1);
  }

  trailDroplet(x: number, y: number, z: number, size: number, color: [number, number, number]): void {
    this.emit(Kind.Glow, x + rr(-0.03, 0.03), y + rr(-0.03, 0.03), z + rr(-0.03, 0.03), rr(-0.5, 0.5), rr(-0.2, 0.5), rr(-0.5, 0.5), rr(0.35, 0.6), size, size * 0.3, color, color, 0.9, Cell.Disc, 1, 6);
  }

  // ------------------------------------------------------------------ acid drop meshes

  acquireDrop(): AcidDrop | null {
    const d = this.drops.acquire();
    if (d) d.root.visible = true;
    return d;
  }

  releaseDrop(d: AcidDrop): void {
    if (this.drops.release(d)) d.root.visible = false;
  }

  /** Place a drop: nose along `dir`, gloss highlight fixed relative to the camera. */
  placeDrop(d: AcidDrop, x: number, y: number, z: number, dx: number, dy: number, dz: number): void {
    d.root.position.set(x, y, z);
    _dir.set(dx, dy, dz);
    d.body.quaternion.setFromUnitVectors(_up, _dir.normalize());
    const wob = 1 + 0.07 * Math.sin(this.time * 28);
    d.body.scale.set(1 / Math.sqrt(wob), wob, 1 / Math.sqrt(wob));
    // Fixed screen-space highlight (upper-left, toward the viewer)
    d.hl.position.set(0, 0, 0)
      .addScaledVector(this.camUp, 0.075)
      .addScaledVector(this.camRight, -0.06)
      .addScaledVector(this.camFwd, -0.1);
    d.hl.quaternion.copy(this.camera.quaternion);
  }

  /** Hide everything (new level / reset). */
  reset(): void {
    this.particles.clear();
    for (const d of this.decals.items) d.live = false;
    this.lightLife = 0;
    this.light.intensity = 0;
    for (const d of this.drops.items) d.root.visible = false;
    this.drops.clear();
    for (const r of this.rockets.items) r.visible = false;
    this.rockets.clear();
    this.toon.reset();
  }

  /** Draw every pooled batch / mesh once (shader + buffer warm-up at load). */
  prewarm(): void {
    for (const batch of [this.streaks, this.blobs, this.smoke, this.decalBatch]) batch.prewarm();
    this.toon.prewarm();
  }

  get stats(): { particles: number; decals: number; drops: number; rockets: number; puffs: number; trailPuffs: number; chunks: number; rings: number } {
    return {
      particles: this.particles.activeCount, decals: this.decals.items.filter((d) => d.live).length, drops: this.drops.activeCount,
      rockets: this.rockets.activeCount, ...this.toon.stats,
    };
  }
}

export interface AcidDrop {
  root: THREE.Group;
  body: THREE.Mesh;
  hl: THREE.Mesh;
}

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();

/**
 * World rocket (nose on +Y, 0.78 m): ivory body, red-orange warhead with a dark tip,
 * glowing orange band, gunmetal tail with four fins and a hot nozzle. Standard
 * materials here; applyToonStyle converts them and adds ink hulls once per pooled mesh.
 */
function makeRocketParts(): Array<[THREE.BufferGeometry, THREE.Material]> {
  const ivory = new THREE.MeshStandardMaterial({ color: 0xece6da });
  const warhead = new THREE.MeshStandardMaterial({ color: 0xe8432a });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2d3038 });
  const band = new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: 0xff7a20, emissiveIntensity: 2.2 });
  const nozzle = new THREE.MeshStandardMaterial({ color: 0xffd080, emissive: 0xffa040, emissiveIntensity: 3 });
  const body = new THREE.CylinderGeometry(0.055, 0.055, 0.42, 14);
  body.translate(0, -0.03, 0);
  const nose = new THREE.LatheGeometry(
    [[0.0005, 0.42], [0.012, 0.415], [0.03, 0.385], [0.046, 0.33], [0.055, 0.27], [0.056, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(),
    14
  );
  const tip = new THREE.ConeGeometry(0.016, 0.03, 10);
  tip.translate(0, 0.425, 0);
  const ring = new THREE.CylinderGeometry(0.058, 0.058, 0.025, 14);
  ring.translate(0, 0.19, 0);
  const tail = new THREE.CylinderGeometry(0.05, 0.036, 0.08, 14);
  tail.translate(0, -0.28, 0);
  const fins: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.BoxGeometry(0.008, 0.13, 0.07);
    f.translate(0, -0.22, 0.085);
    f.rotateY((i * Math.PI) / 2 + Math.PI / 4);
    fins.push(f);
  }
  const glow = new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12);
  glow.translate(0, -0.325, 0);
  return [
    [body, ivory], [nose, warhead], [tip, dark], [ring, band], [tail, dark],
    ...fins.map((f): [THREE.BufferGeometry, THREE.Material] => [f, dark]),
    [glow, nozzle],
  ];
}

/** Teardrop: round nose on +Y, tapered tail behind (-Y). */
function makeDropGeometry(): THREE.BufferGeometry {
  const r = 0.14;
  const pts: THREE.Vector2[] = [];
  const tail = 0.44;
  for (let i = 0; i <= 10; i++) {
    const s = i / 10; // 0 = tip, 1 = widest
    pts.push(new THREE.Vector2(Math.max(0.0005, r * Math.pow(s, 1.7)), -tail * (1 - s)));
  }
  for (let i = 1; i <= 8; i++) {
    const phi = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0005, r * Math.cos(phi)), r * Math.sin(phi)));
  }
  return new THREE.LatheGeometry(pts, 14);
}
