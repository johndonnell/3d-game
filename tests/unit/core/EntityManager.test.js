/**
 * Unit tests for EntityManager class
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { EntityManager } from '../../../src/core/EntityManager';
import { EntityType } from '../../../src/types';
class TestComponent {
    constructor(value) {
        this.type = 'TestComponent';
        this.value = value;
    }
    update(deltaTime) {
        this.value += deltaTime;
    }
}
describe('EntityManager', () => {
    let manager;
    beforeEach(() => {
        manager = new EntityManager();
    });
    describe('Entity lifecycle', () => {
        it('should create entity with unique ID', () => {
            const entity1 = manager.createEntity(EntityType.PLAYER);
            const entity2 = manager.createEntity(EntityType.ENEMY);
            expect(entity1.id).not.toBe(entity2.id);
            expect(entity1.type).toBe(EntityType.PLAYER);
            expect(entity2.type).toBe(EntityType.ENEMY);
        });
        it('should get entity by ID', () => {
            const entity = manager.createEntity(EntityType.PLAYER);
            const retrieved = manager.getEntity(entity.id);
            expect(retrieved).toBe(entity);
        });
        it('should return null for non-existent entity', () => {
            const retrieved = manager.getEntity('non-existent');
            expect(retrieved).toBeNull();
        });
        it('should destroy entity', () => {
            const entity = manager.createEntity(EntityType.PLAYER);
            manager.destroyEntity(entity.id);
            expect(manager.getEntity(entity.id)).toBeNull();
        });
        it('should get all entities', () => {
            manager.createEntity(EntityType.PLAYER);
            manager.createEntity(EntityType.ENEMY);
            manager.createEntity(EntityType.POWERUP);
            const allEntities = manager.getAllEntities();
            expect(allEntities.length).toBe(3);
        });
        it('should get entities by type', () => {
            manager.createEntity(EntityType.PLAYER);
            manager.createEntity(EntityType.ENEMY);
            manager.createEntity(EntityType.ENEMY);
            manager.createEntity(EntityType.POWERUP);
            const enemies = manager.getEntitiesByType(EntityType.ENEMY);
            expect(enemies.length).toBe(2);
            expect(enemies.every((e) => e.type === EntityType.ENEMY)).toBe(true);
        });
    });
    describe('Component management', () => {
        it('should add component to entity', () => {
            const entity = manager.createEntity(EntityType.PLAYER);
            const component = new TestComponent(10);
            manager.addComponent(entity.id, component);
            expect(entity.hasComponent('TestComponent')).toBe(true);
        });
        it('should get component from entity', () => {
            const entity = manager.createEntity(EntityType.PLAYER);
            const component = new TestComponent(10);
            manager.addComponent(entity.id, component);
            const retrieved = manager.getComponent(entity.id, 'TestComponent');
            expect(retrieved).toBe(component);
            expect(retrieved?.value).toBe(10);
        });
        it('should remove component from entity', () => {
            const entity = manager.createEntity(EntityType.PLAYER);
            const component = new TestComponent(10);
            manager.addComponent(entity.id, component);
            manager.removeComponent(entity.id, 'TestComponent');
            expect(entity.hasComponent('TestComponent')).toBe(false);
        });
        it('should handle component operations on non-existent entity', () => {
            const component = new TestComponent(10);
            // Should not throw
            manager.addComponent('non-existent', component);
            manager.removeComponent('non-existent', 'TestComponent');
            const retrieved = manager.getComponent('non-existent', 'TestComponent');
            expect(retrieved).toBeNull();
        });
    });
    describe('Update', () => {
        it('should update all entities', () => {
            const entity1 = manager.createEntity(EntityType.PLAYER);
            const entity2 = manager.createEntity(EntityType.ENEMY);
            const component1 = new TestComponent(0);
            const component2 = new TestComponent(0);
            manager.addComponent(entity1.id, component1);
            manager.addComponent(entity2.id, component2);
            manager.update(1.0);
            expect(component1.value).toBe(1.0);
            expect(component2.value).toBe(1.0);
        });
        it('should clear all entities', () => {
            manager.createEntity(EntityType.PLAYER);
            manager.createEntity(EntityType.ENEMY);
            manager.clear();
            expect(manager.getAllEntities().length).toBe(0);
        });
    });
});
