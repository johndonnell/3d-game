/**
 * HUDDataExtractor - Extracts HUD-relevant data from game entities
 */

import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';
import { WeaponComponent } from '../components/WeaponComponent';
import { HealthData } from './HealthDisplay';
import { WeaponData } from './WeaponDisplay';

export class HUDDataExtractor {
  static extractHealthData(player: Entity): HealthData | null {
    const health = player.getComponent<HealthComponent>('HealthComponent');
    
    if (!health) {
      return null;
    }

    return {
      current: health.health,
      max: health.maxHealth,
    };
  }

  static extractWeaponData(player: Entity): WeaponData | null {
    const weaponComponent = player.getComponent<WeaponComponent>('WeaponComponent');
    
    if (!weaponComponent) {
      return null;
    }

    const currentWeapon = weaponComponent.getActiveWeapon();
    
    if (!currentWeapon) {
      return null;
    }

    const ammo = weaponComponent.ammunition.get(currentWeapon.ammoType) || 0;

    return {
      name: currentWeapon.name,
      ammo,
    };
  }
}
