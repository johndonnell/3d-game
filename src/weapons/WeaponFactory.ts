/**
 * WeaponFactory - Creates weapons and manages weapon/ammo initialization
 */

import { Weapon } from './Weapon';
import { AmmoType } from '../types';
import { createLaserGun, LASER_GUN_AMMO } from './definitions';

export interface WeaponLoadout {
  weapons: Weapon[];
  ammunition: Map<AmmoType, number>;
}

export class WeaponFactory {
  static createStartingLoadout(): WeaponLoadout {
    const weapons: Weapon[] = [];
    const ammunition = new Map<AmmoType, number>();

    // Add laser gun
    const laserGun = createLaserGun();
    weapons.push(laserGun);
    ammunition.set(LASER_GUN_AMMO.type, LASER_GUN_AMMO.amount);

    return { weapons, ammunition };
  }

  static createWeapon(weaponType: string): Weapon | null {
    switch (weaponType) {
      case 'laser-gun':
        return createLaserGun();
      default:
        console.warn(`Unknown weapon type: ${weaponType}`);
        return null;
    }
  }
}
