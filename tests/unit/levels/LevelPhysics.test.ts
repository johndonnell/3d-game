import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Level } from '../../../src/levels/Level';
import { LevelPhysics, STEP_HEIGHT } from '../../../src/levels/LevelPhysics';
import { createLevel1 } from '../../../src/levels/SampleLevels';

function box(level: Level, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
  m.position.set(x, y + h / 2, z);
  level.addGeometry(m);
  return m;
}

function makeLevel(): Level {
  return new Level('t', 'test', { type: 'eliminate_all', target: 0, current: 0 });
}

describe('LevelPhysics', () => {
  it('ground is 0 with no geometry', () => {
    const ph = new LevelPhysics(makeLevel());
    expect(ph.getGroundHeight(0, 0, 0)).toBe(0);
  });

  it('steps up onto a low box but not a tall one', () => {
    const level = makeLevel();
    box(level, 2, STEP_HEIGHT - 0.05, 2, 0, 0, 0);
    box(level, 2, 3, 2, 10, 0, 0);
    const ph = new LevelPhysics(level);
    expect(ph.getGroundHeight(0, 0, 0)).toBeCloseTo(STEP_HEIGHT - 0.05);
    expect(ph.getGroundHeight(10, 0, 0)).toBe(0);
    expect(ph.isBlocked(0, 0, 0, 1.8, 0.6)).toBe(false);
    expect(ph.isBlocked(10, 0, 0, 1.8, 0.6)).toBe(true);
  });

  it('walks under an overhead slab and stands on top of it', () => {
    const level = makeLevel();
    box(level, 4, 0.4, 4, 0, 5.1, 0);
    const ph = new LevelPhysics(level);
    expect(ph.isBlocked(0, 0, 0, 1.8, 0.6)).toBe(false);
    expect(ph.getGroundHeight(0, 0, 0)).toBe(0);
    expect(ph.getGroundHeight(0, 0, 5.5)).toBeCloseTo(5.5);
  });

  it('finds ladders by volume', () => {
    const level = makeLevel();
    level.ladders.push(new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 5, 0.5)));
    const ph = new LevelPhysics(level);
    expect(ph.getLadder(0, 0, 1)).not.toBeNull();
    expect(ph.getLadder(2, 0, 1)).toBeNull();
    expect(ph.getLadder(0, 0, 6)).toBeNull();
  });

  it('moves a lift between its stops and carries the walkable top', () => {
    const level = makeLevel();
    const slab = box(level, 3, 0.3, 3, 0, 0, 0);
    level.lifts.push({ mesh: slab, bottomTop: 0.3, topTop: 5.5, thickness: 0.3, speed: 2, pause: 0 });
    const ph = new LevelPhysics(level);
    expect(ph.getGroundHeight(0, 0, 0)).toBeCloseTo(0.3);
    let feet = 0.3;
    for (let i = 0; i < 400; i++) {
      ph.update(0.02, new THREE.Vector3(0, feet + 0.9, 0), feet, feet + 1.8);
      feet = ph.getGroundHeight(0, 0, feet);
      if (feet > 5.4) break;
    }
    expect(feet).toBeGreaterThan(5.4);
  });
});

describe('createLevel1', () => {
  const level = createLevel1();

  it('has 100 enemies (28 bugs, 32 lizards, 40 nagas) and adds ladders and a lift', () => {
    expect(level.enemies.length).toBe(100);
    const count = (t: string) => level.enemies.filter((e) => e.type === t).length;
    expect(count('GRUNT')).toBe(28);
    expect(count('HEAVY')).toBe(32);
    expect(count('SOLDIER')).toBe(40);
    // every enemy got its own free spot (none stacked on the fallback point)
    const keys = new Set(level.enemies.map((e) => `${e.position.x.toFixed(2)},${e.position.z.toFixed(2)}`));
    expect(keys.size).toBe(100);
    expect(level.ladders.length).toBeGreaterThanOrEqual(2);
    expect(level.lifts.length).toBeGreaterThanOrEqual(1);
  });

  it('spawns no enemy inside solid geometry', () => {
    const ph = new LevelPhysics(level);
    for (const e of level.enemies) {
      expect(ph.isBlocked(e.position.x, e.position.z, 0, 1.8, 0.4)).toBe(false);
    }
  });

  it('player spawn is clear', () => {
    const sp = level.spawnPoints[0].position;
    const ph = new LevelPhysics(level);
    expect(ph.isBlocked(sp.x, sp.z, 0, 1.8, 0.6)).toBe(false);
  });
});

import { segmentHit, hasLineOfSight } from '../../../src/levels/ColliderCache';

describe('shots and line of sight', () => {
  const level = new Level('los', 'los', { type: 'eliminate_all', target: 0, current: 0 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.5), new THREE.MeshBasicMaterial());
  wall.position.set(0, 1.5, 0);
  level.addGeometry(wall);
  const low = new THREE.Mesh(new THREE.BoxGeometry(4, 1.3, 0.5), new THREE.MeshBasicMaterial());
  low.position.set(10, 0.65, 0);
  level.addGeometry(low);

  it('a wall blocks a shot and reports the hit point on its face', () => {
    const hit = segmentHit(level.geometry, new THREE.Vector3(0, 1, -5), new THREE.Vector3(0, 1, 5));
    expect(hit).not.toBeNull();
    expect(hit!.z).toBeCloseTo(-0.25, 2);
  });

  it('a shot that stops short of the wall is clear', () => {
    expect(segmentHit(level.geometry, new THREE.Vector3(0, 1, -5), new THREE.Vector3(0, 1, -1))).toBeNull();
  });

  it('low cover hides a crouching target but not a standing one', () => {
    const shooter = new THREE.Vector3(10, 1, -8);
    expect(hasLineOfSight(level.geometry, shooter, new THREE.Vector3(10, 0.68, 1))).toBe(false);
    expect(hasLineOfSight(level.geometry, shooter, new THREE.Vector3(10, 1.35, 1))).toBe(true);
  });
});
