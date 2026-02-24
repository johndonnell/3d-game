/**
 * DropItem - Represents an item that can be dropped and picked up
 */

import * as THREE from 'three';
import { AmmoType } from '../types';

export enum DropType {
  AMMO = 'AMMO',
  HEALTH = 'HEALTH',
  ARMOR = 'ARMOR',
}

export interface DropData {
  type: DropType;
  ammoType?: AmmoType;
  amount: number;
}

export class DropItem {
  position: THREE.Vector3;
  data: DropData;
  mesh: THREE.Mesh;
  lifetime: number;
  maxLifetime: number;

  constructor(position: THREE.Vector3, data: DropData, mesh: THREE.Mesh, maxLifetime: number = 30) {
    this.position = position.clone();
    this.data = data;
    this.mesh = mesh;
    this.lifetime = 0;
    this.maxLifetime = maxLifetime;
  }

  update(deltaTime: number): boolean {
    this.lifetime += deltaTime;
    
    // Rotate for visual effect
    this.mesh.rotation.y += deltaTime * 2;
    
    // Bob up and down
    const bobOffset = Math.sin(this.lifetime * 3) * 0.1;
    this.mesh.position.y = this.position.y + bobOffset;
    
    return this.lifetime < this.maxLifetime;
  }

  isExpired(): boolean {
    return this.lifetime >= this.maxLifetime;
  }
}
