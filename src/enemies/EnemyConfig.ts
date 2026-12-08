/**
 * EnemyConfig - Shared configuration interface for enemies
 */

import type { GunSpec } from './CoverBrain';

export interface EnemyConfig {
  health: number;
  damage: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  projectileSpeed: number;
  projectileColor: number;
  movementPattern: 'stationary' | 'strafe' | 'circle' | 'chase' | 'cover';
  /** Gun for cover-using enemies */
  gun?: GunSpec;
}
