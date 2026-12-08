/**
 * NagaRig - naga gunner: armoured humanoid upper body on a ~3.4 m snake body.
 *
 * Skeleton (all rigid parts, baked by skinRigid into <= 4 skinned draws):
 *
 *   group (faces +Z, belly on y = 0)
 *   └ nagaBase            ground anchor where the body leaves the floor
 *     ├ tailRoot → tail0 … tail13      lies on the ground, trails backwards (-Z)
 *     └ riseBase → rise0 … rise3       curves up and forward to the waist
 *        └ waist → chest → neck → head (jaw) / hoodLeft / hoodRight
 *                   chest → upperArm/foreArm/hand (L, R) ; chest → gun → flash, muzzle
 *
 * Locomotion: a curvature wave travels down the body at exactly the ground
 * speed (serpentine, no slip). Lateral speed adds a sidewinding lift wave and
 * swings the tail out to the trailing side. Arms are IK'd onto the SMG grips
 * every frame, so the hands always hold the gun whatever the torso does.
 */

import * as THREE from 'three';
import { skinRigid } from './GruntSkin';
import { solveArm, ArmChain } from './naga/NagaIK';
import {
  ell, ellBottom, prism, cylZ, cylY, cone, capsule, ring,
  NAGA_PALETTES, NagaPalette, NagaMatKind, nagaMat,
} from './naga/NagaParts';

export type CreatureState = 'idle' | 'move' | 'cover' | 'peek' | 'aim' | 'hit' | 'death';
export interface CreatureInput {
  state: CreatureState;
  /** ground speed m/s */
  speed: number;
  /** movement direction relative to facing, radians (0 = forward, +PI/2 = strafing to its left) */
  moveAngle: number;
  /** vertical aim, radians (+ = up) */
  aimPitch: number;
  /** -1 = peek out to its left, +1 = to its right, 0 = straight (used in 'peek') */
  peekSide: number;
}

// ---------------------------------------------------------------- dimensions

const RISE_N = 4;
const RISE_L = 0.3;
const RISE_R = [0.185, 0.176, 0.166, 0.155];
/** pitch above horizontal of each rise segment when fully upright (cumulative) */
const RISE_P = [0.36, 0.86, 1.3, 1.57];
const TAIL_N = 14;
const TAIL_L = 0.16;
/** height of the chain axis at the ground anchor */
const H0 = 0.17;
const WAIST_Z = 0.05;
const WAVE_LEN = 1.6;
const WAVE_K = (Math.PI * 2) / WAVE_LEN;

export const NAGA_SEGMENTS = RISE_N + TAIL_N;
export const NAGA_DEATH_TIME = 1.0;
const DEATH_FALL = 0.85;

function tailRadius(i: number): number {
  return 0.03 + 0.165 * Math.pow(1 - i / TAIL_N, 0.85);
}

/** Parts animated directly by name (none: everything moves through joints). */
const NAGA_ANIMATED: ReadonlySet<string> = new Set<string>();

// Wrist targets and hand frames in gun space
const GRIP_R = new THREE.Vector3(-0.032, -0.045, -0.085);
const GRIP_L = new THREE.Vector3(0.03, -0.075, 0.135);
const GUN_AIM = new THREE.Vector3(-0.05, 0.22, 0.29);
const GUN_LOW = new THREE.Vector3(-0.03, 0.05, 0.25);
const GUN_DEAD = new THREE.Vector3(-0.36, 0.28, 0.0);
const LIMP_L = new THREE.Vector3(0.36, 0.05, 0.12);
const MUZZLE_Z = 0.39;
/** gun and head are drawn a little oversized so they read at 20 m */
const GUN_SCALE = 1.18;
const HEAD_SCALE = 1.15;

function handInGun(side: number): THREE.Quaternion {
  const by = new THREE.Vector3(0, 0.35, 1).normalize().negate();
  const bz = new THREE.Vector3(-side, 0, 0);
  bz.addScaledVector(by, -bz.dot(by)).normalize();
  const bx = new THREE.Vector3().crossVectors(by, bz);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz));
}
const HAND_IN_GUN_R = handInGun(-1);
const HAND_IN_GUN_L = handInGun(1);

// ---------------------------------------------------------------- pose

