import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildCoverPoints, chooseCover, claim, release, ENTITY_Y } from '../../../src/enemies/CoverTactics';
import { CoverBrain, GunSpec } from '../../../src/enemies/CoverBrain';

const box = (x0: number, z0: number, x1: number, z1: number, h: number) =>
  new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, h, z1));

/** Minimal level group of BoxGeometry meshes, as ColliderCache expects */
function makeLevel(boxes: THREE.Box3[]): THREE.Group {
  const level = new THREE.Group();
  level.name = 'level';
  for (const b of boxes) {
    const s = b.getSize(new THREE.Vector3());
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.x, s.y, s.z));
    b.getCenter(m.position);
    level.add(m);
  }
  const scene = new THREE.Scene();
  scene.add(level);
  scene.updateMatrixWorld(true);
  return level;
}

const gun: GunSpec = { shotGap: 0.1, burst: 1, burstGap: 0.3, spreadDeg: 0, damage: 5, projectileSpeed: 30, color: 0xff0000, fireOnMove: false };

describe('CoverTactics', () => {
  it('builds crouch points around low cover and corner points on tall cover', () => {
    const pts = buildCoverPoints([box(0, 0, 2, 1, 1.1), box(10, 0, 11, 6, 3)], () => false);
    const low = pts.filter(p => p.low);
    const tall = pts.filter(p => !p.low);
    expect(low.length).toBeGreaterThanOrEqual(4);
    expect(tall.length).toBe(8); // 2 corner spots per face
    for (const p of pts) expect(p.hide.y).toBe(ENTITY_Y);
    // tall cover peeks step out sideways past the edge
    for (const p of tall) {
      expect(p.peek.distanceTo(p.hide)).toBeGreaterThan(0.7);
      expect(Math.abs(p.peekSide)).toBe(1);
    }
    // low cover peeks by standing up in place
    for (const p of low) expect(p.peek.distanceTo(p.hide)).toBe(0);
  });

  it('ignores floor slabs, upper-floor boxes and tiny posts', () => {
    const pts = buildCoverPoints([
      new THREE.Box3(new THREE.Vector3(-100, -0.5, -100), new THREE.Vector3(100, 0, 100)),
      new THREE.Box3(new THREE.Vector3(0, 4, 0), new THREE.Vector3(3, 5, 3)),
      box(0, 0, 0.3, 0.3, 2),
    ], () => false);
    expect(pts.length).toBe(0);
  });

  it('picks a spot with the crate between it and the player', () => {
    const level = makeLevel([box(-1, -0.5, 1, 0.5, 1.1)]);
    const pts = buildCoverPoints([box(-1, -0.5, 1, 0.5, 1.1)], () => false);
    const player = new THREE.Vector3(0, 0.9, 10);
    const c = chooseCover(level, pts, {
      self: new THREE.Vector3(3, 1, -3),
      playerEye: player.clone().setY(1.6),
      playerChest: player.clone().setY(1.35),
      preferredRange: 10, maxTravel: 16, owner: 'a',
    });
    expect(c).not.toBeNull();
    expect(c!.hide.z).toBeLessThan(0); // far side of the crate from the player
    expect(c!.normal.z).toBe(-1);
  });

  it('two enemies never share one spot', () => {
    const level = makeLevel([box(-1, -0.5, 1, 0.5, 1.1)]);
    const pts = buildCoverPoints([box(-1, -0.5, 1, 0.5, 1.1)], () => false);
    const q = { self: new THREE.Vector3(0, 1, -3), playerEye: new THREE.Vector3(0, 1.6, 10), playerChest: new THREE.Vector3(0, 1.35, 10), preferredRange: 10, maxTravel: 16 };
    const a = chooseCover(level, pts, { ...q, owner: 'a' });
    claim(a, 'a');
    const b = chooseCover(level, pts, { ...q, owner: 'b' });
    expect(b).not.toBe(a);
    release(a, 'a');
    expect(a!.owner).toBeNull();
  });

  it('brain goes to cover, peeks, and only shoots while peeking', () => {
    const boxes = [box(-1, -0.5, 1, 0.5, 1.1)];
    const level = makeLevel(boxes);
    const scene = level.parent!;
    const pos = new THREE.Vector3(2, 1, -4);
    const brain = new CoverBrain(pos, gun, 4, 22, 'me');
    const player = new THREE.Vector3(0, 0.9, 10);
    const chest = new THREE.Vector3(0, 1.35, 10);
    const seen = new Set<string>();
    let shotsInCover = 0, shots = 0;
    for (let i = 0; i < 60 * 12; i++) {
      const s = brain.update(1 / 60, scene, player, chest, 30, []);
      seen.add(brain.mode);
      if (s) { shots++; if (brain.input.state === 'cover') shotsInCover++; }
      expect(Number.isFinite(pos.x) && Number.isFinite(pos.z)).toBe(true);
    }
    expect(seen.has('cover')).toBe(true);
    expect(seen.has('peek')).toBe(true);
    expect(shots).toBeGreaterThan(0);
    expect(shotsInCover).toBe(0);
    brain.dispose();
  });

  it('ducks back when shot while peeking', () => {
    const boxes = [box(-1, -0.5, 1, 0.5, 1.1)];
    const level = makeLevel(boxes);
    const scene = level.parent!;
    const pos = new THREE.Vector3(0, 1, -1.35);
    const brain = new CoverBrain(pos, gun, 4, 22, 'me2');
    const player = new THREE.Vector3(0, 0.9, 10);
    const chest = new THREE.Vector3(0, 1.35, 10);
    let hp = 30;
    for (let i = 0; i < 60 * 10 && brain.mode !== 'peek'; i++) brain.update(1 / 60, scene, player, chest, hp, []);
    expect(brain.mode).toBe('peek');
    hp -= 10;
    brain.update(1 / 60, scene, player, chest, hp, []);
    expect(brain.mode).toBe('cover');
    brain.dispose();
  });
});
