/**
 * GameEngine - Main game engine coordinating all systems
 */

import { EntityManager } from './core/EntityManager';
import { PhysicsSystem } from './systems/PhysicsSystem';
import { InputSystem } from './systems/InputSystem';
import { AudioSystem } from './systems/AudioSystem';
import { RenderSystem } from './systems/RenderSystem';
import { LevelManager } from './levels/LevelManager';
import { GameState } from './types';

export class GameEngine {
  private entityManager: EntityManager;
  private physicsSystem: PhysicsSystem;
  private inputSystem: InputSystem;
  private audioSystem: AudioSystem;
  private renderSystem: RenderSystem;
  private levelManager: LevelManager;
  private gameState: GameState;
  private lastTime: number;
  private animationFrameId: number | null;

  constructor() {
    this.entityManager = new EntityManager();
    this.physicsSystem = new PhysicsSystem(this.entityManager);
    this.inputSystem = new InputSystem();
    this.audioSystem = new AudioSystem();
    this.renderSystem = new RenderSystem();
    this.levelManager = new LevelManager(this.renderSystem);
    this.gameState = GameState.MENU;
    this.lastTime = 0;
    this.animationFrameId = null;
  }

  async initialize(canvas: HTMLCanvasElement): Promise<void> {
    this.renderSystem.initialize(canvas);
    this.inputSystem.initialize(canvas);
    this.audioSystem.initialize();
  }

  start(): void {
    this.gameState = GameState.PLAYING;
    this.lastTime = performance.now();
    this.gameLoop();
  }

  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private gameLoop = (): void => {
    const currentTime = performance.now();
    const deltaTime = (currentTime - this.lastTime) / 1000; // Convert to seconds
    this.lastTime = currentTime;

    this.update(deltaTime);
    this.render();

    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  };

  update(deltaTime: number): void {
    if (this.gameState !== GameState.PLAYING) return;

    // Update input
    this.inputSystem.update();

    // Update entities
    this.entityManager.update(deltaTime);

    // Update physics
    this.physicsSystem.update(deltaTime);

    // Check game over condition
    this.checkGameOver();
  }

  render(): void {
    this.renderSystem.render();
  }

  private checkGameOver(): void {
    // Placeholder for game over logic
    // Would check player health and trigger GAME_OVER state
  }

  getGameState(): GameState {
    return this.gameState;
  }

  setGameState(state: GameState): void {
    this.gameState = state;
  }

  getEntityManager(): EntityManager {
    return this.entityManager;
  }

  getLevelManager(): LevelManager {
    return this.levelManager;
  }

  getInputSystem(): InputSystem {
    return this.inputSystem;
  }

  getPhysicsSystem(): PhysicsSystem {
    return this.physicsSystem;
  }

  getAudioSystem(): AudioSystem {
    return this.audioSystem;
  }

  getRenderSystem(): RenderSystem {
    return this.renderSystem;
  }
}
