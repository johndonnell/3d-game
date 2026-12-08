/**
 * ProjectileSystem - Manages all projectiles (player and enemy).
 *
 * Gameplay (speeds, damage, hit tests, swept wall test) lives here; every visual is
 * delegated to the pooled FxSystem (src/effects). Projectiles have no meshes of their own:
 * each frame they submit tracer/orb instances to FxSystem's batches, so firing allocates
 * and disposes nothing on the GPU side.
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { EntityManager } from '../core/EntityManager';
import { HealthComponent } from '../components/HealthComponent';
import { RenderSystem } from './RenderSystem';
import { EntityType } from '../types';
import { EnemyProjectile } from '../enemies/EnemyAI';
import { findLevel, segmentHit, hasLineOfSight, getStaticBoxes } from '../levels/ColliderCache';
import { AcidDrop, FxSystem, IMPACT, ImpactStyle } from '../effects/FxSystem';
import { Cell } from '../effects/FxTextures';
import { ROCKET, ROCKET_LAUNCHER_ID } from '../weapons/definitions/RocketLauncher';
import { BlastSpec, blastDamage, blastFalloff, distanceToBody } from './ExplosionDamage';
import { MovementComponent } from '../components/MovementComponent';

type Vec3 = [number, number, number];
type FxKind = 'pistol' | 'mg' | 'mgExplosive' | 'laser' | 'laserCharged' | 'rocket';

/** Rocket blast numbers in the shape the damage maths wants. */
export const ROCKET_BLAST: BlastSpec = {
  damage: ROCKET.damage, radius: ROCKET.radius, coreRadius: ROCKET.coreRadius, minFraction: ROCKET.minFraction,
};

/** A rocket in flight: its sound follows it. */
export interface RocketSoundHandle {
  update(position: THREE.Vector3): void;
  stop(): void;
}

/** What happened in an explosion (camera shake, tests). */
export interface ExplosionEvent {
  position: THREE.Vector3;
  radius: number;
  rocket: boolean;
  /** Damage dealt to the player (0 when out of range or behind cover). */
  playerDamage: number;
  /** Enemies hit and how much each took. */
  hits: Array<{ entity: Entity; damage: number }>;
}

interface PlayerProjectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  owner: string;
  weaponId?: string;
  isExplosive?: boolean;
  explosionRadius?: number;
  lifetime?: number;
  entity?: Entity;
  // Visual state
  fxKind?: FxKind;
  fxOrigin?: THREE.Vector3;
  fxTracer?: boolean;
  fxSeed?: number;
  fxAcc?: number;
  fxStep?: number;
  // Rocket state
  rocket?: RocketState;
}

interface RocketState {
  age: number;
  speed: number;
  /** Straight-line direction; the wobble rides on top of it and dies out. */
  dir: THREE.Vector3;
  side: THREE.Vector3;
  up: THREE.Vector3;
  phase: number;
  mesh: THREE.Object3D | null;
  sound: RocketSoundHandle | null;
  smokeAcc: number;
}

type EnemyShot = EnemyProjectile & { fxOrigin?: THREE.Vector3; fxAcc?: number; fxDrop?: AcidDrop | null; fxSeed?: number };

const ACID = 0x00ff00;
/** Every Nth machine gun round is a brighter tracer. */
const MG_TRACER_EVERY = 3;

const _prev = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const _X = new THREE.Vector3(1, 0, 0);
const _sweep = new THREE.Vector3();
const _blast = new THREE.Vector3();
const _probe = new THREE.Vector3();
const _push = new THREE.Vector3();
const ROCKET_GLOW: Vec3 = [3, 1.2, 0.3];
const ROCKET_SPARK: Vec3 = [3.4, 1.6, 0.4];
/** Lateral wobble speed of a fresh rocket (m/s); it dies out within ~0.6 s. */
const ROCKET_WOBBLE = 2.4;

/** Optional sound hook: kind of hit and where it happened. */
export type ImpactSoundKind = 'wall' | 'flesh' | 'energy' | 'explosion';

export class ProjectileSystem {
  onImpactSound: ((kind: ImpactSoundKind, position: THREE.Vector3) => void) | null = null;
  /** Rocket blast (big layered boom), separate from the small explosion sound. */
  onRocketExplosionSound: ((position: THREE.Vector3) => void) | null = null;
  /** Starts the 3D flight hiss of a new rocket. */
  onRocketLaunched: ((position: THREE.Vector3) => RocketSoundHandle | null) | null = null;
  /** Every explosion, after damage (camera shake, HUD, tests). */
  onExplosion: ((e: ExplosionEvent) => void) | null = null;
  private player: Entity | null = null;

  private playerProjectiles: PlayerProjectile[];
  private enemyProjectiles: EnemyShot[];
  private entityManager: EntityManager;
  private renderSystem: RenderSystem;
  readonly fx: FxSystem;
  private mgCounter = 0;
  private enemyStyles = new Map<number, ImpactStyle>();
  private enemyPalette = new Map<number, { glow: Vec3; core: Vec3 }>();

