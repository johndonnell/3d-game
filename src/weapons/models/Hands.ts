/**
 * Hands - articulated gloved hands and sleeved forearms for the viewmodel.
 *
 * Each hand is ONE skinned mesh (plus its ink hull) driven by 16 bones: wrist,
 * four fingers with three phalanges each, and a three-bone thumb. Every piece
 * of the glove is rigidly bound to one bone; the rounded capsule ends overlap at
 * the joints like knuckles, so any curl stays closed. Geometry and materials are
 * shared by every hand of the same side; only the bones differ per gun.
 *
 * Hand-local space (right hand; the left is its mirror in X):
 *   origin at the wrist, fingers along -Z, back of the hand +Y, thumb toward -X.
 *
 * Poses are 15 bones x (flex, yaw, roll) in radians on top of the rest pose,
 * stored with right-hand semantics: flex > 0 curls toward the palm. Grip poses
 * are not hand-typed: solveWrap curls each finger joint by joint until it
 * touches the part (rounded-box colliders), solveReach puts a finger pad on a
 * point (index on a trigger, thumb along a frame), and seatPalm slides the hand
 * along its palm normal until the palm touches.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildPart, pc, Piece } from './WeaponGeometry';
import { createVMMaterial, getOutlineMaterial } from './ViewModelMaterials';

// ---------------------------------------------------------------------------
// Anatomy (metres, gloved)

interface FingerSpec {
  mcp: [number, number, number];
  yaw: number;
  len: [number, number, number];
  rad: [number, number, number];
}

const FINGERS: FingerSpec[] = [
  { mcp: [-0.0265, 0.002, -0.083], yaw: 0.07, len: [0.04, 0.0245, 0.021], rad: [0.0093, 0.0087, 0.008] },
  { mcp: [-0.0088, 0.0035, -0.087], yaw: 0.0, len: [0.044, 0.027, 0.0225], rad: [0.0096, 0.009, 0.0082] },
  { mcp: [0.0088, 0.0018, -0.084], yaw: -0.06, len: [0.041, 0.0255, 0.021], rad: [0.0092, 0.0086, 0.0079] },
  { mcp: [0.0248, -0.0012, -0.0765], yaw: -0.15, len: [0.033, 0.0205, 0.0185], rad: [0.0083, 0.0078, 0.0072] },
];
const THUMB = {
  cmc: [-0.034, -0.016, -0.022] as [number, number, number],
  /** Rest direction of the metacarpal (right hand): out to the thumb side, a little palm-ward, mostly forward. */
  dir: [-0.35, -0.5, -0.8] as [number, number, number],
  /** Side the thumb pad faces (it flexes this way): back across the grasp toward the palm and fingers (opposition). */
  pad: [0.5, 0.7, 0] as [number, number, number],
  len: [0.045, 0.034, 0.028] as [number, number, number],
  rad: [0.0118, 0.0106, 0.0095] as [number, number, number],
};

export const FINGER_COUNT = 5; // index, middle, ring, pinky, thumb
export const THUMB_F = 4;
export const POSE_LEN = 45; // 15 bones x (flex, yaw, roll)
export type HandPose = Float32Array;

/** Bone index of finger f (0..4, 4 = thumb), joint j (0..2). Bone 0 is the wrist. */
export const boneOf = (f: number, j: number): number => 1 + f * 3 + j;
/** Offset of finger f, joint j, component c (0 flex, 1 yaw, 2 roll) inside a pose. */
export const poseIdx = (f: number, j: number, c = 0): number => (f * 3 + j) * 3 + c;

function specLen(f: number, j: number): number {
  return f === THUMB_F ? THUMB.len[j] : FINGERS[f].len[j];
}
function specRad(f: number, j: number): number {
  return f === THUMB_F ? THUMB.rad[j] : FINGERS[f].rad[j];
}

export function newPose(): HandPose {
  return new Float32Array(POSE_LEN);
}

/** Relaxed, slightly cupped open hand. */
export const OPEN_POSE: HandPose = (() => {
  const p = newPose();
  for (let f = 0; f < 4; f++) {
    p[poseIdx(f, 0)] = 0.12 + f * 0.04;
    p[poseIdx(f, 1)] = 0.22 + f * 0.05;
    p[poseIdx(f, 2)] = 0.12 + f * 0.03;
  }
  p[poseIdx(THUMB_F, 0)] = 0.1;
  p[poseIdx(THUMB_F, 1)] = 0.15;
  p[poseIdx(THUMB_F, 2)] = 0.1;
  return p;
})();

