/**
 * WeaponModel - Creates and manages the visual 3D model for weapons
 * 
 * Features:
 * - Recoil, sway, bob, raise-on-switch animations
 * - Muzzle flash and light
 * - Fire and reload animations per weapon type
 * - Shell ejection particles
 * - Sprint pose (when Shift held)
 */

import * as THREE from 'three';
import { PistolModel } from './models/PistolModel';
import { MachineGunModel } from './models/MachineGunModel';
import { LaserGunModel } from './models/LaserGunModel';
import { applyToonStyle } from '../rendering/ToonStyle';
import { getShellCasingTexture } from './models/WeaponTextures';

/** Shell casing particle */
interface ShellParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  angularVel: THREE.Vector3;
  lifetime: number;
}

export class WeaponModel {
  private model: THREE.Group;
  private currentWeaponId: string;

  // Animation state
  private recoil = 0; // 0..1, decays quickly after a shot
  private flash = 0; // muzzle light intensity 0..1
  private equip = 1; // 0 = lowered, 1 = ready
  private bobPhase = 0;
  private bobAmount = 0;
  private sway = new THREE.Vector2(); // smoothed look-lag (yaw, pitch)
  private lastCameraQuat = new THREE.Quaternion();
  private lastCameraPos: THREE.Vector3 | null = null;
  private lastTime = 0;
  private muzzleLight: THREE.PointLight;
  
  // Sprint pose
  private sprintAmount = 0; // 0 = normal, 1 = full sprint pose
  
  // Shell ejection
  private shells: ShellParticle[] = [];
  private shellGeometry: THREE.CylinderGeometry | null = null;
  private shellMaterial: THREE.MeshStandardMaterial | null = null;
  
  // Reload state
  private reloadCallback: (() => void) | null = null;

  constructor(weaponId: string = 'laser-gun') {
    this.currentWeaponId = weaponId;
    this.muzzleLight = new THREE.PointLight(0xffd9a0, 0, 6, 2);
    this.model = this.createWeaponModel(weaponId);
  }

  private createWeaponModel(weaponId: string): THREE.Group {
    let group: THREE.Group;
    switch (weaponId) {
      case 'pistol':
        group = PistolModel.create();
        this.muzzleLight.color.setHex(0xffd9a0); // Warm muzzle flash
        break;
      case 'machinegun':
        group = MachineGunModel.create();
        this.muzzleLight.color.setHex(0xffcc80); // Slightly cooler
        break;
      case 'laser-gun':
      default:
        group = LaserGunModel.create();
        this.muzzleLight.color.setHex(0x00ffff); // Cyan energy
    }
    applyToonStyle(group);
    group.traverse((o) => { o.castShadow = false; });
    
    // Position muzzle light at barrel tip
    const scale = group.scale.z || 1;
    this.muzzleLight.position.set(0, 0.02, -this.getBarrelTipOffsetFor(weaponId) / scale);
    group.add(this.muzzleLight);
    
    return group;
  }

  private getBarrelTipOffsetFor(weaponId: string): number {
    switch (weaponId) {
      case 'pistol':
        return PistolModel.getBarrelTipOffset();
      case 'machinegun':
        return MachineGunModel.getBarrelTipOffset();
      default:
        return LaserGunModel.getBarrelTipOffset();
    }
  }

  /** Call when the weapon fires. strength ~1 for pistol, ~0.5 for rapid fire. */
  kick(strength: number = 1): void {
    this.recoil = Math.min(1, this.recoil + 0.6 * strength);
    this.flash = 1;
    
    // Trigger weapon-specific fire animation
    switch (this.currentWeaponId) {
      case 'pistol':
        PistolModel.triggerFire(this.model);
        break;
      case 'machinegun':
        MachineGunModel.triggerFire(this.model);
        break;
      case 'laser-gun':
        LaserGunModel.triggerFire(this.model);
        break;
    }
  }
  
  /** Start reload animation. Returns true if started, false if already reloading. */
  reload(onComplete?: () => void): boolean {
    this.reloadCallback = onComplete || null;
    
    switch (this.currentWeaponId) {
      case 'pistol':
        return PistolModel.triggerReload(this.model);
      case 'machinegun':
        return MachineGunModel.triggerReload(this.model);
      case 'laser-gun':
        return LaserGunModel.triggerReload(this.model);
    }
    return false;
  }
  
  /** Check if currently in reload animation */
  isReloading(): boolean {
    switch (this.currentWeaponId) {
      case 'pistol':
        return PistolModel.isReloading(this.model);
      case 'machinegun':
        return MachineGunModel.isReloading(this.model);
      case 'laser-gun':
        return LaserGunModel.isReloading(this.model);
    }
    return false;
  }
  
