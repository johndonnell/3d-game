/**
 * EnemyAI - Configurable AI behavior for enemies
 */

import * as THREE from 'three';
import { findLevel, isPointBlocked, hasLineOfSight } from '../levels/ColliderCache';
import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';
import { EnemyConfig } from './EnemyConfig';
import { EnemyType } from '../types';
import { SurfaceDetector } from '../wallcrawling/SurfaceDetector';
import { SurfaceAdhesion } from '../wallcrawling/SurfaceAdhesion';
import { TransitionController } from '../wallcrawling/TransitionController';
import { HeadController } from '../wallcrawling/HeadController';
import { PathfindingSystem } from '../wallcrawling/PathfindingSystem';
import { CoverBrain } from './CoverBrain';
import {
  Personality, rollPersonality, separation, steer, nextCooldown, shotPlan, Vec2,
} from './GruntTactics';

export interface EnemyProjectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  color: number;
  lifetime: number;
  mesh?: THREE.Mesh;
}

// Scratch objects shared by every bug's per-frame update
const _toPlayer: Vec2 = { x: 0, z: 0 };
const _self: Vec2 = { x: 0, z: 0 };
const _sep: Vec2 = { x: 0, z: 0 };
const _want: Vec2 = { x: 0, z: 0 };
const _desired = new THREE.Vector3();
const _test = new THREE.Vector3();

export class EnemyAI {
  entity: Entity;
  config: EnemyConfig;
  enemyType: EnemyType;
  /** Cover-and-peek tactics (gun enemies only) */
  brain: CoverBrain | null = null;
  /** Movement + attack personality (chase enemies only) */
  personality: Personality | null = null;
  /** Shared list of all live AIs, set by the engine, used to keep bugs apart */
  neighbors: EnemyAI[] | null = null;
  private clock = 0;
  private nextAttackAt: number;
  private burstLeft = 0;
  private burstAt = 0;
  private extraShots: EnemyProjectile[] = [];
  private moveVel = new THREE.Vector3();
  private lastPlayerPos: THREE.Vector3 | null = null;
  private playerVel = new THREE.Vector3();
  private stuckTime = 0;
  private detourTime = 0;
  private detour = new THREE.Vector3();
  private tieBreak = Math.random() * Math.PI * 2;
  private static readonly sepScratch: Vec2[] = [];
  /** Where to shoot (set by the engine: the player's upper chest). Falls back to playerPosition. */
  aimTarget: THREE.Vector3 | null = null;
  private movementTimer: number;
  private movementDirection: THREE.Vector3;
  private spawnPosition: THREE.Vector3;

  // Wall-crawling components
  public position: THREE.Vector3;
  public bodyOrientation: THREE.Quaternion;
  public velocity: THREE.Vector3;
  public speed: number;
  public model: any;
  public scene: any;
  private surfaceDetector: SurfaceDetector | null;
  private surfaceAdhesion: SurfaceAdhesion | null;
  private transitionController: TransitionController | null;
  private headController: HeadController | null;
  private currentPath: THREE.Vector3[];
  private currentWaypointIndex: number;
  private pathfindingSystem: PathfindingSystem | null;

  constructor(entity: Entity, config: EnemyConfig, enemyType: EnemyType) {
    this.entity = entity;
    this.config = config;
    this.enemyType = enemyType;
    if (config.movementPattern === 'chase') {
      this.personality = rollPersonality(config.attackRange);
    }
    if (config.movementPattern === 'cover' && config.gun) {
      this.brain = new CoverBrain(entity.position, config.gun, config.moveSpeed, config.attackRange, this);
    }
    // Stagger the first shot so a room of bugs never volleys in sync
    this.nextAttackAt = Math.random() * config.attackCooldown * 1.5;
    this.movementTimer = Math.random() * 10;
    this.movementDirection = new THREE.Vector3(1, 0, 0);
    this.spawnPosition = entity.position.clone();

    // Initialize wall-crawling properties
    this.position = entity.position;
    this.bodyOrientation = new THREE.Quaternion();
    this.velocity = new THREE.Vector3();
    this.speed = config.moveSpeed;
    this.model = (entity as any).mesh;
    this.scene = null;
    this.surfaceDetector = null;
    this.surfaceAdhesion = null;
    this.transitionController = null;
    this.headController = null;
    this.currentPath = [];
    this.currentWaypointIndex = 0;
    this.pathfindingSystem = null;
  }

