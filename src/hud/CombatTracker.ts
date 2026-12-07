/**
 * CombatTracker - Infers hits, kills and incoming damage by diffing health values between frames.
 * Read-only: it never touches the game state, so it needs no hooks in the combat code.
 */

import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';

export interface CombatFrame {
  /** An enemy lost health this frame. */
  hit: boolean;
  /** An enemy died (health reached 0 or it left the world while alive). */
  kill: boolean;
  /** The player lost health or armour this frame. */
  damaged: boolean;
  /** Bearing (degrees, 0 = north / -Z, clockwise) of the nearest enemy when the player was damaged. */
  damageBearing: number | null;
}

// shortcut: damage direction is the nearest enemy within this range, not the true projectile
// origin; upgrade by emitting a damage event with a source from the combat code.
const DAMAGE_SOURCE_RANGE = 80;

export class CombatTracker {
  kills = 0;
  totalSeen = 0;

  private enemyHealth = new Map<string, number>();
  private seen = new Set<string>();
  private lastPlayerTotal = -1;
  private frame: CombatFrame = { hit: false, kill: false, damaged: false, damageBearing: null };

  update(enemies: Entity[], player: Entity): CombatFrame {
    const f = this.frame;
    f.hit = f.kill = f.damaged = false;
    f.damageBearing = null;

    this.seen.clear();
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      const health = enemy.getComponent<HealthComponent>('HealthComponent');
      if (!health) continue;
      this.seen.add(enemy.id);
      const prev = this.enemyHealth.get(enemy.id);
      if (prev === undefined) {
        this.totalSeen++;
      } else if (health.health < prev) {
        f.hit = true;
        if (health.health <= 0) this.registerKill(f);
      }
      this.enemyHealth.set(enemy.id, health.health);
    }

    // Enemies that vanished while alive were destroyed by a kill
    for (const [id, last] of this.enemyHealth) {
      if (this.seen.has(id)) continue;
      this.enemyHealth.delete(id);
      if (last > 0) {
        f.hit = true;
        this.registerKill(f);
      }
    }

    this.trackPlayer(enemies, player, f);
    return f;
  }

  private registerKill(f: CombatFrame): void {
    this.kills++;
    f.kill = true;
  }

  private trackPlayer(enemies: Entity[], player: Entity, f: CombatFrame): void {
    const health = player.getComponent<HealthComponent>('HealthComponent');
    if (!health) return;
    const total = health.health + health.armor;
    if (this.lastPlayerTotal >= 0 && total < this.lastPlayerTotal) {
      f.damaged = true;
      let best = DAMAGE_SOURCE_RANGE * DAMAGE_SOURCE_RANGE;
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const dx = enemy.position.x - player.position.x;
        const dz = enemy.position.z - player.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) {
          best = d2;
          f.damageBearing = (Math.atan2(dx, -dz) * 180) / Math.PI;
        }
      }
    }
    this.lastPlayerTotal = total;
  }
}
