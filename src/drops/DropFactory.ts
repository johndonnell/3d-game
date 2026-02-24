/**
 * DropFactory - Creates drop items with appropriate visuals
 */

import * as THREE from 'three';
import { DropItem, DropType, DropData } from './DropItem';
import { AmmoType } from '../types';

export class DropFactory {
  static createAmmoDrop(position: THREE.Vector3, ammoType: AmmoType, amount: number): DropItem {
    const geometry = new THREE.BoxGeometry(0.5, 0.3, 0.5);
    const material = new THREE.MeshStandardMaterial({
      color: this.getAmmoColor(ammoType),
      emissive: this.getAmmoColor(ammoType),
      emissiveIntensity: 0.5,
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    
    const data: DropData = {
      type: DropType.AMMO,
      ammoType,
      amount,
    };
    
    return new DropItem(position, data, mesh);
  }

  static createHealthDrop(position: THREE.Vector3, amount: number): DropItem {
    const geometry = new THREE.SphereGeometry(0.3, 8, 8);
    const material = new THREE.MeshStandardMaterial({
      color: 0x00ff00,
      emissive: 0x00ff00,
      emissiveIntensity: 0.5,
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    
    const data: DropData = {
      type: DropType.HEALTH,
      amount,
    };
    
    return new DropItem(position, data, mesh);
  }

  private static getAmmoColor(ammoType: AmmoType): number {
    switch (ammoType) {
      case AmmoType.ENERGY:
        return 0x00ffff;
      case AmmoType.PISTOL:
        return 0xffaa00;
      case AmmoType.RIFLE:
        return 0xff0000;
      case AmmoType.SHOTGUN:
        return 0xff00ff;
      case AmmoType.ROCKET:
        return 0xffff00;
      default:
        return 0xffffff;
    }
  }
}
