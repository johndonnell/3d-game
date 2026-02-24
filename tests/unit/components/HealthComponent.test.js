/**
 * Unit tests for HealthComponent
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { HealthComponent } from '../../../src/components/HealthComponent';
describe('HealthComponent', () => {
    let healthComponent;
    beforeEach(() => {
        healthComponent = new HealthComponent(100, 50);
    });
    describe('Initialization', () => {
        it('should initialize with correct values', () => {
            expect(healthComponent.health).toBe(100);
            expect(healthComponent.maxHealth).toBe(100);
            expect(healthComponent.armor).toBe(50);
            expect(healthComponent.maxArmor).toBe(50);
            expect(healthComponent.invincible).toBe(false);
        });
        it('should initialize without armor', () => {
            const component = new HealthComponent(100);
            expect(component.armor).toBe(0);
            expect(component.maxArmor).toBe(0);
        });
        it('should initialize as invincible', () => {
            const component = new HealthComponent(100, 0, true);
            expect(component.invincible).toBe(true);
        });
    });
    describe('takeDamage', () => {
        it('should reduce health by damage amount', () => {
            const component = new HealthComponent(100, 0);
            component.takeDamage(30);
            expect(component.health).toBe(70);
        });
        it('should not reduce health below zero', () => {
            healthComponent.takeDamage(200);
            expect(healthComponent.health).toBe(0);
        });
        it('should absorb damage with armor first', () => {
            healthComponent.takeDamage(30);
            expect(healthComponent.armor).toBe(20);
            expect(healthComponent.health).toBe(100);
        });
        it('should apply remaining damage to health after armor depletes', () => {
            healthComponent.takeDamage(70);
            expect(healthComponent.armor).toBe(0);
            expect(healthComponent.health).toBe(80);
        });
        it('should not take damage when invincible', () => {
            healthComponent.invincible = true;
            healthComponent.takeDamage(50);
            expect(healthComponent.health).toBe(100);
            expect(healthComponent.armor).toBe(50);
        });
        it('should ignore negative damage', () => {
            healthComponent.takeDamage(-10);
            expect(healthComponent.health).toBe(100);
        });
        it('should ignore zero damage', () => {
            healthComponent.takeDamage(0);
            expect(healthComponent.health).toBe(100);
        });
    });
    describe('heal', () => {
        it('should increase health by heal amount', () => {
            healthComponent.health = 50;
            healthComponent.heal(30);
            expect(healthComponent.health).toBe(80);
        });
        it('should not exceed max health', () => {
            healthComponent.health = 90;
            healthComponent.heal(20);
            expect(healthComponent.health).toBe(100);
        });
        it('should ignore negative heal amount', () => {
            healthComponent.health = 50;
            healthComponent.heal(-10);
            expect(healthComponent.health).toBe(50);
        });
        it('should ignore zero heal amount', () => {
            healthComponent.health = 50;
            healthComponent.heal(0);
            expect(healthComponent.health).toBe(50);
        });
    });
    describe('addArmor', () => {
        it('should increase armor by amount', () => {
            healthComponent.armor = 20;
            healthComponent.addArmor(15);
            expect(healthComponent.armor).toBe(35);
        });
        it('should not exceed max armor', () => {
            healthComponent.armor = 45;
            healthComponent.addArmor(10);
            expect(healthComponent.armor).toBe(50);
        });
        it('should ignore negative armor amount', () => {
            healthComponent.armor = 30;
            healthComponent.addArmor(-10);
            expect(healthComponent.armor).toBe(30);
        });
        it('should ignore zero armor amount', () => {
            healthComponent.armor = 30;
            healthComponent.addArmor(0);
            expect(healthComponent.armor).toBe(30);
        });
    });
    describe('isDead', () => {
        it('should return false when health is above zero', () => {
            expect(healthComponent.isDead()).toBe(false);
        });
        it('should return true when health is zero', () => {
            healthComponent.health = 0;
            expect(healthComponent.isDead()).toBe(true);
        });
        it('should return true when health is below zero', () => {
            healthComponent.health = -10;
            expect(healthComponent.isDead()).toBe(true);
        });
    });
    describe('Percentage calculations', () => {
        it('should calculate health percentage correctly', () => {
            healthComponent.health = 75;
            expect(healthComponent.getHealthPercentage()).toBe(75);
        });
        it('should calculate armor percentage correctly', () => {
            healthComponent.armor = 25;
            expect(healthComponent.getArmorPercentage()).toBe(50);
        });
        it('should return 0 for health percentage when max health is 0', () => {
            const component = new HealthComponent(0);
            expect(component.getHealthPercentage()).toBe(0);
        });
        it('should return 0 for armor percentage when max armor is 0', () => {
            const component = new HealthComponent(100, 0);
            expect(component.getArmorPercentage()).toBe(0);
        });
    });
    describe('Edge cases', () => {
        it('should handle damage when health is at minimum', () => {
            healthComponent.health = 0;
            healthComponent.takeDamage(10);
            expect(healthComponent.health).toBe(0);
        });
        it('should handle healing when health is at maximum', () => {
            healthComponent.heal(10);
            expect(healthComponent.health).toBe(100);
        });
        it('should handle adding armor when armor is at maximum', () => {
            healthComponent.addArmor(10);
            expect(healthComponent.armor).toBe(50);
        });
    });
});