interface Pose {
  lift: number; lean: number; bend: number; roll: number; waistRoll: number;
  gunRaise: number; gunPitch: number; cant: number; headPitch: number; headTurn: number;
  hood: number; coil: number; jaw: number; leftRelease: number; fling: number;
}
const POSE_KEYS: (keyof Pose)[] = [
  'lift', 'lean', 'bend', 'roll', 'waistRoll', 'gunRaise', 'gunPitch', 'cant', 'headPitch', 'headTurn',
  'hood', 'coil', 'jaw', 'leftRelease', 'fling',
];
const POSE_RATE: Pose = {
  lift: 6, lean: 7, bend: 7, roll: 6, waistRoll: 6, gunRaise: 9, gunPitch: 10, cant: 7, headPitch: 9, headTurn: 5,
  hood: 6, coil: 3.2, jaw: 8, leftRelease: 6, fling: 6,
};

function makePose(): Pose {
  return {
    lift: 0.96, lean: 0.06, bend: 0.02, roll: 0, waistRoll: 0, gunRaise: 0.2, gunPitch: -0.55, cant: 0,
    headPitch: -0.05, headTurn: 0, hood: 0.35, coil: 0.45, jaw: 0.05, leftRelease: 0, fling: 0,
  };
}

interface NagaRigData {
  base: THREE.Object3D;
  tailRoot: THREE.Object3D;
  tail: THREE.Object3D[];
  riseBase: THREE.Object3D;
  rise: THREE.Object3D[];
  waist: THREE.Object3D;
  chest: THREE.Object3D;
  neck: THREE.Object3D;
  head: THREE.Object3D;
  jaw: THREE.Object3D;
  hoodL: THREE.Object3D;
  hoodR: THREE.Object3D;
  armL: ArmChain;
  armR: ArmChain;
  gun: THREE.Object3D;
  flash: THREE.Object3D;
  muzzle: THREE.Object3D;

  pose: Pose;
  target: Pose;
  deathFrom: Pose;
  time: number;
  phase: number;
  writhePhase: number;
  spd: number;
  mvS: number;
  mvC: number;
  waveDir: number;
  fireTime: number;
  hitTime: number;
  hitSide: number;
  deathTime: number;
  deathSide: number;
  coilSide: number;
  idleSeed: number;
  lastPoseState: CreatureState;
  prevInputState: CreatureState;
}

// scratch (no per-frame allocation)
const _v = new THREE.Vector3();
const _tR = new THREE.Vector3();
const _tL = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qL = new THREE.Quaternion();

function rigOf(group: THREE.Object3D): NagaRigData | undefined {
  return (group as any).nagaRig as NagaRigData | undefined;
}

// ---------------------------------------------------------------- build

