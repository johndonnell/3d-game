/**
 * MachineGunModel - Professional anime-style assault rifle with animations
 * 
 * Features:
 * - Bevelled/rounded geometry with proper silhouette
 * - Moving parts: bolt/charging handle, trigger, magazine
 * - Procedural textures for wear, rails, grip stippling
 * - Fire animation: bolt cycle, recoil, muzzle flash
 * - Reload animation: magazine out/in, charging handle pull
 */

import * as THREE from 'three';
import {
  createRoundedBox,
  createChamferedCylinder,
  createTriggerGeometry,
  createMagazineGeometry,
  createSightGeometry,
  createHandGeometry
} from './WeaponGeometry';
import { getMetalWearTexture, getGripStipplingTexture, getMuzzleFlashTexture } from './WeaponTextures';

export interface MachineGunParts {
  bolt: THREE.Mesh;
  chargingHandle: THREE.Mesh;
  trigger: THREE.Mesh;
  magazine: THREE.Group;
  muzzleFlash: THREE.Sprite;
  dustCover: THREE.Mesh;
}

export interface MachineGunAnimState {
  boltOffset: number;       // 0 = forward, 1 = full back
  triggerPull: number;      // 0 = rest, 1 = pulled
  magazineOffset: number;   // 0 = seated, 1 = dropped
  muzzleFlashIntensity: number;
  dustCoverOpen: number;    // 0 = closed, 1 = open
  reloading: boolean;
  reloadPhase: 'idle' | 'mag-out' | 'mag-in' | 'charge';
  reloadTimer: number;
}

// Color palette: military grey with metallic highlights
const COLORS = {
  receiver: 0x3a3a3a,     // Lighter receiver
  barrel: 0x2a2a2a,       // Dark barrel
  handguard: 0x404040,    // Medium grey handguard
  grip: 0x1a1a1a,         // Dark grip
  magazine: 0x353535,     // Visible magazine
  accent: 0x505050,       // Lighter accents
  sight: 0xff3300,        // Orange/red sights
  rail: 0x454545          // Visible rails
};

export class MachineGunModel {
  private static sharedGeometries: Map<string, THREE.BufferGeometry> = new Map();
  private static sharedMaterials: Map<string, THREE.Material> = new Map();

