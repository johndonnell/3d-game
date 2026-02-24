/**
 * Unit tests for PowerupComponent
 */
import { describe, it, expect } from 'vitest';
import { PowerupComponent, HealthPowerupEffect, ArmorPowerupEffect, InvincibilityEffect } from '../../../src/components/PowerupComponent';
import { Entity } from '../../../src/core/Entity';
import { HealthComponent } from '../../../src/components/HealthComponent';
import { PowerupType, EntityType } from '../../../src/types';
describe('PowerupComponent', () => {
    describe('HealthPowerupEffect', () => {
        it('should heal entity', () => {
            const entity = new Entity('player', EntityType.PLAYER);
            const health = new HealthComponent(100);
            health.health = 50;
            entity.addComponent(health);
            const effect = new HealthPowerupEffect(30);
            effect.apply(entity);
            expect(health.health).toBe(80);
        });
        it('should not exceed max health', () => {
            const entity = new Entity('player', EntityType.PLAYER);
            const health = new HealthComponent(100);
            health.health = 90;
            entity.addComponent(health);
            const effect = new HealthPowerupEffect(30);
            effect.apply(entity);
            expect(health.health).toBe(100);
        });
    });
    describe('ArmorPowerupEffect', () => {
        it('should add armor', () => {
            const entity = new Entity('player', EntityType.PLAYER);
            const health = new HealthComponent(100, 50);
            health.armor = 20;
            entity.addComponent(health);
            const effect = new ArmorPowerupEffect(15);
            effect.apply(entity);
            expect(health.armor).toBe(35);
        });
    });
    describe('InvincibilityEffect', () => {
        it('should enable invincibility', () => {
            const entity = new Entity('player', EntityType.PLAYER);
            const health = new HealthComponent(100);
            entity.addComponent(health);
            const effect = new InvincibilityEffect(5000);
            effect.apply(entity);
            expect(health.invincible).toBe(true);
        });
        it('should disable invincibility on remove', () => {
            const entity = new Entity('player', EntityType.PLAYER);
            const health = new HealthComponent(100);
            entity.addComponent(health);
            const effect = new InvincibilityEffect(5000);
            effect.apply(entity);
            effect.remove(entity);
            expect(health.invincible).toBe(false);
        });
    });
    describe('PowerupComponent', () => {
        it('should initialize with effect', () => {
            const effect = new HealthPowerupEffect(50);
            const powerup = new PowerupComponent(PowerupType.HEALTH, effect);
            expect(powerup.powerupType).toBe(PowerupType.HEALTH);
            expect(powerup.effect).toBe(effect);
        });
        it('should apply effect to entity', () => {
            const entity = new Entity('player', EntityType.PLAYER);
            const health = new HealthComponent(100);
            health.health = 50;
            entity.addComponent(health);
            const effect = new HealthPowerupEffect(30);
            const powerup = new PowerupComponent(PowerupType.HEALTH, effect);
            powerup.apply(entity);
            expect(health.health).toBe(80);
        });
    });
});
