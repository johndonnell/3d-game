/**
 * Heavy - Powerful stationary enemy with slow but strong attacks
 */

import { EnemyConfig } from '../EnemyConfig';

export const HEAVY_CONFIG: EnemyConfig = {
  // Lizard gunman: pistol, uses cover and peeks to shoot
  health: 30,
  damage: 10,
  moveSpeed: 3.8,
  attackRange: 30,
  attackCooldown: 0.6,
  projectileSpeed: 34,
  projectileColor: 0xff6a2a, // hot orange pistol bolts
  movementPattern: 'cover',
  gun: { shotGap: 0.55, burst: 1, burstGap: 0.55, spreadDeg: 2.0, damage: 10, projectileSpeed: 34, color: 0xff6a2a, fireOnMove: false },
};
