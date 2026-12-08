/**
 * LizardModel - builds the rigid-part lizard gunman (joints + part meshes).
 *
 * Joint frames: torso/neck/head joints have +Y up and +Z forward; limb joints
 * point their bone along -Y; tail joints point along -Z. The pistol frame is
 * +Z barrel, +Y up, origin at the grip centre, and is attached to the right hand.
 * Skinning (skinRigid) happens in LizardRig after this returns.
 */

import * as THREE from 'three';

export interface LizardPalette {
  skin: number; skinDark: number; belly: number;
  crest: number; crestTip: number;
  gear: number; gearLight: number; strap: number; metal: number;
  gunBody: number; gunDark: number;
  claw: number; tooth: number;
  glow: number; glowDim: number;
}

export const LIZARD_PALETTES: LizardPalette[] = [
  { // jade with violet crest
    skin: 0x2f9c80, skinDark: 0x1a5a5c, belly: 0xe4efc0, crest: 0x7a3fc8, crestTip: 0xff5fb0,
    gear: 0x252b47, gearLight: 0x3f4a74, strap: 0x4a3452, metal: 0xaab6d0,
    gunBody: 0xeef1f8, gunDark: 0x2a2e40, claw: 0x1c1828, tooth: 0xf4f0e0,
    glow: 0x3ef2ff, glowDim: 0xff4fb4,
  },
  { // cobalt with magenta crest
    skin: 0x3b72c0, skinDark: 0x223f7c, belly: 0xd6e6f4, crest: 0xd2449e, crestTip: 0xffb0dc,
    gear: 0x262337, gearLight: 0x4a3f66, strap: 0x3c3048, metal: 0xb0bad4,
    gunBody: 0xf2f0f6, gunDark: 0x2c2a3e, claw: 0x1c1828, tooth: 0xf4f0e0,
    glow: 0xff4fc8, glowDim: 0x3ee6ff,
  },
  { // violet with teal crest
    skin: 0x6f53b0, skinDark: 0x3d2c70, belly: 0xeadcf2, crest: 0x2bbfb2, crestTip: 0x9dfff0,
    gear: 0x1f2a3e, gearLight: 0x35506e, strap: 0x403646, metal: 0xa8bccc,
    gunBody: 0xecf2f6, gunDark: 0x263040, claw: 0x1c1828, tooth: 0xf4f0e0,
    glow: 0x3ef2ff, glowDim: 0xff5fae,
  },
];

/** Skeleton dimensions (metres). */
export const LIZARD_DIM = {
  hipsY: 1.08,
  thigh: 0.41, shin: 0.43, meta: 0.33,
  upperArm: 0.3, forearm: 0.28,
  hipX: 0.13, shoulderX: 0.215,
  tail: [0.2, 0.19, 0.18, 0.17, 0.16, 0.15],
  /** grip centre in hand-joint (wrist) space */
  gripOffset: new THREE.Vector3(0, 0.03, 0.06),
};

export interface LizardJoints {
  hips: THREE.Object3D; spine: THREE.Object3D; chest: THREE.Object3D;
  neck: THREE.Object3D; head: THREE.Object3D; jaw: THREE.Object3D;
  upperArmL: THREE.Object3D; forearmL: THREE.Object3D; handL: THREE.Object3D;
  upperArmR: THREE.Object3D; forearmR: THREE.Object3D; handR: THREE.Object3D;
  thighL: THREE.Object3D; shinL: THREE.Object3D; ankleL: THREE.Object3D; toesL: THREE.Object3D;
  thighR: THREE.Object3D; shinR: THREE.Object3D; ankleR: THREE.Object3D; toesR: THREE.Object3D;
  tail: THREE.Object3D[];
  gun: THREE.Object3D; muzzle: THREE.Object3D; flash: THREE.Object3D;
  frillL: THREE.Object3D; frillR: THREE.Object3D;
}

/**
 * Parts the rig drives directly by name. Everything animated here is a joint
 * Object3D (frills, jaw, muzzle flash), so no part mesh needs its own bone.
 */
export const LIZARD_ANIMATED: ReadonlySet<string> = new Set<string>();

// ---------- shared geometry ----------

let geo: Record<string, THREE.BufferGeometry> | null = null;

