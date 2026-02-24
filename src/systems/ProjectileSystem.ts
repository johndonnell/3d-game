/**
 * ProjectileSystem - Manages all projectiles (player and enemy)
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { EntityManager } from '../core/EntityManager';
import { HealthComponent } from '../components/HealthComponent';
import { RenderSystem } from './RenderSystem';
import { EntityType } from '../types';
import { EnemyProjectile } from '../enemies/EnemyAI';

interface PlayerProjectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  owner: string;
  lifetime?: number;
  mesh?: THREE.Mesh;
  entity?: Entity;
}

export class ProjectileSystem {
  private playerProjectiles: PlayerProjectile[];
  private enemyProjectiles: EnemyProjectile[];
  private entityManager: EntityManager;
  private renderSystem: RenderSystem;

  constructor(entityManager: EntityManager, renderSystem: RenderSystem) {
    this.playerProjectiles = [];
    this.enemyProjectiles = [];
    this.entityManager = entityManager;
    this.renderSystem = renderSystem;
  }

  addPlayerProjectile(projectile: any, mode: 'primary' | 'secondary'): void {
      // Add lifetime to projectile
      projectile.lifetime = 5; // 5 seconds
      this.createPlayerProjectileVisual(projectile, mode);
      this.playerProjectiles.push(projectile);
    }

  addEnemyProjectile(projectile: EnemyProjectile): void {
    this.createEnemyProjectileVisual(projectile);
    this.enemyProjectiles.push(projectile);
  }

  update(deltaTime: number, player: Entity | null): void {
    this.updatePlayerProjectiles(deltaTime);
    this.updateEnemyProjectiles(deltaTime, player);
  }

  private createPlayerProjectileVisual(projectile: PlayerProjectile, mode: 'primary' | 'secondary'): void {
    const projectileEntity = this.entityManager.createEntity(EntityType.PROJECTILE);
    projectileEntity.position.copy(projectile.position);

    let geometry: THREE.BufferGeometry;
    let material: THREE.Material;

    if (mode === 'secondary') {
      geometry = new THREE.SphereGeometry(0.5, 16, 16);
      material = new THREE.MeshStandardMaterial({
        color: 0x00ffff,
        emissive: 0x00ffff,
        emissiveIntensity: 2
      });
    } else {
      geometry = new THREE.SphereGeometry(0.1, 8, 8);
      material = new THREE.MeshStandardMaterial({
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 2
      });
    }

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(projectile.position);
    mesh.renderOrder = 1;

    this.renderSystem.addToScene(mesh);

    projectile.mesh = mesh;
    projectile.entity = projectileEntity;
  }

  private createEnemyProjectileVisual(projectile: EnemyProjectile): void {
    const geometry = new THREE.SphereGeometry(0.15, 8, 8);
    const material = new THREE.MeshStandardMaterial({
      color: projectile.color,
      emissive: projectile.color,
      emissiveIntensity: 2
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(projectile.position);
    mesh.renderOrder = 1;

    this.renderSystem.addToScene(mesh);
    projectile.mesh = mesh;
  }

  private updatePlayerProjectiles(deltaTime: number): void {
    for (let i = this.playerProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.playerProjectiles[i];

      // Update position
      projectile.position.add(projectile.velocity.clone().multiplyScalar(deltaTime));

      if (projectile.mesh) {
        projectile.mesh.position.copy(projectile.position);
      }

      // Check collision with enemies
      const hitEnemy = this.checkProjectileEnemyCollision(projectile);
      if (hitEnemy) {
        const enemyHealth = hitEnemy.getComponent<HealthComponent>('HealthComponent');
        if (enemyHealth) {
          enemyHealth.takeDamage(projectile.damage);
        }

        this.removePlayerProjectile(i);
        continue;
      }

      // Update lifetime
      projectile.lifetime -= deltaTime;

      if (projectile.lifetime <= 0) {
        this.removePlayerProjectile(i);
      }
    }
  }

  private updateEnemyProjectiles(deltaTime: number, player: Entity | null): void {
    if (!player) return;

    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.enemyProjectiles[i];

      // Update position
      projectile.position.add(projectile.velocity.clone().multiplyScalar(deltaTime));

      if (projectile.mesh) {
        projectile.mesh.position.copy(projectile.position);
      }

      // Check collision with player
      const distanceToPlayer = projectile.position.distanceTo(player.position);
      if (distanceToPlayer < 1.0) {
        const playerHealth = player.getComponent<HealthComponent>('HealthComponent');
        if (playerHealth) {
          playerHealth.takeDamage(projectile.damage);
        }

        this.removeEnemyProjectile(i);
        continue;
      }

      // Update lifetime
      projectile.lifetime -= deltaTime;

      if (projectile.lifetime <= 0) {
        this.removeEnemyProjectile(i);
      }
    }
  }

  private checkProjectileEnemyCollision(projectile: PlayerProjectile): Entity | null {
    const enemies = this.entityManager.getEntitiesByType(EntityType.ENEMY);

    for (const enemy of enemies) {
      if (!enemy.active) continue;

      const distance = projectile.position.distanceTo(enemy.position);
      const collisionRadius = 1.0;

      if (distance < collisionRadius) {
        return enemy;
      }
    }

    return null;
  }

  private removePlayerProjectile(index: number): void {
    const projectile = this.playerProjectiles[index];

    if (projectile.mesh) {
      this.renderSystem.removeFromScene(projectile.mesh);
    }
    if (projectile.entity) {
      this.entityManager.destroyEntity(projectile.entity.id);
    }

    this.playerProjectiles.splice(index, 1);
  }

  private removeEnemyProjectile(index: number): void {
    const projectile = this.enemyProjectiles[index];

    if (projectile.mesh) {
      this.renderSystem.removeFromScene(projectile.mesh);
    }

    this.enemyProjectiles.splice(index, 1);
  }

  createMuzzleFlash(position: THREE.Vector3, mode: 'primary' | 'secondary'): void {
    const flashGeometry = new THREE.SphereGeometry(mode === 'secondary' ? 0.15 : 0.08, 8, 8);
    const flashMaterial = new THREE.MeshBasicMaterial({
      color: mode === 'secondary' ? 0x00ffff : 0xff0000,
      transparent: true,
      opacity: 0.8
    });
    const flash = new THREE.Mesh(flashGeometry, flashMaterial);
    flash.position.copy(position);
    this.renderSystem.addToScene(flash);

    setTimeout(() => {
      this.renderSystem.removeFromScene(flash);
    }, 50);
  }
}
