/**
 * EntityManager - Manages entity lifecycle and component operations
 */

import { Entity } from './Entity';
import { Component } from './Component';
import { EntityType } from '../types';

export class EntityManager {
  private entities: Map<string, Entity>;
  private nextEntityId: number;

  constructor() {
    this.entities = new Map<string, Entity>();
    this.nextEntityId = 0;
  }

  createEntity(type: EntityType): Entity {
    const id = `entity_${this.nextEntityId++}`;
    const entity = new Entity(id, type);
    this.entities.set(id, entity);
    return entity;
  }

  destroyEntity(entityId: string): void {
    this.entities.delete(entityId);
  }

  getEntity(entityId: string): Entity | null {
    return this.entities.get(entityId) || null;
  }

  getAllEntities(): Entity[] {
    return Array.from(this.entities.values());
  }

  getEntitiesByType(type: EntityType): Entity[] {
    return Array.from(this.entities.values()).filter(
      (entity) => entity.type === type
    );
  }

  addComponent(entityId: string, component: Component): void {
    const entity = this.getEntity(entityId);
    if (entity) {
      entity.addComponent(component);
    }
  }

  removeComponent(entityId: string, componentType: string): void {
    const entity = this.getEntity(entityId);
    if (entity) {
      entity.removeComponent(componentType);
    }
  }

  getComponent<T extends Component>(
    entityId: string,
    componentType: string
  ): T | null {
    const entity = this.getEntity(entityId);
    return entity ? entity.getComponent<T>(componentType) : null;
  }

  update(deltaTime: number): void {
    for (const entity of this.entities.values()) {
      entity.update(deltaTime);
    }
  }

  clear(): void {
    this.entities.clear();
  }
}
