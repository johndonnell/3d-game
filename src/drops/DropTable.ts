/**
 * DropTable - Defines what enemies drop when killed
 */

import { EnemyType } from '../types';
import { DropType, DropData } from './DropItem';
import { AmmoType } from '../types';

export interface DropEntry {
  data: DropData;
  chance: number; // 0.0 to 1.0
}

export class DropTable {
  private static readonly tables: Map<EnemyType, DropEntry[]> = new Map([
    [EnemyType.GRUNT, [
      { data: { type: DropType.AMMO, ammoType: AmmoType.ENERGY, amount: 10 }, chance: 0.8 },
      { data: { type: DropType.HEALTH, amount: 10 }, chance: 0.2 },
    ]],
    [EnemyType.SOLDIER, [
      { data: { type: DropType.AMMO, ammoType: AmmoType.ENERGY, amount: 20 }, chance: 0.7 },
      { data: { type: DropType.HEALTH, amount: 15 }, chance: 0.3 },
      { data: { type: DropType.AMMO, ammoType: AmmoType.ROCKET, amount: 1 }, chance: 0.25 },
    ]],
    [EnemyType.HEAVY, [
      { data: { type: DropType.AMMO, ammoType: AmmoType.ENERGY, amount: 30 }, chance: 0.6 },
      { data: { type: DropType.HEALTH, amount: 25 }, chance: 0.4 },
      { data: { type: DropType.AMMO, ammoType: AmmoType.ROCKET, amount: 2 }, chance: 0.5 },
    ]],
  ]);

  static getDropsForEnemy(enemyType: EnemyType): DropData[] {
    const entries = this.tables.get(enemyType);
    if (!entries) {
      return [];
    }

    const drops: DropData[] = [];
    
    for (const entry of entries) {
      if (Math.random() < entry.chance) {
        drops.push(entry.data);
      }
    }
    
    return drops;
  }
}
