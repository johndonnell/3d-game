import { Vector3 } from 'three';

/**
 * Controls grunt head rotation to face the player
 */
export class HeadController {
  private grunt: any;
  private headBone: any;
  private maxHorizontalRotation: number;
  private maxVerticalRotation: number;
  private updateThreshold: number;
  private lastUpdateTime: number;

  constructor(grunt: any) {
    this.grunt = grunt;
    this.headBone = null;
    this.maxHorizontalRotation = Math.PI; // 180 degrees
    this.maxVerticalRotation = Math.PI / 2; // 90 degrees
    this.updateThreshold = 0.1; // seconds
    this.lastUpdateTime = 0;
  }

  /**
   * Updates head orientation to face player
   * @param playerPosition - Player's current position
   * @param currentTime - Current game time
   */
  update(playerPosition: Vector3, currentTime: number): void {
    if ((currentTime - this.lastUpdateTime) < this.updateThreshold) {
      return;
    }

    // Lazy initialization of head bone
    if (!this.headBone && this.grunt.model) {
      this.headBone = this.grunt.model.getObjectByName('head');
    }

    const toPlayer = playerPosition.clone().sub(this.grunt.position).normalize();
    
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

    // Apply rotation to head bone if it exists
    if (this.headBone) {
      this.headBone.rotation.y = clampedHorizontal;
      this.headBone.rotation.x = clampedVertical;
    }

    this.lastUpdateTime = currentTime;
  }

  /**
   * Clamps a value between min and max
   * @param value - Value to clamp
   * @param min - Minimum value
   * @param max - Maximum value
   * @returns Clamped value
   */
  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }
}