  /**
   * Initializes wall-crawling components
   * @param scene - Three.js scene
   * @param pathfindingSystem - Pathfinding system instance
   */
  initializeWallCrawling(scene: THREE.Scene, pathfindingSystem: PathfindingSystem): void {
    this.scene = scene;
    this.pathfindingSystem = pathfindingSystem;
    this.surfaceDetector = new SurfaceDetector(this);
    this.surfaceAdhesion = new SurfaceAdhesion(this);
    this.transitionController = new TransitionController(this);
    this.headController = new HeadController(this);

    // Set initial movement direction
    this.movementDirection = new THREE.Vector3(0, 0, 1);
  }

  update(deltaTime: number, playerPosition: THREE.Vector3): EnemyProjectile | null {
    if (this.brain) return this.updateBrain(deltaTime, playerPosition);
    this.clock += deltaTime;
    // Track player velocity (for bugs that lead their shots)
    if (this.lastPlayerPos && deltaTime > 0) {
      const v = _desired.subVectors(playerPosition, this.lastPlayerPos).divideScalar(deltaTime);
      if (v.lengthSq() < 900) this.playerVel.lerp(v, Math.min(1, deltaTime * 8)); // ignore teleports
    }
    (this.lastPlayerPos ??= new THREE.Vector3()).copy(playerPosition);

    // Fallback to original movement (wall-crawling disabled for now)
    this.updateMovement(deltaTime, playerPosition);

    // Finish a burst already in progress
    if (this.burstLeft > 0 && this.clock >= this.burstAt) {
      const shot = this.fire(playerPosition);
      this.burstLeft = shot ? this.burstLeft - 1 : 0;
      this.burstAt = this.clock + shotPlan('burst').gap;
      if (shot) return shot;
    }

    // Check if player is in attack range
    const distanceToPlayer = this.entity.position.distanceTo(playerPosition);

    if (distanceToPlayer <= this.config.attackRange) {
      // Try to attack
      return this.tryAttack(playerPosition);
    }

    return null;
  }

  private updateBrain(deltaTime: number, playerPosition: THREE.Vector3): EnemyProjectile | null {
    const health = this.entity.getComponent<HealthComponent>('HealthComponent');
    const chest = this.aimTarget ?? playerPosition;
    const shot = this.brain!.update(deltaTime, this.scene, playerPosition, chest, health ? health.health : 0, this.neighbors ?? []);
    if (!shot) return null;
    return {
      position: shot.origin,
      velocity: shot.direction.multiplyScalar(shot.speed),
      damage: shot.damage,
      color: shot.color,
      lifetime: 4,
    };
  }

  /** Extra pellets from a spread shot this frame (engine adds these too). */
  takeExtraProjectiles(): EnemyProjectile[] {
    if (this.extraShots.length === 0) return this.extraShots;
    const out = this.extraShots;
    this.extraShots = [];
    return out;
  }

  /**
   * Updates wall-crawling behavior
   * @param deltaTime - Time since last update
   * @param playerPosition - Player's current position
   */
  private updateWallCrawling(deltaTime: number, playerPosition: THREE.Vector3): void {
    const currentTime = performance.now() / 1000;

    // Request path if we don't have one
    if (this.currentPath.length === 0) {
      this.requestPathToPlayer(playerPosition);
    }

    // Move along path to set movement direction
    if (this.currentPath.length > 0) {
      this.followPath(deltaTime);
    } else {
      // If no path, set movement direction toward player
      const toPlayer = playerPosition.clone().sub(this.position);
      if (toPlayer.length() > 0.5) {
        this.movementDirection = toPlayer.normalize();
      }
    }

    // Detect nearby surfaces
    const surfaces = this.surfaceDetector!.detectSurfaces(currentTime);
    const bestSurface = this.surfaceDetector!.selectBestSurface(surfaces, this.movementDirection);

    // Adhere to surface (this handles actual movement along the surface)
    this.surfaceAdhesion!.adhereTo(bestSurface, deltaTime);

    // Update transition
    this.transitionController!.update(deltaTime);

    // Update head to face player
    this.headController!.update(playerPosition, currentTime);

    // Update model transform
    this.updateModelTransform();

    // Also update entity position to match
    this.entity.position.copy(this.position);
  }

