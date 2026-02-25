# Design Document: Wall-Crawling Grunts

## Overview

This design enables grunt enemies to traverse any surface in 3D space (floors, walls, ceilings) while maintaining proper orientation and player-facing behavior. The system extends the existing EnemyAI class with surface detection, adhesion mechanics, 3D pathfinding, and smooth transitions between surfaces.

The core challenge is transforming 2D ground-based movement into full 3D surface traversal while maintaining performance with 130 simultaneous grunts. The design uses raycasting for surface detection, quaternion-based orientation, and an optimized pathfinding system that treats surfaces as a connected graph.

Key design principles:
- Minimal performance overhead through caching and query limits
- Smooth visual transitions using spherical interpolation
- Independent head rotation for player-facing behavior
- Graceful degradation when surfaces are unavailable

## Architecture

### System Components

```mermaid
graph TB
    EnemyAI[EnemyAI Class]
    SurfaceDetector[SurfaceDetector]
    SurfaceAdhesion[SurfaceAdhesion]
    PathfindingSystem[3D Pathfinding System]
    TransitionController[TransitionController]
    HeadController[HeadController]
    GameEngine[GameEngine]
    
    EnemyAI --> SurfaceDetector
    EnemyAI --> SurfaceAdhesion
    EnemyAI --> PathfindingSystem
    EnemyAI --> TransitionController
    EnemyAI --> HeadController
    GameEngine --> EnemyAI
    
    SurfaceDetector --> |Surface Data| SurfaceAdhesion
    SurfaceAdhesion --> |Position/Orientation| TransitionController
    PathfindingSystem --> |Path Waypoints| EnemyAI
```

### Component Responsibilities

**SurfaceDetector**
- Performs raycasts in 6 cardinal directions
- Identifies nearby surfaces and their normals
- Caches surface data for performance
- Updates at 10Hz minimum

**SurfaceAdhesion**
- Maintains grunt contact with current surface
- Calculates body orientation from surface normal
- Handles surface loss and reattachment
- Enforces 0.1 unit distance from surface

**3D Pathfinding System**
- Builds surface connectivity graph
- Calculates paths across multiple surfaces
- Prioritizes shorter paths
- Queues and prioritizes path requests

**TransitionController**
- Manages smooth surface-to-surface transitions
- Uses spherical linear interpolation (SLERP)
- Handles transition interruptions
- Prevents geometry clipping

**HeadController**
- Calculates head rotation to face player
- Enforces rotation limits (180° horizontal, 90° vertical)
- Updates independently of body orientation
- Maintains awareness during transitions

## Components and Interfaces

### SurfaceDetector

```javascript
class SurfaceDetector {
  constructor(grunt) {
    this.grunt = grunt;
    this.raycastDirections = [
      new Vector3(0, -1, 0),  // down
      new Vector3(0, 1, 0),   // up
      new Vector3(1, 0, 0),   // right
      new Vector3(-1, 0, 0),  // left
      new Vector3(0, 0, 1),   // forward
      new Vector3(0, 0, -1)   // backward
    ];
    this.detectionRange = 2.0;
    this.cachedSurface = null;
    this.cacheTimestamp = 0;
    this.cacheLifetime = 0.2; // seconds
    this.updateInterval = 0.1; // 10Hz
    this.lastUpdateTime = 0;
  }

  /**
   * Detects surfaces near the grunt
   * @param {number} currentTime - Current game time in seconds
   * @returns {Array<SurfaceData>} Array of detected surfaces
   */
  detectSurfaces(currentTime) {
    // Check if cache is valid
    if (this.cachedSurface && 
        (currentTime - this.cacheTimestamp) < this.cacheLifetime) {
      return [this.cachedSurface];
    }

    // Throttle updates to 10Hz
    if ((currentTime - this.lastUpdateTime) < this.updateInterval) {
      return this.cachedSurface ? [this.cachedSurface] : [];
    }

    const surfaces = [];
    const origin = this.grunt.position;
    const orientation = this.grunt.bodyOrientation;

    // Transform raycast directions by current orientation
    for (const localDir of this.raycastDirections) {
      const worldDir = localDir.clone().applyQuaternion(orientation);
      const hit = this.raycast(origin, worldDir, this.detectionRange);
      
      if (hit && hit.object.geometry instanceof BoxGeometry) {
        surfaces.push({
          point: hit.point,
          normal: hit.face.normal.clone().applyQuaternion(hit.object.quaternion),
          distance: hit.distance,
          object: hit.object
        });
      }
    }

    this.lastUpdateTime = currentTime;
    return surfaces;
  }

  /**
   * Selects the best surface based on movement direction
   * @param {Array<SurfaceData>} surfaces - Available surfaces
   * @param {Vector3} movementDirection - Current movement direction
   * @returns {SurfaceData|null} Selected surface or null
   */
  selectBestSurface(surfaces, movementDirection) {
    if (surfaces.length === 0) return null;
    if (surfaces.length === 1) return surfaces[0];

    // Prioritize surface closest to movement direction
    let bestSurface = surfaces[0];
    let bestAlignment = -Infinity;

    for (const surface of surfaces) {
      const toSurface = surface.point.clone().sub(this.grunt.position).normalize();
      const alignment = toSurface.dot(movementDirection);
      
      if (alignment > bestAlignment) {
        bestAlignment = alignment;
        bestSurface = surface;
      }
    }

    return bestSurface;
  }

  /**
   * Caches surface data for reuse
   * @param {SurfaceData} surface - Surface to cache
   * @param {number} timestamp - Current time
   */
  cacheSurface(surface, timestamp) {
    this.cachedSurface = surface;
    this.cacheTimestamp = timestamp;
  }

  /**
   * Performs a raycast query
   * @param {Vector3} origin - Ray origin
   * @param {Vector3} direction - Ray direction (normalized)
   * @param {number} maxDistance - Maximum ray distance
   * @returns {Object|null} Hit result or null
   */
  raycast(origin, direction, maxDistance) {
    // Implementation uses Three.js Raycaster
    const raycaster = new Raycaster(origin, direction, 0, maxDistance);
    const intersects = raycaster.intersectObjects(this.grunt.scene.children, true);
    return intersects.length > 0 ? intersects[0] : null;
  }
}
```

