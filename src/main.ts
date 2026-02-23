/**
 * Main entry point for the FPS game
 */

import { GameEngine } from './GameEngine';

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
  
  console.log('Game initialized. Press any key to start...');
  
  // Start game on any key press
  window.addEventListener('keydown', () => {
    if (game.getGameState() === 'MENU') {
      game.start();
      console.log('Game started!');
    }
  }, { once: true });
});
