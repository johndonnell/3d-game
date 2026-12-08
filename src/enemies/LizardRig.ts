/**
 * LizardRig - bipedal lizard gunman: digitigrade legs, crested head with
 * frills, balancing tail, light tactical gear and a sci-fi pistol.
 *
 * Pose is procedural: a few smoothed pose weights (crouch, aim, cover, lean,
 * locomotion) drive forward kinematics for the torso and tail, two-bone IK for
 * the legs (feet planted, no sliding) and for both arms (two-handed grip on the
 * pistol, which is placed from the eye line when aiming). Every state blends
 * into every other one because only the weights change.
 *
 * All parts are baked into <= 4 skinned draws by skinRigid (GruntSkin).
 */

import * as THREE from 'three';
import { skinRigid } from './GruntSkin';
import { buildLizard, LIZARD_ANIMATED, LIZARD_DIM, LizardJoints } from './lizard/LizardModel';
import { boneQuat, damp, rigTransform, setRigQuat, smoothstep01, solveTwoBone } from './lizard/LizardIK';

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

const DEATH_DURATION = 1.05;
const FALL_START = 0.28;

interface LizardAnim {
  j: LizardJoints;
  time: number;
  // smoothed pose weights
  crouch: number; aim: number; cover: number; lean: number;
  speed: number; moveX: number; moveZ: number; hipYaw: number; aimPitch: number;
  phase: number;
  flare: number;
  baseState: CreatureState;
  fireTime: number; fireCount: number;
  hitTime: number; hitSide: number;
  deathTime: number; snapped: boolean;
  prevYaw: number; tailDrag: number;
  idleOffset: number;
  // death snapshot (preallocated)
  deadJoints: THREE.Object3D[];
  deadFrom: THREE.Quaternion[];
  deadTo: THREE.Quaternion[];
  hipsFromPos: THREE.Vector3;
  hipsFromQuat: THREE.Quaternion;
  /** spring velocities: crouch, cover, lean, aim */
  vel: number[];
}

// ---------- scratch (no per-frame allocation) ----------
const _pp = new THREE.Vector3();
const _pq = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qg = new THREE.Quaternion();
const _qMid = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _gun = new THREE.Vector3();
const _tgt = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _end = new THREE.Vector3();
const _ball = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _chestPos = new THREE.Vector3();
const _chestQuat = new THREE.Quaternion();
const _hipsPos = new THREE.Vector3();
const _hipsQuat = new THREE.Quaternion();
const _aimDir = new THREE.Vector3();
const _aimUp = new THREE.Vector3();
const _homeL = new THREE.Vector3();
const _homeR = new THREE.Vector3();
const _deadHipsQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.42, 0.35, 0.32, 'YXZ'));

// Left support hand relative to the gun frame
const LEFT_HAND_OFFSET = new THREE.Vector3(0.05, -0.012, 0.035);
const LEFT_HAND_ROT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.25, -0.35));

function anim(group: THREE.Object3D): LizardAnim | undefined {
  return (group as any).lizard as LizardAnim | undefined;
}

/** Local rotations of the dead pose, per joint name. */
const DEAD_POSE: Record<string, [number, number, number]> = {
  spine: [0.1, 0, 0.12], chest: [-0.15, 0.25, 0.1], neck: [-0.35, 0, 0.2], head: [0.25, 0.95, 0.35], jaw: [0.5, 0, 0],
  upperArmR: [0.35, 0, -1.25], forearmR: [-0.35, 0, 0], handR: [1.4, 0, 0.2],
  upperArmL: [0.3, 0, 1.05], forearmL: [-0.7, 0, 0], handL: [0, 0, 0],
  thighL: [-0.95, 0, 0.3], shinL: [1.5, 0, 0], ankleL: [-1.05, 0, 0], toesL: [0.6, 0, 0],
  thighR: [-0.45, 0, -0.25], shinR: [0.9, 0, 0], ankleR: [-0.7, 0, 0], toesR: [0.4, 0, 0],
  tail0: [1.35, 0.3, 0], tail1: [0.08, 0.2, 0], tail2: [0.0, 0.25, 0], tail3: [0.0, 0.2, 0], tail4: [0.0, -0.1, 0], tail5: [0, -0.2, 0],
  frillL: [0, -0.25, 0], frillR: [0, 0.25, 0],
};

