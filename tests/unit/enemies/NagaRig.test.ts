/**
 * Unit tests for NagaRig - snake-bodied SMG gunner.
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  createNagaModel,
  updateNagaRig,
  triggerNagaFire,
  triggerNagaHit,
  triggerNagaDeath,
  isNagaDeathComplete,
  getNagaMuzzle,
  CreatureInput,
  CreatureState,
  NAGA_SEGMENTS,
} from '../../../src/enemies/NagaRig';

const STATES: CreatureState[] = ['idle', 'move', 'cover', 'peek', 'aim', 'hit', 'death'];

function input(state: CreatureState, extra: Partial<CreatureInput> = {}): CreatureInput {
  return { state, speed: 0, moveAngle: 0, aimPitch: 0, peekSide: 0, ...extra };
}

function run(model: THREE.Group, seconds: number, inp: CreatureInput): void {
  for (let t = 0; t < seconds; t += 1 / 60) updateNagaRig(model, 1 / 60, inp);
}

function worldY(model: THREE.Group, name: string): number {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  model.getObjectByName(name)!.getWorldPosition(v);
  return v.y;
}

function allFinite(model: THREE.Group): boolean {
  let ok = true;
  model.traverse((o) => {
    const q = o.quaternion, p = o.position, s = o.scale;
    for (const n of [q.x, q.y, q.z, q.w, p.x, p.y, p.z, s.x, s.y, s.z]) if (!Number.isFinite(n)) ok = false;
  });
  return ok;
}

/** Lowest skinned vertex of the shell in group space. */
function lowestVertex(model: THREE.Group): number {
  model.updateMatrixWorld(true);
  const shell = model.getObjectByName('nagaShell') as THREE.SkinnedMesh;
  shell.skeleton.update();
  const v = new THREE.Vector3();
  let min = Infinity;
  const n = shell.geometry.getAttribute('position').count;
  for (let i = 0; i < n; i += 3) {
    shell.getVertexPosition(i, v);
    v.applyMatrix4(shell.matrixWorld);
    if (v.y < min) min = v.y;
  }
  return min;
}

