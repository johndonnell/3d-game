/**
 * EnemyAI - Configurable AI behavior for enemies
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';
import { EnemyConfig } from './EnemyConfig';
import { EnemyType } from '../types';
import { SurfaceDetector } from '../wallcrawling/SurfaceDetector';
import { SurfaceAdhesion } from '../wallcrawling/SurfaceAdhesion';
import { TransitionController } from '../wallcrawling/TransitionController';
import { HeadController } from '../wallcrawling/HeadController';
import { PathfindingSystem } from '../wallcrawling/PathfindingSystem';

export interface EnemyProjectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  color: number;
  lifetime: number;
  mesh?: THREE.Mesh;
}

export class EnemyAI {
  entity: Entity;
  config: EnemyConfig;
  enemyType: EnemyType;
  private lastAttackTime: number;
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
    this.lastAttackTime = 0;
    this.movementTimer = 0;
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
    // Fallback to original movement (wall-crawling disabled for now)
    this.updateMovement(deltaTime, playerPosition);

    // Check if player is in attack range
    const distanceToPlayer = this.entity.position.distanceTo(playerPosition);

    if (distanceToPlayer <= this.config.attackRange) {
      // Try to attack
      return this.tryAttack(playerPosition);
    }

    return null;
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

    // Get level geometry from scene
    const level = this.scene.getObjectByName('level');
    if (!level) return false;

    // Check against all wall meshes
    for (const child of level.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      if (!child.geometry || !(child.geometry instanceof THREE.BoxGeometry)) continue;

      // Get wall bounding box
      const box = new THREE.Box3().setFromObject(child);

      // Expand box by enemy radius
      box.expandByScalar(radius);

      // Check if position is inside expanded box
      if (box.containsPoint(position)) {
        return true;
      }
    }

    return false;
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
        // Swarm behavior - move towards player with some variation
        const distanceToPlayer = this.entity.position.distanceTo(playerPosition);
        const minDistance = this.config.attackRange * 0.7; // Stay at 70% of attack range

        // Only move closer if outside minimum distance
        if (distanceToPlayer > minDistance) {
          const direction = new THREE.Vector3()
            .subVectors(playerPosition, this.entity.position)
            .normalize();
          direction.y = 0; // Don't move vertically

          // Add some sinusoidal movement for insect-like swarming
          // Use position as seed for variation
          const seed = this.entity.position.x + this.entity.position.z;
          const swarmOffset = new THREE.Vector3(
            Math.sin(this.movementTimer * 3 + seed) * 0.3,
            0,
            Math.cos(this.movementTimer * 3 + seed) * 0.3
          );

          direction.add(swarmOffset).normalize();

          // Calculate new position
          const movement = direction.clone().multiplyScalar(this.config.moveSpeed * deltaTime);
          const newPosition = this.entity.position.clone().add(movement);

          // Check collision separately for X and Z to allow sliding along walls
          const enemyRadius = 0.5;

          // Test X movement
          const testX = this.entity.position.clone();
          testX.x = newPosition.x;
          if (!this.isPositionBlocked(testX, enemyRadius)) {
            this.entity.position.x = newPosition.x;
          }

          // Test Z movement
          const testZ = this.entity.position.clone();
          testZ.z = newPosition.z;
          if (!this.isPositionBlocked(testZ, enemyRadius)) {
            this.entity.position.z = newPosition.z;
          }
        } else {
          // Within attack range - strafe around the player instead of approaching
          const strafeAngle = this.movementTimer * 2 + (this.entity.position.x + this.entity.position.z);
          const strafeDirection = new THREE.Vector3(
            Math.cos(strafeAngle),
            0,
            Math.sin(strafeAngle)
          ).normalize();

          // Calculate new strafe position
          const strafeMovement = strafeDirection.clone().multiplyScalar(this.config.moveSpeed * 0.5 * deltaTime);
          const newStrafePosition = this.entity.position.clone().add(strafeMovement);

          // Check collision for strafe movement
          const enemyRadius = 0.5;

          // Test X movement
          const testStrafeX = this.entity.position.clone();
          testStrafeX.x = newStrafePosition.x;
          if (!this.isPositionBlocked(testStrafeX, enemyRadius)) {
            this.entity.position.x = newStrafePosition.x;
          }

          // Test Z movement
          const testStrafeZ = this.entity.position.clone();
          testStrafeZ.z = newStrafePosition.z;
          if (!this.isPositionBlocked(testStrafeZ, enemyRadius)) {
            this.entity.position.z = newStrafePosition.z;
          }
        }

        // Make the grunt face the player
        // Model's forward is -Z (head facing -Z), so we rotate to point -Z toward player
        if (this.model) {
          const lookDirection = new THREE.Vector3()
            .subVectors(playerPosition, this.entity.position);
          lookDirection.y = 0;

          if (lookDirection.length() > 0.01) {
            // atan2(x, z) gives angle from +Z; we want -Z to face player, so no +PI offset
            const targetRotation = Math.atan2(lookDirection.x, lookDirection.z);
            this.model.rotation.y = targetRotation;
          }
        }
        break;
    }
  }

  private tryAttack(playerPosition: THREE.Vector3): EnemyProjectile | null {
    const now = performance.now();
    const timeSinceLastAttack = (now - this.lastAttackTime) / 1000;

    if (timeSinceLastAttack < this.config.attackCooldown) {
      return null;
    }

    this.lastAttackTime = now;

    // Calculate direction to player
    const direction = new THREE.Vector3()
      .subVectors(playerPosition, this.entity.position)
      .normalize();

    // Create projectile
    const projectile: EnemyProjectile = {
      position: this.entity.position.clone(),
      velocity: direction.multiplyScalar(this.config.projectileSpeed),
      damage: this.config.damage,
      color: this.config.projectileColor,
      lifetime: 5
    };

    return projectile;
  }

  isAlive(): boolean {
    const health = this.entity.getComponent<HealthComponent>('HealthComponent');
    return health ? health.health > 0 : false;
  }
}