### SurfaceAdhesion

```javascript
class SurfaceAdhesion {
  constructor(grunt) {
    this.grunt = grunt;
    this.currentSurface = null;
    this.surfaceDistance = 0.1;
    this.reattachTimeout = 0.5;
    this.lostContactTime = null;
  }

  /**
   * Updates grunt position and orientation to adhere to surface
   * @param {SurfaceData} surface - Current surface
   * @param {number} deltaTime - Time since last update
   */
  adhereTo(surface, deltaTime) {
    if (!surface) {
      this.handleSurfaceLoss(deltaTime);
      return;
    }

    this.currentSurface = surface;
    this.lostContactTime = null;

    // Position grunt at fixed distance from surface
    const targetPosition = surface.point.clone()
      .add(surface.normal.clone().multiplyScalar(this.surfaceDistance));
    
    this.grunt.position.copy(targetPosition);

    // Calculate body orientation from surface normal
    const targetOrientation = this.calculateOrientation(surface.normal);
    this.grunt.bodyOrientation.copy(targetOrientation);
  }

  /**
   * Calculates body orientation from surface normal
   * @param {Vector3} surfaceNormal - Normal vector of the surface
   * @returns {Quaternion} Body orientation quaternion
   */
  calculateOrientation(surfaceNormal) {
    // Align grunt's up vector with surface normal
    const up = surfaceNormal.clone().normalize();
    const forward = this.grunt.movementDirection.clone().normalize();
    
    // Ensure forward is perpendicular to up
    forward.sub(up.clone().multiplyScalar(forward.dot(up))).normalize();
    
    // Calculate right vector
    const right = new Vector3().crossVectors(up, forward).normalize();
    
    // Recalculate forward to ensure orthogonality
    forward.crossVectors(right, up).normalize();

    // Create rotation matrix and convert to quaternion
    const matrix = new Matrix4();
    matrix.makeBasis(right, up, forward);
    
    return new Quaternion().setFromRotationMatrix(matrix);
  }

  /**
   * Handles loss of surface contact
   * @param {number} deltaTime - Time since last update
   */
  handleSurfaceLoss(deltaTime) {
    if (this.lostContactTime === null) {
      this.lostContactTime = 0;
    }

    this.lostContactTime += deltaTime;

    if (this.lostContactTime >= this.reattachTimeout) {
      // Apply gravity
      this.grunt.velocity.y -= 9.8 * deltaTime;
      this.grunt.position.add(
        this.grunt.velocity.clone().multiplyScalar(deltaTime)
      );
    }
  }

  /**
   * Checks if grunt is in contact with current surface
   * @returns {boolean} True if in contact
   */
  isInContact() {
    return this.currentSurface !== null && this.lostContactTime === null;
  }
}
```

### 3D Pathfinding System

