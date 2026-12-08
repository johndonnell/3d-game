/**
 * RocketLauncherModel - RKT-9 "Hammer" shoulder-fired launcher viewmodel.
 *
 * Palette (matches the other guns): gunmetal tube and frame, ivory armour shroud and
 * side plates, black polymer grips, orange accent rings and stripe, cyan optic lens
 * and a ready lamp that turns red while the tube is empty. The rocket is the
 * "magazine": its red warhead pokes out of the muzzle while loaded, it vanishes on
 * fire and the support hand loads a fresh one into the rear of the tube.
 * Hands: trigger hand on the pistol grip, support hand on the vertical front grip,
 * both solved against colliders like the other guns.
 */

import * as THREE from 'three';
import { buildPart, pc, profile, rbox, cylZ, latheZ, P2 } from './WeaponGeometry';
import { createVMMaterial } from './ViewModelMaterials';
import { getMetalTexture, getPolymerTexture, getStippleTexture, getDecalTexture } from './WeaponTextures';
import { boxCollider } from './Hands';
import { solveHands, spreadBase } from './GripSolver';
import { GunRig, markRest } from './GunRig';
import { ROCKET_RELOAD_PHASES } from '../ViewModelAnimation';

let M: Record<string, THREE.MeshToonMaterial> | null = null;
function mats(): Record<string, THREE.MeshToonMaterial> {
  if (M) return M;
  M = {
    metal: createVMMaterial({ color: 0x5f6773, map: getMetalTexture(), spec: 0.4, shine: 60, rim: 0.22 }),
    dark: createVMMaterial({ color: 0x2a2d33, map: getMetalTexture(), spec: 0.28, shine: 50, rim: 0.18 }),
    shell: createVMMaterial({ color: 0xe6e3da, map: getPolymerTexture(), spec: 0.22, shine: 40, rim: 0.14 }),
    poly: createVMMaterial({ color: 0x33363d, map: getPolymerTexture(), spec: 0.08, shine: 24, rim: 0.2 }),
    grip: createVMMaterial({ color: 0x383b42, map: getStippleTexture(), spec: 0.03, rim: 0.18 }),
    accent: createVMMaterial({ color: 0xff6a24, emissive: 0xff4a10, emissiveIntensity: 0.25, rim: 0.2 }),
    warhead: createVMMaterial({ color: 0xe8432a, spec: 0.35, shine: 40, rim: 0.2 }),
    rocket: createVMMaterial({ color: 0xd9d2c0, map: getPolymerTexture(), spec: 0.25, shine: 40, rim: 0.16 }),
    tip: createVMMaterial({ color: 0xffc070, emissive: 0xff8a20, emissiveIntensity: 2.4 }),
    lens: createVMMaterial({ color: 0x9ff4ff, emissive: 0x29d8ff, emissiveIntensity: 2.2 }),
    lamp: createVMMaterial({ color: 0x9fffd0, emissive: 0x30ffa0, emissiveIntensity: 2.6 }),
    bore: createVMMaterial({ color: 0x0b0b0d, side: THREE.DoubleSide }),
    decal: createVMMaterial({ color: 0xffffff, map: getDecalTexture(['RKT-9 HAMMER', 'HE-FRAG  84MM  DANGER'], '#2a2d33', '#ff6a24'), transparent: true }),
  };
  return M;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Open band (no end caps) along -Z from z=0, so it never plugs the bore. */
function bandZ(r: number, length: number, seg = 28): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, length, seg, 1, true);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -length / 2);
  return g;
}
/** Tube axis height above the grip pivot, and its outer radius. */
const TY = 0.088;
const TR = 0.046;
/** Tube runs from REAR (z) to FRONT (z, forward = -Z). */
const REAR = 0.16;
const FRONT = -0.48;
/** How far the rocket slides back out of the rear (clear of the tube). */
const ROCKET_TRAVEL = 0.68;
/** Front grip is the laser gun's foregrip moved this far forward. */
const FG_DZ = -0.12;

