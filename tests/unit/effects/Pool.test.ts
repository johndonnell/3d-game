import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Pool, RingBuffer } from '../../../src/effects/Pool';
import { FxSystem, FX_LIMITS, IMPACT } from '../../../src/effects/FxSystem';

describe('Pool', () => {
  it('preallocates and hands out each item once up to capacity', () => {
    let made = 0;
    const pool = new Pool(3, () => ({ id: made++ }));
    expect(made).toBe(3);
    const a = pool.acquire(), b = pool.acquire(), c = pool.acquire();
    expect(new Set([a, b, c]).size).toBe(3);
    expect(pool.activeCount).toBe(3);
    expect(pool.acquire()).toBeNull(); // capped, never grows
    expect(made).toBe(3);
  });

  it('reuses released items', () => {
    const pool = new Pool(2, (i) => ({ i }));
    const a = pool.acquire()!;
    pool.acquire();
    expect(pool.acquire()).toBeNull();
    expect(pool.release(a)).toBe(true);
    expect(pool.activeCount).toBe(1);
    expect(pool.acquire()).toBe(a);
  });

  it('ignores double release and unknown items', () => {
    const pool = new Pool(2, (i) => ({ i }));
    const a = pool.acquire()!;
    expect(pool.release(a)).toBe(true);
    expect(pool.release(a)).toBe(false);
    expect(pool.release({ i: 99 })).toBe(false);
    expect(pool.activeCount).toBe(0);
  });

  it('keeps live items in [0, activeCount) when releasing while iterating backwards', () => {
    const pool = new Pool(5, (i) => ({ i }));
    for (let n = 0; n < 5; n++) pool.acquire();
    for (let i = pool.activeCount - 1; i >= 0; i--) if (pool.items[i].i % 2 === 0) pool.releaseAt(i);
    expect(pool.activeCount).toBe(2);
    expect(pool.items.slice(0, 2).map((x) => x.i).sort()).toEqual([1, 3]);
  });
});

describe('RingBuffer', () => {
  it('recycles the oldest slot once full and reports a capped count', () => {
    const ring = new RingBuffer(3, (i) => ({ i }));
    const first = ring.next();
    ring.next();
    ring.next();
    expect(ring.activeCount).toBe(3);
    expect(ring.next()).toBe(first);
    expect(ring.activeCount).toBe(3);
  });
});

describe('FxSystem pools', () => {
  const setup = () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    return { scene, fx: new FxSystem(scene, camera) };
  };

  it('adds its objects once and never changes the scene graph while firing', () => {
    const { scene, fx } = setup();
    const children = scene.children.length;
    for (let i = 0; i < 200; i++) {
      fx.begin(1 / 60);
      fx.muzzleFlash(0, 1, 0, 'machinegun');
      fx.impact(0, 1, 5, 0, 0, -1, IMPACT.bullet, true);
      fx.explosion(0, 1, 5, 5, 0, 1, 0, true);
      fx.finish(1 / 60);
    }
    expect(scene.children.length).toBe(children);
  });

  it('caps particles and decals, then drains back to zero', () => {
    const { fx } = setup();
    fx.begin(0.016);
    for (let i = 0; i < 100; i++) fx.explosion(0, 1, 0, 5, 0, 1, 0, true);
    fx.finish(0.016);
    expect(fx.stats.particles).toBeLessThanOrEqual(FX_LIMITS.particles);
    expect(fx.stats.decals).toBeLessThanOrEqual(FX_LIMITS.decals);
    expect(fx.stats.decals).toBe(FX_LIMITS.decals);
    for (let i = 0; i < 600; i++) {
      fx.begin(0.05);
      fx.finish(0.05);
    }
    expect(fx.stats.particles).toBe(0);
    expect(fx.stats.decals).toBe(0); // all faded out
  });

  it('acid drop meshes are pooled and capped', () => {
    const { fx } = setup();
    const drops = Array.from({ length: FX_LIMITS.acidDrops + 5 }, () => fx.acquireDrop());
    expect(drops.filter(Boolean).length).toBe(FX_LIMITS.acidDrops);
    const d = drops[0]!;
    expect(d.root.visible).toBe(true);
    fx.releaseDrop(d);
    expect(d.root.visible).toBe(false);
    expect(fx.acquireDrop()).toBe(d);
  });
});
