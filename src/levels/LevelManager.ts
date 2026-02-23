/**
 * LevelManager - Manages level loading and transitions
 */

import { Level } from './Level';
import { RenderSystem } from '../systems/RenderSystem';

export interface PlayerState {
  health: number;
  maxHealth: number;
  armor: number;
  ammunition: Map<string, number>;
  weapons: string[];
  activeWeaponIndex: number;
}

export class LevelManager {
  private currentLevel: Level | null;
  private levels: Map<string, Level>;
  private renderSystem: RenderSystem;
  private savedPlayerState: PlayerState | null;

  constructor(renderSystem: RenderSystem) {
    this.currentLevel = null;
    this.levels = new Map();
    this.renderSystem = renderSystem;
    this.savedPlayerState = null;
  }

  registerLevel(level: Level): void {
    this.levels.set(level.id, level);
  }

  async loadLevel(levelId: string): Promise<void> {
    const level = this.levels.get(levelId);
    if (!level) {
      console.error(`Level ${levelId} not found`);
      return;
    }

    // Unload current level
    if (this.currentLevel) {
      this.unloadLevel();
    }

    // Load new level
    this.currentLevel = level;
    level.initialize(this.renderSystem.scene);
  }

  unloadLevel(): void {
    if (this.currentLevel) {
      this.currentLevel.cleanup();
      this.currentLevel = null;
    }
  }

  getCurrentLevel(): Level | null {
    return this.currentLevel;
  }

  async transitionToNextLevel(): Promise<void> {
    // Placeholder for level transition logic
    console.log('Transitioning to next level...');
  }

  savePlayerState(state: PlayerState): void {
    this.savedPlayerState = { ...state };
  }

  restorePlayerState(): PlayerState | null {
    return this.savedPlayerState;
  }
}