export function createLizardModel(seed?: number): THREE.Group {
  const s = seed ?? Math.random() * 1000;
  const group = new THREE.Group();
  group.name = 'lizard';
  const j = buildLizard(group, s);
  skinRigid(group, null, LIZARD_ANIMATED, 'lizard');

  const deadJoints: THREE.Object3D[] = [];
  const deadTo: THREE.Quaternion[] = [];
  for (const name of Object.keys(DEAD_POSE)) {
    const o = group.getObjectByName(name);
    if (!o) continue;
    const r = DEAD_POSE[name];
    deadJoints.push(o);
    deadTo.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')));
  }
  // Torso joints use yaw-pitch-roll so lean, twist and bend compose predictably
  for (const o of [j.hips, j.spine, j.chest, j.neck, ...j.tail]) o.rotation.order = 'YXZ';

  const a: LizardAnim = {
    j, time: 0,
    crouch: 0, aim: 0, cover: 0, lean: 0,
    speed: 0, moveX: 0, moveZ: 1, hipYaw: 0, aimPitch: 0,
    phase: 0, flare: 0,
    baseState: 'idle',
    fireTime: -10, fireCount: 0,
    hitTime: -10, hitSide: 1,
    deathTime: -1, snapped: false,
    prevYaw: 0, tailDrag: 0,
    idleOffset: (s * 7.31) % 10,
    deadJoints, deadFrom: deadJoints.map(() => new THREE.Quaternion()), deadTo,
    hipsFromPos: new THREE.Vector3(),
    hipsFromQuat: new THREE.Quaternion(),
    vel: [0, 0, 0, 0],
  };
  (group as any).lizard = a;
  (group as any).muzzle = j.muzzle;

  // Settle into the idle pose so the model is never seen in bind pose
  const idle: CreatureInput = { state: 'idle', speed: 0, moveAngle: 0, aimPitch: 0, peekSide: 0 };
  a.crouch = 0.05;
  for (let i = 0; i < 4; i++) updateLizardRig(group, 0.25, idle);
  a.time = 0;
  return group;
}

export function triggerLizardFire(group: THREE.Group): void {
  const a = anim(group);
  if (!a || a.deathTime >= 0) return;
  a.fireTime = a.time;
  a.fireCount++;
}

export function triggerLizardHit(group: THREE.Group): void {
  const a = anim(group);
  if (!a || a.deathTime >= 0) return;
  a.hitTime = a.time;
  a.hitSide = (a.fireCount + Math.floor(a.time * 13)) % 2 ? 1 : -1;
}

export function triggerLizardDeath(group: THREE.Group): void {
  const a = anim(group);
  if (!a || a.deathTime >= 0) return;
  a.deathTime = a.time;
  a.snapped = false;
}

export function isLizardDeathComplete(group: THREE.Group): boolean {
  const a = anim(group);
  return !!a && a.deathTime >= 0 && a.time - a.deathTime >= DEATH_DURATION;
}

export function getLizardMuzzle(group: THREE.Group): THREE.Object3D {
  return (group as any).muzzle as THREE.Object3D;
}

