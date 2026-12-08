/**
 * GameEngine - Main game engine coordinating all systems
 */

import * as THREE from 'three';
import { EntityManager } from './core/EntityManager';
import { PhysicsSystem } from './systems/PhysicsSystem';
import { InputSystem } from './systems/InputSystem';
import { AudioSystem } from './systems/AudioSystem';
import { RenderSystem } from './systems/RenderSystem';
import { ProjectileSystem } from './systems/ProjectileSystem';
import { HUDSystem } from './systems/HUDSystem';
import { DropSystem } from './systems/DropSystem';
import { LevelManager } from './levels/LevelManager';
import { Entity } from './core/Entity';
import { HealthComponent } from './components/HealthComponent';
import { MovementComponent } from './components/MovementComponent';
import { WeaponComponent } from './components/WeaponComponent';
import { CollisionComponent } from './components/CollisionComponent';
import { WeaponModel } from './weapons/WeaponModel';
import { LevelPhysics } from './levels/LevelPhysics';
import { WeaponSounds } from './audio/WeaponSounds';
import { WeaponFactory } from './weapons/WeaponFactory';
import { EnemyAI } from './enemies/EnemyAI';
import { EnemyFactory } from './enemies/EnemyFactory';
import { GameState, EntityType } from './types';
import { PathfindingSystem } from './wallcrawling/PathfindingSystem';
import { getCreatureKit } from './enemies/CreatureKit';
import { updateGruntRig, triggerAttack, triggerHit, triggerDeath, isDeathComplete } from './enemies/GruntRig';
import { prefersReducedMotion } from './hud/HUDStyles';
import { CameraShake, blastTrauma } from './effects/CameraShake';
import { ROCKET_LAUNCHER_ID } from './weapons/definitions/RocketLauncher';

/** Seconds after a rocket leaves before the hands start loading the next one. */
const ROCKET_AUTO_RELOAD_DELAY = 0.4;
const _shakeQ = new THREE.Quaternion();
const _shakeE = new THREE.Euler(0, 0, 0, 'YXZ');

/** Length of the death camera beat, in seconds, before the game over screen takes over. */
export const DEATH_BEAT_SECONDS = 1.0;

/** What the game over screen reports about the run that just ended. */
export interface RunStats {
  kills: number;
  timeSeconds: number;
  shotsFired: number;
}

// Scratch vector for the per-enemy loop (avoids garbage every frame)
const _dirToPlayer = new THREE.Vector3();
const _idleInput = { state: 'idle' as const, speed: 0, moveAngle: 0, aimPitch: 0, peekSide: 0 };

export class GameEngine {
  private entityManager: EntityManager;
  private physicsSystem: PhysicsSystem;
  private inputSystem: InputSystem;
  private audioSystem: AudioSystem;
  private renderSystem: RenderSystem;
  private projectileSystem: ProjectileSystem;
  private hudSystem: HUDSystem;
  private dropSystem: DropSystem;
  private levelManager: LevelManager;
  private pathfindingSystem: PathfindingSystem | null;
  private gameState: GameState;
  private lastTime: number;
  private animationFrameId: number | null;
  private player: Entity | null;
  private cameraYaw: number;
  private cameraPitch: number;
  private weaponModel: WeaponModel | null;
  private levelPhysics: LevelPhysics | null = null;
  private sounds: WeaponSounds | null = null;
  private lastEquippedId: string | null = null;
  private lastShakeTime = 0;
  private onLadder = false;
  private reloadKeyHeld = false;
  private readonly shake = new CameraShake();
  /** runTime of the last rocket launch (the auto-reload waits for the recoil to settle). */
  private lastRocketTime = -Infinity;
  private enemyAIs: EnemyAI[];
  private lastPlayerPosition: THREE.Vector3;

  // ---- Run state (game over / retry) ----
  /** Called once when the player dies. The UI shows the game over screen from here. */
  onGameOver: ((stats: RunStats) => void) | null = null;
  private runTime = 0;
  private shotsFired = 0;
  private deathTime = 0;
  private deathCamPos = new THREE.Vector3();
  private deathCamDrop = 0;
  private deathRollSign = 1;

  constructor() {
    this.entityManager = new EntityManager();
    this.physicsSystem = new PhysicsSystem(this.entityManager);
    this.inputSystem = new InputSystem();
    this.audioSystem = new AudioSystem();
    this.renderSystem = new RenderSystem();
    this.projectileSystem = new ProjectileSystem(this.entityManager, this.renderSystem);
    this.hudSystem = new HUDSystem();
    this.dropSystem = new DropSystem(this.renderSystem);
    this.levelManager = new LevelManager(this.renderSystem);
    this.pathfindingSystem = null;
    this.gameState = GameState.MENU;
    this.lastTime = 0;
    this.animationFrameId = null;
    this.player = null;
    this.cameraYaw = 0;
    this.cameraPitch = 0;
    this.weaponModel = null;
    this.enemyAIs = [];
    this.lastPlayerPosition = new THREE.Vector3();
    // Explosions rattle the camera, more the closer they are
    this.projectileSystem.onExplosion = (e) => {
      const cam = this.renderSystem.camera;
      this.shake.add(blastTrauma(cam.position.distanceTo(e.position), e.radius) * (e.rocket ? 1 : 0.5));
    };
  }

