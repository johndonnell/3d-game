/**
 * Grunt - Basic enemy that strafes left and right
 */

import { EnemyConfig } from '../EnemyConfig';

export const GRUNT_CONFIG: EnemyConfig = {
  health: 10,
  damage: 10,
  moveSpeed: 2,
  attackRange: 15,
  attackCooldown: 2,
  projectileSpeed: 10,
  projectileColor: 0x00ff00, // Green acid
  movementPattern: 'strafe'
};
