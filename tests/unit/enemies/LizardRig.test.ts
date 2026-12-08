/**
 * Unit tests for LizardRig - lizard gunman model and procedural animation
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  createLizardModel,
  updateLizardRig,
  triggerLizardFire,
  triggerLizardHit,
  triggerLizardDeath,
  isLizardDeathComplete,
  getLizardMuzzle,
  CreatureInput,
  CreatureState,
} from '../../../src/enemies/LizardRig';

const DT = 1 / 60;

function input(state: CreatureState, extra: Partial<CreatureInput> = {}): CreatureInput {
  return { state, speed: 0, moveAngle: 0, aimPitch: 0, peekSide: 0, ...extra };
}

function run(model: THREE.Group, seconds: number, inp: CreatureInput): void {
  for (let t = 0; t < seconds; t += DT) updateLizardRig(model, DT, inp);
}

function meshes(model: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  model.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
}

function tris(m: THREE.Mesh): number {
  return m.geometry.index!.count / 3;
}

/** Posed extent of the skinned shell, in the group's parent space. */
function shellBox(model: THREE.Group): THREE.Box3 {
  model.updateMatrixWorld(true);
  const shell = model.getObjectByName('lizardShell') as THREE.SkinnedMesh;
  shell.skeleton.update();
  shell.computeBoundingBox();
  return shell.boundingBox!.clone().applyMatrix4(shell.matrixWorld);
}

function worldPos(o: THREE.Object3D): THREE.Vector3 {
  return o.getWorldPosition(new THREE.Vector3());
}

function allFinite(model: THREE.Object3D): boolean {
  let ok = true;
  model.traverse((o) => {
    const q = o.quaternion, p = o.position, s = o.scale;
    if (![q.x, q.y, q.z, q.w, p.x, p.y, p.z, s.x, s.y, s.z].every(Number.isFinite)) ok = false;
  });
  return ok;
}

const JOINTS = [
  'hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'frillL', 'frillR',
  'upperArmL', 'forearmL', 'handL', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'ankleL', 'toesL', 'thighR', 'shinR', 'ankleR', 'toesR',
  'tail0', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'gun', 'muzzle', 'muzzleFlash',
];

