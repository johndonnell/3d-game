/**
 * PistolModel - KR-9 service pistol viewmodel.
 *
 * Palette (3 value bands + accent): light brushed-steel slide, gold TiN barrel,
 * charcoal polymer frame with stippled grip, green tritium sights.
 * Moving parts: slide, hammer, trigger, magazine; gloved right + support hand.
 */

import * as THREE from 'three';
import { buildPart, pc, profile, rbox, cylZ, P2 } from './WeaponGeometry';
import { createVMMaterial } from './ViewModelMaterials';
import { getMetalTexture, getPolymerTexture, getStippleTexture, getDecalTexture } from './WeaponTextures';
import { boxCollider } from './Hands';
import { solveHands, spreadBase } from './GripSolver';
import { GunRig, markRest } from './GunRig';

let M: Record<string, THREE.Material> | null = null;
function mats(): Record<string, THREE.Material> {
  if (M) return M;
  M = {
    steel: createVMMaterial({ color: 0xa9b2be, map: getMetalTexture(), spec: 0.5, shine: 70, rim: 0.22 }),
    darkSteel: createVMMaterial({ color: 0x3b4049, map: getMetalTexture(), spec: 0.3, shine: 50, rim: 0.15 }),
    gold: createVMMaterial({ color: 0xd9a443, map: getMetalTexture(), spec: 0.6, shine: 60, rim: 0.2 }),
    polymer: createVMMaterial({ color: 0x33363d, map: getPolymerTexture(), spec: 0.08, shine: 24, rim: 0.2 }),
    grip: createVMMaterial({ color: 0x3d4149, map: getStippleTexture(), spec: 0.03, shine: 16, rim: 0.18 }),
    tritium: createVMMaterial({ color: 0x9dff6a, emissive: 0x6dff3a, emissiveIntensity: 2.2 }),
    bore: createVMMaterial({ color: 0x0b0b0d }),
    brass: createVMMaterial({ color: 0xe0b04a, spec: 0.6, shine: 50, rim: 0.2 }),
    decal: createVMMaterial({ color: 0xffffff, map: getDecalTexture(['KR-9', 'CAL 9x19  No.0451'], '#262a31'), transparent: true }),
  };
  return M;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class PistolModel {
  static build(): GunRig {
    const m = mats();
    const root = new THREE.Group();
    root.name = 'pistol';

    // ---- Frame + grip (static) ----
    const frameOuter: P2[] = [
      [-0.046, 0.006], [-0.03, 0.014], [0.145, 0.014], [0.148, 0.008], [0.145, -0.004], [0.075, -0.004],
      [0.072, -0.012], [0.068, -0.03], [0.06, -0.036], [0.022, -0.036], [0.014, -0.03],
      [0.008, -0.05], [0.006, -0.062], [0.003, -0.074], [-0.003, -0.09], [-0.008, -0.102],
      [-0.048, -0.102], [-0.05, -0.096], [-0.044, -0.06], [-0.037, -0.02], [-0.041, -0.004],
    ];
    const guardHole: P2[] = [[0.016, -0.004], [0.064, -0.004], [0.062, -0.026], [0.056, -0.03], [0.022, -0.03], [0.016, -0.024]];
    const frameShape = new THREE.Shape(frameOuter.map(([u, v]) => new THREE.Vector2(u, v)));
    frameShape.holes.push(new THREE.Path(guardHole.map(([u, v]) => new THREE.Vector2(u, v))));
    const gripPanel: P2[] = [[0.009, -0.016], [0.004, -0.05], [0.001, -0.07], [-0.005, -0.094], [-0.044, -0.094], [-0.041, -0.06], [-0.034, -0.02]];
    const frame = buildPart([
      pc(profile(frameShape, 0.028, 0.0022), m.polymer),
      pc(profile(gripPanel, 0.0325, 0.0025), m.grip),
      // Accessory rail slots under the dust cover
      ...[0, 1, 2].map((i) => pc(rbox(0.0285, 0.004, 0.003, 0.0008), m.darkSteel, [0, -0.002, -(0.095 + i * 0.012)])),
      // Slide stop lever + takedown pin on the right side
      pc(rbox(0.003, 0.005, 0.024, 0.0012), m.darkSteel, [-0.0148, 0.009, -0.07]),
      pc(cylZ(0.003, 0.003, 0.003, 10), m.darkSteel, [-0.0148, 0.006, -0.12], [0, Math.PI / 2, 0]),
    ], true, 'frame');
    root.add(frame);

    // ---- Barrel (static, gold) ----
    const barrel = buildPart([
      pc(cylZ(0.0064, 0.0064, 0.012, 14), m.gold, [0, 0.028, -0.142]),
      pc(rbox(0.016, 0.006, 0.036, 0.0015), m.gold, [0, 0.0445, -0.02]),
    ], true, 'barrel');
    root.add(barrel);
    const bore = buildPart([pc(cylZ(0.0038, 0.0038, 0.002, 12), m.bore, [0, 0.028, -0.1535])], false, 'bore');
    root.add(bore);

    // ---- Slide (cycles) ----
    const slideProfile: P2[] = [[-0.035, 0.013], [0.15, 0.013], [0.152, 0.03], [0.148, 0.042], [0.141, 0.046], [-0.028, 0.046], [-0.035, 0.04]];
    const slidePieces = [
      pc(profile(slideProfile, 0.027, 0.0022), m.steel),
      // Rear + front cocking serrations
      ...[0, 1, 2, 3, 4, 5].map((i) => pc(rbox(0.0282, 0.026, 0.0018, 0.0006), m.darkSteel, [0, 0.03, 0.026 - i * 0.0055])),
      ...[0, 1, 2].map((i) => pc(rbox(0.0282, 0.022, 0.0018, 0.0006), m.darkSteel, [0, 0.03, -0.118 - i * 0.0055])),
      // Ejection port recess (right side)
      pc(rbox(0.004, 0.009, 0.04, 0.001), m.darkSteel, [0.0118, 0.04, -0.02]),
      // Rear sight (notched) + front sight
      pc(rbox(0.009, 0.008, 0.008, 0.0015), m.darkSteel, [-0.0075, 0.0495, 0.022]),
      pc(rbox(0.009, 0.008, 0.008, 0.0015), m.darkSteel, [0.0075, 0.0495, 0.022]),
      pc(rbox(0.006, 0.009, 0.007, 0.0015), m.darkSteel, [0, 0.05, -0.136]),
      // Tritium dots (face the shooter)
      pc(new THREE.SphereGeometry(0.0019, 8, 6), m.tritium, [-0.0075, 0.051, 0.0262]),
      pc(new THREE.SphereGeometry(0.0019, 8, 6), m.tritium, [0.0075, 0.051, 0.0262]),
      pc(new THREE.SphereGeometry(0.0017, 8, 6), m.tritium, [0, 0.0515, -0.1325]),
    ];
    const slide = buildPart(slidePieces, true, 'slide');
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.015), m.decal);
    decal.position.set(-0.0138, 0.026, -0.075);
    decal.rotation.y = -Math.PI / 2;
    slide.add(decal);
    root.add(slide);
    markRest(slide);

    // ---- Hammer (pivot at its pin) ----
    const hammer = buildPart([pc(profile([[0.004, -0.004], [-0.004, -0.005], [-0.012, 0.011], [-0.007, 0.016], [0.004, 0.005]], 0.008, 0.0012), m.darkSteel)], true, 'hammer');
    hammer.position.set(0, 0.018, 0.031);
    root.add(hammer);
    markRest(hammer);

    // ---- Trigger (pivot at top) ----
    const trigger = buildPart([pc(profile([[0.003, 0.002], [-0.003, 0.002], [-0.005, -0.01], [-0.002, -0.02], [0.003, -0.021], [0.002, -0.01]], 0.006, 0.0012), m.steel)], false, 'trigger');
    trigger.position.set(0, 0.0, -0.036);
    root.add(trigger);
    markRest(trigger);

    // ---- Magazine (drops along the grip axis) ----
    const mag = new THREE.Group();
    mag.name = 'magazine';
    mag.position.set(0, -0.1, 0.03);
    const magBody = buildPart([
      pc(profile([[0.003, -0.006], [-0.03, -0.006], [-0.046, -0.1], [-0.01, -0.1]], 0.022, 0.0015), m.steel),
      pc(profile([[-0.006, -0.1], [-0.051, -0.1], [-0.053, -0.112], [-0.004, -0.112]], 0.031, 0.0025), m.polymer),
      pc(cylZ(0.0045, 0.003, 0.018, 10), m.brass, [0, -0.002, 0.004]),
    ], true, 'mag');
    magBody.position.set(0, 0.1, -0.03);
    mag.add(magBody);
    root.add(mag);
    markRest(mag);

    // ---- Hands ----
    const rake = 0.18; // grip axis leans back at the bottom
    const up = v3(0, Math.cos(rake), -Math.sin(rake));
    const grip = boxCollider(v3(0, -0.062, 0.021), v3(0.0165, 0.043, 0.022), new THREE.Euler(-rake, 0, 0), 0.008);
    const frameCol = boxCollider(v3(0, 0.0215, -0.058), v3(0.0145, 0.0255, 0.097), undefined, 0.004);
    const guard = boxCollider(v3(0, -0.033, -0.04), v3(0.006, 0.0035, 0.025), undefined, 0.002);
    const base = boxCollider(v3(0, -0.106, 0.028), v3(0.0158, 0.0062, 0.026), new THREE.Euler(-rake, 0, 0), 0.003);
    const gun = [grip, frameCol, guard, base];
    // The trigger hand's fingers, as the support hand feels them
    const rightFingers = boxCollider(v3(0.0, -0.066, 0.016), v3(0.0215, 0.034, 0.027), new THREE.Euler(-rake, 0, 0), 0.012);
    const magCols = [
      boxCollider(v3(0, -0.106, 0.028), v3(0.0158, 0.0062, 0.026), new THREE.Euler(-rake, 0, 0), 0.003),
      boxCollider(v3(0, -0.07, 0.022), v3(0.011, 0.04, 0.02), new THREE.Euler(-rake, 0, 0), 0.004),
    ];
    const hands = solveHands({
      right: {
        x: up.clone().negate(), y: v3(1, 0, 0.2), palm: v3(0.024, -0.041, 0.045), cols: gun,
        trigger: v3(0, -0.016, -0.0396), pulled: v3(0, -0.0165, -0.0343), thumb: v3(-0.019, 0.004, 0.006),
        base: spreadBase(),
      },
      left: {
        x: up.clone().add(v3(0, 0, -0.15)), y: v3(-1, -0.1, 0.15), palm: v3(-0.03, -0.064, 0.016),
        cols: [grip, frameCol, guard, rightFingers], thumb: v3(-0.0195, -0.008, -0.04), base: spreadBase(),
      },
      mag: { x: v3(0, 0.25, -1), y: v3(0, -1, 0), palm: v3(-0.012, -0.12, 0.028), cols: magCols },
      rack: { x: v3(0, 0, 1), y: v3(-0.8, 0.6, 0), palm: v3(-0.016, 0.042, 0.012), cols: [frameCol] },
      magObj: mag, rackObj: slide,
    });
    root.add(hands.rightHand.root, hands.leftHand.root);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.028, -0.158);
    root.add(muzzle);
    const eject = new THREE.Object3D();
    eject.position.set(0.016, 0.044, -0.02);
    root.add(eject);

    return {
      id: 'pistol', root,
      hipPos: v3(0.085, -0.098, -0.3), hipRot: new THREE.Euler(0.02, 0.035, 0.0, 'YXZ'),
      reloadRot: new THREE.Euler(0.22, 0.2, -0.62, 'YXZ'), reloadPos: v3(-0.03, 0.055, -0.04),
      muzzle, eject,
      cycler: slide, cycleTravel: 0.028, cycleTime: 0.09,
      trigger, hammer, dustCover: null,
      mag, magOut: v3(0, -0.085, 0.016), magOutRot: new THREE.Euler(0, 0, 0),
      magStow: v3(-0.09, -0.1, 0.06), magStowRot: new THREE.Euler(-0.4, 0.3, 0.9),
      rack: slide, rackAxis: v3(0, 0, 0.03), rackRot: new THREE.Euler(), rackHeld: false, boltLock: false,
      ...hands,
      recoil: { back: 0.035, climb: 0.2, roll: 0.05 },
      flash: { color: new THREE.Color(1.0, 0.78, 0.45), scale: 0.085, light: 3, laser: false },
    };
  }

  static getBarrelTipOffset(): number {
    return 0.45;
  }
}
