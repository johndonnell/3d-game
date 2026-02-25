/**
 * Property-based tests for MovementComponent
 * Feature: fps-game
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { MovementComponent } from '../../src/components/MovementComponent';

describe('MovementComponent Properties', () => {
  // Feature: fps-game, Property 17: Movement Input Translation
  it('Property 17: movement input translates to velocity at appropriate speed', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1, max: 1, noNaN: true }), // x direction
        fc.double({ min: -1, max: 1, noNaN: true }), // z direction
        fc.boolean(), // is running
        fc.boolean(), // is crouching
        (x, z, running, crouching) => {
          const movement = new MovementComponent();
          
          // Set movement state
          if (crouching) movement.crouch(true);
          if (running && !crouching) movement.run(true);
          
          const direction = new THREE.Vector3(x, 0, z);
          // Skip directions that are effectively zero (avoid numerical instability)
          if (direction.lengthSq() < 1e-10) return;
          
          movement.move(direction);
          
          const expectedSpeed = movement.getCurrentSpeed();
          const actualSpeed = Math.sqrt(
            movement.velocity.x ** 2 + movement.velocity.z ** 2
          );
          
          // Speed should match current state
          expect(actualSpeed).toBeCloseTo(expectedSpeed, 5);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: fps-game, Property 18: Run Speed Multiplier
  it('Property 18: run speed is at least 50% faster than walk speed', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 20, noNaN: true }), // walk speed
        fc.double({ min: 1.5, max: 3, noNaN: true }), // run multiplier
        (walkSpeed, multiplier) => {
          const runSpeed = walkSpeed * multiplier;
          const movement = new MovementComponent(walkSpeed, runSpeed, walkSpeed * 0.5);
          
          expect(movement.runSpeed).toBeGreaterThanOrEqual(movement.walkSpeed * 1.5);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: fps-game, Property 19: Crouch State Effects
  it('Property 19: crouch reduces both height and speed', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 10, noNaN: true }), // walk speed
        fc.double({ min: 1.5, max: 2.5, noNaN: true }), // standing height
        (walkSpeed, standingHeight) => {
          const crouchingHeight = standingHeight * 0.5;
          const crouchSpeed = walkSpeed * 0.5;
          const movement = new MovementComponent(
            walkSpeed,
            walkSpeed * 1.6,
            crouchSpeed,
            10,
            standingHeight,
            crouchingHeight
          );
          
          const initialHeight = movement.currentHeight;
          const initialSpeed = movement.getCurrentSpeed();
          
          movement.crouch(true);
          
          // Height should be reduced
          expect(movement.currentHeight).toBeLessThan(initialHeight);
          // Speed should be reduced
          expect(movement.getCurrentSpeed()).toBeLessThan(initialSpeed);
          
          movement.crouch(false);
          
          // Height should be restored
          expect(movement.currentHeight).toBe(initialHeight);
          // Speed should be restored
          expect(movement.getCurrentSpeed()).toBe(initialSpeed);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: fps-game, Property 20: Jump Applies Upward Velocity
  it('Property 20: jump applies positive upward velocity when grounded', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 5, max: 20, noNaN: true }), // jump force
        (jumpForce) => {
          const movement = new MovementComponent(5, 8, 2.5, jumpForce);
          movement.isGrounded = true;
          movement.velocity.y = 0;
          
          movement.jump();
          
          expect(movement.velocity.y).toBeGreaterThan(0);
          expect(movement.velocity.y).toBe(jumpForce);
          expect(movement.isGrounded).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: fps-game, Property 21: Gravity Application
  it('Property 21: gravity applies downward acceleration when airborne', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 5, max: 15, noNaN: true }), // gravity magnitude
        fc.double({ min: 0.01, max: 0.1, noNaN: true }), // delta time
        (gravityMag, deltaTime) => {
          const movement = new MovementComponent();
          movement.isGrounded = false;
          const initialVelocityY = movement.velocity.y;
          
          const gravity = new THREE.Vector3(0, -gravityMag, 0);
          movement.applyGravity(gravity, deltaTime);
          
          // Velocity should decrease (more negative)
          expect(movement.velocity.y).toBeLessThan(initialVelocityY);
          // Change should equal gravity * deltaTime
          const expectedChange = -gravityMag * deltaTime;
          expect(movement.velocity.y - initialVelocityY).toBeCloseTo(expectedChange, 5);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Additional property: Diagonal movement is normalized
  it('Property: diagonal movement speed equals cardinal movement speed', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 20, noNaN: true }), // walk speed
        (walkSpeed) => {
          const movement = new MovementComponent(walkSpeed);
          
          // Test cardinal direction
          const cardinal = new THREE.Vector3(1, 0, 0);
          movement.move(cardinal);
          const cardinalSpeed = Math.sqrt(
            movement.velocity.x ** 2 + movement.velocity.z ** 2
          );
          
          // Reset velocity
          movement.velocity.set(0, 0, 0);
          
          // Test diagonal direction
          const diagonal = new THREE.Vector3(1, 0, 1);
          movement.move(diagonal);
          const diagonalSpeed = Math.sqrt(
            movement.velocity.x ** 2 + movement.velocity.z ** 2
          );
          
          // Speeds should be equal (normalized)
          expect(diagonalSpeed).toBeCloseTo(cardinalSpeed, 5);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Additional property: Can't run while crouching
  it('Property: running is disabled when crouching', () => {
    fc.assert(
      fc.property(
        fc.boolean(), // initial crouch state
        fc.boolean(), // initial run state
        (crouchFirst, runFirst) => {
          const movement = new MovementComponent();
          
          if (crouchFirst) {
            movement.crouch(true);
            movement.run(true);
            expect(movement.isRunning).toBe(false);
          } else if (runFirst) {
            movement.run(true);
            movement.crouch(true);
            // Running should still be true, but speed should be crouch speed
            expect(movement.getCurrentSpeed()).toBe(movement.crouchSpeed);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
