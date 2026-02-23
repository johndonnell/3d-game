/**
 * Main entry point for the FPS game
 */

import { GameEngine } from './GameEngine';
import { createLevel1 } from './levels/SampleLevels';

console.log('FPS Game - Starting...');

// Initialize game when DOM is ready
window.addEventListener('DOMContentLoaded', async () => {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  
  if (!canvas) {
    console.error('Canvas element not found');
    return;
  }

  const game = new GameEngine();
  await game.initialize(canvas);
  
  // Register and load level
  const level1 = createLevel1();
  game.getLevelManager().registerLevel(level1);
  await game.getLevelManager().loadLevel('level1');
  
  // Create player entity
  game.createPlayer();
  
  console.log('Game initialized. Click to start and lock pointer...');
  
  // Start game on canvas click
  canvas.addEventListener('click', () => {
    if (game.getGameState() === 'MENU') {
      game.start();
      console.log('Game started!');
    }
  }, { once: true });
});