```javascript
class PathfindingSystem {
  constructor(scene) {
    this.scene = scene;
    this.surfaceGraph = null;
    this.pathQueue = [];
    this.maxRequestsPerFrame = 10;
    this.pathRecalculationThreshold = 5.0;
  }

  /**
   * Builds a graph of connected surfaces
   */
  buildSurfaceGraph() {
    const surfaces = this.extractSurfaces();
    const graph = new Map();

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
   * Requests a path from start to goal
   * @param {Vector3} start - Start position
   * @param {Vector3} goal - Goal position
   * @param {Grunt} grunt - Requesting grunt
   * @returns {Promise<Array<Vector3>>} Path waypoints
   */
  requestPath(start, goal, grunt) {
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

  /**
   * Processes queued path requests
   * @param {Vector3} playerPosition - Current player position
   */
  processPathQueue(playerPosition) {
    // Sort by priority (distance to player)
    this.pathQueue.sort((a, b) => a.priority - b.priority);

    const requestsToProcess = Math.min(
      this.maxRequestsPerFrame,
      this.pathQueue.length
    );

    for (let i = 0; i < requestsToProcess; i++) {
      const request = this.pathQueue.shift();
      const path = this.calculatePath(request.start, request.goal);
      request.resolve(path);
    }
  }

  /**
   * Calculates path using A* across surface graph
   * @param {Vector3} start - Start position
   * @param {Vector3} goal - Goal position
   * @returns {Array<Vector3>} Path waypoints
   */
  calculatePath(start, goal) {
    const startSurface = this.findNearestSurface(start);
    const goalSurface = this.findNearestSurface(goal);

    if (!startSurface || !goalSurface) return [];

    // A* implementation
    const openSet = new Set([startSurface.id]);
    const cameFrom = new Map();
    const gScore = new Map([[startSurface.id, 0]]);
    const fScore = new Map([
      [startSurface.id, this.heuristic(start, goal)]
    ]);

    while (openSet.size > 0) {
      // Get node with lowest fScore
      let current = null;
      let lowestF = Infinity;
      for (const id of openSet) {
        const f = fScore.get(id) || Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = id;
        }
      }

      if (current === goalSurface.id) {
        return this.reconstructPath(cameFrom, current, start, goal);
      }

      openSet.delete(current);
      const currentNode = this.surfaceGraph.get(current);

      for (const neighbor of currentNode.neighbors) {
        const tentativeG = (gScore.get(current) || Infinity) + 
          this.distance(currentNode.surface, neighbor.surface);

        if (tentativeG < (gScore.get(neighbor.id) || Infinity)) {
          cameFrom.set(neighbor.id, current);
          gScore.set(neighbor.id, tentativeG);
          fScore.set(neighbor.id, tentativeG + 
            this.heuristic(neighbor.surface.center, goal));
          openSet.add(neighbor.id);
        }
      }
    }

    return []; // No path found
  }

  /**
   * Finds neighboring surfaces within transition range
   * @param {Surface} surface - Source surface
   * @param {Array<Surface>} allSurfaces - All available surfaces
   * @returns {Array<Surface>} Neighboring surfaces
   */
  findNeighboringSurfaces(surface, allSurfaces) {
    const neighbors = [];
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
   * Calculates priority based on distance to player
   * @param {Grunt} grunt - Grunt requesting path
   * @returns {number} Priority value (lower is higher priority)
   */
  calculatePriority(grunt) {
    return grunt.position.distanceTo(this.scene.player.position);
  }

  /**
   * Heuristic function for A* (Euclidean distance)
   * @param {Vector3} a - First position
   * @param {Vector3} b - Second position
   * @returns {number} Estimated distance
   */
  heuristic(a, b) {
    return a.distanceTo(b);
  }

  /**
   * Distance between two surfaces
   * @param {Surface} a - First surface
   * @param {Surface} b - Second surface
   * @returns {number} Distance
   */
  distance(a, b) {
    return a.center.distanceTo(b.center);
  }

  /**
   * Reconstructs path from A* result
   * @param {Map} cameFrom - Parent map from A*
   * @param {string} current - Goal surface ID
   * @param {Vector3} start - Start position
   * @param {Vector3} goal - Goal position
   * @returns {Array<Vector3>} Path waypoints
   */
  reconstructPath(cameFrom, current, start, goal) {
    const path = [goal];
    
    while (cameFrom.has(current)) {
      current = cameFrom.get(current);
      const surface = this.surfaceGraph.get(current).surface;
      path.unshift(surface.center);
    }
    
    path.unshift(start);
    return path;
  }

  /**
   * Finds nearest surface to a position
   * @param {Vector3} position - Query position
   * @returns {Surface|null} Nearest surface
   */
  findNearestSurface(position) {
    let nearest = null;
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
   * Extracts surfaces from scene geometry
   * @returns {Array<Surface>} Extracted surfaces
   */
  extractSurfaces() {
    const surfaces = [];
    let surfaceId = 0;

    this.scene.traverse((object) => {
      if (object.geometry instanceof BoxGeometry) {
        // Extract faces from box geometry
        const faces = this.extractFacesFromBox(object);
        for (const face of faces) {
          surfaces.push({
            id: `surface_${surfaceId++}`,
            center: face.center,
            normal: face.normal,
            object: object
          });
        }
      }
    });

    return surfaces;
  }

  /**
   * Extracts individual faces from a box geometry
   * @param {Object3D} boxObject - Box mesh object
   * @returns {Array<Face>} Extracted faces
   */
  extractFacesFromBox(boxObject) {
    const faces = [];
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
}
```

### TransitionController

```javascript
class TransitionController {
  constructor(grunt) {
    this.grunt = grunt;
    this.isTransitioning = false;
    this.transitionDuration = 0.3;
    this.transitionProgress = 0;
    this.startOrientation = null;
    this.targetOrientation = null;
  }

  /**
   * Initiates a surface transition
   * @param {Quaternion} targetOrientation - Target body orientation
   */
  startTransition(targetOrientation) {
    this.isTransitioning = true;
    this.transitionProgress = 0;
    this.startOrientation = this.grunt.bodyOrientation.clone();
    this.targetOrientation = targetOrientation;
  }

  /**
   * Updates transition state
   * @param {number} deltaTime - Time since last update
   */
  update(deltaTime) {
    if (!this.isTransitioning) return;

    this.transitionProgress += deltaTime / this.transitionDuration;

    if (this.transitionProgress >= 1.0) {
      this.grunt.bodyOrientation.copy(this.targetOrientation);
      this.isTransitioning = false;
      this.transitionProgress = 1.0;
    } else {
      // Spherical linear interpolation
      this.grunt.bodyOrientation.copy(
        this.startOrientation.clone().slerp(
          this.targetOrientation,
          this.transitionProgress
        )
      );
    }
  }

  /**
   * Interrupts current transition
   */
  interrupt() {
    this.isTransitioning = false;
    this.transitionProgress = 0;
  }

  /**
   * Checks if currently transitioning
   * @returns {boolean} True if transitioning
   */
  isActive() {
    return this.isTransitioning;
  }
}
```

