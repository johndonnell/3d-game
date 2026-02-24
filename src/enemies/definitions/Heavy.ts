/**
 * Heavy - Powerful stationary enemy with slow but strong attacks
 */

import { EnemyConfig } from '../EnemyConfig';

export const HEAVY_CONFIG: EnemyConfig = {
  health: 100,
  damage: 20,
  moveSpeed: 1,
  attackRange: 25,
  attackCooldown: 3,
  projectileSpeed: 8,
  projectileColor: 0xff00ff, // Purple
  movementPattern: 'stationary'
};
