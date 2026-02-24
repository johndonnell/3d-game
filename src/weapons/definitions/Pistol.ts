/**
 * Pistol - Standard sidearm with burst fire
 */

import { Weapon, FireMode } from '../Weapon';
import { AmmoType } from '../../types';

export function createPistol(): Weapon {
  const primaryFire: FireMode = {
    type: 'single',
    projectilesPerShot: 1,
    spreadAngle: 0.02,
    ammoPerShot: 1,
  };

  const secondaryFire: FireMode = {
    type: 'burst',
    projectilesPerShot: 3,
    spreadAngle: 0.05,
    ammoPerShot: 3,
  };

  return new Weapon(
    'pistol',
    'Pistol',
    AmmoType.PISTOL,
    15,        // damage
    5,         // fire rate (shots per second)
    50,        // projectile speed
    primaryFire,
    secondaryFire
  );
}
