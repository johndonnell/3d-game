/**
 * WeaponModel - Creates and manages the visual 3D model for weapons
 */

import * as THREE from 'three';
import { PistolModel } from './models/PistolModel';
import { MachineGunModel } from './models/MachineGunModel';
import { LaserGunModel } from './models/LaserGunModel';
import { applyToonStyle } from '../rendering/ToonStyle';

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
        break;
      case 'machinegun':
        group = MachineGunModel.create();
        break;
      case 'laser-gun':
      default:
        group = LaserGunModel.create();
    }
    applyToonStyle(group);
    group.traverse((o) => { o.castShadow = false; });
    // Barrel offset is in world units; the model is scaled, so convert to local space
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

    const raise = 1 - Math.pow(1 - this.equip, 3); // ease-out
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.012 * this.bobAmount;
    const bobY = Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.015 * this.bobAmount;
    const idleY = Math.sin(now * 1.6) * 0.003; // breathing

    // Offset in camera space
    const weaponOffset = new THREE.Vector3(
      0.3 + bobX + this.sway.x * 0.15,
      -0.3 + bobY + idleY + this.sway.y * 0.15 - (1 - raise) * 0.35,
      -0.5 + this.recoil * 0.07
    );
    weaponOffset.applyQuaternion(cameraQuaternion);

    this.model.position.copy(cameraPosition);
    this.model.position.add(weaponOffset);

    // Rotation: camera + muzzle climb on recoil + sway lag + raise tilt
    const localRot = new THREE.Euler(
      this.recoil * 0.12 + this.sway.y + (1 - raise) * -0.6,
      this.sway.x,
      -this.sway.x * 0.5 + bobX * 2,
      'YXZ'
    );
    this.model.quaternion
      .copy(cameraQuaternion)
      .multiply(new THREE.Quaternion().setFromEuler(localRot));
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
}
