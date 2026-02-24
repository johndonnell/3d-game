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
  const corridorMaterial = new THREE.MeshStandardMaterial({ color: 0x404040 });

  // Helper function to create a wall segment
  const createWallSegment = (x: number, y: number, z: number, width: number, height: number, depth: number) => {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      wallMaterial
    );
    wall.position.set(x, y, z);
    level.addGeometry(wall);
  };

  // Helper function to create a room with doorways
  const createRoom = (
    x: number, 
    z: number, 
    width: number, 
    depth: number,
    doorways: { north?: boolean; south?: boolean; east?: boolean; west?: boolean }
  ) => {
    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      floorMaterial
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, 0, z);
    floor.receiveShadow = true;
    level.addGeometry(floor);

    const wallHeight = 5;
    const doorWidth = 3;

    // North wall (with optional doorway)
    if (doorways.north) {
      const sideWidth = (width - doorWidth) / 2;
      createWallSegment(x - width/2 + sideWidth/2, wallHeight/2, z - depth/2, sideWidth, wallHeight, 0.5);
      createWallSegment(x + width/2 - sideWidth/2, wallHeight/2, z - depth/2, sideWidth, wallHeight, 0.5);
    } else {
      createWallSegment(x, wallHeight/2, z - depth/2, width, wallHeight, 0.5);
    }

    // South wall (with optional doorway)
    if (doorways.south) {
      const sideWidth = (width - doorWidth) / 2;
      createWallSegment(x - width/2 + sideWidth/2, wallHeight/2, z + depth/2, sideWidth, wallHeight, 0.5);
      createWallSegment(x + width/2 - sideWidth/2, wallHeight/2, z + depth/2, sideWidth, wallHeight, 0.5);
    } else {
      createWallSegment(x, wallHeight/2, z + depth/2, width, wallHeight, 0.5);
    }

    // East wall (with optional doorway)
    if (doorways.east) {
      const sideDepth = (depth - doorWidth) / 2;
      createWallSegment(x + width/2, wallHeight/2, z - depth/2 + sideDepth/2, 0.5, wallHeight, sideDepth);
      createWallSegment(x + width/2, wallHeight/2, z + depth/2 - sideDepth/2, 0.5, wallHeight, sideDepth);
    } else {
      createWallSegment(x + width/2, wallHeight/2, z, 0.5, wallHeight, depth);
    }

    // West wall (with optional doorway)
    if (doorways.west) {
      const sideDepth = (depth - doorWidth) / 2;
      createWallSegment(x - width/2, wallHeight/2, z - depth/2 + sideDepth/2, 0.5, wallHeight, sideDepth);
      createWallSegment(x - width/2, wallHeight/2, z + depth/2 - sideDepth/2, 0.5, wallHeight, sideDepth);
    } else {
      createWallSegment(x - width/2, wallHeight/2, z, 0.5, wallHeight, depth);
    }
  };

  // Helper function to create a corridor
  const createCorridor = (x: number, z: number, width: number, depth: number) => {
    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      corridorMaterial
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, 0, z);
    floor.receiveShadow = true;
    level.addGeometry(floor);

    const wallHeight = 5;
    
    if (width < depth) {
      // Vertical corridor - add east/west walls
      createWallSegment(x + width/2, wallHeight/2, z, 0.5, wallHeight, depth);
      createWallSegment(x - width/2, wallHeight/2, z, 0.5, wallHeight, depth);
    } else {
      // Horizontal corridor - add north/south walls
      createWallSegment(x, wallHeight/2, z - depth/2, width, wallHeight, 0.5);
      createWallSegment(x, wallHeight/2, z + depth/2, width, wallHeight, 0.5);
    }
  };

  // LAYOUT: Central hub with 4 wings
  
  // Central Hub (Room 1) - doorways on all 4 sides
  createRoom(0, 0, 20, 20, { north: true, south: true, east: true, west: true });

  // NORTH WING
  // Corridor 1: North from hub
  createCorridor(0, -15, 4, 10);
  
  // Room 2: North room - doorways south (to corridor), west and east (to branches)
  createRoom(0, -35, 15, 15, { south: true, west: true, east: true });
  
  // Corridor 2: Northwest branch
  createCorridor(-17, -35, 10, 4);
  
  // Room 3: Northwest room - doorway east (to corridor)
  createRoom(-30, -35, 12, 12, { east: true });
  
  // Corridor 3: Northeast branch
  createCorridor(17, -35, 10, 4);
  
  // Room 4: Northeast room - doorway west (to corridor)
  createRoom(30, -35, 12, 12, { west: true });

  // EAST WING
  // Corridor 4: East from hub
  createCorridor(15, 0, 10, 4);
  
  // Room 5: East room - doorways west (to corridor), north and south (to branches)
  createRoom(35, 0, 18, 18, { west: true, north: true, south: true });
  
  // Corridor 5: Southeast branch
  createCorridor(35, 18, 4, 10);
  
  // Room 6: Southeast room - doorway north (to corridor)
  createRoom(35, 30, 14, 14, { north: true });
  
  // Corridor 6: Northeast upper branch
  createCorridor(35, -18, 4, 10);
  
  // Room 7: Northeast upper room - doorway south (to corridor)
  createRoom(35, -30, 14, 14, { south: true });

  // SOUTH WING
  // Corridor 7: South from hub
  createCorridor(0, 15, 4, 10);
  
  // Room 8: South room - doorways north (to corridor), west and east (to branches)
  createRoom(0, 35, 18, 18, { north: true, west: true, east: true });
  
  // Corridor 8: Southwest branch
  createCorridor(-17, 35, 10, 4);
  
  // Room 9: Southwest room - doorway east (to corridor)
  createRoom(-30, 35, 14, 14, { east: true });
  
  // Corridor 9: Southeast branch
  createCorridor(17, 35, 10, 4);
  
  // Room 10: Southeast lower room - doorway west (to corridor)
  createRoom(30, 35, 14, 14, { west: true });

  // WEST WING
  // Corridor 10: West from hub
  createCorridor(-15, 0, 10, 4);
  
  // Room 11: West room - doorways east (to corridor), north and south (to branches)
  createRoom(-35, 0, 18, 18, { east: true, north: true, south: true });
  
  // Corridor 11: Northwest upper branch
  createCorridor(-35, -18, 4, 10);
  
  // Room 12: Northwest upper room - doorway south (to corridor)
  createRoom(-35, -30, 12, 12, { south: true });
  
  // Corridor 12: Southwest branch
  createCorridor(-35, 18, 4, 10);
  
  // Room 13: Southwest lower room - doorway north (to corridor)
  createRoom(-35, 30, 12, 12, { north: true });

  // Player spawn in central hub
  level.spawnPoints.push({
    position: new THREE.Vector3(0, 1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    type: 'player',
  });

  // ENEMY PLACEMENT (30 enemies total)
  
  // Central Hub (3 enemies)
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(8, 1, 8),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-8, 1, 8),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(0, 1, -8),
    rotation: new THREE.Euler(0, Math.PI, 0),
    patrolPoints: [],
  });

  // Corridor 1 (1 enemy)
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(0, 1, -15),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 2 - North room (3 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(0, 1, -35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(5, 1, -30),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-5, 1, -40),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 3 - Northwest room (2 enemies)
  level.enemies.push({
    type: EnemyType.HEAVY,
    position: new THREE.Vector3(-30, 1, -35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-27, 1, -32),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 4 - Northeast room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(30, 1, -35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(27, 1, -38),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 5 - East room (3 enemies)
  level.enemies.push({
    type: EnemyType.HEAVY,
    position: new THREE.Vector3(35, 1, 0),
    rotation: new THREE.Euler(0, Math.PI, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(30, 1, 5),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(40, 1, -5),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 6 - Southeast room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(35, 1, 30),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(32, 1, 33),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 7 - Northeast upper room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(35, 1, -30),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(38, 1, -27),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 8 - South room (3 enemies)
  level.enemies.push({
    type: EnemyType.HEAVY,
    position: new THREE.Vector3(0, 1, 35),
    rotation: new THREE.Euler(0, Math.PI, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(5, 1, 30),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-5, 1, 40),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 9 - Southwest room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(-30, 1, 35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-27, 1, 38),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 10 - Southeast lower room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(30, 1, 35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(28, 1, 32),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 11 - West room (3 enemies)
  level.enemies.push({
    type: EnemyType.HEAVY,
    position: new THREE.Vector3(-35, 1, 0),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(-30, 1, 5),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-40, 1, -5),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 12 - Northwest upper room (1 enemy)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(-35, 1, -30),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 13 - Southwest lower room (1 enemy)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(-35, 1, 30),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Powerup spawns scattered throughout
  level.powerups.push({
    type: PowerupType.HEALTH,
    position: new THREE.Vector3(0, 1, -35),
    respawnTime: null,
  });

  level.powerups.push({
    type: PowerupType.AMMO,
    position: new THREE.Vector3(35, 1, 0),
    respawnTime: null,
  });

  level.powerups.push({
    type: PowerupType.HEALTH,
    position: new THREE.Vector3(0, 1, 35),
    respawnTime: null,
  });

  level.powerups.push({
    type: PowerupType.AMMO,
    position: new THREE.Vector3(-35, 1, 0),
    respawnTime: null,
  });

  return level;
}