function joint(name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Object3D {
  const j = new THREE.Object3D();
  j.name = name;
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}

export function createNagaModel(seed?: number): THREE.Group {
  const s = seed ?? Math.random() * 1000;
  const pal: NagaPalette = NAGA_PALETTES[Math.abs(Math.floor(s)) % NAGA_PALETTES.length];
  const hue = (((s * 137.5) % 1) + 1) % 1 * 0.06 - 0.03;
  const M = (kind: NagaMatKind) => nagaMat(kind, pal, hue);

  const group = new THREE.Group();
  group.name = 'naga';

  const part = (
    parent: THREE.Object3D, geo: THREE.BufferGeometry, kind: NagaMatKind,
    x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, order: THREE.EulerOrder = 'XYZ',
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, M(kind));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz, order);
    parent.add(m);
    return m;
  };

  // ---- ground anchor + hip coil
  const base = joint('nagaBase', group, 0, H0, 0);
  part(base, ell(0.215, 0.17, 0.27, 10, 6), 'scale', 0, 0, -0.02);
  part(base, ellBottom(0.2, 0.09, 0.25, 8, 2), 'belly', 0, -0.075, -0.02);
  part(base, ell(0.13, 0.06, 0.2, 8, 4), 'scaleDark', 0, 0.13, -0.04);

  // ---- tail chain (backwards along -Z, belly on the floor)
  const tailRoot = joint('tailRoot', base);
  const tail: THREE.Object3D[] = [];
  let parent: THREE.Object3D = tailRoot;
  for (let i = 0; i < TAIL_N; i++) {
    const j = joint(`tail${i}`, parent, 0, 0, i === 0 ? -0.06 : -TAIL_L);
    const r = tailRadius(i + 0.5);
    const len = Math.max(0.84 * TAIL_L, 0.74 * r);
    const cy = 0.86 * r - H0;
    const band = i % 3 === 2;
    part(j, ell(r, 0.8 * r, len, i < 7 ? 8 : 6, i < 7 ? 5 : 4), band ? 'scaleDark' : 'scale', 0, cy, -TAIL_L * 0.5);
    part(j, ellBottom(0.93 * r, 0.5 * r, len * 1.05, i < 7 ? 8 : 6, 2), 'belly', 0, cy - 0.36 * r, -TAIL_L * 0.5);
    part(j, ell(0.6 * r, 0.3 * r, len * 0.8, 6, 3), band ? 'trim' : 'scaleDark', 0, cy + 0.6 * r, -TAIL_L * 0.5);
    if (i % 2 === 0 && i < TAIL_N - 2) {
      part(j, ell(0.12 * r + 0.006, 0.07 * r + 0.004, len * 0.38, 4, 3), 'glowDim', 0, cy + 0.88 * r, -TAIL_L * 0.5);
    }
    if (i === TAIL_N - 1) {
      part(j, cone(0.034, 0.22, 6), 'trim', 0, cy + 0.01, -TAIL_L - 0.07, -Math.PI / 2);
      part(j, ell(0.016, 0.016, 0.03, 6, 4), 'glow', 0, cy + 0.012, -TAIL_L + 0.02);
    }
    tail.push(j);
    parent = j;
  }

  // ---- rise chain (forward and up to the waist)
  const riseBase = joint('riseBase', base);
  const rise: THREE.Object3D[] = [];
  parent = riseBase;
  for (let i = 0; i < RISE_N; i++) {
    const j = joint(`rise${i}`, parent, 0, 0, i === 0 ? 0 : RISE_L);
    const r = RISE_R[i];
    const len = Math.max(0.8 * RISE_L, 0.76 * r);
    part(j, ell(r, 0.84 * r, len, 9, 6), i === 1 ? 'scaleDark' : 'scale', 0, 0, RISE_L * 0.5);
    part(j, ellBottom(0.92 * r, 0.52 * r, len * 1.08, 8, 2), 'belly', 0, -0.34 * r, RISE_L * 0.5);
    part(j, ell(0.6 * r, 0.3 * r, len * 0.8, 6, 3), i === 1 ? 'trim' : 'scaleDark', 0, 0.64 * r, RISE_L * 0.5);
    if (i % 2 === 0) part(j, ell(0.12 * r + 0.006, 0.07 * r + 0.004, len * 0.38, 4, 3), 'glowDim', 0, 0.92 * r, RISE_L * 0.5);
    rise.push(j);
    parent = j;
  }

  // ---- waist / pelvis (Y = up the spine, Z = forward)
  const waist = joint('waist', rise[RISE_N - 1], 0, 0, RISE_L);
  part(waist, ell(0.16, 0.12, 0.135, 10, 6), 'scale', 0, 0.02, 0);
  part(waist, ring(0.158, 0.03, 4, 12), 'armor', 0, 0.075, 0);
  part(waist, ell(0.036, 0.026, 0.014, 6, 3), 'glowDim', 0, 0.075, 0.186);
  for (const ang of [-1.45, -0.5, 0.5, 1.45]) {
    part(waist, ell(0.08, 0.1, 0.02, 6, 4), Math.abs(ang) < 1 ? 'armor' : 'trim',
      Math.sin(ang) * 0.172, -0.03, Math.cos(ang) * 0.165, -0.3, ang, 0, 'YXZ');
  }
  part(waist, ell(0.142, 0.12, 0.112, 10, 6), 'scale', 0, 0.17, 0);
  for (let j = 0; j < 3; j++) part(waist, ell(0.08 - j * 0.004, 0.028, 0.028, 6, 3), 'belly', 0, 0.115 + j * 0.06, 0.098);

  // ---- chest
  const chest = joint('chest', waist, 0, 0.25, 0);
  part(chest, ell(0.2, 0.175, 0.14, 10, 6), 'scale', 0, 0.15, 0);
  part(chest, ell(0.12, 0.1, 0.05, 8, 4), 'belly', 0, 0.09, 0.105);
  part(chest, ell(0.178, 0.13, 0.078, 10, 6), 'armor', 0, 0.19, 0.08);
  part(chest, ell(0.13, 0.018, 0.03, 10, 3), 'trim', 0, 0.115, 0.13);
  part(chest, cylZ(0.026, 0.026, 0.02, 6), 'glowDim', 0, 0.2, 0.156);
  part(chest, ell(0.165, 0.15, 0.07, 8, 5), 'armor', 0, 0.19, -0.08);
  for (let j = 0; j < 3; j++) part(chest, cone(0.022, 0.09, 5), 'trim', 0, 0.1 + j * 0.085, -0.14, -1.15);
  for (const sd of [1, -1]) {
    part(chest, ell(0.09, 0.055, 0.075, 6, 4), 'scale', sd * 0.11, 0.3, -0.01);
    // pauldrons: main plate, lower layer, neon stripe, spike
    part(chest, ell(0.135, 0.085, 0.14, 10, 6), 'armor', sd * 0.27, 0.33, 0, 0, 0, -sd * 0.42);
    part(chest, ell(0.11, 0.06, 0.125, 8, 4), 'trim', sd * 0.325, 0.255, 0, 0, 0, -sd * 0.8);
    part(chest, ell(0.018, 0.012, 0.115, 4, 3), 'glowDim', sd * 0.262, 0.41, 0, 0, 0, -sd * 0.42);
    part(chest, cone(0.03, 0.11, 5), 'trim', sd * 0.31, 0.4, -0.03, -0.35, 0, -sd * 0.65);
  }
  part(chest, ring(0.075, 0.024, 3, 10), 'armor', 0, 0.33, 0);

  // ---- neck, head, hood
  const neck = joint('neck', chest, 0, 0.35, 0);
  part(neck, cylY(0.075, 0.062, 0.17, 7), 'scale', 0, 0.075, 0);
  part(neck, ell(0.048, 0.078, 0.03, 8, 5), 'belly', 0, 0.075, 0.05);

  const head = joint('head', neck, 0, 0.145, 0.015);
  head.scale.setScalar(HEAD_SCALE);
  part(head, ell(0.092, 0.07, 0.115, 10, 6), 'scale', 0, 0.05, 0.01);
  part(head, ell(0.068, 0.042, 0.1, 8, 5), 'scale', 0, 0.035, 0.125);
  part(head, ell(0.075, 0.028, 0.1, 8, 4), 'scaleDark', 0, 0.104, 0.03);
  for (const sd of [1, -1]) {
    part(head, ell(0.05, 0.016, 0.055, 8, 4), 'trim', sd * 0.05, 0.09, 0.088, 0, -sd * 0.2, sd * 0.38);
    part(head, ell(0.026, 0.011, 0.026, 8, 5), 'glow', sd * 0.058, 0.07, 0.1, 0, sd * 0.45, sd * 0.32);
    part(head, cone(0.009, 0.045, 4), 'fang', sd * 0.032, 0.0, 0.18, Math.PI);
    part(head, cone(0.02, 0.14, 5), 'trim', sd * 0.05, 0.1, -0.06, -1.3, 0, -sd * 0.28);
  }
  const jaw = joint('jaw', head, 0, 0.01, 0.02);
  part(jaw, ell(0.062, 0.028, 0.105, 8, 4), 'belly', 0, -0.012, 0.09);
  part(jaw, ell(0.045, 0.01, 0.06, 8, 3), 'glowDim', 0, 0.006, 0.09);

  const hoods: THREE.Object3D[] = [];
  for (const sd of [1, -1]) {
    // cobra hood: broad plates fanning out from the neck behind the head
    const h = joint(sd > 0 ? 'hoodLeft' : 'hoodRight', neck, sd * 0.035, 0.07, -0.05);
    part(h, ell(0.17, 0.15, 0.02, 8, 5), 'scaleDark', sd * 0.12, 0.06, 0, 0, 0, sd * 0.25);
    part(h, ell(0.14, 0.12, 0.012, 6, 4), 'scale', sd * 0.11, 0.055, 0.012, 0, 0, sd * 0.25);
    part(h, ell(0.05, 0.03, 0.008, 6, 3), 'glowDim', sd * 0.14, 0.085, 0.022, 0, 0, sd * 0.5);
    part(h, ell(0.035, 0.018, 0.008, 6, 3), 'glowDim', sd * 0.12, 0.025, 0.022, 0, 0, sd * 0.2);
    hoods.push(h);
  }

  // ---- arms
  const makeArm = (sd: number): ArmChain => {
    const upper = joint(sd > 0 ? 'upperArmLeft' : 'upperArmRight', chest, sd * 0.25, 0.27, 0);
    part(upper, ell(0.075, 0.075, 0.075, 8, 5), 'scale', 0, -0.02, 0);
    part(upper, capsule(0.052, 0.17, 2, 7), 'scale', 0, -0.15, 0);
    part(upper, ring(0.056, 0.016, 3, 8), 'trim', 0, -0.2, 0);
    const fore = joint(sd > 0 ? 'foreArmLeft' : 'foreArmRight', upper, 0, -0.29, 0);
    part(fore, capsule(0.045, 0.17, 2, 7), 'scale', 0, -0.12, 0);
    part(fore, cylY(0.05, 0.059, 0.13, 7), 'armor', 0, -0.165, 0);
    part(fore, ring(0.06, 0.008, 3, 8), 'glowDim', 0, -0.1, 0);
    const hand = joint(sd > 0 ? 'handLeft' : 'handRight', fore, 0, -0.29, 0);
    part(hand, ell(0.04, 0.055, 0.03, 6, 4), 'scaleDark', 0, -0.045, 0);
    part(hand, ell(0.04, 0.032, 0.036, 6, 4), 'scaleDark', 0, -0.09, 0.024);
    part(hand, capsule(0.013, 0.035, 2, 5), 'scaleDark', sd * 0.03, -0.055, 0.03, 0.6, 0, 0);
    part(hand, cone(0.008, 0.03, 4), 'claw', 0.02, -0.1, 0.06, 1.9);
    part(hand, cone(0.008, 0.03, 4), 'claw', -0.02, -0.1, 0.06, 1.9);
    return {
      upper, fore, hand, upperLen: 0.29, foreLen: 0.29,
      pole: new THREE.Vector3(sd * 0.75, -1, -0.45).normalize(),
    };
  };
  const armL = makeArm(1);
  const armR = makeArm(-1);

  // ---- SMG (origin at the top of the pistol grip, +Z = muzzle)
  const gun = joint('gun', chest, GUN_LOW.x, GUN_LOW.y, GUN_LOW.z);
  gun.scale.setScalar(GUN_SCALE);
  part(gun, prism(0.06, 0.085, 0.3), 'gun', 0, 0.055, 0.06);
  part(gun, prism(0.044, 0.024, 0.26), 'gunTrim', 0, 0.108, 0.06);
  part(gun, cylZ(0.022, 0.022, 0.14, 8), 'gun', 0, 0.06, 0.27);
  part(gun, cylZ(0.029, 0.029, 0.05, 8), 'gunTrim', 0, 0.06, 0.36);
  part(gun, prism(0.034, 0.15, 0.05), 'gun', 0, -0.06, 0.1, 0.22);
  part(gun, prism(0.034, 0.1, 0.045), 'gun', 0, -0.04, -0.015, 0.3);
  part(gun, prism(0.03, 0.085, 0.034), 'gunTrim', 0, -0.03, 0.205, -0.1);
  part(gun, prism(0.05, 0.07, 0.04), 'gunTrim', 0, 0.045, -0.115);
  part(gun, prism(0.036, 0.034, 0.055), 'gun', 0, 0.137, 0.0);
  part(gun, ell(0.013, 0.013, 0.005, 6, 4), 'glow', 0, 0.14, 0.03);
  part(gun, cylZ(0.016, 0.016, 0.1, 6), 'glow', -0.036, 0.05, 0.1);
  part(gun, prism(0.004, 0.012, 0.2), 'glowDim', 0.031, 0.03, 0.06);
  const flash = joint('flash', gun, 0, 0.06, MUZZLE_Z);
  part(flash, ell(0.045, 0.045, 0.13, 6, 4), 'glow', 0, 0, 0.11);
  part(flash, ell(0.11, 0.022, 0.03, 6, 3), 'glow', 0, 0, 0.04);
  part(flash, ell(0.022, 0.11, 0.03, 6, 3), 'glow', 0, 0, 0.04);
  flash.scale.setScalar(0.001);
  const muzzle = joint('muzzle', gun, 0, 0.06, MUZZLE_Z);

  const rig: NagaRigData = {
    base, tailRoot, tail, riseBase, rise, waist, chest, neck, head, jaw,
    hoodL: hoods[0], hoodR: hoods[1], armL, armR, gun, flash, muzzle,
    pose: makePose(), target: makePose(), deathFrom: makePose(),
    time: 0, phase: 0, writhePhase: 0, spd: 0, mvS: 0, mvC: 1, waveDir: 1,
    fireTime: -10, hitTime: -10, hitSide: 1, deathTime: -1,
    deathSide: (Math.floor(s * 7.31) % 2) ? 1 : -1,
    coilSide: (Math.floor(s * 3.17) % 2) ? 1 : -1,
    idleSeed: (s * 1.618) % (Math.PI * 2),
    lastPoseState: 'idle', prevInputState: 'idle',
  };
  (group as any).nagaRig = rig;

  // Bind in the idle pose (good bounds), then bake ~200 parts into 4 skinned draws
  applyPose(rig, 0);
  skinRigid(group, null, NAGA_ANIMATED, 'naga');
  return group;
}