export function lerpPose(out: HandPose, a: HandPose, b: HandPose, t: number): HandPose {
  for (let i = 0; i < POSE_LEN; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

// ---------------------------------------------------------------------------
// Materials (shared by every hand)

export interface HandMaterials {
  glove: THREE.Material;
  pad: THREE.Material;
  skin: THREE.Material;
  cuff: THREE.Material;
  sleeve: THREE.Material;
  stripe: THREE.Material;
}

let mats: HandMaterials | null = null;
export function handMaterials(): HandMaterials {
  if (mats) return mats;
  mats = {
    glove: createVMMaterial({ color: 0x5a6582, rim: 0.2, spec: 0.08, shine: 22 }),
    pad: createVMMaterial({ color: 0x2b303c, rim: 0.18, spec: 0.3, shine: 46 }),
    skin: createVMMaterial({ color: 0xf2c2a2, rim: 0.12, spec: 0.04, shine: 14 }),
    cuff: createVMMaterial({ color: 0x262a34, rim: 0.14, spec: 0.05, shine: 20 }),
    sleeve: createVMMaterial({ color: 0x33405e, rim: 0.2, spec: 0.03, shine: 16 }),
    stripe: createVMMaterial({ color: 0xff4fa8, emissive: 0xff2f90, emissiveIntensity: 0.3, rim: 0.1 }),
  };
  return mats;
}

// ---------------------------------------------------------------------------
// Skeleton

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const tmpQ = new THREE.Quaternion();

/** Thumb rest rotation as YXZ Euler for the right hand (bone -Z along dir, -Y toward the pad side). */
const THUMB_REST: THREE.Euler = (() => {
  const zb = v3(...THUMB.dir).normalize().negate();
  const pad = v3(...THUMB.pad);
  const yb = pad.sub(zb.clone().multiplyScalar(pad.dot(zb))).normalize().negate();
  const xb = yb.clone().cross(zb).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xb, yb, zb));
  return new THREE.Euler().setFromQuaternion(q, 'YXZ');
})();

function makeBones(side: 1 | -1): { bones: THREE.Bone[]; rest: THREE.Quaternion[] } {
  const s = side;
  const bones: THREE.Bone[] = [];
  const rest: THREE.Quaternion[] = [];
  const wrist = new THREE.Bone();
  wrist.name = 'wrist';
  bones.push(wrist);
  rest.push(new THREE.Quaternion());
  for (let f = 0; f < FINGER_COUNT; f++) {
    let parent: THREE.Bone = wrist;
    for (let j = 0; j < 3; j++) {
      const b = new THREE.Bone();
      b.name = `f${f}j${j}`;
      let q = new THREE.Quaternion();
      if (j === 0) {
        if (f === THUMB_F) {
          b.position.set(THUMB.cmc[0] * s, THUMB.cmc[1], THUMB.cmc[2]);
          q = new THREE.Quaternion().setFromEuler(new THREE.Euler(THUMB_REST.x, THUMB_REST.y * s, THUMB_REST.z * s, 'YXZ'));
        } else {
          const m = FINGERS[f].mcp;
          b.position.set(m[0] * s, m[1], m[2]);
          q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, FINGERS[f].yaw * s, 0, 'YXZ'));
        }
      } else {
        b.position.set(0, 0, -specLen(f, j - 1));
      }
      b.quaternion.copy(q);
      parent.add(b);
      bones.push(b);
      rest.push(q);
      parent = b;
    }
  }
  return { bones, rest };
}

// ---------------------------------------------------------------------------
// Geometry

interface SkinPiece {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  bone: number;
  /** Transform inside the bone's space. */
  m?: THREE.Matrix4;
}

function ellipsoid(rx: number, ry: number, rz: number, w = 14, h = 10): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  return g;
}

/** Capsule along -Z from 0 to -len (hemisphere centres at both ends). */
function capsuleZ(len: number, r: number, seg = 10): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 4, seg);
  g.rotateX(-Math.PI / 2); // +Y -> -Z
  g.translate(0, 0, -len / 2);
  return g;
}