### HeadController

```javascript
class HeadController {
  constructor(grunt) {
    this.grunt = grunt;
    this.headBone = grunt.model.getObjectByName('head');
    this.maxHorizontalRotation = Math.PI; // 180 degrees
    this.maxVerticalRotation = Math.PI / 2; // 90 degrees
    this.updateThreshold = 0.1; // seconds
    this.lastUpdateTime = 0;
  }

  /**
   * Updates head orientation to face player
   * @param {Vector3} playerPosition - Player's current position
   * @param {number} currentTime - Current game time
   */
  update(playerPosition, currentTime) {
    if ((currentTime - this.lastUpdateTime) < this.updateThreshold) {
      return;
    }

    const toPlayer = playerPosition.clone().sub(this.grunt.position).normalize();
    const bodyForward = new Vector3(0, 0, 1).applyQuaternion(this.grunt.bodyOrientation);
    
    // Calculate head rotation in body-local space
    const localToPlayer = toPlayer.clone();
    const inverseBodyOrientation = this.grunt.bodyOrientation.clone().invert();
    localToPlayer.applyQuaternion(inverseBodyOrientation);

    // Calculate horizontal and vertical angles
    const horizontalAngle = Math.atan2(localToPlayer.x, localToPlayer.z);
    const verticalAngle = Math.asin(localToPlayer.y);

    // Clamp angles to limits
    const clampedHorizontal = this.clamp(
      horizontalAngle,
      -this.maxHorizontalRotation,
      this.maxHorizontalRotation
    );
    const clampedVertical = this.clamp(
      verticalAngle,
      -this.maxVerticalRotation,
      this.maxVerticalRotation
    );

    // Apply rotation to head bone
    this.headBone.rotation.y = clampedHorizontal;
    this.headBone.rotation.x = clampedVertical;

    this.lastUpdateTime = currentTime;
  }

  /**
   * Clamps a value between min and max
   * @param {number} value - Value to clamp
   * @param {number} min - Minimum value
   * @param {number} max - Maximum value
   * @returns {number} Clamped value
   */
  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
}
```

### EnemyAI Integration

```javascript
class EnemyAI {
  constructor(model, scene) {
    // Existing properties
    this.model = model;
    this.scene = scene;
    this.position = new Vector3();
    this.bodyOrientation = new Quaternion();
    this.movementDirection = new Vector3();
    this.velocity = new Vector3();
    this.speed = 3.0;

    // New wall-crawling components
    this.surfaceDetector = new SurfaceDetector(this);
    this.surfaceAdhesion = new SurfaceAdhesion(this);
    this.transitionController = new TransitionController(this);
    this.headController = new HeadController(this);
    this.currentPath = [];
    this.currentWaypointIndex = 0;
  }

  /**
   * Main update loop
   * @param {number} deltaTime - Time since last update
   * @param {number} currentTime - Current game time
   */
  update(deltaTime, currentTime) {
    // Detect nearby surfaces
    const surfaces = this.surfaceDetector.detectSurfaces(currentTime);
    const bestSurface = this.surfaceDetector.selectBestSurface(
      surfaces,
      this.movementDirection
    );

    // Adhere to surface
    this.surfaceAdhesion.adhereTo(bestSurface, deltaTime);

    // Update transition
    this.transitionController.update(deltaTime);

    // Move along path
    if (this.currentPath.length > 0) {
      this.followPath(deltaTime);
    }

    // Update head to face player
    this.headController.update(this.scene.player.position, currentTime);

    // Update model transform
    this.updateModelTransform();
  }

  /**
   * Follows current path
   * @param {number} deltaTime - Time since last update
   */
  followPath(deltaTime) {
    if (this.currentWaypointIndex >= this.currentPath.length) {
      this.currentPath = [];
      this.currentWaypointIndex = 0;
      return;
    }

    const waypoint = this.currentPath[this.currentWaypointIndex];
    const toWaypoint = waypoint.clone().sub(this.position);
    const distance = toWaypoint.length();

    if (distance < 0.5) {
      // Reached waypoint
      this.currentWaypointIndex++;
      return;
    }

    // Move toward waypoint
    this.movementDirection = toWaypoint.normalize();
    const movement = this.movementDirection.clone()
      .multiplyScalar(this.speed * deltaTime);
    
    this.position.add(movement);
  }

  /**
   * Updates 3D model transform
   */
  updateModelTransform() {
    this.model.position.copy(this.position);
    this.model.quaternion.copy(this.bodyOrientation);
  }

  /**
   * Requests a new path to the player
   * @param {PathfindingSystem} pathfindingSystem - Pathfinding system
   */
  async requestPathToPlayer(pathfindingSystem) {
    const playerPosition = this.scene.player.position;
    this.currentPath = await pathfindingSystem.requestPath(
      this.position,
      playerPosition,
      this
    );
    this.currentWaypointIndex = 0;
  }
}
```