  constructor(entityManager: EntityManager, renderSystem: RenderSystem) {
    this.playerProjectiles = [];
    this.enemyProjectiles = [];
    this.entityManager = entityManager;
    this.renderSystem = renderSystem;
    this.fx = new FxSystem(renderSystem.scene, renderSystem.camera);
  }

  addPlayerProjectile(projectile: any, mode: 'primary' | 'secondary', weaponId?: string): void {
      // Add lifetime to projectile if not present
      if (!projectile.lifetime) {
        projectile.lifetime = 5; // 5 seconds
      }

      // Add weapon ID
      projectile.weaponId = weaponId;

      // Mark machine gun secondary as explosive
      if (weaponId === 'machinegun' && mode === 'secondary') {
        projectile.isExplosive = true;
        projectile.explosionRadius = 5;
        projectile.damage = 50; // Higher damage for explosive
      }
      if (weaponId === ROCKET_LAUNCHER_ID) {
        projectile.isExplosive = true;
        projectile.explosionRadius = ROCKET.radius;
        projectile.damage = ROCKET.damage;
        projectile.lifetime = ROCKET.lifetime;
      }

      this.initProjectileVisual(projectile, mode, weaponId);
      this.playerProjectiles.push(projectile);
    }

  addEnemyProjectile(projectile: EnemyProjectile): void {
    const shot = projectile as EnemyShot;
    shot.fxOrigin = shot.position.clone();
    shot.fxAcc = 0;
    shot.fxSeed = Math.random() * 10;
    shot.fxDrop = shot.color === ACID ? this.fx.acquireDrop() : null;
    this.enemyProjectiles.push(shot);
  }

  update(deltaTime: number, player: Entity | null): void {
    this.player = player;
    this.fx.begin(deltaTime);
    this.updatePlayerProjectiles(deltaTime);
    this.updateEnemyProjectiles(deltaTime, player);
    this.fx.finish(deltaTime);
  }

  // ---------------------------------------------------------------- player visuals

  private initProjectileVisual(projectile: PlayerProjectile, mode: 'primary' | 'secondary', weaponId?: string): void {
    const projectileEntity = this.entityManager.createEntity(EntityType.PROJECTILE);
    projectileEntity.position.copy(projectile.position);
    projectile.entity = projectileEntity;

    let kind: FxKind = 'pistol';
    if (weaponId === 'laser-gun') kind = mode === 'secondary' ? 'laserCharged' : 'laser';
    else if (weaponId === 'machinegun') kind = mode === 'secondary' ? 'mgExplosive' : 'mg';
    else if (weaponId === ROCKET_LAUNCHER_ID) kind = 'rocket';

    if (kind === 'rocket') {
      const speed = projectile.velocity.length() || ROCKET.speed;
      const dir = projectile.velocity.clone().divideScalar(speed);
      const side = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.95 ? _X : UP).normalize();
      const up = new THREE.Vector3().crossVectors(side, dir);
      const mesh = this.fx.acquireRocket();
      projectile.rocket = {
        age: 0, speed, dir, side, up, phase: Math.random() * Math.PI * 2, mesh,
        sound: this.onRocketLaunched?.(projectile.position) ?? null, smokeAcc: 0,
      };
    }

