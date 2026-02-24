/**
 * Unit tests for MovementComponent
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { MovementComponent } from '../../../src/components/MovementComponent';
describe('MovementComponent', () => {
    let movement;
    beforeEach(() => {
        movement = new MovementComponent();
    });
    describe('Initialization', () => {
        it('should initialize with default speeds', () => {
            expect(movement.walkSpeed).toBe(5.0);
            expect(movement.runSpeed).toBe(8.0);
            expect(movement.crouchSpeed).toBe(2.5);
            expect(movement.jumpForce).toBe(10.0);
        });
        it('should initialize with zero velocity', () => {
            expect(movement.velocity.x).toBe(0);
            expect(movement.velocity.y).toBe(0);
            expect(movement.velocity.z).toBe(0);
        });
        it('should initialize in standing state', () => {
            expect(movement.isGrounded).toBe(false);
            expect(movement.isCrouching).toBe(false);
            expect(movement.isRunning).toBe(false);
            expect(movement.currentHeight).toBe(movement.standingHeight);
        });
        it('should accept custom speeds', () => {
            const custom = new MovementComponent(10, 15, 5, 20);
            expect(custom.walkSpeed).toBe(10);
            expect(custom.runSpeed).toBe(15);
            expect(custom.crouchSpeed).toBe(5);
            expect(custom.jumpForce).toBe(20);
        });
    });
    describe('move', () => {
        it('should set velocity based on walk speed', () => {
            const direction = new THREE.Vector3(1, 0, 0);
            movement.move(direction);
            expect(movement.velocity.x).toBe(movement.walkSpeed);
            expect(movement.velocity.z).toBe(0);
        });
        it('should normalize diagonal movement', () => {
            const direction = new THREE.Vector3(1, 0, 1);
            movement.move(direction);
            const speed = Math.sqrt(movement.velocity.x ** 2 + movement.velocity.z ** 2);
            expect(speed).toBeCloseTo(movement.walkSpeed, 5);
        });
        it('should use crouch speed when crouching', () => {
            movement.crouch(true);
            const direction = new THREE.Vector3(1, 0, 0);
            movement.move(direction);
            expect(movement.velocity.x).toBe(movement.crouchSpeed);
        });
        it('should use run speed when running', () => {
            movement.run(true);
            const direction = new THREE.Vector3(1, 0, 0);
            movement.move(direction);
            expect(movement.velocity.x).toBe(movement.runSpeed);
        });
        it('should not move with zero direction', () => {
            const direction = new THREE.Vector3(0, 0, 0);
            movement.move(direction);
            expect(movement.velocity.x).toBe(0);
            expect(movement.velocity.z).toBe(0);
        });
    });
    describe('jump', () => {
        it('should apply upward velocity when grounded', () => {
            movement.isGrounded = true;
            movement.jump();
            expect(movement.velocity.y).toBe(movement.jumpForce);
            expect(movement.isGrounded).toBe(false);
        });
        it('should not jump when airborne', () => {
            movement.isGrounded = false;
            movement.velocity.y = 0;
            movement.jump();
            expect(movement.velocity.y).toBe(0);
        });
    });
    describe('crouch', () => {
        it('should reduce height when crouching', () => {
            movement.crouch(true);
            expect(movement.isCrouching).toBe(true);
            expect(movement.currentHeight).toBe(movement.crouchingHeight);
        });
        it('should restore height when standing', () => {
            movement.crouch(true);
            movement.crouch(false);
            expect(movement.isCrouching).toBe(false);
            expect(movement.currentHeight).toBe(movement.standingHeight);
        });
        it('should not change state if already in that state', () => {
            movement.crouch(true);
            const height = movement.currentHeight;
            movement.crouch(true);
            expect(movement.currentHeight).toBe(height);
        });
        it('should reduce movement speed when crouching', () => {
            movement.crouch(true);
            expect(movement.getCurrentSpeed()).toBe(movement.crouchSpeed);
        });
    });
    describe('run', () => {
        it('should enable running', () => {
            movement.run(true);
            expect(movement.isRunning).toBe(true);
        });
        it('should disable running', () => {
            movement.run(true);
            movement.run(false);
            expect(movement.isRunning).toBe(false);
        });
        it('should not run while crouching', () => {
            movement.crouch(true);
            movement.run(true);
            expect(movement.isRunning).toBe(false);
        });
        it('should increase movement speed when running', () => {
            movement.run(true);
            expect(movement.getCurrentSpeed()).toBe(movement.runSpeed);
        });
    });
    describe('getCurrentSpeed', () => {
        it('should return walk speed by default', () => {
            expect(movement.getCurrentSpeed()).toBe(movement.walkSpeed);
        });
        it('should return crouch speed when crouching', () => {
            movement.crouch(true);
            expect(movement.getCurrentSpeed()).toBe(movement.crouchSpeed);
        });
        it('should return run speed when running', () => {
            movement.run(true);
            expect(movement.getCurrentSpeed()).toBe(movement.runSpeed);
        });
        it('should prioritize crouch speed over run speed', () => {
            movement.run(true);
            movement.crouch(true);
            expect(movement.getCurrentSpeed()).toBe(movement.crouchSpeed);
        });
    });
    describe('applyGravity', () => {
        it('should apply gravity when airborne', () => {
            movement.isGrounded = false;
            const gravity = new THREE.Vector3(0, -9.81, 0);
            movement.applyGravity(gravity, 1.0);
            expect(movement.velocity.y).toBe(-9.81);
        });
        it('should not apply gravity when grounded', () => {
            movement.isGrounded = true;
            movement.velocity.y = 0;
            const gravity = new THREE.Vector3(0, -9.81, 0);
            movement.applyGravity(gravity, 1.0);
            expect(movement.velocity.y).toBe(0);
        });
        it('should accumulate gravity over time', () => {
            movement.isGrounded = false;
            const gravity = new THREE.Vector3(0, -9.81, 0);
            movement.applyGravity(gravity, 0.1);
            movement.applyGravity(gravity, 0.1);
            expect(movement.velocity.y).toBeCloseTo(-1.962, 5);
        });
    });
    describe('Speed relationships', () => {
        it('should have run speed greater than walk speed', () => {
            expect(movement.runSpeed).toBeGreaterThan(movement.walkSpeed);
        });
        it('should have walk speed greater than crouch speed', () => {
            expect(movement.walkSpeed).toBeGreaterThan(movement.crouchSpeed);
        });
        it('should have run speed at least 50% faster than walk speed', () => {
            expect(movement.runSpeed).toBeGreaterThanOrEqual(movement.walkSpeed * 1.5);
        });
    });
});
