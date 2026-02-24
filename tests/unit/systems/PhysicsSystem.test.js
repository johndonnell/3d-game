/**
 * Unit tests for PhysicsSystem
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { PhysicsSystem } from '../../../src/systems/PhysicsSystem';
import { EntityManager } from '../../../src/core/EntityManager';
import { CollisionComponent } from '../../../src/components/CollisionComponent';
import { EntityType } from '../../../src/types';
describe('PhysicsSystem', () => {
    let physicsSystem;
    let entityManager;
    beforeEach(() => {
        entityManager = new EntityManager();
        physicsSystem = new PhysicsSystem(entityManager);
    });
    describe('Collision Detection', () => {
        it('should detect collision between overlapping entities', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.ENEMY);
            const box1 = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            const box2 = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));
            const collision1 = new CollisionComponent(box1);
            const collision2 = new CollisionComponent(box2);
            entity1.addComponent(collision1);
            entity2.addComponent(collision2);
            const collisions = physicsSystem.checkCollisions();
            expect(collisions.length).toBe(1);
            expect(collisions[0].entityA).toBe(entity1);
            expect(collisions[0].entityB).toBe(entity2);
        });
        it('should not detect collision between non-overlapping entities', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.ENEMY);
            const box1 = new THREE.Box3(new THREE.Vector3(-2, -2, -2), new THREE.Vector3(-1, -1, -1));
            const box2 = new THREE.Box3(new THREE.Vector3(1, 1, 1), new THREE.Vector3(2, 2, 2));
            entity1.addComponent(new CollisionComponent(box1));
            entity2.addComponent(new CollisionComponent(box2));
            const collisions = physicsSystem.checkCollisions();
            expect(collisions.length).toBe(0);
        });
        it('should respect collision masks', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.ENEMY);
            const box1 = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            const box2 = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));
            // Different collision masks that don't overlap
            entity1.addComponent(new CollisionComponent(box1, 0x0001));
            entity2.addComponent(new CollisionComponent(box2, 0x0002));
            const collisions = physicsSystem.checkCollisions();
            expect(collisions.length).toBe(0);
        });
        it('should trigger collision callbacks', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.ENEMY);
            const box1 = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            const box2 = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));
            let callback1Called = false;
            let callback2Called = false;
            const collision1 = new CollisionComponent(box1);
            collision1.onCollisionCallback = () => { callback1Called = true; };
            const collision2 = new CollisionComponent(box2);
            collision2.onCollisionCallback = () => { callback2Called = true; };
            entity1.addComponent(collision1);
            entity2.addComponent(collision2);
            physicsSystem.checkCollisions();
            expect(callback1Called).toBe(true);
            expect(callback2Called).toBe(true);
        });
    });
    describe('Collision Resolution', () => {
        it('should separate overlapping entities', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.ENEMY);
            const box1 = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            const box2 = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));
            const collision1 = new CollisionComponent(box1);
            const collision2 = new CollisionComponent(box2);
            entity1.addComponent(collision1);
            entity2.addComponent(collision2);
            // Get initial centers
            const center1Before = new THREE.Vector3();
            const center2Before = new THREE.Vector3();
            collision1.boundingBox.getCenter(center1Before);
            collision2.boundingBox.getCenter(center2Before);
            physicsSystem.resolveCollision(entity1, entity2);
            // Get centers after resolution
            const center1After = new THREE.Vector3();
            const center2After = new THREE.Vector3();
            collision1.boundingBox.getCenter(center1After);
            collision2.boundingBox.getCenter(center2After);
            // Centers should have moved apart
            const distanceBefore = center1Before.distanceTo(center2Before);
            const distanceAfter = center1After.distanceTo(center2After);
            expect(distanceAfter).toBeGreaterThan(distanceBefore);
        });
        it('should not resolve trigger collisions', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.POWERUP);
            const box1 = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            const box2 = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));
            const collision1 = new CollisionComponent(box1);
            const collision2 = new CollisionComponent(box2, 0xffffffff, true); // trigger
            entity1.addComponent(collision1);
            entity2.addComponent(collision2);
            const originalBox1 = collision1.boundingBox.clone();
            const originalBox2 = collision2.boundingBox.clone();
            physicsSystem.resolveCollision(entity1, entity2);
            // Trigger collisions should not be resolved
            expect(collision1.boundingBox.equals(originalBox1)).toBe(true);
            expect(collision2.boundingBox.equals(originalBox2)).toBe(true);
        });
    });
    describe('Raycasting', () => {
        it('should detect raycast hit on entity', () => {
            const entity = entityManager.createEntity(EntityType.ENEMY);
            const box = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            entity.addComponent(new CollisionComponent(box));
            const origin = new THREE.Vector3(-5, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const hit = physicsSystem.raycast(origin, direction, 10);
            expect(hit).not.toBeNull();
            expect(hit?.entity).toBe(entity);
            expect(hit?.distance).toBeLessThan(10);
        });
        it('should return null when raycast misses', () => {
            const entity = entityManager.createEntity(EntityType.ENEMY);
            const box = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            entity.addComponent(new CollisionComponent(box));
            const origin = new THREE.Vector3(-5, 10, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const hit = physicsSystem.raycast(origin, direction, 10);
            expect(hit).toBeNull();
        });
        it('should respect max distance', () => {
            const entity = entityManager.createEntity(EntityType.ENEMY);
            const box = new THREE.Box3(new THREE.Vector3(9, 0, 0), new THREE.Vector3(11, 2, 2));
            entity.addComponent(new CollisionComponent(box));
            const origin = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const hit = physicsSystem.raycast(origin, direction, 5);
            expect(hit).toBeNull();
        });
    });
    describe('Update', () => {
        it('should process physics update without errors', () => {
            const entity1 = entityManager.createEntity(EntityType.PLAYER);
            const entity2 = entityManager.createEntity(EntityType.ENEMY);
            const box1 = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
            const box2 = new THREE.Box3(new THREE.Vector3(5, 5, 5), new THREE.Vector3(7, 7, 7));
            entity1.addComponent(new CollisionComponent(box1));
            entity2.addComponent(new CollisionComponent(box2));
            expect(() => physicsSystem.update(0.016)).not.toThrow();
        });
    });
});