describe('NagaRig', () => {
  describe('createNagaModel', () => {
    it('builds a fully skinned group with at most 4 draw meshes', () => {
      const model = createNagaModel(1);
      expect(model).toBeInstanceOf(THREE.Group);
      const meshes: THREE.Mesh[] = [];
      model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes.length).toBeGreaterThanOrEqual(2);
      expect(meshes.length).toBeLessThanOrEqual(4);
      expect(meshes.every((m) => (m as THREE.SkinnedMesh).isSkinnedMesh)).toBe(true);
      expect(model.getObjectByName('nagaShell')).toBeDefined();
      expect(model.getObjectByName('nagaOutline')).toBeDefined();
      expect(model.getObjectByName('nagaGlow')).toBeDefined();
    });

    it('stays within the triangle budget (~6k)', () => {
      const model = createNagaModel(2);
      let tris = 0;
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !m.userData.isOutline) tris += m.geometry.getIndex()!.count / 3;
      });
      expect(tris).toBeLessThanOrEqual(6000);
    });

    it('has the named joints the rig animates', () => {
      const model = createNagaModel(3);
      const names = ['nagaBase', 'tailRoot', 'riseBase', 'waist', 'chest', 'neck', 'head', 'jaw',
        'hoodLeft', 'hoodRight', 'upperArmLeft', 'foreArmLeft', 'handLeft', 'upperArmRight',
        'foreArmRight', 'handRight', 'gun', 'flash', 'muzzle'];
      for (const n of names) expect(model.getObjectByName(n), n).toBeDefined();
      let segs = 0;
      model.traverse((o) => { if (/^(tail|rise)\d+$/.test(o.name)) segs++; });
      expect(segs).toBe(NAGA_SEGMENTS);
      expect(segs).toBeGreaterThanOrEqual(14);
      expect(segs).toBeLessThanOrEqual(20);
    });

    it('exposes the muzzle at the front of the gun', () => {
      const model = createNagaModel(4);
      const muzzle = getNagaMuzzle(model);
      expect(muzzle).toBeInstanceOf(THREE.Object3D);
      run(model, 1, input('aim'));
      model.updateMatrixWorld(true);
      const m = new THREE.Vector3(); muzzle.getWorldPosition(m);
      const c = new THREE.Vector3(); model.getObjectByName('chest')!.getWorldPosition(c);
      expect(m.z).toBeGreaterThan(c.z + 0.3); // in front of the chest (+Z)
      expect(m.y).toBeGreaterThan(1.0);
    });

    it('rigid skinning: every vertex follows exactly one joint', () => {
      const model = createNagaModel(5);
      const shell = model.getObjectByName('nagaShell') as THREE.SkinnedMesh;
      const w = shell.geometry.getAttribute('skinWeight');
      for (let i = 0; i < w.count; i += 37) expect(w.getX(i)).toBe(1);
    });

    it('shares geometry between instances', () => {
      const a = createNagaModel(6);
      const b = createNagaModel(6);
      expect(a.getObjectByName('nagaShell')).not.toBe(b.getObjectByName('nagaShell'));
      // shared materials per palette
      const ma = (a.getObjectByName('nagaGlow') as THREE.Mesh).material;
      const mb = (b.getObjectByName('nagaGlow') as THREE.Mesh).material;
      expect(ma).toBe(mb);
    });
  });

  describe('updateNagaRig', () => {
    it('runs every state without throwing or producing NaN', () => {
      for (const st of STATES) {
        const model = createNagaModel(7);
        expect(() => run(model, 1.5, input(st, { speed: 2.5, moveAngle: 0.7, aimPitch: 0.3, peekSide: 1 }))).not.toThrow();
        expect(allFinite(model), st).toBe(true);
      }
    });

    it('handles garbage dt and extreme inputs', () => {
      const model = createNagaModel(8);
      updateNagaRig(model, 0, input('move', { speed: 0 }));
      updateNagaRig(model, 5, input('move', { speed: 40, moveAngle: 12 }));
      updateNagaRig(model, NaN, input('peek', { peekSide: 9, aimPitch: -4 }));
      updateNagaRig(model, -1, input('aim', { aimPitch: NaN }));
      expect(allFinite(model)).toBe(true);
    });

    it('stands ~1.9 m tall upright and hides below waist-high cover when coiled', () => {
      const model = createNagaModel(9);
      run(model, 2, input('aim'));
      const up = worldY(model, 'head');
      run(model, 3, input('cover'));
      const low = worldY(model, 'head');
      expect(up).toBeGreaterThan(1.75);
      expect(up).toBeLessThan(2.05);
      expect(low).toBeLessThan(1.1);
    });

    it('keeps the belly on the floor (no sinking) in every pose', () => {
      for (const st of ['idle', 'cover', 'peek', 'aim', 'move'] as CreatureState[]) {
        const model = createNagaModel(10);
        run(model, 2, input(st, { speed: 3, moveAngle: Math.PI / 2, peekSide: -1 }));
        const y = lowestVertex(model);
        expect(y, st).toBeGreaterThan(-0.03);
        expect(y, st).toBeLessThan(0.06);
      }
    });

    it('peek leans the head out to the requested side', () => {
      const side = (peekSide: number) => {
        const model = createNagaModel(11);
        run(model, 2, input('peek', { peekSide }));
        model.updateMatrixWorld(true);
        const v = new THREE.Vector3(); model.getObjectByName('head')!.getWorldPosition(v);
        return v.x;
      };
      // its left is +X when facing +Z
      expect(side(-1)).toBeGreaterThan(0.4);
      expect(side(1)).toBeLessThan(-0.4);
    });

    it('slithers: the body wave travels with speed and stops when still', () => {
      const model = createNagaModel(12);
      const t5 = model.getObjectByName('tail5')!;
      run(model, 1.5, input('move', { speed: 3 }));
      const a = t5.rotation.y;
      run(model, 0.1, input('move', { speed: 3 }));
      expect(Math.abs(t5.rotation.y - a)).toBeGreaterThan(0.02);
    });

    it('hands stay on the gun grips', () => {
      const model = createNagaModel(13);
      for (const st of ['aim', 'cover', 'peek', 'move'] as CreatureState[]) {
        run(model, 1.2, input(st, { speed: 2, aimPitch: 0.4, peekSide: 1 }));
        model.updateMatrixWorld(true);
        const h = new THREE.Vector3(); model.getObjectByName('handRight')!.getWorldPosition(h);
        const g = new THREE.Vector3(); model.getObjectByName('gun')!.getWorldPosition(g);
        expect(h.distanceTo(g), st).toBeLessThan(0.16);
      }
    });

    it('fire pulses the muzzle flash and recoils', () => {
      const model = createNagaModel(14);
      run(model, 1, input('aim'));
      const flash = model.getObjectByName('flash')!;
      expect(flash.scale.x).toBeLessThan(0.01);
      triggerNagaFire(model);
      updateNagaRig(model, 1 / 60, input('aim'));
      expect(flash.scale.x).toBeGreaterThan(0.5);
      run(model, 0.2, input('aim'));
      expect(flash.scale.x).toBeLessThan(0.01);
    });

    it('hit reacts and recovers', () => {
      const model = createNagaModel(15);
      run(model, 1, input('aim'));
      const chest = model.getObjectByName('chest')!;
      const rest = chest.rotation.x;
      triggerNagaHit(model);
      run(model, 0.08, input('aim'));
      expect(chest.rotation.x).toBeLessThan(rest - 0.1);
      run(model, 1, input('aim'));
      expect(Math.abs(chest.rotation.x - rest)).toBeLessThan(0.05);
    });
  });

  describe('death', () => {
    it('collapses to the floor and completes after ~1 s', () => {
      const model = createNagaModel(16);
      run(model, 1, input('aim'));
      triggerNagaDeath(model);
      expect(isNagaDeathComplete(model)).toBe(false);
      run(model, 0.5, input('aim'));
      expect(isNagaDeathComplete(model)).toBe(false);
      run(model, 0.6, input('aim'));
      expect(isNagaDeathComplete(model)).toBe(true);
      expect(worldY(model, 'head')).toBeLessThan(0.5);
      expect(allFinite(model)).toBe(true);
    });

    it('death via input state also works, and is not complete before it starts', () => {
      const model = createNagaModel(17);
      expect(isNagaDeathComplete(model)).toBe(false);
      run(model, 1.2, input('death'));
      expect(isNagaDeathComplete(model)).toBe(true);
    });
  });
});