export function updateLizardRig(group: THREE.Group, dt: number, input: CreatureInput): void {
  const a = anim(group);
  if (!a) return;
  if (!(dt > 0)) dt = 0;
  dt = Math.min(dt, 0.1);
  a.time += dt;
  const j = a.j;
  const D = LIZARD_DIM;

  if (input.state === 'death' && a.deathTime < 0) triggerLizardDeath(group);
  if (input.state === 'hit' && a.time - a.hitTime > 0.45 && a.deathTime < 0) triggerLizardHit(group);
  if (input.state !== 'hit' && input.state !== 'death') a.baseState = input.state;

  const dying = a.deathTime >= 0;
  const deathE = dying ? a.time - a.deathTime : 0;
  if (dying && deathE >= FALL_START) {
    animateFall(a, deathE);
    return;
  }

  // ---------- pose weight targets ----------
  const st = a.baseState;
  const fireE = a.time - a.fireTime;
  let tCrouch = 0.05, tAim = 0, tCover = 0, tLean = 0;
  const strafe = Math.abs(Math.sin(input.moveAngle || 0));
  switch (st) {
    case 'idle': tCrouch = 0.05; tAim = 0; break;
    case 'move': tCrouch = 0.12; tAim = 0.15 + 0.6 * strafe; break;
    case 'cover': tCrouch = 1; tCover = 1; break;
    case 'peek': {
      const side = THREE.MathUtils.clamp(input.peekSide || 0, -1, 1);
      tLean = side;
      tCrouch = Math.abs(side) > 0.1 ? 0.62 : 0.3;
      tAim = 1;
      break;
    }
    case 'aim': tCrouch = 0.04; tAim = 1; break;
    default: break;
  }
  if (fireE < 1.2 && st !== 'cover') tAim = 1;
  if (dying) { tCrouch = 0.55; tAim = 0; tCover = 0; tLean = 0; }

  // Critically damped springs: eased start and stop, no velocity jump on a state change
  const kPose = dying ? 12 : 8;
  a.crouch = spring(a, 0, a.crouch, tCrouch, kPose, dt);
  a.cover = spring(a, 1, a.cover, tCover, kPose, dt);
  a.lean = spring(a, 2, a.lean, tLean, 7.5, dt);
  a.aim = spring(a, 3, a.aim, tAim, tAim > a.aim ? 12 : 7, dt);
  a.aimPitch += (THREE.MathUtils.clamp(input.aimPitch || 0, -1.1, 1.1) - a.aimPitch) * damp(12, dt);
  a.flare += ((a.aim * 0.6 + (a.time - a.hitTime < 0.6 ? 1 : 0) + (dying ? 1 : 0)) - a.flare) * damp(6, dt);

  // ---------- locomotion ----------
  const spdIn = dying ? 0 : Math.max(0, input.speed || 0);
  a.speed += (spdIn - a.speed) * damp(spdIn > a.speed ? 8 : 6, dt);
  const ma = input.moveAngle || 0;
  if (spdIn > 0.05) {
    const kd = damp(10, dt);
    a.moveX += (Math.sin(ma) - a.moveX) * kd;
    a.moveZ += (Math.cos(ma) - a.moveZ) * kd;
  }
  const mlen = Math.hypot(a.moveX, a.moveZ) || 1;
  const mx = a.moveX / mlen, mz = a.moveZ / mlen;
  const spd = a.speed;
  const moveW = smoothstep01(spd / 0.6);
  const runK = Math.min(1, spd / 5);
  const stepLen = THREE.MathUtils.clamp(0.32 + spd * 0.15, 0.32, 0.95) * (1 - 0.3 * a.crouch);
  a.phase = (a.phase + dt * spd / (2 * stepLen)) % 1;
  const ph = a.phase * Math.PI * 2;

  // Hips turn toward the travel direction (front or back), torso keeps facing +Z
  let w = Math.atan2(mx, mz);
  if (w > Math.PI / 2) w -= Math.PI; else if (w < -Math.PI / 2) w += Math.PI;
  const tHipYaw = w * 0.5 * moveW;
  a.hipYaw += (tHipYaw - a.hipYaw) * damp(6, dt);

  // Turn drag for the tail (parent rotates the group to face the player)
  let dYaw = group.rotation.y - a.prevYaw;
  a.prevYaw = group.rotation.y;
  if (dYaw > Math.PI) dYaw -= Math.PI * 2; else if (dYaw < -Math.PI) dYaw += Math.PI * 2;
  const turnRate = dt > 0 ? THREE.MathUtils.clamp(dYaw / dt, -8, 8) : 0;
  a.tailDrag += (-turnRate * 0.12 - a.tailDrag) * damp(4, dt);

  const t = a.time + a.idleOffset;
  const crouch = a.crouch, lean = a.lean, aimW = a.aim * (1 - a.cover);
  const breathe = Math.sin(t * 1.9) * (1 - moveW);

  // ---------- hit flinch ----------
  const hitE = a.time - a.hitTime;
  const flinch = hitE < 0.7 ? Math.sin(Math.min(hitE * 16, Math.PI * 1.5)) * Math.exp(-hitE * 5.5) : 0;

  // ---------- torso FK ----------
  const gaitOsc = Math.sin(ph) * moveW;
  const bob = (0.5 + 0.5 * Math.cos(ph * 2)) * moveW;
  const hipsY = THREE.MathUtils.lerp(D.hipsY - 0.01, 0.45, crouch) - bob * (0.025 + 0.03 * runK) + breathe * 0.004
    - (dying ? smoothstep01(deathE / FALL_START) * 0.12 : 0);
  j.hips.position.set(
    -lean * 0.26 + gaitOsc * 0.025 * (1 - Math.abs(mx)),
    hipsY,
    -0.07 * crouch + 0.03 * Math.abs(lean),
  );
  const runLean = 0.2 * runK * mz;
  const hipsPitch = 0.1 + crouch * 0.24 + runLean - (dying ? 0.25 * smoothstep01(deathE / FALL_START) : 0);
  j.hips.rotation.set(
    hipsPitch,
    a.hipYaw + gaitOsc * 0.14,
    lean * 0.08 - mx * 0.1 * runK + gaitOsc * 0.04 + flinch * 0.06 * a.hitSide,
  );
  const twist = a.hipYaw + gaitOsc * 0.14;
  const blade = -0.28 * aimW * (1 - moveW * 0.5);
  j.spine.rotation.set(
    0.04 + crouch * 0.24 + breathe * 0.01 - flinch * 0.12,
    -twist * 0.45 + blade * 0.4,
    lean * 0.3 + flinch * 0.15 * a.hitSide,
  );
  j.chest.rotation.set(
    0.02 + crouch * 0.16 - aimW * 0.12 - breathe * 0.015 - flinch * 0.3 - runLean * 0.5,
    -twist * 0.55 + blade * 0.6,
    lean * 0.2 - gaitOsc * 0.03,
  );
  j.neck.rotation.set(0.55 - crouch * 0.1 - flinch * 0.2, 0, 0);

  // Head: rig-space look direction (sights down the gun when aiming)
  rigTransform(j.neck, group, _pp, _pq);
  _v.copy(j.head.position).applyQuaternion(_pq).add(_pp); // head pos in rig space
  const look = (1 - aimW) * Math.sin(t * 0.45) * Math.sin(t * 0.17 + 1) * 0.5 * (1 - moveW) * (1 - a.cover);
  _e.set(
    -a.aimPitch * aimW + (1 - aimW) * 0.12 + a.cover * 0.15 - flinch * 0.45,
    look - blade * 0.2,
    lean * 0.12 + flinch * 0.2 * a.hitSide,
    'YXZ',
  );
  _q.setFromEuler(_e);
  setRigQuat(j.head, _pq, _q);
  _eye.set(0, 0.07, 0.09).applyQuaternion(_q).add(_v);
  j.jaw.rotation.x = 0.04 + Math.max(0, flinch) * 0.45 + (dying ? 0.4 : 0) + Math.max(0, Math.sin(t * 0.7)) ** 8 * 0.12;
  j.frillL.rotation.y = -(0.35 + a.flare * 0.75) + Math.sin(t * 3.1) * 0.03;
  j.frillR.rotation.y = 0.35 + a.flare * 0.75 - Math.sin(t * 3.1) * 0.03;

  // ---------- gun placement ----------
  rigTransform(j.chest, group, _chestPos, _chestQuat);
  const pitch = a.aimPitch;
  _aimDir.set(0, Math.sin(pitch), Math.cos(pitch));
  _aimUp.set(0, Math.cos(pitch), -Math.sin(pitch));
  const wCover = a.cover, wAim = aimW, wLow = Math.max(0, 1 - wCover - wAim);
  // aimed: below the eye line, out in front
  _gun.copy(_eye).addScaledVector(_aimDir, 0.4).addScaledVector(_aimUp, -0.135).multiplyScalar(wAim);
  _gun.x += -0.01 * wAim;
  // low ready: muzzle down in front of the belly
  _v2.set(-0.05, -0.08, 0.33).add(_chestPos);
  _gun.addScaledVector(_v2, wLow);
  // cover: compressed high ready against the chest, muzzle up
  _v2.set(-0.03, 0.12, 0.22).add(_chestPos);
  _gun.addScaledVector(_v2, wCover);
  // run bob carries into the hands
  _gun.y += bob * 0.02 * (1 - wAim);
  const recoil = fireE < 0.5 ? Math.exp(-fireE * 13) * Math.min(1, fireE * 60 + 0.4) : 0;
  _gun.addScaledVector(_aimDir, -0.05 * recoil);
  _gun.y += 0.015 * recoil;
  _e.set(
    -pitch * wAim + 0.72 * wLow - 1.2 * wCover - 0.42 * recoil,
    0.14 * wLow + 0.1 * wCover,
    0.35 * wCover,
    'YXZ',
  );
  _qg.setFromEuler(_e);

  // ---------- arms (two-bone IK, two-handed grip) ----------
  // right wrist = grip centre minus grip offset in gun space
  _tgt.copy(D.gripOffset).applyQuaternion(_qg).negate().add(_gun);
  _pole.set(-0.55, -0.45, -0.25).applyQuaternion(_chestQuat).add(_chestPos);
  solveTwoBone(j.upperArmR, j.forearmR, D.upperArm, D.forearm, _chestPos, _chestQuat, _tgt, _pole, _qMid, _end);
  setRigQuat(j.handR, _qMid, _qg);
  // left: support hand cupping the right
  _q2.multiplyQuaternions(_qg, LEFT_HAND_ROT);
  _tgt.copy(LEFT_HAND_OFFSET).applyQuaternion(_qg).add(_gun);
  _pole.set(0.55, -0.55, -0.2).applyQuaternion(_chestQuat).add(_chestPos);
  solveTwoBone(j.upperArmL, j.forearmL, D.upperArm, D.forearm, _chestPos, _chestQuat, _tgt, _pole, _qMid, _end);
  setRigQuat(j.handL, _qMid, _q2);

  // Muzzle flash pulse
  const flashOn = fireE < 0.055 ? 1 - fireE / 0.055 : 0;
  const fs = flashOn > 0 ? 0.6 + flashOn * 0.8 : 0.0001;
  j.flash.scale.set(fs, fs, fs * (0.8 + 0.4 * ((a.fireCount * 7) % 3) / 2));
  j.flash.rotation.z = a.fireCount * 1.3;

  // ---------- legs (feet planted, digitigrade) ----------
  rigTransform(j.hips, group, _hipsPos, _hipsQuat);
  // Stance homes: neutral -> bladed aim -> wide crouch; lean side foot steps out
  const stance = aimW * (1 - moveW);
  _homeL.set(0.15 + crouch * 0.05, 0, 0.03 + stance * 0.13 + crouch * 0.2);
  _homeR.set(-0.15 - crouch * 0.05, 0, -0.02 - stance * 0.14 - crouch * 0.03);
  if (lean > 0) _homeR.x -= lean * 0.38; else _homeL.x -= lean * 0.38;
  // Rotate homes with the hips' travel yaw and follow the pelvis offset
  const cy = Math.cos(a.hipYaw), sy = Math.sin(a.hipYaw);
  const footYawBase = a.hipYaw;
  const liftH = (0.07 + 0.11 * runK) * (1 - crouch * 0.4);
  for (let side = 0; side < 2; side++) {
    const isL = side === 0;
    const home = isL ? _homeL : _homeR;
    const hx = home.x * cy + home.z * sy + j.hips.position.x * 0.6;
    const hz = -home.x * sy + home.z * cy;
    const s = (a.phase + (isL ? 0 : 0.5)) % 1;
    let off: number, lift: number, toeP: number;
    if (s < 0.5) { off = stepLen * (0.5 - s * 2); lift = 0; toeP = 0; }
    else {
      const u = (s - 0.5) * 2;
      off = stepLen * (-0.5 + smoothstep01(u));
      lift = Math.sin(Math.PI * u) * liftH;
      toeP = Math.sin(Math.PI * Math.min(1, u * 1.4)) * 0.7;
    }
    _ball.set(hx + mx * off * moveW, 0.035 + lift * moveW, hz + mz * off * moveW);
    const outward = isL ? 1 : -1;
    const fy = footYawBase + outward * (0.12 + crouch * 0.2) + (isL ? -0.1 : 0.25) * stance;
    _fwd.set(Math.sin(fy), 0, Math.cos(fy));
    // heel height: upright toes when standing, flatter in a crouch, lifted at toe-off
    const mt = THREE.MathUtils.lerp(1.0, isL ? 0.62 : 0.42, crouch) + toeP * 0.35 * moveW;
    _tgt.copy(_ball).addScaledVector(_fwd, -D.meta * Math.cos(mt));
    _tgt.y += D.meta * Math.sin(mt);
    // knee pole: forward of the hip, splayed out more in a crouch
    const thigh = isL ? j.thighL : j.thighR;
    _pole.copy(thigh.position).applyQuaternion(_hipsQuat).add(_hipsPos);
    _pole.addScaledVector(_fwd, 0.7);
    _pole.x += outward * (0.08 + crouch * 0.35);
    _pole.y -= 0.1;
    solveTwoBone(thigh, isL ? j.shinL : j.shinR, D.thigh, D.shin, _hipsPos, _hipsQuat, _tgt, _pole, _qMid, _end);
    // metatarsal points from the actual ankle to the ball
    _v.subVectors(_ball, _end).normalize();
    boneQuat(_v, _fwd, _q);
    const ankle = isL ? j.ankleL : j.ankleR;
    setRigQuat(ankle, _qMid, _q);
    // toes flat on the ground (pitched during swing)
    _e.set(toeP * 0.6 * moveW, fy, 0, 'YXZ');
    _q2.setFromEuler(_e);
    setRigQuat(isL ? j.toesL : j.toesR, _q, _q2);
  }

  // ---------- tail ----------
  const tailBase = THREE.MathUtils.lerp(-0.22, -0.62, crouch) + 0.12 * runK + (dying ? -0.3 : 0);
  const sway = 0.05 * (1 - moveW) + 0.16 * moveW;
  for (let i = 0; i < j.tail.length; i++) {
    const seg = j.tail[i];
    const curl = THREE.MathUtils.lerp(0.06, 0.15, crouch) - 0.02 * runK;
    const wave = moveW > 0.01
      ? Math.sin(ph - i * 0.75) * moveW + Math.sin(t * 1.3 - i * 0.6) * (1 - moveW)
      : Math.sin(t * 1.3 - i * 0.6);
    seg.rotation.set(
      i === 0 ? tailBase - hipsPitch : curl + Math.sin(t * 0.9 - i * 0.5) * 0.015,
      wave * sway + (i === 0 ? -a.hipYaw * 0.6 - gaitOsc * 0.1 : 0) + a.tailDrag / j.tail.length * (1 + i * 0.3) - flinch * 0.1 * a.hitSide,
      0,
    );
  }
}

