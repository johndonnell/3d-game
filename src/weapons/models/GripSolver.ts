/**
 * GripSolver - turns a gun's grip description into hand placements and poses.
 *
 * Every hold is described in gun space (magazine seated, rack part at rest):
 * which way the hand's knuckle line (x) and back (y) point, where the palm
 * should press, the colliders it wraps, and optional pad targets (index on
 * the trigger, thumb along the frame). The solver seats the palm, curls each
 * finger until it touches, reaches the pads, then re-expresses the mag and
 * rack holds in their part's own space so the hand rides the part.
 */

import * as THREE from 'three';
import { Collider, HandPlace, HandPose, HandRig, handBasis, newPose, THUMB_F, poseIdx } from './Hands';

export interface HoldSpec {
  /** The hand's local +X (along the knuckles) in gun space: toward the pinky on the right hand, toward the thumb on the left. */
  x: THREE.Vector3;
  /** Back of the hand in gun space. */
  y: THREE.Vector3;
  /** Gun-space point the centre of the palm should press on. */
  palm: THREE.Vector3;
  cols: Collider[];
  /** Thumb pad target; omitted = the thumb wraps like the fingers. */
  thumb?: THREE.Vector3;
  /** Fingers that wrap (default all four). */
  wrap?: number[];
  /** Extra palm gap (glove squash < 0, air > 0). */
  gap?: number;
  /** Starting pose before wrapping (spread, pre-curl). */
  base?: HandPose;
}

export interface GripSpec {
  right: HoldSpec & { trigger: THREE.Vector3; pulled: THREE.Vector3 };
  left: HoldSpec;
  /** Holding the magazine, described with it seated. */
  mag: HoldSpec;
  /** Working the rack part, described with it at rest. */
  rack: HoldSpec;
  magObj: THREE.Object3D;
  rackObj: THREE.Object3D;
}

export type Hold = HandPlace & { pose: HandPose };

export interface SolvedHands {
  rightHand: HandRig;
  rightGrip: Hold;
  rightPull: HandPose;
  leftHand: HandRig;
  leftGrip: Hold;
  leftOnMag: Hold;
  leftOnRack: Hold;
}

const PALM_LOCAL = new THREE.Vector3(0, -0.0125, -0.05);

function place(h: HoldSpec): HandPlace {
  const quat = handBasis(h.x, h.y);
  const pos = h.palm.clone().sub(PALM_LOCAL.clone().applyQuaternion(quat));
  return { pos, quat };
}

function solveHold(hand: HandRig, h: HoldSpec, extra?: (p: HandPlace, pose: HandPose) => HandPose): Hold {
  const p = hand.seatPalm(place(h), h.cols, h.gap ?? 0.0004);
  let pose = h.base ? new Float32Array(h.base) : newPose();
  pose = hand.solveWrap(p, pose, h.wrap ?? [0, 1, 2, 3], h.cols);
  if (h.thumb) pose = hand.solveReach(p, pose, THUMB_F, h.thumb, h.cols);
  else pose = hand.solveWrap(p, pose, [THUMB_F], h.cols, 0.0008, [1.0, 1.0, 1.1]);
  if (extra) pose = extra(p, pose);
  // Solve report for inspection tools (dev only reads it)
  hand.setPlace(p);
  hand.setPose(pose);
  hand.root.updateMatrixWorld(true);
  (hand.root.userData.solve ??= []).push({
    palm: +hand.palmClearance(h.cols).toFixed(4),
    thumbErr: h.thumb ? +hand.pad(THUMB_F).distanceTo(h.thumb).toFixed(4) : null,
    pose: Array.from(pose, (x) => +x.toFixed(2)),
  });
  return { ...p, pose };
}

/** Express a gun-space hold in the rest space of obj (a direct child of the gun root). */
function toLocal(h: Hold, obj: THREE.Object3D): Hold {
  obj.updateMatrix();
  const inv = obj.matrix.clone().invert();
  const m = new THREE.Matrix4().compose(h.pos, h.quat, new THREE.Vector3(1, 1, 1)).premultiply(inv);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  m.decompose(pos, quat, new THREE.Vector3());
  return { pos, quat, pose: h.pose };
}

/** A small natural spread so wrapped fingers do not read as a block. */
export function spreadBase(amount = 1): HandPose {
  const p = newPose();
  const yaw = [0.05, 0.0, -0.04, -0.09];
  for (let f = 0; f < 4; f++) p[poseIdx(f, 0, 1)] = yaw[f] * amount;
  return p;
}

export function solveHands(g: GripSpec): SolvedHands {
  const rightHand = new HandRig(1);
  const leftHand = new HandRig(-1);

  const r = g.right;
  let rightPull: HandPose = newPose();
  const rightGrip = solveHold(rightHand, { ...r, wrap: [1, 2, 3] }, (p, pose) => {
    // Index pad on the trigger face; then the same finger with the trigger pulled
    const rest = rightHand.solveReach(p, pose, 0, r.trigger, r.cols);
    rightPull = rightHand.solveReach(p, rest, 0, r.pulled, r.cols);
    rightHand.root.userData.indexErr = +rightHand.pad(0).distanceTo(r.pulled).toFixed(4);
    rightHand.fk(p, rest);
    rightHand.root.userData.indexRestErr = +rightHand.pad(0).distanceTo(r.trigger).toFixed(4);
    return rest;
  });

  const leftGrip = solveHold(leftHand, g.left);
  const leftOnMag = toLocal(solveHold(leftHand, g.mag), g.magObj);
  const leftOnRack = toLocal(solveHold(leftHand, g.rack), g.rackObj);

  rightHand.setPlace(rightGrip);
  rightHand.setPose(rightGrip.pose);
  leftHand.setPlace(leftGrip);
  leftHand.setPose(leftGrip.pose);
  return { rightHand, rightGrip, rightPull, leftHand, leftGrip, leftOnMag, leftOnRack };
}