  /**
   * Follows current path
   * @param deltaTime - Time since last update
   */
  private followPath(deltaTime: number): void {
    if (this.currentWaypointIndex >= this.currentPath.length) {
      this.currentPath = [];
      this.currentWaypointIndex = 0;
      return;
    }

    const waypoint = this.currentPath[this.currentWaypointIndex];
    const toWaypoint = waypoint.clone().sub(this.position);
    const distance = toWaypoint.length();

    if (distance < 0.5) {
      // Reached waypoint
      this.currentWaypointIndex++;
      return;
    }

    // Update movement direction (used by surface adhesion for orientation)
    this.movementDirection = toWaypoint.normalize();

    // Don't directly move - let surface adhesion handle positioning
    // Just update the desired direction
  }

  /**
   * Updates 3D model transform
   */
  private updateModelTransform(): void {
    if (this.model) {
      this.model.position.copy(this.position);
      this.model.quaternion.copy(this.bodyOrientation);
    }
  }

  /**
   * Requests a new path to the player
   */
  async requestPathToPlayer(playerPosition: THREE.Vector3): Promise<void> {
    if (!this.pathfindingSystem) return;

    this.currentPath = await this.pathfindingSystem.requestPath(
      this.position,
      playerPosition,
      this
    );
    this.currentWaypointIndex = 0;
  }

  /**
   * Checks if a position would collide with level geometry
   * @param position - Position to check
   * @param radius - Collision radius
   * @returns true if position is blocked by a wall
   */
  private isPositionBlocked(position: THREE.Vector3, radius: number): boolean {
    if (!this.scene) return false;
    const level = findLevel(this.scene);
    if (!level) return false;
    return isPointBlocked(level, position, radius);
  }

  private updateMovement(deltaTime: number, playerPosition: THREE.Vector3): void {
    this.movementTimer += deltaTime;

    switch (this.config.movementPattern) {
      case 'stationary':
        // Don't move
        break;

      case 'strafe':
        // Strafe left and right
        if (this.movementTimer > 2) {
          this.movementDirection.x *= -1;
          this.movementTimer = 0;
        }

        const newStrafeX = this.entity.position.x + this.movementDirection.x * this.config.moveSpeed * deltaTime;
        const clampedX = Math.max(
          this.spawnPosition.x - 3,
          Math.min(this.spawnPosition.x + 3, newStrafeX)
        );

        // Check if new position is blocked
        const testStrafePos = this.entity.position.clone();
        testStrafePos.x = clampedX;
        if (!this.isPositionBlocked(testStrafePos, 0.5)) {
          this.entity.position.x = clampedX;
        }
        break;

      case 'circle':
        // Circle around spawn point
        const angle = this.movementTimer * this.config.moveSpeed * 0.5;
        const radius = 3;
        const newCircleX = this.spawnPosition.x + Math.cos(angle) * radius;
        const newCircleZ = this.spawnPosition.z + Math.sin(angle) * radius;

        // Check if new position is blocked
        const testCirclePos = new THREE.Vector3(newCircleX, this.entity.position.y, newCircleZ);
        if (!this.isPositionBlocked(testCirclePos, 0.5)) {
          this.entity.position.x = newCircleX;
          this.entity.position.z = newCircleZ;
        }
        break;

      case 'chase':
        this.updateTactics(deltaTime, playerPosition);
        break;
    }
  }

