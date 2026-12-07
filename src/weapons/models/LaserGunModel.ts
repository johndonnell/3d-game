/**
 * LaserGunModel - Futuristic anime-style energy weapon with animations
 * 
 * Features:
 * - Sleek sci-fi design with bevelled/curved geometry
 * - Glowing energy coils and cell that bloom
 * - Emissive accents that pulse
 * - Fire animation: energy buildup, beam flash
 * - Reload animation: energy cell swap, charging sequence
 */

import * as THREE from 'three';
import {
  createRoundedBox,
  createChamferedCylinder,
  createTriggerGeometry,
  createHandGeometry
} from './WeaponGeometry';
import { getMetalWearTexture, getGripStipplingTexture, getEnergyGlowTexture } from './WeaponTextures';

export interface LaserGunParts {
  energyCell: THREE.Group;
  coils: THREE.Mesh[];
  trigger: THREE.Mesh;
  muzzleGlow: THREE.Mesh;
  chargeIndicator: THREE.Mesh;
  ventPanels: THREE.Mesh[];
}

export interface LaserGunAnimState {
  energyCharge: number;      // 0-1, current charge level
  triggerPull: number;       // 0 = rest, 1 = pulled
  cellOffset: number;        // 0 = seated, 1 = ejected
  muzzleGlowIntensity: number;
  coilPulse: number;         // Phase for pulsing coils
  ventOpen: number;          // 0 = closed, 1 = open (heat venting)
  reloading: boolean;
  reloadPhase: 'idle' | 'cell-out' | 'cell-in' | 'charge';
  reloadTimer: number;
}

// Color palette: sleek white/grey with cyan energy accents
const COLORS = {
  body: 0x3a3a3a,
  bodyLight: 0x4a4a4a,
  accent: 0x2a2a2a,
  grip: 0x1a1a1a,
  energy: 0x00ffff,
  energySecondary: 0x00aaff,
  indicator: 0x00ff88,
  hot: 0xff4400
};

export class LaserGunModel {
  private static sharedGeometries: Map<string, THREE.BufferGeometry> = new Map();
  private static sharedMaterials: Map<string, THREE.Material> = new Map();

