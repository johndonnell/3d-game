/**
 * Soldier - Tougher enemy that circles around spawn point
 */

import { EnemyConfig } from '../EnemyConfig';

export const SOLDIER_CONFIG: EnemyConfig = {
  health: 10,
  damage: 15,
  moveSpeed: 3,
  attackRange: 20,
  attackCooldown: 1.5,
  projectileSpeed: 15,
  projectileColor: 0xff0000, // Red
  movementPattern: 'circle'
};
