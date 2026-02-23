/**
 * Base Component interface for the Entity-Component System
 */

export interface Component {
  type: string;
  update(deltaTime: number): void;
}

export abstract class BaseComponent implements Component {
  abstract type: string;

  update(deltaTime: number): void {
    // Default implementation - can be overridden by subclasses
  }
}
