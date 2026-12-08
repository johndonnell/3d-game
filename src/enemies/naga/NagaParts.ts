/**
 * NagaParts - shared (module-cached) geometries, palettes and materials for the naga.
 *
 * Every geometry is built at its real size (no mesh scale) so the baked ink
 * outline keeps an even thickness. Geometries are shared by every naga.
 */

import * as THREE from 'three';

const geoCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    g.computeBoundingSphere();
    geoCache.set(key, g);
  }
  return g;
}

const k = (n: number) => n.toFixed(4);

/** Ellipsoid with radii rx, ry, rz. */
export function ell(rx: number, ry: number, rz: number, ws = 10, hs = 7): THREE.BufferGeometry {
  return cached(`ell:${k(rx)}:${k(ry)}:${k(rz)}:${ws}:${hs}`, () => {
    const g = new THREE.SphereGeometry(1, ws, hs);
    g.scale(rx, ry, rz);
    return g;
  });
}

/** Lower half of an ellipsoid (belly scute band). Flat top is hidden inside the body. */
export function ellBottom(rx: number, ry: number, rz: number, ws = 10, hs = 3): THREE.BufferGeometry {
  return cached(`ellb:${k(rx)}:${k(ry)}:${k(rz)}:${ws}:${hs}`, () => {
    const g = new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    g.scale(rx, ry, rz);
    return g;
  });
}

/** Chamfered box (octagonal prism) along Z: width w (x), height h (y), length len (z). */
export function prism(w: number, h: number, len: number): THREE.BufferGeometry {
  return cached(`prism:${k(w)}:${k(h)}:${k(len)}`, () => {
    const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    g.rotateY(Math.PI / 8);
    g.rotateX(Math.PI / 2);
    const f = 1 / Math.cos(Math.PI / 8);
    g.scale(w * f, h * f, len);
    return g;
  });
}

/** Cylinder along Z (rFront at +Z). */
export function cylZ(rBack: number, rFront: number, len: number, seg = 8): THREE.BufferGeometry {
  return cached(`cylz:${k(rBack)}:${k(rFront)}:${k(len)}:${seg}`, () => {
    const g = new THREE.CylinderGeometry(rFront, rBack, len, seg);
    g.rotateX(Math.PI / 2);
    return g;
  });
}

/** Cylinder along Y. */
export function cylY(rBottom: number, rTop: number, len: number, seg = 8): THREE.BufferGeometry {
  return cached(`cyly:${k(rBottom)}:${k(rTop)}:${k(len)}:${seg}`, () => new THREE.CylinderGeometry(rTop, rBottom, len, seg));
}

/** Cone pointing +Y, base at y = -h/2. */
export function cone(r: number, h: number, seg = 6): THREE.BufferGeometry {
  return cached(`cone:${k(r)}:${k(h)}:${seg}`, () => new THREE.ConeGeometry(r, h, seg));
}

/** Capsule along Y. */
export function capsule(r: number, len: number, capSeg = 3, radSeg = 8): THREE.BufferGeometry {
  return cached(`cap:${k(r)}:${k(len)}:${capSeg}:${radSeg}`, () => new THREE.CapsuleGeometry(r, len, capSeg, radSeg));
}

/** Torus lying flat (in XZ). */
export function ring(r: number, tube: number, radSeg = 5, tubSeg = 14): THREE.BufferGeometry {
  return cached(`ring:${k(r)}:${k(tube)}:${radSeg}:${tubSeg}`, () => {
    const g = new THREE.TorusGeometry(r, tube, radSeg, tubSeg);
    g.rotateX(Math.PI / 2);
    return g;
  });
}

// ---------------------------------------------------------------- palette

export interface NagaPalette {
  scale: number;
  scaleDark: number;
  belly: number;
  armor: number;
  trim: number;
  gun: number;
  gunTrim: number;
  glow: number;
  glowDim: number;
}

export const NAGA_PALETTES: NagaPalette[] = [
  // indigo scales, pink neon
  { scale: 0x3d44a8, scaleDark: 0x252a70, belly: 0xcbbcec, armor: 0x262940, trim: 0x7766d8, gun: 0x2a2d3e, gunTrim: 0x8d93b0, glow: 0xff3cac, glowDim: 0x3ee8ff },
  // teal scales, cyan neon
  { scale: 0x1f7484, scaleDark: 0x124855, belly: 0xc9eedf, armor: 0x222a3c, trim: 0x4fa6bd, gun: 0x272c3a, gunTrim: 0x8aa0b0, glow: 0x3ef4ff, glowDim: 0xff4fb8 },
  // violet scales, mint neon
  { scale: 0x6e31a0, scaleDark: 0x431f6a, belly: 0xe9c6e2, armor: 0x2a2038, trim: 0xa66ad0, gun: 0x2d2a3c, gunTrim: 0x9a90b4, glow: 0x7dffd8, glowDim: 0xff5ec8 },
];

export type NagaMatKind =
  | 'scale' | 'scaleDark' | 'belly' | 'armor' | 'trim' | 'gun' | 'gunTrim' | 'fang' | 'claw'
  | 'glow' | 'glowDim';

const matCache = new Map<string, THREE.MeshStandardMaterial>();

function shiftHue(color: number, amount: number): number {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL((hsl.h + amount + 1) % 1, hsl.s, hsl.l).getHex();
}

/** Materials are shared between nagas with the same palette and hue shift. */
export function nagaMat(kind: NagaMatKind, pal: NagaPalette, hue: number): THREE.MeshStandardMaterial {
  const key = `${kind}:${pal.scale}:${hue.toFixed(3)}`;
  let m = matCache.get(key);
  if (m) return m;
  let color = 0xffffff;
  let emissive = 0x000000;
  let emissiveIntensity = 0;
  switch (kind) {
    case 'scale': color = shiftHue(pal.scale, hue); break;
    case 'scaleDark': color = shiftHue(pal.scaleDark, hue); break;
    case 'belly': color = shiftHue(pal.belly, hue * 0.5); break;
    case 'armor': color = pal.armor; break;
    case 'trim': color = shiftHue(pal.trim, hue); break;
    case 'gun': color = pal.gun; break;
    case 'gunTrim': color = pal.gunTrim; break;
    case 'fang': color = 0xf2eef8; break;
    case 'claw': color = 0x1b1626; break;
    case 'glow': color = pal.glow; emissive = pal.glow; emissiveIntensity = 2.6; break;
    case 'glowDim': color = pal.glowDim; emissive = pal.glowDim; emissiveIntensity = 0.85; break;
  }
  m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity, roughness: 0.7, metalness: 0.2 });
  m.name = `naga-${kind}`;
  matCache.set(key, m);
  return m;
}
