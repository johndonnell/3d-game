/**
 * GameEngine - Main game engine coordinating all systems
 */

import * as THREE from 'three';
import { EntityManager } from './core/EntityManager';
import { PhysicsSystem } from './systems/PhysicsSystem';
import { InputSystem } from './systems/InputSystem';
import { AudioSystem } from './systems/AudioSystem';
import { RenderSystem } from './systems/RenderSystem';
import { LevelManager } from './levels/LevelManager';
import { Entity } from './core/Entity';
import { HealthComponent } from './components/HealthComponent';
import { MovementComponent } from './components/MovementComponent';
import { WeaponComponent } from './components/WeaponComponent';
import { CollisionComponent } from './components/CollisionComponent';
import { Weapon } from './weapons/Weapon';
import { GameState, EntityType, AmmoType } from './types';

export class GameEngine {
  private entityManager: EntityManager;
  private physicsSystem: PhysicsSystem;
  private inputSystem: InputSystem;
  private audioSystem: AudioSystem;
  private renderSystem: RenderSystem;
  private levelManager: LevelManager;
  private gameState: GameState;
  private lastTime: number;
  private animationFrameId: number | null;
  private player: Entity | null;
  private cameraYaw: number;
  private cameraPitch: number;
  private weaponModel: THREE.Group | null;

  constructor() {
    this.entityManager = new EntityManager();
    this.physicsSystem = new PhysicsSystem(this.entityManager);
    this.inputSystem = new InputSystem();
    this.audioSystem = new AudioSystem();
    this.renderSystem = new RenderSystem();
    this.levelManager = new LevelManager(this.renderSystem);
    this.gameState = GameState.MENU;
    this.lastTime = 0;
    this.animationFrameId = null;
    this.player = null;
    this.cameraYaw = 0;
    this.cameraPitch = 0;
    this.weaponModel = null;
  }

  async initialize(canvas: HTMLCanvasElement): Promise<void> {
    this.renderSystem.initialize(canvas);
    this.inputSystem.initialize(canvas);
    this.audioSystem.initialize();
  }

  createPlayer(): void {
    const level = this.levelManager.getCurrentLevel();
    if (!level || level.spawnPoints.length === 0) {
      console.error('No spawn point available for player');
      return;
    }

    const spawnPoint = level.spawnPoints[0];
    
    // Create player entity
    this.player = this.entityManager.createEntity(EntityType.PLAYER);
    
    // Add health component
    const health = new HealthComponent(100, 100, 0, 100);
    this.player.addComponent(health);
    
    // Add movement component
    const movement = new MovementComponent(5, 7.5, 2.5);
    this.player.addComponent(movement);
    
    // Add collision component
    const collision = new CollisionComponent(
      new THREE.Box3(
        new THREE.Vector3(-0.5, 0, -0.5),
        new THREE.Vector3(0.5, 1.8, 0.5)
      )
    );
    this.player.addComponent(collision);
    
    // Create laser gun with fire modes
    const laserGun = new Weapon(
      'laser-gun',
      'Laser Gun',
      AmmoType.ENERGY,
      25, // damage
      3, // 3 shots per second
      100, // projectile speed
      {
        type: 'single',
        projectilesPerShot: 1,
        spreadAngle: 0,
        ammoPerShot: 1,
      },
      {
        type: 'charged',
        projectilesPerShot: 1,
        spreadAngle: 0,
        ammoPerShot: 10,
      }
    );
    
    // Create ammunition map
    const ammunition = new Map<AmmoType, number>();
    ammunition.set(AmmoType.ENERGY, 100);
    
    // Add weapon component with weapons and ammo
    const weaponComponent = new WeaponComponent([laserGun], ammunition);
    this.player.addComponent(weaponComponent);
    
    // Set player position
    this.player.position.copy(spawnPoint.position);
    this.player.rotation.copy(spawnPoint.rotation);
    
    // Position camera
    this.renderSystem.camera.position.copy(spawnPoint.position);
    this.renderSystem.camera.position.y += 1.6; // Eye height
    
    // Create weapon model
    this.createWeaponModel();
    
    // Spawn enemies from level data
    this.spawnEnemies();
  }

