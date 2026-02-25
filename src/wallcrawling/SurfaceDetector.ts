import { Vector3, Raycaster, BoxGeometry, Intersection } from 'three';

/**
 * Represents detected surface data
 */
export interface SurfaceData {
  point: Vector3;
  normal: Vector3;
  distance: number;
  object: any;
}

/**
 * Detects surfaces near a grunt using raycasting
 */
export class SurfaceDetector {
  private grunt: any;
  private raycastDirections: Vector3[];
  private detectionRange: number;
  private cachedSurface: SurfaceData | null;
  private cacheTimestamp: number;
  private cacheLifetime: number;
  private updateInterval: number;
  private lastUpdateTime: number;

  constructor(grunt: any) {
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
   * @param currentTime - Current game time in seconds
   * @returns Array of detected surfaces
   */
  detectSurfaces(currentTime: number): SurfaceData[] {
    // Check if cache is valid
    if (this.cachedSurface && 
        (currentTime - this.cacheTimestamp) < this.cacheLifetime) {
      return [this.cachedSurface];
    }

    // Throttle updates to 10Hz
    if ((currentTime - this.lastUpdateTime) < this.updateInterval) {
      return this.cachedSurface ? [this.cachedSurface] : [];
    }

    const surfaces: SurfaceData[] = [];
    const origin = this.grunt.position;

    // Cast rays in world space directions (not relative to grunt orientation)
    for (const direction of this.raycastDirections) {
      const hit = this.raycast(origin, direction, this.detectionRange);
      
      if (hit && (hit.object as any).geometry instanceof BoxGeometry) {
        surfaces.push({
          point: hit.point.clone(),
          normal: hit.face!.normal.clone().applyQuaternion(hit.object.quaternion),
          distance: hit.distance,
          object: hit.object
        });
      }
    }

    this.lastUpdateTime = currentTime;
    
    // Cache the closest surface if any found
    if (surfaces.length > 0) {
      const closest = surfaces.reduce((prev, curr) => 
        curr.distance < prev.distance ? curr : prev
      );
      this.cacheSurface(closest, currentTime);
    }
    
    return surfaces;
  }

  /**
   * Selects the best surface based on movement direction
   * @param surfaces - Available surfaces
   * @param movementDirection - Current movement direction
   * @returns Selected surface or null
   */
  selectBestSurface(surfaces: SurfaceData[], movementDirection: Vector3): SurfaceData | null {
    if (surfaces.length === 0) return null;
    if (surfaces.length === 1) return surfaces[0];

    // If no movement direction, return closest surface
    if (movementDirection.length() < 0.01) {
      return surfaces.reduce((prev, curr) => 
        curr.distance < prev.distance ? curr : prev
      );
    }

    // Prioritize surface closest to movement direction
    let bestSurface = surfaces[0];
    let bestScore = -Infinity;

    for (const surface of surfaces) {
      const toSurface = surface.point.clone().sub(this.grunt.position).normalize();
      const alignment = toSurface.dot(movementDirection);
      
      // Combine alignment with distance (prefer closer surfaces)
      const score = alignment - (surface.distance * 0.1);
      
      if (score > bestScore) {
        bestScore = score;
        bestSurface = surface;
      }
    }

    return bestSurface;
  }

  /**
   * Caches surface data for reuse
   * @param surface - Surface to cache
   * @param timestamp - Current time
   */
  cacheSurface(surface: SurfaceData, timestamp: number): void {
    this.cachedSurface = surface;
    this.cacheTimestamp = timestamp;
  }

  /**
   * Performs a raycast query
   * @param origin - Ray origin
   * @param direction - Ray direction (normalized)
   * @param maxDistance - Maximum ray distance
   * @returns Hit result or null
   */
  private raycast(origin: Vector3, direction: Vector3, maxDistance: number): Intersection | null {
    // Implementation uses Three.js Raycaster
    const raycaster = new Raycaster(origin, direction, 0, maxDistance);
    const intersects = raycaster.intersectObjects(this.grunt.scene.children, true);
    
    // Filter out the grunt's own mesh and other enemy meshes
    for (const hit of intersects) {
      // Skip if it's the grunt's own model
      if (hit.object === this.grunt.model || hit.object.parent === this.grunt.model) {
        continue;
      }
      
      // Only accept BoxGeometry (walls, floors, ceilings)
      if ((hit.object as any).geometry instanceof BoxGeometry) {
        return hit;
      }
    }
    
    return null;
  }
}