function lathe(profile: number[][], seg = 8): THREE.LatheGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

function getGeo(): Record<string, THREE.BufferGeometry> {
  if (geo) return geo;
  const g: Record<string, THREE.BufferGeometry> = {};
  g.sph = new THREE.SphereGeometry(1, 9, 6);
  g.sphLo = new THREE.SphereGeometry(1, 6, 4);
  g.sphTiny = new THREE.SphereGeometry(1, 5, 3);
  // Octagonal prism: reads as a bevelled box once scaled (gear, gun)
  g.oct = new THREE.CylinderGeometry(1, 1, 1, 6).rotateY(Math.PI / 6);
  g.octZ = new THREE.CylinderGeometry(1, 1, 1, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2);
  g.cylZ = new THREE.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2);
  // Wedge prism along Z (gun shroud nose)
  g.taperZ = new THREE.CylinderGeometry(0.6, 1, 1, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2);
  g.cone = new THREE.ConeGeometry(1, 1, 6);
  g.coneLo = new THREE.ConeGeometry(1, 1, 4);
  // Spike that leans back: tip toward -Z
  g.spike = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);

  // Limbs (bone along -Y from the joint)
  const T = LIZARD_DIM.thigh, S = LIZARD_DIM.shin, M = LIZARD_DIM.meta;
  g.thigh = lathe([[0, -T - 0.04], [0.06, -T - 0.025], [0.082, -T + 0.03], [0.105, -T + 0.14], [0.128, -0.17], [0.132, -0.06], [0.11, 0.03], [0, 0.08]]);
  g.shin = lathe([[0, -S - 0.02], [0.04, -S - 0.01], [0.046, -S + 0.07], [0.064, -0.22], [0.082, -0.09], [0.074, 0.0], [0, 0.045]], 7);
  g.meta = lathe([[0, -M - 0.02], [0.034, -M - 0.01], [0.036, -M + 0.1], [0.046, -0.06], [0.05, 0.0], [0, 0.04]], 6);
  g.upperArm = lathe([[0, -0.31], [0.046, -0.3], [0.054, -0.24], [0.072, -0.12], [0.074, -0.02], [0, 0.045]], 7);
  g.forearm = lathe([[0, -0.285], [0.034, -0.275], [0.04, -0.22], [0.058, -0.1], [0.054, -0.01], [0, 0.035]], 7);
  // Torso (along +Y)
  g.abdomen = lathe([[0, -0.08], [0.14, -0.05], [0.145, 0.06], [0.155, 0.16], [0.18, 0.26], [0, 0.32]], 9);
  g.neck = lathe([[0, -0.04], [0.09, -0.02], [0.08, 0.07], [0.068, 0.15], [0.062, 0.21], [0, 0.24]], 7);
  // Head pieces (along +Z)
  g.snout = lathe([[0, -0.02], [0.085, 0.0], [0.08, 0.08], [0.064, 0.16], [0.046, 0.215], [0.026, 0.245], [0, 0.255]], 9).rotateX(Math.PI / 2);
  g.jaw = lathe([[0, -0.01], [0.068, 0.0], [0.064, 0.09], [0.048, 0.17], [0.026, 0.215], [0, 0.225]], 7).rotateX(Math.PI / 2);
  // Tail segments along -Z, tapering continuously
  const tl = LIZARD_DIM.tail;
  const radii = [0.105, 0.085, 0.066, 0.05, 0.036, 0.024, 0.012];
  for (let i = 0; i < tl.length; i++) {
    const r0 = radii[i], r1 = radii[i + 1], L = tl[i];
    const p = [[0, -0.03], [r0, -0.01], [(r0 + r1) * 0.53, L * 0.5], [r1 * 1.05, L], [i === tl.length - 1 ? 0 : r1 * 0.7, L + 0.03]];
    if (i < tl.length - 1) p.push([0, L + 0.04]);
    g[`tail${i}`] = lathe(p, i < 3 ? 8 : 6).rotateX(-Math.PI / 2);
  }
  // Fingers curled around a vertical grip (arc around local Y)
  g.finger = new THREE.TorusGeometry(0.026, 0.012, 3, 5, Math.PI * 1.15).rotateX(Math.PI / 2);
  g.fingerL = new THREE.TorusGeometry(0.034, 0.012, 3, 5, Math.PI * 1.0).rotateX(Math.PI / 2);
  // Belt ring around the waist
  g.belt = new THREE.TorusGeometry(1, 0.17, 4, 12).rotateX(Math.PI / 2);
  // Trigger guard (half ring in the YZ plane)
  g.guard = new THREE.TorusGeometry(0.022, 0.005, 4, 6, Math.PI).rotateY(Math.PI / 2);
  // Strap: thin flattened bar
  g.strap = new THREE.CylinderGeometry(1, 1, 1, 6).rotateY(Math.PI / 6);
  geo = g;
  return g;
}

