/**
 * PowerupComponent - Manages powerup effects
 */

import { BaseComponent } from '../core/Component';
import { Entity } from '../core/Entity';
import { PowerupType } from '../types';
import { HealthComponent } from './HealthComponent';
import { WeaponComponent } from './WeaponComponent';

export interface PowerupEffect {
  type: PowerupType;
  value: number;
  duration: number | null; // null for permanent/instant
  
  apply(entity: Entity): void;
  remove(entity: Entity): void;
}

export interface ActivePowerup {
  effect: PowerupEffect;
  startTime: number;
  endTime: number | null;
}

export class PowerupComponent extends BaseComponent {
  type = 'PowerupComponent';
  
  powerupType: PowerupType;
  effect: PowerupEffect;
  duration: number | null;

  constructor(powerupType: PowerupType, effect: PowerupEffect, duration: number | null = null) {
    super();
    this.powerupType = powerupType;
    this.effect = effect;
    this.duration = duration;
  }

  apply(target: Entity): void {
    this.effect.apply(target);
  }

  remove(target: Entity): void {
    this.effect.remove(target);
  }
}

// Concrete powerup effects
export class HealthPowerupEffect implements PowerupEffect {
  type = PowerupType.HEALTH;
  value: number;
  duration = null;

  constructor(value: number) {
    this.value = value;
  }

  apply(entity: Entity): void {
    const health = entity.getComponent<HealthComponent>('HealthComponent');
    if (health) {
      health.heal(this.value);
    }
  }

  remove(entity: Entity): void {
    // Instant effect, nothing to remove
  }
}

export class ArmorPowerupEffect implements PowerupEffect {
  type = PowerupType.ARMOR;
  value: number;
  duration = null;

  constructor(value: number) {
    this.value = value;
  }

  apply(entity: Entity): void {
    const health = entity.getComponent<HealthComponent>('HealthComponent');
    if (health) {
      health.addArmor(this.value);
    }
  }

  remove(entity: Entity): void {
    // Instant effect, nothing to remove
  }
}

export class AmmoPowerupEffect implements PowerupEffect {
  type = PowerupType.AMMO;
  value: number;
  duration = null;
  ammoType: any; // AmmoType

  constructor(value: number, ammoType: any) {
    this.value = value;
    this.ammoType = ammoType;
  }

  apply(entity: Entity): void {
    const weapon = entity.getComponent<WeaponComponent>('WeaponComponent');
    if (weapon) {
      weapon.addAmmo(this.ammoType, this.value);
    }
  }

  remove(entity: Entity): void {
    // Instant effect, nothing to remove
  }
}

export class DamageBoostEffect implements PowerupEffect {
  type = PowerupType.DAMAGE_BOOST;
  value: number;
  duration: number;
  originalDamage: Map<string, number> = new Map();

  constructor(value: number, duration: number) {
    this.value = value;
    this.duration = duration;
  }

  apply(entity: Entity): void {
    const weapon = entity.getComponent<WeaponComponent>('WeaponComponent');
    if (weapon) {
      weapon.weapons.forEach(w => {
        this.originalDamage.set(w.id, w.damage);
        w.damage *= this.value;
      });
    }
  }

  remove(entity: Entity): void {
    const weapon = entity.getComponent<WeaponComponent>('WeaponComponent');
    if (weapon) {
      weapon.weapons.forEach(w => {
        const original = this.originalDamage.get(w.id);
        if (original !== undefined) {
          w.damage = original;
        }
      });
    }
  }
}

export class SpeedBoostEffect implements PowerupEffect {
  type = PowerupType.SPEED_BOOST;
  value: number;
  duration: number;
  originalSpeeds: { walk: number; run: number; crouch: number } | null = null;

  constructor(value: number, duration: number) {
    this.value = value;
    this.duration = duration;
  }

  apply(entity: Entity): void {
    const movement = entity.getComponent<any>('MovementComponent');
    if (movement) {
      this.originalSpeeds = {
        walk: movement.walkSpeed,
        run: movement.runSpeed,
        crouch: movement.crouchSpeed,
      };
      movement.walkSpeed *= this.value;
      movement.runSpeed *= this.value;
      movement.crouchSpeed *= this.value;
    }
  }

  remove(entity: Entity): void {
    const movement = entity.getComponent<any>('MovementComponent');
    if (movement && this.originalSpeeds) {
      movement.walkSpeed = this.originalSpeeds.walk;
      movement.runSpeed = this.originalSpeeds.run;
      movement.crouchSpeed = this.originalSpeeds.crouch;
    }
  }
}

export class InvincibilityEffect implements PowerupEffect {
  type = PowerupType.INVINCIBILITY;
  value = 1;
  duration: number;

  constructor(duration: number) {
    this.duration = duration;
  }

  apply(entity: Entity): void {
    const health = entity.getComponent<HealthComponent>('HealthComponent');
    if (health) {
      health.invincible = true;
    }
  }

  remove(entity: Entity): void {
    const health = entity.getComponent<HealthComponent>('HealthComponent');
    if (health) {
      health.invincible = false;
    }
  }
}
