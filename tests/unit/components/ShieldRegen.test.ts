import { describe, it, expect } from 'vitest';
import { HealthComponent } from '../../../src/components/HealthComponent';

const step = (h: HealthComponent, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) h.updateShield(dt);
};

describe('shield regen', () => {
  it('waits 5 s after a hit, then refills the shield', () => {
    const h = new HealthComponent(100, 100);
    h.shieldRegen = true;
    h.takeDamage(60);
    expect(h.armor).toBe(40);
    step(h, 4.9);
    expect(h.armor).toBe(40);
    step(h, 0.5);
    expect(h.armor).toBeGreaterThan(40);
    expect(h.regenerating).toBe(true);
    step(h, 5);
    expect(h.armor).toBe(100);
    expect(h.regenerating).toBe(false);
  });

  it('a new hit restarts the 5 s wait', () => {
    const h = new HealthComponent(100, 100);
    h.shieldRegen = true;
    h.takeDamage(50);
    step(h, 4);
    h.takeDamage(10);
    step(h, 4);
    expect(h.armor).toBe(40);
    step(h, 1.5);
    expect(h.armor).toBeGreaterThan(40);
  });

  it('only refills the shield, never health', () => {
    const h = new HealthComponent(100, 100);
    h.shieldRegen = true;
    h.takeDamage(150);
    expect(h.health).toBe(50);
    step(h, 10);
    expect(h.armor).toBe(100);
    expect(h.health).toBe(50);
  });

  it('is off unless turned on, and stops when dead', () => {
    const enemy = new HealthComponent(30, 50);
    enemy.takeDamage(20);
    step(enemy, 10);
    expect(enemy.armor).toBe(30);

    const dead = new HealthComponent(10, 100);
    dead.shieldRegen = true;
    dead.takeDamage(200);
    step(dead, 10);
    expect(dead.armor).toBe(0);
  });
});