// ---------- materials (shell colour is baked to vertex colour) ----------

const solidMats = new Map<number, THREE.MeshStandardMaterial>();
const glowMats = new Map<string, THREE.MeshStandardMaterial>();

function solid(hex: number): THREE.MeshStandardMaterial {
  let m = solidMats.get(hex);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex }); solidMats.set(hex, m); }
  return m;
}

function glowMat(hex: number, intensity: number): THREE.MeshStandardMaterial {
  const key = `${hex}-${intensity}`;
  let m = glowMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: intensity, roughness: 0.4 });
    m.name = intensity >= 1 ? 'lizardGlowMat' : 'lizardGlowDimMat';
    glowMats.set(key, m);
  }
  return m;
}

function shiftHue(hex: number, amount: number, light = 0): number {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL((hsl.h + amount + 1) % 1, hsl.s, THREE.MathUtils.clamp(hsl.l + light, 0, 1)).getHex();
}

type V3 = [number, number, number];

/**
 * Scaled copies of the unit primitives, shared by every lizard. The scale is
 * baked into the geometry (not mesh.scale) so the ink hull, whose thickness
 * comes from the geometry's own size, is as thick as on real-size parts.
 */
const scaledGeo = new Map<string, THREE.BufferGeometry>();

function getScaled(g: Record<string, THREE.BufferGeometry>, key: string, sx: number, sy: number, sz: number): THREE.BufferGeometry {
  if (sx === 1 && sy === 1 && sz === 1) return g[key];
  const id = `${key}:${sx.toFixed(4)},${sy.toFixed(4)},${sz.toFixed(4)}`;
  let out = scaledGeo.get(id);
  if (!out) { out = g[key].clone().scale(sx, sy, sz); scaledGeo.set(id, out); }
  return out;
}

class PartBuilder {
  constructor(private g: Record<string, THREE.BufferGeometry>) {}
  add(parent: THREE.Object3D, key: string, mat: THREE.Material, p: V3, s: V3, r: V3 = [0, 0, 0], name?: string): THREE.Mesh {
    const m = new THREE.Mesh(getScaled(this.g, key, Math.abs(s[0]), Math.abs(s[1]), Math.abs(s[2])), mat);
    m.position.set(p[0], p[1], p[2]);
    m.rotation.set(r[0], r[1], r[2]);
    m.scale.set(Math.sign(s[0]) || 1, Math.sign(s[1]) || 1, Math.sign(s[2]) || 1);
    if (name) m.name = name;
    parent.add(m);
    return m;
  }
  /** Same part on both sides (x mirrored, mirror-imaged geometry). */
  pair(left: THREE.Object3D, right: THREE.Object3D | null, key: string, mat: THREE.Material, p: V3, s: V3, r: V3 = [0, 0, 0]): void {
    this.add(left, key, mat, p, s, r);
    this.add(right ?? left, key, mat, [-p[0], p[1], p[2]], [-s[0], s[1], s[2]], [r[0], -r[1], -r[2]]);
  }
}

function joint(name: string, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
  const j = new THREE.Object3D();
  j.name = name;
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}