/** Rounded, slightly cupped palm: a squircle blob tapering toward the wrist. */
function palmGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 22, 14);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const sx = Math.sign(x) * Math.pow(Math.abs(x), 0.6);
    const sz = Math.sign(z) * Math.pow(Math.abs(z), 0.7);
    const back = (sz + 1) / 2; // 0 at the knuckles (-Z), 1 at the wrist
    const width = 0.043 * (1 - 0.2 * back);
    const thick = (y > 0 ? 0.0125 : 0.0135) * (1 + 0.15 * back);
    // Cup: palm side hollows a little in the middle, back of the hand arches
    const cup = (1 - sx * sx) * 0.0025;
    p.setXYZ(i, sx * width, y * thick + (y > 0 ? cup : cup * 0.6), sz * 0.047 - 0.045);
  }
  g.computeVertexNormals();
  return g;
}

function ringZ(r: number, len: number, seg = 12): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(r * 0.9, 0), new THREE.Vector2(r, len * 0.2), new THREE.Vector2(r, len * 0.8), new THREE.Vector2(r * 0.9, len),
  ];
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(-Math.PI / 2); // lathe +Y -> -Z
  return g;
}

function pieceMatrix(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), v3(1, 1, 1));
}

const geoCache = new Map<number, { geo: THREE.BufferGeometry; mats: THREE.Material[] }>();

function handGeometry(side: 1 | -1): { geo: THREE.BufferGeometry; mats: THREE.Material[] } {
  const hit = geoCache.get(side);
  if (hit) return hit;
  const m = handMaterials();
  const s = side;
  const { bones } = makeBones(side);
  bones[0].updateMatrixWorld(true);

  const pieces: SkinPiece[] = [];
  // Wrist bone: palm, knuckle ridge, knuckle guard, heel, back strap
  pieces.push({ geo: palmGeometry(), mat: m.glove, bone: 0 });
  const iM = FINGERS[0].mcp, pM = FINGERS[3].mcp;
  const ridgeA = v3(iM[0] * s, iM[1] - 0.001, iM[2] + 0.003);
  const ridgeB = v3(pM[0] * s, pM[1] - 0.001, pM[2] + 0.003);
  const ridgeDir = ridgeB.clone().sub(ridgeA);
  const ridge = new THREE.CapsuleGeometry(0.0103, ridgeDir.length(), 4, 10);
  ridge.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), ridgeDir.clone().normalize()));
  ridge.translate((ridgeA.x + ridgeB.x) / 2, (ridgeA.y + ridgeB.y) / 2, (ridgeA.z + ridgeB.z) / 2);
  pieces.push({ geo: ridge, mat: m.glove, bone: 0 });
  // Knuckle guard: a thin rounded strip along the ridge
  pieces.push({ geo: new RoundedBoxGeometry(0.05, 0.0045, 0.012, 2, 0.002), mat: m.pad, bone: 0, m: pieceMatrix(-0.0005 * s, 0.0126, -0.076, -0.15, 0.1 * s, 0) });
  pieces.push({ geo: ellipsoid(0.031, 0.0175, 0.024), mat: m.glove, bone: 0, m: pieceMatrix(0.002 * s, -0.001, -0.004) });
  // Hypothenar pad (pinky-side heel of the palm)
  pieces.push({ geo: ellipsoid(0.014, 0.012, 0.03), mat: m.glove, bone: 0, m: pieceMatrix(0.026 * s, -0.004, -0.03) });

  for (let f = 0; f < FINGER_COUNT; f++) {
    for (let j = 0; j < 3; j++) {
      const bone = boneOf(f, j);
      const len = specLen(f, j);
      const r = specRad(f, j);
      if (j < 2) {
        pieces.push({ geo: capsuleZ(len, r), mat: m.glove, bone });
      } else {
        pieces.push({ geo: capsuleZ(len - r, r), mat: m.skin, bone });
      }
      if (j === 1) {
        // Fingerless glove hem just before the last knuckle
        pieces.push({ geo: ringZ(r * 1.14, 0.0055), mat: m.pad, bone, m: pieceMatrix(0, 0, -len + 0.0075) });
      }
    }
  }
  // Thenar (base of the thumb) rides on the thumb metacarpal
  pieces.push({ geo: ellipsoid(0.0155, 0.0135, 0.025), mat: m.glove, bone: boneOf(THUMB_F, 0), m: pieceMatrix(0.002 * s, -0.002, -0.014) });

  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const tmp = new THREE.Matrix4();
  for (const p of pieces) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    tmp.copy(bones[p.bone].matrixWorld);
    if (p.m) tmp.multiply(p.m);
    g.applyMatrix4(tmp);
    const n = g.getAttribute('position').count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = p.bone; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.clearGroups();
    const list = byMat.get(p.mat) ?? [];
    list.push(g);
    byMat.set(p.mat, list);
    if (g !== p.geo) p.geo.dispose();
  }
  const matList = [...byMat.keys()];
  const merged = matList.map((mm) => mergeGeometries(byMat.get(mm)!, false)!);
  const geo = mergeGeometries(merged, true)!;
  const out = { geo, mats: matList };
  geoCache.set(side, out);
  return out;
}

