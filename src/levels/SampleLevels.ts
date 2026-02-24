/**
 * Sample levels for testing
 */

import * as THREE from 'three';
import { Level } from './Level';
import { EnemyType, PowerupType } from '../types';

export function createLevel1(): Level {
  const level = new Level('level1', 'Facility Complex', {
    type: 'eliminate_all',
    target: 30,
    current: 0,
  });

  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x606060 });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x303030 });

  // Helper to create wall segment
  const createWall = (x: number, y: number, z: number, width: number, height: number, depth: number) => {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      wallMaterial
    );
    wall.position.set(x, y, z);
    level.addGeometry(wall);
  };

  // Helper to create floor segment
  const createFloor = (x: number, z: number, width: number, depth: number) => {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      floorMaterial
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, 0, z);
    floor.receiveShadow = true;
    level.addGeometry(floor);
  };

  const wallHeight = 5;
  const wallThickness = 0.5;
  const doorWidth = 4;

  // Create a simple connected layout
  // All coordinates are carefully calculated to ensure proper connections

  // CENTRAL HUB (0, 0) - 20x20
  createFloor(0, 0, 20, 20);
  // North wall with doorway
  createWall(-8, wallHeight/2, -10, 8, wallHeight, wallThickness);
  createWall(8, wallHeight/2, -10, 8, wallHeight, wallThickness);
  // South wall with doorway
  createWall(-8, wallHeight/2, 10, 8, wallHeight, wallThickness);
  createWall(8, wallHeight/2, 10, 8, wallHeight, wallThickness);
  // East wall with doorway
  createWall(10, wallHeight/2, -8, wallThickness, wallHeight, 8);
  createWall(10, wallHeight/2, 8, wallThickness, wallHeight, 8);
  // West wall with doorway
  createWall(-10, wallHeight/2, -8, wallThickness, wallHeight, 8);
  createWall(-10, wallHeight/2, 8, wallThickness, wallHeight, 8);

  // NORTH CORRIDOR (0, -20) - 4x10
  createFloor(0, -15, 4, 10);
  createWall(-2, wallHeight/2, -15, wallThickness, wallHeight, 10);
  createWall(2, wallHeight/2, -15, wallThickness, wallHeight, 10);

  // NORTH ROOM (0, -30) - 16x16
  createFloor(0, -30, 16, 16);
  // North wall
  createWall(0, wallHeight/2, -38, 16, wallHeight, wallThickness);
  // South wall with doorway
  createWall(-6, wallHeight/2, -22, 4, wallHeight, wallThickness);
  createWall(6, wallHeight/2, -22, 4, wallHeight, wallThickness);
  // East wall with doorway
  createWall(8, wallHeight/2, -34, wallThickness, wallHeight, 8);
  createWall(8, wallHeight/2, -26, wallThickness, wallHeight, 4);
  // West wall with doorway
  createWall(-8, wallHeight/2, -34, wallThickness, wallHeight, 8);
  createWall(-8, wallHeight/2, -26, wallThickness, wallHeight, 4);

  // NORTHWEST CORRIDOR (-18, -30) - 12x4
  createFloor(-14, -30, 12, 4);
  createWall(-14, wallHeight/2, -32, 12, wallHeight, wallThickness);
  createWall(-14, wallHeight/2, -28, 12, wallHeight, wallThickness);

  // NORTHWEST ROOM (-28, -30) - 12x12
  createFloor(-28, -30, 12, 12);
  createWall(-28, wallHeight/2, -36, 12, wallHeight, wallThickness);
  createWall(-28, wallHeight/2, -24, 12, wallHeight, wallThickness);
  createWall(-34, wallHeight/2, -30, wallThickness, wallHeight, 12);
  createWall(-22, wallHeight/2, -32, wallThickness, wallHeight, 8);
  createWall(-22, wallHeight/2, -28, wallThickness, wallHeight, 4);

  // NORTHEAST CORRIDOR (18, -30) - 12x4
  createFloor(14, -30, 12, 4);
  createWall(14, wallHeight/2, -32, 12, wallHeight, wallThickness);
  createWall(14, wallHeight/2, -28, 12, wallHeight, wallThickness);

  // NORTHEAST ROOM (28, -30) - 12x12
  createFloor(28, -30, 12, 12);
  createWall(28, wallHeight/2, -36, 12, wallHeight, wallThickness);
  createWall(28, wallHeight/2, -24, 12, wallHeight, wallThickness);
  createWall(34, wallHeight/2, -30, wallThickness, wallHeight, 12);
  createWall(22, wallHeight/2, -32, wallThickness, wallHeight, 8);
  createWall(22, wallHeight/2, -28, wallThickness, wallHeight, 4);

  // EAST CORRIDOR (20, 0) - 10x4
  createFloor(15, 0, 10, 4);
  createWall(15, wallHeight/2, -2, 10, wallHeight, wallThickness);
  createWall(15, wallHeight/2, 2, 10, wallHeight, wallThickness);

  // EAST ROOM (30, 0) - 16x16
  createFloor(30, 0, 16, 16);
  createWall(22, wallHeight/2, -6, wallThickness, wallHeight, 4);
  createWall(22, wallHeight/2, 6, wallThickness, wallHeight, 4);
  createWall(38, wallHeight/2, 0, wallThickness, wallHeight, 16);
  createWall(30, wallHeight/2, -8, 16, wallHeight, wallThickness);
  createWall(26, wallHeight/2, 8, 8, wallHeight, wallThickness);
  createWall(34, wallHeight/2, 8, 8, wallHeight, wallThickness);

  // SOUTHEAST CORRIDOR (30, 18) - 4x12
  createFloor(30, 14, 4, 12);
  createWall(28, wallHeight/2, 14, wallThickness, wallHeight, 12);
  createWall(32, wallHeight/2, 14, wallThickness, wallHeight, 12);

  // SOUTHEAST ROOM (30, 28) - 14x14
  createFloor(30, 28, 14, 14);
  createWall(30, wallHeight/2, 35, 14, wallHeight, wallThickness);
  createWall(28, wallHeight/2, 21, 4, wallHeight, wallThickness);
  createWall(32, wallHeight/2, 21, 4, wallHeight, wallThickness);
  createWall(37, wallHeight/2, 28, wallThickness, wallHeight, 14);
  createWall(23, wallHeight/2, 28, wallThickness, wallHeight, 14);

  // SOUTH CORRIDOR (0, 20) - 4x10
  createFloor(0, 15, 4, 10);
  createWall(-2, wallHeight/2, 15, wallThickness, wallHeight, 10);
  createWall(2, wallHeight/2, 15, wallThickness, wallHeight, 10);

  // SOUTH ROOM (0, 30) - 16x16
  createFloor(0, 30, 16, 16);
  createWall(0, wallHeight/2, 38, 16, wallHeight, wallThickness);
  createWall(-6, wallHeight/2, 22, 4, wallHeight, wallThickness);
  createWall(6, wallHeight/2, 22, 4, wallHeight, wallThickness);
  createWall(8, wallHeight/2, 26, wallThickness, wallHeight, 4);
  createWall(8, wallHeight/2, 34, wallThickness, wallHeight, 8);
  createWall(-8, wallHeight/2, 26, wallThickness, wallHeight, 4);
  createWall(-8, wallHeight/2, 34, wallThickness, wallHeight, 8);

  // SOUTHWEST CORRIDOR (-18, 30) - 12x4
  createFloor(-14, 30, 12, 4);
  createWall(-14, wallHeight/2, 28, 12, wallHeight, wallThickness);
  createWall(-14, wallHeight/2, 32, 12, wallHeight, wallThickness);

  // SOUTHWEST ROOM (-28, 30) - 14x14
  createFloor(-28, 30, 14, 14);
  createWall(-28, wallHeight/2, 37, 14, wallHeight, wallThickness);
  createWall(-28, wallHeight/2, 23, 14, wallHeight, wallThickness);
  createWall(-35, wallHeight/2, 30, wallThickness, wallHeight, 14);
  createWall(-21, wallHeight/2, 28, wallThickness, wallHeight, 4);
  createWall(-21, wallHeight/2, 32, wallThickness, wallHeight, 4);

  // SOUTHEAST LOWER CORRIDOR (18, 30) - 12x4
  createFloor(14, 30, 12, 4);
  createWall(14, wallHeight/2, 28, 12, wallHeight, wallThickness);
  createWall(14, wallHeight/2, 32, 12, wallHeight, wallThickness);

  // SOUTHEAST LOWER ROOM (28, 30) - 14x14
  createFloor(28, 30, 14, 14);
  createWall(28, wallHeight/2, 37, 14, wallHeight, wallThickness);
  createWall(28, wallHeight/2, 23, 14, wallHeight, wallThickness);
  createWall(35, wallHeight/2, 30, wallThickness, wallHeight, 14);
  createWall(21, wallHeight/2, 28, wallThickness, wallHeight, 4);
  createWall(21, wallHeight/2, 32, wallThickness, wallHeight, 4);

  // WEST CORRIDOR (-20, 0) - 10x4
  createFloor(-15, 0, 10, 4);
  createWall(-15, wallHeight/2, -2, 10, wallHeight, wallThickness);
  createWall(-15, wallHeight/2, 2, 10, wallHeight, wallThickness);

  // WEST ROOM (-30, 0) - 16x16
  createFloor(-30, 0, 16, 16);
  createWall(-22, wallHeight/2, -6, wallThickness, wallHeight, 4);
  createWall(-22, wallHeight/2, 6, wallThickness, wallHeight, 4);
  createWall(-38, wallHeight/2, 0, wallThickness, wallHeight, 16);
  createWall(-30, wallHeight/2, -8, 16, wallHeight, wallThickness);
  createWall(-26, wallHeight/2, 8, 8, wallHeight, wallThickness);
  createWall(-34, wallHeight/2, 8, 8, wallHeight, wallThickness);

  // NORTHWEST UPPER CORRIDOR (-30, -18) - 4x12
  createFloor(-30, -14, 4, 12);
  createWall(-32, wallHeight/2, -14, wallThickness, wallHeight, 12);
  createWall(-28, wallHeight/2, -14, wallThickness, wallHeight, 12);

  // NORTHWEST UPPER ROOM (-30, -28) - 12x12
  createFloor(-30, -28, 12, 12);
  createWall(-30, wallHeight/2, -34, 12, wallHeight, wallThickness);
  createWall(-28, wallHeight/2, -22, 4, wallHeight, wallThickness);
  createWall(-32, wallHeight/2, -22, 4, wallHeight, wallThickness);
  createWall(-36, wallHeight/2, -28, wallThickness, wallHeight, 12);
  createWall(-24, wallHeight/2, -28, wallThickness, wallHeight, 12);

  // SOUTHWEST LOWER CORRIDOR (-30, 18) - 4x12
  createFloor(-30, 14, 4, 12);
  createWall(-32, wallHeight/2, 14, wallThickness, wallHeight, 12);
  createWall(-28, wallHeight/2, 14, wallThickness, wallHeight, 12);

  // SOUTHWEST LOWER ROOM (-30, 28) - 12x12
  createFloor(-30, 28, 12, 12);
  createWall(-30, wallHeight/2, 34, 12, wallHeight, wallThickness);
  createWall(-28, wallHeight/2, 22, 4, wallHeight, wallThickness);
  createWall(-32, wallHeight/2, 22, 4, wallHeight, wallThickness);
  createWall(-36, wallHeight/2, 28, wallThickness, wallHeight, 12);
  createWall(-24, wallHeight/2, 28, wallThickness, wallHeight, 12);

  // Player spawn
  level.spawnPoints.push({
    position: new THREE.Vector3(0, 1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    type: 'player',
  });

  // ENEMIES (30 total)
  // Central Hub (3)
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(6, 1, 6), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-6, 1, 6), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(0, 1, -6), rotation: new THREE.Euler(0, Math.PI, 0), patrolPoints: [] });

  // North Room (3)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(0, 1, -30), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(4, 1, -26), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-4, 1, -34), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Northwest Room (2)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(-28, 1, -30), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-25, 1, -27), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Northeast Room (2)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(28, 1, -30), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(25, 1, -33), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // East Room (3)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(30, 1, 0), rotation: new THREE.Euler(0, Math.PI, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(26, 1, 4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(34, 1, -4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Southeast Room (2)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(30, 1, 28), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(27, 1, 31), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // South Room (3)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(0, 1, 30), rotation: new THREE.Euler(0, Math.PI, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(4, 1, 26), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-4, 1, 34), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Southwest Room (2)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-28, 1, 30), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-25, 1, 33), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Southeast Lower Room (2)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(28, 1, 30), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(25, 1, 27), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // West Room (3)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(-30, 1, 0), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-26, 1, 4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-34, 1, -4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Northwest Upper Room (2)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-30, 1, -28), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-27, 1, -25), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Southwest Lower Room (1)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-30, 1, 28), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // Powerups
  level.powerups.push({ type: PowerupType.HEALTH, position: new THREE.Vector3(0, 1, -30), respawnTime: null });
  level.powerups.push({ type: PowerupType.AMMO, position: new THREE.Vector3(30, 1, 0), respawnTime: null });
  level.powerups.push({ type: PowerupType.HEALTH, position: new THREE.Vector3(0, 1, 30), respawnTime: null });
  level.powerups.push({ type: PowerupType.AMMO, position: new THREE.Vector3(-30, 1, 0), respawnTime: null });

  return level;
}
