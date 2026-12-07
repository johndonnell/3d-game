/**
 * MachineGunModel - AR-77 carbine viewmodel.
 *
 * Palette: tan (FDE) handguard + stock, mid gunmetal receivers, black polymer
 * grip/magazine/rail, orange accents, red-dot optic.
 * Moving parts: bolt carrier, charging handle, dust cover, trigger, magazine.
 */

import * as THREE from 'three';
import { buildPart, pc, profile, rbox, cylZ, latheZ, sweepZ, P2, Piece } from './WeaponGeometry';
import { createVMMaterial } from './ViewModelMaterials';
import { getMetalTexture, getPolymerTexture, getStippleTexture, getDecalTexture } from './WeaponTextures';
import { buildHand } from './Hands';
import { GunRig, markRest } from './GunRig';

let M: Record<string, THREE.Material> | null = null;
function mats(): Record<string, THREE.Material> {
  if (M) return M;
  M = {
    metal: createVMMaterial({ color: 0x6c7480, map: getMetalTexture(), spec: 0.4, shine: 60, rim: 0.22 }),
    bright: createVMMaterial({ color: 0xc3cad3, map: getMetalTexture(), spec: 0.6, shine: 70, rim: 0.2 }),
    dark: createVMMaterial({ color: 0x2c2f35, map: getMetalTexture(), spec: 0.25, shine: 50, rim: 0.18 }),
    tan: createVMMaterial({ color: 0xc2a477, map: getPolymerTexture(), spec: 0.08, shine: 30, rim: 0.16 }),
    poly: createVMMaterial({ color: 0x33363d, map: getPolymerTexture(), spec: 0.08, shine: 24, rim: 0.2 }),
    grip: createVMMaterial({ color: 0x383b42, map: getStippleTexture(), spec: 0.03, rim: 0.18 }),
    accent: createVMMaterial({ color: 0xff6a24, emissive: 0xff4a10, emissiveIntensity: 0.25, rim: 0.2 }),
    brass: createVMMaterial({ color: 0xe0b04a, spec: 0.6, shine: 50, rim: 0.2 }),
    dot: createVMMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 4 }),
    lens: createVMMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.35, spec: 0.9, shine: 30 }),
    bore: createVMMaterial({ color: 0x0b0b0d }),
    decal: createVMMaterial({ color: 0xffffff, map: getDecalTexture(['AR-77', 'CAL 5.56  SAFE / AUTO'], '#e9edf2', '#ff6a24'), transparent: true }),
  };
  return M;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BORE_Y = 0.018;

