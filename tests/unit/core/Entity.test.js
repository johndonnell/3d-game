/**
 * Unit tests for Entity class
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Entity } from '../../../src/core/Entity';
import { EntityType } from '../../../src/types';
class MockComponent {
    constructor() {
        this.type = 'MockComponent';
        this.updateCalled = false;
    }
    update(deltaTime) {
        this.updateCalled = true;
    }
}
describe('Entity', () => {
    let entity;
    beforeEach(() => {
        entity = new Entity('test-entity', EntityType.PLAYER);
    });
    it('should create entity with correct properties', () => {
        expect(entity.id).toBe('test-entity');
        expect(entity.type).toBe(EntityType.PLAYER);
        expect(entity.active).toBe(true);
        expect(entity.components.size).toBe(0);
    });
    it('should add component', () => {
        const component = new MockComponent();
        entity.addComponent(component);
        expect(entity.components.size).toBe(1);
        expect(entity.hasComponent('MockComponent')).toBe(true);
    });
    it('should get component', () => {
        const component = new MockComponent();
        entity.addComponent(component);
        const retrieved = entity.getComponent('MockComponent');
        expect(retrieved).toBe(component);
    });
    it('should return null for non-existent component', () => {
        const retrieved = entity.getComponent('NonExistent');
        expect(retrieved).toBeNull();
    });
    it('should remove component', () => {
        const component = new MockComponent();
        entity.addComponent(component);
        entity.removeComponent('MockComponent');
        expect(entity.hasComponent('MockComponent')).toBe(false);
        expect(entity.components.size).toBe(0);
    });
    it('should update all components', () => {
        class MockComponent1 {
            constructor() {
                this.type = 'MockComponent1';
                this.updateCalled = false;
            }
            update(deltaTime) {
                this.updateCalled = true;
            }
        }
        class MockComponent2 {
            constructor() {
                this.type = 'MockComponent2';
                this.updateCalled = false;
            }
            update(deltaTime) {
                this.updateCalled = true;
            }
        }
        const component1 = new MockComponent1();
        const component2 = new MockComponent2();
        entity.addComponent(component1);
        entity.addComponent(component2);
        entity.update(0.016);
        expect(component1.updateCalled).toBe(true);
        expect(component2.updateCalled).toBe(true);
    });
    it('should not update when inactive', () => {
        const component = new MockComponent();
        entity.addComponent(component);
        entity.active = false;
        entity.update(0.016);
        expect(component.updateCalled).toBe(false);
    });
});
