/**
 * Main entry point for the FPS game
 */

import { GameEngine } from './GameEngine';
import { createLevel1 } from './levels/SampleLevels';
import { EntityType } from './types';
import { GameOverScreen } from './ui/GameOverScreen';

console.log('FPS Game - Starting...');

// Initialize game when DOM is ready
window.addEventListener('DOMContentLoaded', async () => {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  
  if (!canvas) {
    console.error('Canvas element not found');
    return;
  }

  const titleScreen = document.getElementById('title-screen');
  document.body.classList.add('menu');

  const game = new GameEngine();
  try {
    await game.initialize(canvas);
  } catch (err) {
    console.error(err);
    const msg = document.createElement('div');
    msg.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
      'background:#111;color:#fff;font:16px sans-serif;text-align:center;padding:2em;z-index:9999';
    msg.innerHTML =
      '<div style="max-width:40em;line-height:1.6">' +
      'WebGL is not available in this browser.<br><br>' +
      'Turn on hardware acceleration, or fully restart the browser, then reload.<br>' +
      'Check <code>chrome://gpu</code> to see if WebGL is disabled.</div>';
    document.body.appendChild(msg);
    titleScreen?.classList.add('gone');
    return;
  }
  
  // Register and load level
  const level1 = createLevel1();
  game.getLevelManager().registerLevel(level1);
  await game.getLevelManager().loadLevel('level1');
  
  // Create player entity
  game.createPlayer();

  // Read-only world access for the HUD (compass, objective, hit markers)
  game.getHUDSystem().setWorldSource({
    getLevel: () => game.getLevelManager().getCurrentLevel(),
    getEnemies: () => game.getEntityManager().getEntitiesByType(EntityType.ENEMY),
    getCamera: () => game.getRenderSystem().camera,
  });
  
  // Dev-only handle for debugging and automated checks
  if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
    (window as unknown as { __game: GameEngine }).__game = game;
  }

  // Compile all shaders and build all guns now, so play never stalls on them.
  // This also draws the level, which shows blurred behind the title screen.
  game.prewarm();
  titleScreen?.classList.add('ready');

  console.log('Game initialized. Click to start and lock pointer...');
  
  // Game over: the engine freezes the world on death; the screen offers retry or main menu
  const requestLock = (): void => {
    // RETRY is a user gesture, so the browser allows locking the mouse again
    try { void (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed: click the game to lock */ }
  };
  const gameOver = new GameOverScreen({
    onRetry: () => {
      game.restartRun();
      requestLock();
    },
    onMenu: () => {
      game.returnToMenu();
      document.body.classList.add('menu');
      if (titleScreen) {
        titleScreen.classList.remove('gone');
        void titleScreen.offsetWidth; // let the fade-in start from the hidden state
        titleScreen.classList.remove('hidden');
      }
    },
  });
  game.onGameOver = (stats) => gameOver.show(stats);

  // Start game on canvas click (title screen lets clicks through). Runs again after MAIN MENU.
  canvas.addEventListener('click', () => {
    if (game.getGameState() === 'MENU') {
      game.start();
      document.body.classList.remove('menu');
      if (titleScreen) {
        titleScreen.classList.add('hidden');
        setTimeout(() => titleScreen.classList.add('gone'), 400);
      }
      console.log('Game started!');
    }
  });
});
