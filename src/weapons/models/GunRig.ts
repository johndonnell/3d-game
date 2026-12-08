/**
 * GunRig - what a weapon model hands to the viewmodel animator.
 *
 * All positions are in gun-local metres (forward -Z). The rig root is placed in
 * camera space by WeaponModel; moving parts are animated around their own pivots.
 */

import * as THREE from 'three';
import type { HandRig, HandPlace, HandPose } from './Hands';
import type { ReloadPhases } from '../ViewModelAnimation';

export interface GunRig {
  id: string;
  /** Gun + right hand. Pivot at the top of the grip. */
  root: THREE.Group;
  /** Hip pose of root in camera space. */
  hipPos: THREE.Vector3;
  hipRot: THREE.Euler;
  /** Extra rotation added at full reload pose (shows the mag well). */
  reloadRot: THREE.Euler;
  reloadPos: THREE.Vector3;

  muzzle: THREE.Object3D;
  /** Where spent casings leave the gun (null = no casings). */
  eject: THREE.Object3D | null;

  /** Slide / bolt that cycles each shot, along +Z by cycleTravel. */
  cycler: THREE.Object3D | null;
  cycleTravel: number;
  /** Seconds for one full back-and-forward cycle. */
  cycleTime: number;

  trigger: THREE.Object3D | null;
  hammer: THREE.Object3D | null;
  /** Ejection-port dust cover: flips open on first shot and stays open. */
  dustCover: THREE.Object3D | null;

  /** Detachable magazine / energy cell. */
  mag: THREE.Object3D;
  /** Offset of the magazine when clear of the well (gun-local), and its rotation there. */
  magOut: THREE.Vector3;
  magOutRot: THREE.Euler;
  /** Extra offset / rotation from the well mouth to the pouch where it is swapped. */
  magStow: THREE.Vector3;
  magStowRot: THREE.Euler;

  /**
   * Part worked in the rack phase (pistol: slide; rifle: bolt catch; laser: the
   * cell itself, twisted). Moves by rackAxis / rackRot at full travel.
   */
  rack: THREE.Object3D | null;
  rackAxis: THREE.Vector3;
  rackRot: THREE.Euler;
  /** True: the part stays where the hand leaves it (twist lock). False: it snaps home (slide, catch). */
  rackHeld: boolean;
  /** Bolt / cycler held open through the reload until the rack phase (rifle bolt catch). */
  boltLock: boolean;

  /** Trigger hand (child of root) and its grip; rightPull = index finger with the trigger pulled. */
  rightHand: HandRig;
  rightGrip: HandPlace & { pose: HandPose };
  rightPull: HandPose;
  /** Support hand (child of root): rest grip (root space), on the magazine (mag space), on the rack part (rack space). */
  leftHand: HandRig;
  leftGrip: HandPlace & { pose: HandPose };
  leftOnMag: HandPlace & { pose: HandPose };
  leftOnRack: HandPlace & { pose: HandPose };

  recoil: { back: number; climb: number; roll: number };
  flash: { color: THREE.Color; scale: number; light: number; laser: boolean };

  /** Reload timing for this gun (default: the shared magazine timeline). */
  reloadPhases?: ReloadPhases;
  /**
   * The "magazine" is a round loaded by hand (rocket): it waits at the pouch from the
   * start of the reload, so the hand fetches a fresh one instead of pulling one out.
   * It is hidden while the gun is empty and not being loaded.
   */
  loadFromPouch?: boolean;
  /** Camera-space punch for the world camera when this gun fires (radians/s). */
  cameraKick?: number;

  /** Per-gun extra animation (laser coils, heat). */
  tick?: (dt: number, state: { fireHeat: number; reload: number; time: number }) => void;
}

/** Remember an object's rest transform so animation can offset from it. */
export function markRest(o: THREE.Object3D): void {
  o.userData.restPos = o.position.clone();
  o.userData.restRot = o.rotation.clone();
}

export function restPos(o: THREE.Object3D): THREE.Vector3 {
  return o.userData.restPos as THREE.Vector3;
}

export function restRot(o: THREE.Object3D): THREE.Euler {
  return o.userData.restRot as THREE.Euler;
}
