/**
 * PistolModel - Professional anime-style pistol with animations
 * 
 * Features:
 * - Bevelled/rounded geometry with proper silhouette
 * - Moving parts: slide, trigger, hammer, magazine
 * - Procedural textures for wear and grip stippling
 * - Fire animation: slide cycle, recoil, muzzle flash
 * - Reload animation: magazine out/in, slide pull
 */

import * as THREE from 'three';
import {
  createRoundedBox,
  createSlideProfile,
  createTriggerGeometry,
  createMagazineGeometry,
  createSightGeometry,
  createChamferedCylinder,
  createHandGeometry
} from './WeaponGeometry';
import { getMetalWearTexture, getGripStipplingTexture, getMuzzleFlashTexture } from './WeaponTextures';

export interface PistolParts {
  slide: THREE.Mesh;
  trigger: THREE.Mesh;
  hammer: THREE.Mesh;
  magazine: THREE.Group;
  muzzleFlash: THREE.Sprite;
  ejectionPort: THREE.Object3D;
}

export interface PistolAnimState {
  slideOffset: number;      // 0 = forward, 1 = full back
  triggerPull: number;      // 0 = rest, 1 = pulled
  hammerCock: number;       // 0 = down, 1 = cocked
  magazineOffset: number;   // 0 = seated, 1 = dropped
  muzzleFlashIntensity: number;
  reloading: boolean;
  reloadPhase: 'idle' | 'mag-out' | 'mag-in' | 'slide-pull';
  reloadTimer: number;
}

// Color palette: gunmetal grey with silver highlights, black grip
const COLORS = {
  body: 0x3a3a3a,      // Lighter grey for main body
  slide: 0x454545,     // Silver-grey slide
  accent: 0x5a5a5a,    // Lighter accents
  grip: 0x1a1a1a,      // Keep grip dark
  sight: 0x00ff44,     // Bright green sights
  brass: 0xd4a84b
};

export class PistolModel {
  private static sharedGeometries: Map<string, THREE.BufferGeometry> = new Map();
  private static sharedMaterials: Map<string, THREE.Material> = new Map();