  static create(): THREE.Group {
    const weaponGroup = new THREE.Group();
    weaponGroup.userData.weaponType = 'laser-gun';
    
    // Initialize animation state
    const animState: LaserGunAnimState = {
      energyCharge: 1,
      triggerPull: 0,
      cellOffset: 0,
      muzzleGlowIntensity: 0,
      coilPulse: 0,
      ventOpen: 0,
      reloading: false,
      reloadPhase: 'idle',
      reloadTimer: 0
    };
    weaponGroup.userData.animState = animState;
    
    // Get or create shared materials
    const bodyMat = this.getSharedMaterial('laser-body', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.body,
        metalness: 0.7,
        roughness: 0.25,
        map: getMetalWearTexture()
      })
    );
    
    const bodyLightMat = this.getSharedMaterial('laser-body-light', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.bodyLight,
        metalness: 0.75,
        roughness: 0.2
      })
    );
    
    const accentMat = this.getSharedMaterial('laser-accent', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.accent,
        metalness: 0.8,
        roughness: 0.3
      })
    );
    
    const gripMat = this.getSharedMaterial('laser-grip', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.grip,
        metalness: 0.1,
        roughness: 0.9,
        map: getGripStipplingTexture()
      })
    );
    
    const energyMat = this.getSharedMaterial('laser-energy', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.energy,
        emissive: COLORS.energy,
        emissiveIntensity: 2,
        transparent: true,
        opacity: 0.9
      })
    );
    
    const energySecondaryMat = this.getSharedMaterial('laser-energy-secondary', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.energySecondary,
        emissive: COLORS.energySecondary,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.8
      })
    );
    
    const indicatorMat = this.getSharedMaterial('laser-indicator', () =>
      new THREE.MeshStandardMaterial({
        color: COLORS.indicator,
        emissive: COLORS.indicator,
        emissiveIntensity: 1
      })
    );
    
    // === MAIN BODY (sleek, angular) ===
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(0, -0.03);
    bodyShape.lineTo(0.035, -0.025);
    bodyShape.lineTo(0.04, 0.02);
    bodyShape.lineTo(0.035, 0.035);
    bodyShape.lineTo(-0.035, 0.035);
    bodyShape.lineTo(-0.04, 0.02);
    bodyShape.lineTo(-0.035, -0.025);
    bodyShape.closePath();
    
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2
    });
    bodyGeo.translate(0, 0, -0.11);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0, -0.02);
    weaponGroup.add(body);
    
    // Top shroud (angular)
    const shroudShape = new THREE.Shape();
    shroudShape.moveTo(-0.025, 0);
    shroudShape.lineTo(0.025, 0);
    shroudShape.lineTo(0.02, 0.02);
    shroudShape.lineTo(-0.02, 0.02);
    shroudShape.closePath();
    
    const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1
    });
    shroudGeo.translate(0, 0, -0.08);
    const shroud = new THREE.Mesh(shroudGeo, bodyLightMat);
    shroud.position.set(0, 0.04, -0.04);
    weaponGroup.add(shroud);
    
    // === ENERGY COILS (visible through body) ===
    const coils: THREE.Mesh[] = [];
    const coilGeo = this.getSharedGeometry('laser-coil', () => {
      // Torus coil
      return new THREE.TorusGeometry(0.018, 0.004, 8, 16);
    });
    
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(coilGeo, energyMat.clone());
      coil.position.set(0, 0.005, -0.14 + i * 0.03);
      coil.rotation.y = Math.PI / 2;
      coil.name = `coil${i}`;
      weaponGroup.add(coil);
      coils.push(coil);
    }
    
    // Energy conduit running along body
    const conduitGeo = this.getSharedGeometry('laser-conduit', () => 
      createChamferedCylinder(0.006, 0.006, 0.12, 8, 0.001)
    );
    const conduitLeft = new THREE.Mesh(conduitGeo, energySecondaryMat);
    conduitLeft.position.set(-0.028, 0.005, -0.1);
    conduitLeft.rotation.x = Math.PI / 2;
    weaponGroup.add(conduitLeft);
    
    const conduitRight = new THREE.Mesh(conduitGeo, energySecondaryMat);
    conduitRight.position.set(0.028, 0.005, -0.1);
    conduitRight.rotation.x = Math.PI / 2;
    weaponGroup.add(conduitRight);
    
    // === BARREL/EMITTER ===
    const emitterGeo = this.getSharedGeometry('laser-emitter', () => {
      const shape = new THREE.Shape();
      const r = 0.02;
      shape.moveTo(r, 0);
      for (let i = 1; i <= 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      return new THREE.ExtrudeGeometry(shape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 1
      });
    });
    const emitter = new THREE.Mesh(emitterGeo, bodyLightMat);
    emitter.position.set(0, 0.005, -0.19);
    emitter.rotation.x = -Math.PI / 2;
    emitter.rotation.z = Math.PI / 6;
    weaponGroup.add(emitter);
    
    // Emitter inner glow
    const innerGlowGeo = this.getSharedGeometry('laser-inner-glow', () => 
      createChamferedCylinder(0.012, 0.014, 0.04, 6, 0.001)
    );
    const muzzleGlow = new THREE.Mesh(innerGlowGeo, energyMat.clone());
    muzzleGlow.position.set(0, 0.005, -0.21);
    muzzleGlow.rotation.x = Math.PI / 2;
    muzzleGlow.name = 'muzzleGlow';
    weaponGroup.add(muzzleGlow);
    
    // === ENERGY CELL (removable, glowing) ===
    const energyCellGroup = new THREE.Group();
    energyCellGroup.name = 'energyCell';
    
    // Cell body
    const cellGeo = this.getSharedGeometry('laser-cell', () => createRoundedBox(0.04, 0.08, 0.025, 0.005));
    const cell = new THREE.Mesh(cellGeo, bodyLightMat);
    energyCellGroup.add(cell);
    
    // Cell energy core (glowing)
    const coreGeo = this.getSharedGeometry('laser-cell-core', () => createRoundedBox(0.025, 0.055, 0.015, 0.003));
    const core = new THREE.Mesh(coreGeo, energyMat.clone());
    core.name = 'cellCore';
    energyCellGroup.add(core);
    
    // Cell terminals
    const terminalGeo = this.getSharedGeometry('laser-terminal', () => 
      createChamferedCylinder(0.004, 0.004, 0.01, 6, 0.001)
    );
    const terminal1 = new THREE.Mesh(terminalGeo, accentMat);
    terminal1.position.set(0, 0.025, 0.015);
    terminal1.rotation.x = Math.PI / 2;
    energyCellGroup.add(terminal1);
    
    const terminal2 = new THREE.Mesh(terminalGeo, accentMat);
    terminal2.position.set(0, -0.025, 0.015);
    terminal2.rotation.x = Math.PI / 2;
    energyCellGroup.add(terminal2);
    
    energyCellGroup.position.set(0, -0.07, 0.03);
    weaponGroup.add(energyCellGroup);
    
    // === GRIP ===
    const gripGeo = this.getSharedGeometry('laser-grip', () => {
      const shape = new THREE.Shape();
      shape.moveTo(-0.025, 0);
      shape.lineTo(0.025, 0);
      shape.lineTo(0.028, -0.1);
      shape.quadraticCurveTo(0.028, -0.115, 0.015, -0.115);
      shape.lineTo(-0.015, -0.115);
      shape.quadraticCurveTo(-0.028, -0.115, -0.028, -0.1);
      shape.closePath();
      return new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
    });
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.set(0, -0.03, 0.045);
    grip.rotation.x = 0.1;
    weaponGroup.add(grip);
    
    // === TRIGGER ASSEMBLY ===
    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.02, 0);
    guardShape.lineTo(-0.02, -0.03);
    guardShape.quadraticCurveTo(-0.02, -0.04, -0.01, -0.04);
    guardShape.lineTo(0.01, -0.04);
    guardShape.quadraticCurveTo(0.02, -0.04, 0.02, -0.03);
    guardShape.lineTo(0.02, 0);
    
    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1
    });
    guardGeo.translate(0, 0, -0.009);
    const guard = new THREE.Mesh(guardGeo, bodyMat);
    guard.position.set(0, -0.02, 0.02);
    weaponGroup.add(guard);
    
    // Trigger (sleek, curved)
    const triggerGeo = this.getSharedGeometry('laser-trigger', () => createTriggerGeometry());
    const trigger = new THREE.Mesh(triggerGeo, accentMat);
    trigger.position.set(0, -0.03, 0.02);
    trigger.name = 'trigger';
    weaponGroup.add(trigger);
    
    // === CHARGE INDICATOR ===
    const indicatorGeo = this.getSharedGeometry('laser-indicator', () => 
      new THREE.BoxGeometry(0.004, 0.025, 0.004)
    );
    const chargeIndicator = new THREE.Mesh(indicatorGeo, indicatorMat.clone());
    chargeIndicator.position.set(-0.042, 0.015, 0);
    chargeIndicator.name = 'chargeIndicator';
    weaponGroup.add(chargeIndicator);
    
    // === VENT PANELS ===
    const ventPanels: THREE.Mesh[] = [];
    const ventGeo = this.getSharedGeometry('laser-vent', () => 
      new THREE.BoxGeometry(0.003, 0.015, 0.025)
    );
    
    for (let i = 0; i < 3; i++) {
      const vent = new THREE.Mesh(ventGeo, accentMat);
      vent.position.set(0.042, 0.005, -0.08 + i * 0.03);
      vent.name = `vent${i}`;
      weaponGroup.add(vent);
      ventPanels.push(vent);
    }
    
    // === OPTIONAL: HAND ===
    const hand = createHandGeometry();
    hand.position.set(0, -0.08, 0.06);
    hand.rotation.set(0.15, 0, 0);
    hand.scale.set(0.9, 0.9, 0.9);
    weaponGroup.add(hand);
    
    // Store parts references
    const parts: LaserGunParts = {
      energyCell: energyCellGroup,
      coils,
      trigger,
      muzzleGlow,
      chargeIndicator,
      ventPanels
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
    return 0.55;
  }
  
  /** Update fire animation and idle pulsing */
  static updateFireAnimation(group: THREE.Group, dt: number): boolean {
    const state = group.userData.animState as LaserGunAnimState;
    const parts = group.userData.parts as LaserGunParts;
    if (!state || !parts) return false;
    
    // Coil pulse animation (always running)
    state.coilPulse += dt * 3;
    for (let i = 0; i < parts.coils.length; i++) {
      const coil = parts.coils[i];
      const mat = coil.material as THREE.MeshStandardMaterial;
      const pulse = Math.sin(state.coilPulse + i * 0.5) * 0.5 + 0.5;
      mat.emissiveIntensity = 1.5 + pulse * state.energyCharge;
    }
    
    // Muzzle glow decay
    if (state.muzzleGlowIntensity > 0) {
      state.muzzleGlowIntensity = Math.max(0, state.muzzleGlowIntensity - dt * 8);
    }
    
    // Trigger return
    if (state.triggerPull > 0) {
      state.triggerPull = Math.max(0, state.triggerPull - dt * 6);
    }
    
    // Vent close
    if (state.ventOpen > 0 && state.muzzleGlowIntensity < 0.3) {
      state.ventOpen = Math.max(0, state.ventOpen - dt * 2);
    }
    
    // Apply to meshes
    parts.trigger.rotation.x = -state.triggerPull * 0.3;
    
    const muzzleMat = parts.muzzleGlow.material as THREE.MeshStandardMaterial;
    muzzleMat.emissiveIntensity = 2 + state.muzzleGlowIntensity * 5;
    muzzleMat.opacity = 0.5 + state.muzzleGlowIntensity * 0.5;
    
    // Charge indicator
    const indMat = parts.chargeIndicator.material as THREE.MeshStandardMaterial;
    indMat.emissiveIntensity = state.energyCharge;
    parts.chargeIndicator.scale.y = Math.max(0.1, state.energyCharge);
    
    // Vent panels
    for (const vent of parts.ventPanels) {
      vent.rotation.z = state.ventOpen * 0.5;
    }
    
    return false; // Laser gun doesn't eject shells
  }
  
  /** Trigger a fire event */
  static triggerFire(group: THREE.Group): void {
    const state = group.userData.animState as LaserGunAnimState;
    if (!state || state.reloading) return;
    
    state.triggerPull = 1;
    state.muzzleGlowIntensity = 1;
    state.ventOpen = 1;
    
    // Consume some energy charge
    state.energyCharge = Math.max(0, state.energyCharge - 0.05);
  }
  
  /** Update reload animation */
  static updateReloadAnimation(group: THREE.Group, dt: number): string {
    const state = group.userData.animState as LaserGunAnimState;
    const parts = group.userData.parts as LaserGunParts;
    if (!state || !parts || !state.reloading) return 'idle';
    
    state.reloadTimer += dt;
    
    // Phase timings (total ~1.8s)
    const CELL_OUT_TIME = 0.35;
    const CELL_IN_TIME = 0.9;
    const CHARGE_TIME = 1.5;
    const TOTAL_TIME = 1.8;
    
    if (state.reloadTimer < CELL_OUT_TIME) {
      state.reloadPhase = 'cell-out';
      state.cellOffset = state.reloadTimer / CELL_OUT_TIME;
      // Energy drains as cell leaves
      state.energyCharge = 1 - state.cellOffset;
    } else if (state.reloadTimer < CELL_IN_TIME) {
      state.reloadPhase = 'cell-in';
      const t = (state.reloadTimer - CELL_OUT_TIME) / (CELL_IN_TIME - CELL_OUT_TIME);
      state.cellOffset = 1 - t;
      state.energyCharge = 0;
    } else if (state.reloadTimer < CHARGE_TIME) {
      state.reloadPhase = 'charge';
      state.cellOffset = 0;
      const t = (state.reloadTimer - CELL_IN_TIME) / (CHARGE_TIME - CELL_IN_TIME);
      // Gradual charge up with power-on effect
      state.energyCharge = t * t; // Ease-in
    } else if (state.reloadTimer >= TOTAL_TIME) {
      state.reloading = false;
      state.reloadPhase = 'idle';
      state.reloadTimer = 0;
      state.cellOffset = 0;
      state.energyCharge = 1;
    }
    
    // Apply
    parts.energyCell.position.y = -0.07 - state.cellOffset * 0.12;
    parts.energyCell.rotation.z = state.cellOffset * 0.3;
    
    // Cell core glow follows energy level
    const cellCore = parts.energyCell.getObjectByName('cellCore') as THREE.Mesh;
    if (cellCore) {
      const coreMat = cellCore.material as THREE.MeshStandardMaterial;
      coreMat.emissiveIntensity = state.energyCharge * 2;
    }
    
    return state.reloadPhase;
  }
  
  /** Start reload animation */
  static triggerReload(group: THREE.Group): boolean {
    const state = group.userData.animState as LaserGunAnimState;
    if (!state || state.reloading) return false;
    
    state.reloading = true;
    state.reloadTimer = 0;
    state.reloadPhase = 'cell-out';
    return true;
  }
  
  /** Check if currently reloading */
  static isReloading(group: THREE.Group): boolean {
    const state = group.userData.animState as LaserGunAnimState;
    return state?.reloading ?? false;
  }
  
  /** Get reload duration in seconds */
  static getReloadDuration(): number {
    return 1.8;
  }
}