    projectile.fxKind = kind;
    projectile.fxOrigin = projectile.position.clone();
    projectile.fxSeed = Math.random() * 10;
    projectile.fxAcc = 0;
    projectile.fxStep = 0;
    projectile.fxTracer = kind === 'mg' && ++this.mgCounter % MG_TRACER_EVERY === 0;
  }

  /** Submit this frame's tracer / beam / orb for a live shot. `head` is where it is now. */
  private drawPlayerProjectile(p: PlayerProjectile, prev: THREE.Vector3, head: THREE.Vector3): void {
    const speed = p.velocity.length();
    if (speed < 1e-6 || !p.fxOrigin) return;
    _dir.copy(p.velocity).divideScalar(speed);
    const fx = this.fx;
    const camDist = head.distanceTo(this.renderSystem.camera.position);
    const fromOrigin = head.distanceTo(p.fxOrigin);
    const taper = Math.min(1, 0.25 + fromOrigin / 8); // emerges thin from the muzzle
    const seed = p.fxSeed ?? 0;
    const kind = p.fxKind ?? 'pistol';

    switch (kind) {
      case 'pistol':
      case 'mg': {
        const mg = kind === 'mg';
        const tracer = !!p.fxTracer;
        const len = Math.min(mg ? (tracer ? 5 : 2.8) : 3.4, fromOrigin);
        if (len < 0.05) return;
        const base = mg ? (tracer ? 0.055 : 0.04) : 0.06;
        // Keep distant tracers at least ~1px wide so they never vanish
        const w = Math.max(base * taper, camDist * 0.0022);
        const c: Vec3 = tracer ? [3.4, 2.3, 0.8] : mg ? [2.8, 1.35, 0.35] : [2.7, 1.6, 0.5];
        fx.streaks.push(head.x - _dir.x * len, head.y - _dir.y * len, head.z - _dir.z * len, head.x, head.y, head.z, w, tracer ? 4.2 : 2.6, c[0], c[1], c[2], 1);
        if (tracer) fx.blobs.push(head.x, head.y, head.z, Math.max(0.16 * taper, camDist * 0.012), 3.2, 2.2, 0.9, 0.85, 0, Cell.Glow);
        return;
      }

      case 'laser': {
        const len = Math.min(5, fromOrigin + 0.3);
        const w = Math.max(0.075 * taper, camDist * 0.0032);
        fx.streaks.push(head.x - _dir.x * len, head.y - _dir.y * len, head.z - _dir.z * len, head.x, head.y, head.z, w, 3.6, 3.0, 0.16, 0.1, 1, 0.8, seed);
        fx.blobs.push(head.x, head.y, head.z, Math.max(0.85 * taper, camDist * 0.02), 2.6, 0.2, 0.14, 0.6, 0, Cell.Glow);
        fx.blobs.push(head.x, head.y, head.z, Math.max(0.2 * taper, camDist * 0.006), 4, 3, 2.8, 1, 0, Cell.Disc);
        this.trail(p, prev, head, 0.9, this.emitLaserTrail);
        return;
      }

      case 'laserCharged': {
        const pulse = 1 + 0.12 * Math.sin(fx.time * 22 + seed) + 0.05 * Math.sin(fx.time * 51 + seed * 3);
        const len = Math.min(3.6, fromOrigin);
        if (len > 0.05) fx.streaks.push(head.x - _dir.x * len, head.y - _dir.y * len, head.z - _dir.z * len, head.x, head.y, head.z, 0.2 * taper + 0.04, 1.5, 0.2, 1.6, 2.4, 0.7, 0.5, seed);
        fx.blobs.push(head.x, head.y, head.z, 2.0 * pulse * taper, 0.1, 0.8, 1.4, 0.25, 0, Cell.Glow);
        fx.blobs.push(head.x, head.y, head.z, 1.3 * pulse * taper, 0.3, 1.9, 2.6, 0.75, 0, Cell.Glow);
        fx.blobs.push(head.x, head.y, head.z, 1.1 * pulse, 0.5, 2.2, 3, 0.45, fx.time * 3 + seed, Cell.Star);
        fx.blobs.push(head.x, head.y, head.z, 0.5 * pulse * taper, 3.5, 4, 4, 1, 0, Cell.Disc);
        this.trail(p, prev, head, 0.3, this.emitOrbTrail);
        return;
      }

      case 'rocket': {
        const r = p.rocket;
        if (!r) return;
        if (r.mesh) fx.placeRocket(r.mesh, head.x, head.y, head.z, _dir.x, _dir.y, _dir.z, r.age * 9);
        r.sound?.update(head);
        // Exhaust at the nozzle: flame tongue, flickering fire sprite, hot core, wide glow
        const tx = head.x - _dir.x * 0.36, ty = head.y - _dir.y * 0.36, tz = head.z - _dir.z * 0.36;
        const flick = 0.8 + 0.4 * Math.random();
        const grow = Math.min(1, 0.35 + r.age * 6);
        const len = 1.05 * flick * grow;
        fx.streaks.push(tx - _dir.x * len, ty - _dir.y * len, tz - _dir.z * len, tx, ty, tz, 0.12 * flick * grow, 3.4, 3.6, 1.7, 0.45, 1, 0.7, seed);
        fx.blobs.push(tx, ty, tz, 0.62 * flick * grow, 3.4, 1.7, 0.45, 0.95, fx.time * 9 + seed, Cell.Fire);
        fx.blobs.push(tx, ty, tz, Math.max(1.9 * grow, camDist * 0.03), 2.6, 1.0, 0.25, 0.5, 0, Cell.Glow);
        fx.blobs.push(tx, ty, tz, 0.2 * flick, 5, 4.6, 3.6, 1, 0, Cell.Disc);
        if (Math.random() < 0.5) fx.blobs.push(tx, ty, tz, 0.5 * flick, 3.6, 2.6, 1.2, 0.7, Math.random() * 6.28, Cell.Star);
        this.rocketDir.copy(_dir);
        // No smoke right in front of the lens: the trail starts once the rocket is clear
        if (fromOrigin > 2.8) this.trail(p, prev, head, 0.5, this.emitRocketTrail);
        return;
      }

      case 'mgExplosive': {
        const len = Math.min(2.6, fromOrigin);
        if (len > 0.05) fx.streaks.push(head.x - _dir.x * len, head.y - _dir.y * len, head.z - _dir.z * len, head.x, head.y, head.z, 0.17, 1.5, 2.4, 0.9, 0.2, 0.7, 0.3, seed);
        fx.blobs.push(head.x, head.y, head.z, 2.3 * taper, 2.2, 0.8, 0.2, 0.55, 0, Cell.Glow);
        fx.blobs.push(head.x, head.y, head.z, 0.95 * taper, 3.2, 2, 0.8, 0.95, fx.time * 5 + seed, Cell.Fire);
        fx.blobs.push(head.x, head.y, head.z, 0.4 * taper, 4, 3.4, 2.4, 1, 0, Cell.Disc);
        this.trail(p, prev, head, 0.35, this.emitFireTrail);
        return;
      }
    }
  }

  // Pre-bound trail emitters (no per-frame closure allocation)
  private emitLaserTrail = (x: number, y: number, z: number): void => {
    this.fx.trailGlow(x, y, z, 0.24, [2.2, 0.16, 0.1], 0.25, 0.6, 0.3);
  };
  private emitOrbTrail = (x: number, y: number, z: number, n: number): void => {
    this.fx.trailGlow(x, y, z, 0.62, [0.3, 1.8, 2.4], 0.4, 0.7, 0.6);
    if (n % 2 === 0) this.fx.trailSpark(x, y, z, [0.8, 2.6, 3.2], 3);
  };
  private emitFireTrail = (x: number, y: number, z: number, n: number): void => {
    this.fx.trailGlow(x, y, z, 0.5, [2.4, 0.9, 0.2], 0.3, 0.7, 0.4);
    this.fx.trailSmoke(x, y, z, 0.25, 0.35);
    if (n % 3 === 0) this.fx.trailSpark(x, y, z, [3.2, 1.5, 0.4], 2.5, 8);
  };

  private rocketDir = new THREE.Vector3();
  private emitRocketTrail = (x: number, y: number, z: number, n: number): void => {
    const d = this.rocketDir;
    const bx = x - d.x * 0.5, by = y - d.y * 0.5, bz = z - d.z * 0.5;
    this.fx.toon.trailPuff(bx, by, bz, 1);
    this.fx.trailGlow(bx, by, bz, 0.55, ROCKET_GLOW, 0.18, 0.7, 0.3);
    if (n % 2 === 0) this.fx.trailSpark(bx, by, bz, ROCKET_SPARK, 3, 6);
  };

  /** Emit `fn` at fixed spacing along prev -> head (carrying the remainder across frames). */
  private trail(p: { fxAcc?: number; fxStep?: number }, prev: THREE.Vector3, head: THREE.Vector3, spacing: number, fn: (x: number, y: number, z: number, n: number) => void): void {
    const d = prev.distanceTo(head);
    if (d < 1e-6) return;
    let acc = (p.fxAcc ?? 0) + d;
    let n = p.fxStep ?? 0;
    let guard = 0;
    while (acc >= spacing && guard++ < 8) {
      acc -= spacing;
      const t = (d - acc) / d;
      fn(prev.x + (head.x - prev.x) * t, prev.y + (head.y - prev.y) * t, prev.z + (head.z - prev.z) * t, n++);
    }
    p.fxAcc = guard >= 8 ? 0 : acc;
    p.fxStep = n;
  }

  private impactStyleFor(p: PlayerProjectile): ImpactStyle {
    switch (p.fxKind) {
      case 'laser': return IMPACT.laser;
      case 'laserCharged': return IMPACT.plasma;
      case 'mg': return IMPACT.bulletMg;
      default: return IMPACT.bullet;
    }
  }

  /** Surface normal at a swept hit point (floor, or the face of the box that was hit). */
  private surfaceNormal(point: THREE.Vector3, travelDir: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    if (point.y <= 0.002) return out.copy(UP);
    const level = findLevel(this.renderSystem.scene);
    let best = 0.06;
    let found = false;
    if (level) {
      for (const b of getStaticBoxes(level)) {
        if (point.x < b.min.x - best || point.x > b.max.x + best || point.y < b.min.y - best || point.y > b.max.y + best || point.z < b.min.z - best || point.z > b.max.z + best) continue;
        const faces: Array<[number, number, number, number]> = [
          [Math.abs(point.x - b.min.x), -1, 0, 0], [Math.abs(point.x - b.max.x), 1, 0, 0],
          [Math.abs(point.y - b.min.y), 0, -1, 0], [Math.abs(point.y - b.max.y), 0, 1, 0],
          [Math.abs(point.z - b.min.z), 0, 0, -1], [Math.abs(point.z - b.max.z), 0, 0, 1],
        ];
        for (const f of faces) {
          if (f[0] < best) {
            best = f[0];
            out.set(f[1], f[2], f[3]);
            found = true;
          }
        }
      }
    }
    if (!found || out.dot(travelDir) > 0) out.copy(travelDir).negate();
    return out;
  }

  // ---------------------------------------------------------------- player update

  private updatePlayerProjectiles(deltaTime: number): void {
    for (let i = this.playerProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.playerProjectiles[i];

      // Rockets: a slight corkscrew wobble off the tube that settles into a straight line
      const rk = projectile.rocket;
      if (rk) {
        rk.age += deltaTime;
        const w = ROCKET_WOBBLE * Math.exp(-rk.age * 4);
        const ph = rk.phase + rk.age * 21;
        projectile.velocity.copy(rk.dir).multiplyScalar(rk.speed)
          .addScaledVector(rk.side, Math.sin(ph) * w)
          .addScaledVector(rk.up, Math.cos(ph * 0.8) * w * 0.7);
      }

      // Update position
      const prev = _prev.copy(projectile.position);
      projectile.position.addScaledVector(projectile.velocity, deltaTime);

      // Walls and cover stop shots (swept test, so fast shots cannot tunnel through)
      const wallHit = this.hitWorld(prev, projectile.position);
      // A rocket can meet an enemy before the wall behind it: sweep enemies up to the wall
      const rocketEnemy = rk ? this.sweptEnemyHit(prev, wallHit ?? projectile.position, _sweep) : null;
      if (rk && rocketEnemy) {
        projectile.position.copy(_sweep);
        this.drawPlayerProjectile(projectile, prev, _sweep);
        this.createExplosion(_sweep, projectile.explosionRadius ?? ROCKET.radius, projectile.damage, undefined, true);
        this.removePlayerProjectile(i);
        continue;
      }
      if (wallHit) {
        projectile.position.copy(wallHit);
        this.drawPlayerProjectile(projectile, prev, wallHit); // tracer reaches the wall
        _dir.copy(projectile.velocity).normalize();
        const normal = this.surfaceNormal(wallHit, _dir, _n);
        if (projectile.isExplosive && projectile.explosionRadius) {
          // Pull back slightly so the blast starts on the near side of the wall
          const back = prev.clone().sub(wallHit).normalize().multiplyScalar(0.3);
          this.createExplosion(wallHit.clone().add(back), projectile.explosionRadius, projectile.damage, normal, !!rk, wallHit);
        } else {
          const s = this.impactStyleFor(projectile);
          this.fx.impact(wallHit.x, wallHit.y, wallHit.z, normal.x, normal.y, normal.z, s, true);
          const energyHit = projectile.fxKind === 'laser' || projectile.fxKind === 'laserCharged';
          this.onImpactSound?.(energyHit ? 'energy' : 'wall', wallHit);
        }
        this.removePlayerProjectile(i);
        continue;
      }

      // Check collision with enemies
      const hitEnemy = this.checkProjectileEnemyCollision(projectile);
      if (hitEnemy) {
        this.drawPlayerProjectile(projectile, prev, projectile.position);
        // Handle explosive projectiles
        if (projectile.isExplosive && projectile.explosionRadius) {
          this.createExplosion(projectile.position, projectile.explosionRadius, projectile.damage);
        } else {
          // Normal projectile - damage single enemy
          const enemyHealth = hitEnemy.getComponent<HealthComponent>('HealthComponent');
          if (enemyHealth) {
            enemyHealth.takeDamage(projectile.damage);
          }
          _n.copy(projectile.velocity).normalize().negate();
          const energy = projectile.fxKind === 'laser' || projectile.fxKind === 'laserCharged';
          this.fx.impact(projectile.position.x, projectile.position.y, projectile.position.z, _n.x, _n.y, _n.z, energy ? this.impactStyleFor(projectile) : IMPACT.flesh, false);
          this.onImpactSound?.(energy ? 'energy' : 'flesh', projectile.position);
        }

        this.removePlayerProjectile(i);
        continue;
      }

      this.drawPlayerProjectile(projectile, prev, projectile.position);

      // Update lifetime
      if (projectile.lifetime !== undefined) {
        projectile.lifetime -= deltaTime;

        if (projectile.lifetime <= 0) {
          // Handle explosive projectiles that expire
          if (projectile.isExplosive && projectile.explosionRadius) {
            this.createExplosion(projectile.position, projectile.explosionRadius, projectile.damage, undefined, !!rk);
          }
          
          this.removePlayerProjectile(i);
        }
      }
    }
  }

  /**
   * First enemy touched along from -> to (sampled every 0.3 m with the same hit
   * volume as a point test). Writes the contact point to `out`.
   */
  private sweptEnemyHit(from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3): Entity | null {
    const d = from.distanceTo(to);
    const steps = Math.max(1, Math.ceil(d / 0.3));
    for (let s = 1; s <= steps; s++) {
      _probe.lerpVectors(from, to, s / steps);
      const e = this.enemyAt(_probe);
      if (e) { out.copy(_probe); return e; }
    }
    return null;
  }

  /**
   * Rocket blast: damage falls off with distance to each target's body, solid cover
   * blocks it (line of sight to the body centre or its nearest point), the shooter
   * takes a reduced share, and enemies get a short shove away from the centre.
   */
  private rocketBlast(position: THREE.Vector3, radius: number, damage: number): ExplosionEvent {
    const spec: BlastSpec = { ...ROCKET_BLAST, damage, radius };
    const hits: ExplosionEvent['hits'] = [];
    const level = findLevel(this.renderSystem.scene);
    for (const enemy of this.entityManager.getEntitiesByType(EntityType.ENEMY)) {
      if (!enemy.active) continue;
      const ep = enemy.position;
      const top = ((enemy as any).hitTop as number | undefined) ?? 2;
      const dist = distanceToBody(position.x, position.y, position.z, ep.x, ep.y - 1, ep.y - 1 + top, ep.z);
      if (dist > radius) continue;
      _probe.set(ep.x, Math.min(Math.max(position.y, ep.y - 1), ep.y - 1 + top), ep.z);
      if (!this.hasClearPath(position, ep) && !this.hasClearPath(position, _probe)) continue;
      const health = enemy.getComponent<HealthComponent>('HealthComponent');
      const dmg = blastDamage(dist, spec);
      if (health && dmg > 0) {
        health.takeDamage(dmg);
        hits.push({ entity: enemy, damage: dmg });
      }
      // Knock back (horizontal), never into or through a wall
      _push.set(ep.x - position.x, 0, ep.z - position.z);
      const l = _push.length();
      if (l > 1e-3) {
        _push.multiplyScalar((ROCKET.knockback * blastFalloff(dist, spec)) / l).add(ep);
        if (!level || segmentHit(level, ep, _push) === null) ep.copy(_push);
      }
    }

    let playerDamage = 0;
    const player = this.player;
    if (player) {
      const mv = player.getComponent<MovementComponent>('MovementComponent');
      const h = mv ? (mv.isCrouching ? mv.crouchingHeight : mv.standingHeight) : 1.8;
      const pp = player.position;
      const dist = distanceToBody(position.x, position.y, position.z, pp.x, pp.y - h / 2, pp.y + h / 2, pp.z);
      if (dist <= radius) {
        _probe.set(pp.x, Math.min(Math.max(position.y, pp.y - h / 2), pp.y + h / 2), pp.z);
        if (this.hasClearPath(position, pp) || this.hasClearPath(position, _probe)) {
          playerDamage = blastDamage(dist, spec, ROCKET.selfDamageScale);
          player.getComponent<HealthComponent>('HealthComponent')?.takeDamage(playerDamage);
        }
      }
    }
    return { position: position.clone(), radius, rocket: true, playerDamage, hits };
  }

  private createExplosion(position: THREE.Vector3, radius: number, damage: number, surfaceNormal?: THREE.Vector3, rocket = false, surfacePoint?: THREE.Vector3): void {
    if (rocket) {
      if (this.onRocketExplosionSound) this.onRocketExplosionSound(position);
      else this.onImpactSound?.('explosion', position);
      if (surfaceNormal && surfacePoint) {
        this.fx.rocketExplosion(surfacePoint.x, surfacePoint.y, surfacePoint.z, surfaceNormal.x, surfaceNormal.y, surfaceNormal.z, true);
      } else {
        // Mid-air / on an enemy: use the ground below when it is close, for the ring and scorch
        _blast.copy(position).addScaledVector(DOWN, 2.2);
        const ground = this.hitWorld(position, _blast);
        if (ground && position.y - ground.y < 2.2) this.fx.rocketExplosion(ground.x, ground.y, ground.z, 0, 1, 0, true);
        else this.fx.rocketExplosion(position.x, position.y - 0.8, position.z, 0, 1, 0, false);
      }
      const e = this.rocketBlast(position, radius, damage);
      this.onExplosion?.(e);
      return;
    }
    this.onImpactSound?.('explosion', position);
    // Visual: flash, fireball, smoke, shockwave, embers, scorch (all pooled)
    if (surfaceNormal) this.fx.explosion(position.x, position.y, position.z, radius, surfaceNormal.x, surfaceNormal.y, surfaceNormal.z, true);
    else this.fx.explosion(position.x, position.y, position.z, radius);

    // Damage all enemies within explosion radius
    const enemies = this.entityManager.getEntitiesByType(EntityType.ENEMY);
    for (const enemy of enemies) {
      if (!enemy.active) continue;

      const distance = position.distanceTo(enemy.position);
      if (distance <= radius && this.hasClearPath(position, enemy.position)) {
        const enemyHealth = enemy.getComponent<HealthComponent>('HealthComponent');
        if (enemyHealth) {
          // Apply full damage within explosion radius
          enemyHealth.takeDamage(damage);
        }
      }
    }
    this.onExplosion?.({ position: position.clone(), radius, rocket: false, playerDamage: 0, hits: [] });
  }

  // ---------------------------------------------------------------- enemy shots

  private paletteFor(color: number): { glow: Vec3; core: Vec3 } {
    let pal = this.enemyPalette.get(color);
    if (!pal) {
      const glow = this.fx.rgb(color, 2.6);
      const core = glow.map((v) => 1.2 + v * 0.5) as Vec3;
      pal = { glow, core };
      this.enemyPalette.set(color, pal);
    }
    return pal;
  }

  private styleFor(color: number): ImpactStyle {
    let s = this.enemyStyles.get(color);
    if (!s) {
      const { glow, core } = this.paletteFor(color);
      const heat = this.fx.rgb(color, 2.2);
      s = {
        spark: glow, flash: core, sparks: color === ACID ? 9 : 7, speed: color === ACID ? 5 : 6, gravity: 5,
        drops: color === ACID, smoke: 0, ring: false, scale: 0.7,
        decalCell: Cell.Scorch, decalSize: color === ACID ? 0.5 : 0.36, heat, decalHold: 8,
      };
      this.enemyStyles.set(color, s);
    }
    return s;
  }

  private emitEnemyTrail = (x: number, y: number, z: number): void => {
    this.fx.trailGlow(x, y, z, 0.3, this.curGlow, 0.3, 0.55, 0.2);
  };
  private emitAcidTrail = (x: number, y: number, z: number): void => {
    this.fx.trailDroplet(x, y, z, 0.075, this.curGlow);
  };
  private curGlow: Vec3 = [0, 1, 0];

  private drawEnemyShot(p: EnemyShot, prev: THREE.Vector3, head: THREE.Vector3): void {
    const speed = p.velocity.length();
    if (speed < 1e-6 || !p.fxOrigin) return;
    _dir.copy(p.velocity).divideScalar(speed);
    const fx = this.fx;
    const { glow, core } = this.paletteFor(p.color);
    const camDist = head.distanceTo(this.renderSystem.camera.position);
    const tailLen = Math.min(p.color === ACID ? 1.3 : 1.8, head.distanceTo(p.fxOrigin));
    this.curGlow = glow;

    if (p.color === ACID) {
      // Glossy teardrop mesh (pooled) + soft glow + dripping trail
      if (p.fxDrop) fx.placeDrop(p.fxDrop, head.x, head.y, head.z, _dir.x, _dir.y, _dir.z);
      if (tailLen > 0.05) fx.streaks.push(head.x - _dir.x * tailLen, head.y - _dir.y * tailLen, head.z - _dir.z * tailLen, head.x, head.y, head.z, Math.max(0.055, camDist * 0.002), 0.9, 0.35, 2.4, 0.2, 0.65, 0.2, p.fxSeed ?? 0);
      fx.blobs.push(head.x, head.y, head.z, 0.8, 0.3, 2.2, 0.2, 0.32, 0, Cell.Glow);
      this.trail(p, prev, head, 0.45, this.emitAcidTrail);
    } else {
      if (tailLen > 0.05) fx.streaks.push(head.x - _dir.x * tailLen, head.y - _dir.y * tailLen, head.z - _dir.z * tailLen, head.x, head.y, head.z, Math.max(0.07, camDist * 0.002), 1.3, glow[0], glow[1], glow[2], 0.7, 0.3, p.fxSeed ?? 0);
      fx.blobs.push(head.x, head.y, head.z, Math.max(0.85, camDist * 0.014), glow[0], glow[1], glow[2], 0.6, 0, Cell.Glow);
      fx.blobs.push(head.x, head.y, head.z, 0.55, glow[0], glow[1], glow[2], 0.35, fx.time * 4 + (p.fxSeed ?? 0), Cell.Star);
      fx.blobs.push(head.x, head.y, head.z, 0.26, core[0], core[1], core[2], 1, 0, Cell.Disc);
      this.trail(p, prev, head, 0.45, this.emitEnemyTrail);
    }
  }

  private updateEnemyProjectiles(deltaTime: number, player: Entity | null): void {
    if (!player) return;

    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.enemyProjectiles[i];

      // Update position
      const prev = _prev.copy(projectile.position);
      projectile.position.addScaledVector(projectile.velocity, deltaTime);

      // Walls and cover stop enemy shots too
      const wallHit = this.hitWorld(prev, projectile.position);
      if (wallHit) {
        _dir.copy(projectile.velocity).normalize();
        const normal = this.surfaceNormal(wallHit, _dir, _n);
        this.fx.impact(wallHit.x, wallHit.y, wallHit.z, normal.x, normal.y, normal.z, this.styleFor(projectile.color), true);
        this.onImpactSound?.('wall', wallHit);
        this.removeEnemyProjectile(i);
        continue;
      }

      // Check collision with player
      const distanceToPlayer = projectile.position.distanceTo(player.position);
      if (distanceToPlayer < 1.0) {
        const playerHealth = player.getComponent<HealthComponent>('HealthComponent');
        if (playerHealth) {
          playerHealth.takeDamage(projectile.damage);
        }

        _n.copy(projectile.velocity).normalize().negate();
        this.fx.impact(projectile.position.x, projectile.position.y, projectile.position.z, _n.x, _n.y, _n.z, this.styleFor(projectile.color), false);
        this.onImpactSound?.('flesh', projectile.position);
        this.removeEnemyProjectile(i);
        continue;
      }

      this.drawEnemyShot(projectile, prev, projectile.position);

      // Update lifetime
      projectile.lifetime -= deltaTime;

      if (projectile.lifetime <= 0) {
        this.removeEnemyProjectile(i);
      }
    }
  }

  /** First wall/cover/floor point on the segment, or null if clear. */
  private hitWorld(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null {
    if (to.y <= 0) {
      // Ground floor (a plane, not a box)
      const t = from.y > 0 ? from.y / (from.y - to.y) : 0;
      return from.clone().lerp(to, t);
    }
    const level = findLevel(this.renderSystem.scene);
    return level ? segmentHit(level, from, to) : null;
  }

  /** Explosions do not hurt enemies behind walls. */
  private hasClearPath(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const level = findLevel(this.renderSystem.scene);
    return level ? hasLineOfSight(level, from, to) : true;
  }

  private checkProjectileEnemyCollision(projectile: PlayerProjectile): Entity | null {
    return this.enemyAt(projectile.position);
  }

  /** The enemy whose hit volume contains point p, if any. */
  private enemyAt(p: THREE.Vector3): Entity | null {
    const enemies = this.entityManager.getEntitiesByType(EntityType.ENEMY);

    for (const enemy of enemies) {
      if (!enemy.active) continue;

      // Calculate distance in XZ plane (horizontal)
      const dx = p.x - enemy.position.x;
      const dz = p.z - enemy.position.z;
      const horizontalDistance = Math.sqrt(dx * dx + dz * dz);
      
      // Check vertical distance (Y axis)
      const dy = Math.abs(p.y - enemy.position.y);
      
      // Collision radius and height tolerance
      const collisionRadius = 1.0;
      const heightTolerance = 1.0; // Allow hits within 1 unit vertically

      // Gun creatures set how tall they are right now (crouched in cover = low),
      // so a shot that skims over a crate does not hit the one hiding behind it
      const hitTop = (enemy as any).hitTop as number | undefined;
      if (hitTop !== undefined) {
        const feet = enemy.position.y - 1;
        if (horizontalDistance < 0.8 && p.y > feet && p.y < feet + hitTop) return enemy;
        continue;
      }
      
      if (horizontalDistance < collisionRadius && dy < heightTolerance) {
        return enemy;
      }
    }

    return null;
  }

  private removePlayerProjectile(index: number): void {
    const projectile = this.playerProjectiles[index];

    if (projectile.entity) {
      this.entityManager.destroyEntity(projectile.entity.id);
    }
    this.releaseRocket(projectile);

    this.playerProjectiles.splice(index, 1);
  }

  private releaseRocket(p: PlayerProjectile): void {
    const r = p.rocket;
    if (!r) return;
    if (r.mesh) this.fx.releaseRocket(r.mesh);
    r.sound?.stop();
    r.mesh = null;
    r.sound = null;
  }

  /** Rockets currently in flight (tests, debug). */
  get rocketsInFlight(): number {
    let n = 0;
    for (const p of this.playerProjectiles) if (p.rocket) n++;
    return n;
  }

  private removeEnemyProjectile(index: number): void {
    const projectile = this.enemyProjectiles[index];

    if (projectile.fxDrop) {
      this.fx.releaseDrop(projectile.fxDrop);
      projectile.fxDrop = null;
    }

    this.enemyProjectiles.splice(index, 1);
  }

  /** Remove every shot in flight and every live effect (new run). */
  clear(): void {
    for (const p of this.playerProjectiles) {
      if (p.entity) this.entityManager.destroyEntity(p.entity.id);
      this.releaseRocket(p);
    }
    this.playerProjectiles.length = 0;
    this.enemyProjectiles.length = 0;
    this.fx.reset();
    // The batches keep last frame's instances until the next frame: redraw them empty
    this.fx.begin(0);
    this.fx.finish(0);
  }

  createMuzzleFlash(position: THREE.Vector3, mode: 'primary' | 'secondary', weaponId?: string): void {
    if (weaponId === ROCKET_LAUNCHER_ID) {
      this.fx.rocketLaunch(position.x, position.y, position.z);
      return;
    }
    const style =
      weaponId === 'laser-gun' ? (mode === 'secondary' ? 'laserCharged' : 'laser')
      : weaponId === 'machinegun' ? (mode === 'secondary' ? 'launcher' : 'machinegun')
      : 'bullet';
    this.fx.muzzleFlash(position.x, position.y, position.z, style);
  }
}
