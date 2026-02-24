/**
 * HUDSystem - Manages the heads-up display overlay
 */

import { Entity } from '../core/Entity';
import { HealthDisplay } from '../hud/HealthDisplay';
import { WeaponDisplay } from '../hud/WeaponDisplay';
import { WeaponSelector } from '../hud/WeaponSelector';
import { HUDDataExtractor } from '../hud/HUDDataExtractor';

export class HUDSystem {
  private container: HTMLDivElement;
  private healthDisplay: HealthDisplay;
  private weaponDisplay: WeaponDisplay;
  private weaponSelector: WeaponSelector;

  constructor() {
    this.container = this.createContainer();
    this.healthDisplay = new HealthDisplay();
    this.weaponDisplay = new WeaponDisplay();
    this.weaponSelector = new WeaponSelector();
    
    this.container.appendChild(this.healthDisplay.getElement());
    this.container.appendChild(this.weaponDisplay.getElement());
    this.container.appendChild(this.weaponSelector.getElement());
  }

  private createContainer(): HTMLDivElement {
    const container = document.createElement('div');
    container.id = 'hud';
    container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 1000;
    `;
    return container;
  }

  initialize(): void {
    document.body.appendChild(this.container);
  }

  update(player: Entity | null): void {
    if (!player) {
      return;
    }

    this.updateHealthDisplay(player);
    this.updateWeaponDisplay(player);
    this.updateWeaponSelector(player);
  }

  private updateHealthDisplay(player: Entity): void {
    const healthData = HUDDataExtractor.extractHealthData(player);
    
    if (healthData) {
      this.healthDisplay.update(healthData);
    }
  }

  private updateWeaponDisplay(player: Entity): void {
    const weaponData = HUDDataExtractor.extractWeaponData(player);
    
    if (weaponData) {
      this.weaponDisplay.update(weaponData);
    }
  }

  private updateWeaponSelector(player: Entity): void {
    const selectorData = HUDDataExtractor.extractWeaponSelectorData(player);
    
    if (selectorData) {
      this.weaponSelector.update(selectorData);
    }
  }

  dispose(): void {
    this.healthDisplay.dispose();
    this.weaponDisplay.dispose();
    this.weaponSelector.dispose();
    
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
