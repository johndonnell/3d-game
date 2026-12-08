/**
 * NagaIK - allocation-free analytic two-bone arm IK in the chest's local space.
 *
 * Bone convention: each arm bone points along its local -Y, and bends (elbow
 * hinge) about its local X. The upper-arm joint is a direct child of the chest,
 * the forearm a child of the upper arm at (0, -upperLen, 0), the hand a child of
 * the forearm at (0, -foreLen, 0).
 */

import * as THREE from 'three';

export interface ArmChain {
  upper: THREE.Object3D;
  fore: THREE.Object3D;
  hand: THREE.Object3D;
  upperLen: number;
  foreLen: number;
  /** elbow pole direction in chest space (where the elbow should point) */
  pole: THREE.Vector3;
}

const _d = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _u = new THREE.Vector3();
const _f = new THREE.Vector3();
const _hinge = new THREE.Vector3();
const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _qUpper = new THREE.Quaternion();
const _qFore = new THREE.Quaternion();
const _qHand = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();

function basisQuat(boneDir: THREE.Vector3, hinge: THREE.Vector3, out: THREE.Quaternion): void {
  // by = -boneDir, bx = hinge (orthogonalised), bz = bx x by
  _by.copy(boneDir).negate();
  _bx.copy(hinge).addScaledVector(_by, -hinge.dot(_by)).normalize();
  _bz.crossVectors(_bx, _by);
  _m.makeBasis(_bx, _by, _bz);
  out.setFromRotationMatrix(_m);
}

/**
 * Solve the arm so the wrist reaches `target` (chest space). `handQ` is the
 * wanted hand orientation in chest space; `handFollow` blends from the
 * forearm's own orientation (0) to handQ (1).
 */
export function solveArm(arm: ArmChain, target: THREE.Vector3, handQ: THREE.Quaternion, handFollow: number): void {
  const a = arm.upperLen, b = arm.foreLen;
  const S = arm.upper.position;
  _d.subVectors(target, S);
  let dist = _d.length();
  if (dist < 1e-5) { _d.set(0, -1, 0); dist = 1e-5; } else _d.divideScalar(dist);
  dist = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, dist));

  const cosA = (a * a + dist * dist - b * b) / (2 * a * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _perp.copy(arm.pole).addScaledVector(_d, -arm.pole.dot(_d));
  if (_perp.lengthSq() < 1e-8) _perp.set(0, 0, -1).addScaledVector(_d, _d.z);
  _perp.normalize();

  _elbow.copy(S).addScaledVector(_d, a * cosA).addScaledVector(_perp, a * sinA);
  _u.subVectors(_elbow, S).normalize();
  // forearm to the (clamped) wrist point
  _f.copy(S).addScaledVector(_d, dist).sub(_elbow).normalize();

  // hinge axis: perpendicular to the bend plane (pole side), stable when straight
  _hinge.crossVectors(_d, _perp).normalize();

  basisQuat(_u, _hinge, _qUpper);
  basisQuat(_f, _hinge, _qFore);

  arm.upper.quaternion.copy(_qUpper);
  _qInv.copy(_qUpper).invert();
  arm.fore.quaternion.copy(_qInv).multiply(_qFore);

  _qHand.copy(_qFore).slerp(handQ, handFollow);
  _qInv.copy(_qFore).invert();
  arm.hand.quaternion.copy(_qInv).multiply(_qHand);
}
