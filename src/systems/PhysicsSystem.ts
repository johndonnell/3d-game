/**
 * PhysicsSystem - Handles collision detection, gravity, and physics simulation
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { EntityManager } from '../core/EntityManager';
import { CollisionComponent } from '../components/CollisionComponent';

export interface RaycastHit {
  entity: Entity;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
}

export interface CollisionPair {
  entityA: Entity;
  entityB: Entity;
  contactPoint: THREE.Vector3;
  normal: THREE.Vector3;
}

export class PhysicsSystem {
  gravity: THREE.Vector3;
  private entityManager: EntityManager;

  constructor(entityManager: EntityManager, gravity: THREE.Vector3 = new THREE.Vector3(0, -9.81, 0)) {
    this.entityManager = entityManager;
    this.gravity = gravity;
  }

  update(deltaTime: number): void {
    // Apply gravity to all entities with collision components
    const entities = this.entityManager.getAllEntities();
    for (const entity of entities) {
      this.applyGravity(entity, deltaTime);
    }

    // Check and resolve collisions
    const collisions = this.checkCollisions();
    for (const collision of collisions) {
      this.resolveCollision(collision.entityA, collision.entityB);
    }
  }

  raycast(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance: number
  ): RaycastHit | null {
    const raycaster = new THREE.Raycaster(origin, direction.normalize(), 0, maxDistance);
    const entities = this.entityManager.getAllEntities();
    
    let closestHit: RaycastHit | null = null;
    let closestDistance = Infinity;

    for (const entity of entities) {
      const collision = entity.getComponent<CollisionComponent>('CollisionComponent');
      if (!collision) continue;

      // Simple ray-box intersection test
      const ray = new THREE.Ray(origin, direction.normalize());
      const intersectionPoint = new THREE.Vector3();
      
      if (ray.intersectBox(collision.boundingBox, intersectionPoint)) {
        const distance = origin.distanceTo(intersectionPoint);
        
        if (distance <= maxDistance && distance < closestDistance) {
          closestDistance = distance;
          
          // Calculate normal (simplified - use closest face)
          const center = new THREE.Vector3();
          collision.boundingBox.getCenter(center);
          const normal = intersectionPoint.clone().sub(center).normalize();
          
          closestHit = {
            entity,
            point: intersectionPoint.clone(),
            normal,
            distance,
          };
        }
      }
    }

    return closestHit;
  }

  checkCollisions(): CollisionPair[] {
    const collisions: CollisionPair[] = [];
    const entities = this.entityManager.getAllEntities();
    
    // Check all pairs of entities
    for (let i = 0; i < entities.length; i++) {
      const entityA = entities[i];
      const collisionA = entityA.getComponent<CollisionComponent>('CollisionComponent');
      if (!collisionA) continue;

      for (let j = i + 1; j < entities.length; j++) {
        const entityB = entities[j];
        const collisionB = entityB.getComponent<CollisionComponent>('CollisionComponent');
        if (!collisionB) continue;

        // Check collision mask compatibility
        if ((collisionA.collisionMask & collisionB.collisionMask) === 0) continue;

        if (collisionA.checkCollision(collisionB)) {
          // Calculate contact point (center between boxes)
          const centerA = new THREE.Vector3();
          const centerB = new THREE.Vector3();
          collisionA.boundingBox.getCenter(centerA);
          collisionB.boundingBox.getCenter(centerB);
          
          const contactPoint = centerA.clone().add(centerB).multiplyScalar(0.5);
          const normal = centerB.clone().sub(centerA).normalize();

          collisions.push({
            entityA,
            entityB,
            contactPoint,
            normal,
          });

          // Trigger collision callbacks
          collisionA.onCollision(entityB);
          collisionB.onCollision(entityA);
        }
      }
    }

    return collisions;
  }

  applyGravity(entity: Entity, deltaTime: number): void {
    const collision = entity.getComponent<CollisionComponent>('CollisionComponent');
    if (!collision) return;

    // Gravity is applied through velocity in MovementComponent
    // This is a placeholder for now - will be integrated with MovementComponent later
  }

  resolveCollision(entityA: Entity, entityB: Entity): void {
    const collisionA = entityA.getComponent<CollisionComponent>('CollisionComponent');
    const collisionB = entityB.getComponent<CollisionComponent>('CollisionComponent');
    
    if (!collisionA || !collisionB) return;

    // Skip resolution for trigger collisions
    if (collisionA.isTrigger || collisionB.isTrigger) return;

    // Calculate overlap and separation vector
    const centerA = new THREE.Vector3();
    const centerB = new THREE.Vector3();
    collisionA.boundingBox.getCenter(centerA);
    collisionB.boundingBox.getCenter(centerB);

    const sizeA = new THREE.Vector3();
    const sizeB = new THREE.Vector3();
    collisionA.boundingBox.getSize(sizeA);
    collisionB.boundingBox.getSize(sizeB);

    const delta = centerB.clone().sub(centerA);
    const overlapX = (sizeA.x + sizeB.x) / 2 - Math.abs(delta.x);
    const overlapY = (sizeA.y + sizeB.y) / 2 - Math.abs(delta.y);
    const overlapZ = (sizeA.z + sizeB.z) / 2 - Math.abs(delta.z);

    // Find minimum overlap axis and separate along it
    if (overlapX < overlapY && overlapX < overlapZ) {
      const separation = overlapX * Math.sign(delta.x);
      centerA.x -= separation / 2;
      centerB.x += separation / 2;
    } else if (overlapY < overlapZ) {
      const separation = overlapY * Math.sign(delta.y);
      centerA.y -= separation / 2;
      centerB.y += separation / 2;
    } else {
      const separation = overlapZ * Math.sign(delta.z);
      centerA.z -= separation / 2;
      centerB.z += separation / 2;
    }

    // Update bounding boxes with new positions
    collisionA.updateBoundingBox(centerA, sizeA);
    collisionB.updateBoundingBox(centerB, sizeB);
  }
}