let forearmGeo: Piece[] | null = null;
function forearmPieces(): Piece[] {
  if (forearmGeo) return forearmGeo;
  const m = handMaterials();
  const lathe = (pts: [number, number][], seg = 16) => {
    const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg);
    g.rotateX(Math.PI / 2); // lathe +Y -> +Z (toward the elbow)
    g.scale(1.14, 0.86, 1);
    return g;
  };
  forearmGeo = [
    // Glove cuff over the wrist
    pc(lathe([[0, -0.02], [0.018, -0.02], [0.0245, -0.012], [0.0265, 0.004], [0.0275, 0.022], [0.0305, 0.027], [0.0305, 0.036], [0.026, 0.04]]), m.cuff),
    // Rolled sleeve cuff with an accent stripe, then the sleeve
    pc(lathe([[0.027, 0.034], [0.034, 0.038], [0.0365, 0.047], [0.0365, 0.066], [0.033, 0.072]]), m.sleeve),
    pc(lathe([[0.0368, 0.055], [0.0372, 0.056], [0.0372, 0.0595], [0.0368, 0.0605]]), m.stripe),
    pc(lathe([[0.031, 0.068], [0.0355, 0.08], [0.04, 0.2], [0.046, 0.36], [0.0, 0.37]]), m.sleeve),
  ];
  return forearmGeo;
}

// ---------------------------------------------------------------------------
// Colliders: rounded boxes, used only at build time to solve grip poses.

export interface Collider {
  inv: THREE.Matrix4;
  half: THREE.Vector3;
  r: number;
}

/** Rounded box collider: centre, half extents, rotation, corner radius (all in the solve space). */
export function boxCollider(center: THREE.Vector3, half: THREE.Vector3, rot = new THREE.Euler(), r = 0.004): Collider {
  const mtx = new THREE.Matrix4().compose(center, new THREE.Quaternion().setFromEuler(rot), v3(1, 1, 1));
  return { inv: mtx.invert(), half, r: Math.min(r, half.x, half.y, half.z) };
}

/** Collider for a cylinder of radius r between a and b. */
export function rodCollider(a: THREE.Vector3, b: THREE.Vector3, r: number): Collider {
  const d = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.clone().normalize());
  const mtx = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, v3(1, 1, 1));
  return { inv: mtx.invert(), half: v3(r, d.length() / 2, r), r };
}

