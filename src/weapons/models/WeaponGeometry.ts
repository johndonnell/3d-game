/**
 * WeaponGeometry - geometry helpers for the first-person weapons.
 *
 * Conventions (gun-local space, metres): forward is -Z, up is +Y, right is +X.
 * Side profiles are drawn as 2D points (u = distance forward, v = height) and
 * extruded across the gun's width with a bevel, which gives real silhouettes.
 * Parts that never move relative to each other are merged into one mesh per
 * moving piece (with material groups), keeping draw calls low.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { addOutline } from './ViewModelMaterials';

export type P2 = [number, number];

/** Build a THREE.Shape from (u, v) points, optionally with holes. */
export function shapeFrom(points: P2[], holes: P2[][] = []): THREE.Shape {
  const s = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  return s;
}

/** Extrude a side profile across the X axis (width), centred, bevelled. */
export function profile(shape: THREE.Shape | P2[], width: number, bevel = 0.0015, curveSegments = 6): THREE.BufferGeometry {
  const s = Array.isArray(shape) ? shapeFrom(shape) : shape;
  const depth = Math.max(0.0005, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel * 0.5,
    bevelSegments: 2,
    curveSegments,
  });
  g.rotateY(Math.PI / 2); // shape u -> -Z, extrude axis -> +X
  g.translate(-depth / 2, 0, 0);
  return g;
}

/** Extrude a front cross-section (x, y) along -Z from z=0. */
export function sweepZ(shape: THREE.Shape | P2[], length: number, bevel = 0.001, curveSegments = 6): THREE.BufferGeometry {
  const s = Array.isArray(shape) ? shapeFrom(shape) : shape;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: length,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel * 0.5,
    bevelSegments: 1,
    curveSegments,
  });
  g.rotateY(Math.PI); // grow toward -Z (mirrors x; use symmetric sections)
  return g;
}

/** Cylinder along -Z starting at z=0. rFront at the far (-Z) end. */
export function cylZ(rBack: number, rFront: number, length: number, seg = 16): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rFront, rBack, length, seg);
  g.rotateX(-Math.PI / 2); // +Y -> -Z
  g.translate(0, 0, -length / 2);
  return g;
}

/** Lathe along -Z: points are (radius, distance forward). */
export function latheZ(points: P2[], seg = 16): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(points.map(([r, d]) => new THREE.Vector2(r, d)), seg);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Rounded box centred at origin. */
export function rbox(w: number, h: number, d: number, r = 0.002): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
}

/** Capsule from a to b (used for fingers / forearms). */
export function capsuleBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, rSeg = 8): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.0001, dir.length());
  const g = new THREE.CapsuleGeometry(r, len, 3, rSeg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** Tapered capsule-like limb (cone with rounded ends) from a (radius ra) to b (radius rb). */
export function limbBetween(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, seg = 10): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const pts: THREE.Vector2[] = [];
  const caps = 4;
  for (let i = 0; i <= caps; i++) {
    const t = (i / caps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(t) * ra, -Math.cos(t) * ra));
  }
  for (let i = 0; i <= caps; i++) {
    const t = (i / caps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(t) * rb, len + Math.sin(t) * rb));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

export interface Piece {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  pos?: [number, number, number];
  rot?: [number, number, number];
}

/** Piece helper: geometry + material + optional transform. */
export function pc(geo: THREE.BufferGeometry, mat: THREE.Material, pos?: [number, number, number], rot?: [number, number, number]): Piece {
  return { geo, mat, pos, rot };
}

function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('uv')) {
    out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  }
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') out.deleteAttribute(name);
  }
  out.clearGroups();
  return out;
}

/**
 * Merge pieces into a single mesh with one material group per distinct material.
 * Pass outline=false for glowing/transparent parts.
 */
export function buildPart(pieces: Piece[], outline = true, name = ''): THREE.Mesh {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const m4 = new THREE.Matrix4();
  for (const p of pieces) {
    const g = prep(p.geo);
    m4.compose(
      new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
      new THREE.Vector3(1, 1, 1)
    );
    g.applyMatrix4(m4);
    const list = byMat.get(p.mat) ?? [];
    list.push(g);
    byMat.set(p.mat, list);
  }
  const mats = [...byMat.keys()];
  const merged = mats.map((m) => mergeGeometries(byMat.get(m)!, false)!);
  const geo = merged.length === 1 ? merged[0] : mergeGeometries(merged, true)!;
  const mesh = new THREE.Mesh(geo, mats.length === 1 ? mats[0] : mats);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  if (outline) addOutline(mesh);
  return mesh;
}
