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
  ): { entity: Entity; ai: EnemyAI; mesh: THREE.Mesh | THREE.Group } {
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

    // Create visual mesh based on enemy type
    let mesh: THREE.Mesh | THREE.Group;
    
    if (normalizedType === EnemyType.GRUNT) {
      mesh = this.createGruntModel();
    } else if (normalizedType === EnemyType.SOLDIER) {
      mesh = this.createSoldierModel();
    } else if (normalizedType === EnemyType.HEAVY) {
      mesh = this.createHeavyModel();
    } else {
      // Default model
      mesh = this.createSoldierModel();
    }
    
    mesh.position.copy(position);

    return { entity, ai, mesh };
  }

  private static createGruntModel(): THREE.Group {
    const gruntGroup = new THREE.Group();
    
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a1a8b,
      metalness: 0.4,
      roughness: 0.6
    });
    
    const accentMaterial = new THREE.MeshStandardMaterial({
      color: 0x6a3fb8,
      metalness: 0.5,
      roughness: 0.5
    });
    
    // Main body (elongated, elevated above legs)
    const bodyGeometry = new THREE.BoxGeometry(1.2, 0.6, 1.8);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.set(0, 0.8, 0);
    gruntGroup.add(body);
    
    // Head (bug-like, forward-facing)
    const headGeometry = new THREE.BoxGeometry(0.7, 0.5, 0.8);
    const head = new THREE.Mesh(headGeometry, bodyMaterial);
    head.position.set(0, 0.8, -1.1);
    gruntGroup.add(head);
    
    // Mandibles/jaws (two protruding parts)
    const mandibleGeometry = new THREE.BoxGeometry(0.15, 0.15, 0.4);
    const mandibleLeft = new THREE.Mesh(mandibleGeometry, accentMaterial);
    mandibleLeft.position.set(-0.25, 0.7, -1.4);
    gruntGroup.add(mandibleLeft);
    
    const mandibleRight = new THREE.Mesh(mandibleGeometry, accentMaterial);
    mandibleRight.position.set(0.25, 0.7, -1.4);
    gruntGroup.add(mandibleRight);
    
    // Eyes (glowing cyan/blue)
    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 2
    });
    const eyeGeometry = new THREE.SphereGeometry(0.1, 8, 8);
    
    const eyeLeft = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eyeLeft.position.set(-0.2, 0.9, -1.3);
    gruntGroup.add(eyeLeft);
    
    const eyeRight = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eyeRight.position.set(0.2, 0.9, -1.3);
    gruntGroup.add(eyeRight);
    
    // Front legs (short, touch the ground)
    const legGeometry = new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8);
    
    const frontLegLeft = new THREE.Mesh(legGeometry, bodyMaterial);
    frontLegLeft.position.set(-0.4, 0.25, -0.6);
    frontLegLeft.name = 'frontLegLeft';
    gruntGroup.add(frontLegLeft);
    
    const frontLegRight = new THREE.Mesh(legGeometry, bodyMaterial);
    frontLegRight.position.set(0.4, 0.25, -0.6);
    frontLegRight.name = 'frontLegRight';
    gruntGroup.add(frontLegRight);
    
    // Back legs (short, touch the ground)
    const backLegLeft = new THREE.Mesh(legGeometry, bodyMaterial);
    backLegLeft.position.set(-0.4, 0.25, 0.6);
    backLegLeft.name = 'backLegLeft';
    gruntGroup.add(backLegLeft);
    
    const backLegRight = new THREE.Mesh(legGeometry, bodyMaterial);
    backLegRight.position.set(0.4, 0.25, 0.6);
    backLegRight.name = 'backLegRight';
    gruntGroup.add(backLegRight);
    
    // Spine ridges (bug-like carapace)
    for (let i = 0; i < 4; i++) {
      const ridgeGeometry = new THREE.BoxGeometry(0.3, 0.2, 0.15);
      const ridge = new THREE.Mesh(ridgeGeometry, accentMaterial);
      ridge.position.set(0, 1.1, -0.6 + i * 0.4);
      ridge.rotation.x = Math.PI / 6;
      gruntGroup.add(ridge);
    }
    
    // Tail (short, pointed)
    const tailGeometry = new THREE.ConeGeometry(0.15, 0.5, 8);
    const tail = new THREE.Mesh(tailGeometry, bodyMaterial);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.8, 1.1);
    gruntGroup.add(tail);
    
    // Store animation state
    (gruntGroup as any).animationTime = 0;
    
    return gruntGroup;
  }

  private static createSoldierModel(): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(1, 2, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0xff0000,
      metalness: 0.3,
      roughness: 0.7
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y += 1;
    return mesh;
  }

  private static createHeavyModel(): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(1, 2, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0xff00ff,
      metalness: 0.3,
      roughness: 0.7
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y += 1;
    return mesh;
  }
}
