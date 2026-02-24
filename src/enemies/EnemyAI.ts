/**
 * EnemyAI - Configurable AI behavior for enemies
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';

export interface EnemyConfig {
  health: number;
  damage: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  projectileSpeed: number;
  projectileColor: number;
  movementPattern: 'stationary' | 'strafe' | 'circle' | 'chase';
}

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
  private lastAttackTime: number;
  private movementTimer: number;
  private movementDirection: THREE.Vector3;
  private spawnPosition: THREE.Vector3;

  constructor(entity: Entity, config: EnemyConfig) {
    this.entity = entity;
    this.config = config;
    this.lastAttackTime = 0;
    this.movementTimer = 0;
    this.movementDirection = new THREE.Vector3(1, 0, 0);
    this.spawnPosition = entity.position.clone();
  }

  update(deltaTime: number, playerPosition: THREE.Vector3): EnemyProjectile | null {
    // Update movement
    this.updateMovement(deltaTime, playerPosition);

    // Check if player is in attack range
    const distanceToPlayer = this.entity.position.distanceTo(playerPosition);
    
    if (distanceToPlayer <= this.config.attackRange) {
      // Try to attack
      return this.tryAttack(playerPosition);
    }

    return null;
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
        this.entity.position.x += this.movementDirection.x * this.config.moveSpeed * deltaTime;
        // Clamp to spawn area
        this.entity.position.x = Math.max(
          this.spawnPosition.x - 3,
          Math.min(this.spawnPosition.x + 3, this.entity.position.x)
        );
        break;

      case 'circle':
        // Circle around spawn point
        const angle = this.movementTimer * this.config.moveSpeed * 0.5;
        const radius = 3;
        this.entity.position.x = this.spawnPosition.x + Math.cos(angle) * radius;
        this.entity.position.z = this.spawnPosition.z + Math.sin(angle) * radius;
        break;

      case 'chase':
        // Move towards player
        const direction = new THREE.Vector3()
          .subVectors(playerPosition, this.entity.position)
          .normalize();
        direction.y = 0; // Don't move vertically
        
        this.entity.position.add(direction.multiplyScalar(this.config.moveSpeed * deltaTime));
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

// Predefined enemy configurations
export const ENEMY_CONFIGS = {
  GRUNT: {
    health: 50,
    damage: 10,
    moveSpeed: 2,
    attackRange: 15,
    attackCooldown: 2,
    projectileSpeed: 10,
    projectileColor: 0xff6600,
    movementPattern: 'strafe' as const
  },
  
  SOLDIER: {
    health: 75,
    damage: 15,
    moveSpeed: 3,
    attackRange: 20,
    attackCooldown: 1.5,
    projectileSpeed: 15,
    projectileColor: 0xff0000,
    movementPattern: 'circle' as const
  },
  
  HEAVY: {
    health: 100,
    damage: 20,
    moveSpeed: 1,
    attackRange: 25,
    attackCooldown: 3,
    projectileSpeed: 8,
    projectileColor: 0xff00ff,
    movementPattern: 'stationary' as const
  }
};
