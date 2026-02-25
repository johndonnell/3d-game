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

  private static createSoldierModel(): THREE.Group {
    // Floating snake-like monster - VERY long cylinder (500 units) with sphere head at front
    const soldierGroup = new THREE.Group();
    
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a4d2e,
      metalness: 0.6,
      roughness: 0.4
    });
    
    const glowMaterial = new THREE.MeshStandardMaterial({
      color: 0x00bfff,
      emissive: 0x00bfff,
      emissiveIntensity: 3
    });
    
    // Create a VERY VERY long thick cylinder body (500 units!)
    const bodyLength = 500; // 10x longer
    const bodyRadius = 0.8; // Thick body
    const bodyGeometry = new THREE.CylinderGeometry(
      bodyRadius,        // radiusTop (at head)
      bodyRadius * 0.3,  // radiusBottom (tapered tail)
      bodyLength,        // height
      32,                // radialSegments
      200,               // heightSegments (many for smooth wave deformation)
      false
    );
    
    // Make the geometry animatable
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.rotation.x = Math.PI / 2; // Rotate to align along Z axis
    // Position so it extends BACKWARD from z=-1 to z=-501
    body.position.set(0, 0, -1 - bodyLength / 2);
    body.name = 'snakeBody';
    soldierGroup.add(body);
    
    // Head (sphere) at the FRONT - will be animated to follow the body
    const headGeometry = new THREE.SphereGeometry(0.9, 16, 16);
    const head = new THREE.Mesh(headGeometry, bodyMaterial);
    head.position.set(0, 0, -1); // Start at front of body
    head.name = 'snakeHead';
    soldierGroup.add(head);
    
    // Eyes (bright blue glowing) on the head
    const eyeGeometry = new THREE.SphereGeometry(0.15, 8, 8);
    
    const eyeLeft = new THREE.Mesh(eyeGeometry, glowMaterial);
    eyeLeft.position.set(-0.35, 0.25, 0.5); // Relative to head
    eyeLeft.name = 'eyeLeft';
    soldierGroup.add(eyeLeft);
    
    const eyeRight = new THREE.Mesh(eyeGeometry, glowMaterial);
    eyeRight.position.set(0.35, 0.25, 0.5); // Relative to head
    eyeRight.name = 'eyeRight';
    soldierGroup.add(eyeRight);
    
    // Glowing orbs along body (positioned along the length)
    const orbCount = 50; // More orbs for the very long body
    for (let i = 0; i < orbCount; i++) {
      const orbGeometry = new THREE.SphereGeometry(0.15, 8, 8);
      const orb = new THREE.Mesh(orbGeometry, glowMaterial);
      // Distribute orbs along the body length
      const zPos = -5 - (i * 10);
      orb.position.set(0, 0.8, zPos);
      orb.name = `orb${i}`;
      soldierGroup.add(orb);
    }
    
    // Tail tip (glowing cone) at the very end
    const tailGeometry = new THREE.ConeGeometry(0.3, 2, 8);
    const tail = new THREE.Mesh(tailGeometry, glowMaterial);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0, -502); // At the end of the body
    tail.name = 'snakeTail';
    soldierGroup.add(tail);
    
    // Store animation state
    (soldierGroup as any).animationTime = 0;
    
    return soldierGroup;
  }

  private static createHeavyModel(): THREE.Group {
    // Large scythe-armed bug-like monster
    const heavyGroup = new THREE.Group();
    
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x8b0000,
      metalness: 0.5,
      roughness: 0.6
    });
    
    const carapaceMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a0000,
      metalness: 0.7,
      roughness: 0.4
    });
    
    const scytheMaterial = new THREE.MeshStandardMaterial({
      color: 0xcccccc,
      metalness: 0.9,
      roughness: 0.2
    });
    
    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0xff4500,
      emissive: 0xff4500,
      emissiveIntensity: 2
    });
    
    // Main body (large, bulky)
    const bodyGeometry = new THREE.BoxGeometry(2, 1.5, 2.5);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.set(0, 1.5, 0);
    heavyGroup.add(body);
    
    // Carapace/shell (armored back)
    const carapaceGeometry = new THREE.SphereGeometry(1.3, 16, 16);
    const carapace = new THREE.Mesh(carapaceGeometry, carapaceMaterial);
    carapace.scale.set(1, 0.6, 1.2);
    carapace.position.set(0, 2.2, 0);
    heavyGroup.add(carapace);
    
    // Head (menacing, forward-facing)
    const headGeometry = new THREE.BoxGeometry(1.2, 1, 1.5);
    const head = new THREE.Mesh(headGeometry, bodyMaterial);
    head.position.set(0, 1.5, -1.8);
    heavyGroup.add(head);
    
    // Mandibles (large, threatening)
    const mandibleGeometry = new THREE.BoxGeometry(0.3, 0.3, 0.8);
    
    const mandibleLeft = new THREE.Mesh(mandibleGeometry, carapaceMaterial);
    mandibleLeft.position.set(-0.5, 1.2, -2.3);
    mandibleLeft.rotation.z = Math.PI / 8;
    heavyGroup.add(mandibleLeft);
    
    const mandibleRight = new THREE.Mesh(mandibleGeometry, carapaceMaterial);
    mandibleRight.position.set(0.5, 1.2, -2.3);
    mandibleRight.rotation.z = -Math.PI / 8;
    heavyGroup.add(mandibleRight);
    
    // Eyes (glowing orange/red)
    const eyeGeometry = new THREE.SphereGeometry(0.15, 8, 8);
    
    const eyeLeft = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eyeLeft.position.set(-0.35, 1.7, -2);
    heavyGroup.add(eyeLeft);
    
    const eyeRight = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eyeRight.position.set(0.35, 1.7, -2);
    heavyGroup.add(eyeRight);
    
    // SCYTHE ARMS (large, deadly)
    // Left scythe
    const scytheArmLeftGeometry = new THREE.CylinderGeometry(0.15, 0.15, 1.5, 8);
    const scytheArmLeft = new THREE.Mesh(scytheArmLeftGeometry, bodyMaterial);
    scytheArmLeft.position.set(-1.2, 1.5, -0.5);
    scytheArmLeft.rotation.z = Math.PI / 4;
    heavyGroup.add(scytheArmLeft);
    
    const scytheBladeLeftGeometry = new THREE.BoxGeometry(0.2, 1.2, 0.1);
    const scytheBladeLeft = new THREE.Mesh(scytheBladeLeftGeometry, scytheMaterial);
    scytheBladeLeft.position.set(-2, 2.2, -0.5);
    scytheBladeLeft.rotation.z = Math.PI / 3;
    heavyGroup.add(scytheBladeLeft);
    
    // Right scythe
    const scytheArmRight = new THREE.Mesh(scytheArmLeftGeometry, bodyMaterial);
    scytheArmRight.position.set(1.2, 1.5, -0.5);
    scytheArmRight.rotation.z = -Math.PI / 4;
    heavyGroup.add(scytheArmRight);
    
    const scytheBladeRight = new THREE.Mesh(scytheBladeLeftGeometry, scytheMaterial);
    scytheBladeRight.position.set(2, 2.2, -0.5);
    scytheBladeRight.rotation.z = -Math.PI / 3;
    heavyGroup.add(scytheBladeRight);
    
    // Legs (thick, sturdy)
    const legGeometry = new THREE.CylinderGeometry(0.25, 0.2, 1.2, 8);
    
    const legFrontLeft = new THREE.Mesh(legGeometry, bodyMaterial);
    legFrontLeft.position.set(-0.7, 0.6, -0.8);
    heavyGroup.add(legFrontLeft);
    
    const legFrontRight = new THREE.Mesh(legGeometry, bodyMaterial);
    legFrontRight.position.set(0.7, 0.6, -0.8);
    heavyGroup.add(legFrontRight);
    
    const legBackLeft = new THREE.Mesh(legGeometry, bodyMaterial);
    legBackLeft.position.set(-0.7, 0.6, 0.8);
    heavyGroup.add(legBackLeft);
    
    const legBackRight = new THREE.Mesh(legGeometry, bodyMaterial);
    legBackRight.position.set(0.7, 0.6, 0.8);
    heavyGroup.add(legBackRight);
    
    // Spikes on carapace
    for (let i = 0; i < 5; i++) {
      const spikeGeometry = new THREE.ConeGeometry(0.15, 0.5, 6);
      const spike = new THREE.Mesh(spikeGeometry, carapaceMaterial);
      spike.position.set(0, 2.7, -1 + i * 0.5);
      spike.rotation.x = Math.PI;
      heavyGroup.add(spike);
    }
    
    // Tail (short, armored)
    const tailGeometry = new THREE.BoxGeometry(0.6, 0.5, 1);
    const tail = new THREE.Mesh(tailGeometry, carapaceMaterial);
    tail.position.set(0, 1.2, 1.5);
    heavyGroup.add(tail);
    
    return heavyGroup;
  }
}