// ---------------------------------------------------------------- animation

function setTargets(rig: NagaRigData, input: CreatureInput, out: Pose): void {
  let st = input.state;
  if (st === 'hit') st = rig.lastPoseState;
  else if (st !== 'death') rig.lastPoseState = st;
  const ap = clamp(input.aimPitch || 0, -0.9, 0.9);
  out.roll = 0; out.waistRoll = 0; out.cant = 0; out.headTurn = 0; out.leftRelease = 0; out.fling = 0;
  switch (st) {
    case 'aim':
      out.lift = 1; out.lean = 0.03; out.bend = 0; out.gunRaise = 1; out.gunPitch = ap;
      out.headPitch = ap * 0.85 - 0.06; out.hood = 1; out.coil = 0.25; out.jaw = 0.12;
      break;
    case 'cover':
      out.lift = 0.16; out.lean = 0.45; out.bend = 0.22; out.gunRaise = 0.1; out.gunPitch = -0.3;
      out.headPitch = 0.0; out.hood = 0; out.coil = 1; out.jaw = 0;
      break;
    case 'peek': {
      const ps = clamp(input.peekSide || 0, -1, 1);
      out.lift = 0.9 - 0.2 * Math.abs(ps); out.lean = 0.1; out.bend = 0.02;
      out.roll = ps * 0.5; out.waistRoll = -ps * 0.22; out.cant = ps * 0.35;
      out.gunRaise = 1; out.gunPitch = ap; out.headPitch = ap * 0.85 - 0.06;
      out.hood = 1; out.coil = 0.7; out.jaw = 0.15;
      break;
    }
    case 'move': {
      const m = clamp(rig.spd / 3.2, 0, 1);
      out.lift = 0.84; out.lean = 0.12 + 0.12 * Math.max(0, rig.mvC) * m; out.bend = 0.04;
      out.roll = -rig.mvS * 0.12 * m; out.gunRaise = 0.75; out.gunPitch = ap * 0.5 - 0.2;
      out.headPitch = ap * 0.6; out.hood = 0.55; out.coil = 0; out.jaw = 0.05;
      break;
    }
    default: // idle
      out.lift = 0.96; out.lean = 0.06; out.bend = 0.02; out.gunRaise = 0.2; out.gunPitch = -0.55;
      out.headPitch = -0.05; out.headTurn = Math.sin(rig.time * 0.45 + rig.idleSeed) * 0.3; out.hood = 0.35;
      out.coil = 0.45; out.jaw = 0.05;
  }
}