  static create(): THREE.Group {
    const weaponGroup = new THREE.Group();
    weaponGroup.userData.weaponType = 'machinegun';
    
    // Initialize animation state
    const animState: MachineGunAnimState = {
      boltOffset: 0,
      triggerPull: 0,
      magazineOffset: 0,
      muzzleFlashIntensity: 0,
      dustCoverOpen: 0,
      reloading: false,
      reloadPhase: 'idle',
      reloadTimer: 0
    };
    weaponGroup.userData.animState = animState;
    
    // Get or create shared materials
    const receiverMat = this.getSharedMaterial('mg-receiver', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.receiver,
        metalness: 0.8,
        roughness: 0.3,
        map: getMetalWearTexture()
      })
    );
    
    const barrelMat = this.getSharedMaterial('mg-barrel', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.barrel,
        metalness: 0.95,
        roughness: 0.15
      })
    );
    
    const handguardMat = this.getSharedMaterial('mg-handguard', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.handguard,
        metalness: 0.6,
        roughness: 0.4,
        map: getMetalWearTexture()
      })
    );
    
    const gripMat = this.getSharedMaterial('mg-grip', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.grip,
        metalness: 0.1,
        roughness: 0.9,
        map: getGripStipplingTexture()
      })
    );
    
    const accentMat = this.getSharedMaterial('mg-accent', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.accent,
        metalness: 0.7,
        roughness: 0.35
      })
    );
    
    const railMat = this.getSharedMaterial('mg-rail', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.rail,
        metalness: 0.75,
        roughness: 0.25
      })
    );
    
    const sightMat = this.getSharedMaterial('mg-sight', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.sight,
        metalness: 0.3,
        roughness: 0.5,
        emissive: COLORS.sight,
        emissiveIntensity: 0.8
      })
    );
    
    // === UPPER RECEIVER ===
    const upperGeo = this.getSharedGeometry('mg-upper', () => createRoundedBox(0.08, 0.065, 0.22, 0.008));
    const upper = new THREE.Mesh(upperGeo, receiverMat);
    upper.position.set(0, 0.01, -0.02);
    weaponGroup.add(upper);
    
    // Picatinny rail on top
    const railGeo = this.getSharedGeometry('mg-top-rail', () => {
      const geo = new THREE.BoxGeometry(0.025, 0.008, 0.18);
      return geo;
    });
    const topRail = new THREE.Mesh(railGeo, railMat);
    topRail.position.set(0, 0.038, -0.02);
    upper.add(topRail);
    
    // Rail teeth
    const toothGeo = this.getSharedGeometry('mg-rail-tooth', () => new THREE.BoxGeometry(0.025, 0.004, 0.003));
    for (let i = 0; i < 20; i++) {
      const tooth = new THREE.Mesh(toothGeo, railMat);
      tooth.position.set(0, 0.044, -0.1 + i * 0.009);
      upper.add(tooth);
    }
    
    // Dust cover (opens during fire)
    const dustCoverGeo = this.getSharedGeometry('mg-dustcover', () => createRoundedBox(0.015, 0.025, 0.04, 0.002));
    const dustCover = new THREE.Mesh(dustCoverGeo, accentMat);
    dustCover.position.set(0.045, 0.015, 0);
    dustCover.name = 'dustCover';
    upper.add(dustCover);
    
    // Bolt (visible through ejection port when open)
    const boltGeo = this.getSharedGeometry('mg-bolt', () => createChamferedCylinder(0.015, 0.015, 0.06, 8, 0.002));
    const bolt = new THREE.Mesh(boltGeo, barrelMat);
    bolt.position.set(0, 0, 0.02);
    bolt.rotation.x = Math.PI / 2;
    bolt.name = 'bolt';
    upper.add(bolt);
    
    // Charging handle (rear of upper)
    const chHandleGeo = this.getSharedGeometry('mg-charging-handle', () => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.025, 0);
      shape.lineTo(0.025, 0.012);
      shape.lineTo(0.02, 0.015);
      shape.lineTo(0, 0.015);
      shape.closePath();
      return new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: false });
    });
    const chargingHandle = new THREE.Mesh(chHandleGeo, accentMat);
    chargingHandle.position.set(-0.0075, 0.025, 0.1);
    chargingHandle.name = 'chargingHandle';
    upper.add(chargingHandle);
    
    // === LOWER RECEIVER ===
    const lowerGeo = this.getSharedGeometry('mg-lower', () => createRoundedBox(0.075, 0.055, 0.15, 0.006));
    const lower = new THREE.Mesh(lowerGeo, receiverMat);
    lower.position.set(0, -0.04, 0.02);
    weaponGroup.add(lower);
    
    // Magazine well
    const magWellGeo = this.getSharedGeometry('mg-magwell', () => createRoundedBox(0.055, 0.03, 0.065, 0.004));
    const magWell = new THREE.Mesh(magWellGeo, receiverMat);
    magWell.position.set(0, -0.04, 0);
    lower.add(magWell);
    
    // Trigger guard (larger for gloved finger)
    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.025, 0);
    guardShape.lineTo(-0.025, -0.04);
    guardShape.quadraticCurveTo(-0.025, -0.055, -0.008, -0.055);
    guardShape.lineTo(0.015, -0.055);
    guardShape.quadraticCurveTo(0.03, -0.055, 0.03, -0.04);
    guardShape.lineTo(0.03, 0);
    
    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2
    });
    guardGeo.translate(0, 0, -0.0125);
    const guard = new THREE.Mesh(guardGeo, receiverMat);
    guard.position.set(0, -0.015, 0.05);
    lower.add(guard);
    
    // Trigger
    const triggerGeo = this.getSharedGeometry('mg-trigger', () => createTriggerGeometry());
    const trigger = new THREE.Mesh(triggerGeo, accentMat);
    trigger.position.set(0, -0.035, 0.05);
    trigger.name = 'trigger';
    lower.add(trigger);
    
    // Fire selector
    const selectorGeo = this.getSharedGeometry('mg-selector', () => createChamferedCylinder(0.008, 0.008, 0.015, 8));
    const selector = new THREE.Mesh(selectorGeo, accentMat);
    selector.position.set(-0.04, 0, 0.04);
    selector.rotation.z = Math.PI / 2;
    lower.add(selector);
    
    // === PISTOL GRIP ===
    const gripGeo = this.getSharedGeometry('mg-pistol-grip', () => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.025, 0);
      shape.lineTo(0.03, -0.09);
      shape.quadraticCurveTo(0.03, -0.11, 0.015, -0.11);
      shape.lineTo(-0.01, -0.11);
      shape.quadraticCurveTo(-0.02, -0.11, -0.015, -0.09);
      shape.lineTo(0, 0);
      return new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004 });
    });
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.set(-0.0225, -0.05, 0.085);
    grip.rotation.x = -0.1;
    weaponGroup.add(grip);
    
    // === STOCK (adjustable, modern) ===
    const stockTubeGeo = this.getSharedGeometry('mg-stock-tube', () => createChamferedCylinder(0.012, 0.012, 0.14, 8, 0.002));
    const stockTube = new THREE.Mesh(stockTubeGeo, receiverMat);
    stockTube.position.set(0, 0, 0.18);
    stockTube.rotation.x = Math.PI / 2;
    weaponGroup.add(stockTube);
    
    // Stock butt plate
    const buttGeo = this.getSharedGeometry('mg-butt', () => createRoundedBox(0.06, 0.08, 0.02, 0.008));
    const butt = new THREE.Mesh(buttGeo, gripMat);
    butt.position.set(0, -0.01, 0.26);
    weaponGroup.add(butt);
    
    // Cheek rest
    const cheekGeo = this.getSharedGeometry('mg-cheek', () => createRoundedBox(0.035, 0.025, 0.06, 0.006));
    const cheek = new THREE.Mesh(cheekGeo, gripMat);
    cheek.position.set(0, 0.025, 0.2);
    weaponGroup.add(cheek);
    
    // === BARREL & HANDGUARD ===
    const barrelGeo = this.getSharedGeometry('mg-barrel', () => createChamferedCylinder(0.012, 0.012, 0.3, 12, 0.002));
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.005, -0.26);
    barrel.rotation.x = Math.PI / 2;
    weaponGroup.add(barrel);
    
    // Flash hider (muzzle device)
    const flashHiderGeo = this.getSharedGeometry('mg-flash-hider', () => {
      const geo = createChamferedCylinder(0.016, 0.014, 0.04, 6, 0.002);
      return geo;
    });
    const flashHider = new THREE.Mesh(flashHiderGeo, barrelMat);
    flashHider.position.set(0, 0.005, -0.43);
    flashHider.rotation.x = Math.PI / 2;
    weaponGroup.add(flashHider);
    
    // Handguard (M-LOK style)
    const handguardGeo = this.getSharedGeometry('mg-handguard', () => {
      // Octagonal profile
      const shape = new THREE.Shape();
      const r = 0.035;
      const sides = 8;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2 - Math.PI / 8;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      
      // Inner cutout
      const hole = new THREE.Path();
      const ri = 0.025;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2 - Math.PI / 8;
        const x = Math.cos(angle) * ri;
        const y = Math.sin(angle) * ri;
        if (i === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      }
      hole.closePath();
      shape.holes.push(hole);
      
      return new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
    });
    const handguard = new THREE.Mesh(handguardGeo, handguardMat);
    handguard.position.set(0, 0.005, -0.11);
    handguard.rotation.x = -Math.PI / 2;
    weaponGroup.add(handguard);
    
    // M-LOK slots
    const slotGeo = this.getSharedGeometry('mg-mlok-slot', () => new THREE.BoxGeometry(0.004, 0.025, 0.012));
    const slotPositions = [
      { x: 0, y: -0.038, angles: [0, 1, 2, 3] },
      { x: 0.038, y: 0, angles: [0, 1, 2, 3] },
      { x: -0.038, y: 0, angles: [0, 1, 2, 3] },
    ];
    for (const pos of slotPositions) {
      for (const idx of pos.angles) {
        const slot = new THREE.Mesh(slotGeo, accentMat);
        slot.position.set(pos.x, pos.y, -0.14 - idx * 0.035);
        handguard.add(slot);
      }
    }
    
    // === MAGAZINE ===
    const magazineGroup = new THREE.Group();
    magazineGroup.name = 'magazine';
    
    const magGeo = this.getSharedGeometry('mg-magazine', () => createMagazineGeometry(0.05, 0.14, 0.03));
    const magazine = new THREE.Mesh(magGeo, receiverMat);
    // Slight curve
    magazine.rotation.x = 0.1;
    magazineGroup.add(magazine);
    
    // Magazine base
    const magBaseGeo = this.getSharedGeometry('mg-mag-base', () => createRoundedBox(0.055, 0.01, 0.035, 0.003));
    const magBase = new THREE.Mesh(magBaseGeo, accentMat);
    magBase.position.set(0, -0.075, 0.01);
    magazineGroup.add(magBase);
    
    magazineGroup.position.set(0, -0.11, 0.02);
    weaponGroup.add(magazineGroup);
    
    // === SIGHTS ===
    // Front sight on gas block
    const frontSightGeo = this.getSharedGeometry('mg-front-sight', () => createSightGeometry('front', 0.006, 0.015));
    const frontSight = new THREE.Mesh(frontSightGeo, sightMat);
    frontSight.position.set(0, 0.05, -0.3);
    weaponGroup.add(frontSight);
    
    // Rear sight (flip-up style on rail)
    const rearSightGeo = this.getSharedGeometry('mg-rear-sight', () => createSightGeometry('rear', 0.015, 0.012));
    const rearSight = new THREE.Mesh(rearSightGeo, sightMat);
    rearSight.position.set(0, 0.05, 0.03);
    weaponGroup.add(rearSight);
    
    // === MUZZLE FLASH SPRITE ===
    const flashMat = new THREE.SpriteMaterial({
      map: getMuzzleFlashTexture(),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const muzzleFlash = new THREE.Sprite(flashMat);
    muzzleFlash.scale.set(0.2, 0.2, 1);
    muzzleFlash.position.set(0, 0.005, -0.48);
    muzzleFlash.name = 'muzzleFlash';
    weaponGroup.add(muzzleFlash);
    
    // === OPTIONAL: HAND ===
    const hand = createHandGeometry();
    hand.position.set(0, -0.06, 0.1);
    hand.rotation.set(0.15, 0, 0);
    hand.scale.set(0.9, 0.9, 0.9);
    weaponGroup.add(hand);
    
    // Store parts references
    const parts: MachineGunParts = {
      bolt,
      chargingHandle,
      trigger,
      magazine: magazineGroup,
      muzzleFlash,
      dustCover
    };
    weaponGroup.userData.parts = parts;
    
    // Scale for first-person view
    weaponGroup.scale.set(2, 2, 2);
    
    return weaponGroup;
  }
  
  private static getSharedGeometry(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    if (!this.sharedGeometries.has(key)) {
      this.sharedGeometries.set(key, factory());
    }
    return this.sharedGeometries.get(key)!;
  }
  
  private static getSharedMaterial(key: string, factory: () => THREE.Material): THREE.Material {
    if (!this.sharedMaterials.has(key)) {
      this.sharedMaterials.set(key, factory());
    }
    return this.sharedMaterials.get(key)!;
  }

  static getBarrelTipOffset(): number {
    return 1.1; // Longer barrel than pistol
  }
  
  /** Update fire animation. Returns true if shell should be ejected. */
  static updateFireAnimation(group: THREE.Group, dt: number): boolean {
    const state = group.userData.animState as MachineGunAnimState;
    const parts = group.userData.parts as MachineGunParts;
    if (!state || !parts) return false;
    
    let ejectShell = false;
    
    // Bolt cycle (very fast for automatic fire)
    if (state.boltOffset > 0) {
      const wasBack = state.boltOffset > 0.6;
      state.boltOffset = Math.max(0, state.boltOffset - dt * 20);
      if (wasBack && state.boltOffset <= 0.6) {
        ejectShell = true;
      }
    }
    
    // Dust cover stays open while firing
    if (state.dustCoverOpen > 0 && state.boltOffset === 0) {
      state.dustCoverOpen = Math.max(0, state.dustCoverOpen - dt * 3);
    }
    
    // Trigger return
    if (state.triggerPull > 0 && state.boltOffset < 0.2) {
      state.triggerPull = Math.max(0, state.triggerPull - dt * 10);
    }
    
    // Muzzle flash decay
    if (state.muzzleFlashIntensity > 0) {
      state.muzzleFlashIntensity = Math.max(0, state.muzzleFlashIntensity - dt * 30);
    }
    
    // Apply to meshes
    parts.bolt.position.z = 0.02 + state.boltOffset * 0.04;
    parts.chargingHandle.position.z = 0.1 + state.boltOffset * 0.04;
    parts.trigger.rotation.x = -state.triggerPull * 0.25;
    parts.dustCover.rotation.x = state.dustCoverOpen * 1.2;
    (parts.muzzleFlash.material as THREE.SpriteMaterial).opacity = state.muzzleFlashIntensity;
    
    return ejectShell;
  }
  
  /** Trigger a fire event */
  static triggerFire(group: THREE.Group): void {
    const state = group.userData.animState as MachineGunAnimState;
    if (!state || state.reloading) return;
    
    state.boltOffset = 1;
    state.triggerPull = 1;
    state.dustCoverOpen = 1;
    state.muzzleFlashIntensity = 1;
  }
  
  /** Update reload animation. Returns reload phase. */
  static updateReloadAnimation(group: THREE.Group, dt: number): string {
    const state = group.userData.animState as MachineGunAnimState;
    const parts = group.userData.parts as MachineGunParts;
    if (!state || !parts || !state.reloading) return 'idle';
    
    state.reloadTimer += dt;
    
    // Phase timings (total ~2s for rifle)
    const MAG_OUT_TIME = 0.4;
    const MAG_IN_TIME = 1.2;
    const CHARGE_TIME = 1.7;
    const TOTAL_TIME = 2.0;
    
    if (state.reloadTimer < MAG_OUT_TIME) {
      state.reloadPhase = 'mag-out';
      state.magazineOffset = state.reloadTimer / MAG_OUT_TIME;
    } else if (state.reloadTimer < MAG_IN_TIME) {
      state.reloadPhase = 'mag-in';
      const t = (state.reloadTimer - MAG_OUT_TIME) / (MAG_IN_TIME - MAG_OUT_TIME);
      state.magazineOffset = 1 - t;
    } else if (state.reloadTimer < CHARGE_TIME) {
      state.reloadPhase = 'charge';
      state.magazineOffset = 0;
      const t = (state.reloadTimer - MAG_IN_TIME) / (CHARGE_TIME - MAG_IN_TIME);
      state.boltOffset = Math.sin(t * Math.PI) * 0.9;
      state.dustCoverOpen = 1;
    } else if (state.reloadTimer >= TOTAL_TIME) {
      state.reloading = false;
      state.reloadPhase = 'idle';
      state.reloadTimer = 0;
      state.boltOffset = 0;
      state.magazineOffset = 0;
      state.dustCoverOpen = 0;
    }
    
    // Apply
    parts.magazine.position.y = -0.11 - state.magazineOffset * 0.2;
    parts.bolt.position.z = 0.02 + state.boltOffset * 0.04;
    parts.chargingHandle.position.z = 0.1 + state.boltOffset * 0.04;
    parts.dustCover.rotation.x = state.dustCoverOpen * 1.2;
    
    return state.reloadPhase;
  }
  
  /** Start reload animation */
  static triggerReload(group: THREE.Group): boolean {
    const state = group.userData.animState as MachineGunAnimState;
    if (!state || state.reloading) return false;
    
    state.reloading = true;
    state.reloadTimer = 0;
    state.reloadPhase = 'mag-out';
    return true;
  }
  
  /** Check if currently reloading */
  static isReloading(group: THREE.Group): boolean {
    const state = group.userData.animState as MachineGunAnimState;
    return state?.reloading ?? false;
  }
  
  /** Get reload duration in seconds */
  static getReloadDuration(): number {
    return 2.0;
  }
}
