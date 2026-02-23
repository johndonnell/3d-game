/**
 * HealthComponent - Manages entity health, armor, and damage
 */

import { BaseComponent } from '../core/Component';

export class HealthComponent extends BaseComponent {
  type = 'HealthComponent';
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  invincible: boolean;

  constructor(
    maxHealth: number,
    maxArmor: number = 0,
    invincible: boolean = false
  ) {
    super();
    this.health = maxHealth;
    this.maxHealth = maxHealth;
    this.armor = maxArmor;
    this.maxArmor = maxArmor;
    this.invincible = invincible;
  }

  takeDamage(amount: number): void {
    if (this.invincible || amount <= 0) {
      return;
    }

    // Armor absorbs damage first
    if (this.armor > 0) {
      const armorDamage = Math.min(this.armor, amount);
      this.armor -= armorDamage;
      amount -= armorDamage;
    }

    // Remaining damage goes to health
    if (amount > 0) {
      this.health = Math.max(0, this.health - amount);
    }
  }

  heal(amount: number): void {
    if (amount <= 0) {
      return;
    }

    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  addArmor(amount: number): void {
    if (amount <= 0) {
      return;
    }

    this.armor = Math.min(this.maxArmor, this.armor + amount);
  }

  isDead(): boolean {
    return this.health <= 0;
  }

  getHealthPercentage(): number {
    return this.maxHealth > 0 ? (this.health / this.maxHealth) * 100 : 0;
  }

  getArmorPercentage(): number {
    return this.maxArmor > 0 ? (this.armor / this.maxArmor) * 100 : 0;
  }
}
