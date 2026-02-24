/**
 * Unit tests for EnemyComponent
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { EnemyComponent } from '../../../src/components/EnemyComponent';
import { Entity } from '../../../src/core/Entity';
import { EnemyType, AIState, EntityType } from '../../../src/types';
describe('EnemyComponent', () => {
    let enemy;
    beforeEach(() => {
        enemy = new EnemyComponent(EnemyType.GRUNT, 100, // health
        10, // damage
        20, // detection range
        5, // attack range
        3, // move speed
        1000 // attack cooldown
        );
    });
    describe('Initialization', () => {
        it('should initialize with correct properties', () => {
            expect(enemy.enemyType).toBe(EnemyType.GRUNT);
            expect(enemy.health).toBe(100);
            expect(enemy.maxHealth).toBe(100);
            expect(enemy.damage).toBe(10);
            expect(enemy.detectionRange).toBe(20);
            expect(enemy.attackRange).toBe(5);
            expect(enemy.moveSpeed).toBe(3);
        });
        it('should start in IDLE state', () => {
            expect(enemy.aiState).toBe(AIState.IDLE);
            expect(enemy.target).toBeNull();
        });
        it('should initialize with default attack cooldown', () => {
            expect(enemy.attackCooldown).toBe(1000);
        });
    });
    describe('takeDamage', () => {
        it('should reduce health by damage amount', () => {
            enemy.takeDamage(30);
            expect(enemy.health).toBe(70);
        });
        it('should not reduce health below zero', () => {
            enemy.takeDamage(150);
            expect(enemy.health).toBe(0);
        });
        it('should trigger chase state when idle and damaged', () => {
            enemy.aiState = AIState.IDLE;
            enemy.takeDamage(10);
            expect(enemy.aiState).toBe(AIState.CHASE);
        });
        it('should not change state if already dead', () => {
            enemy.health = 0;
            enemy.aiState = AIState.IDLE;
            enemy.takeDamage(10);
            expect(enemy.aiState).toBe(AIState.IDLE);
        });
    });
    describe('isDead', () => {
        it('should return false when health is above zero', () => {
            expect(enemy.isDead()).toBe(false);
        });
        it('should return true when health is zero', () => {
            enemy.health = 0;
            expect(enemy.isDead()).toBe(true);
        });
        it('should return true when health is below zero', () => {
            enemy.health = -10;
            expect(enemy.isDead()).toBe(true);
        });
    });
    describe('canAttack', () => {
        it('should allow attack when cooldown has passed', () => {
            enemy.lastAttackTime = performance.now() - 1500;
            expect(enemy.canAttack()).toBe(true);
        });
        it('should prevent attack immediately after attacking', () => {
            enemy.attack();
            expect(enemy.canAttack()).toBe(false);
        });
        it('should allow attack after cooldown', () => {
            enemy.lastAttackTime = performance.now() - 1500;
            expect(enemy.canAttack()).toBe(true);
        });
    });
    describe('attack', () => {
        it('should update last attack time', () => {
            const before = enemy.lastAttackTime;
            enemy.attack();
            expect(enemy.lastAttackTime).toBeGreaterThan(before);
        });
    });
    describe('AI State Machine', () => {
        let playerEntity;
        beforeEach(() => {
            playerEntity = new Entity('player1', EntityType.PLAYER);
        });
        it('should stay idle when no player', () => {
            enemy.aiState = AIState.IDLE;
            enemy.updateAI(0.016, null);
            expect(enemy.aiState).toBe(AIState.IDLE);
        });
        it('should not update AI when dead', () => {
            enemy.health = 0;
            enemy.aiState = AIState.CHASE;
            enemy.updateAI(0.016, playerEntity);
            expect(enemy.aiState).toBe(AIState.CHASE); // Should not change
        });
        it('should clear target when no player', () => {
            enemy.target = playerEntity;
            enemy.updateAI(0.016, null);
            expect(enemy.target).toBeNull();
        });
    });
    describe('getHealthPercentage', () => {
        it('should return correct health percentage', () => {
            enemy.health = 75;
            expect(enemy.getHealthPercentage()).toBe(75);
        });
        it('should return 0 when health is 0', () => {
            enemy.health = 0;
            expect(enemy.getHealthPercentage()).toBe(0);
        });
        it('should return 100 when at max health', () => {
            expect(enemy.getHealthPercentage()).toBe(100);
        });
        it('should handle zero max health', () => {
            const zeroHealthEnemy = new EnemyComponent(EnemyType.GRUNT, 0, 10, 20, 5, 3);
            expect(zeroHealthEnemy.getHealthPercentage()).toBe(0);
        });
    });
    describe('Enemy types', () => {
        it('should support different enemy types', () => {
            const grunt = new EnemyComponent(EnemyType.GRUNT, 50, 5, 15, 3, 2);
            const soldier = new EnemyComponent(EnemyType.SOLDIER, 100, 10, 20, 5, 3);
            const heavy = new EnemyComponent(EnemyType.HEAVY, 200, 20, 25, 7, 2);
            expect(grunt.enemyType).toBe(EnemyType.GRUNT);
            expect(soldier.enemyType).toBe(EnemyType.SOLDIER);
            expect(heavy.enemyType).toBe(EnemyType.HEAVY);
        });
        it('should have distinct properties per type', () => {
            const grunt = new EnemyComponent(EnemyType.GRUNT, 50, 5, 15, 3, 2);
            const heavy = new EnemyComponent(EnemyType.HEAVY, 200, 20, 25, 7, 2);
            expect(heavy.maxHealth).toBeGreaterThan(grunt.maxHealth);
            expect(heavy.damage).toBeGreaterThan(grunt.damage);
        });
    });
});
