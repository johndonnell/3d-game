import { Vector3, Quaternion, Matrix4 } from 'three';
import { SurfaceData } from './SurfaceDetector';

/**
 * Maintains grunt adhesion to surfaces
 */
export class SurfaceAdhesion {
  private grunt: any;
  private currentSurface: SurfaceData | null;
  private surfaceDistance: number;
  private reattachTimeout: number;
  private lostContactTime: number | null;

  constructor(grunt: any) {
    this.grunt = grunt;
    this.currentSurface = null;
    this.surfaceDistance = 0.1;
    this.reattachTimeout = 0.5;
    this.lostContactTime = null;
  }

  /**
   * Updates grunt position and orientation to adhere to surface
   * @param surface - Current surface
   * @param deltaTime - Time since last update
   */
  adhereTo(surface: SurfaceData | null, deltaTime: number): void {
    if (!surface) {
      this.handleSurfaceLoss(deltaTime);
      return;
    }

    this.currentSurface = surface;
    this.lostContactTime = null;

    // Calculate body orientation from surface normal
    const targetOrientation = this.calculateOrientation(surface.normal);
    this.grunt.bodyOrientation.copy(targetOrientation);

    // Calculate proper position offset from surface
    const surfaceNormal = surface.normal.clone().normalize();
    const offset = 0.8; // Offset to keep grunt above surface (half body height)
    
    // Calculate target position: surface point + normal * offset
    const targetPosition = surface.point.clone()
      .add(surfaceNormal.clone().multiplyScalar(offset));

    // Move along the surface in the movement direction
    if (this.grunt.movementDirection.length() > 0.01) {
      // Project movement direction onto the surface plane
      const movementDir = this.grunt.movementDirection.clone().normalize();
      
      // Remove component perpendicular to surface (project onto surface plane)
      const projectedMovement = movementDir.clone()
        .sub(surfaceNormal.clone().multiplyScalar(movementDir.dot(surfaceNormal)));
      
      if (projectedMovement.length() > 0.01) {
        projectedMovement.normalize();
        
        // Calculate movement along surface
        const movement = projectedMovement.multiplyScalar(this.grunt.speed * deltaTime);
        
        // Apply movement from target position
        targetPosition.add(movement);
      }
    }

    // Set position to target (on surface with offset)
    this.grunt.position.copy(targetPosition);
  }

  /**
   * Calculates body orientation from surface normal
   * @param surfaceNormal - Normal vector of the surface
   * @returns Body orientation quaternion
   */
  calculateOrientation(surfaceNormal: Vector3): Quaternion {
    // Align grunt's up vector with surface normal
    const up = surfaceNormal.clone().normalize();
    
    // Get forward direction, fallback to a default if movement direction is zero
    let forward = this.grunt.movementDirection.clone();
    if (forward.length() < 0.01) {
      // Default forward direction
      forward = new Vector3(0, 0, 1);
    }
    forward.normalize();
    
    // Ensure forward is perpendicular to up
    forward.sub(up.clone().multiplyScalar(forward.dot(up)));
    if (forward.length() < 0.01) {
      // If forward is parallel to up, choose a perpendicular direction
      if (Math.abs(up.y) < 0.9) {
        forward = new Vector3(0, 1, 0).cross(up);
      } else {
        forward = new Vector3(1, 0, 0).cross(up);
      }
    }
    forward.normalize();
    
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
   * @param deltaTime - Time since last update
   */
  handleSurfaceLoss(deltaTime: number): void {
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
   * @returns True if in contact
   */
  isInContact(): boolean {
    return this.currentSurface !== null && this.lostContactTime === null;
  }
}
