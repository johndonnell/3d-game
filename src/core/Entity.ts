/**
 * Entity class for the Entity-Component System
 */

import { EntityType } from '../types';
import { Component } from './Component';

export class Entity {
  id: string;
  type: EntityType;
  components: Map<string, Component>;
  active: boolean;

  constructor(id: string, type: EntityType) {
    this.id = id;
    this.type = type;
    this.components = new Map<string, Component>();
    this.active = true;
  }

  addComponent(component: Component): void {
    this.components.set(component.type, component);
  }

  removeComponent(componentType: string): void {
    this.components.delete(componentType);
  }

  getComponent<T extends Component>(componentType: string): T | null {
    return (this.components.get(componentType) as T) || null;
  }

  hasComponent(componentType: string): boolean {
    return this.components.has(componentType);
  }

  update(deltaTime: number): void {
    if (!this.active) return;
    
    for (const component of this.components.values()) {
      component.update(deltaTime);
    }
  }
}
