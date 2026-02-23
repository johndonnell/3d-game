/**
 * MovementComponent - Handles entity movement and locomotion
 */

import * as THREE from 'three';
import { BaseComponent } from '../core/Component';

export class MovementComponent extends BaseComponent {
  type = 'MovementComponent';
  
  velocity: THREE.Vector3;
  acceleration: THREE.Vector3;
  
  walkSpeed: number;
  runSpeed: number;
  crouchSpeed: number;
  jumpForce: number;
  
  isGrounded: boolean;
  isCrouching: boolean;
  isRunning: boolean;
  
  // Height management for crouching
  standingHeight: number;
  crouchingHeight: number;
  currentHeight: number;

  constructor(
    walkSpeed: number = 5.0,
    runSpeed: number = 8.0,
    crouchSpeed: number = 2.5,
    jumpForce: number = 10.0,
    standingHeight: number = 1.8,
    crouchingHeight: number = 0.9
  ) {
    super();
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.acceleration = new THREE.Vector3(0, 0, 0);
    
    this.walkSpeed = walkSpeed;
    this.runSpeed = runSpeed;
    this.crouchSpeed = crouchSpeed;
    this.jumpForce = jumpForce;
    
    this.isGrounded = false;
    this.isCrouching = false;
    this.isRunning = false;
    
    this.standingHeight = standingHeight;
    this.crouchingHeight = crouchingHeight;
    this.currentHeight = standingHeight;
  }

  move(direction: THREE.Vector3): void {
    if (direction.lengthSq() === 0) return;
    
    // Clone and normalize direction to prevent faster diagonal movement
    const normalizedDirection = direction.clone().normalize();
    
    // Determine current speed based on state
    let speed = this.walkSpeed;
    if (this.isCrouching) {
      speed = this.crouchSpeed;
    } else if (this.isRunning) {
      speed = this.runSpeed;
    }
    
    // Apply movement
    const movement = normalizedDirection.multiplyScalar(speed);
    this.velocity.x = movement.x;
    this.velocity.z = movement.z;
  }

  jump(): void {
    if (!this.isGrounded) return;
    
    this.velocity.y = this.jumpForce;
    this.isGrounded = false;
  }

  crouch(enable: boolean): void {
    if (this.isCrouching === enable) return;
    
    this.isCrouching = enable;
    
    if (enable) {
      this.currentHeight = this.crouchingHeight;
    } else {
      this.currentHeight = this.standingHeight;
    }
  }

  run(enable: boolean): void {
    // Can't run while crouching
    if (this.isCrouching && enable) return;
    
    this.isRunning = enable;
  }

  getCurrentSpeed(): number {
    if (this.isCrouching) return this.crouchSpeed;
    if (this.isRunning) return this.runSpeed;
    return this.walkSpeed;
  }

  applyGravity(gravity: THREE.Vector3, deltaTime: number): void {
    if (!this.isGrounded) {
      this.velocity.add(gravity.clone().multiplyScalar(deltaTime));
    }
  }

  update(deltaTime: number): void {
    // Movement is handled externally by systems
    // This is a placeholder for any per-frame movement logic
  }
}
