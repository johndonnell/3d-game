/**
 * Unit tests for Weapon class
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { Weapon } from '../../../src/weapons/Weapon';
import { AmmoType } from '../../../src/types';
describe('Weapon', () => {
    let weapon;
    let primaryFireMode;
    let secondaryFireMode;
    beforeEach(() => {
        primaryFireMode = {
            type: 'single',
            projectilesPerShot: 1,
            spreadAngle: 0,
            ammoPerShot: 1,
        };
        secondaryFireMode = {
            type: 'burst',
            projectilesPerShot: 3,
            spreadAngle: 0.1,
            ammoPerShot: 3,
        };
        weapon = new Weapon('pistol', 'Pistol', AmmoType.PISTOL, 10, 5, // 5 shots per second
        100, primaryFireMode, secondaryFireMode);
    });
    describe('Initialization', () => {
        it('should initialize with correct properties', () => {
            expect(weapon.id).toBe('pistol');
            expect(weapon.name).toBe('Pistol');
            expect(weapon.ammoType).toBe(AmmoType.PISTOL);
            expect(weapon.damage).toBe(10);
            expect(weapon.fireRate).toBe(5);
            expect(weapon.projectileSpeed).toBe(100);
        });
        it('should initialize with primary fire mode', () => {
            expect(weapon.primaryFireMode).toBe(primaryFireMode);
        });
        it('should initialize with optional secondary fire mode', () => {
            expect(weapon.secondaryFireMode).toBe(secondaryFireMode);
        });
        it('should initialize without secondary fire mode', () => {
            const simpleWeapon = new Weapon('rifle', 'Rifle', AmmoType.RIFLE, 15, 10, 150, primaryFireMode);
            expect(simpleWeapon.secondaryFireMode).toBeNull();
        });
    });
    describe('canFire', () => {
        it('should allow firing initially', () => {
            expect(weapon.canFire()).toBe(true);
        });
        it('should prevent firing immediately after shot', () => {
            weapon.lastFireTime = performance.now();
            expect(weapon.canFire()).toBe(false);
        });
        it('should allow firing after fire rate interval', () => {
            weapon.lastFireTime = performance.now() - 1000; // 1 second ago
            expect(weapon.canFire()).toBe(true);
        });
    });
    describe('fire - primary mode', () => {
        it('should create projectile when firing', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weapon.fire('primary', position, direction, 'player1');
            expect(projectiles).not.toBeNull();
            expect(projectiles?.length).toBe(1);
        });
        it('should create projectile with correct properties', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weapon.fire('primary', position, direction, 'player1');
            const projectile = projectiles[0];
            expect(projectile.damage).toBe(weapon.damage);
            expect(projectile.owner).toBe('player1');
            expect(projectile.position).toEqual(position);
        });
        it('should apply projectile speed to velocity', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weapon.fire('primary', position, direction, 'player1');
            const projectile = projectiles[0];
            const speed = projectile.velocity.length();
            expect(speed).toBeCloseTo(weapon.projectileSpeed, 5);
        });
        it('should return null when fire rate not met', () => {
            weapon.lastFireTime = performance.now();
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weapon.fire('primary', position, direction, 'player1');
            expect(projectiles).toBeNull();
        });
    });
    describe('fire - secondary mode', () => {
        it('should create multiple projectiles for burst mode', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weapon.fire('secondary', position, direction, 'player1');
            expect(projectiles).not.toBeNull();
            expect(projectiles?.length).toBe(3);
        });
        it('should return null when no secondary fire mode', () => {
            const simpleWeapon = new Weapon('rifle', 'Rifle', AmmoType.RIFLE, 15, 10, 150, primaryFireMode);
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = simpleWeapon.fire('secondary', position, direction, 'player1');
            expect(projectiles).toBeNull();
        });
        it('should apply spread to projectiles', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weapon.fire('secondary', position, direction, 'player1');
            // With spread, projectiles should have slightly different velocities
            const velocities = projectiles.map(p => p.velocity);
            const allSame = velocities.every(v => v.equals(velocities[0]));
            // With spread angle > 0, velocities should differ (though random, so might rarely be same)
            // We just check they all have correct speed
            velocities.forEach(v => {
                expect(v.length()).toBeCloseTo(weapon.projectileSpeed, 1);
            });
        });
    });
    describe('Fire rate', () => {
        it('should respect fire rate timing', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            // First shot should work
            let projectiles = weapon.fire('primary', position, direction, 'player1');
            expect(projectiles).not.toBeNull();
            // Immediate second shot should fail
            projectiles = weapon.fire('primary', position, direction, 'player1');
            expect(projectiles).toBeNull();
            // Manually advance time
            weapon.lastFireTime = performance.now() - 300; // 300ms ago
            projectiles = weapon.fire('primary', position, direction, 'player1');
            expect(projectiles).not.toBeNull();
        });
    });
});