  private spawnEnemies(): void {
    const level = this.levelManager.getCurrentLevel();
    if (!level) return;

    // Spawn enemies from level data
    for (const enemyData of level.enemies) {
      this.createEnemy(enemyData.position);
    }
  }

  private createEnemy(position: THREE.Vector3): Entity {
    // Create enemy entity
    const enemy = this.entityManager.createEntity(EntityType.ENEMY);
    enemy.position.copy(position);
    
    // Add health component
    const health = new HealthComponent(50, 50, 0, 0);
    enemy.addComponent(health);
    
    // Create visual representation
    const enemyGeometry = new THREE.BoxGeometry(1, 2, 1);
    const enemyMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xff0000,
      metalness: 0.3,
      roughness: 0.7
    });
    const enemyMesh = new THREE.Mesh(enemyGeometry, enemyMaterial);
    enemyMesh.position.copy(position);
    enemyMesh.position.y += 1; // Center at position
    this.renderSystem.addToScene(enemyMesh);
    
    // Store mesh reference on entity for updates
    (enemy as any).mesh = enemyMesh;
    
    return enemy;
  }

  private createWeaponModel(): void {
    // Create a laser pistol model
    this.weaponModel = new THREE.Group();
    
    // Main pistol body (slide) - oriented along Z axis (pointing forward)
    const slideGeometry = new THREE.BoxGeometry(0.06, 0.08, 0.25);
    const slideMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.9,
      roughness: 0.2
    });
    const slide = new THREE.Mesh(slideGeometry, slideMaterial);
    slide.position.set(0, 0, -0.05);
    this.weaponModel.add(slide);
    
    // Barrel extending from front
    const barrelGeometry = new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8);
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 1.0,
      roughness: 0.1
    });
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.01, -0.21);
    this.weaponModel.add(barrel);
    
    // Grip/Handle (vertical rectangle below body)
    const gripGeometry = new THREE.BoxGeometry(0.05, 0.15, 0.05);
    const gripMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.3,
      roughness: 0.8
    });
    const grip = new THREE.Mesh(gripGeometry, gripMaterial);
    grip.position.set(0, -0.11, 0.05);
    this.weaponModel.add(grip);
    
    // Glowing energy strip on LEFT side
    const glowLeftGeometry = new THREE.BoxGeometry(0.001, 0.03, 0.18);
    const glowLeftMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 3
    });
    const glowLeft = new THREE.Mesh(glowLeftGeometry, glowLeftMaterial);
    glowLeft.position.set(-0.031, 0.01, -0.05);
    this.weaponModel.add(glowLeft);
    
    // Glowing energy strip on RIGHT side
    const glowRightGeometry = new THREE.BoxGeometry(0.001, 0.03, 0.18);
    const glowRightMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 3
    });
    const glowRight = new THREE.Mesh(glowRightGeometry, glowRightMaterial);
    glowRight.position.set(0.031, 0.01, -0.05);
    this.weaponModel.add(glowRight);
    
    // Set render order to always render on top
    this.weaponModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.renderOrder = 999;
        child.material.depthTest = false;
        child.material.depthWrite = false;
      }
    });
    
    // Scale up the entire weapon
    this.weaponModel.scale.set(2, 2, 2);
    
    // Add to scene (we'll position it manually each frame)
    this.renderSystem.addToScene(this.weaponModel);
  }

  start(): void {
    this.gameState = GameState.PLAYING;
    this.lastTime = performance.now();
    this.gameLoop();
  }

  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private gameLoop = (): void => {
    const currentTime = performance.now();
    const deltaTime = (currentTime - this.lastTime) / 1000; // Convert to seconds
    this.lastTime = currentTime;

    this.update(deltaTime);
    this.render();

    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  };

  update(deltaTime: number): void {
    if (this.gameState !== GameState.PLAYING) return;

    // Update input (clears just-pressed keys)
    this.inputSystem.update();

    // Handle player input
    if (this.player) {
      this.handlePlayerInput(deltaTime);
    }

    // Update projectiles
    this.updateProjectiles(deltaTime);

    // Update entities
    this.entityManager.update(deltaTime);

    // Update physics
    this.physicsSystem.update(deltaTime);

    // Update camera to follow player
    if (this.player) {
      this.updateCamera();
      // Reset mouse delta after using it
      this.inputSystem.resetMouseDelta();
    }

    // Check game over condition
    this.checkGameOver();
  }

  private handlePlayerInput(deltaTime: number): void {
    if (!this.player) return;

    const movement = this.player.getComponent<MovementComponent>('MovementComponent');
    if (!movement) return;

    // Reset velocity for this frame
    movement.velocity.x = 0;
    movement.velocity.z = 0;

    // Movement
    const moveDirection = new THREE.Vector3();
    
    if (this.inputSystem.isKeyPressed('KeyW')) {
      moveDirection.z -= 1;
    }
    if (this.inputSystem.isKeyPressed('KeyS')) {
      moveDirection.z += 1;
    }
    if (this.inputSystem.isKeyPressed('KeyA')) {
      moveDirection.x -= 1;
    }
    if (this.inputSystem.isKeyPressed('KeyD')) {
      moveDirection.x += 1;
    }

    // Running
    const isRunning = this.inputSystem.isKeyPressed('ShiftLeft');
    movement.run(isRunning);

    // Crouching
    const isCrouching = this.inputSystem.isKeyPressed('KeyC');
    movement.crouch(isCrouching);

    // Apply movement if there's input
    if (moveDirection.length() > 0) {
      moveDirection.normalize();
      
      // Apply camera yaw rotation to movement direction
      // This makes W move forward in camera direction, A/D strafe left/right
      const rotatedDirection = new THREE.Vector3();
      const cosYaw = Math.cos(this.cameraYaw);
      const sinYaw = Math.sin(this.cameraYaw);
      
      rotatedDirection.x = moveDirection.x * cosYaw + moveDirection.z * sinYaw;
      rotatedDirection.z = moveDirection.z * cosYaw - moveDirection.x * sinYaw;
      
      movement.move(rotatedDirection);
    }

    // Jumping
    if (this.inputSystem.isKeyPressed('Space')) {
      movement.jump();
    }

    // Weapon firing
    const weaponComponent = this.player.getComponent<WeaponComponent>('WeaponComponent');
    if (weaponComponent) {
      // Primary fire (left mouse button)
      if (this.inputSystem.isKeyPressed('Mouse0')) {
        this.fireWeapon(weaponComponent, 'primary');
      }
      
      // Secondary fire (right mouse button)
      if (this.inputSystem.isKeyPressed('Mouse2')) {
        this.fireWeapon(weaponComponent, 'secondary');
      }
    }

    // Apply gravity
    const groundLevel = 0; // Floor is at y=0
    const playerHeight = movement.isCrouching ? movement.crouchingHeight : movement.standingHeight;
    
    if (this.player.position.y > groundLevel + playerHeight / 2) {
      // Player is in the air, apply gravity
      movement.velocity.y += this.physicsSystem.gravity.y * deltaTime;
      movement.isGrounded = false;
    } else {
      // Player is on the ground
      this.player.position.y = groundLevel + playerHeight / 2;
      movement.velocity.y = 0;
      movement.isGrounded = true;
    }

    // Apply movement to player position
    this.player.position.add(movement.velocity.clone().multiplyScalar(deltaTime));
    
    // Clamp player to stay within level bounds
    const levelBounds = 24; // Walls are at ±25
    this.player.position.x = Math.max(-levelBounds, Math.min(levelBounds, this.player.position.x));
    this.player.position.z = Math.max(-levelBounds, Math.min(levelBounds, this.player.position.z));
  }

  private updateCamera(): void {
    if (!this.player) return;

    // Update camera position to player position + eye height
    this.renderSystem.camera.position.copy(this.player.position);
    this.renderSystem.camera.position.y += 1.6;

    // Update camera rotation based on mouse movement
    const mouseDelta = this.inputSystem.getMouseDelta();
    const sensitivity = 0.002;
    
    // Update yaw (horizontal rotation) and pitch (vertical rotation)
    this.cameraYaw -= mouseDelta.x * sensitivity;
    this.cameraPitch -= mouseDelta.y * sensitivity;
    
    // Clamp pitch to prevent over-rotation
    this.cameraPitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.cameraPitch));
    
    // Apply rotation using quaternion to avoid gimbal lock
    const pitchQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.cameraPitch);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.cameraYaw);
    
    this.renderSystem.camera.quaternion.copy(yawQuat).multiply(pitchQuat);
    
    // Update weapon position to follow camera
    if (this.weaponModel) {
      // Position weapon relative to camera
      const weaponOffset = new THREE.Vector3(0.3, -0.3, -0.5);
      weaponOffset.applyQuaternion(this.renderSystem.camera.quaternion);
      
      this.weaponModel.position.copy(this.renderSystem.camera.position);
      this.weaponModel.position.add(weaponOffset);
      
      // Match weapon rotation to camera
      this.weaponModel.quaternion.copy(this.renderSystem.camera.quaternion);
    }
  }

  private fireWeapon(weaponComponent: WeaponComponent, mode: 'primary' | 'secondary'): void {
    if (!this.player) return;

    // Get firing direction from camera
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyQuaternion(this.renderSystem.camera.quaternion);
    
    // Calculate fire position from weapon barrel tip
    // Weapon is at offset (0.3, -0.3, -0.5) from camera, scaled 2x
    // Barrel extends to approximately z = -0.25 in weapon space, scaled = -0.5
    const weaponOffset = new THREE.Vector3(0.3, -0.3, -0.5);
    weaponOffset.applyQuaternion(this.renderSystem.camera.quaternion);
    
    const firePosition = this.renderSystem.camera.position.clone();
    firePosition.add(weaponOffset);
    
    // Add barrel tip offset (forward from weapon position)
    // Barrel is at -0.5 in weapon local space, need to go further forward
    const barrelTipOffset = direction.clone().multiplyScalar(1.2);
    firePosition.add(barrelTipOffset);

    // Fire the weapon
    const projectiles = mode === 'primary' 
      ? weaponComponent.firePrimary(firePosition, direction, this.player.id)
      : weaponComponent.fireSecondary(firePosition, direction, this.player.id);

    if (projectiles) {
      // Create visual projectiles
      for (const projectile of projectiles) {
        this.createProjectileVisual(projectile, mode);
      }
      
      // Add muzzle flash effect
      this.createMuzzleFlash(firePosition, mode);
    }
  }

  private createMuzzleFlash(position: THREE.Vector3, mode: 'primary' | 'secondary'): void {
    // Create a brief flash at the muzzle
    const flashGeometry = new THREE.SphereGeometry(mode === 'secondary' ? 0.15 : 0.08, 8, 8);
    const flashMaterial = new THREE.MeshBasicMaterial({ 
      color: mode === 'secondary' ? 0x00ffff : 0xff0000,
      transparent: true,
      opacity: 0.8
    });
    const flash = new THREE.Mesh(flashGeometry, flashMaterial);
    flash.position.copy(position);
    this.renderSystem.addToScene(flash);
    
    // Remove flash after a short time
    setTimeout(() => {
      this.renderSystem.removeFromScene(flash);
    }, 50);
  }

  private createProjectileVisual(projectile: any, mode: 'primary' | 'secondary'): void {
    // Create projectile entity
    const projectileEntity = this.entityManager.createEntity(EntityType.PROJECTILE);
    projectileEntity.position.copy(projectile.position);

    // Create visual mesh
    let geometry: THREE.BufferGeometry;
    let material: THREE.Material;
    
    if (mode === 'secondary') {
      // Large energy ball for charged shot
      geometry = new THREE.SphereGeometry(0.5, 16, 16);
      material = new THREE.MeshStandardMaterial({ 
        color: 0x00ffff,
        emissive: 0x00ffff,
        emissiveIntensity: 2
      });
    } else {
      // Small laser beam for primary fire
      geometry = new THREE.SphereGeometry(0.1, 8, 8);
      material = new THREE.MeshStandardMaterial({ 
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 2
      });
    }
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(projectile.position);
    
    // Set render order lower than weapon (999) so weapon always renders on top
    mesh.renderOrder = 1;
    
    this.renderSystem.addToScene(mesh);
    
    // Store projectile data
    projectile.mesh = mesh;
    projectile.entity = projectileEntity;
    projectile.lifetime = 5; // 5 seconds
    
    // Add to active projectiles list
    if (!this.activeProjectiles) {
      this.activeProjectiles = [];
    }
    this.activeProjectiles.push(projectile);
  }

  private activeProjectiles: any[] = [];

  private updateProjectiles(deltaTime: number): void {
    if (!this.activeProjectiles) return;

    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.activeProjectiles[i];
      
      // Update position
      projectile.position.add(projectile.velocity.clone().multiplyScalar(deltaTime));
      
      if (projectile.mesh) {
        projectile.mesh.position.copy(projectile.position);
      }
      
      // Check collision with enemies
      const hitEnemy = this.checkProjectileEnemyCollision(projectile);
      if (hitEnemy) {
        // Damage enemy
        const enemyHealth = hitEnemy.getComponent<HealthComponent>('HealthComponent');
        if (enemyHealth) {
          enemyHealth.takeDamage(projectile.damage);
          
          // Check if enemy died
          if (enemyHealth.health <= 0) {
            this.destroyEnemy(hitEnemy);
          }
        }
        
        // Remove projectile
        if (projectile.mesh) {
          this.renderSystem.removeFromScene(projectile.mesh);
        }
        if (projectile.entity) {
          this.entityManager.destroyEntity(projectile.entity.id);
        }
        this.activeProjectiles.splice(i, 1);
        continue;
      }
      
      // Update lifetime
      projectile.lifetime -= deltaTime;
      
      // Remove if expired
      if (projectile.lifetime <= 0) {
        if (projectile.mesh) {
          this.renderSystem.removeFromScene(projectile.mesh);
        }
        if (projectile.entity) {
          this.entityManager.destroyEntity(projectile.entity.id);
        }
        this.activeProjectiles.splice(i, 1);
      }
    }
  }

  private checkProjectileEnemyCollision(projectile: any): Entity | null {
    const enemies = this.entityManager.getEntitiesByType(EntityType.ENEMY);
    
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      
      // Simple distance check (sphere collision)
      const distance = projectile.position.distanceTo(enemy.position);
      const collisionRadius = 1.0; // Enemy size
      
      if (distance < collisionRadius) {
        return enemy;
      }
    }
    
    return null;
  }

  private destroyEnemy(enemy: Entity): void {
    // Remove visual mesh
    if ((enemy as any).mesh) {
      this.renderSystem.removeFromScene((enemy as any).mesh);
    }
    
    // Deactivate entity
    enemy.active = false;
    this.entityManager.destroyEntity(enemy.id);
  }

  render(): void {
    this.renderSystem.render();
  }

  private checkGameOver(): void {
    if (!this.player) return;
    
    const health = this.player.getComponent<HealthComponent>('health');
    if (health && health.health <= 0) {
      this.gameState = GameState.GAME_OVER;
      console.log('Game Over!');
    }
  }

  getPlayer(): Entity | null {
    return this.player;
  }

  getGameState(): GameState {
    return this.gameState;
  }

  setGameState(state: GameState): void {
    this.gameState = state;
  }

  getEntityManager(): EntityManager {
    return this.entityManager;
  }

  getLevelManager(): LevelManager {
    return this.levelManager;
  }

  getInputSystem(): InputSystem {
    return this.inputSystem;
  }

  getPhysicsSystem(): PhysicsSystem {
    return this.physicsSystem;
  }

  getAudioSystem(): AudioSystem {
    return this.audioSystem;
  }

  getRenderSystem(): RenderSystem {
    return this.renderSystem;
  }
}