describe('LizardRig', () => {
  describe('createLizardModel', () => {
    it('builds a group with every named joint', () => {
      const model = createLizardModel(0);
      expect(model).toBeInstanceOf(THREE.Group);
      for (const name of JOINTS) expect(model.getObjectByName(name), name).toBeInstanceOf(THREE.Object3D);
    });

    it('is fully skinned into at most 4 meshes', () => {
      const model = createLizardModel(0);
      const ms = meshes(model);
      expect(ms.length).toBeLessThanOrEqual(4);
      expect(ms.every((m) => (m as THREE.SkinnedMesh).isSkinnedMesh)).toBe(true);
      for (const n of ['lizardShell', 'lizardOutline', 'lizardGlow', 'lizardGlowDim']) {
        expect(model.getObjectByName(n), n).toBeDefined();
      }
      const glow = model.getObjectByName('lizardGlow') as THREE.Mesh;
      expect((glow.material as THREE.MeshStandardMaterial).emissiveIntensity).toBeGreaterThanOrEqual(1);
      // rigid skinning: one joint per vertex
      const w = (model.getObjectByName('lizardShell') as THREE.Mesh).geometry.getAttribute('skinWeight');
      for (let i = 0; i < w.count; i += 97) expect(w.getX(i)).toBe(1);
    });

    it('stays inside the triangle budget', () => {
      const model = createLizardModel(0);
      const visible = meshes(model).filter((m) => !m.userData.isOutline).reduce((s, m) => s + tris(m), 0);
      expect(visible).toBeLessThanOrEqual(6000);
    });

    it('does not use BoxGeometry', () => {
      const model = createLizardModel(0);
      expect(meshes(model).some((m) => m.geometry instanceof THREE.BoxGeometry)).toBe(false);
    });

    it('varies colour by seed', () => {
      const a = (createLizardModel(0).getObjectByName('lizardShell') as THREE.Mesh).geometry.getAttribute('color');
      const b = (createLizardModel(1).getObjectByName('lizardShell') as THREE.Mesh).geometry.getAttribute('color');
      let diff = 0;
      for (let i = 0; i < Math.min(a.count, b.count); i += 11) diff += Math.abs(a.getX(i) - b.getX(i));
      expect(diff).toBeGreaterThan(0.5);
    });

    it('stands about 1.9 m tall with feet on the ground, facing +Z', () => {
      const model = createLizardModel(0);
      const box = shellBox(model);
      expect(box.max.y).toBeGreaterThan(1.75);
      expect(box.max.y).toBeLessThan(2.05);
      expect(box.min.y).toBeGreaterThan(-0.03);
      expect(box.min.y).toBeLessThan(0.05);
      const head = worldPos(model.getObjectByName('head')!);
      const tailTip = worldPos(model.getObjectByName('tail5')!);
      expect(head.z).toBeGreaterThan(tailTip.z);
    });
  });

  describe('getLizardMuzzle', () => {
    it('returns the muzzle under the right hand, in front of the body when aiming', () => {
      const model = createLizardModel(0);
      const muzzle = getLizardMuzzle(model);
      expect(muzzle).toBeInstanceOf(THREE.Object3D);
      let p: THREE.Object3D | null = muzzle;
      let underHand = false;
      while (p) { if (p.name === 'handR') underHand = true; p = p.parent; }
      expect(underHand).toBe(true);
      run(model, 1.5, input('aim'));
      const m = worldPos(muzzle);
      expect(m.z).toBeGreaterThan(0.5);
      expect(m.y).toBeGreaterThan(1.3);
      expect(m.y).toBeLessThan(1.8);
    });

    it('follows aim pitch', () => {
      const up = createLizardModel(0);
      const down = createLizardModel(0);
      run(up, 1.5, input('aim', { aimPitch: 0.6 }));
      run(down, 1.5, input('aim', { aimPitch: -0.6 }));
      expect(worldPos(getLizardMuzzle(up)).y).toBeGreaterThan(worldPos(getLizardMuzzle(down)).y + 0.2);
    });
  });

  describe('updateLizardRig', () => {
    const states: CreatureState[] = ['idle', 'move', 'cover', 'peek', 'aim', 'hit', 'death'];

    it('runs every state (and odd inputs) without producing NaN', () => {
      for (const st of states) {
        const model = createLizardModel(3);
        for (const extra of [{}, { speed: 6, moveAngle: Math.PI / 2 }, { speed: 3, moveAngle: Math.PI, peekSide: -1, aimPitch: 1.5 }, { speed: NaN, aimPitch: NaN, peekSide: NaN, moveAngle: NaN }]) {
          expect(() => run(model, 0.6, input(st, extra))).not.toThrow();
          expect(allFinite(model), `${st} ${JSON.stringify(extra)}`).toBe(true);
        }
      }
    });

    it('handles zero, negative and huge dt', () => {
      const model = createLizardModel(0);
      updateLizardRig(model, 0, input('aim'));
      updateLizardRig(model, -1, input('move', { speed: 4 }));
      updateLizardRig(model, 5, input('cover'));
      expect(allFinite(model)).toBe(true);
    });

    it('blends between states without snapping', () => {
      const model = createLizardModel(0);
      run(model, 1.5, input('aim'));
      const head = model.getObjectByName('head')!;
      let prev = worldPos(head);
      let maxStep = 0;
      for (let i = 0; i < 90; i++) {
        updateLizardRig(model, DT, input(i < 45 ? 'cover' : 'peek', { peekSide: 1 }));
        const p = worldPos(head);
        maxStep = Math.max(maxStep, p.distanceTo(prev));
        prev = p;
      }
      expect(maxStep).toBeLessThan(0.06); // < 3.6 m/s head speed at 60 fps
    });

    it('crouches below waist-high cover', () => {
      const model = createLizardModel(0);
      run(model, 2, input('cover'));
      expect(shellBox(model).max.y).toBeLessThan(1.2);
    });

    it('peeks out to the requested side', () => {
      const right = createLizardModel(0);
      const left = createLizardModel(0);
      run(right, 1.5, input('peek', { peekSide: 1 }));
      run(left, 1.5, input('peek', { peekSide: -1 }));
      // facing +Z, the creature's right is -X
      expect(worldPos(right.getObjectByName('head')!).x).toBeLessThan(-0.15);
      expect(worldPos(left.getObjectByName('head')!).x).toBeGreaterThan(0.15);
      expect(worldPos(getLizardMuzzle(right)).z).toBeGreaterThan(0.4);
    });

    for (const [label, angle] of [['forward run', 0], ['strafe left', Math.PI / 2], ['backpedal', Math.PI]] as const) {
      it(`keeps planted feet still in the world (${label})`, () => {
        const model = createLizardModel(0);
        const speed = label === 'forward run' ? 5 : 3;
        const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
        const toes = model.getObjectByName('toesL')!;
        const step = (n: number, onFrame?: (p: THREE.Vector3) => void) => {
          for (let i = 0; i < n; i++) {
            model.position.addScaledVector(dir, speed * DT);
            updateLizardRig(model, DT, input('move', { speed, moveAngle: angle }));
            model.updateMatrixWorld(true);
            onFrame?.(worldPos(toes));
          }
        };
        step(120); // reach steady gait
        let prev: THREE.Vector3 | null = null;
        let planted = 0, slide = 0;
        step(120, (p) => {
          if (prev && p.y < 0.04 && prev.y < 0.04) { planted++; slide += Math.hypot(p.x - prev.x, p.z - prev.z); }
          prev = p.clone();
        });
        expect(planted).toBeGreaterThan(20);
        // average slide per planted frame well under the body's travel per frame
        expect(slide / planted).toBeLessThan(speed * DT * 0.25);
      });
    }

    it('fire pulses the muzzle flash and kicks the gun', () => {
      const model = createLizardModel(0);
      run(model, 1.5, input('aim'));
      const flash = model.getObjectByName('muzzleFlash')!;
      const before = worldPos(getLizardMuzzle(model));
      expect(flash.scale.x).toBeLessThan(0.01);
      triggerLizardFire(model);
      updateLizardRig(model, DT, input('aim'));
      expect(flash.scale.x).toBeGreaterThan(0.3);
      run(model, 0.05, input('aim'));
      expect(worldPos(getLizardMuzzle(model)).y).toBeGreaterThan(before.y);
      run(model, 0.4, input('aim'));
      expect(flash.scale.x).toBeLessThan(0.01);
    });

    it('hit reaction moves the head and settles', () => {
      const model = createLizardModel(0);
      run(model, 1.5, input('aim'));
      const head = model.getObjectByName('head')!;
      const rest = worldPos(head);
      triggerLizardHit(model);
      run(model, 0.1, input('aim'));
      expect(worldPos(head).distanceTo(rest)).toBeGreaterThan(0.02);
      run(model, 1.0, input('aim'));
      expect(worldPos(head).distanceTo(rest)).toBeLessThan(0.02);
    });
  });

  describe('death', () => {
    it('completes about 1 s after it starts and ends lying down', () => {
      const model = createLizardModel(0);
      run(model, 1, input('aim'));
      expect(isLizardDeathComplete(model)).toBe(false);
      triggerLizardDeath(model);
      run(model, 0.5, input('death'));
      expect(isLizardDeathComplete(model)).toBe(false);
      run(model, 0.6, input('death'));
      expect(isLizardDeathComplete(model)).toBe(true);
      const box = shellBox(model);
      expect(box.max.y).toBeLessThan(0.8);
      expect(box.min.y).toBeGreaterThan(-0.12);
      expect(allFinite(model)).toBe(true);
    });

    it('starts from the death state alone and ignores fire/hit afterwards', () => {
      const model = createLizardModel(0);
      run(model, 1.2, input('death'));
      triggerLizardFire(model);
      triggerLizardHit(model);
      run(model, 0.2, input('death'));
      expect(isLizardDeathComplete(model)).toBe(true);
      expect(model.getObjectByName('muzzleFlash')!.scale.x).toBeLessThan(0.01);
    });
  });
});
