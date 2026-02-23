/**
 * Unit tests for Entity class
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Entity } from '../../../src/core/Entity';
import { EntityType } from '../../../src/types';
import { Component } from '../../../src/core/Component';

class MockComponent implements Component {
  type = 'MockComponent';
  updateCalled = false;

  update(deltaTime: number): void {
    this.updateCalled = true;
  }
}

describe('Entity', () => {
  let entity: Entity;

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

    const retrieved = entity.getComponent<MockComponent>('MockComponent');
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
    class MockComponent1 implements Component {
      type = 'MockComponent1';
      updateCalled = false;
      update(deltaTime: number): void {
        this.updateCalled = true;
      }
    }

    class MockComponent2 implements Component {
      type = 'MockComponent2';
      updateCalled = false;
      update(deltaTime: number): void {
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