function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export class MachineGunModel {
  static build(): GunRig {
    const m = mats();
    const root = new THREE.Group();
    root.name = 'machinegun';

    // ---- Receivers, grip, rail, handguard, barrel, stock (static) ----
    const lowerOuter: P2[] = [
      [-0.075, 0.0], [0.135, 0.0], [0.135, -0.01], [0.11, -0.018], [0.107, -0.062], [0.044, -0.062], [0.042, -0.03],
      [0.038, -0.034], [0.034, -0.044], [0.004, -0.044], [-0.002, -0.032], [-0.034, -0.026], [-0.075, -0.012],
    ];
    const lowerShape = new THREE.Shape(lowerOuter.map(([u, v]) => new THREE.Vector2(u, v)));
    lowerShape.holes.push(new THREE.Path(([[0.003, -0.012], [0.037, -0.012], [0.033, -0.038], [0.006, -0.038]] as P2[]).map(([u, v]) => new THREE.Vector2(u, v))));
    const upper: P2[] = [[-0.075, 0.0], [0.135, 0.0], [0.135, 0.036], [-0.068, 0.036], [-0.075, 0.03]];
    const gripP: P2[] = [[0.0, -0.022], [-0.005, -0.05], [-0.013, -0.098], [-0.018, -0.11], [-0.05, -0.11], [-0.053, -0.102], [-0.038, -0.03], [-0.033, -0.02]];

    const body: Piece[] = [
      pc(profile(lowerShape, 0.03, 0.002), m.metal),
      pc(profile(upper, 0.034, 0.0025), m.metal),
      pc(profile(gripP, 0.031, 0.003), m.grip),
      // Ejection port recess + forward assist (right)
      pc(rbox(0.004, 0.016, 0.05, 0.0015), m.dark, [0.0158, 0.02, -0.05]),
      pc(cylZ(0.006, 0.006, 0.03, 12), m.dark, [0.014, 0.026, 0.058]),
      // Selector (left) with orange tip
      pc(cylZ(0.004, 0.004, 0.004, 10), m.dark, [-0.016, -0.006, -0.0], [0, Math.PI / 2, 0]),
      pc(rbox(0.003, 0.004, 0.012, 0.001), m.accent, [-0.0175, -0.006, 0.004]),
      // Mag release (right)
      pc(rbox(0.004, 0.008, 0.008, 0.0015), m.dark, [0.016, -0.01, -0.05]),
      // Buffer tube + stock
      pc(cylZ(0.013, 0.013, 0.17, 14), m.dark, [0, 0.016, 0.245]),
      pc(profile([[-0.13, 0.034], [-0.15, 0.04], [-0.27, 0.036], [-0.275, -0.06], [-0.262, -0.064], [-0.2, -0.02], [-0.13, -0.004]], 0.036, 0.004), m.tan),
      pc(rbox(0.038, 0.1, 0.012, 0.004), m.poly, [0, -0.012, 0.276]),
      // Picatinny rail along the top
      pc(rbox(0.022, 0.006, 0.47, 0.001), m.dark, [0, 0.039, -0.162]),
      ...Array.from({ length: 30 }, (_, i) => pc(rbox(0.0235, 0.004, 0.0045, 0.0008), m.dark, [0, 0.0435, 0.066 - i * 0.0155])),
      // Handguard: rounded tube with M-LOK slots and an orange end ring
      pc(sweepZ(roundedRect(0.046, 0.046, 0.012), 0.27, 0.002), m.tan, [0, BORE_Y, -0.135]),
      ...[0, 1, 2, 3].flatMap((i) => [
        pc(rbox(0.048, 0.007, 0.024, 0.002), m.poly, [0, BORE_Y + 0.006, -0.17 - i * 0.055]),
        pc(rbox(0.007, 0.048, 0.024, 0.002), m.poly, [0, BORE_Y - 0.004, -0.17 - i * 0.055]),
      ]),
      pc(cylZ(0.0245, 0.0245, 0.006, 20), m.accent, [0, BORE_Y, -0.399]),
      // Barrel, gas block, flash hider
      pc(cylZ(0.0075, 0.0075, 0.12, 14), m.dark, [0, BORE_Y, -0.4]),
      pc(rbox(0.02, 0.022, 0.016, 0.003), m.dark, [0, BORE_Y + 0.002, -0.43]),
      pc(latheZ([[0.0, 0.0], [0.0085, 0.0], [0.011, 0.004], [0.011, 0.034], [0.0095, 0.04], [0.0, 0.04]], 6), m.dark, [0, BORE_Y, -0.52]),
      // Red-dot optic: tube housing + mount
      pc(rbox(0.016, 0.01, 0.026, 0.002), m.dark, [0, 0.049, -0.047]),
    ];
    const optic = new THREE.Shape();
    optic.absarc(0, 0, 0.0125, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.0098, 0, Math.PI * 2, true);
    optic.holes.push(hole);
    body.push(pc(sweepZ(optic, 0.034, 0.0012, 16), m.poly, [0, 0.0645, -0.03]));
    body.push(pc(rbox(0.005, 0.006, 0.01, 0.0015), m.poly, [0.0145, 0.0645, -0.047]));
    const bodyMesh = buildPart(body, true, 'body');
    root.add(bodyMesh);
    root.add(buildPart([
      pc(cylZ(0.0098, 0.0098, 0.001, 20), m.lens, [0, 0.0645, -0.062]),
      pc(new THREE.SphereGeometry(0.001, 8, 6), m.dot, [0, 0.0645, -0.0615]),
      pc(cylZ(0.0042, 0.0042, 0.002, 10), m.bore, [0, BORE_Y, -0.5605]),
    ], false, 'optic-glass'));
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.0175), m.decal);
    decal.position.set(-0.0154, -0.014, 0.03);
    decal.rotation.y = -Math.PI / 2;
    root.add(decal);

    // ---- Bolt carrier (cycles in the ejection port) ----
    const bolt = buildPart([pc(rbox(0.003, 0.012, 0.045, 0.001), m.bright, [0.0172, 0.02, -0.05])], false, 'bolt');
    root.add(bolt);
    markRest(bolt);

    // ---- Dust cover (hinged at the bottom of the port) ----
    const dustCover = new THREE.Group();
    dustCover.position.set(0.0176, 0.012, -0.05);
    dustCover.add(buildPart([pc(rbox(0.0016, 0.017, 0.054, 0.0006), m.metal, [0.0, 0.0085, 0])], false, 'dustcover'));
    root.add(dustCover);
    markRest(dustCover);

    // ---- Charging handle (rack part) ----
    const charge = buildPart([
      pc(rbox(0.01, 0.006, 0.03, 0.0015), m.dark, [0, 0.034, 0.068]),
      pc(rbox(0.03, 0.007, 0.008, 0.002), m.dark, [0, 0.034, 0.084]),
    ], true, 'charging-handle');
    root.add(charge);
    markRest(charge);

    // ---- Trigger ----
    const trigger = buildPart([pc(profile([[0.003, 0.002], [-0.003, 0.002], [-0.005, -0.01], [-0.002, -0.02], [0.003, -0.021], [0.002, -0.01]], 0.006, 0.0012), m.bright)], false, 'trigger');
    trigger.position.set(0, -0.008, -0.022);
    root.add(trigger);
    markRest(trigger);

    // ---- Magazine (curved, pivot at the mag well) ----
    const mag = new THREE.Group();
    mag.name = 'magazine';
    const magShape: P2[] = [[0.105, -0.01], [0.104, -0.06], [0.112, -0.11], [0.125, -0.162], [0.122, -0.172], [0.08, -0.178], [0.068, -0.166], [0.058, -0.11], [0.047, -0.06], [0.046, -0.01]];
    mag.position.set(0, -0.06, -0.075);
    const magBody = buildPart([
      pc(profile(magShape, 0.022, 0.002), m.poly),
      pc(profile([[0.124, -0.168], [0.078, -0.174], [0.078, -0.184], [0.126, -0.178]], 0.026, 0.002), m.dark),
      ...[0, 1, 2].map((i) => pc(rbox(0.0235, 0.004, 0.04, 0.0012), m.dark, [0, -0.08 - i * 0.025, -(0.065 + i * 0.006)])),
      pc(cylZ(0.0045, 0.0028, 0.024, 10), m.brass, [0, -0.008, -0.058]),
    ], true, 'mag');
    magBody.position.set(0, 0.06, 0.075);
    mag.add(magBody);
    root.add(mag);
    markRest(mag);

    // ---- Hands ----
    const rf = new THREE.Object3D();
    rf.position.set(0, -0.004, 0.024);
    rf.rotation.x = -0.24;
    rf.updateMatrix();
    const rInv = rf.matrix.clone().invert();
    const right = buildHand({
      side: 1, gripR: 0.0165, gripD: 0.02,
      fingerYs: [-0.04, -0.059, -0.078], trigger: v3(0, -0.028, -0.022).applyMatrix4(rInv), thumbY: -0.01,
      wrist: v3(0.03, -0.08, 0.03), elbow: v3(0.12, -0.26, 0.36),
    });
    right.position.copy(rf.position);
    right.rotation.copy(rf.rotation);
    root.add(right);

    const lf = new THREE.Object3D();
    lf.position.set(0, BORE_Y, -0.215);
    lf.rotation.set(-Math.PI / 2, 0, -0.35);
    lf.updateMatrix();
    const lInv = lf.matrix.clone().invert();
    const leftHand = new THREE.Group();
    leftHand.add(buildHand({
      side: -1, gripR: 0.025, gripD: 0.025,
      fingerYs: [0.0, 0.019, 0.038, 0.057], thumbY: 0.012,
      wrist: v3(-0.05, -0.045, -0.17).applyMatrix4(lInv), elbow: v3(-0.2, -0.27, 0.14).applyMatrix4(lInv),
    }));
    leftHand.position.copy(lf.position);
    leftHand.rotation.copy(lf.rotation);
    root.add(leftHand);
    markRest(leftHand);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, BORE_Y, -0.565);
    root.add(muzzle);
    const eject = new THREE.Object3D();
    eject.position.set(0.022, 0.022, -0.05);
    root.add(eject);

    return {
      id: 'machinegun', root,
      hipPos: v3(0.088, -0.112, -0.27), hipRot: new THREE.Euler(0.02, 0.06, 0.0, 'YXZ'),
      reloadRot: new THREE.Euler(0.12, 0.3, -0.8, 'YXZ'), reloadPos: v3(-0.03, 0.055, -0.03),
      muzzle, eject,
      cycler: bolt, cycleTravel: 0.032, cycleTime: 0.07,
      trigger, hammer: null, dustCover,
      mag, magOut: v3(0.0, -0.16, -0.04), magOutRot: new THREE.Euler(0.5, 0, 0.25),
      rack: charge, rackTravel: 0.05,
      leftHand, leftHandOnMag: v3(0, -0.178, 0.11),
      recoil: { back: 0.022, climb: 0.08, roll: 0.03 },
      flash: { color: new THREE.Color(1.0, 0.72, 0.38), scale: 0.11, light: 3.5, laser: false },
    };
  }

  static getBarrelTipOffset(): number {
    return 0.6;
  }
}
