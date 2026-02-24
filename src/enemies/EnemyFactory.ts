/**
 * EnemyFactory - Creates enemies with proper configuration
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { EntityManager } from '../core/EntityManager';
import { HealthComponent } from '../components/HealthComponent';
import { EnemyAI } from './EnemyAI';
import { EnemyConfig } from './EnemyConfig';
import { GRUNT_CONFIG, SOLDIER_CONFIG, HEAVY_CONFIG } from './definitions';
import { EntityType, EnemyType } from '../types';

export class EnemyFactory {
  static getConfig(enemyType: string): EnemyConfig {
    switch (enemyType) {
      case 'GRUNT':
      case EnemyType.GRUNT:
        return GRUNT_CONFIG;
      case 'SOLDIER':
      case EnemyType.SOLDIER:
        return SOLDIER_CONFIG;
      case 'HEAVY':
      case EnemyType.HEAVY:
        return HEAVY_CONFIG;
      default:
        console.warn(`Unknown enemy type: ${enemyType}, defaulting to GRUNT`);
        return GRUNT_CONFIG;
    }
  }

  static createEnemy(
    entityManager: EntityManager,
    position: THREE.Vector3,
    enemyType: string
  ): { entity: Entity; ai: EnemyAI; mesh: THREE.Mesh } {
    // Get config
    const config = this.getConfig(enemyType);
    
    // Normalize enemy type
    const normalizedType = enemyType as EnemyType;

    // Create entity
    const entity = entityManager.createEntity(EntityType.ENEMY);
    entity.position.copy(position);

    // Add health component
    const health = new HealthComponent(config.health, 0);
    entity.addComponent(health);

    // Create AI with enemy type
    const ai = new EnemyAI(entity, config, normalizedType);

    // Create visual mesh
    const geometry = new THREE.BoxGeometry(1, 2, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0xff0000,
      metalness: 0.3,
      roughness: 0.7
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.position.y += 1;

    return { entity, ai, mesh };
  }
}
