/**
 * LaserGunModel - PHOTON Mk.III energy rifle viewmodel.
 *
 * Palette: ivory shell, dark graphite frame, cyan emissive coils/cell/strip
 * (bloom), orange trigger, magenta decal accent.
 * Moving parts: trigger, energy cell (pops up for reload); animated coils,
 * scrolling energy strip and a 5-bar charge meter.
 */

import * as THREE from 'three';
import { buildPart, pc, profile, rbox, cylZ, latheZ, P2 } from './WeaponGeometry';
import { createVMMaterial } from './ViewModelMaterials';
import { getMetalTexture, getPolymerTexture, getStippleTexture, getDecalTexture, getEnergyTexture } from './WeaponTextures';
import { buildHand } from './Hands';
import { GunRig, markRest } from './GunRig';

let M: Record<string, THREE.MeshToonMaterial> | null = null;
function mats(): Record<string, THREE.MeshToonMaterial> {
  if (M) return M;
  M = {
    shell: createVMMaterial({ color: 0xe3e6ec, map: getPolymerTexture(), spec: 0.25, shine: 40, rim: 0.12 }),
    frame: createVMMaterial({ color: 0x3a3f4a, map: getMetalTexture(), spec: 0.3, shine: 50, rim: 0.2 }),
    grip: createVMMaterial({ color: 0x353942, map: getStippleTexture(), spec: 0.03, rim: 0.18 }),
    coil: createVMMaterial({ color: 0x9ff4ff, emissive: 0x29d8ff, emissiveIntensity: 2.2 }),
    strip: createVMMaterial({ color: 0x9ff4ff, emissive: 0x2fd6ff, emissiveIntensity: 2.0, emissiveMap: getEnergyTexture() }),
    cell: createVMMaterial({ color: 0xa8f6ff, emissive: 0x30d0ff, emissiveIntensity: 1.3, transparent: true, opacity: 0.95 }),
    meter: createVMMaterial({ color: 0x9ff4ff, emissive: 0x30e0ff, emissiveIntensity: 2.0 }),
    orange: createVMMaterial({ color: 0xff7a2a, spec: 0.2, rim: 0.2 }),
    decal: createVMMaterial({ color: 0xffffff, map: getDecalTexture(['PHOTON', 'MK.III  ENERGY SYSTEMS'], '#3a4150', '#ff3fa4'), transparent: true }),
  };
  return M;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const AXIS_Y = 0.024;

export class LaserGunModel {
  static build(): GunRig {
    const m = mats();
    const root = new THREE.Group();
    root.name = 'laser-gun';

    const shell: P2[] = [[-0.09, 0.0], [0.2, 0.0], [0.214, 0.012], [0.214, 0.034], [0.19, 0.048], [0.05, 0.057], [-0.06, 0.056], [-0.09, 0.044]];
    const under: P2[] = [
      [-0.07, 0.003], [0.17, 0.003], [0.168, -0.01], [0.06, -0.012], [0.055, -0.04], [0.045, -0.046], [0.006, -0.046], [0.0, -0.03], [-0.04, -0.012], [-0.07, -0.01],
    ];
    const underShape = new THREE.Shape(under.map(([u, v]) => new THREE.Vector2(u, v)));
    underShape.holes.push(new THREE.Path(([[0.008, -0.012], [0.05, -0.012], [0.046, -0.038], [0.012, -0.038]] as P2[]).map(([u, v]) => new THREE.Vector2(u, v))));
    const gripP: P2[] = [[0.0, -0.01], [-0.006, -0.05], [-0.014, -0.098], [-0.018, -0.106], [-0.05, -0.106], [-0.052, -0.098], [-0.042, -0.05], [-0.036, -0.01]];

    const body = buildPart([
      pc(profile(shell, 0.042, 0.005, 10), m.shell),
      pc(profile([[-0.082, 0.016], [0.205, 0.016], [0.205, 0.03], [-0.082, 0.03]], 0.0455, 0.0015), m.frame),
      pc(profile(underShape, 0.034, 0.002), m.frame),
      pc(profile(gripP, 0.032, 0.003), m.grip),
      // Emitter core, ivory spacer rings, muzzle cap
      pc(cylZ(0.012, 0.012, 0.085, 16), m.frame, [0, AXIS_Y, -0.212]),
      pc(cylZ(0.02, 0.02, 0.006, 20), m.shell, [0, AXIS_Y, -0.24]),
      pc(cylZ(0.02, 0.02, 0.006, 20), m.shell, [0, AXIS_Y, -0.265]),
      pc(latheZ([[0.0115, 0.0], [0.022, 0.0], [0.023, 0.006], [0.017, 0.018], [0.0115, 0.018]], 20), m.shell, [0, AXIS_Y, -0.29]),
      // Top heat vents
      ...[0, 1, 2].map((i) => pc(rbox(0.026, 0.004, 0.007, 0.0015), m.frame, [0, 0.0505, -(0.155 + i * 0.014)])),
      // Energy-cell cradle on top
      pc(rbox(0.026, 0.005, 0.07, 0.002), m.frame, [0, 0.058, -0.075]),
      pc(rbox(0.026, 0.014, 0.005, 0.002), m.shell, [0, 0.064, -0.039]),
      pc(rbox(0.026, 0.014, 0.005, 0.002), m.shell, [0, 0.064, -0.111]),
    ], true, 'body');
    root.add(body);

    const glow = buildPart([
      ...[0, 1, 2].map((i) => pc(new THREE.TorusGeometry(0.0165, 0.0042, 8, 24), m.coil, [0, AXIS_Y, -(0.228 + i * 0.025)])),
      pc(cylZ(0.0115, 0.0115, 0.002, 16), m.coil, [0, AXIS_Y, -0.3075]),
    ], false, 'coils');
    root.add(glow);
    const strip = buildPart([pc(profile([[-0.07, 0.0215], [0.19, 0.0215], [0.19, 0.0245], [-0.07, 0.0245]], 0.0465, 0), m.strip)], false, 'strip');
    root.add(strip);

    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.0187), m.decal);
    decal.position.set(-0.0226, 0.04, -0.07);
    decal.rotation.y = -Math.PI / 2;
    root.add(decal);

    // Charge meter (5 bars, right side rear)
    const bars: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const b = buildPart([pc(rbox(0.002, 0.007, 0.004, 0.0008), m.meter)], false, `bar${i}`);
      b.position.set(0.0235, 0.04, 0.078 - i * 0.0065);
      root.add(b);
      bars.push(b);
    }

    // ---- Trigger ----
    const trigger = buildPart([pc(profile([[0.003, 0.002], [-0.003, 0.002], [-0.005, -0.01], [-0.002, -0.02], [0.003, -0.021], [0.002, -0.01]], 0.007, 0.0012), m.orange)], false, 'trigger');
    trigger.position.set(0, -0.01, -0.03);
    root.add(trigger);
    markRest(trigger);

    // ---- Energy cell (pivot at its centre) ----
    const mag = new THREE.Group();
    mag.name = 'energy-cell';
    mag.position.set(0, 0.068, -0.075);
    mag.add(buildPart([
      pc(cylZ(0.0095, 0.0095, 0.006, 16), m.frame, [0, 0, 0.029]),
      pc(cylZ(0.0095, 0.0095, 0.006, 16), m.frame, [0, 0, -0.023]),
      pc(cylZ(0.0102, 0.0102, 0.005, 16), m.shell, [0, 0, 0.0025]),
    ], true, 'cell-caps'));
    mag.add(buildPart([pc(cylZ(0.0082, 0.0082, 0.046, 16), m.cell, [0, 0, 0.023])], false, 'cell-core'));
    root.add(mag);
    markRest(mag);

    // ---- Hands ----
    const rf = new THREE.Object3D();
    rf.position.set(0, -0.004, 0.024);
    rf.rotation.x = -0.22;
    rf.updateMatrix();
    const rInv = rf.matrix.clone().invert();
    const right = buildHand({
      side: 1, gripR: 0.0165, gripD: 0.02,
      fingerYs: [-0.036, -0.055, -0.074], trigger: v3(0, -0.03, -0.03).applyMatrix4(rInv), thumbY: -0.006,
      wrist: v3(0.03, -0.075, 0.03), elbow: v3(0.12, -0.26, 0.36),
    });
    right.position.copy(rf.position);
    right.rotation.copy(rf.rotation);
    root.add(right);

    const lf = new THREE.Object3D();
    lf.position.set(0, 0.012, -0.13);
    lf.rotation.set(-Math.PI / 2, 0, -0.3);
    lf.updateMatrix();
    const lInv = lf.matrix.clone().invert();
    const leftHand = new THREE.Group();
    leftHand.add(buildHand({
      side: -1, gripR: 0.024, gripD: 0.026,
      fingerYs: [0.0, 0.019, 0.038, 0.057], thumbY: 0.014,
      wrist: v3(-0.05, -0.04, -0.09).applyMatrix4(lInv), elbow: v3(-0.2, -0.27, 0.2).applyMatrix4(lInv),
    }));
    leftHand.position.copy(lf.position);
    leftHand.rotation.copy(lf.rotation);
    root.add(leftHand);
    markRest(leftHand);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, AXIS_Y, -0.31);
    root.add(muzzle);

    const coilBase = m.coil.emissiveIntensity;
    const tick: GunRig['tick'] = (dt, s) => {
      const pulse = 0.5 + 0.5 * Math.sin(s.time * 5);
      const drained = s.reload; // 0..1 how much the cell is out
      m.coil.emissiveIntensity = (coilBase + pulse * 0.6 + s.fireHeat * 5) * (1 - drained * 0.85);
      m.strip.emissiveIntensity = (1.8 + s.fireHeat * 3) * (1 - drained * 0.8);
      m.cell.emissiveIntensity = 1.2 + pulse * 0.35;
      const map = m.strip.emissiveMap;
      if (map) map.offset.x -= dt * (0.6 + s.fireHeat * 4);
      const lit = Math.round((1 - drained) * 5);
      bars.forEach((b, i) => { b.visible = i < lit; });
    };

    return {
      id: 'laser-gun', root,
      hipPos: v3(0.09, -0.108, -0.27), hipRot: new THREE.Euler(0.02, 0.055, 0.0, 'YXZ'),
      reloadRot: new THREE.Euler(0.15, 0.05, 0.25, 'YXZ'), reloadPos: v3(-0.01, 0.03, 0.0),
      muzzle, eject: null,
      cycler: null, cycleTravel: 0, cycleTime: 0.1,
      trigger, hammer: null, dustCover: null,
      mag, magOut: v3(0.04, 0.07, 0.03), magOutRot: new THREE.Euler(0.4, 0.3, -1.1),
      rack: null, rackTravel: 0,
      leftHand, leftHandOnMag: v3(0, 0.056, 0.055), handReach: 0.3,
      recoil: { back: 0.02, climb: 0.09, roll: 0.02 },
      flash: { color: new THREE.Color(0.55, 0.95, 1.0), scale: 0.09, light: 3, laser: true },
      tick,
    };
  }

  static getBarrelTipOffset(): number {
    return 0.4;
  }
}
