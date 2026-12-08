/**
 * Small allocation-free pose helpers for the lizard rig.
 *
 * Everything works in "rig space" (the creature group's local space), so the
 * result does not depend on where the parent has placed or turned the group.
 * Joints are rigid (scale 1), and a limb bone points along its joint's -Y.
 */

import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _k = new THREE.Vector3();
const _a = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qP = new THREE.Quaternion();
const _qi = new THREE.Quaternion();

/** Rig-space transform of `obj` (composes local matrices up to, not including, `root`). */
export function rigTransform(obj: THREE.Object3D, root: THREE.Object3D, outPos: THREE.Vector3, outQuat: THREE.Quaternion): void {
  _m.identity();
  let o: THREE.Object3D | null = obj;
  while (o && o !== root) {
    o.updateMatrix();
    _m2.copy(o.matrix);
    _m.premultiply(_m2);
    o = o.parent;
  }
  _m.decompose(outPos, outQuat, _s);
}

/**
 * Orientation whose -Y points along `dir` (unit) and whose +Z leans toward `fwd`.
 * Falls back to a stable axis when the two are parallel.
 */
export function boneQuat(dir: THREE.Vector3, fwd: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _y.copy(dir).negate();
  _z.copy(fwd).addScaledVector(_y, -fwd.dot(_y));
  if (_z.lengthSq() < 1e-8) {
    _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
    if (_z.lengthSq() < 1e-8) _z.set(1, 0, 0);
  }
  _z.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}

/** Set a joint's local quaternion so its rig-space orientation is `want`, given its parent's rig-space orientation. */
export function setRigQuat(joint: THREE.Object3D, parentQuat: THREE.Quaternion, want: THREE.Quaternion): void {
  _qi.copy(parentQuat).invert();
  joint.quaternion.multiplyQuaternions(_qi, want);
}

/**
 * Two-bone IK in rig space.
 * upper (A) -> mid (B, at A's local (0,-l1,0)) -> end at B's local (0,-l2,0).
 * Places the end at `target`, bending toward `pole`. `parentPos/Quat` is A's
 * parent in rig space. Writes A and B local quaternions; returns B's rig-space
 * orientation in `outMidQuat` and the end position in `outEnd`.
 */
export function solveTwoBone(
  upper: THREE.Object3D, mid: THREE.Object3D, l1: number, l2: number,
  parentPos: THREE.Vector3, parentQuat: THREE.Quaternion,
  target: THREE.Vector3, pole: THREE.Vector3,
  outMidQuat: THREE.Quaternion, outEnd: THREE.Vector3,
): void {
  // Root position in rig space
  _a.copy(upper.position).applyQuaternion(parentQuat).add(parentPos);
  _d.subVectors(target, _a);
  let dist = _d.length();
  if (dist < 1e-5) { _d.set(0, -1, 0); dist = 1e-5; } else _d.divideScalar(dist);
  const maxReach = (l1 + l2) * 0.9995;
  const minReach = Math.abs(l1 - l2) + 1e-3;
  dist = Math.min(maxReach, Math.max(minReach, dist));
  const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  // Bend direction: pole minus its component along the reach line
  _n.subVectors(pole, _a);
  _n.addScaledVector(_d, -_n.dot(_d));
  if (_n.lengthSq() < 1e-8) _n.set(0, 0, 1).addScaledVector(_d, -_d.z);
  _n.normalize();
  _k.copy(_a).addScaledVector(_d, cosA * l1).addScaledVector(_n, sinA * l1);
  // Upper bone
  _x.subVectors(_k, _a).divideScalar(l1);
  boneQuat(_x, _n, _qA);
  setRigQuat(upper, parentQuat, _qA);
  // Lower bone
  outEnd.copy(_a).addScaledVector(_d, dist);
  _x.subVectors(outEnd, _k).divideScalar(l2);
  boneQuat(_x, _n, _qB);
  _qP.copy(_qA);
  setRigQuat(mid, _qP, _qB);
  outMidQuat.copy(_qB);
}

/** Exponential smoothing factor for rate `k` (1/s) over `dt`. */
export function damp(k: number, dt: number): number {
  return 1 - Math.exp(-k * dt);
}

export function smoothstep01(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}
