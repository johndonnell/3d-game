/**
 * DropSystem - Manages dropped items in the game world
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { WeaponComponent } from '../components/WeaponComponent';
import { HealthComponent } from '../components/HealthComponent';
import { RenderSystem } from './RenderSystem';
import { DropItem, DropType } from '../drops/DropItem';
import { DropFactory } from '../drops/DropFactory';
import { DropTable } from '../drops/DropTable';
import { EnemyType } from '../types';

export class DropSystem {
  private drops: DropItem[];
  private renderSystem: RenderSystem;
  private pickupRadius: number;

  constructor(renderSystem: RenderSystem, pickupRadius: number = 2.0) {
    this.drops = [];
    this.renderSystem = renderSystem;
    this.pickupRadius = pickupRadius;
  }

  update(deltaTime: number, player: Entity | null): void {
    if (!player) return;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      
      // Update drop animation
      const stillAlive = drop.update(deltaTime);
      
      if (!stillAlive) {
        // Remove expired drop
        this.removeDrop(i);
        continue;
      }
      
      // Check if player is close enough to pick up
      const distance = player.position.distanceTo(drop.position);
      
      if (distance < this.pickupRadius) {
        this.pickupDrop(drop, player);
        this.removeDrop(i);
      }
    }
  }

  spawnDropsForEnemy(enemyType: EnemyType, position: THREE.Vector3): void {
    const dropData = DropTable.getDropsForEnemy(enemyType);
    
    for (const data of dropData) {
      let drop: DropItem;
      
      switch (data.type) {
        case DropType.AMMO:
          if (!data.ammoType) continue;
          drop = DropFactory.createAmmoDrop(position, data.ammoType, data.amount);
          break;
          
        case DropType.HEALTH:
          drop = DropFactory.createHealthDrop(position, data.amount);
          break;
          
        default:
          continue;
      }
      
      this.drops.push(drop);
      this.renderSystem.addToScene(drop.mesh);
    }
  }

  private pickupDrop(drop: DropItem, player: Entity): void {
    switch (drop.data.type) {
      case DropType.AMMO:
        this.giveAmmo(player, drop);
        break;
        
      case DropType.HEALTH:
        this.giveHealth(player, drop);
        break;
    }
  }

  private giveAmmo(player: Entity, drop: DropItem): void {
    const weaponComponent = player.getComponent<WeaponComponent>('WeaponComponent');
    
    if (weaponComponent && drop.data.ammoType) {
      weaponComponent.addAmmo(drop.data.ammoType, drop.data.amount);
    }
  }

  private giveHealth(player: Entity, drop: DropItem): void {
    const healthComponent = player.getComponent<HealthComponent>('HealthComponent');
    
    if (healthComponent) {
      healthComponent.heal(drop.data.amount);
    }
  }

  private removeDrop(index: number): void {
    const drop = this.drops[index];
    this.renderSystem.removeFromScene(drop.mesh);
    this.drops.splice(index, 1);
  }

  clear(): void {
    for (const drop of this.drops) {
      this.renderSystem.removeFromScene(drop.mesh);
    }
    this.drops = [];
  }
}
