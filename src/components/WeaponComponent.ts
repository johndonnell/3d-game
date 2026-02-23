/**
 * WeaponComponent - Manages entity weapons and ammunition
 */

import { BaseComponent } from '../core/Component';
import { Weapon, Projectile } from '../weapons/Weapon';
import { AmmoType } from '../types';

export class WeaponComponent extends BaseComponent {
  type = 'WeaponComponent';
  
  weapons: Weapon[];
  activeWeaponIndex: number;
  ammunition: Map<AmmoType, number>;

  constructor(weapons: Weapon[] = [], ammunition: Map<AmmoType, number> = new Map()) {
    super();
    this.weapons = weapons;
    this.activeWeaponIndex = 0;
    this.ammunition = ammunition;
  }

  getActiveWeapon(): Weapon | null {
    if (this.weapons.length === 0) return null;
    return this.weapons[this.activeWeaponIndex];
  }

  switchWeapon(index: number): void {
    if (index < 0 || index >= this.weapons.length) return;
    this.activeWeaponIndex = index;
  }

  firePrimary(position: any, direction: any, ownerId: string): Projectile[] | null {
    const weapon = this.getActiveWeapon();
    if (!weapon) return null;
    
    // Check ammunition
    const ammoCount = this.ammunition.get(weapon.ammoType) || 0;
    if (ammoCount < weapon.primaryFireMode.ammoPerShot) return null;
    
    // Fire weapon
    const projectiles = weapon.fire('primary', position, direction, ownerId);
    if (projectiles) {
      // Consume ammunition
      this.ammunition.set(
        weapon.ammoType,
        ammoCount - weapon.primaryFireMode.ammoPerShot
      );
    }
    
    return projectiles;
  }

  fireSecondary(position: any, direction: any, ownerId: string): Projectile[] | null {
    const weapon = this.getActiveWeapon();
    if (!weapon || !weapon.secondaryFireMode) return null;
    
    // Check ammunition
    const ammoCount = this.ammunition.get(weapon.ammoType) || 0;
    if (ammoCount < weapon.secondaryFireMode.ammoPerShot) return null;
    
    // Fire weapon
    const projectiles = weapon.fire('secondary', position, direction, ownerId);
    if (projectiles) {
      // Consume ammunition
      this.ammunition.set(
        weapon.ammoType,
        ammoCount - weapon.secondaryFireMode.ammoPerShot
      );
    }
    
    return projectiles;
  }

  reload(): void {
    // Reload logic would be implemented here
    // For now, this is a placeholder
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
