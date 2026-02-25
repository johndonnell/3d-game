/**
 * Grunt - Basic enemy that swarms the player like insects
 */

import { EnemyConfig } from '../EnemyConfig';

export const GRUNT_CONFIG: EnemyConfig = {
  health: 10,
  damage: 10,
  moveSpeed: 4, // Faster for swarming
  attackRange: 15,
  attackCooldown: 2,
  projectileSpeed: 10,
  projectileColor: 0x00ff00, // Green acid
  movementPattern: 'chase' // Changed to chase for swarm behavior
};
