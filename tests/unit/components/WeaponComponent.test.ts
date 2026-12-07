/**
 * Unit tests for WeaponComponent
 * Updated for magazine-based reload system
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { WeaponComponent } from '../../../src/components/WeaponComponent';
import { Weapon, FireMode } from '../../../src/weapons/Weapon';
import { AmmoType } from '../../../src/types';

describe('WeaponComponent', () => {
  let weaponComponent: WeaponComponent;
  let pistol: Weapon;
  let rifle: Weapon;
  let primaryFireMode: FireMode;

  beforeEach(() => {
    primaryFireMode = {
      type: 'single',
      projectilesPerShot: 1,
      spreadAngle: 0,
      ammoPerShot: 1,
    };

    pistol = new Weapon(
      'pistol',
      'Pistol',
      AmmoType.PISTOL,
      10,
      5,
      100,
      primaryFireMode
    );

    rifle = new Weapon(
      'rifle',
      'Rifle',
      AmmoType.RIFLE,
      15,
      10,
      150,
      primaryFireMode
    );

    // Reserve ammo (not in magazine)
    const ammunition = new Map<AmmoType, number>([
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
      // Reserve ammo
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
    
    it('should initialize magazines for each weapon', () => {
      // Pistol magazine should be full (12 rounds for pistol)
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(12);
      expect(weaponComponent.getMagazineCapacity()).toBe(12);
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
    
    it('should cancel reload when switching weapons', () => {
      // Start a reload
      // Drain magazine first
      for (let i = 0; i < 12; i++) {
        const position = new THREE.Vector3(0, 0, 0);
        const direction = new THREE.Vector3(1, 0, 0);
        weaponComponent.firePrimary(position, direction, 'player1');
        pistol.lastFireTime = 0; // Reset fire rate
      }
      weaponComponent.reload();
      expect(weaponComponent.isReloading()).toBe(true);
      
      // Switch weapon
      weaponComponent.switchWeapon(1);
      expect(weaponComponent.isReloading()).toBe(false);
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

    it('should consume magazine ammunition', () => {
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      
      const initialMagAmmo = weaponComponent.getCurrentMagazineAmmo();
      weaponComponent.firePrimary(position, direction, 'player1');
      
      // Magazine ammo decreases, reserve stays same
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(initialMagAmmo - 1);
      expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(50); // Reserve unchanged
    });

    it('should not fire with empty magazine', () => {
      // Drain the magazine
      for (let i = 0; i < 12; i++) {
        const position = new THREE.Vector3(0, 0, 0);
        const direction = new THREE.Vector3(1, 0, 0);
        weaponComponent.firePrimary(position, direction, 'player1');
        pistol.lastFireTime = 0; // Reset fire rate
      }
      
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(0);
      
      // Trying to fire should fail (but start auto-reload)
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      
      const projectiles = weaponComponent.firePrimary(position, direction, 'player1');
      expect(projectiles).toBeNull();
    });

    it('should auto-reload when magazine empty and have reserves', () => {
      // Drain the magazine
      for (let i = 0; i < 12; i++) {
        const position = new THREE.Vector3(0, 0, 0);
        const direction = new THREE.Vector3(1, 0, 0);
        weaponComponent.firePrimary(position, direction, 'player1');
        pistol.lastFireTime = 0;
      }
      
      // Try to fire - should trigger auto-reload
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      weaponComponent.firePrimary(position, direction, 'player1');
      
      expect(weaponComponent.isReloading()).toBe(true);
    });

    it('should return null when no weapons', () => {
      const empty = new WeaponComponent();
      
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      
      const projectiles = empty.firePrimary(position, direction, 'player1');
      expect(projectiles).toBeNull();
    });
    
    it('should not fire while reloading', () => {
      // Drain magazine
      for (let i = 0; i < 12; i++) {
        const position = new THREE.Vector3(0, 0, 0);
        const direction = new THREE.Vector3(1, 0, 0);
        weaponComponent.firePrimary(position, direction, 'player1');
        pistol.lastFireTime = 0;
      }
      
      // Start reload
      weaponComponent.reload();
      expect(weaponComponent.isReloading()).toBe(true);
      
      // Try to fire
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      const projectiles = weaponComponent.firePrimary(position, direction, 'player1');
      
      expect(projectiles).toBeNull();
    });
  });

  describe('fireSecondary', () => {
    it('should fire secondary mode when available', () => {
      const secondaryFireMode: FireMode = {
        type: 'burst',
        projectilesPerShot: 3,
        spreadAngle: 0.1,
        ammoPerShot: 3,
      };
      
      const weaponWithSecondary = new Weapon(
        'pistol',
        'Pistol',
        AmmoType.PISTOL,
        10,
        5,
        100,
        primaryFireMode,
        secondaryFireMode
      );
      
      const component = new WeaponComponent(
        [weaponWithSecondary],
        new Map([[AmmoType.PISTOL, 50]])
      );
      
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      
      const projectiles = component.fireSecondary(position, direction, 'player1');
      expect(projectiles).not.toBeNull();
      expect(projectiles?.length).toBe(3);
    });

    it('should consume correct magazine ammunition for secondary', () => {
      const secondaryFireMode: FireMode = {
        type: 'burst',
        projectilesPerShot: 3,
        spreadAngle: 0.1,
        ammoPerShot: 3,
      };
      
      const weaponWithSecondary = new Weapon(
        'pistol',
        'Pistol',
        AmmoType.PISTOL,
        10,
        5,
        100,
        primaryFireMode,
        secondaryFireMode
      );
      
      const component = new WeaponComponent(
        [weaponWithSecondary],
        new Map([[AmmoType.PISTOL, 50]])
      );
      
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      
      const initialMagAmmo = component.getCurrentMagazineAmmo();
      component.fireSecondary(position, direction, 'player1');
      
      // Magazine ammo decreases by 3
      expect(component.getCurrentMagazineAmmo()).toBe(initialMagAmmo - 3);
    });

    it('should return null when no secondary fire mode', () => {
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      
      const projectiles = weaponComponent.fireSecondary(position, direction, 'player1');
      expect(projectiles).toBeNull();
    });
  });

  describe('Ammunition management', () => {
    it('should add ammunition to reserves', () => {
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
  
  describe('Reload system', () => {
    it('should not reload when magazine is full', () => {
      const started = weaponComponent.reload();
      expect(started).toBe(false);
      expect(weaponComponent.isReloading()).toBe(false);
    });
    
    it('should reload when magazine is not full', () => {
      // Fire some rounds
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      weaponComponent.firePrimary(position, direction, 'player1');
      
      const started = weaponComponent.reload();
      expect(started).toBe(true);
      expect(weaponComponent.isReloading()).toBe(true);
    });
    
    it('should not reload when no reserve ammo', () => {
      // Remove all reserve ammo
      weaponComponent.ammunition.set(AmmoType.PISTOL, 0);
      
      // Fire some rounds
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      weaponComponent.firePrimary(position, direction, 'player1');
      pistol.lastFireTime = 0;
      
      const started = weaponComponent.reload();
      expect(started).toBe(false);
    });
    
    it('should complete reload and refill magazine', () => {
      // Fire 5 rounds
      for (let i = 0; i < 5; i++) {
        const position = new THREE.Vector3(0, 0, 0);
        const direction = new THREE.Vector3(1, 0, 0);
        weaponComponent.firePrimary(position, direction, 'player1');
        pistol.lastFireTime = 0;
      }
      
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(7); // 12 - 5
      
      // Start reload
      weaponComponent.reload();
      expect(weaponComponent.isReloading()).toBe(true);
      
      // Complete reload manually
      weaponComponent.completeReload();
      
      expect(weaponComponent.isReloading()).toBe(false);
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(12); // Full again
      expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(45); // 50 - 5
    });
    
    it('should only load available reserve ammo', () => {
      // Set reserve to only 3 rounds
      weaponComponent.ammunition.set(AmmoType.PISTOL, 3);
      
      // Fire 10 rounds (leaving 2 in mag)
      for (let i = 0; i < 10; i++) {
        const position = new THREE.Vector3(0, 0, 0);
        const direction = new THREE.Vector3(1, 0, 0);
        weaponComponent.firePrimary(position, direction, 'player1');
        pistol.lastFireTime = 0;
      }
      
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(2);
      
      // Reload
      weaponComponent.reload();
      weaponComponent.completeReload();
      
      // Should only have 2 + 3 = 5 rounds
      expect(weaponComponent.getCurrentMagazineAmmo()).toBe(5);
      expect(weaponComponent.getAmmo(AmmoType.PISTOL)).toBe(0);
    });
    
    it('should return reload progress', () => {
      // Fire a round
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      weaponComponent.firePrimary(position, direction, 'player1');
      
      expect(weaponComponent.getReloadProgress()).toBe(0);
      
      weaponComponent.reload();
      
      // Progress should be between 0 and 1
      expect(weaponComponent.getReloadProgress()).toBeGreaterThanOrEqual(0);
      expect(weaponComponent.getReloadProgress()).toBeLessThanOrEqual(1);
    });
    
    it('should return reload duration', () => {
      // Pistol reload is 1.5 seconds
      expect(weaponComponent.getReloadDuration()).toBe(1.5);
    });
    
    it('should fire reload complete callback', () => {
      const callback = vi.fn();
      
      // Fire a round
      const position = new THREE.Vector3(0, 0, 0);
      const direction = new THREE.Vector3(1, 0, 0);
      weaponComponent.firePrimary(position, direction, 'player1');
      
      weaponComponent.reload(callback);
      weaponComponent.completeReload();
      
      expect(callback).toHaveBeenCalledOnce();
    });
  });
});