  async initialize(canvas: HTMLCanvasElement): Promise<void> {
    this.renderSystem.initialize(canvas);
    this.inputSystem.initialize(canvas);
    this.audioSystem.initialize();
    // Procedural weapon/impact sounds, rendered in the background
    const actx = this.audioSystem.audioContext;
    const sfx = this.audioSystem.getSfxOutput();
    if (actx && sfx) {
      this.sounds = new WeaponSounds(actx, sfx);
      void this.sounds.load();
      this.projectileSystem.onImpactSound = (kind, pos) => {
        if (!this.sounds) return;
        if (kind === 'explosion') this.sounds.explosion(pos);
        else this.sounds.impact(kind, pos);
      };
      this.projectileSystem.onRocketExplosionSound = (pos) => this.sounds?.rocketExplosion(pos);
      this.projectileSystem.onRocketLaunched = (pos) => this.sounds?.rocketFlight(pos) ?? null;
    }
    this.hudSystem.initialize();
  }

  createPlayer(): void {
    const level = this.levelManager.getCurrentLevel();
    if (!level || level.spawnPoints.length === 0) {
      console.error('No spawn point available for player');
      return;
    }

    const spawnPoint = level.spawnPoints[0];
    this.levelPhysics = new LevelPhysics(level);
    
    // Create player entity
    this.player = this.entityManager.createEntity(EntityType.PLAYER);
    
    // Add health component
    const health = new HealthComponent(100, 100);
    health.shieldRegen = true; // shield refills 5 s after the last hit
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
    
    // Add weapon component with starting loadout
    const loadout = WeaponFactory.createStartingLoadout();
    const weaponComponent = new WeaponComponent(loadout.weapons, loadout.ammunition);
    this.player.addComponent(weaponComponent);
    
    // Set player position
    this.player.position.copy(spawnPoint.position);
    this.player.rotation.copy(spawnPoint.rotation);
    
    // Position camera
    this.renderSystem.camera.position.copy(spawnPoint.position);
    this.renderSystem.camera.position.y += 0.7; // Eye height (centre 0.9 + 0.7 = 1.6m)
    
    // Create weapon model matching the active weapon
    const activeWeapon = weaponComponent.getActiveWeapon();
    const initialWeaponId = activeWeapon ? activeWeapon.id : 'laser-gun';
    this.weaponModel = new WeaponModel(initialWeaponId);
    this.renderSystem.setViewModel(this.weaponModel.getRenderer());
    
    // Spawn enemies from level data
    this.spawnEnemies();
  }

  private spawnEnemies(): void {
    const level = this.levelManager.getCurrentLevel();
    if (!level) return;

    // Initialize pathfinding system (the level is static, so a retry reuses the graph)
    if (!this.pathfindingSystem) {
      this.pathfindingSystem = new PathfindingSystem(this.renderSystem.scene);
      this.pathfindingSystem.buildSurfaceGraph();
    }

    // Store player reference in scene for pathfinding
    this.renderSystem.scene.userData.player = this.player;

    // Spawn enemies from level data
    for (const enemyData of level.enemies) {
      const { entity, ai, mesh } = EnemyFactory.createEnemy(
        this.entityManager,
        enemyData.position,
        enemyData.type
      );

      // Store mesh reference
      (entity as any).mesh = mesh;
      this.renderSystem.addToScene(mesh);

      // Initialize wall-crawling for the AI
      ai.initializeWallCrawling(this.renderSystem.scene, this.pathfindingSystem);

      // Request initial path to player
      if (this.player) {
        ai.requestPathToPlayer(this.player.position);
      }

      // Store AI (bugs see the shared list so they keep apart)
      ai.neighbors = this.enemyAIs;
      this.enemyAIs.push(ai);
    }

    // Store initial player position
    if (this.player) {
      this.lastPlayerPosition.copy(this.player.position);
    }
  }

