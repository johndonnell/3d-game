/**
 * Game over and retry logic of the engine, run headless (no WebGL: the renderer is never initialised).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { GameEngine, RunStats } from '../../../src/GameEngine';
import { createLevel1 } from '../../../src/levels/SampleLevels';
import { EntityType, GameState } from '../../../src/types';
import { HealthComponent } from '../../../src/components/HealthComponent';
import { WeaponComponent } from '../../../src/components/WeaponComponent';

// jsdom has no 2D canvas: textures only need a context that accepts every call
function fakeContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const ctx: CanvasRenderingContext2D = new Proxy(store, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'getImageData' || k === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => ctx;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return ctx;
}
HTMLCanvasElement.prototype.getContext = (() => fakeContext()) as unknown as HTMLCanvasElement['getContext'];

async function makeEngine(): Promise<GameEngine> {
  const game = new GameEngine();
  game.getHUDSystem().initialize();
  const level = createLevel1();
  game.getLevelManager().registerLevel(level);
  await game.getLevelManager().loadLevel('level1');
  game.createPlayer();
  return game;
}

const health = (g: GameEngine) => g.getPlayer()!.getComponent<HealthComponent>('HealthComponent')!;
const weapons = (g: GameEngine) => g.getPlayer()!.getComponent<WeaponComponent>('WeaponComponent')!;
const enemies = (g: GameEngine) => g.getEntityManager().getEntitiesByType(EntityType.ENEMY);
const enemyMeshes = (g: GameEngine) => {
  let n = 0;
  g.getRenderSystem().scene.traverse((o) => { if (o.userData?.isEnemyRoot || o.name === 'grunt') n++; });
  return n;
};

// Each test builds a full engine with 100 enemies (~1.5 s locally, slower on CI runners)
describe('GameEngine game over and retry', { timeout: 30000 }, () => {
  let game: GameEngine;
  let initialEnemies: number;

  beforeEach(async () => {
    document.body.innerHTML = '';
    game = await makeEngine();
    initialEnemies = enemies(game).length;
    game.setGameState(GameState.PLAYING);
  });

  it('spawns enemies for the test to be meaningful', () => {
    expect(initialEnemies).toBeGreaterThan(0);
  });

  it('ends the run when health reaches 0 (HealthComponent lookup works)', () => {
    let got: RunStats | null = null;
    game.onGameOver = (s) => { got = s; };
    health(game).takeDamage(1000);
    game.update(0.016);
    expect(game.getGameState()).toBe(GameState.GAME_OVER);
    expect(got).not.toBeNull();
    expect(got!.kills).toBe(0);
  });

  it('fires onGameOver once, and the frozen world no longer simulates', () => {
    let calls = 0;
    game.onGameOver = () => { calls++; };
    health(game).takeDamage(1000);
    game.update(0.016);
    game.update(0.016);
    game.update(0.016);
    expect(calls).toBe(1);
    const t = game.getRunStats().timeSeconds;
    game.update(0.5);
    expect(game.getRunStats().timeSeconds).toBe(t);
  });

  it('does not end the run while the player is alive', () => {
    health(game).takeDamage(99);
    game.update(0.016);
    expect(game.getGameState()).toBe(GameState.PLAYING);
  });

  it('counts time survived only while playing', () => {
    game.update(0.05);
    game.update(0.05);
    expect(game.getRunStats().timeSeconds).toBeCloseTo(0.1, 5);
  });

  it('death beat moves the camera down and keeps going after the beat', () => {
    const cam = game.getRenderSystem().camera;
    game.update(0.016);
    health(game).takeDamage(1000);
    game.update(0.016);
    const y0 = cam.position.y;
    for (let i = 0; i < 80; i++) game.update(1 / 60);
    expect(cam.position.y).toBeLessThan(y0 - 0.2);
  });

  it('retry gives a fresh run: health, ammo, position, enemies', () => {
    const player = game.getPlayer()!;
    const spawn = player.position.clone();

    // Wreck the run
    const w = weapons(game);
    w.getMagazineState()!.current = 0;
    w.ammunition.forEach((_, k) => w.ammunition.set(k, 0));
    w.switchWeapon(2);
    player.position.set(50, 3, 50);
    for (const e of enemies(game).slice(0, 5)) e.getComponent<HealthComponent>('HealthComponent')!.takeDamage(9999);
    health(game).takeDamage(1000);
    game.update(0.016);
    expect(game.getGameState()).toBe(GameState.GAME_OVER);

    game.restartRun();

    expect(game.getGameState()).toBe(GameState.PLAYING);
    expect(health(game).health).toBe(100);
    expect(health(game).armor).toBe(health(game).maxArmor);
    expect(player.position.distanceTo(spawn)).toBeLessThan(1e-6);
    expect(weapons(game).activeWeaponIndex).toBe(0);
    expect(weapons(game).getCurrentMagazineAmmo()).toBeGreaterThan(0);
    expect([...weapons(game).ammunition.values()].every((n) => n > 0)).toBe(true);
    expect(enemies(game)).toHaveLength(initialEnemies);
    expect(game.getRunStats()).toEqual({ kills: 0, timeSeconds: 0, shotsFired: 0 });
  });

  it('retry twice does not accumulate entities or enemy meshes', () => {
    const entityCount = game.getEntityManager().getAllEntities().length;
    const meshes = enemyMeshes(game);
    const sceneChildren = game.getRenderSystem().scene.children.length;
    for (let i = 0; i < 3; i++) {
      health(game).takeDamage(1000);
      game.update(0.016);
      game.restartRun();
    }
    expect(game.getEntityManager().getAllEntities()).toHaveLength(entityCount);
    expect(enemyMeshes(game)).toBe(meshes);
    expect(game.getRenderSystem().scene.children.length).toBe(sceneChildren);
  });

  it('main menu resets the world and waits in MENU, ready to start again', () => {
    health(game).takeDamage(1000);
    game.update(0.016);
    game.returnToMenu();
    expect(game.getGameState()).toBe(GameState.MENU);
    expect(health(game).health).toBe(100);
    expect(enemies(game)).toHaveLength(initialEnemies);
    game.update(1); // menu: nothing simulates
    expect(game.getRunStats().timeSeconds).toBe(0);
  });

  it('switches to the rocket launcher with key 4 and cycles slots with the mouse wheel', () => {
    const input = game.getInputSystem();
    input.keys.set('Digit4', true);
    game.update(0.016);
    input.keys.set('Digit4', false);
    expect(weapons(game).activeWeaponIndex).toBe(3);
    expect(weapons(game).getActiveWeapon()!.id).toBe('rocket-launcher');
    input.handleWheel({ deltaY: 100 }); // next: wraps to slot 1
    game.update(0.016);
    expect(weapons(game).activeWeaponIndex).toBe(0);
    input.handleWheel({ deltaY: -100 }); // previous: back to the launcher
    game.update(0.016);
    expect(weapons(game).activeWeaponIndex).toBe(3);
  });

  it('a fired rocket empties the tube and the launcher reloads by itself', () => {
    const input = game.getInputSystem();
    input.keys.set('Digit4', true);
    game.update(0.016);
    input.keys.set('Digit4', false);
    for (let i = 0; i < 40; i++) game.update(1 / 60); // the raise animation finishes (real time drives the model)
    const wm = (game as unknown as { weaponModel: { update(dt: number, p: unknown, q: unknown): void } }).weaponModel;
    const cam = game.getRenderSystem().camera;
    for (let i = 0; i < 60; i++) wm.update(1 / 60, cam.position, cam.quaternion);
    input.keys.set('Mouse0', true);
    game.update(0.016);
    input.keys.set('Mouse0', false);
    expect(game.getRunStats().shotsFired).toBe(1);
    expect(weapons(game).getCurrentMagazineAmmo()).toBe(0);
    for (let i = 0; i < 40; i++) game.update(1 / 60);
    expect(weapons(game).isReloading()).toBe(true);
  });

  it('can die again after a retry', () => {
    health(game).takeDamage(1000);
    game.update(0.016);
    game.restartRun();
    let calls = 0;
    game.onGameOver = () => { calls++; };
    health(game).takeDamage(1000);
    game.update(0.016);
    expect(calls).toBe(1);
    expect(game.getGameState()).toBe(GameState.GAME_OVER);
  });
});
