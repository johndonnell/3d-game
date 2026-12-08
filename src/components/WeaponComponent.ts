/**
 * WeaponComponent - Manages entity weapons and ammunition
 * 
 * Handles magazine-based reloading with timing:
 * - Each weapon has a magazine capacity and reserve ammo
 * - Reload takes time (weapon-specific duration)
 * - Can't fire during reload
 * - Auto-reload on empty if reserves allow
 */

import { BaseComponent } from '../core/Component';
import { Weapon, Projectile } from '../weapons/Weapon';
import { AmmoType } from '../types';

export interface MagazineState {
  current: number;      // Rounds in magazine
  capacity: number;     // Max rounds per magazine
}

export interface ReloadState {
  isReloading: boolean;
  startTime: number;    // performance.now() when reload started
  duration: number;     // Total reload time in ms
  weaponIndex: number;  // Which weapon is reloading
}

// Magazine capacities per weapon type
const MAGAZINE_CAPACITIES: Record<string, number> = {
  'pistol': 12,
  'machinegun': 30,
  'laser-gun': 20,  // Energy cells
  'rocket-launcher': 1, // one rocket per tube
};

// Reload durations per weapon type (ms)
const RELOAD_DURATIONS: Record<string, number> = {
  'pistol': 1500,
  'machinegun': 2000,
  'laser-gun': 1800,
  'rocket-launcher': 1100,
};

export class WeaponComponent extends BaseComponent {
  type = 'WeaponComponent';
  
  weapons: Weapon[];
  activeWeaponIndex: number;
  ammunition: Map<AmmoType, number>;  // Reserve ammo (not in magazine)
  
  // Magazine state per weapon
  private magazines: Map<number, MagazineState> = new Map();
  
  // Reload state
  private reloadState: ReloadState = {
    isReloading: false,
    startTime: 0,
    duration: 0,
    weaponIndex: -1
  };
  
  // Callback for when reload completes (for WeaponModel animation sync)
  private onReloadComplete: (() => void) | null = null;

  constructor(weapons: Weapon[] = [], ammunition: Map<AmmoType, number> = new Map()) {
    super();
    this.weapons = weapons;
    this.activeWeaponIndex = 0;
    this.ammunition = ammunition;
    
    // Initialize magazines for each weapon
    for (let i = 0; i < weapons.length; i++) {
      const weapon = weapons[i];
      const capacity = MAGAZINE_CAPACITIES[weapon.id] || 15;
      this.magazines.set(i, {
        current: capacity, // Start with full magazine
        capacity
      });
    }
  }

  getActiveWeapon(): Weapon | null {
    if (this.weapons.length === 0) return null;
    return this.weapons[this.activeWeaponIndex];
  }

  switchWeapon(index: number): void {
    if (index < 0 || index >= this.weapons.length) return;
    
    // Cancel reload only when actually changing weapons (the key may be held)
    if (this.reloadState.isReloading && index !== this.activeWeaponIndex) {
      this.reloadState.isReloading = false;
    }
    
    this.activeWeaponIndex = index;
  }
  
  /** Get current magazine state for active weapon */
  getMagazineState(): MagazineState | null {
    return this.magazines.get(this.activeWeaponIndex) || null;
  }
  
  /** Get current ammo in magazine */
  getCurrentMagazineAmmo(): number {
    const mag = this.magazines.get(this.activeWeaponIndex);
    return mag?.current ?? 0;
  }
  
  /** Rounds in the magazine of the weapon with this id (any slot), 0 if none. */
  getMagazineAmmoFor(weaponId: string): number {
    const i = this.weapons.findIndex((w) => w.id === weaponId);
    return i < 0 ? 0 : this.magazines.get(i)?.current ?? 0;
  }

  /** Get magazine capacity */
  getMagazineCapacity(): number {
    const mag = this.magazines.get(this.activeWeaponIndex);
    return mag?.capacity ?? 0;
  }
  
  /** Check if weapon can fire (has ammo in magazine, not reloading) */
  canFire(): boolean {
    if (this.reloadState.isReloading) return false;
    const mag = this.magazines.get(this.activeWeaponIndex);
    return (mag?.current ?? 0) > 0;
  }
  
  /** Check if currently reloading */
  isReloading(): boolean {
    return this.reloadState.isReloading;
  }
  
  /** Get reload progress (0-1) */
  getReloadProgress(): number {
    if (!this.reloadState.isReloading) return 0;
    const elapsed = performance.now() - this.reloadState.startTime;
    return Math.min(1, elapsed / this.reloadState.duration);
  }
  
