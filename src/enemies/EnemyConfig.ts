/**
 * EnemyConfig - Shared configuration interface for enemies
 */

export interface EnemyConfig {
  health: number;
  damage: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  projectileSpeed: number;
  projectileColor: number;
  movementPattern: 'stationary' | 'strafe' | 'circle' | 'chase';
}