## Data Models

### SurfaceData

```javascript
/**
 * Represents a detected surface
 */
class SurfaceData {
  constructor() {
    this.point = new Vector3();      // Contact point on surface
    this.normal = new Vector3();     // Surface normal vector
    this.distance = 0;               // Distance from detection origin
    this.object = null;              // Three.js mesh object
  }
}
```

### Surface

```javascript
/**
 * Represents a traversable surface in the pathfinding graph
 */
class Surface {
  constructor() {
    this.id = '';                    // Unique identifier
    this.center = new Vector3();     // Center point of surface
    this.normal = new Vector3();     // Surface normal vector
    this.object = null;              // Three.js mesh object
  }
}
```

### PathRequest

```javascript
/**
 * Represents a queued pathfinding request
 */
class PathRequest {
  constructor() {
    this.start = new Vector3();      // Start position
    this.goal = new Vector3();       // Goal position
    this.grunt = null;               // Requesting grunt
    this.resolve = null;             // Promise resolve function
    this.priority = 0;               // Request priority (lower = higher)
  }
}
```

### GruntState

```javascript
/**
 * Represents the complete state of a grunt
 */
class GruntState {
  constructor() {
    this.position = new Vector3();
    this.bodyOrientation = new Quaternion();
    this.headOrientation = new Quaternion();
    this.velocity = new Vector3();
    this.movementDirection = new Vector3();
    this.currentSurface = null;      // SurfaceData
    this.isTransitioning = false;
    this.isInContact = false;
    this.currentPath = [];           // Array of Vector3
    this.currentWaypointIndex = 0;
  }
}
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Comprehensive Surface Detection

*For any* grunt position and orientation, when surfaces exist within 2 units in any of the six cardinal directions (up, down, forward, backward, left, right) relative to the grunt's body orientation, the surface detector should detect those surfaces and record their correct surface normals, and should not detect surfaces beyond 2 units.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: Surface Selection Alignment

*For any* set of detected surfaces and movement direction, the selected surface should be the one whose position vector from the grunt has the highest dot product with the movement direction.

**Validates: Requirements 1.4**

### Property 3: Body Orientation Perpendicular to Surface

*For any* surface with a given normal, when a grunt adheres to that surface, the grunt's body up vector should be parallel to the surface normal (dot product equals 1.0 within floating-point tolerance).

**Validates: Requirements 2.2, 9.1, 9.3, 9.4**

### Property 4: Surface Contact Maintenance

*For any* grunt on a surface, the distance between the grunt's position and the surface should remain at 0.1 units throughout movement along that surface.

**Validates: Requirements 2.1, 2.3**

### Property 5: Consistent Movement Speed

*For any* surface type (floor, wall, or ceiling), a grunt moving along that surface should travel at 3 units per second, regardless of the surface orientation.

**Validates: Requirements 3.1, 3.5**

### Property 6: Surface Transition with Smooth Interpolation

*For any* two surfaces with different normals, when a grunt transitions from one to the other, the body orientation should smoothly interpolate from the start orientation to the target orientation over exactly 0.3 seconds, and the interpolation should follow a spherical linear path (constant angular velocity).

**Validates: Requirements 3.3, 6.1, 6.2**

### Property 7: Animation Consistency Across Surfaces

*For any* surface type, a grunt traversing that surface should maintain its walking animation state.

**Validates: Requirements 3.4**

### Property 8: Head Orientation Faces Player

*For any* grunt position, body orientation, and player position, the grunt's head orientation should point toward the player's position when transformed to world space.

**Validates: Requirements 4.1, 9.2**

### Property 9: Head Rotation Limits

*For any* player position relative to a grunt, the calculated head rotation should never exceed 180 degrees horizontally or 90 degrees vertically relative to the grunt's body forward direction.

**Validates: Requirements 4.4**

### Property 10: Head Orientation Independence

*For any* grunt, changing the body orientation should not affect the head orientation in world space, and changing the head orientation should not affect the body orientation.

**Validates: Requirements 4.2**

### Property 11: Head Updates During Transitions

*For any* grunt undergoing a surface transition, if the player position changes, the head orientation should update to face the new player position even while the body orientation is interpolating.

**Validates: Requirements 4.5**

### Property 12: Pathfinding Across All Surface Types

*For any* valid start position on one surface type and goal position on a different surface type (floor, wall, or ceiling), the pathfinding system should calculate a valid path that traverses both surface types.

**Validates: Requirements 5.1, 5.2**

### Property 13: Shortest Path Prioritization

*For any* start and goal positions with multiple possible paths, the pathfinding system should return the path with the shortest total distance, even if an alternative path has fewer surface transitions.

**Validates: Requirements 5.3**

### Property 14: Valid Transition Points

*For any* calculated path that includes surface transitions, each transition point should be within 2 units of both the source surface and the destination surface.

**Validates: Requirements 5.4**

### Property 15: Path Recalculation Threshold

*For any* grunt with a current path, if the player moves more than 5 units from the position used to calculate that path, a new path should be requested.

**Validates: Requirements 5.5**

### Property 16: Transition Speed Maintenance

*For any* grunt transitioning between two perpendicular surfaces, the movement speed measured over the transition period should equal 3 units per second.

**Validates: Requirements 6.3**

### Property 17: No Geometry Clipping During Transitions

*For any* grunt transitioning between surfaces, at no point during the transition should the grunt's collision volume intersect with any geometry in the scene.

**Validates: Requirements 6.4**

### Property 18: Transition Interruption Reattachment

*For any* grunt in the middle of a surface transition, if surface contact is lost, the grunt should immediately attempt to detect and attach to the nearest available surface.

**Validates: Requirements 6.5**

### Property 19: Oriented Collision Volume

*For any* grunt with a given body orientation, the collision volume should be oriented to match that body orientation (rotated by the same quaternion).

**Validates: Requirements 7.1**

### Property 20: Collision Stops Movement

*For any* grunt moving toward an obstacle on its current surface, when a collision is detected, the grunt's velocity in the direction of the obstacle should become zero.

**Validates: Requirements 7.2**

### Property 21: Inter-Grunt Minimum Separation

*For any* two grunts, the distance between their positions should never be less than 1 unit.

**Validates: Requirements 7.3**

### Property 22: Path Recalculation on Collision

*For any* grunt that experiences a collision preventing forward movement, a new path request should be issued to the pathfinding system.

**Validates: Requirements 7.4**

### Property 23: Current Surface Collision Exclusion

*For any* grunt on a surface, collision detection should not report collisions with that surface's geometry.

**Validates: Requirements 7.5**

### Property 24: Raycast Query Limit

*For any* surface detection update cycle, the number of raycast queries performed should not exceed 6.

**Validates: Requirements 8.1**

### Property 25: Path Request Processing Limit

*For any* frame, the pathfinding system should process at most 10 path requests.

**Validates: Requirements 8.2**

### Property 26: Distance-Based Request Prioritization

*For any* frame with more than 10 queued path requests, the 10 requests processed should be from the grunts with the smallest distances to the player.

**Validates: Requirements 8.3**

### Property 27: Surface Data Caching

*For any* grunt on the same surface, if less than 0.2 seconds have elapsed since the last surface detection, the cached surface normal data should be reused instead of performing new raycasts.

**Validates: Requirements 8.4**


## Error Handling

### Surface Detection Failures

**Scenario**: No surfaces detected within range
- **Response**: Maintain current orientation for 0.5 seconds while continuing detection attempts
- **Fallback**: After timeout, apply gravity and enter falling state
- **Recovery**: Continuously attempt surface detection while falling; reattach on first contact

**Scenario**: Invalid surface normal (zero vector or NaN)
- **Response**: Reject the surface data and continue with other detected surfaces
- **Logging**: Warn about invalid geometry in the scene
- **Prevention**: Validate all surface normals before use

### Pathfinding Failures

**Scenario**: No path found to goal
- **Response**: Remain at current position and retry pathfinding after 2 seconds
- **Fallback**: If repeated failures (3+ attempts), switch to random wandering behavior
- **Recovery**: Resume normal pathfinding when player moves significantly

**Scenario**: Path becomes invalid (surface destroyed)
- **Response**: Immediately request new path from current position
- **Handling**: If currently on destroyed surface, trigger surface loss handling
- **Prevention**: Subscribe to scene geometry change events

### Transition Failures

**Scenario**: Transition interrupted by collision
- **Response**: Stop transition interpolation immediately
- **Action**: Revert to source surface if still in contact, otherwise attempt reattachment
- **Recovery**: Request new path that avoids the obstacle

**Scenario**: Target surface no longer exists
- **Response**: Cancel transition and attempt to find nearest alternative surface
- **Fallback**: If no surface found, enter falling state
- **Prevention**: Validate target surface existence before starting transition

### Collision Handling

**Scenario**: Stuck between two surfaces
- **Response**: Calculate alignment of each surface normal with current up vector
- **Action**: Choose surface with highest alignment (dot product)
- **Recovery**: If still stuck after 1 second, apply small random displacement

**Scenario**: Collision with another grunt
- **Response**: Apply separation force to maintain 1 unit minimum distance
- **Handling**: Both grunts adjust position equally (0.5 units each)
- **Prevention**: Include separation behavior in movement calculations

### Performance Degradation

**Scenario**: Frame rate drops below 60 FPS
- **Response**: Reduce pathfinding requests per frame from 10 to 5
- **Adaptive**: Further reduce to 3 if frame rate remains low
- **Recovery**: Gradually increase back to 10 when frame rate stabilizes

**Scenario**: Pathfinding queue exceeds 100 requests
- **Response**: Drop lowest priority requests (farthest from player)
- **Logging**: Warn about excessive pathfinding load
- **Prevention**: Increase path recalculation threshold from 5 to 10 units

### Edge Cases

**Scenario**: Grunt spawned in mid-air
- **Response**: Immediately begin surface detection in all directions
- **Timeout**: 1 second to find and attach to surface
- **Fallback**: Enter falling state if no surface found

**Scenario**: External force pushes grunt off surface
- **Response**: Detect loss of contact and begin reattachment attempts
- **Timeout**: 0.5 seconds to reattach
- **Fallback**: Enter falling state and continue detection

**Scenario**: Player moves to unreachable location
- **Response**: Path to nearest reachable point close to player
- **Behavior**: Continue updating path as player moves
- **Prevention**: None - this is expected behavior

## Testing Strategy

### Overview

The testing strategy employs a dual approach combining unit tests for specific scenarios and property-based tests for comprehensive coverage. Unit tests validate concrete examples, edge cases, and integration points, while property-based tests verify universal properties across randomized inputs.

### Property-Based Testing

**Framework**: fast-check (JavaScript property-based testing library)

**Configuration**:
- Minimum 100 iterations per property test
- Each test tagged with feature name and property number
- Tag format: `Feature: wall-crawling-grunts, Property {N}: {property description}`

**Test Organization**:
```
tests/
  property/
    surface-detection.property.test.js
    surface-adhesion.property.test.js
    pathfinding.property.test.js
    transitions.property.test.js
    head-controller.property.test.js
    collision.property.test.js
    performance.property.test.js
