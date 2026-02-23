/**
 * EnemyComponent - Manages enemy AI and behavior
 */

import { BaseComponent } from '../core/Component';
import { Entity } from '../core/Entity';
import { EnemyType, AIState } from '../types';

export class EnemyComponent extends BaseComponent {
  type = 'EnemyComponent';
  
  enemyType: EnemyType;
  health: number;
  maxHealth: number;
  damage: number;
  detectionRange: number;
  attackRange: number;
  moveSpeed: number;
  
  aiState: AIState;
  target: Entity | null;
  lastAttackTime: number;
  attackCooldown: number; // ms between attacks

  constructor(
    enemyType: EnemyType,
    maxHealth: number,
    damage: number,
    detectionRange: number,
    attackRange: number,
    moveSpeed: number,
    attackCooldown: number = 1000
  ) {
    super();
    this.enemyType = enemyType;
    this.health = maxHealth;
    this.maxHealth = maxHealth;
    this.damage = damage;
    this.detectionRange = detectionRange;
    this.attackRange = attackRange;
    this.moveSpeed = moveSpeed;
    this.aiState = AIState.IDLE;
    this.target = null;
    this.lastAttackTime = 0;
    this.attackCooldown = attackCooldown;
  }

  takeDamage(amount: number): void {
    this.health = Math.max(0, this.health - amount);
    
    // Taking damage can trigger chase state
    if (this.health > 0 && this.aiState === AIState.IDLE) {
      this.aiState = AIState.CHASE;
    }
  }

  isDead(): boolean {
    return this.health <= 0;
  }

  canAttack(): boolean {
    const now = performance.now();
    return now - this.lastAttackTime >= this.attackCooldown;
  }

  attack(): void {
    this.lastAttackTime = performance.now();
  }

  updateAI(deltaTime: number, playerEntity: Entity | null): void {
    if (this.isDead()) return;
    
    if (!playerEntity) {
      this.aiState = AIState.IDLE;
      this.target = null;
      return;
    }

    // Simple AI state machine
    const distanceToPlayer = this.getDistanceToTarget(playerEntity);
    
    switch (this.aiState) {
      case AIState.IDLE:
      case AIState.PATROL:
        if (distanceToPlayer <= this.detectionRange) {
          this.aiState = AIState.CHASE;
          this.target = playerEntity;
        }
        break;
        
      case AIState.CHASE:
        if (distanceToPlayer > this.detectionRange * 1.5) {
          // Lost player
          this.aiState = AIState.IDLE;
          this.target = null;
        } else if (distanceToPlayer <= this.attackRange) {
          this.aiState = AIState.ATTACK;
        }
        break;
        
      case AIState.ATTACK:
        if (distanceToPlayer > this.attackRange * 1.2) {
          this.aiState = AIState.CHASE;
        }
        break;
        
      case AIState.RETREAT:
        if (this.health > this.maxHealth * 0.5) {
          this.aiState = AIState.CHASE;
        }
        break;
    }
  }

  private getDistanceToTarget(target: Entity): number {
    // This would need actual position data from entities
    // For now, return a placeholder
    return Infinity;
  }

  getHealthPercentage(): number {
    return this.maxHealth > 0 ? (this.health / this.maxHealth) * 100 : 0;
  }
}
