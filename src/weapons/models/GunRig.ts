/**
 * GunRig - what a weapon model hands to the viewmodel animator.
 *
 * All positions are in gun-local metres (forward -Z). The rig root is placed in
 * camera space by WeaponModel; moving parts are animated around their own pivots.
 */

import * as THREE from 'three';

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
  /** Offset of the magazine when fully out (gun-local). */
  magOut: THREE.Vector3;
  magOutRot: THREE.Euler;

  /** Part pulled during the reload rack phase, along +Z by rackTravel (pistol: slide; rifle: charging handle). */
  rack: THREE.Object3D | null;
  rackTravel: number;

  /** Support hand (child of root) and where it goes to fetch the magazine. */
  leftHand: THREE.Object3D;
  /** Offset from the magazine's position to the hand while holding it. */
  leftHandOnMag: THREE.Vector3;
  /** How far (0..1) the support hand travels to the magazine; default 1. */
  handReach?: number;

  recoil: { back: number; climb: number; roll: number };
  flash: { color: THREE.Color; scale: number; light: number; laser: boolean };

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
