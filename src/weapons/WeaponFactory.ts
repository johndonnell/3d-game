/**
 * WeaponFactory - Creates weapons and manages weapon/ammo initialization
 */

import { Weapon } from './Weapon';
import { AmmoType } from '../types';
import { createLaserGun, LASER_GUN_AMMO, createPistol, createMachineGun, createRocketLauncher, ROCKET } from './definitions';

export interface WeaponLoadout {
  weapons: Weapon[];
  ammunition: Map<AmmoType, number>;
}

export class WeaponFactory {
  static createStartingLoadout(): WeaponLoadout {
    const weapons: Weapon[] = [];
    const ammunition = new Map<AmmoType, number>();

    // Add pistol
    const pistol = createPistol();
    weapons.push(pistol);
    ammunition.set(AmmoType.PISTOL, 50);

    // Add machine gun
    const machineGun = createMachineGun();
    weapons.push(machineGun);
    ammunition.set(AmmoType.RIFLE, 100);

    // Add laser gun
    const laserGun = createLaserGun();
    weapons.push(laserGun);
    ammunition.set(LASER_GUN_AMMO.type, LASER_GUN_AMMO.amount);

    // Add rocket launcher (slot 4): one in the tube, the rest in reserve
    weapons.push(createRocketLauncher());
    ammunition.set(AmmoType.ROCKET, ROCKET.startingReserve);

    return { weapons, ammunition };
  }

  static createWeapon(weaponType: string): Weapon | null {
    switch (weaponType) {
      case 'pistol':
        return createPistol();
      case 'machine-gun':
        return createMachineGun();
      case 'laser-gun':
        return createLaserGun();
      case 'rocket-launcher':
        return createRocketLauncher();
      default:
        console.warn(`Unknown weapon type: ${weaponType}`);
        return null;
    }
  }
}
