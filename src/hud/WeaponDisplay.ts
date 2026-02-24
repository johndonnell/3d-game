/**
 * WeaponDisplay - Displays current weapon and ammo information
 */

import { HUDElement } from './HUDElement';
import { HUDStyles } from './HUDStyles';

export interface WeaponData {
  name: string;
  ammo: number;
}

export class WeaponDisplay extends HUDElement {
  private weaponName: HTMLDivElement;
  private ammoText: HTMLDivElement;

  constructor() {
    super();
    this.setupContainer();
    this.weaponName = this.createWeaponName();
    this.ammoText = this.createAmmoText();
    
    this.container.appendChild(this.weaponName);
    this.container.appendChild(this.ammoText);
  }

  private setupContainer(): void {
    this.container.style.cssText = `
      position: absolute;
      bottom: ${HUDStyles.positions.bottomRight.bottom};
      right: ${HUDStyles.positions.bottomRight.right};
      background: ${HUDStyles.colors.background};
      padding: ${HUDStyles.spacing.large};
      border: ${HUDStyles.borders.width} ${HUDStyles.borders.style} ${HUDStyles.colors.secondary};
      border-radius: ${HUDStyles.borders.radius};
      min-width: 200px;
    `;
  }

  private createWeaponName(): HTMLDivElement {
    const name = document.createElement('div');
    name.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.large};
      color: ${HUDStyles.colors.secondary};
      margin-bottom: ${HUDStyles.spacing.medium};
      font-weight: bold;
      font-family: ${HUDStyles.fonts.family};
    `;
    return name;
  }

  private createAmmoText(): HTMLDivElement {
    const ammo = document.createElement('div');
    ammo.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.xlarge};
      font-weight: bold;
      font-family: ${HUDStyles.fonts.family};
    `;
    return ammo;
  }

  update(data: WeaponData): void {
    this.updateWeaponName(data.name);
    this.updateAmmo(data.ammo);
  }

  private updateWeaponName(name: string): void {
    this.weaponName.textContent = name.toUpperCase();
  }

  private updateAmmo(ammo: number): void {
    this.ammoText.textContent = `AMMO: ${ammo}`;
    this.ammoText.style.color = this.getAmmoColor(ammo);
  }

  private getAmmoColor(ammo: number): string {
    if (ammo > 50) {
      return HUDStyles.colors.success;
    } else if (ammo > 20) {
      return HUDStyles.colors.warning;
    } else {
      return HUDStyles.colors.danger;
    }
  }
}