function setDeathTargets(rig: NagaRigData, out: Pose): void {
  const sd = rig.deathSide;
  out.lift = 0; out.lean = 1.42; out.bend = 0.08; out.roll = 0.32 * sd; out.waistRoll = 0.3 * sd;
  out.gunRaise = 0; out.gunPitch = 0; out.cant = -1.35 * sd; out.headPitch = -0.55; out.headTurn = 0.9 * sd;
  out.hood = 0; out.coil = 0; out.jaw = 0.7; out.leftRelease = 1; out.fling = 1;
}

/** Update the naga's joints for this frame. Allocation-free. */
export function updateNagaRig(group: THREE.Group, dt: number, input: CreatureInput): void {
  const rig = rigOf(group);
  if (!rig) return;
  dt = Math.min(Math.max(dt || 0, 0), 0.1);
  rig.time += dt;

  if (input.state === 'death' && rig.deathTime < 0) triggerNagaDeath(group);
  if (input.state === 'hit' && rig.prevInputState !== 'hit') triggerNagaHit(group);
  rig.prevInputState = input.state;

  const dead = rig.deathTime >= 0;
  const speed = dead ? 0 : Math.max(0, input.speed || 0);
  const ma = input.moveAngle || 0;
  const kv = 1 - Math.exp(-6 * dt);
  rig.spd += (speed - rig.spd) * kv;
  rig.mvS += (Math.sin(ma) - rig.mvS) * kv;
  rig.mvC += (Math.cos(ma) - rig.mvC) * kv;
  // wave runs headward when backing off
  const wantDir = rig.mvC < -0.25 ? -1 : 1;
  rig.waveDir += (wantDir - rig.waveDir) * kv;
  rig.phase += WAVE_K * rig.spd * (rig.waveDir >= 0 ? 1 : -1) * dt;

  const p = rig.pose;
  if (dead) {
    setDeathTargets(rig, rig.target);
    const d = clamp((rig.time - rig.deathTime) / DEATH_FALL, 0, 1);
    const e = d * d * (3 - 2 * d);
    for (let i = 0; i < POSE_KEYS.length; i++) {
      const key = POSE_KEYS[i];
      p[key] = rig.deathFrom[key] + (rig.target[key] - rig.deathFrom[key]) * e;
    }
    // slump bounce when the chest hits the floor
    if (d > 0.72) p.lean -= 0.07 * Math.sin(((d - 0.72) / 0.28) * Math.PI);
    rig.writhePhase += dt * 9;
  } else {
    setTargets(rig, input, rig.target);
    for (let i = 0; i < POSE_KEYS.length; i++) {
      const key = POSE_KEYS[i];
      p[key] += (rig.target[key] - p[key]) * (1 - Math.exp(-POSE_RATE[key] * dt));
    }
  }
  applyPose(rig, dt);
}