  /** Personality-driven swarm movement: hold range, orbit, weave, keep apart, unstick. */
  private updateTactics(deltaTime: number, playerPosition: THREE.Vector3): void {
    // Runs for every bug every frame, so it reuses scratch objects (no garbage)
    const p = this.personality!;
    const pos = this.entity.position;
    const toPlayer = _toPlayer;
    toPlayer.x = playerPosition.x - pos.x;
    toPlayer.z = playerPosition.z - pos.z;

    // Neighbours within reach (cheap: 65 bugs max)
    const others = EnemyAI.sepScratch;
    let count = 0;
    if (this.neighbors) {
      for (const n of this.neighbors) {
        if (n === this) continue;
        const np = n.entity.position;
        if (Math.abs(np.x - pos.x) < 3 && Math.abs(np.z - pos.z) < 3) {
          const slot = others[count] ?? (others[count] = { x: 0, z: 0 });
          slot.x = np.x; slot.z = np.z;
          count++;
        }
      }
    }
    others.length = count;
    _self.x = pos.x; _self.z = pos.z;
    const sep = separation(_self, others, this.tieBreak, _sep);
    const want = steer(p, this.clock, toPlayer, sep, _want);
    const desired = _desired.set(want.x, 0, want.z);

    // Stuck on a wall or another bug: take a sideways detour for a moment
    if (this.detourTime > 0) {
      this.detourTime -= deltaTime;
      desired.copy(this.detour);
    }

    const speed = this.config.moveSpeed * p.speedMul;
    // Smooth acceleration so they turn like animals, not snap like cursors
    desired.multiplyScalar(speed);
    this.moveVel.lerp(desired, Math.min(1, deltaTime * 6));

    const stepX = this.moveVel.x * deltaTime;
    const stepZ = this.moveVel.z * deltaTime;
    const beforeX = pos.x, beforeZ = pos.z;
    const enemyRadius = 0.5;

    _test.copy(pos);
    _test.x += stepX;
    if (!this.isPositionBlocked(_test, enemyRadius)) pos.x = _test.x;
    else this.moveVel.x *= -0.3;

    _test.copy(pos);
    _test.z += stepZ;
    if (!this.isPositionBlocked(_test, enemyRadius)) pos.z = _test.z;
    else this.moveVel.z *= -0.3;

    const expected = Math.sqrt(stepX * stepX + stepZ * stepZ);
    const mx = pos.x - beforeX, mz = pos.z - beforeZ;
    const moved = Math.sqrt(mx * mx + mz * mz);
    if (expected > speed * deltaTime * 0.3 && moved < expected * 0.3) {
      this.stuckTime += deltaTime;
    } else {
      this.stuckTime = Math.max(0, this.stuckTime - deltaTime);
    }
    if (this.stuckTime > 0.5 && this.detourTime <= 0) {
      const side = Math.random() < 0.5 ? -1 : 1;
      if (desired.lengthSq() > 1e-6) desired.normalize(); else desired.set(1, 0, 0);
      this.detour.set(-desired.z * side, 0, desired.x * side).addScaledVector(desired, -0.3).normalize();
      this.detourTime = 0.6 + Math.random() * 0.6;
      this.stuckTime = 0;
      p.orbitDir *= -1;
    }
  }

  private tryAttack(playerPosition: THREE.Vector3): EnemyProjectile | null {
    if (this.clock < this.nextAttackAt || this.burstLeft > 0) {
      return null;
    }

    const shot = this.fire(playerPosition);
    if (!shot) return null; // no line of sight: try again next frame

    const p = this.personality;
    this.nextAttackAt = this.clock + (p
      ? nextCooldown(p, this.config.attackCooldown)
      : this.config.attackCooldown);
    if (p && p.attack === 'burst') {
      const plan = shotPlan('burst');
      this.burstLeft = plan.shots - 1;
      this.burstAt = this.clock + plan.gap;
    }
    return shot;
  }

  /** Fire one shot (or a spread volley) now. Null when cover blocks the view. */
  private fire(playerPosition: THREE.Vector3): EnemyProjectile | null {
    const p = this.personality;
    const target = (this.aimTarget ?? playerPosition).clone();

    // Hold fire without a clear line of sight: cover works both ways
    if (this.scene) {
      const level = findLevel(this.scene);
      if (level && !hasLineOfSight(level, this.entity.position, target)) {
        return null;
      }
    }

    const speed = this.config.projectileSpeed * (p ? p.projectileSpeedMul : 1);
    if (p && p.attack === 'lead') {
      // Aim where the player will be when the shot arrives (capped, so it stays dodgeable)
      const t = Math.min(1.2, this.entity.position.distanceTo(target) / speed);
      target.addScaledVector(this.playerVel, t * 0.85);
    }

    const direction = new THREE.Vector3().subVectors(target, this.entity.position).normalize();
    const style = p ? p.attack : 'single';
    const plan = shotPlan(style);
    const damage = style === 'spread' ? Math.round(this.config.damage * 0.6)
      : style === 'burst' ? Math.round(this.config.damage * 0.7)
      : this.config.damage;

    const make = (dir: THREE.Vector3): EnemyProjectile => ({
      position: this.entity.position.clone(),
      velocity: dir.clone().multiplyScalar(speed),
      damage,
      color: this.config.projectileColor,
      lifetime: 5,
    });

    if (plan.pellets > 1) {
      const up = new THREE.Vector3(0, 1, 0);
      const step = THREE.MathUtils.degToRad(plan.spreadDeg);
      for (let i = 1; i < plan.pellets; i++) {
        const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
        this.extraShots.push(make(direction.clone().applyAxisAngle(up, k * step)));
      }
    }
    return make(direction);
  }

  isAlive(): boolean {
    const health = this.entity.getComponent<HealthComponent>('HealthComponent');
    return health ? health.health > 0 : false;
  }
}