  /** Start reload if possible. Returns true if reload started. */
  reload(onComplete?: () => void): boolean {
    // Can't reload if already reloading
    if (this.reloadState.isReloading) return false;
    
    const weapon = this.getActiveWeapon();
    if (!weapon) return false;
    
    const mag = this.magazines.get(this.activeWeaponIndex);
    if (!mag) return false;
    
    // Don't reload if magazine is full
    if (mag.current >= mag.capacity) return false;
    
    // Don't reload if no reserve ammo
    const reserve = this.ammunition.get(weapon.ammoType) || 0;
    if (reserve <= 0) return false;
    
    // Start reload
    this.reloadState = {
      isReloading: true,
      startTime: performance.now(),
      duration: RELOAD_DURATIONS[weapon.id] || 1500,
      weaponIndex: this.activeWeaponIndex
    };
    
    this.onReloadComplete = onComplete || null;
    
    return true;
  }
  
  /** Update reload state. Call each frame. */
  update(deltaTime: number): void {
    if (!this.reloadState.isReloading) return;
    
    const elapsed = performance.now() - this.reloadState.startTime;
    
    if (elapsed >= this.reloadState.duration) {
      // Reload complete
      this.completeReload();
    }
  }
  
  /** Force complete the reload (called when animation finishes) */
  completeReload(): void {
    if (!this.reloadState.isReloading) return;
    
    const weapon = this.weapons[this.reloadState.weaponIndex];
    if (!weapon) {
      this.reloadState.isReloading = false;
      return;
    }
    
    const mag = this.magazines.get(this.reloadState.weaponIndex);
    if (!mag) {
      this.reloadState.isReloading = false;
      return;
    }
    
    // Calculate how much ammo we need
    const needed = mag.capacity - mag.current;
    const reserve = this.ammunition.get(weapon.ammoType) || 0;
    const toLoad = Math.min(needed, reserve);
    
    // Transfer ammo from reserve to magazine
    mag.current += toLoad;
    this.ammunition.set(weapon.ammoType, reserve - toLoad);
    
    this.reloadState.isReloading = false;
    
    // Fire callback
    if (this.onReloadComplete) {
      this.onReloadComplete();
      this.onReloadComplete = null;
    }
  }
  
  /** Get reload duration for active weapon (seconds) */
  getReloadDuration(): number {
    const weapon = this.getActiveWeapon();
    if (!weapon) return 1.5;
    return (RELOAD_DURATIONS[weapon.id] || 1500) / 1000;
  }

  firePrimary(position: any, direction: any, ownerId: string): Projectile[] | null {
    const weapon = this.getActiveWeapon();
    if (!weapon) return null;
    
    // Can't fire while reloading
    if (this.reloadState.isReloading) return null;
    
    // Check magazine ammo
    const mag = this.magazines.get(this.activeWeaponIndex);
    if (!mag || mag.current < weapon.primaryFireMode.ammoPerShot) {
      // Auto-reload if empty and have reserves
      const reserve = this.ammunition.get(weapon.ammoType) || 0;
      if (reserve > 0) {
        this.reload();
      }
      return null;
    }
    
    // Fire weapon
    const projectiles = weapon.fire('primary', position, direction, ownerId);
    if (projectiles) {
      // Consume magazine ammo
      mag.current -= weapon.primaryFireMode.ammoPerShot;
    }
    
    return projectiles;
  }

  fireSecondary(position: any, direction: any, ownerId: string): Projectile[] | null {
    const weapon = this.getActiveWeapon();
    if (!weapon || !weapon.secondaryFireMode) return null;
    
    // Can't fire while reloading
    if (this.reloadState.isReloading) return null;
    
    // Check magazine ammo
    const mag = this.magazines.get(this.activeWeaponIndex);
    if (!mag || mag.current < weapon.secondaryFireMode.ammoPerShot) {
      // Auto-reload if empty and have reserves
      const reserve = this.ammunition.get(weapon.ammoType) || 0;
      if (reserve > 0) {
        this.reload();
      }
      return null;
    }
    
    // Fire weapon
    const projectiles = weapon.fire('secondary', position, direction, ownerId);
    if (projectiles) {
      // Consume magazine ammo
      mag.current -= weapon.secondaryFireMode.ammoPerShot;
    }
    
    return projectiles;
  }

  addAmmo(type: AmmoType, amount: number): void {
    const current = this.ammunition.get(type) || 0;
    this.ammunition.set(type, current + amount);
  }

  getAmmo(type: AmmoType): number {
    return this.ammunition.get(type) || 0;
  }

  hasAmmo(type: AmmoType, amount: number): boolean {
    return this.getAmmo(type) >= amount;
  }
}
