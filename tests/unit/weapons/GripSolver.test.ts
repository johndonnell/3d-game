/**
 * Build-time grip solve: each gun's hands land on their controls and stay within the mesh budget.
 */

import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

// jsdom has no 2D canvas; the gun textures only need a context that accepts draw calls.
const noop = () => {};
const gradient = { addColorStop: noop };
const ctx2d = new Proxy({}, {
  get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => gradient : noop),
  set: () => true,
});
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx2d as unknown as RenderingContext);
import { PistolModel } from '../../../src/weapons/models/PistolModel';
import { MachineGunModel } from '../../../src/weapons/models/MachineGunModel';
import { LaserGunModel } from '../../../src/weapons/models/LaserGunModel';
import { RocketLauncherModel } from '../../../src/weapons/models/RocketLauncherModel';
import { boneOf, FINGER_COUNT, THUMB_F } from '../../../src/weapons/models/Hands';

const rigs = {
  pistol: () => PistolModel.build(),
  machinegun: () => MachineGunModel.build(),
  'laser-gun': () => LaserGunModel.build(),
  'rocket-launcher': () => RocketLauncherModel.build(),
};

describe.each(Object.entries(rigs))('%s grip', (_name, build) => {
  const rig = build();

  it('puts the index pad on the trigger, at rest and pulled', () => {
    const ud = rig.rightHand.root.userData;
    expect(ud.indexRestErr).toBeLessThan(0.006);
    expect(ud.indexErr).toBeLessThan(0.006);
  });

  it('seats every palm on the gun and lands the trigger thumb along the frame', () => {
    const solves = rig.rightHand.root.userData.solve as { palm: number; thumbErr: number | null }[];
    expect(solves[0].thumbErr).not.toBeNull();
    expect(solves[0].thumbErr!).toBeLessThan(0.012);
    for (const s of [...solves, ...(rig.leftHand.root.userData.solve as typeof solves)]) {
      expect(Math.abs(s.palm)).toBeLessThan(0.002);
      if (s.thumbErr !== null) expect(s.thumbErr).toBeLessThan(0.012);
    }
  });

  it('pulls the trigger by curling the index finger', () => {
    const flex = (pose: Float32Array) => pose[0] + pose[3] + pose[6];
    expect(flex(rig.rightPull)).toBeGreaterThan(flex(rig.rightGrip.pose));
  });

  it('stays within the viewmodel mesh budget', () => {
    let meshes = 0;
    rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    expect(meshes).toBeLessThan(30);
    expect(rig.rightHand.bones.length).toBe(1 + FINGER_COUNT * 3);
    expect(boneOf(THUMB_F, 0)).toBeGreaterThan(0);
  });
});
