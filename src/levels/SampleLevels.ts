/**
 * Sample levels for testing
 */

import * as THREE from 'three';
import { Level } from './Level';
import { EnemyType, PowerupType } from '../types';

export function createLevel1(): Level {
  const level = new Level('level1', 'Facility Complex', {
    type: 'eliminate_all',
    target: 130,
    current: 0,
  });

  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x9a968c });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x6b7088 });

  const wallHeight = 5;
  const wallThickness = 0.5;

  // Helper to create a complete floor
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

  // Helper to create a wall
  const createWall = (x: number, z: number, width: number, depth: number) => {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(width, wallHeight, depth),
      wallMaterial
    );
    wall.position.set(x, wallHeight / 2, z);
    level.addGeometry(wall);
  };

  // Create a simple 3x3 grid layout with central hub and 8 surrounding areas
  // Each cell is 20x20, corridors are 4 units wide
  
  const roomSize = 20;
  const corridorWidth = 4;
  const halfRoom = roomSize / 2;
  const halfCorridor = corridorWidth / 2;

  // ===== CENTRAL HUB (0, 0) =====
  createFloor(0, 0, roomSize, roomSize);
  
  // North wall with doorway
  createWall(-halfRoom + 4, -halfRoom, 8, wallThickness);
  createWall(halfRoom - 4, -halfRoom, 8, wallThickness);
  
  // South wall with doorway
  createWall(-halfRoom + 4, halfRoom, 8, wallThickness);
  createWall(halfRoom - 4, halfRoom, 8, wallThickness);
  
  // East wall with doorway
  createWall(halfRoom, -halfRoom + 4, wallThickness, 8);
  createWall(halfRoom, halfRoom - 4, wallThickness, 8);
  
  // West wall with doorway
  createWall(-halfRoom, -halfRoom + 4, wallThickness, 8);
  createWall(-halfRoom, halfRoom - 4, wallThickness, 8);

  // ===== NORTH CORRIDOR (0, -20) =====
  createFloor(0, -roomSize, corridorWidth, roomSize);
  createWall(-halfCorridor, -roomSize, wallThickness, roomSize);
  createWall(halfCorridor, -roomSize, wallThickness, roomSize);

  // ===== NORTH ROOM (0, -40) =====
  createFloor(0, -roomSize * 2, roomSize, roomSize);
  
  // North wall
  createWall(0, -roomSize * 2 - halfRoom, roomSize, wallThickness);
  
  // South wall with doorway (connects to corridor)
  createWall(-halfRoom + 4, -roomSize * 2 + halfRoom, 8, wallThickness);
  createWall(halfRoom - 4, -roomSize * 2 + halfRoom, 8, wallThickness);
  
  // East wall with doorway
  createWall(halfRoom, -roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(halfRoom, -roomSize * 2 + halfRoom - 4, wallThickness, 8);
  
  // West wall with doorway
  createWall(-halfRoom, -roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(-halfRoom, -roomSize * 2 + halfRoom - 4, wallThickness, 8);

  // ===== NORTHEAST CORRIDOR (20, -40) =====
  createFloor(roomSize, -roomSize * 2, roomSize, corridorWidth);
  createWall(roomSize, -roomSize * 2 - halfCorridor, roomSize, wallThickness);
  createWall(roomSize, -roomSize * 2 + halfCorridor, roomSize, wallThickness);

  // ===== NORTHEAST ROOM (40, -40) =====
  createFloor(roomSize * 2, -roomSize * 2, roomSize, roomSize);
  
  createWall(roomSize * 2, -roomSize * 2 - halfRoom, roomSize, wallThickness);
  createWall(roomSize * 2, -roomSize * 2 + halfRoom, roomSize, wallThickness);
  createWall(roomSize * 2 + halfRoom, -roomSize * 2, wallThickness, roomSize);
  
  // West wall with doorway
  createWall(roomSize * 2 - halfRoom, -roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(roomSize * 2 - halfRoom, -roomSize * 2 + halfRoom - 4, wallThickness, 8);

  // ===== NORTHWEST CORRIDOR (-20, -40) =====
  createFloor(-roomSize, -roomSize * 2, roomSize, corridorWidth);
  createWall(-roomSize, -roomSize * 2 - halfCorridor, roomSize, wallThickness);
  createWall(-roomSize, -roomSize * 2 + halfCorridor, roomSize, wallThickness);

  // ===== NORTHWEST ROOM (-40, -40) =====
  createFloor(-roomSize * 2, -roomSize * 2, roomSize, roomSize);
  
  createWall(-roomSize * 2, -roomSize * 2 - halfRoom, roomSize, wallThickness);
  createWall(-roomSize * 2, -roomSize * 2 + halfRoom, roomSize, wallThickness);
  createWall(-roomSize * 2 - halfRoom, -roomSize * 2, wallThickness, roomSize);
  
  // East wall with doorway
  createWall(-roomSize * 2 + halfRoom, -roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(-roomSize * 2 + halfRoom, -roomSize * 2 + halfRoom - 4, wallThickness, 8);

  // ===== EAST CORRIDOR (20, 0) =====
  createFloor(roomSize, 0, roomSize, corridorWidth);
  createWall(roomSize, -halfCorridor, roomSize, wallThickness);
  createWall(roomSize, halfCorridor, roomSize, wallThickness);

  // ===== EAST ROOM (40, 0) =====
  createFloor(roomSize * 2, 0, roomSize, roomSize);
  
  createWall(roomSize * 2, -halfRoom, roomSize, wallThickness);
  createWall(roomSize * 2, halfRoom, roomSize, wallThickness);
  createWall(roomSize * 2 + halfRoom, 0, wallThickness, roomSize);
  
  // West wall with doorway
  createWall(roomSize * 2 - halfRoom, -halfRoom + 4, wallThickness, 8);
  createWall(roomSize * 2 - halfRoom, halfRoom - 4, wallThickness, 8);

  // ===== WEST CORRIDOR (-20, 0) =====
  createFloor(-roomSize, 0, roomSize, corridorWidth);
  createWall(-roomSize, -halfCorridor, roomSize, wallThickness);
  createWall(-roomSize, halfCorridor, roomSize, wallThickness);

  // ===== WEST ROOM (-40, 0) =====
  createFloor(-roomSize * 2, 0, roomSize, roomSize);
  
  createWall(-roomSize * 2, -halfRoom, roomSize, wallThickness);
  createWall(-roomSize * 2, halfRoom, roomSize, wallThickness);
  createWall(-roomSize * 2 - halfRoom, 0, wallThickness, roomSize);
  
  // East wall with doorway
  createWall(-roomSize * 2 + halfRoom, -halfRoom + 4, wallThickness, 8);
  createWall(-roomSize * 2 + halfRoom, halfRoom - 4, wallThickness, 8);

  // ===== SOUTH CORRIDOR (0, 20) =====
  createFloor(0, roomSize, corridorWidth, roomSize);
  createWall(-halfCorridor, roomSize, wallThickness, roomSize);
  createWall(halfCorridor, roomSize, wallThickness, roomSize);

  // ===== SOUTH ROOM (0, 40) =====
  createFloor(0, roomSize * 2, roomSize, roomSize);
  
  // North wall with doorway
  createWall(-halfRoom + 4, roomSize * 2 - halfRoom, 8, wallThickness);
  createWall(halfRoom - 4, roomSize * 2 - halfRoom, 8, wallThickness);
  
  // South wall
  createWall(0, roomSize * 2 + halfRoom, roomSize, wallThickness);
  
  // East wall with doorway
  createWall(halfRoom, roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(halfRoom, roomSize * 2 + halfRoom - 4, wallThickness, 8);
  
  // West wall with doorway
  createWall(-halfRoom, roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(-halfRoom, roomSize * 2 + halfRoom - 4, wallThickness, 8);

  // ===== SOUTHEAST CORRIDOR (20, 40) =====
  createFloor(roomSize, roomSize * 2, roomSize, corridorWidth);
  createWall(roomSize, roomSize * 2 - halfCorridor, roomSize, wallThickness);
  createWall(roomSize, roomSize * 2 + halfCorridor, roomSize, wallThickness);

  // ===== SOUTHEAST ROOM (40, 40) =====
  createFloor(roomSize * 2, roomSize * 2, roomSize, roomSize);
  
  createWall(roomSize * 2, roomSize * 2 - halfRoom, roomSize, wallThickness);
  createWall(roomSize * 2, roomSize * 2 + halfRoom, roomSize, wallThickness);
  createWall(roomSize * 2 + halfRoom, roomSize * 2, wallThickness, roomSize);
  
  // West wall with doorway
  createWall(roomSize * 2 - halfRoom, roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(roomSize * 2 - halfRoom, roomSize * 2 + halfRoom - 4, wallThickness, 8);

  // ===== SOUTHWEST CORRIDOR (-20, 40) =====
  createFloor(-roomSize, roomSize * 2, roomSize, corridorWidth);
  createWall(-roomSize, roomSize * 2 - halfCorridor, roomSize, wallThickness);
  createWall(-roomSize, roomSize * 2 + halfCorridor, roomSize, wallThickness);

  // ===== SOUTHWEST ROOM (-40, 40) =====
  createFloor(-roomSize * 2, roomSize * 2, roomSize, roomSize);
  
  createWall(-roomSize * 2, roomSize * 2 - halfRoom, roomSize, wallThickness);
  createWall(-roomSize * 2, roomSize * 2 + halfRoom, roomSize, wallThickness);
  createWall(-roomSize * 2 - halfRoom, roomSize * 2, wallThickness, roomSize);
  
  // East wall with doorway
  createWall(-roomSize * 2 + halfRoom, roomSize * 2 - halfRoom + 4, wallThickness, 8);
  createWall(-roomSize * 2 + halfRoom, roomSize * 2 + halfRoom - 4, wallThickness, 8);

  // Player spawn
  level.spawnPoints.push({
    position: new THREE.Vector3(0, 1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    type: 'player',
  });

  // ENEMIES (130 total) - Original 30 + 100 additional grunts
  // Central Hub (player spawn - keep original 3)
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(6, 1, 6), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-6, 1, 6), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(0, 1, -6), rotation: new THREE.Euler(0, Math.PI, 0), patrolPoints: [] });

  // North Room (original 3 + 12 grunts = 15 total)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(0, 1, -40), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(6, 1, -36), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-6, 1, -44), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 12; i++) {
    const x = -8 + (i % 4) * 5;
    const z = -48 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // Northeast Room (original 3 + 13 grunts = 16 total)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(40, 1, -40), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(36, 1, -36), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(44, 1, -44), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 13; i++) {
    const x = 32 + (i % 4) * 5;
    const z = -48 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // Northwest Room (original 3 + 12 grunts = 15 total)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(-40, 1, -40), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-36, 1, -36), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-44, 1, -44), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 12; i++) {
    const x = -48 + (i % 4) * 5;
    const z = -48 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // East Room (original 3 + 12 grunts = 15 total)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(40, 1, 0), rotation: new THREE.Euler(0, Math.PI, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(36, 1, 4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(44, 1, -4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 12; i++) {
    const x = 32 + (i % 4) * 5;
    const z = -8 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // West Room (original 3 + 13 grunts = 16 total)
  level.enemies.push({ type: EnemyType.HEAVY, position: new THREE.Vector3(-40, 1, 0), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-36, 1, 4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-44, 1, -4), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 13; i++) {
    const x = -48 + (i % 4) * 5;
    const z = -8 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // South Room (original 3 + 12 grunts = 15 total)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(0, 1, 40), rotation: new THREE.Euler(0, Math.PI, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(6, 1, 36), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-6, 1, 44), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 12; i++) {
    const x = -8 + (i % 4) * 5;
    const z = 32 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // Southeast Room (original 3 + 13 grunts = 16 total)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(40, 1, 40), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(36, 1, 36), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(44, 1, 44), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 13; i++) {
    const x = 32 + (i % 4) * 5;
    const z = 32 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // Southwest Room (original 3 + 13 grunts = 16 total)
  level.enemies.push({ type: EnemyType.SOLDIER, position: new THREE.Vector3(-40, 1, 40), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-36, 1, 36), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(-44, 1, 44), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  for (let i = 0; i < 13; i++) {
    const x = -48 + (i % 4) * 5;
    const z = 32 + Math.floor(i / 4) * 5;
    level.enemies.push({ type: EnemyType.GRUNT, position: new THREE.Vector3(x, 1, z), rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });
  }

  // Powerups
  level.powerups.push({ type: PowerupType.HEALTH, position: new THREE.Vector3(0, 1, -40), respawnTime: null });
  level.powerups.push({ type: PowerupType.AMMO, position: new THREE.Vector3(40, 1, 0), respawnTime: null });
  level.powerups.push({ type: PowerupType.HEALTH, position: new THREE.Vector3(0, 1, 40), respawnTime: null });
  level.powerups.push({ type: PowerupType.AMMO, position: new THREE.Vector3(-40, 1, 0), respawnTime: null });

  return level;
}
