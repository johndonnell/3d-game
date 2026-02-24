/**
 * WeaponModel - Creates and manages the visual 3D model for weapons
 */

import * as THREE from 'three';
import { PistolModel } from './models/PistolModel';
import { MachineGunModel } from './models/MachineGunModel';
import { LaserGunModel } from './models/LaserGunModel';

export class WeaponModel {
  private model: THREE.Group;
  private currentWeaponId: string;

  constructor(weaponId: string = 'laser-gun') {
    this.currentWeaponId = weaponId;
    this.model = this.createWeaponModel(weaponId);
  }

  private createWeaponModel(weaponId: string): THREE.Group {
    switch (weaponId) {
      case 'pistol':
        return PistolModel.create();
      case 'machinegun':
        return MachineGunModel.create();
      case 'laser-gun':
      default:
        return LaserGunModel.create();
    }
  }

  switchWeapon(weaponId: string, scene: THREE.Scene): void {
    if (this.currentWeaponId === weaponId) return;

    // Remove old model from scene
    scene.remove(this.model);

    // Create new model
    this.currentWeaponId = weaponId;
    this.model = this.createWeaponModel(weaponId);

    // Add new model to scene
    scene.add(this.model);
  }

  getModel(): THREE.Group {
    return this.model;
  }

  updatePosition(cameraPosition: THREE.Vector3, cameraQuaternion: THREE.Quaternion): void {
    // Position weapon relative to camera
    const weaponOffset = new THREE.Vector3(0.3, -0.3, -0.5);
    weaponOffset.applyQuaternion(cameraQuaternion);
    
    this.model.position.copy(cameraPosition);
    this.model.position.add(weaponOffset);
    
    // Match weapon rotation to camera
    this.model.quaternion.copy(cameraQuaternion);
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