const sdP = new THREE.Vector3();
export function sdf(cols: Collider[], p: THREE.Vector3): number {
  let best = Infinity;
  for (const c of cols) {
    sdP.copy(p).applyMatrix4(c.inv);
    const qx = Math.abs(sdP.x) - (c.half.x - c.r);
    const qy = Math.abs(sdP.y) - (c.half.y - c.r);
    const qz = Math.abs(sdP.z) - (c.half.z - c.r);
    const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    const d = out + Math.min(Math.max(qx, qy, qz), 0) - c.r;
    if (d < best) best = d;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Hand rig

export interface HandPlace {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

/** Orientation from where the hand's X (across the knuckles, thumb side = -X for a right hand) and Y (back of the hand) point. */
export function handBasis(x: THREE.Vector3, y: THREE.Vector3): THREE.Quaternion {
  const X = x.clone().normalize();
  const Z = X.clone().cross(y).normalize();
  const Y = Z.clone().cross(X).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

const tv = new THREE.Vector3();
const tv2 = new THREE.Vector3();
const tm = new THREE.Matrix4();

export class HandRig {
  /** Place this at the wrist (parent space). */
  readonly root = new THREE.Group();
  readonly bones: THREE.Bone[];
  readonly mesh: THREE.SkinnedMesh;
  /** Cuff + sleeve; aimed at the elbow every frame by aimForearm(). */
  readonly forearm: THREE.Object3D;
  readonly pose = newPose();
  private rest: THREE.Quaternion[];

  constructor(readonly side: 1 | -1) {
    const { bones, rest } = makeBones(side);
    this.bones = bones;
    this.rest = rest;
    const { geo, mats: ms } = handGeometry(side);
    this.mesh = new THREE.SkinnedMesh(geo, ms);
    this.mesh.name = side > 0 ? 'right-hand' : 'left-hand';
    this.mesh.frustumCulled = false;
    this.mesh.add(bones[0]);
    this.root.add(this.mesh);
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    this.mesh.bind(skeleton);
    const outline = new THREE.SkinnedMesh(geo, getOutlineMaterial(true));
    outline.renderOrder = -1;
    outline.frustumCulled = false;
    outline.userData.isOutline = true;
    this.mesh.add(outline);
    outline.bind(skeleton, this.mesh.matrixWorld);

    this.forearm = new THREE.Object3D();
    this.forearm.position.set(0.0015 * side, -0.001, 0.004);
    const fm = buildPart(forearmPieces(), true, side > 0 ? 'right-forearm' : 'left-forearm');
    this.forearm.add(fm);
    this.root.add(this.forearm);
  }

  setPlace(p: HandPlace): void {
    this.root.position.copy(p.pos);
    this.root.quaternion.copy(p.quat);
  }

  /** Apply a pose (right-hand semantics; mirrored for the left hand). */
  setPose(p: HandPose): void {
    if (p !== this.pose) this.pose.set(p);
    const s = this.side;
    for (let i = 0; i < 15; i++) {
      const b = this.bones[i + 1];
      tmpE.set(-p[i * 3], p[i * 3 + 1] * s, p[i * 3 + 2] * s, 'YXZ');
      b.quaternion.copy(this.rest[i + 1]).multiply(tmpQ.setFromEuler(tmpE));
    }
  }

  /**
   * Aim the forearm from the wrist toward a shoulder point in world (viewmodel
   * camera) space. `follow` 0..1 is how much it points at the shoulder versus
   * straight out of the wrist; maxBend caps the wrist angle. Because the
   * shoulder stays put while the gun kicks, recoil bends the wrist.
   */
  aimForearm(shoulderWorld: THREE.Vector3, follow = 0.55, maxBend = 0.75): void {
    this.root.updateMatrixWorld(true);
    const local = tv.copy(shoulderWorld);
    this.root.worldToLocal(local);
    local.sub(this.forearm.position).normalize();
    const straight = tv2.set(0, 0, 1);
    const dir = straight.clone().lerp(local, follow).normalize();
    const ang = dir.angleTo(straight);
    if (ang > maxBend) dir.copy(straight).lerp(local, follow * (maxBend / ang)).normalize();
    // Keep the forearm's flat side under the back of the hand
    const up = v3(0, 1, 0);
    const x = up.clone().cross(dir).normalize();
    const y = dir.clone().cross(x).normalize();
    this.forearm.quaternion.setFromRotationMatrix(tm.makeBasis(x, y, dir));
  }

  // ---- build-time solvers (the rig must not be parented while solving) ----

  /** Place, pose and update matrices (build-time). */
  fk(place: HandPlace, pose: HandPose): void {
    this.setPlace(place);
    this.setPose(pose);
    this.root.updateMatrixWorld(true);
  }

  /** World point on bone b at local (x, y, z). */
  private at(b: number, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(x, y, z).applyMatrix4(this.bones[b].matrixWorld);
  }

  /** Smallest clearance (sdf minus radius) along finger f's segment j. */
  private clearance(f: number, j: number, cols: Collider[]): number {
    const b = boneOf(f, j);
    const len = specLen(f, j);
    const r = specRad(f, j);
    let best = Infinity;
    for (let k = 0; k <= 4; k++) {
      const z = -(len - (j === 2 ? r * 0.6 : 0)) * (k / 4);
      // Palm-side surface of the segment and its centre line
      best = Math.min(best, sdf(cols, this.at(b, 0, -r * 0.55, z, tv)) - r * 0.45, sdf(cols, this.at(b, 0, 0, z, tv)) - r);
    }
    return best;
  }

  /**
   * Curl the given fingers around the colliders: all joints flex together; once
   * a segment touches, the joints proximal to it stop and the rest keep curling.
   * `squeeze` lets the glove press in that many metres.
   */
  solveWrap(place: HandPlace, base: HandPose, fingers: number[], cols: Collider[], squeeze = 0.0008, max = [1.65, 1.85, 1.3]): HandPose {
    const pose = new Float32Array(base);
    const step = 0.02;
    const weight = [1, 1.15, 0.85];
    for (const f of fingers) {
      const frozen = [false, false, false];
      for (let it = 0; it < 200 && frozen.some((z) => !z); it++) {
        for (let j = 0; j < 3; j++) {
          if (frozen[j]) continue;
          const i = poseIdx(f, j);
          pose[i] = Math.min(max[j], pose[i] + step * weight[j]);
          if (pose[i] >= max[j]) frozen[j] = true;
        }
        this.fk(place, pose);
        for (let k = 0; k < 3; k++) {
          if (this.clearance(f, k, cols) >= -squeeze) continue;
          for (let j = 0; j <= k; j++) {
            if (frozen[j]) continue;
            pose[poseIdx(f, j)] -= step * weight[j];
            frozen[j] = true;
          }
        }
        // A distal joint frozen by contact can still be pushed in by a proximal one: walk back that joint.
        this.fk(place, pose);
        for (let k = 0; k < 3; k++) {
          let guard = 0;
          while (this.clearance(f, k, cols) < -squeeze * 2 && guard++ < 20) {
            pose[poseIdx(f, k)] -= step * 0.5;
            this.fk(place, pose);
          }
        }
      }
    }
    this.fk(place, pose);
    return pose;
  }

  /** Pad (palm side of the last segment) of finger f in world space. */
  pad(f: number, out = new THREE.Vector3()): THREE.Vector3 {
    const r = specRad(f, 2);
    return this.at(boneOf(f, 2), 0, -r * 0.85, -(specLen(f, 2) - r) * 0.55, out);
  }

  /**
   * Put finger f's pad on target without poking into the colliders
   * (coordinate descent over that finger's joints).
   */
  solveReach(place: HandPlace, base: HandPose, f: number, target: THREE.Vector3, cols: Collider[], dofs?: [number, number, number][]): HandPose {
    const pose = new Float32Array(base);
    const d: [number, number, number][] = dofs ?? (f === THUMB_F
      ? [[poseIdx(f, 0, 0), -0.6, 1.4], [poseIdx(f, 0, 1), -0.8, 0.8], [poseIdx(f, 0, 2), -0.8, 0.8], [poseIdx(f, 1, 0), -0.2, 1.0], [poseIdx(f, 2, 0), -0.3, 1.1]]
      : [[poseIdx(f, 0, 0), -0.3, 1.6], [poseIdx(f, 0, 1), -0.25, 0.25], [poseIdx(f, 1, 0), 0, 1.8], [poseIdx(f, 2, 0), 0, 1.2]]);
    const cost = () => {
      this.fk(place, pose);
      let c = this.pad(f, tv2).distanceTo(target);
      // The thumb metacarpal is the web of the hand: it wraps the backstrap, so only its outer segments must stay clear
      for (let j = f === THUMB_F ? 1 : 0; j < 3; j++) c += Math.max(0, -this.clearance(f, j, cols)) * 6;
      return c;
    };
    let best = cost();
    let step = 0.25;
    for (let it = 0; it < 300 && step > 0.002; it++) {
      let improved = false;
      for (const [i, lo, hi] of d) {
        for (const dir of [1, -1]) {
          const old = pose[i];
          pose[i] = Math.min(hi, Math.max(lo, old + dir * step));
          const c = cost();
          if (c < best - 1e-7) { best = c; improved = true; break; }
          pose[i] = old;
        }
      }
      if (!improved) step *= 0.6;
    }
    this.fk(place, pose);
    return pose;
  }

  /** Lowest clearance between the palm surface and the colliders. */
  palmClearance(cols: Collider[]): number {
    let best = Infinity;
    for (let xi = 0; xi < 5; xi++) {
      for (let zi = 0; zi < 5; zi++) {
        const x = (-0.028 + xi * 0.014) * this.side;
        const z = -0.075 + zi * 0.012;
        tv.set(x, -0.0125, z).applyMatrix4(this.bones[0].matrixWorld);
        best = Math.min(best, sdf(cols, tv));
      }
    }
    return best;
  }

  /** Slide the hand along its palm normal until the palm sits `gap` from the colliders. */
  seatPalm(place: HandPlace, cols: Collider[], gap = 0.0005, pose = OPEN_POSE): HandPlace {
    const n = v3(0, -1, 0).applyQuaternion(place.quat);
    const test = (d: number) => {
      this.fk({ pos: place.pos.clone().addScaledVector(n, d), quat: place.quat }, pose);
      return this.palmClearance(cols) - gap;
    };
    let lo = -0.04, hi = 0.04;
    if (test(lo) < 0) return place; // already buried; leave it to the caller
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (test(mid) > 0) lo = mid; else hi = mid;
    }
    return { pos: place.pos.clone().addScaledVector(n, lo), quat: place.quat.clone() };
  }
}