  /** Get reload duration for current weapon */
  getReloadDuration(): number {
    switch (this.currentWeaponId) {
      case 'pistol':
        return PistolModel.getReloadDuration();
      case 'machinegun':
        return MachineGunModel.getReloadDuration();
      case 'laser-gun':
        return LaserGunModel.getReloadDuration();
    }
    return 1.5;
  }
  
  /** Set sprint pose amount (0-1) */
  setSprinting(sprinting: boolean): void {
    // Target value - actual interpolation happens in update
    this.sprintAmount = sprinting ? 1 : 0;
  }

  switchWeapon(weaponId: string, scene: THREE.Scene): void {
    if (this.currentWeaponId === weaponId) return;

    // Remove old model from scene
    scene.remove(this.model);

    // Create new model
    this.currentWeaponId = weaponId;
    this.model = this.createWeaponModel(weaponId);
    this.equip = 0; // raise animation

    // Add new model to scene
    scene.add(this.model);
  }

  getModel(): THREE.Group {
    return this.model;
  }
  
  getCurrentWeaponId(): string {
    return this.currentWeaponId;
  }

  updatePosition(cameraPosition: THREE.Vector3, cameraQuaternion: THREE.Quaternion): void {
    const now = performance.now() / 1000;
    const dt = this.lastTime ? Math.min(0.05, now - this.lastTime) : 0.016;
    this.lastTime = now;

    // Horizontal speed from camera motion drives the walking bob
    let speed = 0;
    if (this.lastCameraPos && dt > 0) {
      const dx = cameraPosition.x - this.lastCameraPos.x;
      const dz = cameraPosition.z - this.lastCameraPos.z;
      speed = Math.min(12, Math.hypot(dx, dz) / dt);
    }
    this.lastCameraPos = (this.lastCameraPos ?? new THREE.Vector3()).copy(cameraPosition);
    const moving = Math.min(1, speed / 6);
    this.bobAmount += (moving - this.bobAmount) * Math.min(1, dt * 8);
    this.bobPhase += dt * (6 + speed * 0.8);

    // Look-lag sway: the gun trails the camera, then catches up
    const delta = this.lastCameraQuat.clone().invert().multiply(cameraQuaternion);
    const e = new THREE.Euler().setFromQuaternion(delta, 'YXZ');
    this.lastCameraQuat.copy(cameraQuaternion);
    this.sway.x += (-e.y * 2.5 - this.sway.x) * Math.min(1, dt * 10);
    this.sway.y += (-e.x * 2.5 - this.sway.y) * Math.min(1, dt * 10);
    this.sway.x = THREE.MathUtils.clamp(this.sway.x, -0.12, 0.12);
    this.sway.y = THREE.MathUtils.clamp(this.sway.y, -0.12, 0.12);

    // Decay one-shot animations
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.flash = Math.max(0, this.flash - dt * 18);
    this.equip = Math.min(1, this.equip + dt * 4);
    this.muzzleLight.intensity = this.flash * 6;
    
    // Update weapon-specific animations
    let ejectShell = false;
    switch (this.currentWeaponId) {
      case 'pistol':
        ejectShell = PistolModel.updateFireAnimation(this.model, dt);
        if (PistolModel.isReloading(this.model)) {
          const phase = PistolModel.updateReloadAnimation(this.model, dt);
          if (phase === 'idle' && this.reloadCallback) {
            this.reloadCallback();
            this.reloadCallback = null;
          }
        }
        break;
      case 'machinegun':
        ejectShell = MachineGunModel.updateFireAnimation(this.model, dt);
        if (MachineGunModel.isReloading(this.model)) {
          const phase = MachineGunModel.updateReloadAnimation(this.model, dt);
          if (phase === 'idle' && this.reloadCallback) {
            this.reloadCallback();
            this.reloadCallback = null;
          }
        }
        break;
      case 'laser-gun':
        LaserGunModel.updateFireAnimation(this.model, dt);
        if (LaserGunModel.isReloading(this.model)) {
          const phase = LaserGunModel.updateReloadAnimation(this.model, dt);
          if (phase === 'idle' && this.reloadCallback) {
            this.reloadCallback();
            this.reloadCallback = null;
          }
        }
        break;
    }
    
    // Spawn shell if needed
    if (ejectShell) {
      this.spawnShell(cameraPosition, cameraQuaternion);
    }
    
    // Update shells
    this.updateShells(dt);

    const raise = 1 - Math.pow(1 - this.equip, 3); // ease-out
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.012 * this.bobAmount;
    const bobY = Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.015 * this.bobAmount;
    const idleY = Math.sin(now * 1.6) * 0.003; // breathing
    
    // Sprint offset (weapon tilted to side, lowered)
    const sprintX = this.sprintAmount * 0.15;
    const sprintY = this.sprintAmount * -0.1;
    const sprintRoll = this.sprintAmount * 0.4;

    // Offset in camera space
    const weaponOffset = new THREE.Vector3(
      0.3 + bobX + this.sway.x * 0.15 + sprintX,
      -0.3 + bobY + idleY + this.sway.y * 0.15 - (1 - raise) * 0.35 + sprintY,
      -0.5 + this.recoil * 0.07
    );
    weaponOffset.applyQuaternion(cameraQuaternion);

    this.model.position.copy(cameraPosition);
    this.model.position.add(weaponOffset);

    // Rotation: camera + muzzle climb on recoil + sway lag + raise tilt
    const localRot = new THREE.Euler(
      this.recoil * 0.12 + this.sway.y + (1 - raise) * -0.6,
      this.sway.x,
      -this.sway.x * 0.5 + bobX * 2 + sprintRoll,
      'YXZ'
    );
    this.model.quaternion
      .copy(cameraQuaternion)
      .multiply(new THREE.Quaternion().setFromEuler(localRot));
  }
  
