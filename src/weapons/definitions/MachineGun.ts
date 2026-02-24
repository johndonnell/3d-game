/**
 * MachineGun - Automatic weapon with explosive secondary
 */

import { Weapon, FireMode } from '../Weapon';
import { AmmoType } from '../../types';

export function createMachineGun(): Weapon {
  const primaryFire: FireMode = {
    type: 'automatic',
    projectilesPerShot: 1,
    spreadAngle: 0.08,
    ammoPerShot: 1,
  };

  const secondaryFire: FireMode = {
    type: 'single',
    projectilesPerShot: 1,
    spreadAngle: 0,
    ammoPerShot: 10,
  };

  return new Weapon(
    'machinegun',
    'Machine Gun',
    AmmoType.RIFLE,
    12,        // damage
    10,        // fire rate (shots per second)
    60,        // projectile speed
    primaryFire,
    secondaryFire
  );
}