export class RocketLauncherModel {
  static build(): GunRig {
    const m = mats();
    const root = new THREE.Group();
    root.name = 'rocket-launcher';

    // ---- Tube: shell with an armoured muzzle shroud and a flared rear venturi ----
    // Lathe points are (radius, distance forward); forward distance = -z
    const shellPts: P2[] = [
      [0.039, -REAR], [0.057, -REAR], [0.058, -REAR + 0.03], [TR + 0.002, -REAR + 0.052], [TR, -REAR + 0.06],
      [TR, -FRONT - 0.06], [0.052, -FRONT - 0.055], [0.053, -FRONT - 0.012], [0.05, -FRONT], [0.04, -FRONT],
    ];
    const bore = new THREE.CylinderGeometry(0.0395, 0.0395, REAR - FRONT, 24, 1, true);
    bore.rotateX(-Math.PI / 2);
    bore.translate(0, TY, (REAR + FRONT) / 2);

    // Under-housing (the carbine's lower and upper receiver shapes) carrying the grip
    const lowerOuter: P2[] = [
      [-0.075, 0.0], [0.135, 0.0], [0.135, -0.01], [0.11, -0.018], [0.107, -0.03], [0.044, -0.03], [0.042, -0.03],
      [0.038, -0.034], [0.034, -0.044], [0.004, -0.044], [-0.002, -0.032], [-0.034, -0.026], [-0.075, -0.012],
    ];
    const lowerShape = new THREE.Shape(lowerOuter.map(([u, v]) => new THREE.Vector2(u, v)));
    lowerShape.holes.push(new THREE.Path(([[0.003, -0.012], [0.037, -0.012], [0.033, -0.038], [0.006, -0.038]] as P2[]).map(([u, v]) => new THREE.Vector2(u, v))));
    const upper: P2[] = [[-0.09, 0.0], [0.16, 0.0], [0.16, 0.05], [-0.075, 0.05], [-0.09, 0.03]];
    const gripP: P2[] = [[0.0, -0.022], [-0.005, -0.05], [-0.013, -0.098], [-0.018, -0.11], [-0.05, -0.11], [-0.053, -0.102], [-0.038, -0.03], [-0.033, -0.02]];
    // Armour shroud along the top (side profile, chamfered ends)
    const shroud: P2[] = [[-0.06, TY + 0.03], [0.33, TY + 0.03], [0.36, TY + 0.05], [0.34, TY + 0.062], [-0.02, TY + 0.064], [-0.06, TY + 0.05]];
    // Front grip (from the laser gun) on a mount block under the tube
    const fgP: P2[] = [[0.158, -0.006], [0.122, -0.006], [0.12, -0.03], [0.122, -0.08], [0.126, -0.086], [0.153, -0.086], [0.157, -0.08], [0.159, -0.03]];
    const fgCap: P2[] = [[0.16, -0.083], [0.12, -0.083], [0.121, -0.092], [0.159, -0.092]];
    const shift = (pts: P2[], du: number): P2[] => pts.map(([u, v]) => [u + du, v]);

    const body = buildPart([
      pc(latheZ(shellPts, 28), m.metal, [0, TY, 0]),
      pc(profile(lowerShape, 0.03, 0.002), m.metal),
      pc(profile(upper, 0.036, 0.0025), m.dark),
      pc(profile(gripP, 0.031, 0.003), m.grip),
      pc(profile(shroud, 0.07, 0.006, 4), m.shell),
      // Orange accent: shroud stripe + muzzle ring + rear ring
      pc(rbox(0.071, 0.004, 0.06, 0.0015), m.accent, [0, TY + 0.06, -0.26]),
      pc(bandZ(TR + 0.004, 0.008), m.accent, [0, TY, FRONT + 0.066]),
      pc(bandZ(0.0585, 0.006), m.accent, [0, TY, REAR - 0.018]),
      // Ivory side armour plates with recessed bolts
      ...[-1, 1].flatMap((s) => [
        pc(rbox(0.008, 0.052, 0.26, 0.003), m.shell, [s * (TR + 0.002), TY - 0.004, -0.2]),
        ...[0, 1, 2].map((i) => pc(cylZ(0.004, 0.004, 0.003, 8), m.dark, [s * (TR + 0.0065), TY - 0.018, -0.1 - i * 0.1], [0, s * Math.PI / 2, 0])),
      ]),
      // Shroud heat slots
      ...[0, 1, 2, 3].map((i) => pc(rbox(0.05, 0.004, 0.012, 0.0015), m.dark, [0, TY + 0.064, -0.08 - i * 0.03])),
      // Front grip mount + grip + cap
      pc(rbox(0.03, 0.05, 0.05, 0.004), m.dark, [0, TY - TR - 0.012, -0.14 + FG_DZ]),
      pc(profile(shift(fgP, -FG_DZ), 0.028, 0.004), m.grip),
      pc(profile(shift(fgCap, -FG_DZ), 0.03, 0.003), m.dark),
      // Shoulder pad under the rear
      pc(rbox(0.04, 0.03, 0.11, 0.008), m.poly, [0, TY - TR - 0.01, 0.1]),
      // Optic on the left: arm + housing (lens is in the glow part)
      pc(rbox(0.02, 0.012, 0.02, 0.003), m.dark, [-0.047, TY + 0.05, -0.12]),
      pc(rbox(0.024, 0.028, 0.07, 0.004), m.dark, [-0.064, TY + 0.06, -0.12]),
      pc(rbox(0.026, 0.006, 0.072, 0.002), m.accent, [-0.064, TY + 0.077, -0.12]),
      // Rear lamp housing on the shroud's back face
      pc(rbox(0.03, 0.014, 0.008, 0.002), m.dark, [0.012, TY + 0.052, 0.088]),
    ], true, 'body');
    root.add(body);
    root.add(buildPart([
      pc(bore, m.bore),
      // Optic lens faces the player
      pc(rbox(0.017, 0.019, 0.002, 0.003), m.lens, [-0.064, TY + 0.06, -0.0845]),
    ], false, 'bore-lens'));
    const lamp = buildPart([pc(rbox(0.022, 0.007, 0.002, 0.0015), m.lamp, [0.012, TY + 0.052, 0.0925])], false, 'lamp');
    root.add(lamp);

    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.0275), m.decal);
    decal.position.set(TR + 0.0065, TY - 0.002, -0.2);
    decal.rotation.y = Math.PI / 2;
    root.add(decal);

    // ---- Trigger ----
    const trigger = buildPart([pc(profile([[0.003, 0.002], [-0.003, 0.002], [-0.005, -0.01], [-0.002, -0.02], [0.003, -0.021], [0.002, -0.01]], 0.006, 0.0012), m.accent)], false, 'trigger');
    trigger.position.set(0, -0.008, -0.022);
    root.add(trigger);
    markRest(trigger);

    // ---- Rocket ("magazine"): pivot on the tube axis, seated with the nose just out of the muzzle ----
    const mag = new THREE.Group();
    mag.name = 'rocket';
    mag.position.set(0, TY, 0);
    const nose = FRONT - 0.045;
    mag.add(buildPart([
      pc(cylZ(0.036, 0.036, 0.52, 20), m.rocket, [0, 0, 0.16]),
      pc(latheZ([[0.0, 0.0], [0.037, 0.0], [0.037, 0.03], [0.032, 0.08], [0.021, 0.13], [0.008, 0.16], [0.0, 0.163]], 20), m.warhead, [0, 0, -0.36]),
      pc(cylZ(0.038, 0.038, 0.012, 20), m.accent, [0, 0, -0.3]),
      // Tail cap: sits behind the tube rear when seated (the hand pushes on it)
      pc(cylZ(0.033, 0.035, 0.06, 20), m.dark, [0, 0, REAR + 0.06]),
      pc(cylZ(0.0345, 0.0345, 0.008, 20), m.accent, [0, 0, REAR + 0.034]),
    ], true, 'rocket-body'));
    mag.add(buildPart([pc(new THREE.SphereGeometry(0.006, 10, 8), m.tip, [0, 0, nose + 0.001])], false, 'rocket-tip'));
    root.add(mag);
    markRest(mag);

    // ---- Hands ----
    const rake = 0.25;
    const up = v3(0, Math.cos(rake), -Math.sin(rake));
    const grip = boxCollider(v3(0, -0.066, 0.026), v3(0.0155, 0.046, 0.019), new THREE.Euler(-rake, 0, 0), 0.008);
    const receiver = boxCollider(v3(0, 0.012, -0.03), v3(0.018, 0.03, 0.12), undefined, 0.003);
    const guard = boxCollider(v3(0, -0.041, -0.019), v3(0.006, 0.0035, 0.017), undefined, 0.002);
    const tube = boxCollider(v3(0, TY, (REAR + FRONT) / 2), v3(TR + 0.008, TR + 0.008, (REAR - FRONT) / 2), undefined, TR);
    const foregrip = boxCollider(v3(0, -0.046, -0.14 + FG_DZ), v3(0.014, 0.041, 0.019), undefined, 0.007);
    const mount = boxCollider(v3(0, TY - TR - 0.012, -0.14 + FG_DZ), v3(0.015, 0.025, 0.025), undefined, 0.004);
    const cap = boxCollider(v3(0, TY, REAR + 0.03), v3(0.034, 0.034, 0.03), undefined, 0.03);
    const capHold = {
      x: v3(-0.2, 0.75, 0.6), y: v3(-0.95, -0.25, 0.1), palm: v3(-0.036, TY - 0.006, REAR + 0.034), cols: [cap], base: spreadBase(0.5),
    };
    const hands = solveHands({
      right: {
        x: up.clone().negate(), y: v3(1, 0, 0.1), palm: v3(0.023, -0.047, 0.05), cols: [grip, receiver, guard],
        trigger: v3(0, -0.023, -0.0255), pulled: v3(0, -0.0233, -0.0204), thumb: v3(-0.019, 0.0, 0.01),
        base: spreadBase(),
      },
      left: {
        x: v3(0, 1, -0.12), y: v3(-1, 0, 0.4), palm: v3(-0.016, -0.05, -0.132 + FG_DZ), cols: [foregrip, mount, tube],
        base: spreadBase(),
      },
      mag: capHold,
      rack: capHold,
      magObj: mag, rackObj: mag,
    });
    root.add(hands.rightHand.root, hands.leftHand.root);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, TY, FRONT - 0.02);
    root.add(muzzle);

    // Ready lamp: green-cyan with a rocket in the tube, red while empty / loading
    const lampMat = m.lamp;
    const ready = new THREE.Color(0x30ffa0);
    const empty = new THREE.Color(0xff3020);
    const tick: GunRig['tick'] = (_dt, s) => {
      const loaded = mag.visible && s.reload < 0.5;
      lampMat.emissive.copy(loaded ? ready : empty);
      lampMat.emissiveIntensity = loaded ? 2.6 : 2 + 1.2 * (0.5 + 0.5 * Math.sin(s.time * 14));
    };

    return {
      id: 'rocket-launcher', root,
      hipPos: v3(0.15, -0.17, -0.4), hipRot: new THREE.Euler(0.03, 0.07, 0.0, 'YXZ'),
      reloadRot: new THREE.Euler(0.32, -1.05, -0.12, 'YXZ'), reloadPos: v3(0.03, 0.03, -0.17),
      muzzle, eject: null,
      cycler: null, cycleTravel: 0, cycleTime: 0.12,
      trigger, hammer: null, dustCover: null,
      mag, magOut: v3(0, 0, ROCKET_TRAVEL), magOutRot: new THREE.Euler(0, 0, 0),
      magStow: v3(-0.16, -0.32, -0.05), magStowRot: new THREE.Euler(0.6, 0.5, 0.4),
      rack: null, rackAxis: v3(0, 0, 0), rackRot: new THREE.Euler(), rackHeld: false, boltLock: false,
      ...hands,
      recoil: { back: 0.085, climb: 0.2, roll: 0.05 },
      flash: { color: new THREE.Color(1.0, 0.62, 0.3), scale: 0.3, light: 6, laser: false },
      reloadPhases: ROCKET_RELOAD_PHASES,
      loadFromPouch: true,
      cameraKick: 1.6,
      tick,
    };
  }

  static getBarrelTipOffset(): number {
    return 0.5;
  }
}
