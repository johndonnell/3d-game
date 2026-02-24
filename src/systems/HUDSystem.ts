/**
 * HUDSystem - Manages the heads-up display overlay
 */

import { Entity } from '../core/Entity';
import { HealthComponent } from '../components/HealthComponent';
import { WeaponComponent } from '../components/WeaponComponent';

export class HUDSystem {
  private container: HTMLDivElement;
  private healthBar: HTMLDivElement;
  private healthText: HTMLSpanElement;
  private weaponName: HTMLDivElement;
  private ammoText: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'hud';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      font-family: 'Courier New', monospace;
      color: white;
      z-index: 1000;
    `;

    // Health display (bottom left)
    const healthContainer = document.createElement('div');
    healthContainer.style.cssText = `
      position: absolute;
      bottom: 20px;
      left: 20px;
      background: rgba(0, 0, 0, 0.7);
      padding: 15px;
      border: 2px solid #00ff00;
      border-radius: 5px;
    `;

    const healthLabel = document.createElement('div');
    healthLabel.textContent = 'HEALTH';
    healthLabel.style.cssText = `
      font-size: 12px;
      color: #00ff00;
      margin-bottom: 5px;
    `;

    this.healthBar = document.createElement('div');
    this.healthBar.style.cssText = `
      width: 200px;
      height: 20px;
      background: rgba(255, 0, 0, 0.3);
      border: 1px solid #00ff00;
      position: relative;
      overflow: hidden;
    `;

    const healthBarFill = document.createElement('div');
    healthBarFill.id = 'health-bar-fill';
    healthBarFill.style.cssText = `
      height: 100%;
      background: linear-gradient(90deg, #ff0000, #ff4444);
      width: 100%;
      transition: width 0.3s ease;
    `;
    this.healthBar.appendChild(healthBarFill);

    this.healthText = document.createElement('span');
    this.healthText.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-size: 14px;
      font-weight: bold;
      text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.8);
    `;
    this.healthBar.appendChild(this.healthText);

    healthContainer.appendChild(healthLabel);
    healthContainer.appendChild(this.healthBar);

    // Weapon display (bottom right)
    const weaponContainer = document.createElement('div');
    weaponContainer.style.cssText = `
      position: absolute;
      bottom: 20px;
      right: 20px;
      background: rgba(0, 0, 0, 0.7);
      padding: 15px;
      border: 2px solid #00ffff;
      border-radius: 5px;
      min-width: 200px;
    `;

    this.weaponName = document.createElement('div');
    this.weaponName.style.cssText = `
      font-size: 18px;
      color: #00ffff;
      margin-bottom: 10px;
      font-weight: bold;
    `;

    this.ammoText = document.createElement('div');
    this.ammoText.style.cssText = `
      font-size: 24px;
      color: white;
      font-weight: bold;
    `;

    weaponContainer.appendChild(this.weaponName);
    weaponContainer.appendChild(this.ammoText);

    this.container.appendChild(healthContainer);
    this.container.appendChild(weaponContainer);
  }

  initialize(): void {
    document.body.appendChild(this.container);
  }

  update(player: Entity | null): void {
    if (!player) return;

    // Update health
    const health = player.getComponent<HealthComponent>('HealthComponent');
    if (health) {
      const healthPercent = (health.health / health.maxHealth) * 100;
      const healthBarFill = this.healthBar.querySelector('#health-bar-fill') as HTMLDivElement;
      if (healthBarFill) {
        healthBarFill.style.width = `${healthPercent}%`;
        
        // Change color based on health level
        if (healthPercent > 60) {
          healthBarFill.style.background = 'linear-gradient(90deg, #00ff00, #44ff44)';
        } else if (healthPercent > 30) {
          healthBarFill.style.background = 'linear-gradient(90deg, #ffaa00, #ffcc44)';
        } else {
          healthBarFill.style.background = 'linear-gradient(90deg, #ff0000, #ff4444)';
        }
      }
      this.healthText.textContent = `${Math.ceil(health.health)} / ${health.maxHealth}`;
    }

    // Update weapon and ammo
    const weaponComponent = player.getComponent<WeaponComponent>('WeaponComponent');
    if (weaponComponent) {
      const currentWeapon = weaponComponent.getActiveWeapon();
      if (currentWeapon) {
        this.weaponName.textContent = currentWeapon.name.toUpperCase();
        
        const ammo = weaponComponent.ammunition.get(currentWeapon.ammoType) || 0;
        this.ammoText.textContent = `AMMO: ${ammo}`;
        
        // Change ammo color based on amount
        if (ammo > 50) {
          this.ammoText.style.color = '#00ff00';
        } else if (ammo > 20) {
          this.ammoText.style.color = '#ffaa00';
        } else {
          this.ammoText.style.color = '#ff0000';
        }
      }
    }
  }

  dispose(): void {
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
