/**
 * CollisionComponent - Handles collision detection for entities
 */

import * as THREE from 'three';
import { BaseComponent } from '../core/Component';
import { Entity } from '../core/Entity';

export class CollisionComponent extends BaseComponent {
  type = 'CollisionComponent';
  boundingBox: THREE.Box3;
  collisionMask: number;
  isTrigger: boolean;
  onCollisionCallback?: (other: Entity) => void;

  constructor(
    boundingBox: THREE.Box3,
    collisionMask: number = 0xffffffff,
    isTrigger: boolean = false
  ) {
    super();
    this.boundingBox = boundingBox;
    this.collisionMask = collisionMask;
    this.isTrigger = isTrigger;
  }

  checkCollision(other: CollisionComponent): boolean {
    return this.boundingBox.intersectsBox(other.boundingBox);
  }

  onCollision(other: Entity): void {
    if (this.onCollisionCallback) {
      this.onCollisionCallback(other);
    }
  }

  updateBoundingBox(position: THREE.Vector3, size: THREE.Vector3): void {
    const halfSize = size.clone().multiplyScalar(0.5);
    this.boundingBox.min.copy(position).sub(halfSize);
    this.boundingBox.max.copy(position).add(halfSize);
  }
}
