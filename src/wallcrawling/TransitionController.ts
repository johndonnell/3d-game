import { Quaternion } from 'three';

/**
 * Manages smooth surface-to-surface transitions using SLERP
 */
export class TransitionController {
  private grunt: any;
  private isTransitioning: boolean;
  private transitionDuration: number;
  private transitionProgress: number;
  private startOrientation: Quaternion | null;
  private targetOrientation: Quaternion | null;

  constructor(grunt: any) {
    this.grunt = grunt;
    this.isTransitioning = false;
    this.transitionDuration = 0.3;
    this.transitionProgress = 0;
    this.startOrientation = null;
    this.targetOrientation = null;
  }

  /**
   * Initiates a surface transition
   * @param targetOrientation - Target body orientation
   */
  startTransition(targetOrientation: Quaternion): void {
    this.isTransitioning = true;
    this.transitionProgress = 0;
    this.startOrientation = this.grunt.bodyOrientation.clone();
    this.targetOrientation = targetOrientation;
  }

  /**
   * Updates transition state
   * @param deltaTime - Time since last update
   */
  update(deltaTime: number): void {
    if (!this.isTransitioning) return;
    if (!this.startOrientation || !this.targetOrientation) return;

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
  interrupt(): void {
    this.isTransitioning = false;
    this.transitionProgress = 0;
  }

  /**
   * Checks if currently transitioning
   * @returns True if transitioning
   */
  isActive(): boolean {
    return this.isTransitioning;
  }
}
