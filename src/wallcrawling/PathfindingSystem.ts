import { Vector3, Scene, BoxGeometry, Object3D } from 'three';
import { Surface, PathRequest } from './DataModels';

interface Face {
  center: Vector3;
  normal: Vector3;
}

interface SurfaceNode {
  surface: Surface;
  neighbors: Surface[];
}

/**
 * 3D pathfinding system for wall-crawling grunts
 */
export class PathfindingSystem {
  private scene: Scene;
  private surfaceGraph: Map<string, SurfaceNode> | null;
  private pathQueue: PathRequest[];
  private maxRequestsPerFrame: number;
  private pathRecalculationThreshold: number;

  constructor(scene: Scene) {
    this.scene = scene;
    this.surfaceGraph = null;
    this.pathQueue = [];
    this.maxRequestsPerFrame = 10;
    this.pathRecalculationThreshold = 5.0;
  }

  /**
   * Builds a graph of connected surfaces
   */
  buildSurfaceGraph(): void {
    const surfaces = this.extractSurfaces();
    const graph = new Map<string, SurfaceNode>();

    for (const surface of surfaces) {
      const neighbors = this.findNeighboringSurfaces(surface, surfaces);
      graph.set(surface.id, {
        surface: surface,
        neighbors: neighbors
      });
    }

    this.surfaceGraph = graph;
  }

  /**
   * Extracts surfaces from scene geometry
   * @returns Extracted surfaces
   */
  extractSurfaces(): Surface[] {
    const surfaces: Surface[] = [];
    let surfaceId = 0;

    this.scene.traverse((object: Object3D) => {
      if (object instanceof Object3D && object.type === 'Mesh') {
        const mesh = object as any;
        if (mesh.geometry instanceof BoxGeometry) {
          // Extract faces from box geometry
          const faces = this.extractFacesFromBox(mesh);
          for (const face of faces) {
            surfaces.push({
              id: `surface_${surfaceId++}`,
              center: face.center,
              normal: face.normal,
              object: mesh
            });
          }
        }
      }
    });

    return surfaces;
  }

  /**
   * Extracts individual faces from a box geometry
   * @param boxObject - Box mesh object
   * @returns Extracted faces
   */
  extractFacesFromBox(boxObject: any): Face[] {
    const faces: Face[] = [];
    const geometry = boxObject.geometry;
    const position = boxObject.position;
    const quaternion = boxObject.quaternion;
    const scale = boxObject.scale;

    // Box has 6 faces
    const faceNormals = [
      new Vector3(0, 1, 0),   // top
      new Vector3(0, -1, 0),  // bottom
      new Vector3(1, 0, 0),   // right
      new Vector3(-1, 0, 0),  // left
      new Vector3(0, 0, 1),   // front
      new Vector3(0, 0, -1)   // back
    ];

    const halfSize = new Vector3(
      geometry.parameters.width / 2,
      geometry.parameters.height / 2,
      geometry.parameters.depth / 2
    ).multiply(scale);

    for (const localNormal of faceNormals) {
      const worldNormal = localNormal.clone().applyQuaternion(quaternion);
      const offset = localNormal.clone().multiply(halfSize);
      const worldCenter = offset.applyQuaternion(quaternion).add(position);

      faces.push({
        center: worldCenter,
        normal: worldNormal
      });
    }

    return faces;
  }

  /**
   * Finds neighboring surfaces within transition range
   * @param surface - Source surface
   * @param allSurfaces - All available surfaces
   * @returns Neighboring surfaces
   */
  findNeighboringSurfaces(surface: Surface, allSurfaces: Surface[]): Surface[] {
    const neighbors: Surface[] = [];
    const transitionRange = 2.0;

    for (const other of allSurfaces) {
      if (other.id === surface.id) continue;

      const distance = surface.center.distanceTo(other.center);
      if (distance <= transitionRange) {
        neighbors.push(other);
      }
    }

    return neighbors;
  }

  /**
   * Requests a path from start to goal
   * @param start - Start position
   * @param goal - Goal position
   * @param grunt - Requesting grunt
   * @returns Path waypoints
   */
  requestPath(start: Vector3, goal: Vector3, grunt: any): Promise<Vector3[]> {
    return new Promise((resolve) => {
      this.pathQueue.push({
        start: start,
        goal: goal,
        grunt: grunt,
        resolve: resolve,
        priority: this.calculatePriority(grunt)
      });
    });
  }

