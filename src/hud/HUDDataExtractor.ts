/**
 * HUDDataExtractor - Extracts HUD-relevant data from game entities (read-only)
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';
import { WeaponComponent } from '../components/WeaponComponent';
import { Weapon } from '../weapons/Weapon';
import { Level } from '../levels/Level';
import { HealthData } from './HealthDisplay';
import { WeaponData } from './WeaponDisplay';
import { WeaponSelectorData } from './WeaponSelector';
import { ObjectiveData } from './ObjectiveDisplay';

// Ammo fields may live on the WeaponComponent or the Weapon, as a number or a
// Map keyed by weapon id / ammo type. Probe the likely names (feature-detect).
const MAGAZINE_KEYS = ['magazine', 'magazineAmmo', 'ammoInMagazine'];
const RESERVE_KEYS = ['reserve', 'reserveAmmo', 'ammoReserve'];
const MAG_SIZE_KEYS = ['magazineSize', 'magSize', 'magazineCapacity'];
const RELOADING_KEYS = ['reloading', 'isReloading'];
const RELOAD_PROGRESS_KEYS = ['reloadProgress'];

function probe(keys: string[], weapon: Weapon, ...sources: object[]): unknown {
  for (const src of sources) {
    for (const key of keys) {
      if (key in src) {
        const v = (src as Record<string, unknown>)[key];
        if (typeof v === 'function') continue;
        if (v instanceof Map) return v.get(weapon.id) ?? v.get(weapon.ammoType);
        return v;
      }
    }
  }
  return undefined;
}

const asNumber = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

export class HUDDataExtractor {
  static extractHealthData(player: Entity): HealthData | null {
    const health = player.getComponent<HealthComponent>('HealthComponent');

    if (!health) {
      return null;
    }

    return {
      current: health.health,
      max: health.maxHealth,
      armor: health.armor,
      maxArmor: health.maxArmor,
      shieldRegen: health.regenerating,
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
    const data: WeaponData = {
      name: currentWeapon.name,
      ammo,
      weaponId: currentWeapon.id,
      lastFireTime: currentWeapon.lastFireTime,
    };

    // Magazine-based WeaponComponent: read its API directly
    const wc = weaponComponent as unknown as Partial<{
      getCurrentMagazineAmmo(): number;
      getMagazineCapacity(): number;
      isReloading(): boolean;
      getReloadProgress(): number;
    }>;
    if (typeof wc.getCurrentMagazineAmmo === 'function') {
      data.magazine = wc.getCurrentMagazineAmmo();
      data.reserve = ammo;
      data.magazineSize = wc.getMagazineCapacity?.();
      data.reloading = !!wc.isReloading?.();
      data.reloadProgress = wc.getReloadProgress?.();
      return data;
    }

    const sources = [weaponComponent, currentWeapon];
    const magazine = asNumber(probe(MAGAZINE_KEYS, currentWeapon, ...sources));
    if (magazine !== undefined) {
      data.magazine = magazine;
      // With a magazine, the ammunition map is the reserve unless a field says otherwise.
      data.reserve = asNumber(probe(RESERVE_KEYS, currentWeapon, ...sources)) ?? ammo;
      data.magazineSize = asNumber(probe(MAG_SIZE_KEYS, currentWeapon, ...sources));
    }
    data.reloading = !!probe(RELOADING_KEYS, currentWeapon, ...sources);
    data.reloadProgress = asNumber(probe(RELOAD_PROGRESS_KEYS, currentWeapon, ...sources));

    return data;
  }

  static extractWeaponSelectorData(player: Entity): WeaponSelectorData | null {
    const weaponComponent = player.getComponent<WeaponComponent>('WeaponComponent');

    if (!weaponComponent) {
      return null;
    }

    return {
      weapons: weaponComponent.weapons,
      activeIndex: weaponComponent.activeWeaponIndex,
    };
  }

  static extractObjectiveData(level: Level | null, kills: number, totalEnemies: number): ObjectiveData | null {
    if (!level) return null;
    const { type, target, current } = level.objective;
    if (type === 'eliminate_all') {
      // Nothing updates objective.current yet, so use the HUD's own kill count.
      return { type, current: Math.max(current, kills), target: target || totalEnemies };
    }
    return { type, current, target };
  }

  /** Compass bearing of the camera in degrees: 0 = -Z ("north"), clockwise. */
  static extractHeading(camera: THREE.Camera): number {
    const e = camera.matrixWorld.elements; // third column = camera +Z axis
    const deg = (Math.atan2(-e[8], e[10]) * 180) / Math.PI;
    return (deg + 360) % 360;
  }
}
