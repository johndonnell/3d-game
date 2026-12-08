import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Pool, RingBuffer } from '../../../src/effects/Pool';
import { FxSystem, FX_LIMITS, IMPACT } from '../../../src/effects/FxSystem';
import { TOON_FX_LIMITS } from '../../../src/effects/ToonFx';
import { CameraShake, blastTrauma } from '../../../src/effects/CameraShake';

describe('CameraShake', () => {
  it('scales with distance, decays to rest, and the punch spring returns', () => {
    expect(blastTrauma(2, 7)).toBeGreaterThan(blastTrauma(15, 7));
    expect(blastTrauma(40, 7)).toBe(0);
    const s = new CameraShake();
    s.add(0.8);
    s.punch(1.6);
    let peak = 0;
    for (let i = 0; i < 30; i++) { s.update(1 / 60); peak = Math.max(peak, Math.abs(s.pitch)); }
    expect(peak).toBeGreaterThan(0.02);
    for (let i = 0; i < 240; i++) s.update(1 / 60);
    expect(s.trauma).toBe(0);
    expect(Math.abs(s.pitch)).toBeLessThan(1e-3);
  });
});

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

  it('rocket blasts never allocate past their caps or change the scene graph, and drain to zero', () => {
    const { scene, fx } = setup();
    let objects = 0;
    scene.traverse(() => { objects++; });
    const batchCapacity = fx.toon.batches.map((b) => b.capacity);
    for (let i = 0; i < 60; i++) {
      fx.begin(1 / 60);
      fx.rocketExplosion(i % 7, 0, -10, 0, 1, 0, true);
      fx.rocketExplosion(0, 2, -10, 0, 0, 1, true);
      fx.rocketLaunch(0, 1.5, 0);
      for (let k = 0; k < 40; k++) fx.toon.trailPuff(0, 1, -k * 0.5);
      fx.finish(1 / 60);
      const s = fx.stats;
      expect(s.particles).toBeLessThanOrEqual(FX_LIMITS.particles);
      expect(s.puffs).toBeLessThanOrEqual(TOON_FX_LIMITS.puffs);
      expect(s.trailPuffs).toBeLessThanOrEqual(TOON_FX_LIMITS.trailPuffs);
      expect(s.chunks).toBeLessThanOrEqual(TOON_FX_LIMITS.chunks);
      expect(s.rings).toBeLessThanOrEqual(TOON_FX_LIMITS.rings);
      for (const b of fx.toon.batches) expect(b.used).toBeLessThanOrEqual(b.capacity);
    }
    // Saturated, still capped
    expect(fx.stats.puffs).toBeGreaterThan(TOON_FX_LIMITS.puffs * 0.9);
    let after = 0;
    scene.traverse(() => { after++; });
    expect(after).toBe(objects);
    expect(fx.toon.batches.map((b) => b.capacity)).toEqual(batchCapacity);
    for (let i = 0; i < 200; i++) { fx.begin(0.05); fx.finish(0.05); }
    const s = fx.stats;
    expect(s.puffs + s.trailPuffs + s.chunks + s.rings + s.particles).toBe(0);
  });

  it('pools rocket meshes', () => {
    const { fx } = setup();
    const rockets = Array.from({ length: FX_LIMITS.rockets + 3 }, () => fx.acquireRocket());
    expect(rockets.filter(Boolean).length).toBe(FX_LIMITS.rockets);
    const r = rockets[0]!;
    expect(r.visible).toBe(true);
    fx.releaseRocket(r);
    expect(r.visible).toBe(false);
    expect(fx.acquireRocket()).toBe(r);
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
