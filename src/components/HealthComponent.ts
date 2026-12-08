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

  /** Shield (armor) regen: wait this long after the last hit, then refill */
  shieldRegenDelay = 5;
  /** armor points per second while regenerating (full 100 in ~2.5 s) */
  shieldRegenRate = 40;
  /** false for enemies; the player turns it on */
  shieldRegen = false;
  /** seconds since the last hit that did any damage (armor or health) */
  timeSinceHit = Infinity;
  /** true on frames where the shield is refilling (HUD glow) */
  regenerating = false;

  /**
   * Advance the shield regen clock. Call once per frame.
   * Returns true while the shield is refilling.
   */
  updateShield(dt: number): boolean {
    this.timeSinceHit += dt;
    this.regenerating = false;
    if (!this.shieldRegen || this.health <= 0 || this.maxArmor <= 0) return false;
    if (this.timeSinceHit < this.shieldRegenDelay || this.armor >= this.maxArmor) return false;
    this.armor = Math.min(this.maxArmor, this.armor + this.shieldRegenRate * dt);
    this.regenerating = true;
    return true;
  }

  takeDamage(amount: number): void {
    if (this.invincible || amount <= 0) {
      return;
    }
    // Any hit restarts the regen wait
    this.timeSinceHit = 0;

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