function applyPose(rig: NagaRigData, dt: number): void {
  void dt;
  const p = rig.pose;
  const t = rig.time;
  const moveAmt = clamp(rig.spd / 3.2, 0, 1);
  const dead = rig.deathTime >= 0;
  const dTime = dead ? rig.time - rig.deathTime : 0;

  // hit flinch envelope (fast rise, quick decay)
  const ht = t - rig.hitTime;
  const hit = !dead && ht >= 0 && ht < 0.6 ? (1 - Math.exp(-40 * ht)) * Math.exp(-7 * ht) : 0;
  // fire recoil envelope
  const ft = t - rig.fireTime;
  const recoil = !dead && ft >= 0 && ft < 0.35 ? Math.exp(-16 * ft) : 0;

  // ---- rise chain: lift sets how far the body curls up off the floor
  const lift = Math.max(0, p.lift + 0.025 * Math.sin(rig.phase * 2) * moveAmt + 0.008 * Math.sin(t * 2.1));
  let prevP = 0;
  let reach = 0;
  for (let i = 0; i < RISE_N; i++) {
    const P = lift * RISE_P[i];
    rig.rise[i].rotation.x = -(P - prevP);
    reach += RISE_L * Math.cos(P);
    prevP = P;
  }
  rig.base.position.set(0, H0, WAIST_Z - reach);
  rig.riseBase.rotation.set(0, 0,
    p.roll + 0.05 * Math.sin(rig.phase) * moveAmt + rig.hitSide * 0.12 * hit);

  // ---- torso
  rig.waist.rotation.set(prevP + p.lean, 0, p.waistRoll);
  const chestBend = p.bend + 0.015 * Math.sin(t * 2.2) - 0.32 * hit - 0.04 * recoil;
  rig.chest.rotation.set(chestBend, 0, 0);
  const worldLean = p.lean + chestBend;
  const chestRoll = rig.riseBase.rotation.z + p.waistRoll;

  rig.neck.rotation.set(-worldLean * 0.45, p.headTurn * 0.4, -chestRoll * 0.3);
  const neckRx = rig.neck.rotation.x;
  rig.head.rotation.set(-p.headPitch - worldLean - neckRx - 0.28 * hit, p.headTurn * 0.6, -chestRoll * 0.4);
  rig.jaw.rotation.x = Math.max(p.jaw, 0.55 * hit, 0.35 * recoil) * 0.6;

  const hood = clamp(Math.max(p.hood, hit), 0, 1);
  // folded: laid back and down along the neck; flared: fanned out, cupped forward
  const fold = -0.75 * (1 - hood);
  rig.hoodL.rotation.set(fold, 1.1 - 1.38 * hood, 0.15 * hood, 'YXZ');
  rig.hoodR.rotation.set(fold, -(1.1 - 1.38 * hood), -0.15 * hood, 'YXZ');

  // ---- gun (chest space) aimed in group space
  const gr = p.gunRaise;
  _v.copy(GUN_LOW).lerp(GUN_AIM, gr).lerp(GUN_DEAD, p.fling);
  rig.gun.position.copy(_v);
  rig.gun.position.z -= 0.045 * recoil;
  rig.gun.position.y += 0.01 * recoil;
  rig.gun.rotation.set(-p.gunPitch - worldLean - 0.16 * recoil, -0.03 * gr, p.cant - chestRoll);
  const flashOn = !dead && ft >= 0 && ft < 0.055;
  if (flashOn) {
    rig.flash.scale.setScalar(0.75 + Math.random() * 0.5);
    rig.flash.rotation.z = Math.random() * Math.PI;
  } else {
    rig.flash.scale.setScalar(0.001);
  }

  // ---- arms: IK the wrists onto the grips
  const gq = rig.gun.quaternion;
  _tR.copy(GRIP_R).multiplyScalar(GUN_SCALE).applyQuaternion(gq).add(rig.gun.position);
  _tL.copy(GRIP_L).multiplyScalar(GUN_SCALE).applyQuaternion(gq).add(rig.gun.position);
  _q.copy(gq).multiply(HAND_IN_GUN_R);
  solveArm(rig.armR, _tR, _q, 0.85);
  if (p.leftRelease > 0) _tL.lerp(LIMP_L, p.leftRelease);
  _qL.copy(gq).multiply(HAND_IN_GUN_L);
  solveArm(rig.armL, _tL, _qL, 0.85 * (1 - p.leftRelease));

  // ---- tail: serpentine wave + sidewinding lift + coil + death writhe
  const lat = Math.abs(rig.mvS) * moveAmt;
  const waveAmp = 0.6 * moveAmt * (1 - 0.35 * lat) + 0.05 * (1 - moveAmt);
  const liftAmp = 0.15 * lat;
  const idlePhase = t * 1.3;
  const phase = moveAmt > 0.02 ? rig.phase : idlePhase;
  const writhe = dead ? 0.42 * Math.exp(-2.6 * dTime) : 0;
  const coil = p.coil;
  let cum = 0, sum = 0;
  let prevSigma = 0;
  let hPrev = 0;
  for (let i = 0; i < TAIL_N; i++) {
    const sArc = i * TAIL_L;
    const prof = smooth01(i / 3.5);
    const yWave = waveAmp * prof * Math.sin(WAVE_K * sArc - phase)
      + writhe * prof * Math.sin(WAVE_K * 1.3 * sArc - rig.writhePhase);
    cum += yWave;
    sum += cum;
    const fi = i / (TAIL_N - 1);
    const yCoil = rig.coilSide * coil * (0.1 + 0.52 * Math.pow(fi, 1.3));
    const flick = i >= TAIL_N - 3 ? 0.18 * Math.sin(t * 2.3 + rig.idleSeed) * (1 - moveAmt) : 0;
    const j = rig.tail[i];
    j.rotation.y = yWave + yCoil + flick;
    // sidewinding: lift travelling humps off the floor (heights never go below 0)
    const hNext = liftAmp * prof * Math.max(0, Math.sin(WAVE_K * (sArc + TAIL_L) - phase + Math.PI * 0.5));
    const sigma = Math.asin(clamp((hNext - hPrev) / TAIL_L, -0.9, 0.9));
    j.rotation.x = sigma - prevSigma;
    prevSigma = sigma;
    hPrev = hNext;
  }
  // keep the travelling wave centred behind the torso; tail trails the strafe side
  const meanHeading = sum / TAIL_N;
  rig.tailRoot.rotation.y = -meanHeading * (1 - coil) + rig.mvS * 0.45 * moveAmt * (1 - coil);
}

