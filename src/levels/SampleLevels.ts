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

  // Helper function to create a room
  const createRoom = (x: number, z: number, width: number, depth: number) => {
    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      floorMaterial
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, 0, z);
    floor.receiveShadow = true;
    level.addGeometry(floor);

    // Walls
    const wallHeight = 5;
    
    // North wall
    const northWall = new THREE.Mesh(
      new THREE.BoxGeometry(width, wallHeight, 0.5),
      wallMaterial
    );
    northWall.position.set(x, wallHeight / 2, z - depth / 2);
    level.addGeometry(northWall);

    // South wall
    const southWall = new THREE.Mesh(
      new THREE.BoxGeometry(width, wallHeight, 0.5),
      wallMaterial
    );
    southWall.position.set(x, wallHeight / 2, z + depth / 2);
    level.addGeometry(southWall);

    // East wall
    const eastWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, wallHeight, depth),
      wallMaterial
    );
    eastWall.position.set(x + width / 2, wallHeight / 2, z);
    level.addGeometry(eastWall);

    // West wall
    const westWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, wallHeight, depth),
      wallMaterial
    );
    westWall.position.set(x - width / 2, wallHeight / 2, z);
    level.addGeometry(westWall);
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

    // Walls (only sides, no ends for connections)
    const wallHeight = 5;
    
    if (width < depth) {
      // Vertical corridor - add east/west walls
      const eastWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, wallHeight, depth),
        wallMaterial
      );
      eastWall.position.set(x + width / 2, wallHeight / 2, z);
      level.addGeometry(eastWall);

      const westWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, wallHeight, depth),
        wallMaterial
      );
      westWall.position.set(x - width / 2, wallHeight / 2, z);
      level.addGeometry(westWall);
    } else {
      // Horizontal corridor - add north/south walls
      const northWall = new THREE.Mesh(
        new THREE.BoxGeometry(width, wallHeight, 0.5),
        wallMaterial
      );
      northWall.position.set(x, wallHeight / 2, z - depth / 2);
      level.addGeometry(northWall);

      const southWall = new THREE.Mesh(
        new THREE.BoxGeometry(width, wallHeight, 0.5),
        wallMaterial
      );
      southWall.position.set(x, wallHeight / 2, z + depth / 2);
      level.addGeometry(southWall);
    }
  };

  // LAYOUT: Central hub with 4 wings, each wing has corridors leading to rooms
  
  // Central Hub (Room 1) - Large starting area
  createRoom(0, 0, 20, 20);

  // NORTH WING
  // Corridor 1: North from hub
  createCorridor(0, -20, 4, 10);
  
  // Room 2: North room (medium)
  createRoom(0, -35, 15, 15);
  
  // Corridor 2: Northwest branch
  createCorridor(-12, -35, 10, 4);
  
  // Room 3: Northwest room (small)
  createRoom(-25, -35, 12, 12);
  
  // Corridor 3: Northeast branch
  createCorridor(12, -35, 10, 4);
  
  // Room 4: Northeast room (small)
  createRoom(25, -35, 12, 12);

  // EAST WING
  // Corridor 4: East from hub
  createCorridor(20, 0, 10, 4);
  
  // Room 5: East room (large)
  createRoom(35, 0, 18, 18);
  
  // Corridor 5: Southeast branch
  createCorridor(35, 15, 4, 10);
  
  // Room 6: Southeast room (medium)
  createRoom(35, 30, 14, 14);
  
  // Corridor 6: Northeast upper branch
  createCorridor(35, -15, 4, 10);
  
  // Room 7: Northeast upper room (medium)
  createRoom(35, -30, 14, 14);

  // SOUTH WING
  // Corridor 7: South from hub
  createCorridor(0, 20, 4, 10);
  
  // Room 8: South room (large)
  createRoom(0, 35, 18, 18);
  
  // Corridor 8: Southwest branch
  createCorridor(-12, 35, 10, 4);
  
  // Room 9: Southwest room (medium)
  createRoom(-25, 35, 14, 14);
  
  // Corridor 9: Southeast branch
  createCorridor(12, 35, 10, 4);
  
  // Room 10: Southeast lower room (medium)
  createRoom(25, 35, 14, 14);

  // WEST WING
  // Corridor 10: West from hub
  createCorridor(-20, 0, 10, 4);
  
  // Room 11: West room (large)
  createRoom(-35, 0, 18, 18);
  
  // Corridor 11: Northwest upper branch
  createCorridor(-35, -15, 4, 10);
  
  // Room 12: Northwest upper room (small)
  createRoom(-35, -30, 12, 12);
  
  // Corridor 12: Southwest branch
  createCorridor(-35, 15, 4, 10);
  
  // Room 13: Southwest lower room (small)
  createRoom(-35, 30, 12, 12);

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
    position: new THREE.Vector3(0, 1, -20),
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
    position: new THREE.Vector3(-25, 1, -35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-22, 1, -32),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 4 - Northeast room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(25, 1, -35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(22, 1, -38),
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
    position: new THREE.Vector3(-25, 1, 35),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });
  level.enemies.push({
    type: EnemyType.GRUNT,
    position: new THREE.Vector3(-22, 1, 38),
    rotation: new THREE.Euler(0, 0, 0),
    patrolPoints: [],
  });

  // Room 10 - Southeast lower room (2 enemies)
  level.enemies.push({
    type: EnemyType.SOLDIER,
    position: new THREE.Vector3(25, 1, 35),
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
