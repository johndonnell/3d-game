/**
 * Level - Represents a game level
 */

import * as THREE from 'three';
import { EnemyType, PowerupType } from '../types';

export interface SpawnPoint {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  type: 'player' | 'enemy' | 'powerup';
}

export interface EnemySpawnData {
  type: EnemyType;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  patrolPoints: THREE.Vector3[];
}

export interface PowerupSpawnData {
  type: PowerupType;
  position: THREE.Vector3;
  respawnTime: number | null;
}

export interface LevelObjective {
  type: 'eliminate_all' | 'reach_exit' | 'collect_items' | 'survive_time';
  target: number;
  current: number;
}

export interface LiftData {
  mesh: THREE.Mesh; // BoxGeometry slab, direct child of level.geometry
  bottomTop: number; // walkable top height at the bottom stop
  topTop: number; // walkable top height at the top stop
  thickness: number;
  speed: number; // metres per second
  pause: number; // seconds to wait at each end
}

export class Level {
  id: string;
  name: string;
  geometry: THREE.Group;
  spawnPoints: SpawnPoint[];
  enemies: EnemySpawnData[];
  powerups: PowerupSpawnData[];
  objective: LevelObjective;
  /** Climbable volumes (player climbs while inside one). */
  ladders: THREE.Box3[] = [];
  /** Moving platforms. */
  lifts: LiftData[] = [];

  constructor(
      id: string,
      name: string,
      objective: LevelObjective
    ) {
      this.id = id;
      this.name = name;
      this.geometry = new THREE.Group();
      this.geometry.name = 'level'; // Name the geometry group for easy access
      this.spawnPoints = [];
      this.enemies = [];
      this.powerups = [];
      this.objective = objective;
    }

  initialize(scene: THREE.Scene): void {
    scene.add(this.geometry);
  }

  cleanup(): void {
    this.geometry.clear();
  }

  addGeometry(mesh: THREE.Mesh): void {
    this.geometry.add(mesh);
  }

  getPlayerSpawn(): SpawnPoint | null {
    return this.spawnPoints.find(sp => sp.type === 'player') || null;
  }
}