// ---------------------------------------------------------------- triggers

export function triggerNagaFire(group: THREE.Group): void {
  const rig = rigOf(group);
  if (rig && rig.deathTime < 0) rig.fireTime = rig.time;
}

export function triggerNagaHit(group: THREE.Group): void {
  const rig = rigOf(group);
  if (!rig || rig.deathTime >= 0) return;
  rig.hitTime = rig.time;
  rig.hitSide = Math.random() < 0.5 ? -1 : 1;
}

export function triggerNagaDeath(group: THREE.Group): void {
  const rig = rigOf(group);
  if (!rig || rig.deathTime >= 0) return;
  rig.deathTime = rig.time;
  for (const key of POSE_KEYS) rig.deathFrom[key] = rig.pose[key];
  rig.flash.scale.setScalar(0.001);
}

export function isNagaDeathComplete(group: THREE.Group): boolean {
  const rig = rigOf(group);
  if (!rig || rig.deathTime < 0) return false;
  return rig.time - rig.deathTime >= NAGA_DEATH_TIME;
}

export function getNagaMuzzle(group: THREE.Group): THREE.Object3D {
  const rig = rigOf(group);
  if (!rig) throw new Error('getNagaMuzzle: not a naga model');
  return rig.muzzle;
}

// ---------------------------------------------------------------- utils

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function smooth01(x: number): number {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
}
