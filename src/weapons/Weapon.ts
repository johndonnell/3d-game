/**
 * Weapon class - Represents a weapon with fire modes
 */

import * as THREE from 'three';
import { AmmoType, FireModeType } from '../types';

export interface FireMode {
  type: FireModeType;
  projectilesPerShot: number;
  spreadAngle: number;
  ammoPerShot: number;
}

export interface Projectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  owner: string; // entity ID
  mesh?: THREE.Mesh;
}

export class Weapon {
  id: string;
  name: string;
  ammoType: AmmoType;
  damage: number;
  fireRate: number; // shots per second
  projectileSpeed: number;
  lastFireTime: number;
  
  primaryFireMode: FireMode;
  secondaryFireMode: FireMode | null;

  constructor(
    id: string,
    name: string,
    ammoType: AmmoType,
    damage: number,
    fireRate: number,
    projectileSpeed: number,
    primaryFireMode: FireMode,
    secondaryFireMode: FireMode | null = null
  ) {
    this.id = id;
    this.name = name;
    this.ammoType = ammoType;
    this.damage = damage;
    this.fireRate = fireRate;
    this.projectileSpeed = projectileSpeed;
    this.lastFireTime = 0;
    this.primaryFireMode = primaryFireMode;
    this.secondaryFireMode = secondaryFireMode;
  }

  canFire(): boolean {
    const now = performance.now();
    const timeSinceLastFire = now - this.lastFireTime;
    const fireInterval = 1000 / this.fireRate; // ms between shots
    
    return timeSinceLastFire >= fireInterval;
  }

  fire(
    mode: 'primary' | 'secondary',
    position: THREE.Vector3,
    direction: THREE.Vector3,
    ownerId: string
  ): Projectile[] | null {
    if (!this.canFire()) return null;
    
    const fireMode = mode === 'primary' ? this.primaryFireMode : this.secondaryFireMode;
    if (!fireMode) return null;
    
    this.lastFireTime = performance.now();
    
    const projectiles: Projectile[] = [];
    
    for (let i = 0; i < fireMode.projectilesPerShot; i++) {
      // Apply spread
      const spreadDir = direction.clone();
      if (fireMode.spreadAngle > 0) {
        const spreadX = (Math.random() - 0.5) * fireMode.spreadAngle;
        const spreadY = (Math.random() - 0.5) * fireMode.spreadAngle;
        spreadDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadX);
        spreadDir.applyAxisAngle(new THREE.Vector3(1, 0, 0), spreadY);
      }
      
      spreadDir.normalize();
      
      const projectile: Projectile = {
        position: position.clone(),
        velocity: spreadDir.multiplyScalar(this.projectileSpeed),
        damage: this.damage,
        owner: ownerId,
      };
      
      projectiles.push(projectile);
    }
    
    return projectiles;
  }
}
