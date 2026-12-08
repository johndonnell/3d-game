/**
 * Soldier - Floating snake-like enemy that shoots bright blue glowing balls
 */

import { EnemyConfig } from '../EnemyConfig';

export const SOLDIER_CONFIG: EnemyConfig = {
  // Naga gunner: submachine gun, sprays from cover and while moving
  health: 35,
  damage: 4,
  moveSpeed: 3.2,
  attackRange: 24,
  attackCooldown: 0.09,
  projectileSpeed: 30,
  projectileColor: 0x00bfff, // cyan SMG tracers
  movementPattern: 'cover',
  gun: { shotGap: 0.085, burst: 6, burstGap: 0.7, spreadDeg: 4.0, damage: 4, projectileSpeed: 30, color: 0x00bfff, fireOnMove: true },
};
