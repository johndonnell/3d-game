/**
 * LaserGun - Energy weapon with single beam and charged shot
 */

import { Weapon } from '../Weapon';
import { AmmoType } from '../../types';

export function createLaserGun(): Weapon {
  return new Weapon(
    'laser-gun',
    'Laser Gun',
    AmmoType.ENERGY,
    25, // damage
    3, // 3 shots per second
    100, // projectile speed
    {
      type: 'single',
      projectilesPerShot: 1,
      spreadAngle: 0,
      ammoPerShot: 1,
    },
    {
      type: 'charged',
      projectilesPerShot: 1,
      spreadAngle: 0,
      ammoPerShot: 10,
    }
  );
}

export const LASER_GUN_AMMO = {
  type: AmmoType.ENERGY,
  amount: 100
};