/** Critically damped spring step for pose weight `i` (velocity kept in a.vel). */
function spring(a: LizardAnim, i: number, x: number, target: number, k: number, dt: number): number {
  if (dt <= 0) return x;
  // sub-step so large frame times stay stable
  const n = dt > 0.034 ? Math.ceil(dt / 0.034) : 1;
  const h = dt / n;
  let v = a.vel[i];
  for (let s = 0; s < n; s++) {
    v += (k * k * (target - x) - 2 * k * v) * h;
    x += v * h;
  }
  a.vel[i] = v;
  return x;
}

const FLOOR_PROBES = ['toesL', 'toesR', 'ankleL', 'ankleR', 'shinL', 'shinR', 'handL', 'handR'] as const;

function animateFall(a: LizardAnim, e: number): void {
  const j = a.j;
  if (!a.snapped) {
    a.snapped = true;
    for (let i = 0; i < a.deadJoints.length; i++) a.deadFrom[i].copy(a.deadJoints[i].quaternion);
    a.hipsFromPos.copy(j.hips.position);
    a.hipsFromQuat.copy(j.hips.quaternion);
  }
  const u = Math.min(1, (e - FALL_START) / 0.58);
  // Topple backward around the feet: accelerates like a fall, small bounce on impact
  const f = u * u;
  const bounce = u > 0.75 ? Math.sin((u - 0.75) / 0.25 * Math.PI) * 0.05 : 0;
  const theta = f * Math.PI / 2;
  const h0 = a.hipsFromPos.y;
  j.hips.position.set(
    a.hipsFromPos.x * (1 - f) + 0.05 * f,
    Math.max(0.17, h0 * Math.cos(theta) + 0.17 * f) + bounce,
    a.hipsFromPos.z - Math.min(0.62, h0 * Math.sin(theta) * 0.9),
  );
  j.hips.quaternion.slerpQuaternions(a.hipsFromQuat, _deadHipsQuat, Math.min(1, f * 1.02 - bounce));
  const limb = smoothstep01(Math.min(1, f * 1.1));
  for (let i = 0; i < a.deadJoints.length; i++) {
    a.deadJoints[i].quaternion.slerpQuaternions(a.deadFrom[i], a.deadTo[i], limb);
  }
  // Keep feet, knees and hands above the floor while the body topples
  const group = j.hips.parent!;
  let minY = Infinity;
  for (let i = 0; i < FLOOR_PROBES.length; i++) {
    const jt = j[FLOOR_PROBES[i]];
    rigTransform(jt, group, _pp, _pq);
    if (_pp.y < minY) minY = _pp.y;
  }
  if (minY < 0.035) j.hips.position.y += 0.035 - minY;
  j.flash.scale.setScalar(0.0001);
}