export function buildLizard(group: THREE.Group, seed: number): LizardJoints {
  const base = LIZARD_PALETTES[Math.abs(Math.floor(seed)) % LIZARD_PALETTES.length];
  const hue = ((seed * 137.5) % 1 + 1) % 1 * 0.07 - 0.035;
  const P: LizardPalette = {
    ...base,
    skin: shiftHue(base.skin, hue), skinDark: shiftHue(base.skin, hue, -0.12),
    belly: shiftHue(base.belly, hue * 0.5), crest: shiftHue(base.crest, hue),
  };
  const g = getGeo();
  const b = new PartBuilder(g);
  const D = LIZARD_DIM;

  const skin = solid(P.skin), dark = solid(P.skinDark), belly = solid(P.belly);
  const crest = solid(P.crest), crestTip = solid(P.crestTip);
  const gear = solid(P.gear), gearL = solid(P.gearLight), strap = solid(P.strap), metal = solid(P.metal);
  const gunB = solid(P.gunBody), gunD = solid(P.gunDark), claw = solid(P.claw), tooth = solid(P.tooth);
  const glow = glowMat(P.glow, 2.4), dim = glowMat(P.glowDim, 0.85);

  // ===== skeleton =====
  const hips = joint('hips', group, 0, D.hipsY, 0);
  const spine = joint('spine', hips, 0, 0.07, 0);
  const chest = joint('chest', spine, 0, 0.26, 0.01);
  const neck = joint('neck', chest, 0, 0.2, 0.03);
  const head = joint('head', neck, 0, 0.19, 0.0);
  const jaw = joint('jaw', head, 0, 0.0, 0.03);
  const upperArmL = joint('upperArmL', chest, D.shoulderX, 0.13, -0.01);
  const forearmL = joint('forearmL', upperArmL, 0, -D.upperArm, 0);
  const handL = joint('handL', forearmL, 0, -D.forearm, 0);
  const upperArmR = joint('upperArmR', chest, -D.shoulderX, 0.13, -0.01);
  const forearmR = joint('forearmR', upperArmR, 0, -D.upperArm, 0);
  const handR = joint('handR', forearmR, 0, -D.forearm, 0);
  const thighL = joint('thighL', hips, D.hipX, -0.04, 0);
  const shinL = joint('shinL', thighL, 0, -D.thigh, 0);
  const ankleL = joint('ankleL', shinL, 0, -D.shin, 0);
  const toesL = joint('toesL', ankleL, 0, -D.meta, 0);
  const thighR = joint('thighR', hips, -D.hipX, -0.04, 0);
  const shinR = joint('shinR', thighR, 0, -D.thigh, 0);
  const ankleR = joint('ankleR', shinR, 0, -D.shin, 0);
  const toesR = joint('toesR', ankleR, 0, -D.meta, 0);
  const tail: THREE.Object3D[] = [];
  let tp: THREE.Object3D = hips;
  for (let i = 0; i < D.tail.length; i++) {
    tp = joint(`tail${i}`, tp, 0, i === 0 ? -0.03 : 0, i === 0 ? -0.1 : -D.tail[i - 1]);
    tail.push(tp);
  }
  const gun = joint('gun', handR, D.gripOffset.x, D.gripOffset.y, D.gripOffset.z);
  const muzzle = joint('muzzle', gun, 0, 0.088, 0.215);

  // ===== pelvis + belt =====
  b.add(hips, 'sph', skin, [0, 0.0, -0.01], [0.155, 0.13, 0.14]);
  b.add(hips, 'sphLo', belly, [0, -0.02, 0.07], [0.11, 0.1, 0.08]);
  b.add(hips, 'belt', gear, [0, 0.05, 0.0], [0.152, 0.22, 0.132]);
  b.add(hips, 'oct', metal, [0, 0.05, 0.135], [0.035, 0.04, 0.02], [Math.PI / 2, 0, 0]);
  b.add(hips, 'oct', gearL, [0.12, 0.03, 0.08], [0.038, 0.07, 0.03], [Math.PI / 2, 0.75, 0]); // pouch L
  b.add(hips, 'oct', gearL, [0.135, 0.03, -0.04], [0.036, 0.065, 0.03], [Math.PI / 2, 1.9, 0]);
  b.add(hips, 'oct', gearL, [-0.05, 0.03, -0.13], [0.04, 0.06, 0.03], [Math.PI / 2, 0.15, 0]); // back pouch
  b.add(hips, 'oct', dim, [-0.05, 0.035, -0.152], [0.022, 0.012, 0.004], [Math.PI / 2, 0.15, 0]);

  // ===== abdomen + chest =====
  b.add(spine, 'abdomen', skin, [0, 0, -0.01], [1, 1, 0.82]);
  for (let i = 0; i < 4; i++) {
    b.add(spine, 'sphLo', belly, [0, 0.02 + i * 0.065, 0.08 + i * 0.008], [0.1 - i * 0.004, 0.04, 0.05]);
  }
  b.add(spine, 'sphLo', dark, [0, 0.12, -0.09], [0.1, 0.16, 0.06]); // dorsal stripe
  b.add(chest, 'sph', skin, [0, 0.09, -0.005], [0.235, 0.18, 0.16]);
  b.pair(chest, null, 'sphLo', belly, [0.08, 0.09, 0.1], [0.095, 0.09, 0.06], [0, 0.35, 0]); // pecs
  b.add(chest, 'sphLo', dark, [0, 0.12, -0.11], [0.17, 0.16, 0.06]);
  // Trapezius hump into the neck
  b.add(chest, 'sphLo', skin, [0, 0.2, -0.03], [0.16, 0.075, 0.11]);
  // Tactical harness: shoulder straps, chest plate, back plate
  b.pair(chest, null, 'strap', strap, [0.09, 0.12, 0.145], [0.024, 0.27, 0.013], [-0.18, 0, -0.32]);
  b.pair(chest, null, 'strap', strap, [0.095, 0.14, -0.14], [0.024, 0.27, 0.013], [0.25, 0, -0.25]);
  b.pair(chest, null, 'strap', strap, [0.12, 0.25, 0.0], [0.026, 0.15, 0.013], [Math.PI / 2, 0, -0.35]);
  b.add(chest, 'oct', gear, [0, 0.06, 0.168], [0.08, 0.058, 0.03], [Math.PI / 2, 0, 0]);
  b.add(chest, 'oct', dim, [0, 0.06, 0.196], [0.045, 0.007, 0.007], [Math.PI / 2, 0, 0]);
  b.add(chest, 'oct', gear, [0, 0.12, -0.165], [0.1, 0.11, 0.03], [Math.PI / 2 - 0.2, 0, 0]);
  b.add(chest, 'oct', gearL, [0.06, -0.005, 0.165], [0.034, 0.052, 0.03], [Math.PI / 2, 0, 0]); // mag pouches
  b.add(chest, 'oct', gearL, [-0.06, -0.005, 0.165], [0.034, 0.052, 0.03], [Math.PI / 2, 0, 0]);
  // Dorsal spikes down the back
  for (let i = 0; i < 4; i++) {
    b.add(chest, 'spike', crest, [0, 0.28 - i * 0.07, -0.13 - i * 0.03], [0.012, 0.065 - i * 0.008, 0.032], [-1.25, 0, 0]);
  }
  for (let i = 0; i < 3; i++) {
    b.add(spine, 'spike', crest, [0, 0.2 - i * 0.08, -0.13], [0.011, 0.045, 0.026], [-1.4, 0, 0]);
  }

  // ===== neck + head =====
  b.add(neck, 'neck', skin, [0, 0, 0], [1, 1, 1.1]);
  b.add(neck, 'sphLo', belly, [0, 0.07, 0.05], [0.05, 0.09, 0.035]); // throat
  for (let i = 0; i < 3; i++) {
    b.add(neck, 'spike', crest, [0, 0.03 + i * 0.065, -0.06], [0.01, 0.05, 0.024], [-1.3, 0, 0]);
  }
  // Cranium + snout
  b.add(head, 'sph', skin, [0, 0.055, 0.01], [0.092, 0.08, 0.11]);
  b.add(head, 'snout', skin, [0, 0.035, 0.05], [1, 0.62, 1]);
  b.add(head, 'sphLo', dark, [0, 0.085, 0.05], [0.055, 0.035, 0.13]); // dorsal head plate
  // Brows: heavy, angled down toward the snout (angry read)
  b.pair(head, null, 'sphLo', dark, [0.055, 0.098, 0.105], [0.035, 0.018, 0.055], [0.35, 0.3, -0.4]);
  // Eyes + slit pupils
  b.pair(head, null, 'sphTiny', glow, [0.066, 0.072, 0.105], [0.022, 0.02, 0.026]);
  b.pair(head, null, 'sphTiny', claw, [0.084, 0.072, 0.109], [0.004, 0.016, 0.006], [0, 0.4, 0]);
  // Nostrils + cheek scutes
  b.pair(head, null, 'sphTiny', claw, [0.022, 0.058, 0.288], [0.008, 0.006, 0.008]);
  b.pair(head, null, 'sphLo', belly, [0.06, 0.012, 0.11], [0.03, 0.022, 0.08], [0, 0.12, 0]);
  // Teeth along the upper jaw
  for (let i = 0; i < 4; i++) {
    b.pair(head, null, 'coneLo', tooth, [0.05 - i * 0.008, 0.0, 0.13 + i * 0.03], [0.007, 0.022, 0.007], [Math.PI, 0, 0]);
  }
  // Lower jaw
  b.add(jaw, 'jaw', skin, [0, -0.006, 0.02], [0.95, 0.42, 0.98]);
  b.add(jaw, 'sphLo', belly, [0, -0.02, 0.06], [0.05, 0.02, 0.1]);
  // Crest: swept-back spines from the brow to the nape (purple, pink tips)
  const crestSpikes: [number, number, number, number][] = [
    // z, y, length, lean
    [0.12, 0.11, 0.07, -1.05], [0.06, 0.125, 0.11, -1.0], [-0.005, 0.12, 0.13, -1.1], [-0.07, 0.095, 0.11, -1.3],
  ];
  for (const [z, y, len, lean] of crestSpikes) {
    b.add(head, 'spike', crest, [0, y, z], [0.012, len, 0.045], [lean, 0, 0]);
    b.add(head, 'spike', crestTip, [0, y + Math.cos(lean) * len * 0.75, z + Math.sin(lean) * len * 0.75], [0.007, len * 0.28, 0.018], [lean, 0, 0]);
  }
  // Frills: fan behind the jaw with spines (named so the rig can flare them)
  for (const side of [1, -1]) {
    const frill = new THREE.Object3D();
    frill.name = side > 0 ? 'frillL' : 'frillR';
    frill.position.set(side * 0.075, 0.03, -0.035);
    frill.rotation.set(0, side * -0.55, 0);
    head.add(frill);
    // Membrane (dim glow edge sits behind it)
    b.add(frill, 'sphLo', crest, [side * 0.0, 0.01, -0.05], [0.012, 0.09, 0.075]);
    b.add(frill, 'sphLo', dim, [side * -0.003, 0.01, -0.06], [0.006, 0.095, 0.075]);
    for (let i = 0; i < 4; i++) {
      const a = -0.6 + i * 0.55;
      b.add(frill, 'spike', crestTip, [side * 0.006, 0.01, -0.01], [0.007, 0.14, 0.012], [a - Math.PI / 2 - 0.25, 0, 0]);
    }
  }

  // ===== arms =====
  for (const side of [1, -1]) {
    const ua = side > 0 ? upperArmL : upperArmR;
    const fa = side > 0 ? forearmL : forearmR;
    b.add(ua, 'upperArm', skin, [0, 0, 0], [1, 1, 1]);
    b.add(ua, 'sph', skin, [side * 0.01, -0.01, 0], [0.09, 0.09, 0.088]); // deltoid
    b.add(ua, 'spike', crest, [side * 0.03, -0.12, -0.04], [0.008, 0.04, 0.02], [-2.2, 0, side * 0.3]);
    b.add(fa, 'forearm', skin, [0, 0, 0], [1, 1, 1]);
    b.add(fa, 'oct', gear, [0, -0.15, 0], [0.047, 0.11, 0.047]); // bracer
    b.add(fa, 'oct', gearL, [0, -0.15, 0.0], [0.05, 0.03, 0.05]);
    b.add(fa, 'spike', crest, [0, -0.01, -0.035], [0.008, 0.045, 0.02], [-2.3, 0, 0]); // elbow spur
  }
  // Shoulder pad (left, faces the player in the bladed stance)
  b.add(upperArmL, 'sph', gear, [0.025, 0.0, 0], [0.095, 0.07, 0.095], [0, 0, -0.35]);
  b.add(upperArmL, 'sphLo', gearL, [0.035, -0.04, 0], [0.098, 0.03, 0.098], [0, 0, -0.35]);
  b.add(upperArmL, 'oct', dim, [0.1, -0.01, 0.0], [0.005, 0.03, 0.006], [0, 0, -0.35]);
  b.add(upperArmR, 'sphLo', strap, [-0.01, -0.06, 0], [0.068, 0.02, 0.068]); // arm band

  // Hands (frame = gun frame: +Z forward, +Y up; wrist at origin)
  // Right: palm behind/right of the grip, fingers wrapping the front, thumb over the left side
  const gx = D.gripOffset.x, gy = D.gripOffset.y, gz = D.gripOffset.z;
  b.add(handR, 'sph', skin, [gx - 0.012, gy - 0.005, gz - 0.035], [0.034, 0.05, 0.042], [0.25, 0, 0]);
  for (let i = 0; i < 3; i++) {
    b.add(handR, 'finger', skin, [gx, gy + 0.015 - i * 0.026, gz - 0.002], [1, 1, 1], [0.25, Math.PI * 0.9, 0]);
    b.add(handR, 'coneLo', claw, [gx + 0.03, gy + 0.013 - i * 0.026, gz + 0.01], [0.006, 0.02, 0.006], [0, 0, -1.6]);
  }
  b.add(handR, 'sphLo', skin, [gx + 0.028, gy + 0.03, gz - 0.008], [0.013, 0.013, 0.04], [-0.2, 0.25, 0]); // thumb
  // Left: support hand cupping the right fist from the left/below
  b.add(handL, 'sph', skin, [0.0, 0.0, 0.0], [0.034, 0.042, 0.048]);
  for (let i = 0; i < 3; i++) {
    b.add(handL, 'fingerL', skin, [-0.03, 0.012 - i * 0.022, 0.012], [1, 1, 1], [0, -0.3, 0]);
    b.add(handL, 'coneLo', claw, [-0.062, 0.012 - i * 0.022, 0.0], [0.006, 0.02, 0.006], [0, 0, 1.6]);
  }
  b.add(handL, 'sphLo', skin, [-0.02, 0.035, 0.03], [0.012, 0.012, 0.035], [-0.1, -0.5, 0]); // thumb

  // ===== pistol (gun frame, grip centre at origin) =====
  b.add(gun, 'oct', gunD, [0, -0.005, -0.008], [0.016, 0.115, 0.026], [0.28, 0, 0]); // grip
  b.add(gun, 'oct', gunD, [0, -0.064, -0.025], [0.018, 0.012, 0.03], [0.28, 0, 0]); // mag base
  b.add(gun, 'octZ', gunD, [0, 0.055, 0.06], [0.02, 0.022, 0.17]); // frame
  b.add(gun, 'octZ', gunB, [0, 0.087, 0.065], [0.024, 0.032, 0.23]); // slide
  b.add(gun, 'taperZ', gunB, [0, 0.083, 0.195], [0.02, 0.024, 0.05]); // nose
  b.add(gun, 'octZ', gunD, [0, 0.106, 0.04], [0.012, 0.006, 0.14]); // top rib
  b.add(gun, 'cylZ', gunD, [0, 0.086, 0.218], [0.011, 0.011, 0.012]); // muzzle ring
  b.add(gun, 'octZ', glow, [0.025, 0.08, 0.07], [0.004, 0.009, 0.12]); // energy cell L
  b.add(gun, 'octZ', glow, [-0.025, 0.08, 0.07], [0.004, 0.009, 0.12]); // energy cell R
  b.add(gun, 'oct', glow, [0, 0.114, 0.175], [0.004, 0.012, 0.004]); // front sight
  b.pair(gun, null, 'oct', glow, [0.008, 0.114, -0.035], [0.003, 0.01, 0.004]); // rear sights
  b.add(gun, 'guard', gunD, [0, 0.03, 0.03], [1, 1, 1]);
  b.add(gun, 'oct', gunD, [0, 0.03, 0.025], [0.003, 0.02, 0.006], [0.3, 0, 0]); // trigger
  b.add(gun, 'octZ', gunD, [0, 0.04, 0.12], [0.014, 0.008, 0.06]); // rail
  // Muzzle flash: two crossed glowing cones, scaled to 0 when idle
  const flash = joint('muzzleFlash', muzzle, 0, 0, 0);
  b.add(flash, 'cone', glow, [0, 0, 0.05], [0.035, 0.1, 0.035], [Math.PI / 2, 0, 0]);
  b.add(flash, 'cone', glow, [0, 0, 0.03], [0.06, 0.05, 0.06], [Math.PI / 2, 0, 0]);
  b.add(flash, 'sphTiny', glow, [0, 0, 0.005], [0.03, 0.03, 0.012]);

  // ===== legs =====
  for (const side of [1, -1]) {
    const th = side > 0 ? thighL : thighR;
    const sh = side > 0 ? shinL : shinR;
    const an = side > 0 ? ankleL : ankleR;
    const to = side > 0 ? toesL : toesR;
    b.add(th, 'thigh', skin, [0, 0, 0], [1, 1, 1.08]);
    b.add(th, 'sphLo', dark, [side * 0.03, -0.12, -0.04], [0.06, 0.14, 0.06]); // outer stripe
    b.add(th, "sphLo", gear, [0, -LIZARD_DIM.thigh + 0.01, 0.07], [0.062, 0.07, 0.028], [-0.3, 0, 0]); // knee pad
    b.add(th, "oct", gearL, [0, -LIZARD_DIM.thigh + 0.04, 0.093], [0.03, 0.006, 0.012], [Math.PI / 2 - 0.3, 0, 0]);
    b.add(sh, 'shin', skin, [0, 0, 0], [1, 1, 1.05]);
    b.add(sh, 'spike', crest, [0, -0.08, -0.05], [0.009, 0.05, 0.02], [-2.4, 0, 0]);
    b.add(an, 'meta', skin, [0, 0, 0], [1, 1, 1]);
    b.add(an, 'sphLo', dark, [0, 0.0, -0.012], [0.05, 0.05, 0.055]); // heel
    // Foot (frame: +Z forward along the ground, origin at the ball)
    b.add(to, 'sphLo', dark, [0, 0.0, 0.0], [0.05, 0.03, 0.055]);
    for (let i = -1; i <= 1; i++) {
      const yaw = i * 0.38;
      const len = i === 0 ? 0.15 : 0.115;
      b.add(to, 'sphLo', skin, [Math.sin(yaw) * len * 0.5, -0.008, 0.02 + Math.cos(yaw) * len * 0.5], [0.022, 0.02, len * 0.55], [0, yaw, 0]);
      b.add(to, 'coneLo', claw, [Math.sin(yaw) * (len + 0.02), -0.012, 0.02 + Math.cos(yaw) * (len + 0.02)], [0.011, 0.04, 0.011], [Math.PI / 2 + 0.25, 0, -yaw]);
    }
    b.add(to, 'coneLo', claw, [side * 0.035, 0.0, -0.04], [0.009, 0.03, 0.009], [-Math.PI / 2 - 0.4, 0, 0]); // dewclaw
  }
  // Right thigh holster strap
  b.add(thighR, 'oct', strap, [0, -0.2, 0], [0.098, 0.025, 0.098]);

  // ===== tail =====
  for (let i = 0; i < tail.length; i++) {
    b.add(tail[i], `tail${i}`, i % 2 ? skin : skin, [0, 0, 0], [1, 1, 1]);
    if (i < 5) {
      const r = 0.1 - i * 0.017;
      b.add(tail[i], 'spike', i < 3 ? crest : crestTip, [0, r * 0.92, -D.tail[i] * 0.45], [0.009, 0.055 - i * 0.008, 0.025], [-1.25, 0, 0]);
    }
    if (i < 3) b.add(tail[i], 'sphLo', dark, [0, 0.055 - i * 0.012, -D.tail[i] * 0.5], [0.05 - i * 0.01, 0.04 - i * 0.008, D.tail[i] * 0.5]);
  }

  return {
    hips, spine, chest, neck, head, jaw,
    upperArmL, forearmL, handL, upperArmR, forearmR, handR,
    thighL, shinL, ankleL, toesL, thighR, shinR, ankleR, toesR,
    tail, gun, muzzle, flash,
    frillL: head.getObjectByName('frillL')!, frillR: head.getObjectByName('frillR')!,
  };
}