  static create(): THREE.Group {
    const weaponGroup = new THREE.Group();
    weaponGroup.userData.weaponType = 'pistol';
    
    // Initialize animation state
    const animState: PistolAnimState = {
      slideOffset: 0,
      triggerPull: 0,
      hammerCock: 1, // Start cocked
      magazineOffset: 0,
      muzzleFlashIntensity: 0,
      reloading: false,
      reloadPhase: 'idle',
      reloadTimer: 0
    };
    weaponGroup.userData.animState = animState;
    
    // Get or create shared materials
    const bodyMat = this.getSharedMaterial('pistol-body', () => 
      new THREE.MeshStandardMaterial({
        color: COLORS.body,
        metalness: 0.85,
        roughness: 0.25,
        map: getMetalWearTexture()
      })
    );
    
    const slideMat = this.getSharedMaterial('pistol-slide', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.slide,
        metalness: 0.9,
        roughness: 0.2,
        map: getMetalWearTexture()
      })
    );
    
    const gripMat = this.getSharedMaterial('pistol-grip', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.grip,
        metalness: 0.1,
        roughness: 0.9,
        map: getGripStipplingTexture()
      })
    );
    
    const accentMat = this.getSharedMaterial('pistol-accent', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.accent,
        metalness: 0.7,
        roughness: 0.3
      })
    );
    
    const sightMat = this.getSharedMaterial('pistol-sight', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.sight,
        metalness: 0.3,
        roughness: 0.5,
        emissive: COLORS.sight,
        emissiveIntensity: 0.8
      })
    );
    
    // === SLIDE (top, moves during fire) ===
    const slideGeo = this.getSharedGeometry('pistol-slide', () => createSlideProfile(0.19, 0.055, 0.075));
    const slide = new THREE.Mesh(slideGeo, slideMat);
    slide.position.set(0, 0.025, -0.03);
    slide.name = 'slide';
    weaponGroup.add(slide);
    
    // Slide serrations (rear)
    const serrationGeo = this.getSharedGeometry('pistol-serration', () => {
      const geo = new THREE.BoxGeometry(0.07, 0.003, 0.04);
      return geo;
    });
    for (let i = 0; i < 8; i++) {
      const serration = new THREE.Mesh(serrationGeo, accentMat);
      serration.position.set(0, 0.054, 0.04 + i * 0.005);
      slide.add(serration);
    }
    
    // Ejection port (opening in slide)
    const ejectionPort = new THREE.Object3D();
    ejectionPort.position.set(0.02, 0.03, 0);
    ejectionPort.name = 'ejectionPort';
    slide.add(ejectionPort);
    
    // Barrel (visible through slide)
    const barrelGeo = this.getSharedGeometry('pistol-barrel', () => createChamferedCylinder(0.012, 0.012, 0.08, 12, 0.002));
    const barrel = new THREE.Mesh(barrelGeo, bodyMat);
    barrel.position.set(0, 0, -0.14);
    barrel.rotation.x = Math.PI / 2;
    weaponGroup.add(barrel);
    
    // === FRAME (lower, fixed) ===
    const frameGeo = this.getSharedGeometry('pistol-frame', () => createRoundedBox(0.065, 0.045, 0.14, 0.006));
    const frame = new THREE.Mesh(frameGeo, bodyMat);
    frame.position.set(0, -0.02, 0);
    weaponGroup.add(frame);
    
    // Trigger guard
    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.025, 0);
    guardShape.lineTo(-0.025, -0.035);
    guardShape.quadraticCurveTo(-0.025, -0.05, -0.01, -0.05);
    guardShape.lineTo(0.01, -0.05);
    guardShape.quadraticCurveTo(0.025, -0.05, 0.025, -0.035);
    guardShape.lineTo(0.025, 0);
    
    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2
    });
    guardGeo.translate(0, 0, -0.01);
    const guard = new THREE.Mesh(guardGeo, bodyMat);
    guard.position.set(0, -0.02, 0.02);
    weaponGroup.add(guard);
    
    // Trigger
    const triggerGeo = this.getSharedGeometry('pistol-trigger', () => createTriggerGeometry());
    const trigger = new THREE.Mesh(triggerGeo, accentMat);
    trigger.position.set(0, -0.035, 0.02);
    trigger.name = 'trigger';
    weaponGroup.add(trigger);
    
    // === GRIP ===
    const gripGeo = this.getSharedGeometry('pistol-grip', () => createRoundedBox(0.055, 0.12, 0.05, 0.008));
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.set(0, -0.1, 0.045);
    grip.rotation.x = 0.15; // Slight angle
    weaponGroup.add(grip);
    
    // Grip panels (textured sides)
    const panelGeo = this.getSharedGeometry('pistol-panel', () => new THREE.PlaneGeometry(0.045, 0.1));
    const leftPanel = new THREE.Mesh(panelGeo, gripMat);
    leftPanel.position.set(-0.028, 0, 0);
    leftPanel.rotation.y = -Math.PI / 2;
    grip.add(leftPanel);
    
    const rightPanel = new THREE.Mesh(panelGeo, gripMat);
    rightPanel.position.set(0.028, 0, 0);
    rightPanel.rotation.y = Math.PI / 2;
    grip.add(rightPanel);
    
    // === HAMMER ===
    const hammerGeo = this.getSharedGeometry('pistol-hammer', () => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.015, 0);
      shape.lineTo(0.018, 0.02);
      shape.lineTo(0.012, 0.025);
      shape.lineTo(0, 0.02);
      shape.closePath();
      return new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false });
    });
    const hammer = new THREE.Mesh(hammerGeo, accentMat);
    hammer.position.set(0, 0.01, 0.065);
    hammer.name = 'hammer';
    weaponGroup.add(hammer);
    
    // === MAGAZINE ===
    const magazineGroup = new THREE.Group();
    magazineGroup.name = 'magazine';
    
    const magGeo = this.getSharedGeometry('pistol-magazine', () => createMagazineGeometry(0.045, 0.08, 0.035));
    const magazine = new THREE.Mesh(magGeo, bodyMat);
    magazineGroup.add(magazine);
    
    // Magazine base plate (visible accent)
    const basePlateGeo = this.getSharedGeometry('pistol-baseplate', () => createRoundedBox(0.05, 0.008, 0.038, 0.002));
    const basePlate = new THREE.Mesh(basePlateGeo, accentMat);
    basePlate.position.set(0, -0.044, 0);
    magazineGroup.add(basePlate);
    
    magazineGroup.position.set(0, -0.1, 0.045);
    weaponGroup.add(magazineGroup);
    
    // === SIGHTS ===
    const frontSightGeo = this.getSharedGeometry('pistol-front-sight', () => createSightGeometry('front', 0.008, 0.012));
    const frontSight = new THREE.Mesh(frontSightGeo, sightMat);
    frontSight.position.set(0, 0.058, -0.11);
    slide.add(frontSight);
    
    const rearSightGeo = this.getSharedGeometry('pistol-rear-sight', () => createSightGeometry('rear', 0.018, 0.01));
    const rearSight = new THREE.Mesh(rearSightGeo, sightMat);
    rearSight.position.set(0, 0.058, 0.04);
    slide.add(rearSight);
    
    // === MUZZLE FLASH SPRITE ===
    const flashMat = new THREE.SpriteMaterial({
      map: getMuzzleFlashTexture(),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const muzzleFlash = new THREE.Sprite(flashMat);
    muzzleFlash.scale.set(0.15, 0.15, 1);
    muzzleFlash.position.set(0, 0.01, -0.2);
    muzzleFlash.name = 'muzzleFlash';
    weaponGroup.add(muzzleFlash);
    
    // === OPTIONAL: HAND ===
    const hand = createHandGeometry();
    hand.position.set(0, -0.08, 0.06);
    hand.rotation.set(0.2, 0, 0);
    hand.scale.set(0.9, 0.9, 0.9);
    weaponGroup.add(hand);
    
    // Store parts references
    const parts: PistolParts = {
      slide,
      trigger,
      hammer,
      magazine: magazineGroup,
      muzzleFlash,
      ejectionPort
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
    return 0.5; // Distance from weapon center to muzzle in world units (after 2x scale)
  }
  
  /** 
   * Update fire animation. Call each frame with dt.
   * Returns true if shell should be ejected this frame.
   */
  static updateFireAnimation(group: THREE.Group, dt: number): boolean {
    const state = group.userData.animState as PistolAnimState;
    const parts = group.userData.parts as PistolParts;
    if (!state || !parts) return false;
    
    let ejectShell = false;
    
    // Slide return spring (fast out, slower return)
    if (state.slideOffset > 0) {
      const wasBack = state.slideOffset > 0.7;
      state.slideOffset = Math.max(0, state.slideOffset - dt * 12);
      if (wasBack && state.slideOffset <= 0.7) {
        ejectShell = true;
      }
    }
    
    // Trigger return
    if (state.triggerPull > 0 && state.slideOffset < 0.3) {
      state.triggerPull = Math.max(0, state.triggerPull - dt * 8);
    }
    
    // Muzzle flash decay
    if (state.muzzleFlashIntensity > 0) {
      state.muzzleFlashIntensity = Math.max(0, state.muzzleFlashIntensity - dt * 25);
    }
    
    // Apply to meshes
    parts.slide.position.z = -0.03 + state.slideOffset * 0.035;
    parts.trigger.rotation.x = -state.triggerPull * 0.3;
    parts.hammer.rotation.x = -state.hammerCock * 0.5;
    (parts.muzzleFlash.material as THREE.SpriteMaterial).opacity = state.muzzleFlashIntensity;
    
    return ejectShell;
  }
  
  /** Trigger a fire event */
  static triggerFire(group: THREE.Group): void {
    const state = group.userData.animState as PistolAnimState;
    if (!state || state.reloading) return;
    
    state.slideOffset = 1;
    state.triggerPull = 1;
    state.hammerCock = 0;
    state.muzzleFlashIntensity = 1;
    
    // Hammer recocks when slide returns
    setTimeout(() => {
      if (state) state.hammerCock = 1;
    }, 80);
  }
  
  /**
   * Update reload animation. Returns reload phase.
   */
  static updateReloadAnimation(group: THREE.Group, dt: number): string {
    const state = group.userData.animState as PistolAnimState;
    const parts = group.userData.parts as PistolParts;
    if (!state || !parts || !state.reloading) return 'idle';
    
    state.reloadTimer += dt;
    
    // Phase timings (total ~1.5s)
    const MAG_OUT_TIME = 0.3;
    const MAG_IN_TIME = 0.8;
    const SLIDE_PULL_TIME = 1.2;
    const TOTAL_TIME = 1.5;
    
    if (state.reloadTimer < MAG_OUT_TIME) {
      // Magazine dropping
      state.reloadPhase = 'mag-out';
      state.magazineOffset = state.reloadTimer / MAG_OUT_TIME;
    } else if (state.reloadTimer < MAG_IN_TIME) {
      // New magazine coming in
      state.reloadPhase = 'mag-in';
      const t = (state.reloadTimer - MAG_OUT_TIME) / (MAG_IN_TIME - MAG_OUT_TIME);
      state.magazineOffset = 1 - t;
    } else if (state.reloadTimer < SLIDE_PULL_TIME) {
      // Slide pull
      state.reloadPhase = 'slide-pull';
      state.magazineOffset = 0;
      const t = (state.reloadTimer - MAG_IN_TIME) / (SLIDE_PULL_TIME - MAG_IN_TIME);
      state.slideOffset = Math.sin(t * Math.PI) * 0.8;
    } else if (state.reloadTimer >= TOTAL_TIME) {
      // Done
      state.reloading = false;
      state.reloadPhase = 'idle';
      state.reloadTimer = 0;
      state.slideOffset = 0;
      state.magazineOffset = 0;
      state.hammerCock = 1;
    }
    
    // Apply magazine offset
    parts.magazine.position.y = -0.1 - state.magazineOffset * 0.15;
    parts.slide.position.z = -0.03 + state.slideOffset * 0.035;
    
    return state.reloadPhase;
  }
  
  /** Start reload animation */
  static triggerReload(group: THREE.Group): boolean {
    const state = group.userData.animState as PistolAnimState;
    if (!state || state.reloading) return false;
    
    state.reloading = true;
    state.reloadTimer = 0;
    state.reloadPhase = 'mag-out';
    return true;
  }
  
  /** Check if currently reloading */
  static isReloading(group: THREE.Group): boolean {
    const state = group.userData.animState as PistolAnimState;
    return state?.reloading ?? false;
  }
  
  /** Get reload duration in seconds */
  static getReloadDuration(): number {
    return 1.5;
  }
}
