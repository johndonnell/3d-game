/**
 * ProjectileSystem - Manages all projectiles (player and enemy)
 */

import * as THREE from 'three';

/** Free GPU memory of a short-lived effect (its geometry and materials are not shared). */
function disposeDeep(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) m?.dispose();
  });
}
import { Entity } from '../core/Entity';
import { EntityManager } from '../core/EntityManager';
import { HealthComponent } from '../components/HealthComponent';
import { RenderSystem } from './RenderSystem';
import { EntityType } from '../types';
import { EnemyProjectile } from '../enemies/EnemyAI';
import { findLevel, segmentHit, hasLineOfSight } from '../levels/ColliderCache';

interface PlayerProjectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  owner: string;
  weaponId?: string;
  isExplosive?: boolean;
  explosionRadius?: number;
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

      this.createPlayerProjectileVisual(projectile, mode, weaponId);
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

  private createPlayerProjectileVisual(projectile: PlayerProjectile, mode: 'primary' | 'secondary', weaponId?: string): void {
      const projectileEntity = this.entityManager.createEntity(EntityType.PROJECTILE);
      projectileEntity.position.copy(projectile.position);

      let geometry: THREE.BufferGeometry;
      let material: THREE.Material;

      // Laser gun - bright energy projectiles
      if (weaponId === 'laser-gun') {
        if (mode === 'secondary') {
          // Charged shot - large cyan sphere
          geometry = new THREE.SphereGeometry(0.5, 16, 16);
          material = new THREE.MeshStandardMaterial({
            color: 0x00ffff,
            emissive: 0x00ffff,
            emissiveIntensity: 3
          });
        } else {
          // Primary laser - small bright red beam
          geometry = new THREE.SphereGeometry(0.15, 8, 8);
          material = new THREE.MeshStandardMaterial({
            color: 0xff0000,
            emissive: 0xff0000,
            emissiveIntensity: 3
          });
        }
      }
      // Machine gun explosive (secondary)
      else if (weaponId === 'machinegun' && mode === 'secondary') {
        geometry = new THREE.SphereGeometry(0.4, 16, 16);
        material = new THREE.MeshStandardMaterial({
          color: 0xff6600,
          emissive: 0xff6600,
          emissiveIntensity: 2
        });
      }
      // Pistol and Machine Gun bullets
      else {
        geometry = new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8);
        material = new THREE.MeshStandardMaterial({
          color: 0x000000,
          metalness: 0.9,
          roughness: 0.1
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
    // Create teardrop/raindrop shape for acid projectiles
    let geometry: THREE.BufferGeometry;
    
    if (projectile.color === 0x00ff00) {
      // Green acid - teardrop shape oriented towards direction of travel
      const dropGroup = new THREE.Group();
      
      // Top sphere part (rounded end - faces forward toward player)
      const sphereGeometry = new THREE.SphereGeometry(0.15, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      const sphereMesh = new THREE.Mesh(sphereGeometry, new THREE.MeshStandardMaterial({
        color: projectile.color,
        emissive: projectile.color,
        emissiveIntensity: 2,
        transparent: true,
        opacity: 0.9
      }));
      // No rotation - rounded part naturally faces forward (positive Z)
      dropGroup.add(sphereMesh);
      
      // Bottom cone part (pointed end - faces backward away from player)
      const coneGeometry = new THREE.ConeGeometry(0.15, 0.3, 8);
      const coneMesh = new THREE.Mesh(coneGeometry, new THREE.MeshStandardMaterial({
        color: projectile.color,
        emissive: projectile.color,
        emissiveIntensity: 2,
        transparent: true,
        opacity: 0.9
      }));
      coneMesh.position.z = -0.15; // Position behind the sphere (negative Z)
      coneMesh.rotation.x = Math.PI / 2; // Point backward along negative Z axis
      dropGroup.add(coneMesh);
      
      // Orient the droplet to face the direction of travel
      if (projectile.velocity.length() > 0) {
        const direction = projectile.velocity.clone().normalize();
        
        // Calculate rotation to align droplet with velocity
        // The droplet points along +Z by default, so we need to rotate it
        const targetQuaternion = new THREE.Quaternion();
        const up = new THREE.Vector3(0, 1, 0);
        const matrix = new THREE.Matrix4();
        matrix.lookAt(new THREE.Vector3(0, 0, 0), direction, up);
        targetQuaternion.setFromRotationMatrix(matrix);
        
        dropGroup.quaternion.copy(targetQuaternion);
      }
      
      dropGroup.position.copy(projectile.position);
      dropGroup.renderOrder = 1;
      
      this.renderSystem.addToScene(dropGroup);
      projectile.mesh = dropGroup as any;
    } else {
      // Other enemy projectiles - regular sphere
      geometry = new THREE.SphereGeometry(0.15, 8, 8);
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
  }

  private updatePlayerProjectiles(deltaTime: number): void {
    for (let i = this.playerProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.playerProjectiles[i];

      // Update position
      const prev = projectile.position.clone();
      projectile.position.add(projectile.velocity.clone().multiplyScalar(deltaTime));

      // Walls and cover stop shots (swept test, so fast shots cannot tunnel through)
      const wallHit = this.hitWorld(prev, projectile.position);
      if (wallHit) {
        projectile.position.copy(wallHit);
        if (projectile.isExplosive && projectile.explosionRadius) {
          // Pull back slightly so the blast starts on the near side of the wall
          const back = prev.clone().sub(wallHit).normalize().multiplyScalar(0.3);
          this.createExplosion(wallHit.clone().add(back), projectile.explosionRadius, projectile.damage);
        }
        this.removePlayerProjectile(i);
        continue;
      }

      if (projectile.mesh) {
        projectile.mesh.position.copy(projectile.position);
      }

      // Check collision with enemies
      const hitEnemy = this.checkProjectileEnemyCollision(projectile);
      if (hitEnemy) {
        // Handle explosive projectiles
        if (projectile.isExplosive && projectile.explosionRadius) {
          this.createExplosion(projectile.position, projectile.explosionRadius, projectile.damage);
        } else {
          // Normal projectile - damage single enemy
          const enemyHealth = hitEnemy.getComponent<HealthComponent>('HealthComponent');
          if (enemyHealth) {
            enemyHealth.takeDamage(projectile.damage);
          }
        }

        this.removePlayerProjectile(i);
        continue;
      }

      // Update lifetime
      if (projectile.lifetime !== undefined) {
        projectile.lifetime -= deltaTime;

        if (projectile.lifetime <= 0) {
          // Handle explosive projectiles that expire
          if (projectile.isExplosive && projectile.explosionRadius) {
            this.createExplosion(projectile.position, projectile.explosionRadius, projectile.damage);
          }
          
          this.removePlayerProjectile(i);
        }
      }
    }
  }

  private createExplosion(position: THREE.Vector3, radius: number, damage: number): void {
    // Create visual explosion effect
    const explosionGeometry = new THREE.SphereGeometry(radius, 16, 16);
    const explosionMaterial = new THREE.MeshBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0.6
    });
    const explosionMesh = new THREE.Mesh(explosionGeometry, explosionMaterial);
    explosionMesh.position.copy(position);
    this.renderSystem.addToScene(explosionMesh);

    // Animate explosion (expand and fade)
    let scale = 0.1;
    const animateExplosion = () => {
      scale += 0.15;
      explosionMesh.scale.setScalar(scale);
      explosionMaterial.opacity = Math.max(0, 0.6 - scale * 0.3);

      if (scale < 2) {
        requestAnimationFrame(animateExplosion);
      } else {
        this.renderSystem.removeFromScene(explosionMesh);
        disposeDeep(explosionMesh);
      }
    };
    animateExplosion();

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
  }

  private updateEnemyProjectiles(deltaTime: number, player: Entity | null): void {
    if (!player) return;

    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.enemyProjectiles[i];

      // Update position
      const prev = projectile.position.clone();
      projectile.position.add(projectile.velocity.clone().multiplyScalar(deltaTime));

      // Walls and cover stop enemy shots too
      if (this.hitWorld(prev, projectile.position)) {
        this.removeEnemyProjectile(i);
        continue;
      }

      if (projectile.mesh) {
        projectile.mesh.position.copy(projectile.position);
        
        // Update rotation for droplet projectiles to face direction of travel
        if (projectile.color === 0x00ff00 && projectile.velocity.length() > 0) {
          const direction = projectile.velocity.clone().normalize();
          const targetQuaternion = new THREE.Quaternion();
          const up = new THREE.Vector3(0, 1, 0);
          const matrix = new THREE.Matrix4();
          matrix.lookAt(new THREE.Vector3(0, 0, 0), direction, up);
          targetQuaternion.setFromRotationMatrix(matrix);
          projectile.mesh.quaternion.copy(targetQuaternion);
        }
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
    const enemies = this.entityManager.getEntitiesByType(EntityType.ENEMY);

    for (const enemy of enemies) {
      if (!enemy.active) continue;

      // Calculate distance in XZ plane (horizontal)
      const dx = projectile.position.x - enemy.position.x;
      const dz = projectile.position.z - enemy.position.z;
      const horizontalDistance = Math.sqrt(dx * dx + dz * dz);
      
      // Check vertical distance (Y axis)
      const dy = Math.abs(projectile.position.y - enemy.position.y);
      
      // Collision radius and height tolerance
      const collisionRadius = 1.0;
      const heightTolerance = 1.0; // Allow hits within 1 unit vertically
      
      if (horizontalDistance < collisionRadius && dy < heightTolerance) {
        return enemy;
      }
    }

    return null;
  }

  private removePlayerProjectile(index: number): void {
    const projectile = this.playerProjectiles[index];

    if (projectile.mesh) {
      this.renderSystem.removeFromScene(projectile.mesh);
      disposeDeep(projectile.mesh);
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
      disposeDeep(projectile.mesh);
    }

    this.enemyProjectiles.splice(index, 1);
  }

  createMuzzleFlash(position: THREE.Vector3, mode: 'primary' | 'secondary', weaponId?: string): void {
    let color: number;
    let size: number;

    // Weapon-specific muzzle flash colors
    if (weaponId === 'laser-gun') {
      color = mode === 'secondary' ? 0x00ffff : 0xff0000; // Cyan for charged, red for primary
      size = mode === 'secondary' ? 0.2 : 0.1;
      
      // Spherical flash for laser gun
      const flashGeometry = new THREE.SphereGeometry(size, 8, 8);
      const flashMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.8
      });
      const flash = new THREE.Mesh(flashGeometry, flashMaterial);
      flash.position.copy(position);
      this.renderSystem.addToScene(flash);

      setTimeout(() => {
        this.renderSystem.removeFromScene(flash);
        disposeDeep(flash);
      }, 50);
    } else {
      // Star-shaped flash for pistol and machine gun
      color = weaponId === 'machinegun' && mode === 'secondary' ? 0xff6600 : 0xffffff;
      size = mode === 'secondary' ? 0.15 : 0.08;
      
      const starFlash = this.createStarFlash(color, size);
      starFlash.position.copy(position);
      
      // Rotate randomly for variety
      starFlash.rotation.z = Math.random() * Math.PI * 2;
      
      this.renderSystem.addToScene(starFlash);

      setTimeout(() => {
        this.renderSystem.removeFromScene(starFlash);
        disposeDeep(starFlash);
      }, 50);
    }
  }

  private createStarFlash(color: number, size: number): THREE.Group {
    const flashGroup = new THREE.Group();
    
    // Create star shape with multiple rays
    const rayCount = 8;
    const rayLength = size * 2;
    const rayWidth = size * 0.3;
    
    for (let i = 0; i < rayCount; i++) {
      const angle = (i / rayCount) * Math.PI * 2;
      
      // Create elongated diamond/ray shape
      const rayShape = new THREE.Shape();
      rayShape.moveTo(0, 0);
      rayShape.lineTo(rayWidth / 2, rayLength * 0.3);
      rayShape.lineTo(0, rayLength);
      rayShape.lineTo(-rayWidth / 2, rayLength * 0.3);
      rayShape.closePath();
      
      const rayGeometry = new THREE.ShapeGeometry(rayShape);
      const rayMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
      });
      
      const ray = new THREE.Mesh(rayGeometry, rayMaterial);
      ray.rotation.z = angle;
      flashGroup.add(ray);
    }
    
    // Add bright center circle
    const centerGeometry = new THREE.CircleGeometry(size * 0.5, 16);
    const centerMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0
    });
    const center = new THREE.Mesh(centerGeometry, centerMaterial);
    flashGroup.add(center);
    
    // Set render order
    flashGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.renderOrder = 1000;
      }
    });
    
    return flashGroup;
  }
}