  /** Spawn a shell casing particle */
  private spawnShell(cameraPos: THREE.Vector3, cameraQuat: THREE.Quaternion): void {
    // Lazy init geometry/material
    if (!this.shellGeometry) {
      this.shellGeometry = new THREE.CylinderGeometry(0.003, 0.003, 0.012, 6);
      this.shellMaterial = new THREE.MeshStandardMaterial({
        color: 0xd4a84b,
        metalness: 0.9,
        roughness: 0.3,
        map: getShellCasingTexture()
      });
    }
    
    const shell = new THREE.Mesh(this.shellGeometry, this.shellMaterial!);
    
    // Position at ejection port
    const ejectOffset = new THREE.Vector3(0.06, 0.02, -0.1);
    ejectOffset.applyQuaternion(cameraQuat);
    shell.position.copy(cameraPos).add(ejectOffset);
    
    // Eject to the right with upward arc
    const ejectDir = new THREE.Vector3(1.5 + Math.random() * 0.5, 2 + Math.random(), -0.5);
    ejectDir.applyQuaternion(cameraQuat);
    
    const particle: ShellParticle = {
      mesh: shell,
      velocity: ejectDir,
      angularVel: new THREE.Vector3(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20
      ),
      lifetime: 2
    };
    
    this.shells.push(particle);
    
    // Add to same parent as model so it's in world space
    this.model.parent?.add(shell);
  }
  
  /** Update shell particles */
  private updateShells(dt: number): void {
    const gravity = -15;
    
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const shell = this.shells[i];
      
      shell.lifetime -= dt;
      if (shell.lifetime <= 0) {
        shell.mesh.parent?.remove(shell.mesh);
        this.shells.splice(i, 1);
        continue;
      }
      
      // Physics
      shell.velocity.y += gravity * dt;
      shell.mesh.position.addScaledVector(shell.velocity, dt);
      shell.mesh.rotation.x += shell.angularVel.x * dt;
      shell.mesh.rotation.y += shell.angularVel.y * dt;
      shell.mesh.rotation.z += shell.angularVel.z * dt;
      
      // Ground collision (simple)
      if (shell.mesh.position.y < 0) {
        shell.mesh.position.y = 0;
        shell.velocity.y *= -0.3;
        shell.velocity.x *= 0.8;
        shell.velocity.z *= 0.8;
        shell.angularVel.multiplyScalar(0.5);
      }
      
      // Fade out in last 0.5s
      if (shell.lifetime < 0.5) {
        const mat = shell.mesh.material as THREE.MeshStandardMaterial;
        mat.transparent = true;
        mat.opacity = shell.lifetime / 0.5;
      }
    }
  }

  getBarrelTipOffset(): number {
    // Returns the forward offset from weapon position to barrel tip
    switch (this.currentWeaponId) {
      case 'pistol':
        return PistolModel.getBarrelTipOffset();
      case 'machinegun':
        return MachineGunModel.getBarrelTipOffset();
      case 'laser-gun':
      default:
        return LaserGunModel.getBarrelTipOffset();
    }
  }
  
  /** Clean up shell particles when weapon is removed */
  dispose(): void {
    for (const shell of this.shells) {
      shell.mesh.parent?.remove(shell.mesh);
    }
    this.shells = [];
  }
}
