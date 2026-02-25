/**
 * Soldier - Floating snake-like enemy that shoots bright blue glowing balls
 */

import { EnemyConfig } from '../EnemyConfig';

export const SOLDIER_CONFIG: EnemyConfig = {
  health: 10,
  damage: 15,
  moveSpeed: 3,
  attackRange: 20,
  attackCooldown: 1.5,
  projectileSpeed: 15,
  projectileColor: 0x00bfff, // Bright blue
  movementPattern: 'circle'
};
