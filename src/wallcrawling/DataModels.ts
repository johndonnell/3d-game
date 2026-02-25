import { Vector3, Quaternion } from 'three';

/**
 * Represents a traversable surface in the pathfinding graph
 */
export interface Surface {
  id: string;
  center: Vector3;
  normal: Vector3;
  object: any;
}

/**
 * Represents a queued pathfinding request
 */
export interface PathRequest {
  start: Vector3;
  goal: Vector3;
  grunt: any;
  resolve: (path: Vector3[]) => void;
  priority: number;
}

/**
 * Represents the complete state of a grunt
 */
export interface GruntState {
  position: Vector3;
  bodyOrientation: Quaternion;
  headOrientation: Quaternion;
  velocity: Vector3;
  movementDirection: Vector3;
  currentSurface: any | null;
  isTransitioning: boolean;
  isInContact: boolean;
  currentPath: Vector3[];
  currentWaypointIndex: number;
}
