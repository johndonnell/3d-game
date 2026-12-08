/**
 * RocketLauncher - Heavy shoulder-fired launcher: one rocket per tube, large blast.
 *
 * Gameplay numbers live here so the projectile system, tests and HUD agree on them.
 */

import { Weapon } from '../Weapon';
import { AmmoType } from '../../types';

export const ROCKET_LAUNCHER_ID = 'rocket-launcher';

export const ROCKET = {
  /** Damage at the centre of the blast. */
  damage: 130,
  /** Blast radius in metres; damage falls off to minFraction at the edge. */
  radius: 7,
  /** Inside this distance the target takes full damage. */
  coreRadius: 0.8,
  /** Fraction of full damage at the very edge of the radius. */
  minFraction: 0.12,
  /** The shooter takes this fraction of what an enemy at the same distance would. */
  selfDamageScale: 0.4,
  /** Horizontal shove for enemies at the centre (metres), scaled by falloff. */
  knockback: 0.9,
  speed: 32,
  lifetime: 4,
  /** Rockets per tube and rockets in the starting reserve. */
  magazine: 1,
  startingReserve: 6,
  reloadMs: 1100,
} as const;

export function createRocketLauncher(): Weapon {
  return new Weapon(
    ROCKET_LAUNCHER_ID,
    'Rocket Launcher',
    AmmoType.ROCKET,
    ROCKET.damage,
    1, // one shot per second at most; the tube holds one rocket anyway
    ROCKET.speed,
    {
      type: 'single',
      projectilesPerShot: 1,
      spreadAngle: 0,
      ammoPerShot: 1,
    },
    null
  );
}