  /** Drop queued requests (their grunts are gone, e.g. on a new run). The surface graph is kept. */
  clearQueue(): void {
    this.pathQueue.length = 0;
  }

  /**
   * Processes queued path requests
   * @param playerPosition - Current player position
   */
  processPathQueue(playerPosition: Vector3): void {
    // Sort by priority (distance to player)
    this.pathQueue.sort((a, b) => a.priority - b.priority);

    const requestsToProcess = Math.min(
      this.maxRequestsPerFrame,
      this.pathQueue.length
    );

    for (let i = 0; i < requestsToProcess; i++) {
      const request = this.pathQueue.shift();
      if (request) {
        const path = this.calculatePath(request.start, request.goal);
        request.resolve(path);
      }
    }
  }

  /**
   * Calculates path using A* across surface graph
   * @param start - Start position
   * @param goal - Goal position
   * @returns Path waypoints
   */
  calculatePath(start: Vector3, goal: Vector3): Vector3[] {
    if (!this.surfaceGraph) return [];

    const startSurface = this.findNearestSurface(start);
    const goalSurface = this.findNearestSurface(goal);

    if (!startSurface || !goalSurface) return [];

    // A* implementation
    const openSet = new Set<string>([startSurface.id]);
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[startSurface.id, 0]]);
    const fScore = new Map<string, number>([
      [startSurface.id, this.heuristic(start, goal)]
    ]);

    while (openSet.size > 0) {
      // Get node with lowest fScore
      let current: string | null = null;
      let lowestF = Infinity;
      for (const id of openSet) {
        const f = fScore.get(id) || Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = id;
        }
      }

      if (!current) break;

      if (current === goalSurface.id) {
        return this.reconstructPath(cameFrom, current, start, goal);
      }

      openSet.delete(current);
      const currentNode = this.surfaceGraph.get(current);
      if (!currentNode) continue;

      for (const neighbor of currentNode.neighbors) {
        const tentativeG = (gScore.get(current) || Infinity) + 
          this.distance(currentNode.surface, neighbor);

        if (tentativeG < (gScore.get(neighbor.id) || Infinity)) {
          cameFrom.set(neighbor.id, current);
          gScore.set(neighbor.id, tentativeG);
          fScore.set(neighbor.id, tentativeG + 
            this.heuristic(neighbor.center, goal));
          openSet.add(neighbor.id);
        }
      }
    }

    return []; // No path found
  }

  /**
   * Finds nearest surface to a position
   * @param position - Query position
   * @returns Nearest surface
   */
  findNearestSurface(position: Vector3): Surface | null {
    if (!this.surfaceGraph) return null;

    let nearest: Surface | null = null;
    let minDistance = Infinity;

    for (const [id, node] of this.surfaceGraph) {
      const distance = position.distanceTo(node.surface.center);
      if (distance < minDistance) {
        minDistance = distance;
        nearest = node.surface;
      }
    }

    return nearest;
  }

  /**
   * Calculates priority based on distance to player
   * @param grunt - Grunt requesting path
   * @returns Priority value (lower is higher priority)
   */
  private calculatePriority(grunt: any): number {
    return grunt.position.distanceTo(this.scene.userData.player?.position || new Vector3());
  }

  /**
   * Heuristic function for A* (Euclidean distance)
   * @param a - First position
   * @param b - Second position
   * @returns Estimated distance
   */
  private heuristic(a: Vector3, b: Vector3): number {
    return a.distanceTo(b);
  }

  /**
   * Distance between two surfaces
   * @param a - First surface
   * @param b - Second surface
   * @returns Distance
   */
  private distance(a: Surface, b: Surface): number {
    return a.center.distanceTo(b.center);
  }

  /**
   * Reconstructs path from A* result
   * @param cameFrom - Parent map from A*
   * @param current - Goal surface ID
   * @param start - Start position
   * @param goal - Goal position
   * @returns Path waypoints
   */
  private reconstructPath(cameFrom: Map<string, string>, current: string, start: Vector3, goal: Vector3): Vector3[] {
    const path: Vector3[] = [goal];
    
    while (cameFrom.has(current)) {
      current = cameFrom.get(current)!;
      const surface = this.surfaceGraph!.get(current)!.surface;
      path.unshift(surface.center);
    }
    
    path.unshift(start);
    return path;
  }
}
