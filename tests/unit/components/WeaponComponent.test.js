/**
 * Unit tests for WeaponComponent
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { WeaponComponent } from '../../../src/components/WeaponComponent';
import { Weapon } from '../../../src/weapons/Weapon';
import { AmmoType } from '../../../src/types';
describe('WeaponComponent', () => {
    let weaponComponent;
    let pistol;
    let rifle;
    let primaryFireMode;
    beforeEach(() => {
        primaryFireMode = {
            type: 'single',
            projectilesPerShot: 1,
            spreadAngle: 0,
            ammoPerShot: 1,
        };
        pistol = new Weapon('pistol', 'Pistol', AmmoType.PISTOL, 10, 5, 100, primaryFireMode);
        rifle = new Weapon('rifle', 'Rifle', AmmoType.RIFLE, 15, 10, 150, primaryFireMode);
        const ammunition = new Map([
            [AmmoType.PISTOL, 50],
            [AmmoType.RIFLE, 100],
        ]);
        weaponComponent = new WeaponComponent([pistol, rifle], ammunition);
    });
    describe('Initialization', () => {
        it('should initialize with weapons', () => {
            expect(weaponComponent.weapons.length).toBe(2);
            expect(weaponComponent.weapons[0]).toBe(pistol);
            expect(weaponComponent.weapons[1]).toBe(rifle);
        });
        it('should initialize with ammunition', () => {
            expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(50);
            expect(weaponComponent.getAmmo(AmmoType.RIFLE)).toBe(100);
        });
        it('should start with first weapon active', () => {
            expect(weaponComponent.activeWeaponIndex).toBe(0);
            expect(weaponComponent.getActiveWeapon()).toBe(pistol);
        });
        it('should initialize empty', () => {
            const empty = new WeaponComponent();
            expect(empty.weapons.length).toBe(0);
            expect(empty.ammunition.size).toBe(0);
        });
    });
    describe('switchWeapon', () => {
        it('should switch to valid weapon index', () => {
            weaponComponent.switchWeapon(1);
            expect(weaponComponent.activeWeaponIndex).toBe(1);
            expect(weaponComponent.getActiveWeapon()).toBe(rifle);
        });
        it('should not switch to invalid index', () => {
            weaponComponent.switchWeapon(5);
            expect(weaponComponent.activeWeaponIndex).toBe(0);
        });
        it('should not switch to negative index', () => {
            weaponComponent.switchWeapon(-1);
            expect(weaponComponent.activeWeaponIndex).toBe(0);
        });
    });
    describe('firePrimary', () => {
        it('should fire active weapon', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weaponComponent.firePrimary(position, direction, 'player1');
            expect(projectiles).not.toBeNull();
            expect(projectiles?.length).toBe(1);
        });
        it('should consume ammunition', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const initialAmmo = weaponComponent.getAmmo(AmmoType.PISTOL);
            weaponComponent.firePrimary(position, direction, 'player1');
            expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(initialAmmo - 1);
        });
        it('should not fire with zero ammunition', () => {
            weaponComponent.ammunition.set(AmmoType.PISTOL, 0);
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weaponComponent.firePrimary(position, direction, 'player1');
            expect(projectiles).toBeNull();
        });
        it('should not fire with insufficient ammunition', () => {
            // Create weapon that needs 5 ammo per shot
            const heavyFireMode = {
                type: 'burst',
                projectilesPerShot: 5,
                spreadAngle: 0.2,
                ammoPerShot: 5,
            };
            const heavyWeapon = new Weapon('heavy', 'Heavy', AmmoType.SHOTGUN, 50, 1, 80, heavyFireMode);
            const component = new WeaponComponent([heavyWeapon], new Map([[AmmoType.SHOTGUN, 3]]) // Only 3 ammo, needs 5
            );
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = component.firePrimary(position, direction, 'player1');
            expect(projectiles).toBeNull();
        });
        it('should return null when no weapons', () => {
            const empty = new WeaponComponent();
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = empty.firePrimary(position, direction, 'player1');
            expect(projectiles).toBeNull();
        });
    });
    describe('fireSecondary', () => {
        it('should fire secondary mode when available', () => {
            const secondaryFireMode = {
                type: 'burst',
                projectilesPerShot: 3,
                spreadAngle: 0.1,
                ammoPerShot: 3,
            };
            const weaponWithSecondary = new Weapon('pistol', 'Pistol', AmmoType.PISTOL, 10, 5, 100, primaryFireMode, secondaryFireMode);
            const component = new WeaponComponent([weaponWithSecondary], new Map([[AmmoType.PISTOL, 50]]));
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = component.fireSecondary(position, direction, 'player1');
            expect(projectiles).not.toBeNull();
            expect(projectiles?.length).toBe(3);
        });
        it('should consume correct ammunition for secondary', () => {
            const secondaryFireMode = {
                type: 'burst',
                projectilesPerShot: 3,
                spreadAngle: 0.1,
                ammoPerShot: 3,
            };
            const weaponWithSecondary = new Weapon('pistol', 'Pistol', AmmoType.PISTOL, 10, 5, 100, primaryFireMode, secondaryFireMode);
            const component = new WeaponComponent([weaponWithSecondary], new Map([[AmmoType.PISTOL, 50]]));
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const initialAmmo = component.getAmmo(AmmoType.PISTOL);
            component.fireSecondary(position, direction, 'player1');
            expect(component.getAmmo(AmmoType.PISTOL)).toBe(initialAmmo - 3);
        });
        it('should return null when no secondary fire mode', () => {
            const position = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(1, 0, 0);
            const projectiles = weaponComponent.fireSecondary(position, direction, 'player1');
            expect(projectiles).toBeNull();
        });
    });
    describe('Ammunition management', () => {
        it('should add ammunition', () => {
            weaponComponent.addAmmo(AmmoType.PISTOL, 25);
            expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(75);
        });
        it('should get ammunition count', () => {
            expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(50);
            expect(weaponComponent.getAmmo(AmmoType.RIFLE)).toBe(100);
        });
        it('should return 0 for unknown ammo type', () => {
            expect(weaponComponent.getAmmo(AmmoType.ROCKET)).toBe(0);
        });
        it('should check if has enough ammo', () => {
            expect(weaponComponent.hasAmmo(AmmoType.PISTOL, 25)).toBe(true);
            expect(weaponComponent.hasAmmo(AmmoType.PISTOL, 100)).toBe(false);
        });
        it('should add ammo to new type', () => {
            weaponComponent.addAmmo(AmmoType.SHOTGUN, 20);
            expect(weaponComponent.getAmmo(AmmoType.SHOTGUN)).toBe(20);
        });
    });
});