```

**Property Test Examples**:

```javascript
// Property 1: Comprehensive Surface Detection
test('Feature: wall-crawling-grunts, Property 1: Comprehensive surface detection', () => {
  fc.assert(
    fc.property(
      fc.record({
        gruntPos: fc.vector3(),
        gruntOrientation: fc.quaternion(),
        surfaces: fc.array(fc.surfaceData(), { minLength: 0, maxLength: 20 })
      }),
      ({ gruntPos, gruntOrientation, surfaces }) => {
        const detector = new SurfaceDetector(createGrunt(gruntPos, gruntOrientation));
        const detected = detector.detectSurfaces(0);
        
        // All surfaces within 2 units should be detected
        const expectedSurfaces = surfaces.filter(s => 
          s.position.distanceTo(gruntPos) <= 2.0
        );
        
        expect(detected.length).toBe(expectedSurfaces.length);
        
        // All detected surfaces should have correct normals
        for (const d of detected) {
          expect(d.normal.length()).toBeCloseTo(1.0);
        }
      }
    ),
    { numRuns: 100 }
  );
});

// Property 3: Body Orientation Perpendicular to Surface
test('Feature: wall-crawling-grunts, Property 3: Body orientation perpendicular to surface', () => {
  fc.assert(
    fc.property(
      fc.record({
        surfaceNormal: fc.unitVector3(),
        gruntPos: fc.vector3()
      }),
      ({ surfaceNormal, gruntPos }) => {
        const grunt = createGrunt(gruntPos);
        const adhesion = new SurfaceAdhesion(grunt);
        const surface = { normal: surfaceNormal, point: gruntPos };
        
        adhesion.adhereTo(surface, 0.016);
        
        const gruntUp = new Vector3(0, 1, 0).applyQuaternion(grunt.bodyOrientation);
        const dotProduct = gruntUp.dot(surfaceNormal);
        
        expect(dotProduct).toBeCloseTo(1.0, 5);
      }
    ),
    { numRuns: 100 }
  );
});

