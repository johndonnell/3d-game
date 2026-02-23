/**
 * Sample levels for testing
 */

import * as THREE from 'three';
import { Level } from './Level';
import { EnemyType, PowerupType } from '../types';

export function createLevel1(): Level {
  const level = new Level('level1', 'Test Arena', {
    type: 'eliminate_all',
    target: 3,
    current: 0,
  });

  // Create simple floor
  const floorGeometry = new THREE.PlaneGeometry(50, 50);
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x808080 });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  level.addGeometry(floor);

  // Create walls
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x404040 });
  
  // North wall
  const northWall = new THREE.Mesh(
    new THREE.BoxGeometry(50, 5, 1),
    wallMaterial
  );
  northWall.position.set(0, 2.5, -25);
  level.addGeometry(northWall);

  // South wall
  const southWall = new THREE.Mesh(
    new THREE.BoxGeometry(50, 5, 1),
    wallMaterial
  );
  southWall.position.set(0, 2.5, 25);
  level.addGeometry(southWall);

  // East wall
  const eastWall = new THREE.Mesh(
    new THREE.BoxGeometry(1, 5, 50),
    wallMaterial
  );
  eastWall.position.set(25, 2.5, 0);
  level.addGeometry(eastWall);

  // West wall
  const westWall = new THREE.Mesh(
    new THREE.BoxGeometry(1, 5, 50),
    wallMaterial
  );
  westWall.position.set(-25, 2.5, 0);
  level.addGeometry(westWall);

  // Player spawn
  level.spawnPoints.push({
    position: new THREE.Vector3(0, 1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    type: 'player',
  });

  // Enemy spawns
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(10, 1, 10),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-10, 1, 10),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(0, 1, 15),
    rotation: new THREE.Euler(0, Math.PI, 0),
    patrolPoints: [],
  });

  // Powerup spawns
  level.powerups.push({
    type: PowerupType.HEALTH,
    position: new THREE.Vector3(-10, 1, -10),
    respawnTime: null,
  });

  level.powerups.push({
    type: PowerupType.AMMO,
    position: new THREE.Vector3(10, 1, -10),
    respawnTime: null,
  });

  return level;
}