  /**
   * Compile every shader and draw every gun once while the title screen is up.
   * Without this the first shot, first enemy spit and first weapon switch each
   * stall for 25-250 ms while the GPU driver compiles a new program.
   */
  prewarm(): void {
    const rs = this.renderSystem;
    const renderer = rs.renderer;
    if (!renderer) return;
    // Temporarily show pooled / culled things (spit drops, far bugs, shells) and
    // turn off frustum culling, so one real frame draws everything once: that
    // compiles every shader for the real render target and uploads every
    // texture (including each bug's bone texture) before play starts.
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    rs.scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    });
    // Every FX batch (sprites, streaks, decals, toon puffs / debris / rings) and the
    // pooled rocket meshes draw once here, so the first rocket compiles nothing
    this.projectileSystem.fx.prewarm();
    // Shadow-pass variant for meshes without UVs (pickups / debris spawned
    // later): one throwaway caster so its depth shader is ready too
    const noUv = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    noUv.deleteAttribute('uv');
    const warmCaster = new THREE.Mesh(noUv, new THREE.MeshToonMaterial());
    warmCaster.castShadow = true;
    warmCaster.position.copy(rs.camera.position);
    rs.scene.add(warmCaster);
    this.render();
    if (this.weaponModel) {
      this.weaponModel.prewarm(['pistol', 'machinegun', 'laser-gun', ROCKET_LAUNCHER_ID], () => this.render());
    }
    rs.scene.remove(warmCaster);
    noUv.dispose();
    (warmCaster.material as THREE.Material).dispose();
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    this.render();
  }

  start(): void {
    this.sounds?.resume(); // start() runs from the player's click, so audio may start
    this.gameState = GameState.PLAYING;
    this.lastTime = performance.now();
    // start() runs again after "main menu": never schedule a second loop
    if (this.animationFrameId === null) this.animationFrameId = requestAnimationFrame(this.gameLoop);
  }

  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private gameLoop = (frameTime?: number): void => {
    // Use the browser's frame timestamp (steadier than reading the clock here)
    const currentTime = frameTime ?? performance.now();
    // Clamp: after a tab switch or a long stall, step at most 1/15 s so
    // nothing tunnels through walls or teleports
    const deltaTime = Math.min(1 / 15, Math.max(0, (currentTime - this.lastTime) / 1000));
    this.lastTime = currentTime;

    this.update(deltaTime);
    this.render();

    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  };

  update(deltaTime: number): void {
    if (this.gameState === GameState.GAME_OVER) {
      this.updateDeathBeat(deltaTime);
      return;
    }
    if (this.gameState !== GameState.PLAYING) return;
    this.runTime += deltaTime;

    // Update input (clears just-pressed keys)
    this.inputSystem.update();

    // Handle player input
    if (this.player) {
      this.handlePlayerInput(deltaTime);
    }

    // Process pathfinding queue
    if (this.pathfindingSystem && this.player) {
      this.pathfindingSystem.processPathQueue(this.player.position);
      
      // Check if player moved significantly and trigger path recalculation
      const playerMovement = this.player.position.distanceTo(this.lastPlayerPosition);
      if (playerMovement > 5.0) {
        this.lastPlayerPosition.copy(this.player.position);
        // Request new paths for all grunts
        for (const ai of this.enemyAIs) {
          ai.requestPathToPlayer(this.player.position);
        }
      }
    }

    // Update enemy AI
    this.updateEnemies(deltaTime);

    // Update projectiles
    this.projectileSystem.update(deltaTime, this.player);

    // Update drops
    this.dropSystem.update(deltaTime, this.player);

    // Shield regen: refills once the player has gone 5 s without being hit
    this.player?.getComponent<HealthComponent>('HealthComponent')?.updateShield(deltaTime);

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

    // Update HUD
    this.hudSystem.update(this.player);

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
      // Weapon switching
      if (this.inputSystem.isKeyPressed('Digit1')) {
        weaponComponent.switchWeapon(0);
        this.updateWeaponModel(weaponComponent);
      }
      if (this.inputSystem.isKeyPressed('Digit2')) {
        weaponComponent.switchWeapon(1);
        this.updateWeaponModel(weaponComponent);
      }
      if (this.inputSystem.isKeyPressed('Digit3')) {
        weaponComponent.switchWeapon(2);
        this.updateWeaponModel(weaponComponent);
      }
      if (this.inputSystem.isKeyPressed('Digit4')) {
        weaponComponent.switchWeapon(3);
        this.updateWeaponModel(weaponComponent);
      }
      // Mouse wheel: step through the slots (wraps around)
      const wheel = this.inputSystem.consumeWheel();
      const slots = weaponComponent.weapons.length;
      if (wheel !== 0 && slots > 1) {
        const next = (((weaponComponent.activeWeaponIndex + wheel) % slots) + slots) % slots;
        weaponComponent.switchWeapon(next);
        this.updateWeaponModel(weaponComponent);
      }
      
      // Primary fire (left mouse button)
      if (this.inputSystem.isKeyPressed('Mouse0')) {
        this.fireWeapon(weaponComponent, 'primary');
      }
      
      // Secondary fire (right mouse button)
      if (this.inputSystem.isKeyPressed('Mouse2')) {
        this.fireWeapon(weaponComponent, 'secondary');
      }
      
      // Reload (R key, on press)
      const reloadKey = this.inputSystem.isKeyPressed('KeyR');
      if (reloadKey && !this.reloadKeyHeld) this.reloadWeapon(weaponComponent);
      this.reloadKeyHeld = reloadKey;
      
      // Launcher: load the next rocket on its own once the recoil has settled
      const active = weaponComponent.getActiveWeapon();
      if (active?.id === ROCKET_LAUNCHER_ID && this.weaponModel && !this.weaponModel.isSwitching() &&
          this.weaponModel.getCurrentWeaponId() === ROCKET_LAUNCHER_ID &&
          weaponComponent.getCurrentMagazineAmmo() === 0 && !weaponComponent.isReloading() &&
          this.runTime - this.lastRocketTime >= ROCKET_AUTO_RELOAD_DELAY) {
        this.reloadWeapon(weaponComponent);
      }

      // Update weapon component (reload timing); auto-reload on empty starts the animation too
      weaponComponent.update(deltaTime);
      if (this.weaponModel) this.weaponModel.setLoaded(weaponComponent.getMagazineAmmoFor(this.weaponModel.getCurrentWeaponId()) > 0);
      if (this.weaponModel && weaponComponent.isReloading() && !this.weaponModel.isReloading()) {
        this.weaponModel.reload(weaponComponent.getReloadDuration() * (1 - weaponComponent.getReloadProgress()));
        this.sounds?.reload(weaponComponent.getActiveWeapon()?.id, weaponComponent.getReloadDuration() * (1 - weaponComponent.getReloadProgress()));
      }
      
      // Sprint pose for weapon model
      if (this.weaponModel) {
        this.weaponModel.setSprinting(this.inputSystem.isKeyPressed('ShiftLeft') && moveDirection.length() > 0);
      }
    }

    // ---- Vertical movement: ground, stairs, lifts, ladders ----
    const playerHeight = movement.isCrouching ? movement.crouchingHeight : movement.standingHeight;
    const half = playerHeight / 2;
    const playerRadius = 0.6;
    const physics = this.levelPhysics;
    const feet = this.player.position.y - half;

    if (physics) physics.update(deltaTime, this.player.position, feet, feet + playerHeight);

    const ladder = physics ? physics.getLadder(this.player.position.x, this.player.position.z, feet) : null;
    const jumpPressed = this.inputSystem.isKeyPressed('Space');
    this.onLadder = !!ladder && !jumpPressed;

    if (this.onLadder && ladder) {
      // Climb: W up (or down when looking down steeply), S down
      const climbSpeed = 3;
      let vy = 0;
      if (this.inputSystem.isKeyPressed('KeyW')) vy = this.cameraPitch < -0.6 ? -climbSpeed : climbSpeed;
      if (this.inputSystem.isKeyPressed('KeyS')) vy = -climbSpeed;
      const ground = physics ? physics.getGroundHeight(this.player.position.x, this.player.position.z, feet) : 0;
      if (vy < 0 && feet <= ground + 0.01) vy = 0;
      movement.velocity.y = vy;
      movement.isGrounded = feet <= ground + 0.01;
      // Stay on the rungs; only step off at the bottom or over the top
      const atBottom = feet <= ground + 0.05;
      const nearTop = feet >= ladder.max.y - 0.9;
      if ((!atBottom && !nearTop) || (nearTop && vy < 0)) {
        movement.velocity.x = 0;
        movement.velocity.z = 0;
      } else if (atBottom && vy > 0) {
        movement.velocity.x = 0;
        movement.velocity.z = 0;
      }
    } else {
      const ground = physics ? physics.getGroundHeight(this.player.position.x, this.player.position.z, feet) : 0;
      if (feet > ground + 0.01) {
        movement.velocity.y += this.physicsSystem.gravity.y * deltaTime;
        movement.isGrounded = false;
      } else {
        this.player.position.y = ground + half;
        if (movement.velocity.y < 0) movement.velocity.y = 0;
        movement.isGrounded = movement.velocity.y <= 0;
      }
    }

    // Apply movement to player position
    const newPosition = this.player.position.clone().add(movement.velocity.clone().multiplyScalar(deltaTime));
    const curFeet = this.player.position.y - half;

    if (physics) {
      if (!physics.isBlocked(newPosition.x, this.player.position.z, curFeet, curFeet + playerHeight, playerRadius)) {
        this.player.position.x = newPosition.x;
      }
      if (!physics.isBlocked(this.player.position.x, newPosition.z, curFeet, curFeet + playerHeight, playerRadius)) {
        this.player.position.z = newPosition.z;
      }
    } else {
      const testX = newPosition.clone();
      testX.y = this.player.position.y;
      if (!this.isPositionBlocked(testX, playerRadius)) this.player.position.x = newPosition.x;
      const testZ = this.player.position.clone();
      testZ.z = newPosition.z;
      if (!this.isPositionBlocked(testZ, playerRadius)) this.player.position.z = newPosition.z;
    }

    // Vertical: bump head on ceilings, land on floors
    let newFeet = newPosition.y - half;
    if (physics && movement.velocity.y > 0 &&
        physics.isBlocked(this.player.position.x, this.player.position.z, newFeet + playerHeight - 0.05, newFeet + playerHeight, 0.3) &&
        !this.onLadder) {
      movement.velocity.y = 0;
      newFeet = curFeet;
    }
    const landGround = physics ? physics.getGroundHeight(this.player.position.x, this.player.position.z, Math.max(newFeet, curFeet)) : 0;
    if (newFeet < landGround) {
      newFeet = landGround;
      if (movement.velocity.y < 0) movement.velocity.y = 0;
      movement.isGrounded = true;
    }
    this.player.position.y = newFeet + half;
  }

  private isPositionBlocked(position: THREE.Vector3, radius: number): boolean {
    // Get all geometry from the level
    const level = this.levelManager.getCurrentLevel();
    if (!level) return false;

    // Check against all wall meshes
    for (const child of level.geometry.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      if (!child.geometry || !(child.geometry instanceof THREE.BoxGeometry)) continue;
      
      // Get wall bounding box
      const box = new THREE.Box3().setFromObject(child);
      
      // Expand box by player radius
      box.expandByScalar(radius);
      
      // Check if position is inside expanded box
      if (box.containsPoint(position)) {
        return true;
      }
    }
    
    return false;
  }

  private updateCamera(): void {
    if (!this.player) return;

    // Update camera position to player position + eye height
    // Eye sits just below the top of the head (works for standing and crouching)
    const mv = this.player.getComponent<MovementComponent>('MovementComponent');
    const h = mv ? (mv.isCrouching ? mv.crouchingHeight : mv.standingHeight) : 1.8;
    this.renderSystem.camera.position.copy(this.player.position);
    this.renderSystem.camera.position.y += h / 2 - 0.15;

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
    // Shake / recoil punch ride on top of the aim (never written back into it)
    const now = performance.now() / 1000;
    const sdt = this.lastShakeTime ? Math.min(0.05, Math.max(0, now - this.lastShakeTime)) : 1 / 60;
    this.lastShakeTime = now;
    this.shake.intensity = prefersReducedMotion() ? 0.3 : 1;
    this.shake.update(sdt);
    if (this.shake.pitch !== 0 || this.shake.yaw !== 0 || this.shake.roll !== 0) {
      _shakeE.set(this.shake.pitch, this.shake.yaw, this.shake.roll, 'YXZ');
      this.renderSystem.camera.quaternion.multiply(_shakeQ.setFromEuler(_shakeE));
    }
    this.sounds?.updateListener(this.renderSystem.camera);
    
    // Update weapon position to follow camera
    if (this.weaponModel) {
      this.weaponModel.updatePosition(
        this.renderSystem.camera.position,
        this.renderSystem.camera.quaternion
      );
    }
  }

  private updateWeaponModel(weaponComponent: WeaponComponent): void {
    if (!this.weaponModel) return;

    const activeWeapon = weaponComponent.getActiveWeapon();
    if (activeWeapon) {
      if (this.lastEquippedId !== activeWeapon.id) {
        if (this.lastEquippedId !== null) this.sounds?.equip();
        this.lastEquippedId = activeWeapon.id;
      }
      this.weaponModel.switchWeapon(activeWeapon.id, this.renderSystem.scene);
    }
  }

  private fireWeapon(weaponComponent: WeaponComponent, mode: 'primary' | 'secondary'): void {
      if (!this.player || !this.weaponModel) return;

      // Get firing direction from camera
      const direction = new THREE.Vector3(0, 0, -1);
      direction.applyQuaternion(this.renderSystem.camera.quaternion);

      // Fire from the on-screen muzzle of the first-person weapon
      const firePosition = this.weaponModel.getMuzzleWorldPosition(this.renderSystem.camera);

      // Get current weapon ID
      const currentWeapon = weaponComponent.getActiveWeapon();
      const weaponId = currentWeapon ? currentWeapon.id : undefined;

      // Fire the weapon
      const projectiles = mode === 'primary' 
        ? weaponComponent.firePrimary(firePosition, direction, this.player.id)
        : weaponComponent.fireSecondary(firePosition, direction, this.player.id);

      if (projectiles) {
        this.shotsFired++;
        // Add projectiles to projectile system
        for (const projectile of projectiles) {
          this.projectileSystem.addPlayerProjectile(projectile, mode, weaponId);
        }

        // Add muzzle flash effect
        this.projectileSystem.createMuzzleFlash(firePosition, mode, weaponId);
        this.sounds?.shot(weaponId, mode);
        this.weaponModel.kick(mode === 'secondary' ? 1.4 : weaponId === 'machinegun' ? 0.5 : 1);
        if (weaponId === ROCKET_LAUNCHER_ID) {
          this.lastRocketTime = this.runTime;
          this.weaponModel.setLoaded(false);
          // Heavy launch: the view punches up and rattles
          this.shake.punch(this.weaponModel.getCameraKick(), (Math.random() - 0.5) * 0.5);
          this.shake.add(0.32);
        }
      } else if (!weaponComponent.isReloading() && weaponComponent.getCurrentMagazineAmmo() === 0) {
        this.sounds?.dryFire();
      }
    }

  private reloadWeapon(weaponComponent: WeaponComponent): void {
    if (!this.weaponModel) return;
    
    // Component owns the timing; the model plays the matching animation
    if (weaponComponent.reload()) {
      this.weaponModel.reload(weaponComponent.getReloadDuration());
      this.sounds?.reload(weaponComponent.getActiveWeapon()?.id, weaponComponent.getReloadDuration());
    }
  }





  private destroyEnemy(enemy: Entity): void {
      // Get enemy type from AI before removing it
      const aiIndex = this.enemyAIs.findIndex(ai => ai.entity.id === enemy.id);
      let enemyType = null;

      if (aiIndex !== -1) {
        enemyType = this.enemyAIs[aiIndex].enemyType;
        this.enemyAIs[aiIndex].brain?.dispose(); // free its cover spot
        this.enemyAIs.splice(aiIndex, 1);
      }

      // Spawn drops at enemy position
      if (enemyType) {
        this.dropSystem.spawnDropsForEnemy(enemyType, enemy.position);
      }

      // Remove visual mesh
      if ((enemy as any).mesh) {
        this.renderSystem.removeFromScene((enemy as any).mesh);
      }

      // Deactivate entity
      enemy.active = false;
      this.entityManager.destroyEntity(enemy.id);
    }

  private updateEnemies(deltaTime: number): void {
      if (!this.player) return;

      for (let i = this.enemyAIs.length - 1; i >= 0; i--) {
        const ai = this.enemyAIs[i];

        // Update AI and get projectile if enemy attacks
        // Enemies aim at the upper chest: low cover hides a crouching player, not a standing one
        const mvc = this.player.getComponent<MovementComponent>('MovementComponent');
        const ph = mvc ? (mvc.isCrouching ? mvc.crouchingHeight : mvc.standingHeight) : 1.8;
        ai.aimTarget = (ai.aimTarget ?? new THREE.Vector3()).copy(this.player.position);
        ai.aimTarget.y += ph * 0.25; // centre is at half height, so +25% = 75% of height
        // Dead gunners stop thinking (their death animation still plays below)
        const projectile = ai.brain && !ai.isAlive() ? null : ai.update(deltaTime, this.player.position);

        if (projectile) {
          this.projectileSystem.addEnemyProjectile(projectile);
          this.sounds?.enemyShot(projectile.color, projectile.position);
          // Trigger attack animation for grunts
          if (ai.enemyType === 'GRUNT' && (ai.entity as any).mesh) {
            triggerAttack((ai.entity as any).mesh);
          }
        }
        // Spread shots: the other pellets of the volley
        for (const extra of ai.takeExtraProjectiles()) {
          this.projectileSystem.addEnemyProjectile(extra);
        }

        // Update enemy mesh position
        if ((ai.entity as any).mesh) {
          (ai.entity as any).mesh.position.copy(ai.entity.position);
          
          // Different positioning and animations for each enemy type
          if (ai.enemyType === 'GRUNT') {
            (ai.entity as any).mesh.position.y = 0;
            
            // Make grunt face the player
            const directionToPlayer = _dirToPlayer;
            directionToPlayer.subVectors(this.player.position, ai.entity.position);
            directionToPlayer.y = 0; // Keep rotation on horizontal plane
            
            if (directionToPlayer.length() > 0) {
              const angle = Math.atan2(directionToPlayer.x, directionToPlayer.z);
              // Add PI because grunt model faces negative Z by default
              (ai.entity as any).mesh.rotation.y = angle + Math.PI;
            }
            
            // Calculate grunt movement speed from actual position change
            const mesh = (ai.entity as any).mesh;
            let gruntSpeed = 0;
            if (mesh._lastPosition) {
              const dx = ai.entity.position.x - mesh._lastPosition.x;
              const dz = ai.entity.position.z - mesh._lastPosition.z;
              gruntSpeed = Math.sqrt(dx * dx + dz * dz) / deltaTime;
            }
            (mesh._lastPosition ??= new THREE.Vector3()).copy(ai.entity.position);
            
            // Track health for hit detection
            const health = ai.entity.getComponent<HealthComponent>('HealthComponent');
            if (health && mesh._lastHealth !== undefined && health.health < mesh._lastHealth) {
              triggerHit(mesh);
            }
            mesh._lastHealth = health ? health.health : 0;
            
            // Far-away grunts are tiny on screen: skip drawing and animating them
            const GRUNT_VIEW_DISTANCE = 55;
            const GRUNT_OUTLINE_DISTANCE = 22; // ink outlines only where they are visible
            const distToPlayer = directionToPlayer.length();
            mesh.visible = distToPlayer < GRUNT_VIEW_DISTANCE;
            if (!mesh.userData.outlines) {
              const outlines: THREE.Object3D[] = [];
              mesh.traverse((o: THREE.Object3D) => { if (o.userData.isOutline) outlines.push(o); });
              mesh.userData.outlines = outlines;
              mesh.userData.outlinesOn = true;
            }
            const wantOutlines = distToPlayer < GRUNT_OUTLINE_DISTANCE;
            if (wantOutlines !== mesh.userData.outlinesOn) {
              for (const o of mesh.userData.outlines) o.visible = wantOutlines;
              mesh.userData.outlinesOn = wantOutlines;
            }

            // Update the procedural rig animation
            if (mesh.visible) updateGruntRig(mesh, deltaTime, gruntSpeed);
          } else if (getCreatureKit(ai.enemyType)) {
            this.updateCreatureMesh(ai, deltaTime, projectile !== null);
          } else if (ai.enemyType === 'HEAVY') {
            // Large bug stays on ground
            (ai.entity as any).mesh.position.y = 0;
            
            // Make heavy face the player
            const directionToPlayer = _dirToPlayer;
            directionToPlayer.subVectors(this.player.position, ai.entity.position);
            directionToPlayer.y = 0;
            
            if (directionToPlayer.length() > 0) {
              const angle = Math.atan2(directionToPlayer.x, directionToPlayer.z);
              (ai.entity as any).mesh.rotation.y = angle + Math.PI;
            }
          } else {
            // Default positioning for other enemy types
            (ai.entity as any).mesh.position.y += 1;
          }
        }

        // Handle dead enemies with death animation
        if (!ai.isAlive()) {
          const mesh = (ai.entity as any).mesh;
          const kit = getCreatureKit(ai.enemyType);
          if (kit && mesh) {
            if (!mesh._deathTriggered) {
              kit.death(mesh);
              mesh._deathTriggered = true;
              ai.brain?.dispose();
            }
            if (kit.deathComplete(mesh)) this.destroyEnemy(ai.entity);
          } else if (ai.enemyType === 'GRUNT' && mesh) {
            // Check if death animation started
            if (!mesh._deathTriggered) {
              triggerDeath(mesh);
              mesh._deathTriggered = true;
            }
            // Wait for death animation to complete
            if (isDeathComplete(mesh)) {
              this.destroyEnemy(ai.entity);
            }
          } else {
            this.destroyEnemy(ai.entity);
          }
        }
      }
    }



  /** Pose, place and animate a gun creature (naga, lizard) from its cover brain. */
  private updateCreatureMesh(ai: EnemyAI, deltaTime: number, fired: boolean): void {
    const kit = getCreatureKit(ai.enemyType)!;
    const mesh = (ai.entity as any).mesh as THREE.Group & Record<string, any>;
    const brain = ai.brain;
    // Feet on the floor: entities stand with their centre at y = 1
    mesh.position.set(ai.entity.position.x, ai.entity.position.y - 1, ai.entity.position.z);
    if (brain) {
      mesh.rotation.y = brain.facingYaw;
      if (!brain.muzzle) brain.muzzle = kit.muzzle(mesh);
    }
    if (fired) kit.fire(mesh);
    // Hit box height follows the pose: low in cover, full height otherwise
    (ai.entity as any).hitTop = brain && brain.input.state === 'cover' ? 1.15 : 2.0;

    const health = ai.entity.getComponent<HealthComponent>('HealthComponent');
    const hp = health ? health.health : 0;
    if (mesh._lastHealth !== undefined && hp < mesh._lastHealth && hp > 0) kit.hit(mesh);
    mesh._lastHealth = hp;

    // Same distance rules as the bugs: skip far ones, ink lines only up close
    const dx = this.player!.position.x - mesh.position.x;
    const dz = this.player!.position.z - mesh.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    mesh.visible = dist < 70;
    if (!mesh.userData.outlines) {
      const outlines: THREE.Object3D[] = [];
      mesh.traverse((o: THREE.Object3D) => { if (o.userData.isOutline) outlines.push(o); });
      mesh.userData.outlines = outlines;
      mesh.userData.outlinesOn = true;
    }
    const wantOutlines = dist < 30;
    if (wantOutlines !== mesh.userData.outlinesOn) {
      for (const o of mesh.userData.outlines) o.visible = wantOutlines;
      mesh.userData.outlinesOn = wantOutlines;
    }
    if (mesh.visible && brain) kit.update(mesh, deltaTime, brain.input);
    else if (mesh.visible) kit.update(mesh, deltaTime, _idleInput);
  }

  render(): void {
    this.renderSystem.render();
  }

  private checkGameOver(): void {
    if (!this.player || this.gameState !== GameState.PLAYING) return;

    const health = this.player.getComponent<HealthComponent>('HealthComponent');
    if (health && health.isDead()) this.onPlayerDeath();
  }

  // ------------------------------------------------------------------ game over / retry

  /** Freeze the world, release the mouse and tell the UI. The camera beat runs in updateDeathBeat. */
  private onPlayerDeath(): void {
    this.gameState = GameState.GAME_OVER;
    this.deathTime = 0;
    const cam = this.renderSystem.camera;
    this.deathCamPos.copy(cam.position);
    const mv = this.player?.getComponent<MovementComponent>('MovementComponent');
    const h = mv ? (mv.isCrouching ? mv.crouchingHeight : mv.standingHeight) : 1.8;
    const floorY = (this.player?.position.y ?? 0) - h / 2;
    this.deathCamDrop = Math.max(0, Math.min(1.1, cam.position.y - floorY - 0.3));
    this.deathRollSign = Math.random() < 0.5 ? -1 : 1;
    if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
    this.onGameOver?.(this.getRunStats());
  }

  /** Death beat: the camera falls and rolls over while everything else stays frozen. */
  private updateDeathBeat(deltaTime: number): void {
    if (!this.player) return;
    this.deathTime += deltaTime;
    const t = Math.min(1, this.deathTime / DEATH_BEAT_SECONDS);
    const ease = 1 - Math.pow(1 - t, 3);
    const cam = this.renderSystem.camera;
    cam.position.copy(this.deathCamPos);
    cam.position.y -= this.deathCamDrop * ease;
    const roll = prefersReducedMotion() ? 0 : 0.7 * ease * this.deathRollSign;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.cameraYaw);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.cameraPitch + 0.3 * ease));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    cam.quaternion.copy(q);
    this.weaponModel?.updatePosition(cam.position, cam.quaternion);
  }

  getRunStats(): RunStats {
    return { kills: this.hudSystem.getKills(), timeSeconds: this.runTime, shotsFired: this.shotsFired };
  }

  /** Start a clean run immediately (RETRY). */
  restartRun(): void {
    this.resetRun();
    this.gameState = GameState.PLAYING;
    this.lastTime = performance.now();
    if (this.animationFrameId === null) this.animationFrameId = requestAnimationFrame(this.gameLoop);
  }

  /** Reset the world and wait on the title screen (MAIN MENU). */
  returnToMenu(): void {
    this.resetRun();
    this.gameState = GameState.MENU;
  }

  /**
   * Put the world back to how it was at the first frame of a fresh run: player at the
   * spawn with full health and the starting loadout, every enemy respawned from the
   * level data, and no projectiles, effects or drops left over. Reuses the level, the
   * player entity and the view model, so nothing is rebuilt or leaked.
   */
  resetRun(): void {
    this.projectileSystem.clear();
    this.dropSystem.clear();
    this.clearEnemies();
    // Anything else that is not the player (stray projectile entities)
    for (const e of this.entityManager.getAllEntities()) {
      if (e !== this.player) this.entityManager.destroyEntity(e.id);
    }

    this.runTime = 0;
    this.shotsFired = 0;
    this.deathTime = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0;
    this.onLadder = false;
    this.reloadKeyHeld = false;
    this.lastEquippedId = null;
    this.lastRocketTime = -Infinity;
    this.shake.reset();
    this.inputSystem.consumeWheel();
    // Held keys and buttons from the previous run must not carry over
    this.inputSystem.keys.clear();
    this.inputSystem.keysJustPressed.clear();
    this.inputSystem.resetMouseDelta();
    this.hudSystem.reset();

    const level = this.levelManager.getCurrentLevel();
    if (this.player && level && level.spawnPoints.length > 0) {
      const spawn = level.spawnPoints[0];
      const health = this.player.getComponent<HealthComponent>('HealthComponent');
      if (health) {
        health.health = health.maxHealth;
        health.armor = health.maxArmor;
        health.timeSinceHit = Infinity;
      }
      const mv = this.player.getComponent<MovementComponent>('MovementComponent');
      if (mv) {
        mv.velocity.set(0, 0, 0);
        mv.acceleration.set(0, 0, 0);
        mv.isGrounded = false;
        mv.crouch(false);
        mv.run(false);
      }
      const loadout = WeaponFactory.createStartingLoadout();
      const weapons = new WeaponComponent(loadout.weapons, loadout.ammunition);
      this.player.addComponent(weapons);
      this.player.position.copy(spawn.position);
      this.player.rotation.copy(spawn.rotation);
      this.levelPhysics = new LevelPhysics(level); // also puts the lifts back at the start
      if (this.weaponModel) {
        this.weaponModel.cancelReload();
        const first = weapons.getActiveWeapon();
        if (first) this.weaponModel.switchWeapon(first.id, this.renderSystem.scene);
      }
      this.spawnEnemies();
      this.updateCamera();
    }
  }

  /** Remove every enemy mesh and entity, keeping the shared AI list object (enemies point at it). */
  private clearEnemies(): void {
    const all = new Set<Entity>(this.enemyAIs.map((ai) => ai.entity));
    for (const e of this.entityManager.getEntitiesByType(EntityType.ENEMY)) all.add(e);
    for (const enemy of all) {
      const mesh = (enemy as any).mesh as THREE.Object3D | undefined;
      if (mesh) {
        this.renderSystem.removeFromScene(mesh);
        // Skinned grunts own a bone texture each; free it
        mesh.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose(); });
      }
      enemy.active = false;
      this.entityManager.destroyEntity(enemy.id);
    }
    for (const ai of this.enemyAIs) ai.brain?.dispose();
    this.enemyAIs.length = 0;
    this.pathfindingSystem?.clearQueue();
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

  getHUDSystem(): HUDSystem {
    return this.hudSystem;
  }
}
