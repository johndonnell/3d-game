/**
 * Hands - low-poly gloved hands and sleeved forearms for the viewmodel.
 *
 * A hand is built wrapped around a grip whose axis is local +Y, centred at the
 * origin, with half-width gripR (x) and half-depth gripD (z). `side` puts the
 * back of the hand on +X (1) or -X (-1). Each hand is two meshes: glove
 * (fingers, palm, knuckle armour) and sleeve (cuff + forearm).
 */

import * as THREE from 'three';
import { buildPart, capsuleBetween, limbBetween, rbox, pc, Piece } from './WeaponGeometry';
import { createVMMaterial } from './ViewModelMaterials';
import { getGloveTexture, getPolymerTexture } from './WeaponTextures';

let mats: { glove: THREE.Material; pad: THREE.Material; cuff: THREE.Material; sleeve: THREE.Material } | null = null;

function handMats() {
  if (mats) return mats;
  mats = {
    glove: createVMMaterial({ color: 0x6f6152, map: getGloveTexture(), rim: 0.14, spec: 0.04, shine: 20 }),
    pad: createVMMaterial({ color: 0x2b2e34, map: getPolymerTexture(), rim: 0.16, spec: 0.12, shine: 40 }),
    cuff: createVMMaterial({ color: 0x23262c, map: getPolymerTexture(), rim: 0.12 }),
    sleeve: createVMMaterial({ color: 0x5b6a4c, map: getGloveTexture(), rim: 0.16, spec: 0.03, shine: 16 }),
  };
  return mats;
}

export interface HandOptions {
  side: 1 | -1;
  gripR: number;
  gripD: number;
  /** Heights of the wrapping fingers (index first if index = 'wrap'). */
  fingerYs: number[];
  /** Index finger extended onto a trigger at this local point, or wrapped. */
  trigger?: THREE.Vector3;
  thumbY: number;
  wrist: THREE.Vector3;
  elbow: THREE.Vector3;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildHand(o: HandOptions): THREE.Group {
  const m = handMats();
  const s = o.side;
  const R = o.gripR;
  const D = o.gripD;
  const fr = 0.0088; // finger radius
  const glove: Piece[] = [];

  const ys = o.fingerYs;
  const top = Math.max(...ys);
  const bottom = Math.min(...ys);
  const midY = (top + bottom) / 2;

  // Palm on the back side of the hand
  glove.push(pc(rbox(0.022, top - bottom + 0.03, D * 2 + 0.012, 0.008), m.glove, [s * (R + 0.009), midY, 0.002]));
  // Heel of the palm toward the wrist
  glove.push(pc(rbox(0.03, 0.03, 0.03, 0.01), m.glove, [s * (R + 0.006) * 0.8 + o.wrist.x * 0.2, o.wrist.y * 0.5 + midY * 0.5, D * 0.6 + o.wrist.z * 0.3]));

  for (const y of ys) {
    const k = v(s * (R + 0.008), y, -D * 0.45);
    const mid = v(s * R * 0.35, y - 0.002, -(D + fr * 0.9));
    const tip = v(-s * (R + fr * 0.4), y - 0.004, -D * 0.25);
    glove.push(pc(capsuleBetween(k, mid, fr), m.glove));
    glove.push(pc(capsuleBetween(mid, tip, fr * 0.95), m.glove));
  }

  if (o.trigger) {
    const k = v(s * (R + 0.007), top + 0.02, -D * 0.5);
    const mid = v(o.trigger.x + s * 0.008, o.trigger.y + 0.004, (k.z + o.trigger.z) / 2 - 0.006);
    glove.push(pc(capsuleBetween(k, mid, fr * 0.95), m.glove));
    glove.push(pc(capsuleBetween(mid, o.trigger, fr * 0.9), m.glove));
  }

  // Web of the hand covers the back of the grip; thumb runs forward along the far side
  glove.push(pc(rbox(R * 2 + 0.012, 0.03, 0.018, 0.008), m.glove, [s * 0.004, top + 0.004, D + 0.006]));
  const t0 = v(-s * (R * 0.6), o.thumbY - 0.012, D + 0.004);
  const t1 = v(-s * (R + 0.007), o.thumbY - 0.004, D * 0.15);
  const t2 = v(-s * (R + 0.006), o.thumbY + 0.001, -D * 0.85);
  glove.push(pc(capsuleBetween(t0, t1, fr * 1.05), m.glove));
  glove.push(pc(capsuleBetween(t1, t2, fr), m.glove));

  // Knuckle armour plate
  glove.push(pc(rbox(0.007, top - bottom + 0.022, 0.02, 0.003), m.pad, [s * (R + 0.021), midY + 0.002, -D * 0.35]));

  const gloveMesh = buildPart(glove, true, 'glove');

  // Cuff and forearm
  const dir = new THREE.Vector3().subVectors(o.elbow, o.wrist).normalize();
  const cuffEnd = o.wrist.clone().addScaledVector(dir, 0.045);
  const sleeve: Piece[] = [
    pc(limbBetween(o.wrist, cuffEnd, 0.025, 0.028, 12), m.cuff),
    pc(limbBetween(cuffEnd.clone().addScaledVector(dir, 0.005), o.elbow, 0.031, 0.042, 12), m.sleeve),
  ];
  const sleeveMesh = buildPart(sleeve, true, 'sleeve');

  const g = new THREE.Group();
  g.add(gloveMesh, sleeveMesh);
  return g;
}