// Property 13: Shortest Path Prioritization
test('Feature: wall-crawling-grunts, Property 13: Shortest path prioritization', () => {
  fc.assert(
    fc.property(
      fc.record({
        start: fc.vector3(),
        goal: fc.vector3(),
        surfaces: fc.array(fc.surface(), { minLength: 5, maxLength: 20 })
      }),
      ({ start, goal, surfaces }) => {
        const pathfinding = new PathfindingSystem(createScene(surfaces));
        pathfinding.buildSurfaceGraph();
        
        const path = pathfinding.calculatePath(start, goal);
        
        if (path.length > 0) {
          const pathLength = calculatePathLength(path);
          
          // Generate alternative paths and verify this is shortest
          const alternativePaths = generateAlternativePaths(start, goal, surfaces, 5);
          for (const altPath of alternativePaths) {
            const altLength = calculatePathLength(altPath);
            expect(pathLength).toBeLessThanOrEqual(altLength);
          }
        }
      }
    ),
    { numRuns: 100 }
  );
});
```

**Custom Generators**:

```javascript
// Custom generators for domain-specific types
const fc_vector3 = () => fc.record({
  x: fc.float({ min: -100, max: 100 }),
  y: fc.float({ min: -100, max: 100 }),
  z: fc.float({ min: -100, max: 100 })
}).map(({ x, y, z }) => new Vector3(x, y, z));

const fc_unitVector3 = () => fc_vector3()
  .map(v => v.normalize());

const fc_quaternion = () => fc.record({
  x: fc.float({ min: -1, max: 1 }),
  y: fc.float({ min: -1, max: 1 }),
  z: fc.float({ min: -1, max: 1 }),
  w: fc.float({ min: -1, max: 1 })
}).map(({ x, y, z, w }) => new Quaternion(x, y, z, w).normalize());

const fc_surfaceData = () => fc.record({
  point: fc_vector3(),
  normal: fc_unitVector3(),
  distance: fc.float({ min: 0, max: 10 })
});

