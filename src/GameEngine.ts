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
  }

  private createWeaponModel(): void {
    // Create a laser pistol model
    this.weaponModel = new THREE.Group();
    
    // Main pistol body (slide)
    const slideGeometry = new THREE.BoxGeometry(0.15, 0.06, 0.04);
    const slideMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.9,
      roughness: 0.2
    });
    const slide = new THREE.Mesh(slideGeometry, slideMaterial);
    slide.position.set(0, 0, 0);
    this.weaponModel.add(slide);
    
    // Barrel
    const barrelGeometry = new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8);
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 1.0,
      roughness: 0.1
    });
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.13, 0, 0);
    this.weaponModel.add(barrel);
    
    // Grip/Handle
    const gripGeometry = new THREE.BoxGeometry(0.04, 0.12, 0.04);
    const gripMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.3,
      roughness: 0.8
    });
    const grip = new THREE.Mesh(gripGeometry, gripMaterial);
    grip.position.set(-0.03, -0.08, 0);
    this.weaponModel.add(grip);
    
    // Trigger guard
    const triggerGuardGeometry = new THREE.BoxGeometry(0.03, 0.04, 0.02);
    const triggerGuardMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x3a3a3a,
      metalness: 0.8,
      roughness: 0.3
    });
    const triggerGuard = new THREE.Mesh(triggerGuardGeometry, triggerGuardMaterial);
    triggerGuard.position.set(0.01, -0.04, 0);
    this.weaponModel.add(triggerGuard);
    
    // Energy panel - LEFT side (glowing cyan)
    const energyPanelLeftGeometry = new THREE.BoxGeometry(0.12, 0.04, 0.002);
    const energyPanelLeftMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 2,
      metalness: 0.5,
      roughness: 0.2
    });
    const energyPanelLeft = new THREE.Mesh(energyPanelLeftGeometry, energyPanelLeftMaterial);
    energyPanelLeft.position.set(0.02, 0.01, 0.021);
    this.weaponModel.add(energyPanelLeft);
    
    // Energy panel - RIGHT side (glowing cyan)
    const energyPanelRightGeometry = new THREE.BoxGeometry(0.12, 0.04, 0.002);
    const energyPanelRightMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 2,
      metalness: 0.5,
      roughness: 0.2
    });
    const energyPanelRight = new THREE.Mesh(energyPanelRightGeometry, energyPanelRightMaterial);
    energyPanelRight.position.set(0.02, 0.01, -0.021);
    this.weaponModel.add(energyPanelRight);
    
    // Front sight
    const sightGeometry = new THREE.BoxGeometry(0.01, 0.015, 0.01);
    const sightMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x4a4a4a,
      metalness: 0.7,
      roughness: 0.3
    });
    const sight = new THREE.Mesh(sightGeometry, sightMaterial);
    sight.position.set(0.12, 0.04, 0);
    this.weaponModel.add(sight);
    
    // Set render order to always render on top
    this.weaponModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.renderOrder = 999;
        child.material.depthTest = false;
        child.material.depthWrite = false;
      }
    });
    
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
    
    // Fire position is from weapon barrel tip
    const firePosition = this.renderSystem.camera.position.clone();
    
    // Offset to weapon position (right side, slightly down, forward)
    const rightOffset = new THREE.Vector3(0.3, -0.2, -0.5);
    rightOffset.applyQuaternion(this.renderSystem.camera.quaternion);
    firePosition.add(rightOffset);
    
    // Add forward offset for barrel tip
    firePosition.add(direction.clone().multiplyScalar(0.3));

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