const fc_surface = () => fc.record({
  id: fc.string(),
  center: fc_vector3(),
  normal: fc_unitVector3()
});
```

### Unit Testing

**Framework**: Jest

**Test Organization**:
```
tests/
  unit/
    surface-detector.test.js
    surface-adhesion.test.js
    pathfinding-system.test.js
    transition-controller.test.js
    head-controller.test.js
    enemy-ai-integration.test.js
```

**Unit Test Focus Areas**:

1. **Specific Examples**
   - Grunt on floor facing up
   - Grunt on wall facing right
   - Grunt on ceiling facing down
   - Transition from floor to wall at 90-degree edge

2. **Edge Cases** (from Requirement 10)
   - Grunt spawned in mid-air
   - No surface within detection range
   - Surface destroyed while grunt is on it
   - Grunt pushed off surface by external force
   - Grunt stuck between two surfaces

3. **Integration Points**
   - EnemyAI update loop integration
   - GameEngine coordination
   - Three.js scene interaction
   - Animation system integration

4. **Error Conditions**
   - Invalid surface normals (zero vectors, NaN)
   - Pathfinding with no valid path
   - Transition to non-existent surface
   - Collision during transition

**Example Unit Tests**:

```javascript
describe('SurfaceDetector', () => {
  test('detects floor surface directly below grunt', () => {
    const scene = createTestScene();
    const floor = createFloor(0, -1, 0);
    scene.add(floor);
    
    const grunt = createGrunt(new Vector3(0, 1, 0));
    const detector = new SurfaceDetector(grunt);
    
    const surfaces = detector.detectSurfaces(0);
    
    expect(surfaces.length).toBe(1);
    expect(surfaces[0].normal).toEqual(new Vector3(0, 1, 0));
  });

  test('does not detect surfaces beyond 2 unit range', () => {
    const scene = createTestScene();
    const floor = createFloor(0, -3, 0);
    scene.add(floor);
    
    const grunt = createGrunt(new Vector3(0, 0, 0));
    const detector = new SurfaceDetector(grunt);
    
    const surfaces = detector.detectSurfaces(0);
    
    expect(surfaces.length).toBe(0);
  });
});

describe('Edge Cases', () => {
  test('grunt spawned in mid-air attaches to nearest surface within 1 second', async () => {
    const scene = createTestScene();
    const floor = createFloor(0, -5, 0);
    scene.add(floor);
    
    const grunt = createGrunt(new Vector3(0, 10, 0));
    const ai = new EnemyAI(grunt.model, scene);
    
    // Simulate 1 second of updates
    for (let i = 0; i < 60; i++) {
      ai.update(1/60, i/60);
    }
    
    expect(ai.surfaceAdhesion.isInContact()).toBe(true);
  });

  test('grunt falls when no surface is within detection range', () => {
    const scene = createTestScene();
    const grunt = createGrunt(new Vector3(0, 10, 0));
    const ai = new EnemyAI(grunt.model, scene);
    
    const initialY = grunt.position.y;
    
    // Simulate 1 second of updates (should fall after 0.5s timeout)
    for (let i = 0; i < 60; i++) {
      ai.update(1/60, i/60);
    }
    
    expect(grunt.position.y).toBeLessThan(initialY);
  });

  test('grunt stuck between surfaces chooses surface aligned with up vector', () => {
    const scene = createTestScene();
    const floor = createFloor(0, 0, 0);
    const ceiling = createCeiling(0, 0.5, 0);
    scene.add(floor, ceiling);
    
    const grunt = createGrunt(new Vector3(0, 0.25, 0));
    grunt.bodyOrientation.setFromAxisAngle(new Vector3(1, 0, 0), 0);
    
    const ai = new EnemyAI(grunt.model, scene);
    ai.update(0.016, 0);
    
    const gruntUp = new Vector3(0, 1, 0).applyQuaternion(grunt.bodyOrientation);
    expect(gruntUp.y).toBeGreaterThan(0); // Should choose floor (up = +Y)
  });
});
```

### Integration Testing

**Scope**: Full system behavior with multiple grunts

**Test Scenarios**:
1. 130 grunts navigating complex multi-surface environment
2. Multiple grunts transitioning simultaneously
3. Grunt swarm pursuing player across surfaces
4. Performance under maximum load

**Performance Benchmarks**:
- Frame rate: Minimum 60 FPS with 130 grunts
- Pathfinding: Maximum 10 requests per frame
- Surface detection: Maximum 6 raycasts per grunt per update
- Memory: No memory leaks over 10-minute session

### Test Coverage Goals

- **Line Coverage**: Minimum 85%
- **Branch Coverage**: Minimum 80%
- **Property Coverage**: 100% of correctness properties tested
- **Edge Case Coverage**: 100% of Requirement 10 scenarios tested

### Continuous Integration

**CI Pipeline**:
1. Run all unit tests
2. Run all property-based tests
3. Run integration tests
4. Generate coverage report
5. Run performance benchmarks
6. Fail build if coverage < 85% or performance benchmarks fail

**Test Execution Time**:
- Unit tests: < 30 seconds
- Property tests: < 2 minutes (100 iterations × 27 properties)
- Integration tests: < 1 minute
- Total: < 4 minutes

